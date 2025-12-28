import { json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { drizzle } from 'drizzle-orm/d1'
import { eq, desc } from 'drizzle-orm'
import { Cron } from 'croner'
import { getSession, isAdmin } from '$lib/server/auth'
import { scheduledActions, scheduledActionRuns, zoneSets } from '$lib/server/schema'
import type {
	CreateScheduledActionRequest,
	ScheduledActionWithRuns,
	SchedulableActionType,
	ScheduleType,
	RunStatus
} from '$lib/types/scheduler'

/**
 * GET /api/schedules - List all scheduled actions for current user
 */
export const GET: RequestHandler = async ({ platform, cookies }) => {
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

		// Get all schedules for this user
		const schedules = await db
			.select()
			.from(scheduledActions)
			.where(eq(scheduledActions.userId, session.user.id))
			.orderBy(desc(scheduledActions.createdAt))

		// Get recent runs for each schedule
		const schedulesWithRuns: ScheduledActionWithRuns[] = await Promise.all(
			schedules.map(async (schedule) => {
				const runs = await db
					.select()
					.from(scheduledActionRuns)
					.where(eq(scheduledActionRuns.scheduledActionId, schedule.id))
					.orderBy(desc(scheduledActionRuns.startedAt))
					.limit(5)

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

				return {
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
				} as ScheduledActionWithRuns
			})
		)

		return json({
			actions: schedulesWithRuns,
			total: schedulesWithRuns.length
		})
	} catch (err) {
		console.error('[Schedules] List error:', err)
		return json({ error: 'Failed to load schedules' }, { status: 500 })
	}
}

/**
 * POST /api/schedules - Create a new scheduled action
 */
export const POST: RequestHandler = async ({ request, platform, cookies }) => {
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

	const body = (await request.json()) as CreateScheduledActionRequest

	// Validation
	if (!body.name?.trim()) {
		return json({ error: 'Name is required' }, { status: 400 })
	}

	if (!body.actionType) {
		return json({ error: 'Action type is required' }, { status: 400 })
	}

	if (!body.scheduleType) {
		return json({ error: 'Schedule type is required' }, { status: 400 })
	}

	// Must have either zoneSetId or zoneIds
	if (!body.zoneSetId && (!body.zoneIds || body.zoneIds.length === 0)) {
		return json({ error: 'Either zoneSetId or zoneIds is required' }, { status: 400 })
	}

	// Validate schedule configuration
	if (body.scheduleType === 'recurring') {
		if (!body.cronExpression) {
			return json({ error: 'Cron expression is required for recurring schedules' }, { status: 400 })
		}

		// Validate cron expression
		try {
			new Cron(body.cronExpression)
		} catch {
			return json({ error: 'Invalid cron expression' }, { status: 400 })
		}
	} else if (body.scheduleType === 'once') {
		if (!body.runAt) {
			return json({ error: 'Run time is required for one-time schedules' }, { status: 400 })
		}

		const runAtDate = new Date(body.runAt)
		if (isNaN(runAtDate.getTime())) {
			return json({ error: 'Invalid run time format' }, { status: 400 })
		}

		if (runAtDate <= new Date()) {
			return json({ error: 'Run time must be in the future' }, { status: 400 })
		}
	}

	try {
		const db = drizzle(platform.env.DB)
		const now = new Date()
		const id = crypto.randomUUID()

		// Calculate next run time
		let nextRunAt: Date
		if (body.scheduleType === 'once') {
			nextRunAt = new Date(body.runAt!)
		} else {
			const cron = new Cron(body.cronExpression!, {
				timezone: body.timezone || 'UTC'
			})
			nextRunAt = cron.nextRun() || new Date(now.getTime() + 60000)
		}

		// Create the scheduled action
		await db.insert(scheduledActions).values({
			id,
			userId: session.user.id,
			name: body.name.trim(),
			description: body.description?.trim() || null,
			actionType: body.actionType,
			actionOptions: body.actionOptions ? JSON.stringify(body.actionOptions) : null,
			zoneSetId: body.zoneSetId || null,
			zoneIds: body.zoneIds ? JSON.stringify(body.zoneIds) : null,
			scheduleType: body.scheduleType,
			cronExpression: body.cronExpression || null,
			runAt: body.scheduleType === 'once' ? new Date(body.runAt!) : null,
			timezone: body.timezone || 'UTC',
			enabled: true,
			nextRunAt,
			runCount: 0,
			notifyOnFailure: body.notifyOnFailure ?? true,
			notifyOnSuccess: body.notifyOnSuccess ?? false,
			// Default to user's email if notifications enabled but no email provided
			notifyEmail: body.notifyEmail || ((body.notifyOnFailure || body.notifyOnSuccess) ? session.user.email : null),
			createdAt: now,
			updatedAt: now
		})

		// Return the created schedule
		const [created] = await db
			.select()
			.from(scheduledActions)
			.where(eq(scheduledActions.id, id))
			.limit(1)

		return json(
			{
				...created,
				actionOptions: created.actionOptions ? JSON.parse(created.actionOptions) : null,
				zoneIds: created.zoneIds ? JSON.parse(created.zoneIds) : null
			},
			{ status: 201 }
		)
	} catch (err) {
		console.error('[Schedules] Create error:', err)
		return json({ error: 'Failed to create schedule' }, { status: 500 })
	}
}
