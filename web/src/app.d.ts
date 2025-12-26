import type { D1Database, KVNamespace } from '@cloudflare/workers-types';

declare global {
	namespace App {
		interface Locals {
			user?: {
				id: string;
				email: string;
				name?: string;
				image?: string;
			};
		}

		interface Platform {
			env: {
				DB: D1Database;
				KV: KVNamespace;
				BASE_URL: string;
				BETTER_AUTH_SECRET: string;
				GOOGLE_CLIENT_ID: string;
				GOOGLE_CLIENT_SECRET: string;
				ADMIN_EMAILS: string;
				CF_TOKENS: string;
			};
		}
	}
}

export {};
