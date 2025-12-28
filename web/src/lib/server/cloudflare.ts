import Cloudflare from 'cloudflare';
import { drizzle } from 'drizzle-orm/d1';
import { cloudflareAccounts } from './schema';
import type { D1Database } from '@cloudflare/workers-types';

export interface AccountConfig {
	name: string;
	token: string;
	source: 'env' | 'db';
	id?: string; // Only for DB accounts
}

export interface Zone {
	id: string;
	name: string;
	status: string;
	plan: string;
	account: string;
	paused: boolean;
}

export interface PurgeResult {
	zoneId: string;
	zoneName: string;
	success: boolean;
	error?: string;
}

export interface SettingResult {
	zoneId: string;
	zoneName: string;
	success: boolean;
	value?: string;
	error?: string;
}

export type SecurityLevel = 'off' | 'essentially_off' | 'low' | 'medium' | 'high' | 'under_attack';

export interface TokenPermissions {
	canPurge: boolean;
	canEditSettings: boolean;
}

export function parseTokens(cfTokensJson: string): AccountConfig[] {
	try {
		const parsed = JSON.parse(cfTokensJson || '[]');
		return parsed.map((acc: { name: string; token: string }) => ({
			...acc,
			source: 'env' as const
		}));
	} catch {
		return [];
	}
}

export async function getAllAccounts(env: { DB: D1Database; CF_TOKENS: string }): Promise<AccountConfig[]> {
	// Get env accounts
	const envAccounts = parseTokens(env.CF_TOKENS);

	// Get DB accounts
	try {
		const db = drizzle(env.DB);
		const dbAccounts = await db.select().from(cloudflareAccounts);
		const dbAccountConfigs: AccountConfig[] = dbAccounts.map((acc) => ({
			id: acc.id,
			name: acc.name,
			token: acc.token,
			source: 'db' as const
		}));

		// Merge, env accounts first (they have priority if same name)
		const envNames = new Set(envAccounts.map((a) => a.name.toLowerCase()));
		const uniqueDbAccounts = dbAccountConfigs.filter(
			(a) => !envNames.has(a.name.toLowerCase())
		);

		return [...envAccounts, ...uniqueDbAccounts];
	} catch {
		// Table might not exist yet
		return envAccounts;
	}
}

export async function listZonesForAccount(account: AccountConfig): Promise<Zone[]> {
	const client = new Cloudflare({ apiToken: account.token });
	const zones: Zone[] = [];

	try {
		for await (const zone of client.zones.list()) {
			zones.push({
				id: zone.id || '',
				name: zone.name || '',
				status: zone.status || 'unknown',
				plan: zone.plan?.name || 'unknown',
				account: account.name,
				paused: zone.paused || false
			});
		}
	} catch (error) {
		console.error(`Error listing zones for ${account.name}:`, error);
	}

	return zones;
}

export async function listAllZones(tokens: AccountConfig[]): Promise<Zone[]> {
	const allZones: Zone[] = [];

	for (const account of tokens) {
		const zones = await listZonesForAccount(account);
		allZones.push(...zones);
	}

	return allZones.sort((a, b) => a.name.localeCompare(b.name));
}

export async function purgeAll(token: string, zoneId: string, zoneName: string): Promise<PurgeResult> {
	const client = new Cloudflare({ apiToken: token });

	try {
		await client.cache.purge({
			zone_id: zoneId,
			purge_everything: true
		});
		return { zoneId, zoneName, success: true };
	} catch (error) {
		return {
			zoneId,
			zoneName,
			success: false,
			error: error instanceof Error ? error.message : 'Unknown error'
		};
	}
}

export async function purgeUrls(
	token: string,
	zoneId: string,
	zoneName: string,
	urls: string[]
): Promise<PurgeResult> {
	const client = new Cloudflare({ apiToken: token });

	if (urls.length > 30) {
		return {
			zoneId,
			zoneName,
			success: false,
			error: 'Maximum 30 URLs per request'
		};
	}

	try {
		await client.cache.purge({
			zone_id: zoneId,
			files: urls
		});
		return { zoneId, zoneName, success: true };
	} catch (error) {
		return {
			zoneId,
			zoneName,
			success: false,
			error: error instanceof Error ? error.message : 'Unknown error'
		};
	}
}

export async function setDevelopmentMode(
	token: string,
	zoneId: string,
	zoneName: string,
	enabled: boolean
): Promise<SettingResult> {
	const client = new Cloudflare({ apiToken: token });

	try {
		await client.zones.settings.edit('development_mode', {
			zone_id: zoneId,
			value: enabled ? 'on' : 'off'
		});
		return {
			zoneId,
			zoneName,
			success: true,
			value: enabled ? 'on' : 'off'
		};
	} catch (error) {
		return {
			zoneId,
			zoneName,
			success: false,
			error: error instanceof Error ? error.message : 'Unknown error'
		};
	}
}

export async function setSecurityLevel(
	token: string,
	zoneId: string,
	zoneName: string,
	level: SecurityLevel
): Promise<SettingResult> {
	const client = new Cloudflare({ apiToken: token });

	try {
		await client.zones.settings.edit('security_level', {
			zone_id: zoneId,
			value: level
		});
		return {
			zoneId,
			zoneName,
			success: true,
			value: level
		};
	} catch (error) {
		return {
			zoneId,
			zoneName,
			success: false,
			error: error instanceof Error ? error.message : 'Unknown error'
		};
	}
}

// Check if token has zone settings permission by trying to read a setting
export async function checkZoneSettingsPermission(
	token: string,
	zoneId: string
): Promise<boolean> {
	const client = new Cloudflare({ apiToken: token });

	try {
		await client.zones.settings.get('development_mode', { zone_id: zoneId });
		return true;
	} catch {
		return false;
	}
}

// Check permissions for an account using a sample zone
export async function getAccountPermissions(
	account: AccountConfig,
	sampleZoneId?: string
): Promise<TokenPermissions> {
	// If no sample zone provided, we can't check - assume basic permissions
	if (!sampleZoneId) {
		return { canPurge: true, canEditSettings: false };
	}

	const canEditSettings = await checkZoneSettingsPermission(account.token, sampleZoneId);

	return {
		canPurge: true, // If they can list zones, they likely have purge
		canEditSettings
	};
}
