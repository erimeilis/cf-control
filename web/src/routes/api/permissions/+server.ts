import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import { parseTokens, listAllZones, checkZoneSettingsPermission } from '$lib/server/cloudflare';

interface PermissionCheck {
	canEditSettings: boolean;
}

// Cache permissions per account to avoid repeated API calls
const permissionCache = new Map<string, { result: boolean; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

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
		return json({ error: 'Forbidden' }, { status: 403 });
	}

	const body = await request.json().catch(() => ({}));
	const { zoneIds } = body as { zoneIds?: string[] };

	if (!zoneIds || zoneIds.length === 0) {
		return json({ error: 'Zone IDs required' }, { status: 400 });
	}

	const tokens = parseTokens(platform.env.CF_TOKENS || '');
	if (tokens.length === 0) {
		return json({ canEditSettings: false });
	}

	const allZones = await listAllZones(tokens);

	// Get unique accounts from selected zones
	const accountsToCheck = new Map<string, { token: string; zoneId: string }>();
	for (const zoneId of zoneIds) {
		const zone = allZones.find((z) => z.id === zoneId);
		if (zone) {
			const account = tokens.find((t) => t.name === zone.account);
			if (account && !accountsToCheck.has(zone.account)) {
				accountsToCheck.set(zone.account, { token: account.token, zoneId: zone.id });
			}
		}
	}

	// Check permissions for each account (with caching)
	let allCanEdit = true;
	const now = Date.now();

	for (const [accountName, { token, zoneId }] of accountsToCheck) {
		const cacheKey = `${accountName}:settings`;
		const cached = permissionCache.get(cacheKey);

		if (cached && now - cached.timestamp < CACHE_TTL) {
			if (!cached.result) {
				allCanEdit = false;
				break;
			}
			continue;
		}

		const canEdit = await checkZoneSettingsPermission(token, zoneId);
		permissionCache.set(cacheKey, { result: canEdit, timestamp: now });

		if (!canEdit) {
			allCanEdit = false;
			break;
		}
	}

	return json({ canEditSettings: allCanEdit });
};
