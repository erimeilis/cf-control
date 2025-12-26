<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let searchQuery = $state('');
	let selectedAccount = $state('all');

	const accounts = $derived(Object.keys(data.zonesByAccount));

	const filteredZones = $derived(() => {
		let zones = data.zones;

		if (selectedAccount !== 'all') {
			zones = zones.filter((z) => z.account === selectedAccount);
		}

		if (searchQuery) {
			const query = searchQuery.toLowerCase();
			zones = zones.filter((z) => z.name.toLowerCase().includes(query));
		}

		return zones;
	});
</script>

<svelte:head>
	<title>Zones - CF Control</title>
</svelte:head>

<div class="min-h-screen">
	<!-- Header -->
	<header class="border-b border-zinc-800 bg-zinc-900/50">
		<div class="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
			<h1 class="text-xl font-bold">CF Control</h1>
			<div class="flex items-center gap-4">
				<span class="text-sm text-zinc-400">{data.user?.email}</span>
				<a
					href="/logout"
					class="rounded-lg bg-zinc-800 px-3 py-1.5 text-sm transition-colors hover:bg-zinc-700"
				>
					Logout
				</a>
			</div>
		</div>
	</header>

	<!-- Navigation -->
	<nav class="border-b border-zinc-800 bg-zinc-900/30">
		<div class="mx-auto flex max-w-7xl gap-1 px-4">
			<a
				href="/dashboard"
				class="border-b-2 border-transparent px-4 py-3 text-sm font-medium text-zinc-400 hover:text-zinc-200"
			>
				Dashboard
			</a>
			<a
				href="/zones"
				class="border-b-2 border-orange-500 px-4 py-3 text-sm font-medium text-orange-500"
			>
				Zones
			</a>
			<a
				href="/purge"
				class="border-b-2 border-transparent px-4 py-3 text-sm font-medium text-zinc-400 hover:text-zinc-200"
			>
				Purge Cache
			</a>
		</div>
	</nav>

	<!-- Main Content -->
	<main class="mx-auto max-w-7xl px-4 py-8">
		<div class="mb-6 flex items-center justify-between">
			<h2 class="text-2xl font-bold">Zones</h2>
			<span class="text-sm text-zinc-400">{data.zones.length} total zones</span>
		</div>

		<!-- Filters -->
		<div class="mb-6 flex flex-col gap-4 sm:flex-row">
			<div class="flex-1">
				<input
					type="text"
					placeholder="Search zones..."
					bind:value={searchQuery}
					class="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-zinc-100 placeholder-zinc-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
				/>
			</div>
			<div>
				<select
					bind:value={selectedAccount}
					class="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-zinc-100 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
				>
					<option value="all">All Accounts</option>
					{#each accounts as account}
						<option value={account}>{account}</option>
					{/each}
				</select>
			</div>
		</div>

		<!-- Zones Table -->
		<div class="overflow-hidden rounded-lg border border-zinc-800">
			<table class="w-full">
				<thead class="bg-zinc-900">
					<tr>
						<th class="px-4 py-3 text-left text-sm font-medium text-zinc-400">Zone</th>
						<th class="px-4 py-3 text-left text-sm font-medium text-zinc-400">Status</th>
						<th class="px-4 py-3 text-left text-sm font-medium text-zinc-400">Account</th>
						<th class="px-4 py-3 text-right text-sm font-medium text-zinc-400">Actions</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-zinc-800">
					{#each filteredZones() as zone}
						<tr class="bg-zinc-900/50 hover:bg-zinc-900">
							<td class="px-4 py-3">
								<div class="font-medium text-zinc-100">{zone.name}</div>
								<div class="text-xs text-zinc-500">{zone.id}</div>
							</td>
							<td class="px-4 py-3">
								{#if zone.status === 'active'}
									<span
										class="inline-flex items-center rounded-full bg-green-500/10 px-2 py-1 text-xs font-medium text-green-500"
									>
										Active
									</span>
								{:else}
									<span
										class="inline-flex items-center rounded-full bg-yellow-500/10 px-2 py-1 text-xs font-medium text-yellow-500"
									>
										{zone.status}
									</span>
								{/if}
							</td>
							<td class="px-4 py-3 text-sm text-zinc-400">
								{zone.account}
							</td>
							<td class="px-4 py-3 text-right">
								<a
									href="/purge?zone={zone.id}"
									class="rounded bg-red-500/10 px-3 py-1 text-sm text-red-400 transition-colors hover:bg-red-500/20"
								>
									Purge
								</a>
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
				</tbody>
			</table>
		</div>
	</main>
</div>
