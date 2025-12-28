import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import { drizzle } from 'drizzle-orm/d1';
import { zoneSets, zoneSetMembers } from '$lib/server/schema';
import { eq, desc } from 'drizzle-orm';

// GET: List all zone sets for current user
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
		// Get all sets for this user
		const sets = await db
			.select()
			.from(zoneSets)
			.where(eq(zoneSets.userId, session.user.id))
			.orderBy(desc(zoneSets.updatedAt));

		// Get member counts for each set
		const setsWithCounts = await Promise.all(
			sets.map(async (set) => {
				const members = await db
					.select()
					.from(zoneSetMembers)
					.where(eq(zoneSetMembers.setId, set.id));

				return {
					...set,
					memberCount: members.length,
					members
				};
			})
		);

		return json({ sets: setsWithCounts });
	} catch (error) {
		console.error('Error fetching zone sets:', error);
		return json({ error: 'Failed to fetch zone sets' }, { status: 500 });
	}
};

// POST: Create a new zone set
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
	const { name, description, color, zones } = body as {
		name: string;
		description?: string;
		color?: string;
		zones: Array<{ zoneId: string; zoneName: string; accountName?: string }>;
	};

	if (!name || typeof name !== 'string' || name.trim().length === 0) {
		return json({ error: 'Name is required' }, { status: 400 });
	}

	if (!zones || !Array.isArray(zones) || zones.length === 0) {
		return json({ error: 'At least one zone is required' }, { status: 400 });
	}

	const db = drizzle(platform.env.DB);
	const now = new Date();
	const setId = crypto.randomUUID();

	try {
		// Create the set
		await db.insert(zoneSets).values({
			id: setId,
			userId: session.user.id,
			name: name.trim(),
			description: description?.trim() || null,
			color: color || '#F59E0B',
			createdAt: now,
			updatedAt: now
		});

		// Add members
		for (const zone of zones) {
			await db.insert(zoneSetMembers).values({
				id: crypto.randomUUID(),
				setId,
				zoneId: zone.zoneId,
				zoneName: zone.zoneName,
				accountName: zone.accountName || null,
				addedAt: now
			});
		}

		// Return the created set with members
		const [createdSet] = await db
			.select()
			.from(zoneSets)
			.where(eq(zoneSets.id, setId));

		const members = await db
			.select()
			.from(zoneSetMembers)
			.where(eq(zoneSetMembers.setId, setId));

		return json({
			set: {
				...createdSet,
				memberCount: members.length,
				members
			}
		}, { status: 201 });
	} catch (error) {
		console.error('Error creating zone set:', error);
		return json({ error: 'Failed to create zone set' }, { status: 500 });
	}
};
