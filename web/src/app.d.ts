import type { D1Database, KVNamespace, Queue } from '@cloudflare/workers-types';
import type { ScheduledActionMessage } from '$lib/types/scheduler';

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
				SCHEDULED_ACTIONS_QUEUE: Queue<ScheduledActionMessage>;
				BASE_URL: string;
				BETTER_AUTH_SECRET: string;
				GOOGLE_CLIENT_ID: string;
				GOOGLE_CLIENT_SECRET: string;
				ADMIN_EMAILS: string;
				CF_TOKENS: string;
				RESEND_API_KEY?: string;
			};
		}
	}
}

export {};
