import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { getSession, isAdmin } from '$lib/server/auth';

export const load: PageServerLoad = async ({ platform, cookies, url }) => {
	if (!platform?.env) {
		return { error: null };
	}

	const error = url.searchParams.get('error');
	const session = await getSession(platform.env, cookies);

	// If logged in, check if admin
	if (session?.user) {
		const userIsAdmin = await isAdmin(platform.env, session.user.email);

		if (userIsAdmin) {
			// Admin user, redirect to dashboard
			throw redirect(302, '/dashboard');
		}

		// Logged in but not admin - show access denied
		return {
			error: 'access_denied',
			email: session.user.email
		};
	}

	return { error };
};
