/**
 * Scheduled Actions Types
 * Cloudflare Queues + Cron Triggers for scheduled mass zone actions
 */

// Schedule types
export type ScheduleType = 'once' | 'recurring'

// Run status
export type RunStatus = 'pending' | 'running' | 'success' | 'partial' | 'failed'

// Trigger source
export type TriggerSource = 'cron' | 'manual'

// Action types available for scheduling
export type SchedulableActionType =
	| 'purge-all'
	| 'purge-url'
	| 'purge-tag'
	| 'purge-prefix'
	| 'dev-mode-on'
	| 'dev-mode-off'
	| 'attack-mode-on'
	| 'attack-mode-off'

// Options for different action types
export interface PurgeAllOptions {
	// No additional options needed
}

export interface PurgeUrlOptions {
	urls: string[]
}

export interface PurgeTagOptions {
	tags: string[]
}

export interface PurgePrefixOptions {
	prefixes: string[]
}

export interface DevModeOptions {
	// No additional options needed
}

export interface AttackModeOptions {
	// No additional options needed
}

export type ActionOptions =
	| PurgeAllOptions
	| PurgeUrlOptions
	| PurgeTagOptions
	| PurgePrefixOptions
	| DevModeOptions
	| AttackModeOptions

// Queue message structure
export interface ScheduledActionMessage {
	scheduledActionId: string
	runId: string
	actionType: SchedulableActionType
	actionOptions: ActionOptions | null
	zoneIds: string[]
	userId: string
	notifyEmail: string | null
	notifyOnSuccess: boolean
	notifyOnFailure: boolean
}

// Scheduled action from database (with parsed JSON fields)
export interface ScheduledAction {
	id: string
	userId: string
	name: string
	description: string | null
	actionType: SchedulableActionType
	actionOptions: ActionOptions | null
	zoneSetId: string | null
	zoneIds: string[] | null
	scheduleType: ScheduleType
	cronExpression: string | null
	runAt: Date | null
	timezone: string | null
	enabled: boolean | null
	lastRunAt: Date | null
	lastRunStatus: RunStatus | null
	nextRunAt: Date
	runCount: number | null
	notifyOnFailure: boolean | null
	notifyOnSuccess: boolean | null
	notifyEmail: string | null
	createdAt: Date
	updatedAt: Date
}

// Scheduled action run from database
export interface ScheduledActionRun {
	id: string
	scheduledActionId: string
	startedAt: Date
	completedAt: Date | null
	status: RunStatus
	zoneCount: number | null
	successCount: number | null
	errorCount: number | null
	errorDetails: ZoneError[] | null
	triggeredBy: TriggerSource
}

// Zone error details
export interface ZoneError {
	zoneId: string
	zoneName: string
	error: string
}

// Create scheduled action request
export interface CreateScheduledActionRequest {
	name: string
	description?: string
	actionType: SchedulableActionType
	actionOptions?: ActionOptions
	zoneSetId?: string
	zoneIds?: string[]
	scheduleType: ScheduleType
	cronExpression?: string
	runAt?: string // ISO date string for one-time
	timezone?: string
	notifyOnFailure?: boolean
	notifyOnSuccess?: boolean
	notifyEmail?: string
}

// Update scheduled action request
export interface UpdateScheduledActionRequest {
	name?: string
	description?: string
	actionType?: SchedulableActionType
	actionOptions?: ActionOptions
	zoneSetId?: string
	zoneIds?: string[]
	scheduleType?: ScheduleType
	cronExpression?: string
	runAt?: string
	timezone?: string
	enabled?: boolean
	notifyOnFailure?: boolean
	notifyOnSuccess?: boolean
	notifyEmail?: string
}

// API response types
export interface ScheduledActionWithRuns extends ScheduledAction {
	recentRuns: ScheduledActionRun[]
	zoneSet?: {
		id: string
		name: string
		color: string | null
	}
}

export interface ScheduledActionsListResponse {
	actions: ScheduledActionWithRuns[]
	total: number
}

// Email notification payload
export interface NotificationPayload {
	scheduledActionName: string
	status: RunStatus
	successCount: number
	errorCount: number
	zoneCount: number
	duration: number
	errors?: ZoneError[]
	runAt: Date
}

// Cron validation result
export interface CronValidationResult {
	valid: boolean
	error?: string
	nextRuns?: Date[]
}
