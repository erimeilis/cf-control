import { json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { drizzle } from 'drizzle-orm/d1'
import { eq, desc, and } from 'drizzle-orm'
import { Cron } from 'croner'
import { getSession, isAdmin } from '$lib/server/auth'
import { scheduledActions, scheduledActionRuns, zoneSets } from '$lib/server/schema'
import type {
	UpdateScheduledActionRequest,
	ScheduledActionWithRuns,
	SchedulableActionType,
	ScheduleType,
	RunStatus
} from '$lib/types/scheduler'

/**
 * GET /api/schedules/[id] - Get a single scheduled action with runs
 */
export const GET: RequestHandler = async ({ params, platform, cookies }) => {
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

		// Get runs
		const runs = await db
			.select()
			.from(scheduledActionRuns)
			.where(eq(scheduledActionRuns.scheduledActionId, schedule.id))
			.orderBy(desc(scheduledActionRuns.startedAt))
			.limit(20)

		// Get zone set info if applicable
		let zoneSet = undefined
		if (schedule.zoneSetId) {
			const [set] = await db
				.select({
					id: zoneSets.id,
					name: zoneSets.name,
					color: zoneSets.color
				})
				.from(zoneSets)
				.where(eq(zoneSets.id, schedule.zoneSetId))
				.limit(1)
			zoneSet = set
		}

		const result: ScheduledActionWithRuns = {
			...schedule,
			actionType: schedule.actionType as SchedulableActionType,
			actionOptions: schedule.actionOptions ? JSON.parse(schedule.actionOptions) : null,
			zoneIds: schedule.zoneIds ? JSON.parse(schedule.zoneIds) : null,
			scheduleType: schedule.scheduleType as ScheduleType,
			lastRunStatus: schedule.lastRunStatus as RunStatus | null,
			recentRuns: runs.map((run) => ({
				...run,
				status: run.status as RunStatus,
				triggeredBy: (run.triggeredBy || 'cron') as 'cron' | 'manual',
				errorDetails: run.errorDetails ? JSON.parse(run.errorDetails) : null
			})),
			zoneSet
		}

		return json(result)
	} catch (err) {
		console.error('[Schedules] Get error:', err)
		return json({ error: 'Failed to get schedule' }, { status: 500 })
	}
}

/**
 * PATCH /api/schedules/[id] - Update a scheduled action
 */
export const PATCH: RequestHandler = async ({ params, request, platform, cookies }) => {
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

		// Check the schedule exists and belongs to user
		const [existing] = await db
			.select()
			.from(scheduledActions)
			.where(
				and(eq(scheduledActions.id, params.id), eq(scheduledActions.userId, session.user.id))
			)
			.limit(1)

		if (!existing) {
			return json({ error: 'Schedule not found' }, { status: 404 })
		}

		const body = (await request.json()) as UpdateScheduledActionRequest
		const now = new Date()

		// Build update object
		const updates: Record<string, unknown> = {
			updatedAt: now
		}

		if (body.name !== undefined) {
			if (!body.name.trim()) {
				return json({ error: 'Name cannot be empty' }, { status: 400 })
			}
			updates.name = body.name.trim()
		}

		if (body.description !== undefined) {
			updates.description = body.description?.trim() || null
		}

		if (body.actionType !== undefined) {
			updates.actionType = body.actionType
		}

		if (body.actionOptions !== undefined) {
			updates.actionOptions = body.actionOptions ? JSON.stringify(body.actionOptions) : null
		}

		if (body.zoneSetId !== undefined) {
			updates.zoneSetId = body.zoneSetId || null
		}

		if (body.zoneIds !== undefined) {
			updates.zoneIds = body.zoneIds ? JSON.stringify(body.zoneIds) : null
		}

		if (body.enabled !== undefined) {
			updates.enabled = body.enabled
		}

		if (body.notifyOnFailure !== undefined) {
			updates.notifyOnFailure = body.notifyOnFailure
		}

		if (body.notifyOnSuccess !== undefined) {
			updates.notifyOnSuccess = body.notifyOnSuccess
		}

		if (body.notifyEmail !== undefined) {
			updates.notifyEmail = body.notifyEmail || null
		}

		// Handle schedule changes
		let recalculateNextRun = false

		if (body.scheduleType !== undefined) {
			updates.scheduleType = body.scheduleType
			recalculateNextRun = true
		}

		if (body.cronExpression !== undefined) {
			if (body.cronExpression) {
				try {
					new Cron(body.cronExpression)
				} catch {
					return json({ error: 'Invalid cron expression' }, { status: 400 })
				}
			}
			updates.cronExpression = body.cronExpression || null
			recalculateNextRun = true
		}

		if (body.runAt !== undefined) {
			if (body.runAt) {
				const runAtDate = new Date(body.runAt)
				if (isNaN(runAtDate.getTime())) {
					return json({ error: 'Invalid run time format' }, { status: 400 })
				}
				updates.runAt = runAtDate
			} else {
				updates.runAt = null
			}
			recalculateNextRun = true
		}

		if (body.timezone !== undefined) {
			updates.timezone = body.timezone || 'UTC'
			recalculateNextRun = true
		}

		// Recalculate next run time if schedule changed
		if (recalculateNextRun) {
			const scheduleType = (updates.scheduleType || existing.scheduleType) as ScheduleType
			const cronExpression = (updates.cronExpression ?? existing.cronExpression) as string | null
			const runAt = (updates.runAt ?? existing.runAt) as Date | null
			const timezone = (updates.timezone ?? existing.timezone) as string

			if (scheduleType === 'once' && runAt) {
				updates.nextRunAt = runAt
			} else if (scheduleType === 'recurring' && cronExpression) {
				const cron = new Cron(cronExpression, { timezone })
				updates.nextRunAt = cron.nextRun() || new Date(now.getTime() + 60000)
			}
		}

		// Apply updates
		await db
			.update(scheduledActions)
			.set(updates)
			.where(eq(scheduledActions.id, params.id))

		// Return updated schedule
		const [updated] = await db
			.select()
			.from(scheduledActions)
			.where(eq(scheduledActions.id, params.id))
			.limit(1)

		return json({
			...updated,
			actionOptions: updated.actionOptions ? JSON.parse(updated.actionOptions) : null,
			zoneIds: updated.zoneIds ? JSON.parse(updated.zoneIds) : null
		})
	} catch (err) {
		console.error('[Schedules] Update error:', err)
		return json({ error: 'Failed to update schedule' }, { status: 500 })
	}
}

/**
 * DELETE /api/schedules/[id] - Delete a scheduled action
 */
export const DELETE: RequestHandler = async ({ params, platform, cookies }) => {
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

		// Check the schedule exists and belongs to user
		const [existing] = await db
			.select()
			.from(scheduledActions)
			.where(
				and(eq(scheduledActions.id, params.id), eq(scheduledActions.userId, session.user.id))
			)
			.limit(1)

		if (!existing) {
			return json({ error: 'Schedule not found' }, { status: 404 })
		}

		// Delete runs first (foreign key)
		await db
			.delete(scheduledActionRuns)
			.where(eq(scheduledActionRuns.scheduledActionId, params.id))

		// Delete the schedule
		await db.delete(scheduledActions).where(eq(scheduledActions.id, params.id))

		return json({ success: true })
	} catch (err) {
		console.error('[Schedules] Delete error:', err)
		return json({ error: 'Failed to delete schedule' }, { status: 500 })
	}
}
