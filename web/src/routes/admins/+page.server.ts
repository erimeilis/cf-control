import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { getSession, isAdmin } from '$lib/server/auth';
import { drizzle } from 'drizzle-orm/d1';
import { adminUsers } from '$lib/server/schema';

interface AdminUser {
	id?: number;
	email: string;
	source: 'env' | 'db';
	addedBy?: string;
	addedAt?: string;
	note?: string | null;
}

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

	// Get env admins
	const envAdminEmails = (platform.env.ADMIN_EMAILS || '')
		.split(',')
		.map((e) => e.trim().toLowerCase())
		.filter((e) => e.length > 0);

	const envAdmins: AdminUser[] = envAdminEmails.map((email) => ({
		email,
		source: 'env'
	}));

	// Get DB admins
	let dbAdmins: AdminUser[] = [];
	try {
		const db = drizzle(platform.env.DB);
		const dbResults = await db.select().from(adminUsers);
		dbAdmins = dbResults
			.filter((admin) => !envAdminEmails.includes(admin.email.toLowerCase()))
			.map((admin) => ({
				id: admin.id,
				email: admin.email,
				source: 'db',
				addedBy: admin.addedBy,
				addedAt: admin.addedAt,
				note: admin.note
			}));
	} catch {
		// Table might not exist yet
	}

	return {
		user: session.user,
		admins: [...envAdmins, ...dbAdmins]
	};
};
