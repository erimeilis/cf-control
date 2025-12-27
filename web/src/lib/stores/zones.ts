import { writable, get } from 'svelte/store';

export interface Zone {
	id: string;
	name: string;
	status: string;
	account: string;
	plan: string;
	paused?: boolean;
}

export interface ZonesCache {
	zones: Zone[];
	lastFetched: number | null;
	loading: boolean;
}

const CACHE_TTL = 60 * 1000; // 1 minute cache

function createZonesStore() {
	const { subscribe, set, update } = writable<ZonesCache>({
		zones: [],
		lastFetched: null,
		loading: false
	});

	return {
		subscribe,

		setLoading: (loading: boolean) => {
			update(state => ({ ...state, loading }));
		},

		setZones: (zones: Zone[]) => {
			set({
				zones,
				lastFetched: Date.now(),
				loading: false
			});
		},

		isFresh: (): boolean => {
			const state = get({ subscribe });
			if (!state.lastFetched) return false;
			return Date.now() - state.lastFetched < CACHE_TTL;
		},

		getCached: (): Zone[] | null => {
			const state = get({ subscribe });
			if (state.zones.length > 0) {
				return state.zones;
			}
			return null;
		},

		clear: () => {
			set({ zones: [], lastFetched: null, loading: false });
		}
	};
}

export const zonesStore = createZonesStore();

// Stats derived from zones
export function getStats(zones: Zone[]) {
	const activeZones = zones.filter(z => z.status === 'active').length;
	const accounts = new Set(zones.map(z => z.account)).size;
	return {
		totalZones: zones.length,
		activeZones,
		accounts
	};
}
