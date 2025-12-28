import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import { drizzle } from 'drizzle-orm/d1';
import { zoneSets, zoneSetMembers } from '$lib/server/schema';
import { eq, desc } from 'drizzle-orm';

// GET: Export all zone sets as JSON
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

	const db = drizzle(platform.env.DB);

	try {
		const sets = await db
			.select()
			.from(zoneSets)
			.where(eq(zoneSets.userId, session.user.id))
			.orderBy(desc(zoneSets.updatedAt));

		const exportData = await Promise.all(
			sets.map(async (set) => {
				const members = await db
					.select()
					.from(zoneSetMembers)
					.where(eq(zoneSetMembers.setId, set.id));

				return {
					name: set.name,
					description: set.description,
					color: set.color,
					zones: members.map((m) => ({
						zoneId: m.zoneId,
						zoneName: m.zoneName,
						accountName: m.accountName
					}))
				};
			})
		);

		return new Response(JSON.stringify({ version: 1, sets: exportData }, null, 2), {
			headers: {
				'Content-Type': 'application/json',
				'Content-Disposition': `attachment; filename="cf-control-zone-sets-${new Date().toISOString().split('T')[0]}.json"`
			}
		});
	} catch (error) {
		console.error('Error exporting zone sets:', error);
		return json({ error: 'Failed to export zone sets' }, { status: 500 });
	}
};
