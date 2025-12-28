<script lang="ts">
	import { Button, Modal, Progress } from '$lib/components/ui';
	import { selectedZones, selectedCount, selectedArray, hasSelection } from '$lib/stores/selection';
	import type { Zone } from '$lib/stores/zones';

	interface Props {
		onSaveSet?: () => void;
	}

	let { onSaveSet }: Props = $props();

	interface ActionProgress {
		zoneId: string;
		zoneName: string;
		status: 'pending' | 'running' | 'success' | 'error';
		message?: string;
	}

	let showPurgeModal = $state(false);
	let purgeInProgress = $state(false);
	let purgeProgress = $state<ActionProgress[]>([]);
	let purgeComplete = $state(false);

	const count = $derived($selectedCount);
	const zones = $derived($selectedArray);
	const visible = $derived($hasSelection);

	function clearSelection() {
		selectedZones.clear();
	}

	async function startPurge() {
		if (zones.length === 0) return;

		purgeInProgress = true;
		purgeComplete = false;
		purgeProgress = zones.map((z) => ({
			zoneId: z.id,
			zoneName: z.name,
			status: 'pending' as const
		}));

		// Process zones sequentially to avoid rate limits
		for (let i = 0; i < zones.length; i++) {
			const zone = zones[i];

			// Update status to running
			purgeProgress = purgeProgress.map((p) =>
				p.zoneId === zone.id ? { ...p, status: 'running' as const } : p
			);

			try {
				const res = await fetch('/api/purge', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ zoneId: zone.id, purgeAll: true })
				});

				if (res.ok) {
					purgeProgress = purgeProgress.map((p) =>
						p.zoneId === zone.id ? { ...p, status: 'success' as const } : p
					);
				} else {
					const data = await res.json().catch(() => ({ error: 'Unknown error' }));
					purgeProgress = purgeProgress.map((p) =>
						p.zoneId === zone.id
							? { ...p, status: 'error' as const, message: data.error || 'Failed' }
							: p
					);
				}
			} catch (err) {
				purgeProgress = purgeProgress.map((p) =>
					p.zoneId === zone.id
						? { ...p, status: 'error' as const, message: 'Network error' }
						: p
				);
			}

			// Small delay between requests
			if (i < zones.length - 1) {
				await new Promise((r) => setTimeout(r, 200));
			}
		}

		purgeInProgress = false;
		purgeComplete = true;
	}

	function closePurgeModal() {
		if (!purgeInProgress) {
			showPurgeModal = false;
			purgeProgress = [];
			purgeComplete = false;
		}
	}

	const completedCount = $derived(purgeProgress.filter((p) => p.status === 'success').length);
	const errorCount = $derived(purgeProgress.filter((p) => p.status === 'error').length);
	const progressPercent = $derived(
		purgeProgress.length > 0
			? ((completedCount + errorCount) / purgeProgress.length) * 100
			: 0
	);
</script>

{#if visible}
	<div class="selection-bar">
		<div class="selection-bar-content">
			<span class="text-sm font-medium text-zinc-100 shrink-0">
				{count} selected
			</span>

			<div class="h-4 w-px bg-zinc-700 shrink-0"></div>

			<Button
				variant="destructive"
				size="sm"
				onclick={() => (showPurgeModal = true)}
			>
				<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
				</svg>
				Purge
			</Button>

			{#if onSaveSet}
				<div class="h-4 w-px bg-zinc-700 shrink-0"></div>

				<Button variant="secondary" size="sm" onclick={onSaveSet}>
					<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z" />
						<path d="M17 21v-8H7v8M7 3v5h8" />
					</svg>
					<span class="hidden sm:inline">Save Set</span>
				</Button>
			{/if}

			<Button variant="ghost" size="sm" onclick={clearSelection}>
				<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M18 6L6 18M6 6l12 12" />
				</svg>
				<span class="hidden sm:inline">Clear</span>
			</Button>
		</div>
	</div>
{/if}

<!-- Purge Modal -->
<Modal bind:open={showPurgeModal} title="Purge Cache" size="lg" onclose={closePurgeModal}>
	{#if !purgeInProgress && !purgeComplete}
		<div class="space-y-4">
			<p class="text-sm text-zinc-400">
				This will purge all cached content for the following zones:
			</p>
			<div class="max-h-48 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900/50">
				{#each zones as zone}
					<div class="flex items-center gap-3 border-b border-zinc-800 px-3 py-2 last:border-0">
						<span class="text-sm text-zinc-100">{zone.name}</span>
						<span class="text-xs text-zinc-500">{zone.account}</span>
					</div>
				{/each}
			</div>
			<p class="text-xs text-zinc-500">
				This action cannot be undone. Cached content will be re-fetched from your origin server.
			</p>
		</div>
	{:else}
		<div class="space-y-4">
			<div class="flex items-center justify-between">
				<span class="text-sm text-zinc-400">
					{#if purgeInProgress}
						Purging cache...
					{:else}
						Purge complete
					{/if}
				</span>
				<span class="text-sm tabular-nums text-zinc-500">
					{completedCount + errorCount}/{purgeProgress.length}
				</span>
			</div>

			<Progress value={progressPercent} size="md" />

			<div class="max-h-64 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900/50">
				{#each purgeProgress as item}
					<div class="flex items-center justify-between border-b border-zinc-800 px-3 py-2 last:border-0">
						<span class="text-sm text-zinc-100">{item.zoneName}</span>
						<div class="flex items-center gap-2">
							{#if item.status === 'pending'}
								<span class="text-xs text-zinc-500">Pending</span>
							{:else if item.status === 'running'}
								<div class="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent"></div>
							{:else if item.status === 'success'}
								<svg class="h-4 w-4 text-green-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<path d="M20 6L9 17l-5-5" />
								</svg>
							{:else if item.status === 'error'}
								<span class="text-xs text-red-400" title={item.message}>Failed</span>
								<svg class="h-4 w-4 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<path d="M18 6L6 18M6 6l12 12" />
								</svg>
							{/if}
						</div>
					</div>
				{/each}
			</div>

			{#if purgeComplete}
				<div class="flex items-center justify-between rounded-lg bg-zinc-800/50 px-3 py-2">
					<span class="text-sm text-zinc-300">
						{completedCount} succeeded, {errorCount} failed
					</span>
				</div>
			{/if}
		</div>
	{/if}

	{#snippet footer()}
		{#if !purgeInProgress && !purgeComplete}
			<Button variant="ghost" onclick={closePurgeModal}>Cancel</Button>
			<Button variant="destructive" onclick={startPurge}>
				Purge {count} Zone{count !== 1 ? 's' : ''}
			</Button>
		{:else if purgeComplete}
			<Button variant="secondary" onclick={closePurgeModal}>Close</Button>
		{:else}
			<Button variant="ghost" disabled>Purging...</Button>
		{/if}
	{/snippet}
</Modal>

<style>
	.selection-bar {
		position: fixed;
		bottom: 1rem;
		left: 1rem;
		right: 1rem;
		z-index: 9998;
		animation: slideUp 0.2s ease;
		display: flex;
		justify-content: center;
	}

	.selection-bar-content {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.625rem 0.875rem;
		background: rgba(24, 24, 27, 0.95);
		backdrop-filter: blur(12px);
		border: 1px solid rgb(63 63 70);
		border-radius: 0.75rem;
		box-shadow:
			0 10px 40px -10px rgba(0, 0, 0, 0.5),
			0 0 0 1px rgba(255, 255, 255, 0.05);
	}

	@media (min-width: 640px) {
		.selection-bar {
			bottom: 1.5rem;
			left: 50%;
			right: auto;
			transform: translateX(-50%);
		}

		.selection-bar-content {
			gap: 1rem;
			padding: 0.75rem 1rem;
			border-radius: 1rem;
		}
	}

	@keyframes slideUp {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	@media (min-width: 640px) {
		@keyframes slideUp {
			from {
				opacity: 0;
				transform: translateX(-50%) translateY(10px);
			}
			to {
				opacity: 1;
				transform: translateX(-50%) translateY(0);
			}
		}
	}
</style>
