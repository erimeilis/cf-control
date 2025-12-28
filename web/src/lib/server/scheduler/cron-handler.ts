/**
 * Cron Handler - Runs every minute to check for due scheduled actions
 * Implements overlap prevention by checking for running executions
 */

import type {
	D1Database,
	Queue,
	ScheduledController,
	ExecutionContext
} from '@cloudflare/workers-types'
import { drizzle } from 'drizzle-orm/d1'
import { and, eq, lte, or } from 'drizzle-orm'
import { Cron } from 'croner'
import { scheduledActions, scheduledActionRuns, zoneSetMembers } from '../schema'
import type { ScheduledActionMessage, RunStatus } from '$lib/types/scheduler'

interface Env {
	DB: D1Database
	SCHEDULED_ACTIONS_QUEUE: Queue<ScheduledActionMessage>
}

/**
 * Main cron handler - called every minute by Cloudflare
 */
export async function handleScheduledEvent(
	controller: ScheduledController,
	env: Env,
	ctx: ExecutionContext
): Promise<void> {
	console.log('[Scheduler] Cron triggered at', new Date().toISOString())

	const db = drizzle(env.DB)
	const now = new Date()

	try {
		// Find all enabled schedules that are due
		const dueSchedules = await db
			.select()
			.from(scheduledActions)
			.where(
				and(
					eq(scheduledActions.enabled, true),
					lte(scheduledActions.nextRunAt, now)
				)
			)

		console.log(`[Scheduler] Found ${dueSchedules.length} due schedule(s)`)

		for (const schedule of dueSchedules) {
			// Check for overlap - skip if already running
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
				console.log(`[Scheduler] Skipping ${schedule.name} - already running`)
				continue
			}

			// Get zone IDs to process
			let zoneIds: string[] = []

			if (schedule.zoneSetId) {
				// Get zones from zone set
				const members = await db
					.select({ zoneId: zoneSetMembers.zoneId })
					.from(zoneSetMembers)
					.where(eq(zoneSetMembers.setId, schedule.zoneSetId))

				zoneIds = members.map((m) => m.zoneId)
			} else if (schedule.zoneIds) {
				// Parse stored zone IDs
				try {
					zoneIds = JSON.parse(schedule.zoneIds)
				} catch {
					console.error(`[Scheduler] Failed to parse zoneIds for ${schedule.name}`)
					continue
				}
			}

			if (zoneIds.length === 0) {
				console.log(`[Scheduler] Skipping ${schedule.name} - no zones configured`)
				continue
			}

			// Create execution run record
			const runId = crypto.randomUUID()
			await db.insert(scheduledActionRuns).values({
				id: runId,
				scheduledActionId: schedule.id,
				startedAt: now,
				status: 'pending' as RunStatus,
				zoneCount: zoneIds.length,
				triggeredBy: 'cron'
			})

			// Parse action options
			let actionOptions = null
			if (schedule.actionOptions) {
				try {
					actionOptions = JSON.parse(schedule.actionOptions)
				} catch {
					console.error(`[Scheduler] Failed to parse actionOptions for ${schedule.name}`)
				}
			}

			// Enqueue the action for processing
			const message: ScheduledActionMessage = {
				scheduledActionId: schedule.id,
				runId,
				actionType: schedule.actionType as ScheduledActionMessage['actionType'],
				actionOptions,
				zoneIds,
				userId: schedule.userId,
				notifyEmail: schedule.notifyEmail,
				notifyOnSuccess: schedule.notifyOnSuccess ?? false,
				notifyOnFailure: schedule.notifyOnFailure ?? true
			}

			await env.SCHEDULED_ACTIONS_QUEUE.send(message)
			console.log(`[Scheduler] Enqueued ${schedule.name} with run ID ${runId}`)

			// Calculate and update next run time
			const nextRunAt = calculateNextRun(schedule)
			await db
				.update(scheduledActions)
				.set({
					lastRunAt: now,
					nextRunAt,
					updatedAt: now
				})
				.where(eq(scheduledActions.id, schedule.id))

			// Disable one-time schedules after execution
			if (schedule.scheduleType === 'once') {
				await db
					.update(scheduledActions)
					.set({
						enabled: false,
						updatedAt: now
					})
					.where(eq(scheduledActions.id, schedule.id))
			}
		}
	} catch (error) {
		console.error('[Scheduler] Error processing schedules:', error)
		throw error
	}
}

/**
 * Calculate the next run time based on schedule type
 */
function calculateNextRun(schedule: typeof scheduledActions.$inferSelect): Date {
	const now = new Date()

	if (schedule.scheduleType === 'once') {
		// One-time schedules don't need a next run, but set far future
		return new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000)
	}

	if (schedule.cronExpression) {
		try {
			const cron = new Cron(schedule.cronExpression, {
				timezone: schedule.timezone ?? 'UTC'
			})
			const next = cron.nextRun()
			if (next) {
				return next
			}
		} catch (error) {
			console.error(`[Scheduler] Invalid cron expression: ${schedule.cronExpression}`)
		}
	}

	// Fallback: 1 hour from now
	return new Date(now.getTime() + 60 * 60 * 1000)
}
