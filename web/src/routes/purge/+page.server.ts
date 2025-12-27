import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { getSession, isAdmin } from '$lib/server/auth';
import { parseTokens, listAllZones, purgeAll, purgeUrls } from '$lib/server/cloudflare';

export const load: PageServerLoad = async ({ platform, cookies, url }) => {
	if (!platform?.env) {
		throw redirect(302, '/login');
	}

	const session = await getSession(platform.env, cookies);

	if (!session?.user) {
		throw redirect(302, '/login?error=unauthorized');
	}

	const userIsAdmin = await isAdmin(platform.env, session.user.email);
	if (!userIsAdmin) {
		throw redirect(302, '/login?error=access_denied');
	}

	const tokens = parseTokens(platform.env.CF_TOKENS);

	// Return zones as promise for streaming
	const zonesPromise = listAllZones(tokens).catch(error => {
		console.error('Error fetching zones:', error);
		return [];
	});

	// Get preselected zone from query param
	const preselectedZoneId = url.searchParams.get('zone');

	return {
		user: session.user,
		// Stream this - don't await!
		zones: zonesPromise,
		preselectedZoneId
	};
};

export const actions: Actions = {
	purge: async ({ request, platform, cookies }) => {
		if (!platform?.env) {
			return fail(500, { error: 'Platform not available' });
		}

		const session = await getSession(platform.env, cookies);

		if (!session?.user) {
			throw redirect(302, '/login?error=unauthorized');
		}

		const userIsAdmin = await isAdmin(platform.env, session.user.email);
		if (!userIsAdmin) {
			return fail(403, { error: 'Access denied' });
		}

		const formData = await request.formData();
		const zoneId = formData.get('zoneId') as string;
		const purgeType = formData.get('purgeType') as string;
		const urlsRaw = formData.get('urls') as string;

		if (!zoneId) {
			return fail(400, { error: 'Zone is required' });
		}

		const tokens = parseTokens(platform.env.CF_TOKENS);
		const zones = await listAllZones(tokens);
		const zone = zones.find((z) => z.id === zoneId);

		if (!zone) {
			return fail(404, { error: 'Zone not found' });
		}

		// Find the token for this zone
		const tokenConfig = tokens.find((t) => t.name === zone.account);
		if (!tokenConfig) {
			return fail(404, { error: 'Token not found for zone account' });
		}

		try {
			if (purgeType === 'all') {
				const result = await purgeAll(tokenConfig.token, zoneId, zone.name);
				if (result.success) {
					return { success: true, message: `Successfully purged all cache for ${zone.name}` };
				} else {
					return fail(500, { error: result.error || 'Failed to purge cache' });
				}
			} else {
				// Parse URLs
				const urls = urlsRaw
					.split('\n')
					.map((url) => url.trim())
					.filter((url) => url.length > 0);

				if (urls.length === 0) {
					return fail(400, { error: 'At least one URL is required for URL purge' });
				}

				if (urls.length > 30) {
					return fail(400, { error: 'Maximum 30 URLs per request' });
				}

				const result = await purgeUrls(tokenConfig.token, zoneId, zone.name, urls);
				if (result.success) {
					return {
						success: true,
						message: `Successfully purged ${urls.length} URL(s) for ${zone.name}`
					};
				} else {
					return fail(500, { error: result.error || 'Failed to purge URLs' });
				}
			}
		} catch (error) {
			console.error('Purge error:', error);
			return fail(500, { error: error instanceof Error ? error.message : 'Purge failed' });
		}
	}
};
