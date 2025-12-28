import { writable, derived, get } from 'svelte/store';
import type { Zone } from './zones';

export interface ZoneSetMember {
	id: string;
	setId: string;
	zoneId: string;
	zoneName: string;
	accountName: string | null;
	addedAt: Date;
}

export interface ZoneSet {
	id: string;
	userId: string;
	name: string;
	description: string | null;
	color: string;
	createdAt: Date;
	updatedAt: Date;
	memberCount: number;
	members: ZoneSetMember[];
}

function createZoneSetsStore() {
	const { subscribe, set, update } = writable<ZoneSet[]>([]);
	let loading = writable(false);
	let error = writable<string | null>(null);

	return {
		subscribe,
		loading: { subscribe: loading.subscribe },
		error: { subscribe: error.subscribe },

		async load() {
			loading.set(true);
			error.set(null);

			try {
				const res = await fetch('/api/zone-sets');
				if (!res.ok) {
					const data = await res.json();
					throw new Error(data.error || 'Failed to load zone sets');
				}

				const data = await res.json();
				set(data.sets);
			} catch (err) {
				const message = err instanceof Error ? err.message : 'Failed to load zone sets';
				error.set(message);
				console.error('Error loading zone sets:', err);
			} finally {
				loading.set(false);
			}
		},

		async create(
			name: string,
			zones: Zone[],
			options?: { description?: string; color?: string }
		): Promise<ZoneSet | null> {
			error.set(null);

			try {
				const res = await fetch('/api/zone-sets', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						name,
						description: options?.description,
						color: options?.color,
						zones: zones.map((z) => ({
							zoneId: z.id,
							zoneName: z.name,
							accountName: z.account
						}))
					})
				});

				if (!res.ok) {
					const data = await res.json();
					throw new Error(data.error || 'Failed to create zone set');
				}

				const data = await res.json();
				update((sets) => [data.set, ...sets]);
				return data.set;
			} catch (err) {
				const message = err instanceof Error ? err.message : 'Failed to create zone set';
				error.set(message);
				console.error('Error creating zone set:', err);
				return null;
			}
		},

		async update(
			id: string,
			updates: {
				name?: string;
				description?: string;
				color?: string;
				zones?: Zone[];
			}
		): Promise<ZoneSet | null> {
			error.set(null);

			try {
				const body: Record<string, unknown> = {};
				if (updates.name !== undefined) body.name = updates.name;
				if (updates.description !== undefined) body.description = updates.description;
				if (updates.color !== undefined) body.color = updates.color;
				if (updates.zones !== undefined) {
					body.zones = updates.zones.map((z) => ({
						zoneId: z.id,
						zoneName: z.name,
						accountName: z.account
					}));
				}

				const res = await fetch(`/api/zone-sets/${id}`, {
					method: 'PATCH',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(body)
				});

				if (!res.ok) {
					const data = await res.json();
					throw new Error(data.error || 'Failed to update zone set');
				}

				const data = await res.json();
				update((sets) => sets.map((s) => (s.id === id ? data.set : s)));
				return data.set;
			} catch (err) {
				const message = err instanceof Error ? err.message : 'Failed to update zone set';
				error.set(message);
				console.error('Error updating zone set:', err);
				return null;
			}
		},

		async delete(id: string): Promise<boolean> {
			error.set(null);

			try {
				const res = await fetch(`/api/zone-sets/${id}`, {
					method: 'DELETE'
				});

				if (!res.ok) {
					const data = await res.json();
					throw new Error(data.error || 'Failed to delete zone set');
				}

				update((sets) => sets.filter((s) => s.id !== id));
				return true;
			} catch (err) {
				const message = err instanceof Error ? err.message : 'Failed to delete zone set';
				error.set(message);
				console.error('Error deleting zone set:', err);
				return false;
			}
		},

		getById(id: string): ZoneSet | undefined {
			let result: ZoneSet | undefined;
			subscribe((sets) => {
				result = sets.find((s) => s.id === id);
			})();
			return result;
		}
	};
}

export const zoneSetsStore = createZoneSetsStore();

// Derived store for quick access to set count
export const zoneSetsCount = derived(zoneSetsStore, ($sets) => $sets.length);
