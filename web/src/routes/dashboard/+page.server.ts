import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { getSession, isAdmin } from '$lib/server/auth';
import { parseTokens, listAllZones } from '$lib/server/cloudflare';

export const load: PageServerLoad = async ({ platform, cookies, parent }) => {
	if (!platform?.env) {
		throw redirect(302, '/login');
	}

	const session = await getSession(platform.env, cookies);

	if (!session?.user) {
		throw redirect(302, '/login?error=unauthorized');
	}

	// Check if user is admin
	const userIsAdmin = await isAdmin(platform.env, session.user.email);
	if (!userIsAdmin) {
		throw redirect(302, '/login?error=access_denied');
	}

	// Get zone stats
	const tokens = parseTokens(platform.env.CF_TOKENS);
	let zones: Awaited<ReturnType<typeof listAllZones>> = [];

	try {
		zones = await listAllZones(tokens);
	} catch (error) {
		console.error('Error fetching zones:', error);
	}

	const activeZones = zones.filter((z) => z.status === 'active').length;
	const accounts = new Set(zones.map((z) => z.account)).size;

	return {
		user: session.user,
		stats: {
			totalZones: zones.length,
			activeZones,
			accounts: tokens.length || accounts
		}
	};
};
