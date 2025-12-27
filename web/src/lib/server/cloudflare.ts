import Cloudflare from 'cloudflare';

export interface AccountConfig {
	name: string;
	token: string;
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

export function parseTokens(cfTokensJson: string): AccountConfig[] {
	try {
		return JSON.parse(cfTokensJson || '[]');
	} catch {
		return [];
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
