import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { createAuth } from '$lib/server/auth';

export const load: PageServerLoad = async ({ platform, request }) => {
	if (!platform?.env) {
		throw redirect(302, '/login');
	}

	const auth = createAuth(platform.env);

	try {
		await auth.api.signOut({
			headers: request.headers
		});
	} catch (error) {
		console.error('Logout error:', error);
	}

	throw redirect(302, '/login');
};
