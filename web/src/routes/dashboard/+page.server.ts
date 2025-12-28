import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { getSession, isAdmin } from '$lib/server/auth';
import { getAllAccounts, listAllZones } from '$lib/server/cloudflare';
import { drizzle } from 'drizzle-orm/d1';
import { adminUsers } from '$lib/server/schema';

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

	// Get all accounts (env + db)
	const accounts = await getAllAccounts(platform.env);

	// Get admin count
	let adminCount = 0;
	const envAdmins = (platform.env.ADMIN_EMAILS || '')
		.split(',')
		.map((e) => e.trim().toLowerCase())
		.filter((e) => e.length > 0);
	adminCount = envAdmins.length;

	try {
		const db = drizzle(platform.env.DB);
		const dbAdmins = await db.select().from(adminUsers);
		// Filter out duplicates from env
		const uniqueDbAdmins = dbAdmins.filter(
			(a) => !envAdmins.includes(a.email.toLowerCase())
		);
		adminCount += uniqueDbAdmins.length;
	} catch {
		// Table might not exist
	}

	// Return zones as a PROMISE (not awaited) for streaming
	// This allows the page to render immediately with user data
	// while zones load in the background
	const zonesPromise = listAllZones(accounts).catch((error) => {
		console.error('Error fetching zones:', error);
		return [];
	});

	return {
		user: session.user,
		accountCount: accounts.length,
		adminCount,
		// Stream this data - don't await it!
		zones: zonesPromise
	};
};
