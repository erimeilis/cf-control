<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Dashboard - CF Control</title>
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
				class="border-b-2 border-orange-500 px-4 py-3 text-sm font-medium text-orange-500"
			>
				Dashboard
			</a>
			<a
				href="/zones"
				class="border-b-2 border-transparent px-4 py-3 text-sm font-medium text-zinc-400 hover:text-zinc-200"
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
		<h2 class="mb-6 text-2xl font-bold">Welcome, {data.user?.name || data.user?.email}</h2>

		<div class="grid gap-6 md:grid-cols-3">
			<div class="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
				<h3 class="text-sm font-medium text-zinc-400">Total Zones</h3>
				<p class="mt-2 text-3xl font-bold">{data.stats.totalZones}</p>
			</div>
			<div class="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
				<h3 class="text-sm font-medium text-zinc-400">Active Zones</h3>
				<p class="mt-2 text-3xl font-bold text-green-500">{data.stats.activeZones}</p>
			</div>
			<div class="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
				<h3 class="text-sm font-medium text-zinc-400">Accounts</h3>
				<p class="mt-2 text-3xl font-bold">{data.stats.accounts}</p>
			</div>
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
