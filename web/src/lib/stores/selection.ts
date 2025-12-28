import { writable, derived, get } from 'svelte/store';
import type { Zone } from './zones';
import type { ZoneSet } from './zoneSets';

// Track which set the selection came from (if any)
export const activeSetId = writable<string | null>(null);

// Selected zones (Map for O(1) lookup)
function createSelectionStore() {
	const { subscribe, set, update } = writable<Map<string, Zone>>(new Map());

	return {
		subscribe,

		select(zone: Zone) {
			activeSetId.set(null); // Clear active set when manually selecting
			update((map) => {
				map.set(zone.id, zone);
				return new Map(map);
			});
		},

		deselect(zoneId: string) {
			activeSetId.set(null); // Clear active set when manually deselecting
			update((map) => {
				map.delete(zoneId);
				return new Map(map);
			});
		},

		toggle(zone: Zone) {
			activeSetId.set(null); // Clear active set when manually toggling
			update((map) => {
				if (map.has(zone.id)) {
					map.delete(zone.id);
				} else {
					map.set(zone.id, zone);
				}
				return new Map(map);
			});
		},

		selectAll(zones: Zone[]) {
			activeSetId.set(null);
			set(new Map(zones.map((z) => [z.id, z])));
		},

		selectMany(zones: Zone[]) {
			activeSetId.set(null);
			update((map) => {
				for (const zone of zones) {
					map.set(zone.id, zone);
				}
				return new Map(map);
			});
		},

		// Select zones from a set - tracks the set ID
		selectFromSet(zones: Zone[], setId: string) {
			activeSetId.set(setId);
			set(new Map(zones.map((z) => [z.id, z])));
		},

		clear() {
			activeSetId.set(null);
			set(new Map());
		},

		isSelected(zoneId: string): boolean {
			let selected = false;
			subscribe((map) => {
				selected = map.has(zoneId);
			})();
			return selected;
		}
	};
}

export const selectedZones = createSelectionStore();

// Derived stores
export const selectedCount = derived(selectedZones, ($zones) => $zones.size);

export const hasSelection = derived(selectedCount, ($count) => $count > 0);

export const selectedArray = derived(selectedZones, ($zones) => [...$zones.values()]);
