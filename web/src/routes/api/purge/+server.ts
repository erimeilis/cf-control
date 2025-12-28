import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import { parseTokens, purgeAll, purgeUrls, listAllZones } from '$lib/server/cloudflare';

export const POST: RequestHandler = async ({ request, platform, cookies }) => {
	if (!platform?.env) {
		return json({ error: 'Platform not available' }, { status: 500 });
	}

	// Check authentication
	const session = await getSession(platform.env, cookies);
	if (!session?.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const userIsAdmin = await isAdmin(platform.env, session.user.email);
	if (!userIsAdmin) {
		return json({ error: 'Forbidden' }, { status: 403 });
	}

	// Parse request
	const body = await request.json().catch(() => ({}));
	const { zoneId, purgeAll: shouldPurgeAll, urls } = body as {
		zoneId?: string;
		purgeAll?: boolean;
		urls?: string[];
	};

	if (!zoneId) {
		return json({ error: 'Zone ID is required' }, { status: 400 });
	}

	// Get tokens and find the zone
	const tokens = parseTokens(platform.env.CF_TOKENS || '');
	if (tokens.length === 0) {
		return json({ error: 'No Cloudflare tokens configured' }, { status: 500 });
	}

	// Find which account owns this zone
	const allZones = await listAllZones(tokens);
	const zone = allZones.find((z) => z.id === zoneId);

	if (!zone) {
		return json({ error: 'Zone not found' }, { status: 404 });
	}

	// Find the token for this zone's account
	const account = tokens.find((t) => t.name === zone.account);
	if (!account) {
		return json({ error: 'Account not found for zone' }, { status: 500 });
	}

	// Execute purge
	let result;
	if (shouldPurgeAll) {
		result = await purgeAll(account.token, zoneId, zone.name);
	} else if (urls && urls.length > 0) {
		result = await purgeUrls(account.token, zoneId, zone.name, urls);
	} else {
		return json({ error: 'Specify purgeAll or urls' }, { status: 400 });
	}

	if (result.success) {
		return json({ success: true, zone: zone.name });
	} else {
		return json({ error: result.error || 'Purge failed' }, { status: 500 });
	}
};
