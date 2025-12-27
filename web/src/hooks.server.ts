import type { Handle } from '@sveltejs/kit';

export const handle: Handle = async ({ event, resolve }) => {
	const start = Date.now();

	const response = await resolve(event);

	const duration = Date.now() - start;
	if (duration > 100) {
		console.log(`[SLOW] ${event.request.method} ${event.url.pathname} took ${duration}ms`);
	}

	return response;
};
