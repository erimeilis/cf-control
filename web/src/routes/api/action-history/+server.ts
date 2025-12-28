import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import { drizzle } from 'drizzle-orm/d1';
import { actionHistory } from '$lib/server/schema';
import { eq, desc } from 'drizzle-orm';

// GET: List action history for current user
export const GET: RequestHandler = async ({ platform, cookies, url }) => {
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

	const db = drizzle(platform.env.DB);
	const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 100);

	try {
		const history = await db
			.select()
			.from(actionHistory)
			.where(eq(actionHistory.userId, session.user.id))
			.orderBy(desc(actionHistory.createdAt))
			.limit(limit);

		return json({ history });
	} catch (error) {
		console.error('Error fetching action history:', error);
		return json({ error: 'Failed to fetch action history' }, { status: 500 });
	}
};

// POST: Record a new action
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
	const { actionType, actionName, zoneCount, successCount, errorCount, duration, details } =
		body as {
			actionType: string;
			actionName: string;
			zoneCount: number;
			successCount: number;
			errorCount: number;
			duration?: number;
			details?: Array<{ zoneId: string; zoneName: string; status: string; message?: string }>;
		};

	if (!actionType || !actionName || zoneCount === undefined) {
		return json({ error: 'Missing required fields' }, { status: 400 });
	}

	const db = drizzle(platform.env.DB);
	const id = crypto.randomUUID();
	const now = new Date();

	try {
		await db.insert(actionHistory).values({
			id,
			userId: session.user.id,
			userEmail: session.user.email,
			actionType,
			actionName,
			zoneCount,
			successCount: successCount || 0,
			errorCount: errorCount || 0,
			duration: duration || null,
			details: details ? JSON.stringify(details) : null,
			createdAt: now
		});

		return json({ success: true, id }, { status: 201 });
	} catch (error) {
		console.error('Error recording action:', error);
		return json({ error: 'Failed to record action' }, { status: 500 });
	}
};
