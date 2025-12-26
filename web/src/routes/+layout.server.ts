import type { LayoutServerLoad } from './$types';
import { getSession } from '$lib/server/auth';

export const load: LayoutServerLoad = async ({ platform, cookies }) => {
	if (!platform?.env) {
		return { user: null };
	}

	const session = await getSession(platform.env, cookies);

	return {
		user: session?.user ?? null
	};
};
