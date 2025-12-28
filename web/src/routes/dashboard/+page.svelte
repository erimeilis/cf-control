<script lang="ts">
	import type { PageData } from './$types';
	import { zonesStore } from '$lib/stores/zones';

	let { data }: { data: PageData } = $props();

	$effect(() => {
		if (data.zones instanceof Promise) {
			data.zones.then((zones) => {
				zonesStore.setZones(zones);
			});
		}
	});

	const cached = zonesStore.getCached();

	let resolvedZoneCount = $state<number | null>(null);

	$effect(() => {
		if (data.zones instanceof Promise) {
			data.zones.then((zones) => {
				resolvedZoneCount = zones.filter((z) => z.status === 'active').length;
			});
		}
	});

	const cachedZoneCount = $derived(cached ? cached.filter((z) => z.status === 'active').length : null);
	const activeZoneCount = $derived(resolvedZoneCount ?? cachedZoneCount);

	const accountCount = $derived(data.accountCount);
	const adminCount = $derived(data.adminCount);
</script>

<svelte:head>
	<title>Dashboard - CF Control</title>
</svelte:head>

<main class="mx-auto max-w-7xl px-4 py-8">
	<h2 class="mb-8 text-2xl font-bold">Welcome, {data.user?.name || data.user?.email}</h2>

	<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		<a href="/zones" class="nav-card group">
			<div class="nav-card-icon bg-orange-500/10 group-hover:bg-orange-500/20">
				<svg class="h-6 w-6 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
				</svg>
			</div>
			<div class="nav-card-body">
				<h3 class="nav-card-title group-hover:text-white">Zones</h3>
				<p class="nav-card-desc group-hover:text-zinc-400">Manage your Cloudflare zones</p>
			</div>
			{#if activeZoneCount !== null}
				<span class="nav-card-badge">{activeZoneCount}</span>
			{:else}
				<span class="nav-card-badge animate-pulse">--</span>
			{/if}
			<svg class="nav-card-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M9 5l7 7-7 7" />
			</svg>
		</a>

		<a href="/accounts" class="nav-card group">
			<div class="nav-card-icon bg-blue-500/10 group-hover:bg-blue-500/20">
				<svg class="h-6 w-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
				</svg>
			</div>
			<div class="nav-card-body">
				<h3 class="nav-card-title group-hover:text-white">Accounts</h3>
				<p class="nav-card-desc group-hover:text-zinc-400">Connected Cloudflare accounts</p>
			</div>
			<span class="nav-card-badge">{accountCount}</span>
			<svg class="nav-card-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M9 5l7 7-7 7" />
			</svg>
		</a>

		<a href="/admins" class="nav-card group">
			<div class="nav-card-icon bg-purple-500/10 group-hover:bg-purple-500/20">
				<svg class="h-6 w-6 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
				</svg>
			</div>
			<div class="nav-card-body">
				<h3 class="nav-card-title group-hover:text-white">Admins</h3>
				<p class="nav-card-desc group-hover:text-zinc-400">Manage admin access</p>
			</div>
			<span class="nav-card-badge">{adminCount}</span>
			<svg class="nav-card-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M9 5l7 7-7 7" />
			</svg>
		</a>
	</div>
</main>

<style>
	.nav-card {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1.25rem;
		background: rgba(24, 24, 27, 0.6);
		border: 1px solid rgb(39 39 42);
		border-radius: 0.75rem;
		transition: all 0.2s ease;
	}

	.nav-card:hover {
		background: rgba(39, 39, 42, 0.6);
		border-color: rgb(63 63 70);
		transform: translateY(-2px);
		box-shadow:
			0 10px 40px -10px rgba(0, 0, 0, 0.4),
			0 0 20px -5px rgba(251, 146, 60, 0.1);
	}

	.nav-card-icon {
		flex-shrink: 0;
		padding: 0.75rem;
		border-radius: 0.625rem;
		transition: background-color 0.2s ease;
	}

	.nav-card-body {
		flex: 1;
		min-width: 0;
	}

	.nav-card-title {
		font-weight: 600;
		color: rgb(244 244 245);
		transition: color 0.2s ease;
	}

	.nav-card-desc {
		margin-top: 0.125rem;
		font-size: 0.875rem;
		color: rgb(113 113 122);
		transition: color 0.2s ease;
	}

	.nav-card-badge {
		flex-shrink: 0;
		padding: 0.125rem 0.625rem;
		font-size: 0.875rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		color: rgb(161 161 170);
		background: rgba(63, 63, 70, 0.5);
		border-radius: 9999px;
	}

	.nav-card-arrow {
		flex-shrink: 0;
		width: 1.25rem;
		height: 1.25rem;
		color: rgb(113 113 122);
		opacity: 0;
		transform: translateX(-4px);
		transition: all 0.2s ease;
	}

	.nav-card:hover .nav-card-arrow {
		opacity: 1;
		transform: translateX(0);
	}
</style>
