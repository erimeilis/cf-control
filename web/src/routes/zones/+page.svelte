<script lang="ts">
	import type { PageData } from './$types';
	import { zonesStore, type Zone } from '$lib/stores/zones';
	import { selectedZones, selectedCount, selectedArray, activeSetId, lastClickedZoneId } from '$lib/stores/selection';
	import { zoneSetsStore, type ZoneSet } from '$lib/stores/zoneSets';
	import { Input, Select, Button, Checkbox } from '$lib/components/ui';
	import SelectionBar from '$lib/components/zones/SelectionBar.svelte';
	import ZoneSetsPanel from '$lib/components/zones/ZoneSetsPanel.svelte';
	import ZoneSetForm from '$lib/components/zones/ZoneSetForm.svelte';

	let { data }: { data: PageData } = $props();

	let searchQuery = $state('');
	let selectedAccount = $state('all');
	let resolvedZones = $state<Zone[]>([]);

	let showSetForm = $state(false);
	let editingSet = $state<ZoneSet | null>(null);

	$effect(() => {
		zoneSetsStore.load();
	});

	$effect(() => {
		if (data.zones instanceof Promise) {
			data.zones.then((zones) => {
				resolvedZones = zones;
				zonesStore.setZones(zones);
			});
		}
	});

	const cached = zonesStore.getCached();

	function getAccounts(zones: Zone[]): string[] {
		return [...new Set(zones.map((z) => z.account))];
	}

	function filterZones(zones: Zone[]): Zone[] {
		let filtered = zones;
		if (selectedAccount !== 'all') {
			filtered = filtered.filter((z) => z.account === selectedAccount);
		}
		if (searchQuery) {
			const query = searchQuery.toLowerCase();
			filtered = filtered.filter((z) => z.name.toLowerCase().includes(query));
		}
		return filtered;
	}

	const accounts = $derived(
		resolvedZones.length > 0 ? getAccounts(resolvedZones) : cached ? getAccounts(cached) : []
	);
	const filteredZones = $derived(
		filterZones(resolvedZones.length > 0 ? resolvedZones : cached || [])
	);

	const selectionMap = $derived($selectedZones);
	const selCount = $derived($selectedCount);

	function isSelected(zoneId: string): boolean {
		return selectionMap.has(zoneId);
	}

	function handleZoneClick(e: MouseEvent, zone: Zone) {
		if (e.shiftKey && lastClicked) {
			// Shift+click: select range from last clicked to current
			selectedZones.selectRange(filteredZones, lastClicked, zone.id);
		} else {
			selectedZones.toggle(zone);
		}
	}

	function toggleAll() {
		if (allSelected) {
			for (const zone of filteredZones) {
				selectedZones.deselect(zone.id);
			}
		} else {
			selectedZones.selectMany(filteredZones);
		}
	}

	const allSelected = $derived(
		filteredZones.length > 0 && filteredZones.every((z) => selectionMap.has(z.id))
	);
	const someSelected = $derived(
		filteredZones.some((z) => selectionMap.has(z.id)) && !allSelected
	);

	const allZones = $derived(resolvedZones.length > 0 ? resolvedZones : cached || []);
	const currentSelection = $derived($selectedArray);
	const currentActiveSetId = $derived($activeSetId);
	const lastClicked = $derived($lastClickedZoneId);

	function openSaveSetForm() {
		if (currentActiveSetId) {
			const existingSet = zoneSetsStore.getById(currentActiveSetId);
			if (existingSet) {
				editingSet = existingSet;
				showSetForm = true;
				return;
			}
		}
		editingSet = null;
		showSetForm = true;
	}

	function openCreateSetForm() {
		editingSet = null;
		showSetForm = true;
	}

	function openEditSetForm(set: ZoneSet) {
		editingSet = set;
		showSetForm = true;
	}

	function closeSetForm() {
		showSetForm = false;
		editingSet = null;
	}

	function handleKeyDown(e: KeyboardEvent) {
		// Don't trigger if user is typing in an input
		if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
			return;
		}

		// Ctrl/Cmd+A: Select all filtered zones
		if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
			e.preventDefault();
			selectedZones.selectMany(filteredZones);
		}

		// Escape: Clear selection
		if (e.key === 'Escape' && selCount > 0) {
			selectedZones.clear();
		}
	}
</script>

<svelte:window onkeydown={handleKeyDown} />

<svelte:head>
	<title>Zones - CF Control</title>
</svelte:head>

<main class="mx-auto max-w-7xl px-4 py-8">
	<div class="flex flex-col gap-6 lg:flex-row">
		<div class="lg:w-64 lg:flex-shrink-0">
			<ZoneSetsPanel
				zones={allZones}
				onCreateSet={openCreateSetForm}
				onEditSet={openEditSetForm}
			/>
		</div>

		<div class="min-w-0 flex-1">
			<div class="mb-6 flex items-center justify-between">
				<h2 class="text-2xl font-bold">Zones</h2>
				<div class="flex items-center gap-3">
					{#if selCount > 0}
						<span class="text-sm text-primary">{selCount} selected</span>
					{/if}
					{#await data.zones}
						{#if cached}
							<span class="text-sm text-zinc-500">{cached.length} zones (updating...)</span>
						{:else}
							<span class="text-sm text-zinc-500">Loading...</span>
						{/if}
					{:then zones}
						<span class="text-sm text-zinc-400">{zones.length} total zones</span>
					{/await}
				</div>
			</div>

			<div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
				<div class="flex-1">
					<Input type="text" placeholder="Search zones..." bind:value={searchQuery} />
				</div>
				<Select bind:value={selectedAccount}>
					<option value="all">All Accounts</option>
					{#each accounts as account}
						<option value={account}>{account}</option>
					{/each}
				</Select>
			</div>

			<div class="-mx-4 overflow-x-auto sm:mx-0">
				<div class="inline-block min-w-full align-middle sm:rounded-lg sm:border sm:border-zinc-800">
					<table class="min-w-full">
						<thead class="bg-zinc-900">
							<tr>
								<th class="w-10 px-4 py-3">
									<Checkbox
										checked={allSelected}
										indeterminate={someSelected}
										onchange={toggleAll}
										aria-label="Select all zones"
									/>
								</th>
								<th class="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-400">Zone</th>
								<th class="hidden whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-400 sm:table-cell">Account</th>
								<th class="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-zinc-400">Actions</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-zinc-800">
							{#await data.zones}
								{#if cached && cached.length > 0}
									{#each filterZones(cached) as zone}
										<tr class="bg-zinc-900/30">
											<td class="w-10 px-4 py-2.5">
												<Checkbox checked={isSelected(zone.id)} disabled />
											</td>
											<td class="whitespace-nowrap px-4 py-2.5 font-medium text-zinc-400">{zone.name}</td>
											<td class="hidden whitespace-nowrap px-4 py-2.5 text-sm text-zinc-500 sm:table-cell">{zone.account}</td>
											<td class="whitespace-nowrap px-4 py-2.5 text-right">
												<Button variant="ghost" size="sm" disabled>Purge</Button>
											</td>
										</tr>
									{/each}
								{:else}
									{#each Array(5) as _}
										<tr class="bg-zinc-900/50">
											<td class="w-10 px-4 py-2.5">
												<div class="h-4 w-4 animate-pulse rounded bg-zinc-800"></div>
											</td>
											<td class="whitespace-nowrap px-4 py-2.5">
												<div class="h-5 w-40 animate-pulse rounded bg-zinc-800"></div>
											</td>
											<td class="hidden whitespace-nowrap px-4 py-2.5 sm:table-cell">
												<div class="h-4 w-24 animate-pulse rounded bg-zinc-800"></div>
											</td>
											<td class="whitespace-nowrap px-4 py-2.5 text-right">
												<div class="inline-block h-6 w-14 animate-pulse rounded bg-zinc-800"></div>
											</td>
										</tr>
									{/each}
								{/if}
							{:then zones}
								{@const filtered = filterZones(zones)}
								{#each filtered as zone}
									<tr
										class="cursor-pointer select-none {isSelected(zone.id) ? 'bg-primary/5 hover:bg-primary/10' : 'bg-zinc-900/50 hover:bg-zinc-900'}"
										onclick={(e) => handleZoneClick(e, zone)}
									>
										<td class="w-10 px-4 py-2.5" onclick={(e) => { e.stopPropagation(); handleZoneClick(e, zone); }}>
											<Checkbox checked={isSelected(zone.id)} />
										</td>
										<td class="whitespace-nowrap px-4 py-2.5 font-medium text-zinc-100">{zone.name}</td>
										<td class="hidden whitespace-nowrap px-4 py-2.5 text-sm text-zinc-400 sm:table-cell">{zone.account}</td>
										<td class="whitespace-nowrap px-4 py-2.5 text-right" onclick={(e) => e.stopPropagation()}>
											<Button href="/purge?zone={zone.id}" variant="destructive" size="sm">Purge</Button>
										</td>
									</tr>
								{:else}
									<tr>
										<td colspan="4" class="px-4 py-8 text-center text-zinc-500">
											{#if searchQuery || selectedAccount !== 'all'}
												No zones match your filters
											{:else}
												No zones found
											{/if}
										</td>
									</tr>
								{/each}
							{:catch error}
								<tr>
									<td colspan="4" class="px-4 py-8 text-center text-red-400">
										Failed to load zones: {error.message}
									</td>
								</tr>
							{/await}
						</tbody>
					</table>
				</div>
			</div>
		</div>
	</div>
</main>

<SelectionBar onSaveSet={openSaveSetForm} />

<ZoneSetForm
	bind:open={showSetForm}
	zones={allZones}
	selectedZones={currentSelection}
	editingSet={editingSet}
	onclose={closeSetForm}
/>
