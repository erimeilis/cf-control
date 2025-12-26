import type { RequestHandler } from './$types';
import { createAuth, isAdmin } from '$lib/server/auth';

export const GET: RequestHandler = async ({ request, platform }) => {
	if (!platform?.env) {
		return new Response('Platform not available', { status: 500 });
	}

	const auth = createAuth(platform.env);
	return auth.handler(request);
};

export const POST: RequestHandler = async ({ request, platform }) => {
	if (!platform?.env) {
		return new Response('Platform not available', { status: 500 });
	}

	const auth = createAuth(platform.env);
	const response = await auth.handler(request);

	// After social sign-in, check if user is admin
	const url = new URL(request.url);
	if (url.pathname.includes('/callback')) {
		// Get session from the response cookies
		const session = await auth.api.getSession({
			headers: response.headers
		});

		if (session?.user?.email) {
			const userIsAdmin = await isAdmin(platform.env, session.user.email);
			if (!userIsAdmin) {
				// Sign out and redirect with error
				await auth.api.signOut({ headers: response.headers });
				return new Response(null, {
					status: 302,
					headers: {
						Location: '/login?error=access_denied'
					}
				});
			}
		}
	}

	return response;
};
