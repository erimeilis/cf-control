import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import { drizzle } from 'drizzle-orm/d1';
import { cloudflareAccounts } from '$lib/server/schema';
import { getAllAccounts, parseTokens } from '$lib/server/cloudflare';
import { eq } from 'drizzle-orm';

// GET: List all accounts (both env and DB)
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
		const accounts = await getAllAccounts(platform.env);
		// Don't expose tokens in response, only partial mask
		const safeAccounts = accounts.map((acc) => ({
			id: acc.id,
			name: acc.name,
			source: acc.source,
			tokenPreview: acc.token.slice(0, 8) + '...' + acc.token.slice(-4)
		}));

		return json({ accounts: safeAccounts });
	} catch (error) {
		console.error('Error fetching accounts:', error);
		return json({ error: 'Failed to fetch accounts' }, { status: 500 });
	}
};

// POST: Add a new Cloudflare account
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
	const { name, token, note } = body as {
		name: string;
		token: string;
		note?: string;
	};

	if (!name || typeof name !== 'string' || name.trim().length === 0) {
		return json({ error: 'Account name is required' }, { status: 400 });
	}

	if (!token || typeof token !== 'string' || token.trim().length === 0) {
		return json({ error: 'API token is required' }, { status: 400 });
	}

	// Check if name conflicts with env accounts
	const envAccounts = parseTokens(platform.env.CF_TOKENS);
	const envNames = new Set(envAccounts.map((a) => a.name.toLowerCase()));
	if (envNames.has(name.trim().toLowerCase())) {
		return json({ error: 'Account name conflicts with environment account' }, { status: 400 });
	}

	const db = drizzle(platform.env.DB);
	const now = new Date();
	const id = crypto.randomUUID();

	try {
		await db.insert(cloudflareAccounts).values({
			id,
			name: name.trim(),
			token: token.trim(),
			addedBy: session.user.email,
			addedAt: now,
			note: note?.trim() || null
		});

		return json({
			account: {
				id,
				name: name.trim(),
				source: 'db',
				tokenPreview: token.slice(0, 8) + '...' + token.slice(-4)
			}
		}, { status: 201 });
	} catch (error) {
		console.error('Error adding account:', error);
		if (String(error).includes('UNIQUE constraint')) {
			return json({ error: 'Account name already exists' }, { status: 400 });
		}
		return json({ error: 'Failed to add account' }, { status: 500 });
	}
};

// DELETE: Remove a DB account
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
	const { id } = body as { id: string };

	if (!id) {
		return json({ error: 'Account ID is required' }, { status: 400 });
	}

	const db = drizzle(platform.env.DB);

	try {
		const result = await db.delete(cloudflareAccounts).where(eq(cloudflareAccounts.id, id));
		return json({ success: true });
	} catch (error) {
		console.error('Error deleting account:', error);
		return json({ error: 'Failed to delete account' }, { status: 500 });
	}
};
