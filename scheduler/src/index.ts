/**
 * CF-Control Scheduler Worker
 * Handles cron triggers and queue processing for scheduled actions
 */

import { Resend } from 'resend'

interface Env {
	DB: D1Database
	CF_TOKENS: string
	RESEND_API_KEY?: string
	FROM_EMAIL?: string
	BASE_URL: string
	SCHEDULED_ACTIONS_QUEUE: Queue<ScheduledActionMessage>
}

interface ScheduledActionMessage {
	scheduledActionId: string
	runId: string
	actionType: string
	actionOptions: Record<string, unknown> | null
	zoneIds: string[]
	notifyEmail: string | null
	notifyOnSuccess: boolean
	notifyOnFailure: boolean
}

interface ActionResult {
	zoneId: string
	zoneName: string
	success: boolean
	error?: string
}

interface ZoneWithToken {
	id: string
	name: string
	account: string
	token: string
}

// ========================================
// Scheduled Handler (Cron)
// ========================================

export default {
	async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
		console.log('[Cron] Scheduled event triggered at', new Date().toISOString())

		try {
			const now = Date.now()

			// Find all enabled schedules that are due
			const dueSchedules = await env.DB.prepare(`
				SELECT * FROM scheduledActions
				WHERE enabled = 1 AND nextRunAt <= ?
			`)
				.bind(now)
				.all()

			console.log(`[Cron] Found ${dueSchedules.results.length} due schedule(s)`)

			for (const schedule of dueSchedules.results) {
				// Check for overlap - skip if already running
				const runningRuns = await env.DB.prepare(`
					SELECT id FROM scheduledActionRuns
					WHERE scheduledActionId = ? AND status = 'running'
				`)
					.bind(schedule.id)
					.all()

				if (runningRuns.results.length > 0) {
					console.log(`[Cron] Skipping ${schedule.name} - already running`)
					continue
				}

				// Create a run record
				const runId = crypto.randomUUID()
				await env.DB.prepare(`
					INSERT INTO scheduledActionRuns (id, scheduledActionId, startedAt, status, triggeredBy)
					VALUES (?, ?, ?, 'pending', 'cron')
				`)
					.bind(runId, schedule.id, Date.now())
					.run()

				// Get zone IDs
				let zoneIds: string[] = []
				if (schedule.zoneSetId) {
					const zoneSet = await env.DB.prepare(`
						SELECT zoneIds FROM zoneSets WHERE id = ?
					`)
						.bind(schedule.zoneSetId)
						.first<{ zoneIds: string }>()

					if (zoneSet?.zoneIds) {
						zoneIds = JSON.parse(zoneSet.zoneIds)
					}
				} else if (schedule.zoneIds) {
					zoneIds = JSON.parse(schedule.zoneIds as string)
				}

				// Determine notification email - fallback to user's email if not set
				const notifyOnSuccess = schedule.notifyOnSuccess === 1
				const notifyOnFailure = schedule.notifyOnFailure === 1
				let notifyEmail = schedule.notifyEmail as string | null

				if (!notifyEmail && (notifyOnSuccess || notifyOnFailure)) {
					// Look up user's email from database
					const user = await env.DB.prepare(`
						SELECT email FROM user WHERE id = ?
					`)
						.bind(schedule.userId)
						.first<{ email: string }>()

					notifyEmail = user?.email || null
				}

				// Queue the action for execution
				await env.SCHEDULED_ACTIONS_QUEUE.send({
					scheduledActionId: schedule.id as string,
					runId,
					actionType: schedule.actionType as string,
					actionOptions: schedule.actionOptions ? JSON.parse(schedule.actionOptions as string) : null,
					zoneIds,
					notifyEmail,
					notifyOnSuccess,
					notifyOnFailure
				})

				console.log(`[Cron] Queued action for ${schedule.name} (run: ${runId})`)

				// Update last run time
				await env.DB.prepare(`
					UPDATE scheduledActions SET lastRunAt = ?, updatedAt = ? WHERE id = ?
				`)
					.bind(Date.now(), Date.now(), schedule.id)
					.run()
			}
		} catch (error) {
			console.error('[Cron] Error processing scheduled events:', error)
		}
	},

	async queue(batch: MessageBatch<ScheduledActionMessage>, env: Env, ctx: ExecutionContext): Promise<void> {
		console.log(`[Queue] Processing batch of ${batch.messages.length} message(s)`)

		for (const message of batch.messages) {
			try {
				await processQueueMessage(message.body, env)
				message.ack()
			} catch (error) {
				console.error('[Queue] Error processing message:', error)
				message.retry()
			}
		}
	}
}

// ========================================
// Queue Message Processing
// ========================================

async function processQueueMessage(msg: ScheduledActionMessage, env: Env): Promise<void> {
	const startTime = Date.now()

	console.log(`[Queue] Processing action ${msg.actionType} for run ${msg.runId}`)

	// Update run status to 'running'
	await env.DB.prepare(`UPDATE scheduledActionRuns SET status = 'running' WHERE id = ?`)
		.bind(msg.runId)
		.run()

	// Get all accounts from CF_TOKENS
	let accounts: Array<{ name: string; token: string }> = []
	try {
		accounts = JSON.parse(env.CF_TOKENS || '[]')
		console.log(`[Queue] Loaded ${accounts.length} account(s) from CF_TOKENS`)
	} catch (e) {
		console.error('[Queue] Failed to parse CF_TOKENS:', e)
	}

	// Get all zones from all accounts
	const allZones: ZoneWithToken[] = []
	for (const account of accounts) {
		try {
			console.log(`[Queue] Fetching zones for account: ${account.name}`)
			const response = await fetch('https://api.cloudflare.com/client/v4/zones?per_page=50', {
				headers: {
					Authorization: `Bearer ${account.token}`,
					'Content-Type': 'application/json'
				}
			})
			const data = (await response.json()) as { success: boolean; result: Array<{ id: string; name: string }>; errors?: Array<{ message: string }> }
			console.log(`[Queue] API response for ${account.name}: success=${data.success}, zones=${data.result?.length || 0}`)
			if (!data.success) {
				console.error(`[Queue] API error for ${account.name}:`, data.errors)
			}
			if (data.success && data.result) {
				for (const zone of data.result) {
					allZones.push({
						id: zone.id,
						name: zone.name,
						account: account.name,
						token: account.token
					})
				}
			}
		} catch (e) {
			console.error(`[Queue] Failed to list zones for ${account.name}:`, e)
		}
	}

	console.log(`[Queue] Total zones found: ${allZones.length}, target zoneIds: ${msg.zoneIds.join(', ')}`)

	// Filter to target zones
	const targetZones = allZones.filter((z) => msg.zoneIds.includes(z.id))
	console.log(`[Queue] Matched ${targetZones.length} target zone(s)`)

	if (targetZones.length === 0) {
		console.error('[Queue] No matching zones found! Check if zone IDs are correct and tokens have access.')
		await completeRun(env, msg, [], startTime, 'failed')
		return
	}

	// Execute action on each zone
	const results: ActionResult[] = []
	for (const zone of targetZones) {
		try {
			const result = await executeAction(msg.actionType, msg.actionOptions, zone)
			results.push(result)

			// Small delay between zones
			if (targetZones.length > 1) {
				await new Promise((r) => setTimeout(r, 100))
			}
		} catch (error) {
			results.push({
				zoneId: zone.id,
				zoneName: zone.name,
				success: false,
				error: error instanceof Error ? error.message : 'Unknown error'
			})
		}
	}

	// Calculate final status
	const successCount = results.filter((r) => r.success).length
	const errorCount = results.filter((r) => !r.success).length
	const status = errorCount === 0 ? 'success' : successCount === 0 ? 'failed' : 'partial'

	await completeRun(env, msg, results, startTime, status)
}

// ========================================
// Action Execution
// ========================================

async function executeAction(
	actionType: string,
	actionOptions: Record<string, unknown> | null,
	zone: ZoneWithToken
): Promise<ActionResult> {
	const baseUrl = `https://api.cloudflare.com/client/v4/zones/${zone.id}`
	const headers = {
		Authorization: `Bearer ${zone.token}`,
		'Content-Type': 'application/json'
	}

	console.log(`[Action] Executing ${actionType} on zone ${zone.name} (${zone.id}) with account ${zone.account}`)

	switch (actionType) {
		case 'purge-all': {
			const response = await fetch(`${baseUrl}/purge_cache`, {
				method: 'POST',
				headers,
				body: JSON.stringify({ purge_everything: true })
			})
			const data = (await response.json()) as { success: boolean; errors?: Array<{ message: string; code?: number }> }
			console.log(`[Action] purge-all response:`, JSON.stringify(data))
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: data.success,
				error: data.success ? undefined : data.errors?.[0]?.message || 'Failed'
			}
		}

		case 'purge-url': {
			const urls = (actionOptions?.urls as string[]) || []
			const response = await fetch(`${baseUrl}/purge_cache`, {
				method: 'POST',
				headers,
				body: JSON.stringify({ files: urls })
			})
			const data = (await response.json()) as { success: boolean; errors?: Array<{ message: string }> }
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: data.success,
				error: data.success ? undefined : data.errors?.[0]?.message || 'Failed'
			}
		}

		case 'dev-mode-on':
		case 'dev-mode-off': {
			const value = actionType === 'dev-mode-on' ? 'on' : 'off'
			const response = await fetch(`${baseUrl}/settings/development_mode`, {
				method: 'PATCH',
				headers,
				body: JSON.stringify({ value })
			})
			const data = (await response.json()) as { success: boolean; errors?: Array<{ message: string }> }
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: data.success,
				error: data.success ? undefined : data.errors?.[0]?.message || 'Failed'
			}
		}

		case 'attack-mode-on':
		case 'attack-mode-off': {
			const value = actionType === 'attack-mode-on' ? 'under_attack' : 'medium'
			const response = await fetch(`${baseUrl}/settings/security_level`, {
				method: 'PATCH',
				headers,
				body: JSON.stringify({ value })
			})
			const data = (await response.json()) as { success: boolean; errors?: Array<{ message: string }> }
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: data.success,
				error: data.success ? undefined : data.errors?.[0]?.message || 'Failed'
			}
		}

		default:
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: false,
				error: `Unknown action type: ${actionType}`
			}
	}
}

// ========================================
// Run Completion
// ========================================

async function completeRun(
	env: Env,
	msg: ScheduledActionMessage,
	results: ActionResult[],
	startTime: number,
	status: string
): Promise<void> {
	const successCount = results.filter((r) => r.success).length
	const errorCount = results.filter((r) => !r.success).length
	const errors = results.filter((r) => !r.success).map((r) => ({ zoneId: r.zoneId, zoneName: r.zoneName, error: r.error }))

	// Update run record
	await env.DB.prepare(`
		UPDATE scheduledActionRuns
		SET status = ?, completedAt = ?, zoneCount = ?, successCount = ?, errorCount = ?, errorDetails = ?
		WHERE id = ?
	`)
		.bind(status, Date.now(), results.length, successCount, errorCount, errors.length > 0 ? JSON.stringify(errors) : null, msg.runId)
		.run()

	// Get schedule info and calculate next run
	const schedule = await env.DB.prepare(`SELECT * FROM scheduledActions WHERE id = ?`).bind(msg.scheduledActionId).first()

	if (schedule) {
		if (schedule.scheduleType === 'once') {
			// One-time schedule - disable it
			await env.DB.prepare(`UPDATE scheduledActions SET enabled = 0, lastRunStatus = ?, updatedAt = ? WHERE id = ?`)
				.bind(status, Date.now(), msg.scheduledActionId)
				.run()
		} else if (schedule.scheduleType === 'cron') {
			// Calculate next cron run (simplified - use croner in production)
			const nextRunAt = Date.now() + 60000 // Fallback: 1 minute from now

			await env.DB.prepare(`UPDATE scheduledActions SET lastRunStatus = ?, nextRunAt = ?, updatedAt = ? WHERE id = ?`)
				.bind(status, nextRunAt, Date.now(), msg.scheduledActionId)
				.run()
		}
	}

	// Send notification if configured
	const shouldNotify = (status === 'success' && msg.notifyOnSuccess) || (status !== 'success' && msg.notifyOnFailure)

	if (shouldNotify) {
		if (msg.notifyEmail && env.RESEND_API_KEY && env.FROM_EMAIL) {
			await sendNotification(env, msg, status, results, startTime, schedule?.name as string | undefined)
		} else {
			console.log(`[Queue] Notification skipped - missing config:`, {
				hasEmail: !!msg.notifyEmail,
				hasResendKey: !!env.RESEND_API_KEY,
				hasFromEmail: !!env.FROM_EMAIL
			})
		}
	} else {
		console.log(`[Queue] Notification skipped - status=${status}, notifyOnSuccess=${msg.notifyOnSuccess}, notifyOnFailure=${msg.notifyOnFailure}`)
	}

	const duration = Date.now() - startTime
	console.log(`[Queue] Completed run ${msg.runId}: ${status} (${successCount}/${results.length} zones, ${duration}ms)`)
}

// ========================================
// Email Notifications
// ========================================

async function sendNotification(
	env: Env,
	msg: ScheduledActionMessage,
	status: string,
	results: ActionResult[],
	startTime: number,
	scheduleName?: string
): Promise<void> {
	const resend = new Resend(env.RESEND_API_KEY)
	const duration = Date.now() - startTime
	const successCount = results.filter((r) => r.success).length
	const errorCount = results.filter((r) => !r.success).length

	const errors = results.filter((r) => !r.success).map((r) => ({ zoneId: r.zoneId, zoneName: r.zoneName, error: r.error }))

	const statusEmoji = status === 'success' ? '✅' : status === 'partial' ? '⚠️' : '❌'
	const statusText = status === 'success' ? 'Success' : status === 'partial' ? 'Partial' : 'Failed'

	const subject = `${statusEmoji} [CF-Control] ${scheduleName || 'Scheduled Action'} - ${statusText}`

	const errorList =
		errors.length > 0
			? `<h3>Errors:</h3><ul>${errors.map((e) => `<li><strong>${e.zoneName}</strong>: ${e.error}</li>`).join('')}</ul>`
			: ''

	const html = `
    <html>
      <body style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: ${status === 'success' ? '#10b981' : status === 'partial' ? '#f59e0b' : '#ef4444'}">
          ${statusEmoji} ${scheduleName || 'Scheduled Action'}
        </h1>
        <p><strong>Status:</strong> ${statusText}</p>
        <p><strong>Action:</strong> ${msg.actionType}</p>
        <p><strong>Executed at:</strong> ${new Date().toISOString()}</p>
        <p><strong>Duration:</strong> ${(duration / 1000).toFixed(1)}s</p>
        <h3>Results:</h3>
        <ul>
          <li>Total zones: ${results.length}</li>
          <li>Successful: ${successCount}</li>
          <li>Failed: ${errorCount}</li>
        </ul>
        ${errorList}
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;">
        <p style="color: #6b7280; font-size: 12px;">
          This notification was sent by <a href="${env.BASE_URL}">CF-Control</a>.
        </p>
      </body>
    </html>
  `

	try {
		await resend.emails.send({
			from: `CF-Control <${env.FROM_EMAIL}>`,
			to: msg.notifyEmail!,
			subject,
			html
		})
		console.log(`[Queue] Notification sent to ${msg.notifyEmail}`)
	} catch (error) {
		console.error('[Queue] Failed to send notification:', error)
	}
}
