import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { getDb } from './db';
import { eq } from 'drizzle-orm';
import { adminUsers } from './schema';
import type { Cookies } from '@sveltejs/kit';

type Env = App.Platform['env'];

export function createAuth(env: Env) {
	const db = getDb(env.DB);
	const baseURL = env.BASE_URL || 'http://localhost:5173';

	const trustedOrigins = [baseURL];
	if (!baseURL.includes('localhost')) {
		trustedOrigins.push('http://localhost:5173');
	}

	const isProduction = baseURL.includes('https://');

	return betterAuth({
		baseURL,
		secret: env.BETTER_AUTH_SECRET || 'dev-secret-key-min-32-chars-long!!',
		trustedOrigins,

		database: drizzleAdapter(db, {
			provider: 'sqlite'
		}),

		emailAndPassword: {
			enabled: false
		},

		socialProviders: {
			google: {
				clientId: env.GOOGLE_CLIENT_ID,
				clientSecret: env.GOOGLE_CLIENT_SECRET
			}
		},

		session: {
			expiresIn: 60 * 60 * 24 * 30, // 30 days
			updateAge: 60 * 60 * 24 * 7 // Refresh session every 7 days
			// Removed cookieCache - doesn't work in serverless (new instance per request)
		},

		advanced: {
			cookiePrefix: 'cf_control_auth',
			database: {
				generateId: () => crypto.randomUUID()
			},
			// Explicit cookie configuration for Cloudflare Workers
			cookies: {
				sessionToken: {
					name: 'cf_control_auth.session_token',
					options: {
						httpOnly: true,
						sameSite: 'lax',
						path: '/',
						secure: isProduction,
						maxAge: 60 * 60 * 24 * 30 // 30 days
					}
				}
			}
		}
	});
}

export async function getSession(env: Env, cookies: Cookies) {
	const auth = createAuth(env);

	// Build headers from cookies
	const cookieHeader = cookies
		.getAll()
		.map((c) => `${c.name}=${c.value}`)
		.join('; ');

	const headers = new Headers();
	headers.set('cookie', cookieHeader);

	try {
		const session = await auth.api.getSession({ headers });
		return session;
	} catch {
		return null;
	}
}

export async function isAdmin(env: Env, email: string): Promise<boolean> {
	// Check 1: Is user in ADMIN_EMAILS env var? (permanent admins)
	const envAdmins = (env.ADMIN_EMAILS || '')
		.split(',')
		.map((e) => e.trim().toLowerCase())
		.filter((e) => e.length > 0);
	const isEnvAdmin = envAdmins.includes(email.toLowerCase());

	if (isEnvAdmin) {
		return true;
	}

	// Check 2: Is user in admin_users database table? (dynamic admins)
	try {
		const db = getDb(env.DB);
		const dbAdmin = await db
			.select()
			.from(adminUsers)
			.where(eq(adminUsers.email, email.toLowerCase()))
			.get();
		return !!dbAdmin;
	} catch {
		// Table might not exist yet
		return false;
	}
}

export type Auth = ReturnType<typeof createAuth>;
