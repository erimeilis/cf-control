import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import { drizzle } from 'drizzle-orm/d1';
import { zoneSets, zoneSetMembers } from '$lib/server/schema';

interface ImportZone {
	zoneId: string;
	zoneName: string;
	accountName?: string;
}

interface ImportSet {
	name: string;
	description?: string;
	color?: string;
	zones: ImportZone[];
}

interface ImportData {
	version: number;
	sets: ImportSet[];
}

// POST: Import zone sets from JSON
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

	let data: ImportData;
	try {
		data = await request.json();
	} catch {
		return json({ error: 'Invalid JSON' }, { status: 400 });
	}

	if (!data.sets || !Array.isArray(data.sets)) {
		return json({ error: 'Invalid format: missing sets array' }, { status: 400 });
	}

	const db = drizzle(platform.env.DB);
	const now = new Date();
	const results = { imported: 0, skipped: 0, errors: [] as string[] };

	for (const set of data.sets) {
		if (!set.name || typeof set.name !== 'string') {
			results.errors.push('Set missing name');
			results.skipped++;
			continue;
		}

		if (!set.zones || !Array.isArray(set.zones) || set.zones.length === 0) {
			results.errors.push(`Set "${set.name}" has no zones`);
			results.skipped++;
			continue;
		}

		const setId = crypto.randomUUID();

		try {
			await db.insert(zoneSets).values({
				id: setId,
				userId: session.user.id,
				name: set.name,
				description: set.description || null,
				color: set.color || '#F59E0B',
				createdAt: now,
				updatedAt: now
			});

			for (const zone of set.zones) {
				if (!zone.zoneId || !zone.zoneName) continue;

				await db.insert(zoneSetMembers).values({
					id: crypto.randomUUID(),
					setId,
					zoneId: zone.zoneId,
					zoneName: zone.zoneName,
					accountName: zone.accountName || null,
					addedAt: now
				});
			}

			results.imported++;
		} catch (error) {
			console.error('Error importing set:', error);
			results.errors.push(`Failed to import "${set.name}"`);
			results.skipped++;
		}
	}

	return json({
		success: true,
		imported: results.imported,
		skipped: results.skipped,
		errors: results.errors.length > 0 ? results.errors : undefined
	});
};
