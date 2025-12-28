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
		const zoneIds = formData.getAll('zoneIds') as string[];
		const purgeType = formData.get('purgeType') as string;
		const urlsRaw = formData.get('urls') as string;

		if (!zoneIds || zoneIds.length === 0) {
			return fail(400, { error: 'At least one zone is required' });
		}

		const tokens = parseTokens(platform.env.CF_TOKENS);
		const allZones = await listAllZones(tokens);

		// Parse URLs once if needed
		let urls: string[] = [];
		if (purgeType === 'urls') {
			urls = urlsRaw
				.split('\n')
				.map((url) => url.trim())
				.filter((url) => url.length > 0);

			if (urls.length === 0) {
				return fail(400, { error: 'At least one URL is required for URL purge' });
			}

			if (urls.length > 30) {
				return fail(400, { error: 'Maximum 30 URLs per request' });
			}
		}

		// Process each zone
		const results: { zone: string; success: boolean; error?: string }[] = [];

		for (const zoneId of zoneIds) {
			const zone = allZones.find((z) => z.id === zoneId);

			if (!zone) {
				results.push({ zone: zoneId, success: false, error: 'Zone not found' });
				continue;
			}

			const tokenConfig = tokens.find((t) => t.name === zone.account);
			if (!tokenConfig) {
				results.push({ zone: zone.name, success: false, error: 'Token not found' });
				continue;
			}

			try {
				if (purgeType === 'all') {
					const result = await purgeAll(tokenConfig.token, zoneId, zone.name);
					results.push({
						zone: zone.name,
						success: result.success,
						error: result.error
					});
				} else {
					const result = await purgeUrls(tokenConfig.token, zoneId, zone.name, urls);
					results.push({
						zone: zone.name,
						success: result.success,
						error: result.error
					});
				}

				// Small delay between requests to avoid rate limits
				if (zoneIds.length > 1) {
					await new Promise((r) => setTimeout(r, 100));
				}
			} catch (error) {
				console.error(`Purge error for ${zone.name}:`, error);
				results.push({
					zone: zone.name,
					success: false,
					error: error instanceof Error ? error.message : 'Purge failed'
				});
			}
		}

		// Summarize results
		const succeeded = results.filter((r) => r.success);
		const failed = results.filter((r) => !r.success);

		if (failed.length === 0) {
			const zoneNames = succeeded.map((r) => r.zone).join(', ');
			const action = purgeType === 'all' ? 'all cache' : `${urls.length} URL(s)`;
			return {
				success: true,
				message: `Successfully purged ${action} for ${succeeded.length} zone(s): ${zoneNames}`
			};
		} else if (succeeded.length === 0) {
			const errors = failed.map((r) => `${r.zone}: ${r.error}`).join('; ');
			return fail(500, { error: `All purges failed: ${errors}` });
		} else {
			const successNames = succeeded.map((r) => r.zone).join(', ');
			const failedNames = failed.map((r) => `${r.zone} (${r.error})`).join(', ');
			return {
				success: true,
				message: `Purged ${succeeded.length} zone(s): ${successNames}. Failed: ${failedNames}`
			};
		}
	}
};
