import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ cookies }) => {
	// Clear all Better Auth cookies (prefix is cf_control_auth)
	const allCookies = cookies.getAll();
	for (const cookie of allCookies) {
		if (cookie.name.startsWith('cf_control_auth')) {
			cookies.delete(cookie.name, { path: '/' });
		}
	}

	// Also try common session cookie names
	cookies.delete('better-auth.session_token', { path: '/' });
	cookies.delete('cf_control_auth.session_token', { path: '/' });

	throw redirect(302, '/login');
};
