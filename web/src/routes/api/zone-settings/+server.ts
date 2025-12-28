import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSession, isAdmin } from '$lib/server/auth';
import {
	parseTokens,
	listAllZones,
	setDevelopmentMode,
	setSecurityLevel,
	type SecurityLevel
} from '$lib/server/cloudflare';

export const POST: RequestHandler = async ({ request, platform, cookies }) => {
	if (!platform?.env) {
		return json({ error: 'Platform not available' }, { status: 500 });
	}

	const session = await getSession(platform.env, cookies);
	if (!session?.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const userIsAdmin = await isAdmin(platform.env, session.user.email);
	if (!userIsAdmin) {
		return json({ error: 'Forbidden' }, { status: 403 });
	}

	const body = await request.json().catch(() => ({}));
	const { zoneId, setting, value } = body as {
		zoneId?: string;
		setting?: string;
		value?: string | boolean;
	};

	if (!zoneId) {
		return json({ error: 'Zone ID is required' }, { status: 400 });
	}

	if (!setting) {
		return json({ error: 'Setting name is required' }, { status: 400 });
	}

	const tokens = parseTokens(platform.env.CF_TOKENS || '');
	if (tokens.length === 0) {
		return json({ error: 'No Cloudflare tokens configured' }, { status: 500 });
	}

	const allZones = await listAllZones(tokens);
	const zone = allZones.find((z) => z.id === zoneId);

	if (!zone) {
		return json({ error: 'Zone not found' }, { status: 404 });
	}

	const account = tokens.find((t) => t.name === zone.account);
	if (!account) {
		return json({ error: 'Account not found for zone' }, { status: 500 });
	}

	let result;

	switch (setting) {
		case 'development_mode': {
			const enabled = value === true || value === 'on';
			result = await setDevelopmentMode(account.token, zoneId, zone.name, enabled);
			break;
		}
		case 'security_level': {
			if (typeof value !== 'string') {
				return json({ error: 'Security level must be a string' }, { status: 400 });
			}
			const validLevels: SecurityLevel[] = [
				'off',
				'essentially_off',
				'low',
				'medium',
				'high',
				'under_attack'
			];
			if (!validLevels.includes(value as SecurityLevel)) {
				return json({ error: `Invalid security level: ${value}` }, { status: 400 });
			}
			result = await setSecurityLevel(account.token, zoneId, zone.name, value as SecurityLevel);
			break;
		}
		default:
			return json({ error: `Unknown setting: ${setting}` }, { status: 400 });
	}

	if (result.success) {
		return json({ success: true, zone: zone.name, value: result.value });
	} else {
		return json({ error: result.error || 'Setting update failed' }, { status: 500 });
	}
};
