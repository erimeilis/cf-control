import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { getSession, isAdmin } from '$lib/server/auth';
import { parseTokens, listAllZones } from '$lib/server/cloudflare';

export const load: PageServerLoad = async ({ platform, cookies }) => {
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
	let zones: Awaited<ReturnType<typeof listAllZones>> = [];

	try {
		zones = await listAllZones(tokens);
	} catch (error) {
		console.error('Error fetching zones:', error);
	}

	// Group zones by account
	const zonesByAccount = zones.reduce(
		(acc, zone) => {
			if (!acc[zone.account]) {
				acc[zone.account] = [];
			}
			acc[zone.account].push(zone);
			return acc;
		},
		{} as Record<string, typeof zones>
	);

	return {
		user: session.user,
		zones,
		zonesByAccount
	};
};
