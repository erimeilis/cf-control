import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { getSession } from '$lib/server/auth';

export const load: PageServerLoad = async ({ platform, cookies }) => {
	if (!platform?.env) {
		return {};
	}

	const session = await getSession(platform.env, cookies);

	if (session?.user) {
		throw redirect(302, '/dashboard');
	} else {
		throw redirect(302, '/login');
	}
};
