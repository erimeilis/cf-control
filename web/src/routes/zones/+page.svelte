<script lang="ts">
	import type { PageData } from './$types';
	import { zonesStore, type Zone } from '$lib/stores/zones';
	import { Input, Select, Badge, Button } from '$lib/components/ui';

	let { data }: { data: PageData } = $props();

	let searchQuery = $state('');
	let selectedAccount = $state('all');
	let resolvedZones = $state<Zone[]>([]);

	// Update cache when zones load
	$effect(() => {
		if (data.zones instanceof Promise) {
			data.zones.then(zones => {
				resolvedZones = zones;
				zonesStore.setZones(zones);
			});
		}
	});

	// Get cached zones for instant display
	const cached = zonesStore.getCached();

	// Group zones by account
	function getAccounts(zones: Zone[]): string[] {
		return [...new Set(zones.map(z => z.account))];
	}

	// Filter zones
	function filterZones(zones: Zone[]): Zone[] {
		let filtered = zones;

		if (selectedAccount !== 'all') {
			filtered = filtered.filter(z => z.account === selectedAccount);
		}

		if (searchQuery) {
			const query = searchQuery.toLowerCase();
			filtered = filtered.filter(z => z.name.toLowerCase().includes(query));
		}

		return filtered;
	}

	const accounts = $derived(resolvedZones.length > 0 ? getAccounts(resolvedZones) : (cached ? getAccounts(cached) : []));
	const filteredZones = $derived(filterZones(resolvedZones.length > 0 ? resolvedZones : (cached || [])));
</script>

<svelte:head>
	<title>Zones - CF Control</title>
</svelte:head>

<div>

	<!-- Main Content -->
	<main class="mx-auto max-w-7xl px-4 py-8">
		<div class="mb-6 flex items-center justify-between">
			<h2 class="text-2xl font-bold">Zones</h2>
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

		<!-- Filters -->
		<div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
			<div class="flex-1">
				<Input
					type="text"
					placeholder="Search zones..."
					bind:value={searchQuery}
				/>
			</div>
			<Select bind:value={selectedAccount}>
				<option value="all">All Accounts</option>
				{#each accounts as account}
					<option value={account}>{account}</option>
				{/each}
			</Select>
		</div>

		<!-- Zones Table -->
		<div class="-mx-4 overflow-x-auto sm:mx-0">
			<div class="inline-block min-w-full align-middle sm:rounded-lg sm:border sm:border-zinc-800">
				<table class="min-w-full">
					<thead class="bg-zinc-900">
						<tr>
							<th class="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-400">Zone</th>
							<th class="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-400">Status</th>
							<th class="whitespace-nowrap px-4 py-3 text-left text-sm font-medium text-zinc-400">Account</th>
							<th class="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-zinc-400">Actions</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-zinc-800">
						{#await data.zones}
							<!-- Skeleton rows while loading -->
							{#if cached && cached.length > 0}
								<!-- Show cached data with loading indicator -->
								{#each filterZones(cached) as zone}
									<tr class="bg-zinc-900/30">
										<td class="whitespace-nowrap px-4 py-2.5 font-medium text-zinc-400">{zone.name}</td>
										<td class="whitespace-nowrap px-4 py-2.5">
											<Badge variant="default">{zone.status}</Badge>
										</td>
										<td class="whitespace-nowrap px-4 py-2.5 text-sm text-zinc-500">{zone.account}</td>
										<td class="whitespace-nowrap px-4 py-2.5 text-right">
											<Button variant="ghost" size="sm" disabled>Purge</Button>
										</td>
									</tr>
								{/each}
							{:else}
								<!-- Skeleton placeholders -->
								{#each Array(5) as _}
									<tr class="bg-zinc-900/50">
										<td class="whitespace-nowrap px-4 py-2.5">
											<div class="h-5 w-40 animate-pulse rounded bg-zinc-800"></div>
										</td>
										<td class="whitespace-nowrap px-4 py-2.5">
											<div class="h-5 w-14 animate-pulse rounded-full bg-zinc-800"></div>
										</td>
										<td class="whitespace-nowrap px-4 py-2.5">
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
								<tr class="bg-zinc-900/50 hover:bg-zinc-900">
									<td class="whitespace-nowrap px-4 py-2.5 font-medium text-zinc-100">{zone.name}</td>
									<td class="whitespace-nowrap px-4 py-2.5">
										{#if zone.status === 'active'}
											<Badge variant="success">Active</Badge>
										{:else}
											<Badge variant="warning">{zone.status}</Badge>
										{/if}
									</td>
									<td class="whitespace-nowrap px-4 py-2.5 text-sm text-zinc-400">{zone.account}</td>
									<td class="whitespace-nowrap px-4 py-2.5 text-right">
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
	</main>
</div>
