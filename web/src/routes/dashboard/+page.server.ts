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

	// Check if user is admin
	const userIsAdmin = await isAdmin(platform.env, session.user.email);
	if (!userIsAdmin) {
		throw redirect(302, '/login?error=access_denied');
	}

	// Get tokens for zone fetching
	const tokens = parseTokens(platform.env.CF_TOKENS);

	// Return zones as a PROMISE (not awaited) for streaming
	// This allows the page to render immediately with user data
	// while zones load in the background
	const zonesPromise = listAllZones(tokens).catch(error => {
		console.error('Error fetching zones:', error);
		return [];
	});

	return {
		user: session.user,
		tokenCount: tokens.length,
		// Stream this data - don't await it!
		zones: zonesPromise
	};
};
