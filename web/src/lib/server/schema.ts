import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

// Better Auth tables (use integer with mode: 'timestamp' for D1 compatibility)
export const user = sqliteTable('user', {
	id: text('id').primaryKey(),
	name: text('name'),
	email: text('email').notNull().unique(),
	emailVerified: integer('emailVerified', { mode: 'boolean' }).notNull(),
	image: text('image'),
	createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
	updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull()
})

export const session = sqliteTable('session', {
	id: text('id').primaryKey(),
	expiresAt: integer('expiresAt', { mode: 'timestamp' }).notNull(),
	token: text('token').notNull().unique(),
	createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
	updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull(),
	ipAddress: text('ipAddress'),
	userAgent: text('userAgent'),
	userId: text('userId').notNull().references(() => user.id)
})

export const account = sqliteTable('account', {
	id: text('id').primaryKey(),
	accountId: text('accountId').notNull(),
	providerId: text('providerId').notNull(),
	userId: text('userId').notNull().references(() => user.id),
	accessToken: text('accessToken'),
	refreshToken: text('refreshToken'),
	idToken: text('idToken'),
	accessTokenExpiresAt: integer('accessTokenExpiresAt', { mode: 'timestamp' }),
	refreshTokenExpiresAt: integer('refreshTokenExpiresAt', { mode: 'timestamp' }),
	scope: text('scope'),
	password: text('password'),
	createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
	updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull()
})

export const verification = sqliteTable('verification', {
	id: text('id').primaryKey(),
	identifier: text('identifier').notNull(),
	value: text('value').notNull(),
	expiresAt: integer('expiresAt', { mode: 'timestamp' }).notNull(),
	createdAt: integer('createdAt', { mode: 'timestamp' }),
	updatedAt: integer('updatedAt', { mode: 'timestamp' })
})

// Custom: Dynamic admin management
export const adminUsers = sqliteTable('adminUsers', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	email: text('email').notNull().unique(),
	addedBy: text('addedBy').notNull(),
	addedAt: text('addedAt').notNull(),
	note: text('note')
})

// Custom: Dynamic Cloudflare account management (additional to .env accounts)
export const cloudflareAccounts = sqliteTable('cloudflareAccounts', {
	id: text('id').primaryKey(),
	name: text('name').notNull().unique(),
	token: text('token').notNull(),
	addedBy: text('addedBy').notNull(),
	addedAt: integer('addedAt', { mode: 'timestamp' }).notNull(),
	note: text('note')
})

// Zone Sets: Named collections of zones for quick selection
export const zoneSets = sqliteTable('zoneSets', {
	id: text('id').primaryKey(),
	userId: text('userId').notNull().references(() => user.id),
	name: text('name').notNull(),
	description: text('description'),
	color: text('color').default('#F59E0B'),
	createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
	updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull()
})

// Zone Set Members: Many-to-many relationship between sets and zones
export const zoneSetMembers = sqliteTable('zoneSetMembers', {
	id: text('id').primaryKey(),
	setId: text('setId').notNull().references(() => zoneSets.id),
	zoneId: text('zoneId').notNull(),
	zoneName: text('zoneName').notNull(),
	accountName: text('accountName'),
	addedAt: integer('addedAt', { mode: 'timestamp' }).notNull()
})

// Action History: Audit log for mass actions
export const actionHistory = sqliteTable('actionHistory', {
	id: text('id').primaryKey(),
	userId: text('userId').notNull().references(() => user.id),
	userEmail: text('userEmail').notNull(),
	actionType: text('actionType').notNull(),
	actionName: text('actionName').notNull(),
	zoneCount: integer('zoneCount').notNull(),
	successCount: integer('successCount').notNull().default(0),
	errorCount: integer('errorCount').notNull().default(0),
	duration: integer('duration'),
	details: text('details'),
	createdAt: integer('createdAt', { mode: 'timestamp' }).notNull()
})

// Scheduled Actions: Cron-like scheduling for mass zone actions
export const scheduledActions = sqliteTable('scheduledActions', {
	id: text('id').primaryKey(),
	userId: text('userId').notNull().references(() => user.id),
	name: text('name').notNull(),
	description: text('description'),

	// What to execute
	actionType: text('actionType').notNull(),
	actionOptions: text('actionOptions'), // JSON

	// Target zones
	zoneSetId: text('zoneSetId').references(() => zoneSets.id),
	zoneIds: text('zoneIds'), // JSON array

	// Schedule definition
	scheduleType: text('scheduleType').notNull(), // 'once' | 'recurring'
	cronExpression: text('cronExpression'),
	runAt: integer('runAt', { mode: 'timestamp' }),
	timezone: text('timezone').default('UTC'),

	// State tracking
	enabled: integer('enabled', { mode: 'boolean' }).default(true),
	lastRunAt: integer('lastRunAt', { mode: 'timestamp' }),
	lastRunStatus: text('lastRunStatus'), // 'success' | 'partial' | 'failed'
	nextRunAt: integer('nextRunAt', { mode: 'timestamp' }).notNull(),
	runCount: integer('runCount').default(0),

	// Notification preferences
	notifyOnFailure: integer('notifyOnFailure', { mode: 'boolean' }).default(true),
	notifyOnSuccess: integer('notifyOnSuccess', { mode: 'boolean' }).default(false),
	notifyEmail: text('notifyEmail'),

	// Metadata
	createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
	updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull()
})

// Scheduled Action Runs: Execution history for each run
export const scheduledActionRuns = sqliteTable('scheduledActionRuns', {
	id: text('id').primaryKey(),
	scheduledActionId: text('scheduledActionId').notNull().references(() => scheduledActions.id),

	// Timing
	startedAt: integer('startedAt', { mode: 'timestamp' }).notNull(),
	completedAt: integer('completedAt', { mode: 'timestamp' }),

	// Results
	status: text('status').notNull(), // 'pending' | 'running' | 'success' | 'partial' | 'failed'
	zoneCount: integer('zoneCount'),
	successCount: integer('successCount'),
	errorCount: integer('errorCount'),
	errorDetails: text('errorDetails'), // JSON

	// Metadata
	triggeredBy: text('triggeredBy').default('cron') // 'cron' | 'manual'
})
