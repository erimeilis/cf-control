<script lang="ts">
	import { Button, ConfirmModal } from '$lib/components/ui';
	import { zoneSetsStore, type ZoneSet } from '$lib/stores/zoneSets';
	import { selectedZones } from '$lib/stores/selection';
	import type { Zone } from '$lib/stores/zones';

	interface Props {
		zones: Zone[];
		onCreateSet?: () => void;
		onEditSet?: (set: ZoneSet) => void;
	}

	let { zones, onCreateSet, onEditSet }: Props = $props();

	let isCollapsed = $state(false);
	let contextMenuSet = $state<ZoneSet | null>(null);
	let contextMenuPos = $state({ x: 0, y: 0 });

	const sets = $derived($zoneSetsStore);
	let loading = $state(false);

	// Export/Import state
	let exporting = $state(false);
	let importing = $state(false);
	let importInput = $state<HTMLInputElement | null>(null);
	let importMessage = $state<{ type: 'success' | 'error'; text: string } | null>(null);

	async function handleExport() {
		exporting = true;
		try {
			const res = await fetch('/api/zone-sets/export');
			if (!res.ok) throw new Error('Export failed');

			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `cf-control-zone-sets-${new Date().toISOString().split('T')[0]}.json`;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			URL.revokeObjectURL(url);
		} catch (err) {
			console.error('Export failed:', err);
			importMessage = { type: 'error', text: 'Export failed' };
			setTimeout(() => (importMessage = null), 3000);
		} finally {
			exporting = false;
		}
	}

	function triggerImport() {
		importInput?.click();
	}

	async function handleImport(e: Event) {
		const input = e.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;

		importing = true;
		importMessage = null;

		try {
			const text = await file.text();
			const data = JSON.parse(text);

			const res = await fetch('/api/zone-sets/import', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(data)
			});

			const result = await res.json();

			if (!res.ok) {
				throw new Error(result.error || 'Import failed');
			}

			importMessage = {
				type: 'success',
				text: `Imported ${result.imported} set${result.imported !== 1 ? 's' : ''}${result.skipped > 0 ? `, ${result.skipped} skipped` : ''}`
			};

			// Refresh zone sets
			await zoneSetsStore.load();
		} catch (err) {
			console.error('Import failed:', err);
			importMessage = {
				type: 'error',
				text: err instanceof Error ? err.message : 'Import failed'
			};
		} finally {
			importing = false;
			input.value = '';
			setTimeout(() => (importMessage = null), 5000);
		}
	}

	// Confirm dialog state
	let showDeleteConfirm = $state(false);
	let pendingDeleteSet = $state<ZoneSet | null>(null);

	function selectSetZones(set: ZoneSet) {
		// Find zones that exist in this set
		const setZoneIds = new Set(set.members.map((m) => m.zoneId));
		const zonesToSelect = zones.filter((z) => setZoneIds.has(z.id));
		selectedZones.selectFromSet(zonesToSelect, set.id);
	}

	function handleContextMenu(e: MouseEvent, set: ZoneSet) {
		e.preventDefault();
		contextMenuSet = set;
		contextMenuPos = { x: e.clientX, y: e.clientY };
	}

	function closeContextMenu() {
		contextMenuSet = null;
	}

	function confirmDeleteSet(set: ZoneSet) {
		pendingDeleteSet = set;
		showDeleteConfirm = true;
		closeContextMenu();
	}

	async function executeDeleteSet() {
		if (pendingDeleteSet) {
			await zoneSetsStore.delete(pendingDeleteSet.id);
			pendingDeleteSet = null;
		}
	}

	// Close context menu when clicking outside
	function handleWindowClick() {
		closeContextMenu();
	}

	// Color dot component
	function getColorStyle(color: string) {
		return `background-color: ${color}`;
	}
</script>

<svelte:window onclick={handleWindowClick} />

<div class="zone-sets-panel" class:collapsed={isCollapsed}>
	<button class="panel-header" onclick={() => (isCollapsed = !isCollapsed)}>
		<div class="header-left">
			<svg
				class="chevron"
				class:rotated={isCollapsed}
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
			>
				<path d="M19 9l-7 7-7-7" />
			</svg>
			<span class="header-title">Zone Sets</span>
			{#if sets.length > 0}
				<span class="header-count">({sets.length})</span>
			{/if}
		</div>
	</button>

	{#if !isCollapsed}
		<div class="panel-content">
			{#if loading}
				<div class="loading-state">
					<div class="spinner"></div>
					<span>Loading sets...</span>
				</div>
			{:else if sets.length === 0}
				<div class="empty-state">
					<p>No saved zone sets</p>
					<p class="hint">Select zones and save them for quick access</p>
				</div>
			{:else}
				<div class="sets-list">
					{#each sets as set (set.id)}
						<button
							class="set-item"
							onclick={() => selectSetZones(set)}
							oncontextmenu={(e) => handleContextMenu(e, set)}
							title="Click to select zones, right-click for options"
						>
							<span class="set-color" style={getColorStyle(set.color)}></span>
							<span class="set-name">{set.name}</span>
							<span class="set-count">({set.memberCount})</span>
						</button>
					{/each}
				</div>
			{/if}

			<div class="panel-footer">
				{#if importMessage}
					<div class="import-message" class:success={importMessage.type === 'success'} class:error={importMessage.type === 'error'}>
						{importMessage.text}
					</div>
				{/if}
				<div class="footer-buttons">
					<Button variant="ghost" size="sm" onclick={onCreateSet} class="flex-1">
						<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M12 5v14m-7-7h14" />
						</svg>
						New
					</Button>
					<Button variant="ghost" size="sm" onclick={handleExport} disabled={exporting || sets.length === 0} class="flex-1">
						<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
						</svg>
						{exporting ? '...' : 'Export'}
					</Button>
					<Button variant="ghost" size="sm" onclick={triggerImport} disabled={importing} class="flex-1">
						<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
						</svg>
						{importing ? '...' : 'Import'}
					</Button>
				</div>
				<input
					bind:this={importInput}
					type="file"
					accept=".json"
					class="hidden"
					onchange={handleImport}
				/>
			</div>
		</div>
	{/if}
</div>

<!-- Context Menu -->
{#if contextMenuSet}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<div
		class="context-menu"
		role="menu"
		tabindex="-1"
		style="left: {contextMenuPos.x}px; top: {contextMenuPos.y}px"
		onclick={(e) => e.stopPropagation()}
	>
		<button
			class="context-item"
			onclick={() => {
				if (contextMenuSet) {
					selectSetZones(contextMenuSet);
					closeContextMenu();
				}
			}}
		>
			<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M5 13l4 4L19 7" />
			</svg>
			Select Zones
		</button>
		<button
			class="context-item"
			onclick={() => {
				if (contextMenuSet) {
					onEditSet?.(contextMenuSet);
					closeContextMenu();
				}
			}}
		>
			<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
				<path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
			</svg>
			Edit Set
		</button>
		<div class="context-divider"></div>
		<button class="context-item danger" onclick={() => contextMenuSet && confirmDeleteSet(contextMenuSet)}>
			<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
			</svg>
			Delete
		</button>
	</div>
{/if}

<style>
	.zone-sets-panel {
		background-color: rgba(24, 24, 27, 0.5);
		border: 1px solid rgb(39 39 42);
		border-radius: 0.75rem;
		overflow: hidden;
	}

	.panel-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		padding: 0.75rem 1rem;
		background: transparent;
		border: none;
		cursor: pointer;
		transition: background-color 0.15s ease;
	}

	.panel-header:hover {
		background-color: rgba(63, 63, 70, 0.3);
	}

	.header-left {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.chevron {
		width: 1rem;
		height: 1rem;
		color: rgb(161 161 170);
		transition: transform 0.2s ease;
	}

	.chevron.rotated {
		transform: rotate(-90deg);
	}

	.header-title {
		font-size: 0.875rem;
		font-weight: 500;
		color: rgb(244 244 245);
	}

	.header-count {
		font-size: 0.75rem;
		color: rgb(161 161 170);
	}

	.panel-content {
		border-top: 1px solid rgb(39 39 42);
	}

	.loading-state,
	.empty-state {
		padding: 1.5rem 1rem;
		text-align: center;
	}

	.loading-state {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		color: rgb(161 161 170);
		font-size: 0.875rem;
	}

	.spinner {
		width: 1rem;
		height: 1rem;
		border: 2px solid rgb(63 63 70);
		border-top-color: rgb(251 146 60);
		border-radius: 50%;
		animation: spin 0.6s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	.empty-state p {
		margin: 0;
		color: rgb(113 113 122);
		font-size: 0.875rem;
	}

	.empty-state .hint {
		margin-top: 0.25rem;
		font-size: 0.75rem;
	}

	.sets-list {
		max-height: 200px;
		overflow-y: auto;
	}

	.set-item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		padding: 0.5rem 1rem;
		background: transparent;
		border: none;
		cursor: pointer;
		text-align: left;
		transition: background-color 0.1s ease;
	}

	.set-item:hover {
		background-color: rgba(63, 63, 70, 0.5);
	}

	.set-color {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.set-name {
		flex: 1;
		font-size: 0.875rem;
		color: rgb(244 244 245);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.set-count {
		font-size: 0.75rem;
		color: rgb(113 113 122);
		flex-shrink: 0;
	}

	.panel-footer {
		padding: 0.5rem;
		border-top: 1px solid rgb(39 39 42);
	}

	.footer-buttons {
		display: flex;
		gap: 0.25rem;
	}

	.import-message {
		padding: 0.375rem 0.5rem;
		margin-bottom: 0.5rem;
		border-radius: 0.375rem;
		font-size: 0.75rem;
		text-align: center;
	}

	.import-message.success {
		background-color: rgba(34, 197, 94, 0.1);
		color: rgb(74 222 128);
	}

	.import-message.error {
		background-color: rgba(239, 68, 68, 0.1);
		color: rgb(248 113 113);
	}

	.hidden {
		display: none;
	}

	/* Context Menu */
	.context-menu {
		position: fixed;
		z-index: 9999;
		min-width: 160px;
		padding: 0.25rem;
		background-color: rgb(24 24 27);
		border: 1px solid rgb(63 63 70);
		border-radius: 0.5rem;
		box-shadow: 0 10px 40px -10px rgba(0, 0, 0, 0.5);
	}

	.context-item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		padding: 0.5rem 0.75rem;
		background: transparent;
		border: none;
		border-radius: 0.375rem;
		font-size: 0.875rem;
		color: rgb(244 244 245);
		cursor: pointer;
		text-align: left;
		transition: background-color 0.1s ease;
	}

	.context-item:hover {
		background-color: rgb(63 63 70);
	}

	.context-item.danger {
		color: rgb(248 113 113);
	}

	.context-item.danger:hover {
		background-color: rgba(220, 38, 38, 0.2);
	}

	.context-divider {
		height: 1px;
		margin: 0.25rem 0;
		background-color: rgb(63 63 70);
	}
</style>

<ConfirmModal
	bind:open={showDeleteConfirm}
	title="Delete Zone Set"
	message={pendingDeleteSet ? `Delete "${pendingDeleteSet.name}"? This action cannot be undone.` : ''}
	variant="danger"
	confirmText="Delete"
	onconfirm={executeDeleteSet}
	oncancel={() => (pendingDeleteSet = null)}
/>
