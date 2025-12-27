<script lang="ts">
	import type { PageData } from './$types';
	import { zonesStore, getStats } from '$lib/stores/zones';

	let { data }: { data: PageData } = $props();

	// Update cache when zones load
	$effect(() => {
		if (data.zones instanceof Promise) {
			data.zones.then(zones => {
				zonesStore.setZones(zones);
			});
		}
	});

	// Get cached zones for instant display
	const cached = zonesStore.getCached();
</script>

<svelte:head>
	<title>Dashboard - CF Control</title>
</svelte:head>

<div>

	<!-- Main Content -->
	<main class="mx-auto max-w-7xl px-4 py-8">
		<h2 class="mb-6 text-2xl font-bold">Welcome, {data.user?.name || data.user?.email}</h2>

		<!-- Stats Cards with Streaming -->
		<div class="grid gap-6 md:grid-cols-3">
			{#await data.zones}
				<!-- Skeleton loading state - show cached data if available -->
				{@const cachedStats = cached ? getStats(cached) : null}
				<div class="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
					<h3 class="text-sm font-medium text-zinc-400">Total Zones</h3>
					{#if cachedStats}
						<p class="mt-2 text-3xl font-bold text-zinc-500">{cachedStats.totalZones}</p>
						<p class="mt-1 text-xs text-zinc-600">Updating...</p>
					{:else}
						<div class="mt-2 h-9 w-16 animate-pulse rounded bg-zinc-800"></div>
					{/if}
				</div>
				<div class="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
					<h3 class="text-sm font-medium text-zinc-400">Active Zones</h3>
					{#if cachedStats}
						<p class="mt-2 text-3xl font-bold text-green-500/50">{cachedStats.activeZones}</p>
						<p class="mt-1 text-xs text-zinc-600">Updating...</p>
					{:else}
						<div class="mt-2 h-9 w-16 animate-pulse rounded bg-zinc-800"></div>
					{/if}
				</div>
				<div class="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
					<h3 class="text-sm font-medium text-zinc-400">Accounts</h3>
					{#if cachedStats}
						<p class="mt-2 text-3xl font-bold text-zinc-500">{cachedStats.accounts}</p>
						<p class="mt-1 text-xs text-zinc-600">Updating...</p>
					{:else}
						<div class="mt-2 h-9 w-16 animate-pulse rounded bg-zinc-800"></div>
					{/if}
				</div>
			{:then zones}
				{@const stats = getStats(zones)}
				<div class="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
					<h3 class="text-sm font-medium text-zinc-400">Total Zones</h3>
					<p class="mt-2 text-3xl font-bold">{stats.totalZones}</p>
				</div>
				<div class="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
					<h3 class="text-sm font-medium text-zinc-400">Active Zones</h3>
					<p class="mt-2 text-3xl font-bold text-green-500">{stats.activeZones}</p>
				</div>
				<div class="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
					<h3 class="text-sm font-medium text-zinc-400">Accounts</h3>
					<p class="mt-2 text-3xl font-bold">{stats.accounts}</p>
				</div>
			{:catch error}
				<div class="col-span-3 rounded-lg border border-red-800 bg-red-900/20 p-6">
					<p class="text-red-400">Failed to load zones: {error.message}</p>
				</div>
			{/await}
		</div>

		<div class="mt-8 grid gap-6 md:grid-cols-2">
			<a
				href="/zones"
				class="flex items-center gap-4 rounded-lg border border-zinc-800 bg-zinc-900 p-6 transition-colors hover:border-zinc-700"
			>
				<div class="rounded-lg bg-orange-500/10 p-3">
					<svg class="h-6 w-6 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
					</svg>
				</div>
				<div>
					<h3 class="font-semibold">View Zones</h3>
					<p class="text-sm text-zinc-400">List all zones across your accounts</p>
				</div>
			</a>
			<a
				href="/purge"
				class="flex items-center gap-4 rounded-lg border border-zinc-800 bg-zinc-900 p-6 transition-colors hover:border-zinc-700"
			>
				<div class="rounded-lg bg-red-500/10 p-3">
					<svg class="h-6 w-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
					</svg>
				</div>
				<div>
					<h3 class="font-semibold">Purge Cache</h3>
					<p class="text-sm text-zinc-400">Clear cached content for your zones</p>
				</div>
			</a>
		</div>
	</main>
</div>
