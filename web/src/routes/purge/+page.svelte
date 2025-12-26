<script lang="ts">
	import type { PageData, ActionData } from './$types';
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let selectedZone = $state('');
	let purgeType = $state<'all' | 'urls'>('all');
	let urls = $state('');
	let isSubmitting = $state(false);

	// Set initial zone from query param (only once)
	$effect(() => {
		const preselected = data.preselectedZoneId;
		if (preselected) {
			untrack(() => {
				selectedZone = preselected;
			});
		}
	});

	const selectedZoneData = $derived(data.zones.find((z) => z.id === selectedZone));
</script>

<svelte:head>
	<title>Purge Cache - CF Control</title>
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
				class="border-b-2 border-transparent px-4 py-3 text-sm font-medium text-zinc-400 hover:text-zinc-200"
			>
				Zones
			</a>
			<a
				href="/purge"
				class="border-b-2 border-orange-500 px-4 py-3 text-sm font-medium text-orange-500"
			>
				Purge Cache
			</a>
		</div>
	</nav>

	<!-- Main Content -->
	<main class="mx-auto max-w-2xl px-4 py-8">
		<h2 class="mb-6 text-2xl font-bold">Purge Cache</h2>

		{#if form?.success}
			<div class="mb-6 rounded-lg bg-green-500/10 p-4 text-green-400">
				{form.message}
			</div>
		{/if}

		{#if form?.error}
			<div class="mb-6 rounded-lg bg-red-500/10 p-4 text-red-400">
				{form.error}
			</div>
		{/if}

		<form
			method="POST"
			action="?/purge"
			use:enhance={() => {
				isSubmitting = true;
				return async ({ update }) => {
					await update();
					isSubmitting = false;
				};
			}}
			class="space-y-6"
		>
			<!-- Zone Selection -->
			<div>
				<label for="zone" class="mb-2 block text-sm font-medium text-zinc-300">Select Zone</label>
				<select
					id="zone"
					name="zoneId"
					bind:value={selectedZone}
					required
					class="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-3 text-zinc-100 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
				>
					<option value="">Choose a zone...</option>
					{#each data.zones as zone}
						<option value={zone.id}>{zone.name} ({zone.account})</option>
					{/each}
				</select>
				{#if selectedZoneData}
					<p class="mt-1 text-xs text-zinc-500">Zone ID: {selectedZoneData.id}</p>
				{/if}
			</div>

			<!-- Purge Type -->
			<fieldset>
				<legend class="mb-2 block text-sm font-medium text-zinc-300">Purge Type</legend>
				<div class="flex gap-4">
					<label class="flex items-center gap-2">
						<input
							type="radio"
							name="purgeType"
							value="all"
							bind:group={purgeType}
							class="h-4 w-4 border-zinc-600 bg-zinc-800 text-orange-500 focus:ring-orange-500"
						/>
						<span class="text-zinc-300">Purge Everything</span>
					</label>
					<label class="flex items-center gap-2">
						<input
							type="radio"
							name="purgeType"
							value="urls"
							bind:group={purgeType}
							class="h-4 w-4 border-zinc-600 bg-zinc-800 text-orange-500 focus:ring-orange-500"
						/>
						<span class="text-zinc-300">Purge by URL</span>
					</label>
				</div>
			</fieldset>

			<!-- URLs Input (if purge by URL) -->
			{#if purgeType === 'urls'}
				<div>
					<label for="urls" class="mb-2 block text-sm font-medium text-zinc-300">
						URLs to Purge (one per line, max 30)
					</label>
					<textarea
						id="urls"
						name="urls"
						bind:value={urls}
						rows="6"
						placeholder="https://example.com/page1&#10;https://example.com/page2&#10;https://example.com/assets/style.css"
						class="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-3 text-zinc-100 placeholder-zinc-500 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
					></textarea>
					<p class="mt-1 text-xs text-zinc-500">
						Enter full URLs including protocol (https://)
					</p>
				</div>
			{:else}
				<input type="hidden" name="urls" value="" />
			{/if}

			<!-- Warning for purge all -->
			{#if purgeType === 'all' && selectedZone}
				<div class="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-4">
					<div class="flex items-start gap-3">
						<svg
							class="mt-0.5 h-5 w-5 flex-shrink-0 text-yellow-500"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
							/>
						</svg>
						<div>
							<p class="font-medium text-yellow-500">Warning</p>
							<p class="mt-1 text-sm text-yellow-400/80">
								This will purge all cached content for <strong>{selectedZoneData?.name}</strong>.
								This action cannot be undone and may temporarily increase origin server load.
							</p>
						</div>
					</div>
				</div>
			{/if}

			<!-- Submit Button -->
			<button
				type="submit"
				disabled={!selectedZone || isSubmitting}
				class="w-full rounded-lg bg-red-600 px-4 py-3 font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
			>
				{#if isSubmitting}
					<span class="flex items-center justify-center gap-2">
						<svg class="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
							<circle
								class="opacity-25"
								cx="12"
								cy="12"
								r="10"
								stroke="currentColor"
								stroke-width="4"
							></circle>
							<path
								class="opacity-75"
								fill="currentColor"
								d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
							></path>
						</svg>
						Purging...
					</span>
				{:else}
					{purgeType === 'all' ? 'Purge All Cache' : 'Purge Selected URLs'}
				{/if}
			</button>
		</form>
	</main>
</div>
