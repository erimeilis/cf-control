import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { getSession, isAdmin } from '$lib/server/auth';
import { getAllAccounts } from '$lib/server/cloudflare';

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

	// Get all accounts
	const accounts = await getAllAccounts(platform.env);

	// Don't expose full tokens
	const safeAccounts = accounts.map((acc) => ({
		id: acc.id,
		name: acc.name,
		source: acc.source,
		tokenPreview: acc.token.slice(0, 8) + '...' + acc.token.slice(-4)
	}));

	return {
		user: session.user,
		accounts: safeAccounts
	};
};
