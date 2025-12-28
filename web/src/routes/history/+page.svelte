<script lang="ts">
	import { Badge, Button } from '$lib/components/ui';

	interface ActionHistoryItem {
		id: string;
		actionType: string;
		actionName: string;
		zoneCount: number;
		successCount: number;
		errorCount: number;
		duration: number | null;
		details: string | null;
		createdAt: string;
	}

	let history = $state<ActionHistoryItem[]>([]);
	let loading = $state(true);
	let error = $state('');
	let expandedId = $state<string | null>(null);

	$effect(() => {
		loadHistory();
	});

	async function loadHistory() {
		loading = true;
		error = '';

		try {
			const res = await fetch('/api/action-history?limit=50');
			if (!res.ok) {
				throw new Error('Failed to load history');
			}
			const data = await res.json();
			history = data.history;
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to load history';
		} finally {
			loading = false;
		}
	}

	function formatDate(dateStr: string) {
		const date = new Date(dateStr);
		return date.toLocaleString();
	}

	function formatDuration(ms: number | null) {
		if (!ms) return '-';
		if (ms < 1000) return `${ms}ms`;
		return `${(ms / 1000).toFixed(1)}s`;
	}

	function getStatusBadge(item: ActionHistoryItem): 'success' | 'error' | 'warning' {
		if (item.errorCount === 0) return 'success';
		if (item.successCount === 0) return 'error';
		return 'warning';
	}

	function toggleExpand(id: string) {
		expandedId = expandedId === id ? null : id;
	}

	function parseDetails(details: string | null) {
		if (!details) return [];
		try {
			return JSON.parse(details);
		} catch {
			return [];
		}
	}
</script>

<svelte:head>
	<title>Action History - CF Control</title>
</svelte:head>

<main class="mx-auto max-w-4xl px-4 py-8">
	<div class="mb-6 flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-zinc-100">Action History</h1>
			<p class="mt-1 text-sm text-zinc-500">Recent mass actions performed on zones</p>
		</div>
		<Button variant="ghost" size="sm" onclick={loadHistory} disabled={loading}>
			<svg
				class="h-4 w-4 {loading ? 'animate-spin' : ''}"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
			>
				<path d="M21 12a9 9 0 11-9-9" />
				<path d="M21 3v6h-6" />
			</svg>
			Refresh
		</Button>
	</div>

	{#if error}
		<div class="rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>
	{:else if loading}
		<div class="space-y-3">
			{#each Array(5) as _}
				<div class="animate-pulse rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
					<div class="flex items-center gap-4">
						<div class="h-5 w-32 rounded bg-zinc-800"></div>
						<div class="h-4 w-24 rounded bg-zinc-800"></div>
						<div class="ml-auto h-4 w-20 rounded bg-zinc-800"></div>
					</div>
				</div>
			{/each}
		</div>
	{:else if history.length === 0}
		<div class="rounded-lg border border-zinc-800 bg-zinc-900/50 py-12 text-center">
			<svg class="mx-auto h-12 w-12 text-zinc-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
				<path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
			</svg>
			<p class="mt-4 text-zinc-400">No action history yet</p>
			<p class="mt-1 text-sm text-zinc-500">Perform a mass action to see it logged here</p>
		</div>
	{:else}
		<div class="space-y-3">
			{#each history as item (item.id)}
				{@const details = parseDetails(item.details)}
				<div class="rounded-lg border border-zinc-800 bg-zinc-900/50 overflow-hidden">
					<button
						class="w-full px-4 py-3 text-left hover:bg-zinc-800/30 transition-colors"
						onclick={() => toggleExpand(item.id)}
					>
						<div class="flex items-center gap-4">
							<div class="flex items-center gap-2">
								<svg class="h-5 w-5 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									{#if item.actionType === 'purge-all'}
										<path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
									{:else}
										<circle cx="12" cy="12" r="10" />
									{/if}
								</svg>
								<span class="font-medium text-zinc-100">{item.actionName}</span>
							</div>

							<Badge variant={getStatusBadge(item)}>
								{item.successCount}/{item.zoneCount} zones
							</Badge>

							<span class="text-xs text-zinc-500 tabular-nums">
								{formatDuration(item.duration)}
							</span>

							<span class="ml-auto text-xs text-zinc-500">
								{formatDate(item.createdAt)}
							</span>

							<svg
								class="h-4 w-4 text-zinc-500 transition-transform {expandedId === item.id ? 'rotate-180' : ''}"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
							>
								<path d="M19 9l-7 7-7-7" />
							</svg>
						</div>
					</button>

					{#if expandedId === item.id && details.length > 0}
						<div class="border-t border-zinc-800 bg-zinc-950/50 px-4 py-3">
							<div class="max-h-48 overflow-y-auto space-y-1">
								{#each details as zone}
									<div class="flex items-center justify-between py-1">
										<span class="text-sm text-zinc-300">{zone.zoneName}</span>
										<div class="flex items-center gap-2">
											{#if zone.status === 'success'}
												<svg class="h-4 w-4 text-green-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
													<path d="M20 6L9 17l-5-5" />
												</svg>
											{:else if zone.status === 'error'}
												<span class="text-xs text-red-400">{zone.message || 'Failed'}</span>
												<svg class="h-4 w-4 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
													<path d="M18 6L6 18M6 6l12 12" />
												</svg>
											{/if}
										</div>
									</div>
								{/each}
							</div>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</main>
