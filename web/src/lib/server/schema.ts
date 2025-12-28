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
