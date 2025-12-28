import { json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { drizzle } from 'drizzle-orm/d1'
import { eq, and, or } from 'drizzle-orm'
import { getSession, isAdmin } from '$lib/server/auth'
import { scheduledActions, scheduledActionRuns, zoneSetMembers } from '$lib/server/schema'
import type { ScheduledActionMessage, RunStatus } from '$lib/types/scheduler'

/**
 * POST /api/schedules/[id]/trigger - Manually trigger a scheduled action
 */
export const POST: RequestHandler = async ({ params, platform, cookies }) => {
	if (!platform?.env) {
		return json({ error: 'Platform not available' }, { status: 500 })
	}

	const session = await getSession(platform.env, cookies)
	if (!session?.user) {
		return json({ error: 'Unauthorized' }, { status: 401 })
	}

	const userIsAdmin = await isAdmin(platform.env, session.user.email)
	if (!userIsAdmin) {
		return json({ error: 'Access denied' }, { status: 403 })
	}

	try {
		const db = drizzle(platform.env.DB)
		const now = new Date()

		// Get the schedule
		const [schedule] = await db
			.select()
			.from(scheduledActions)
			.where(
				and(eq(scheduledActions.id, params.id), eq(scheduledActions.userId, session.user.id))
			)
			.limit(1)

		if (!schedule) {
			return json({ error: 'Schedule not found' }, { status: 404 })
		}

		// Check for overlap - don't trigger if already running
		const runningExecution = await db
			.select()
			.from(scheduledActionRuns)
			.where(
				and(
					eq(scheduledActionRuns.scheduledActionId, schedule.id),
					or(
						eq(scheduledActionRuns.status, 'pending'),
						eq(scheduledActionRuns.status, 'running')
					)
				)
			)
			.limit(1)

		if (runningExecution.length > 0) {
			return json({ error: 'Schedule is already running' }, { status: 409 })
		}

		// Get zone IDs
		let zoneIds: string[] = []

		if (schedule.zoneSetId) {
			const members = await db
				.select({ zoneId: zoneSetMembers.zoneId })
				.from(zoneSetMembers)
				.where(eq(zoneSetMembers.setId, schedule.zoneSetId))

			zoneIds = members.map((m) => m.zoneId)
		} else if (schedule.zoneIds) {
			try {
				zoneIds = JSON.parse(schedule.zoneIds)
			} catch {
				return json({ error: 'Failed to parse zone IDs' }, { status: 400 })
			}
		}

		if (zoneIds.length === 0) {
			return json({ error: 'No zones configured for this schedule' }, { status: 400 })
		}

		// Create execution run record
		const runId = crypto.randomUUID()
		await db.insert(scheduledActionRuns).values({
			id: runId,
			scheduledActionId: schedule.id,
			startedAt: now,
			status: 'pending' as RunStatus,
			zoneCount: zoneIds.length,
			triggeredBy: 'manual'
		})

		// Parse action options
		let actionOptions = null
		if (schedule.actionOptions) {
			try {
				actionOptions = JSON.parse(schedule.actionOptions)
			} catch {
				console.error('[Trigger] Failed to parse actionOptions')
			}
		}

		// Determine notification email - fallback to user's email if notifications enabled but no email set
		const notifyOnSuccess = schedule.notifyOnSuccess ?? false
		const notifyOnFailure = schedule.notifyOnFailure ?? true
		const notifyEmail = schedule.notifyEmail || ((notifyOnSuccess || notifyOnFailure) ? session.user.email : null)

		// Enqueue the action for processing
		const message: ScheduledActionMessage = {
			scheduledActionId: schedule.id,
			runId,
			actionType: schedule.actionType as ScheduledActionMessage['actionType'],
			actionOptions,
			zoneIds,
			userId: schedule.userId,
			notifyEmail,
			notifyOnSuccess,
			notifyOnFailure
		}

		// In local dev, Queue may not be available between separate workers
		// Check if queue binding exists and is functional
		if (!platform.env.SCHEDULED_ACTIONS_QUEUE) {
			console.warn('[Trigger] Queue binding not available - local dev mode')
			// In production, this would be an error. In dev, we could process inline.
			return json({ error: 'Queue not available. In local dev, run both workers with shared queue.' }, { status: 503 })
		}

		try {
			await platform.env.SCHEDULED_ACTIONS_QUEUE.send(message)
		} catch (queueError) {
			console.error('[Trigger] Queue send failed:', queueError)
			// In local dev, the queue might exist but not work between workers
			return json({
				error: 'Failed to queue action. In local dev, queues may not work between separate workers.',
				details: queueError instanceof Error ? queueError.message : 'Unknown queue error'
			}, { status: 503 })
		}

		// Update last run time (but not nextRunAt for manual triggers)
		await db
			.update(scheduledActions)
			.set({
				lastRunAt: now,
				updatedAt: now
			})
			.where(eq(scheduledActions.id, schedule.id))

		return json({
			success: true,
			runId,
			message: `Triggered "${schedule.name}" for ${zoneIds.length} zone(s)`
		})
	} catch (err) {
		console.error('[Schedules] Trigger error:', err)
		return json({ error: 'Failed to trigger schedule' }, { status: 500 })
	}
}
