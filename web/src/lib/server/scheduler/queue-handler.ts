/**
 * Queue Handler - Processes scheduled action execution from Cloudflare Queue
 * Executes the actual zone actions and sends notifications
 */

import type { D1Database, MessageBatch, ExecutionContext } from '@cloudflare/workers-types'
import { drizzle } from 'drizzle-orm/d1'
import { eq, sql } from 'drizzle-orm'
import { Resend } from 'resend'
import { scheduledActions, scheduledActionRuns } from '../schema'
import {
	purgeAll,
	purgeUrls,
	setDevelopmentMode,
	setSecurityLevel,
	getAllAccounts,
	listAllZones,
	type AccountConfig,
	type Zone
} from '../cloudflare'
import type {
	ScheduledActionMessage,
	RunStatus,
	ZoneError,
	NotificationPayload,
	PurgeUrlOptions,
	PurgeTagOptions,
	PurgePrefixOptions
} from '$lib/types/scheduler'

interface Env {
	DB: D1Database
	CF_TOKENS: string
	RESEND_API_KEY?: string
	FROM_EMAIL?: string
	BASE_URL: string
}

interface ActionResult {
	zoneId: string
	zoneName: string
	success: boolean
	error?: string
}

/**
 * Main queue handler - processes batches of scheduled action messages
 */
export async function handleQueueBatch(
	batch: MessageBatch<ScheduledActionMessage>,
	env: Env,
	ctx: ExecutionContext
): Promise<void> {
	console.log(`[Queue] Processing batch of ${batch.messages.length} message(s)`)

	for (const message of batch.messages) {
		try {
			await processMessage(message.body, env)
			message.ack()
		} catch (error) {
			console.error('[Queue] Error processing message:', error)
			// Retry will happen automatically if not acked
			message.retry()
		}
	}
}

/**
 * Process a single scheduled action message
 */
async function processMessage(msg: ScheduledActionMessage, env: Env): Promise<void> {
	const db = drizzle(env.DB)
	const startTime = Date.now()

	console.log(`[Queue] Processing action ${msg.actionType} for run ${msg.runId}`)

	// Update run status to 'running'
	await db
		.update(scheduledActionRuns)
		.set({ status: 'running' as RunStatus })
		.where(eq(scheduledActionRuns.id, msg.runId))

	// Get all accounts and zones
	const accounts = await getAllAccounts(env)
	const allZones = await listAllZones(accounts)

	// Filter to only the zones we need
	const targetZones = allZones.filter((z) => msg.zoneIds.includes(z.id))

	if (targetZones.length === 0) {
		await completeRun(db, msg, [], startTime, 'failed')
		return
	}

	// Execute the action on each zone
	const results: ActionResult[] = []

	for (const zone of targetZones) {
		const account = accounts.find((a) => a.name === zone.account)
		if (!account) {
			results.push({
				zoneId: zone.id,
				zoneName: zone.name,
				success: false,
				error: 'Account not found'
			})
			continue
		}

		try {
			const result = await executeAction(msg.actionType, msg.actionOptions, zone, account)
			results.push(result)

			// Small delay between zones to avoid rate limits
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
	let status: RunStatus

	if (errorCount === 0) {
		status = 'success'
	} else if (successCount === 0) {
		status = 'failed'
	} else {
		status = 'partial'
	}

	// Complete the run
	await completeRun(db, msg, results, startTime, status)

	// Send notification if configured
	if (
		(status === 'success' && msg.notifyOnSuccess) ||
		(status !== 'success' && msg.notifyOnFailure)
	) {
		if (msg.notifyEmail && env.RESEND_API_KEY) {
			await sendNotification(env, msg, status, results, startTime)
		}
	}
}

/**
 * Execute the specified action on a zone
 */
async function executeAction(
	actionType: ScheduledActionMessage['actionType'],
	actionOptions: ScheduledActionMessage['actionOptions'],
	zone: Zone,
	account: AccountConfig
): Promise<ActionResult> {
	switch (actionType) {
		case 'purge-all': {
			const result = await purgeAll(account.token, zone.id, zone.name)
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: result.success,
				error: result.error
			}
		}

		case 'purge-url': {
			const opts = actionOptions as PurgeUrlOptions | null
			if (!opts?.urls?.length) {
				return {
					zoneId: zone.id,
					zoneName: zone.name,
					success: false,
					error: 'No URLs specified'
				}
			}
			const result = await purgeUrls(account.token, zone.id, zone.name, opts.urls)
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: result.success,
				error: result.error
			}
		}

		case 'purge-tag': {
			// Cloudflare Enterprise feature - use cache purge with tags
			const opts = actionOptions as PurgeTagOptions | null
			if (!opts?.tags?.length) {
				return {
					zoneId: zone.id,
					zoneName: zone.name,
					success: false,
					error: 'No tags specified'
				}
			}
			// Note: purgeByTags would need to be added to cloudflare.ts
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: false,
				error: 'Tag purge not yet implemented'
			}
		}

		case 'purge-prefix': {
			// Cloudflare Enterprise feature - use cache purge with prefixes
			const opts = actionOptions as PurgePrefixOptions | null
			if (!opts?.prefixes?.length) {
				return {
					zoneId: zone.id,
					zoneName: zone.name,
					success: false,
					error: 'No prefixes specified'
				}
			}
			// Note: purgeByPrefixes would need to be added to cloudflare.ts
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: false,
				error: 'Prefix purge not yet implemented'
			}
		}

		case 'dev-mode-on': {
			const result = await setDevelopmentMode(account.token, zone.id, zone.name, true)
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: result.success,
				error: result.error
			}
		}

		case 'dev-mode-off': {
			const result = await setDevelopmentMode(account.token, zone.id, zone.name, false)
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: result.success,
				error: result.error
			}
		}

		case 'attack-mode-on': {
			const result = await setSecurityLevel(account.token, zone.id, zone.name, 'under_attack')
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: result.success,
				error: result.error
			}
		}

		case 'attack-mode-off': {
			const result = await setSecurityLevel(account.token, zone.id, zone.name, 'medium')
			return {
				zoneId: zone.id,
				zoneName: zone.name,
				success: result.success,
				error: result.error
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

/**
 * Complete the run and update database
 */
async function completeRun(
	db: ReturnType<typeof drizzle>,
	msg: ScheduledActionMessage,
	results: ActionResult[],
	startTime: number,
	status: RunStatus
): Promise<void> {
	const successCount = results.filter((r) => r.success).length
	const errorCount = results.filter((r) => !r.success).length
	const errors: ZoneError[] = results
		.filter((r) => !r.success)
		.map((r) => ({
			zoneId: r.zoneId,
			zoneName: r.zoneName,
			error: r.error || 'Unknown error'
		}))

	await db
		.update(scheduledActionRuns)
		.set({
			status,
			completedAt: new Date(),
			successCount,
			errorCount,
			errorDetails: errors.length > 0 ? JSON.stringify(errors) : null
		})
		.where(eq(scheduledActionRuns.id, msg.runId))

	// Update the scheduled action with last run info
	await db
		.update(scheduledActions)
		.set({
			lastRunStatus: status,
			runCount: sql`${scheduledActions.runCount} + 1`,
			updatedAt: new Date()
		})
		.where(eq(scheduledActions.id, msg.scheduledActionId))

	const duration = Date.now() - startTime
	console.log(
		`[Queue] Completed run ${msg.runId}: ${status} (${successCount}/${results.length} zones, ${duration}ms)`
	)
}

/**
 * Send email notification via Resend
 */
async function sendNotification(
	env: Env,
	msg: ScheduledActionMessage,
	status: RunStatus,
	results: ActionResult[],
	startTime: number
): Promise<void> {
	if (!env.RESEND_API_KEY || !env.FROM_EMAIL || !msg.notifyEmail) {
		return
	}

	const resend = new Resend(env.RESEND_API_KEY)
	const duration = Date.now() - startTime
	const successCount = results.filter((r) => r.success).length
	const errorCount = results.filter((r) => !r.success).length

	const errors: ZoneError[] = results
		.filter((r) => !r.success)
		.map((r) => ({
			zoneId: r.zoneId,
			zoneName: r.zoneName,
			error: r.error || 'Unknown error'
		}))

	// Get the schedule name
	const db = drizzle(env.DB)
	const [schedule] = await db
		.select({ name: scheduledActions.name })
		.from(scheduledActions)
		.where(eq(scheduledActions.id, msg.scheduledActionId))
		.limit(1)

	const scheduleName = schedule?.name || 'Scheduled Action'

	const statusEmoji = status === 'success' ? '✅' : status === 'partial' ? '⚠️' : '❌'
	const statusText = status === 'success' ? 'Success' : status === 'partial' ? 'Partial' : 'Failed'

	const subject = `${statusEmoji} [CF-Control] ${scheduleName} - ${statusText}`

	const errorList =
		errors.length > 0
			? `
    <h3>Errors:</h3>
    <ul>
      ${errors.map((e) => `<li><strong>${e.zoneName}</strong>: ${e.error}</li>`).join('')}
    </ul>
  `
			: ''

	const html = `
    <html>
      <body style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: ${status === 'success' ? '#10b981' : status === 'partial' ? '#f59e0b' : '#ef4444'}">
          ${statusEmoji} ${scheduleName}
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
          <br>
          <a href="${env.BASE_URL}/schedules/${msg.scheduledActionId}">View schedule details</a>
        </p>
      </body>
    </html>
  `

	try {
		await resend.emails.send({
			from: `CF-Control <${env.FROM_EMAIL}>`,
			to: msg.notifyEmail,
			subject,
			html
		})
		console.log(`[Queue] Notification sent to ${msg.notifyEmail}`)
	} catch (error) {
		console.error('[Queue] Failed to send notification:', error)
		// Don't throw - notification failure shouldn't fail the run
	}
}
