import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import { drizzle } from 'drizzle-orm/d1';
import { zoneSets, zoneSetMembers } from '$lib/server/schema';
import { eq, and } from 'drizzle-orm';

// GET: Get a specific zone set with members
export const GET: RequestHandler = async ({ params, platform, cookies }) => {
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
	const { id } = params;

	try {
		// Get the set (ensuring it belongs to this user)
		const [set] = await db
			.select()
			.from(zoneSets)
			.where(and(eq(zoneSets.id, id), eq(zoneSets.userId, session.user.id)));

		if (!set) {
			return json({ error: 'Zone set not found' }, { status: 404 });
		}

		// Get members
		const members = await db
			.select()
			.from(zoneSetMembers)
			.where(eq(zoneSetMembers.setId, id));

		return json({
			set: {
				...set,
				memberCount: members.length,
				members
			}
		});
	} catch (error) {
		console.error('Error fetching zone set:', error);
		return json({ error: 'Failed to fetch zone set' }, { status: 500 });
	}
};

// PATCH: Update a zone set (name, description, color, or members)
export const PATCH: RequestHandler = async ({ params, request, platform, cookies }) => {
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
	const { id } = params;

	// Verify ownership
	const [existing] = await db
		.select()
		.from(zoneSets)
		.where(and(eq(zoneSets.id, id), eq(zoneSets.userId, session.user.id)));

	if (!existing) {
		return json({ error: 'Zone set not found' }, { status: 404 });
	}

	const body = await request.json();
	const { name, description, color, zones } = body as {
		name?: string;
		description?: string;
		color?: string;
		zones?: Array<{ zoneId: string; zoneName: string; accountName?: string }>;
	};

	const now = new Date();

	try {
		// Update the set metadata if provided
		const updates: Record<string, unknown> = { updatedAt: now };
		if (name !== undefined) updates.name = name.trim();
		if (description !== undefined) updates.description = description?.trim() || null;
		if (color !== undefined) updates.color = color;

		await db
			.update(zoneSets)
			.set(updates)
			.where(eq(zoneSets.id, id));

		// If zones are provided, replace all members
		if (zones !== undefined) {
			// Delete existing members
			await db.delete(zoneSetMembers).where(eq(zoneSetMembers.setId, id));

			// Add new members
			for (const zone of zones) {
				await db.insert(zoneSetMembers).values({
					id: crypto.randomUUID(),
					setId: id,
					zoneId: zone.zoneId,
					zoneName: zone.zoneName,
					accountName: zone.accountName || null,
					addedAt: now
				});
			}
		}

		// Return updated set
		const [updatedSet] = await db
			.select()
			.from(zoneSets)
			.where(eq(zoneSets.id, id));

		const members = await db
			.select()
			.from(zoneSetMembers)
			.where(eq(zoneSetMembers.setId, id));

		return json({
			set: {
				...updatedSet,
				memberCount: members.length,
				members
			}
		});
	} catch (error) {
		console.error('Error updating zone set:', error);
		return json({ error: 'Failed to update zone set' }, { status: 500 });
	}
};

// DELETE: Delete a zone set and its members
export const DELETE: RequestHandler = async ({ params, platform, cookies }) => {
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
	const { id } = params;

	// Verify ownership
	const [existing] = await db
		.select()
		.from(zoneSets)
		.where(and(eq(zoneSets.id, id), eq(zoneSets.userId, session.user.id)));

	if (!existing) {
		return json({ error: 'Zone set not found' }, { status: 404 });
	}

	try {
		// Delete members first (or CASCADE will handle it)
		await db.delete(zoneSetMembers).where(eq(zoneSetMembers.setId, id));

		// Delete the set
		await db.delete(zoneSets).where(eq(zoneSets.id, id));

		return json({ success: true });
	} catch (error) {
		console.error('Error deleting zone set:', error);
		return json({ error: 'Failed to delete zone set' }, { status: 500 });
	}
};
