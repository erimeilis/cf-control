import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import { drizzle } from 'drizzle-orm/d1';
import { adminUsers } from '$lib/server/schema';
import { eq } from 'drizzle-orm';

interface AdminUser {
	id?: number;
	email: string;
	source: 'env' | 'db';
	addedBy?: string;
	addedAt?: string;
	note?: string | null;
}

function getEnvAdmins(adminEmails: string): AdminUser[] {
	return adminEmails
		.split(',')
		.map((e) => e.trim().toLowerCase())
		.filter((e) => e.length > 0)
		.map((email) => ({
			email,
			source: 'env' as const
		}));
}

// GET: List all admins (both env and DB)
export const GET: RequestHandler = async ({ platform, cookies }) => {
	if (!platform?.env) {
		return json({ error: 'Platform not available' }, { status: 500 });
	}

	const session = await getSession(platform.env, cookies);
	if (!session?.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const userIsAdmin = await isAdmin(platform.env, session.user.email);
	if (!userIsAdmin) {
		return json({ error: 'Access denied' }, { status: 403 });
	}

	try {
		// Get env admins
		const envAdmins = getEnvAdmins(platform.env.ADMIN_EMAILS || '');

		// Get DB admins
		const db = drizzle(platform.env.DB);
		let dbAdmins: AdminUser[] = [];
		try {
			const dbResults = await db.select().from(adminUsers);
			dbAdmins = dbResults.map((admin) => ({
				id: admin.id,
				email: admin.email,
				source: 'db' as const,
				addedBy: admin.addedBy,
				addedAt: admin.addedAt,
				note: admin.note
			}));
		} catch {
			// Table might not exist
		}

		// Merge, env admins first (filter out duplicates from DB)
		const envEmails = new Set(envAdmins.map((a) => a.email.toLowerCase()));
		const uniqueDbAdmins = dbAdmins.filter(
			(a) => !envEmails.has(a.email.toLowerCase())
		);

		return json({ admins: [...envAdmins, ...uniqueDbAdmins] });
	} catch (error) {
		console.error('Error fetching admins:', error);
		return json({ error: 'Failed to fetch admins' }, { status: 500 });
	}
};

// POST: Add a new admin
export const POST: RequestHandler = async ({ request, platform, cookies }) => {
	if (!platform?.env) {
		return json({ error: 'Platform not available' }, { status: 500 });
	}

	const session = await getSession(platform.env, cookies);
	if (!session?.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const userIsAdmin = await isAdmin(platform.env, session.user.email);
	if (!userIsAdmin) {
		return json({ error: 'Access denied' }, { status: 403 });
	}

	const body = await request.json();
	const { email, note } = body as { email: string; note?: string };

	if (!email || typeof email !== 'string' || !email.includes('@')) {
		return json({ error: 'Valid email is required' }, { status: 400 });
	}

	const normalizedEmail = email.trim().toLowerCase();

	// Check if email conflicts with env admins
	const envAdmins = getEnvAdmins(platform.env.ADMIN_EMAILS || '');
	if (envAdmins.some((a) => a.email === normalizedEmail)) {
		return json({ error: 'Email is already an environment admin' }, { status: 400 });
	}

	const db = drizzle(platform.env.DB);

	try {
		await db.insert(adminUsers).values({
			email: normalizedEmail,
			addedBy: session.user.email,
			addedAt: new Date().toISOString(),
			note: note?.trim() || null
		});

		// Get the created record
		const [created] = await db
			.select()
			.from(adminUsers)
			.where(eq(adminUsers.email, normalizedEmail));

		return json({
			admin: {
				id: created.id,
				email: created.email,
				source: 'db',
				addedBy: created.addedBy,
				addedAt: created.addedAt,
				note: created.note
			}
		}, { status: 201 });
	} catch (error) {
		console.error('Error adding admin:', error);
		if (String(error).includes('UNIQUE constraint')) {
			return json({ error: 'Email already exists as admin' }, { status: 400 });
		}
		return json({ error: 'Failed to add admin' }, { status: 500 });
	}
};

// DELETE: Remove a DB admin
export const DELETE: RequestHandler = async ({ request, platform, cookies }) => {
	if (!platform?.env) {
		return json({ error: 'Platform not available' }, { status: 500 });
	}

	const session = await getSession(platform.env, cookies);
	if (!session?.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const userIsAdmin = await isAdmin(platform.env, session.user.email);
	if (!userIsAdmin) {
		return json({ error: 'Access denied' }, { status: 403 });
	}

	const body = await request.json();
	const { id } = body as { id: number };

	if (!id) {
		return json({ error: 'Admin ID is required' }, { status: 400 });
	}

	const db = drizzle(platform.env.DB);

	try {
		// Make sure they're not removing themselves
		const [admin] = await db.select().from(adminUsers).where(eq(adminUsers.id, id));
		if (admin && admin.email.toLowerCase() === session.user.email.toLowerCase()) {
			return json({ error: 'You cannot remove yourself' }, { status: 400 });
		}

		await db.delete(adminUsers).where(eq(adminUsers.id, id));
		return json({ success: true });
	} catch (error) {
		console.error('Error deleting admin:', error);
		return json({ error: 'Failed to delete admin' }, { status: 500 });
	}
};
