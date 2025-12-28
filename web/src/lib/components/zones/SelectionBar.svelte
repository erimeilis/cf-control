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

	// Action types
	type ActionType = 'purge-all' | 'dev-mode-on' | 'dev-mode-off' | 'attack-mode-on' | 'attack-mode-off';

	// Shared modal state
	let showPurgeModal = $state(false);
	let showDevModeModal = $state(false);
	let showAttackModeModal = $state(false);
	let showActionsMenu = $state(false);

	// Permission state
	let canEditSettings = $state<boolean | null>(null);
	let permissionsLoading = $state(false);
	let lastCheckedZoneIds = $state<string>('');

	// Shared progress state
	let actionInProgress = $state(false);
	let actionProgress = $state<ActionProgress[]>([]);
	let actionComplete = $state(false);
	let currentAction = $state<ActionType | null>(null);

	// Legacy aliases for purge
	const purgeInProgress = $derived(actionInProgress && currentAction === 'purge-all');
	const purgeProgress = $derived(currentAction === 'purge-all' ? actionProgress : []);
	const purgeComplete = $derived(actionComplete && currentAction === 'purge-all');

	const count = $derived($selectedCount);
	const zones = $derived($selectedArray);
	const visible = $derived($hasSelection);

	// Reset permission cache when zones change
	$effect(() => {
		const currentZoneIds = zones.map(z => z.id).sort().join(',');
		if (currentZoneIds !== lastCheckedZoneIds) {
			canEditSettings = null;
		}
	});

	function clearSelection() {
		selectedZones.clear();
	}

	let actionStartTime = $state(0);

	const actionNames: Record<ActionType, string> = {
		'purge-all': 'Purge All Cache',
		'dev-mode-on': 'Enable Development Mode',
		'dev-mode-off': 'Disable Development Mode',
		'attack-mode-on': 'Enable Under Attack Mode',
		'attack-mode-off': 'Disable Under Attack Mode'
	};

	async function recordAction(actionType: ActionType, successCount: number, errCount: number, duration: number) {
		try {
			await fetch('/api/action-history', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					actionType,
					actionName: actionNames[actionType],
					zoneCount: actionProgress.length,
					successCount,
					errorCount: errCount,
					duration,
					details: actionProgress.map((p) => ({
						zoneId: p.zoneId,
						zoneName: p.zoneName,
						status: p.status,
						message: p.message
					}))
				})
			});
		} catch (err) {
			console.error('Failed to record action history:', err);
		}
	}

	async function executeAction(actionType: ActionType) {
		if (zones.length === 0) return;

		currentAction = actionType;
		actionInProgress = true;
		actionComplete = false;
		actionStartTime = Date.now();
		actionProgress = zones.map((z) => ({
			zoneId: z.id,
			zoneName: z.name,
			status: 'pending' as const
		}));

		for (let i = 0; i < zones.length; i++) {
			const zone = zones[i];

			actionProgress = actionProgress.map((p) =>
				p.zoneId === zone.id ? { ...p, status: 'running' as const } : p
			);

			try {
				let res: Response;

				if (actionType === 'purge-all') {
					res = await fetch('/api/purge', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ zoneId: zone.id, purgeAll: true })
					});
				} else if (actionType === 'dev-mode-on' || actionType === 'dev-mode-off') {
					res = await fetch('/api/zone-settings', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({
							zoneId: zone.id,
							setting: 'development_mode',
							value: actionType === 'dev-mode-on'
						})
					});
				} else if (actionType === 'attack-mode-on' || actionType === 'attack-mode-off') {
					res = await fetch('/api/zone-settings', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({
							zoneId: zone.id,
							setting: 'security_level',
							value: actionType === 'attack-mode-on' ? 'under_attack' : 'medium'
						})
					});
				} else {
					throw new Error('Unknown action type');
				}

				if (res.ok) {
					actionProgress = actionProgress.map((p) =>
						p.zoneId === zone.id ? { ...p, status: 'success' as const } : p
					);
				} else {
					const data = await res.json().catch(() => ({ error: 'Unknown error' }));
					actionProgress = actionProgress.map((p) =>
						p.zoneId === zone.id
							? { ...p, status: 'error' as const, message: data.error || 'Failed' }
							: p
					);
				}
			} catch (err) {
				actionProgress = actionProgress.map((p) =>
					p.zoneId === zone.id
						? { ...p, status: 'error' as const, message: 'Network error' }
						: p
				);
			}

			if (i < zones.length - 1) {
				await new Promise((r) => setTimeout(r, 200));
			}
		}

		actionInProgress = false;
		actionComplete = true;

		const duration = Date.now() - actionStartTime;
		const successCount = actionProgress.filter((p) => p.status === 'success').length;
		const errCount = actionProgress.filter((p) => p.status === 'error').length;
		await recordAction(actionType, successCount, errCount, duration);
	}

	function closeActionModal() {
		if (!actionInProgress) {
			showPurgeModal = false;
			showDevModeModal = false;
			showAttackModeModal = false;
			actionProgress = [];
			actionComplete = false;
			currentAction = null;
		}
	}

	async function checkPermissions() {
		const currentZoneIds = zones.map(z => z.id).sort().join(',');

		// Skip if already checking or if zones haven't changed
		if (permissionsLoading || currentZoneIds === lastCheckedZoneIds) {
			return;
		}

		permissionsLoading = true;
		lastCheckedZoneIds = currentZoneIds;

		try {
			const res = await fetch('/api/permissions', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ zoneIds: zones.map(z => z.id) })
			});

			if (res.ok) {
				const data = await res.json();
				canEditSettings = data.canEditSettings;
			} else {
				canEditSettings = false;
			}
		} catch {
			canEditSettings = false;
		} finally {
			permissionsLoading = false;
		}
	}

	function toggleActionsMenu() {
		showActionsMenu = !showActionsMenu;
		if (showActionsMenu) {
			checkPermissions();
		}
	}

	function closeActionsMenu() {
		showActionsMenu = false;
	}

	const completedCount = $derived(actionProgress.filter((p) => p.status === 'success').length);
	const errorCount = $derived(actionProgress.filter((p) => p.status === 'error').length);
	const progressPercent = $derived(
		actionProgress.length > 0
			? ((completedCount + errorCount) / actionProgress.length) * 100
			: 0
	);
</script>

<svelte:window onclick={closeActionsMenu} />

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

			<!-- Actions Dropdown -->
			<div class="actions-dropdown">
				<Button
					variant="secondary"
					size="sm"
					onclick={(e: MouseEvent) => { e.stopPropagation(); toggleActionsMenu(); }}
				>
					<svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<circle cx="12" cy="12" r="1" />
						<circle cx="12" cy="5" r="1" />
						<circle cx="12" cy="19" r="1" />
					</svg>
					<span class="hidden sm:inline">More</span>
					<svg class="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M6 9l6 6 6-6" />
					</svg>
				</Button>

				{#if showActionsMenu}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div class="actions-menu" role="menu" tabindex="-1" onclick={(e) => e.stopPropagation()}>
						<div class="menu-section">
							<div class="menu-label">Development Mode</div>
							{#if permissionsLoading}
								<div class="menu-item menu-item-loading">
									<div class="h-3 w-3 animate-spin rounded-full border-2 border-zinc-500 border-t-transparent"></div>
									<span class="text-zinc-500">Checking permissions...</span>
								</div>
							{:else if canEditSettings === false}
								<div class="menu-item menu-item-disabled" title="Token lacks Zone Settings: Edit permission">
									<svg class="h-4 w-4 text-zinc-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
										<path d="M7 11V7a5 5 0 0110 0v4" />
									</svg>
									<span class="text-zinc-500">Missing permission</span>
								</div>
							{:else}
								<button class="menu-item" onclick={() => { showDevModeModal = true; currentAction = 'dev-mode-on'; closeActionsMenu(); }}>
									<svg class="h-4 w-4 text-green-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M22 11.08V12a10 10 0 11-5.93-9.14" />
										<path d="M22 4L12 14.01l-3-3" />
									</svg>
									Enable Dev Mode
								</button>
								<button class="menu-item" onclick={() => { showDevModeModal = true; currentAction = 'dev-mode-off'; closeActionsMenu(); }}>
									<svg class="h-4 w-4 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<circle cx="12" cy="12" r="10" />
										<path d="M15 9l-6 6M9 9l6 6" />
									</svg>
									Disable Dev Mode
								</button>
							{/if}
						</div>
						<div class="menu-divider"></div>
						<div class="menu-section">
							<div class="menu-label">Security Level</div>
							{#if permissionsLoading}
								<div class="menu-item menu-item-loading">
									<div class="h-3 w-3 animate-spin rounded-full border-2 border-zinc-500 border-t-transparent"></div>
									<span class="text-zinc-500">Checking permissions...</span>
								</div>
							{:else if canEditSettings === false}
								<div class="menu-item menu-item-disabled" title="Token lacks Zone Settings: Edit permission">
									<svg class="h-4 w-4 text-zinc-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
										<path d="M7 11V7a5 5 0 0110 0v4" />
									</svg>
									<span class="text-zinc-500">Missing permission</span>
								</div>
							{:else}
								<button class="menu-item" onclick={() => { showAttackModeModal = true; currentAction = 'attack-mode-on'; closeActionsMenu(); }}>
									<svg class="h-4 w-4 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
										<path d="M12 8v4M12 16h.01" />
									</svg>
									Under Attack Mode
								</button>
								<button class="menu-item" onclick={() => { showAttackModeModal = true; currentAction = 'attack-mode-off'; closeActionsMenu(); }}>
									<svg class="h-4 w-4 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
									</svg>
									Normal Security
								</button>
							{/if}
						</div>
					</div>
				{/if}
			</div>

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
<Modal bind:open={showPurgeModal} title="Purge Cache" size="lg" onclose={closeActionModal}>
	{#if !actionInProgress && !actionComplete}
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
		{@render progressView('Purging cache...', 'Purge complete')}
	{/if}

	{#snippet footer()}
		{#if !actionInProgress && !actionComplete}
			<Button variant="ghost" onclick={closeActionModal}>Cancel</Button>
			<Button variant="destructive" onclick={() => executeAction('purge-all')}>
				Purge {count} Zone{count !== 1 ? 's' : ''}
			</Button>
		{:else if actionComplete}
			<Button variant="secondary" onclick={closeActionModal}>Close</Button>
		{:else}
			<Button variant="ghost" disabled>Purging...</Button>
		{/if}
	{/snippet}
</Modal>

<!-- Dev Mode Modal -->
<Modal bind:open={showDevModeModal} title={currentAction === 'dev-mode-on' ? 'Enable Development Mode' : 'Disable Development Mode'} size="lg" onclose={closeActionModal}>
	{#if !actionInProgress && !actionComplete}
		<div class="space-y-4">
			<p class="text-sm text-zinc-400">
				{#if currentAction === 'dev-mode-on'}
					This will enable Development Mode for the following zones. Dev mode bypasses cache for 3 hours.
				{:else}
					This will disable Development Mode for the following zones.
				{/if}
			</p>
			<div class="max-h-48 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900/50">
				{#each zones as zone}
					<div class="flex items-center gap-3 border-b border-zinc-800 px-3 py-2 last:border-0">
						<span class="text-sm text-zinc-100">{zone.name}</span>
						<span class="text-xs text-zinc-500">{zone.account}</span>
					</div>
				{/each}
			</div>
		</div>
	{:else}
		{@render progressView(
			currentAction === 'dev-mode-on' ? 'Enabling dev mode...' : 'Disabling dev mode...',
			'Complete'
		)}
	{/if}

	{#snippet footer()}
		{#if !actionInProgress && !actionComplete}
			<Button variant="ghost" onclick={closeActionModal}>Cancel</Button>
			<Button variant="primary" onclick={() => executeAction(currentAction!)}>
				{currentAction === 'dev-mode-on' ? 'Enable' : 'Disable'} for {count} Zone{count !== 1 ? 's' : ''}
			</Button>
		{:else if actionComplete}
			<Button variant="secondary" onclick={closeActionModal}>Close</Button>
		{:else}
			<Button variant="ghost" disabled>Processing...</Button>
		{/if}
	{/snippet}
</Modal>

<!-- Attack Mode Modal -->
<Modal bind:open={showAttackModeModal} title={currentAction === 'attack-mode-on' ? 'Enable Under Attack Mode' : 'Set Normal Security'} size="lg" onclose={closeActionModal}>
	{#if !actionInProgress && !actionComplete}
		<div class="space-y-4">
			<p class="text-sm text-zinc-400">
				{#if currentAction === 'attack-mode-on'}
					This will enable "I'm Under Attack" mode for the following zones. All visitors will see a challenge page.
				{:else}
					This will set security level to "Medium" for the following zones.
				{/if}
			</p>
			<div class="max-h-48 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900/50">
				{#each zones as zone}
					<div class="flex items-center gap-3 border-b border-zinc-800 px-3 py-2 last:border-0">
						<span class="text-sm text-zinc-100">{zone.name}</span>
						<span class="text-xs text-zinc-500">{zone.account}</span>
					</div>
				{/each}
			</div>
			{#if currentAction === 'attack-mode-on'}
				<p class="text-xs text-amber-400">
					Warning: This will show a challenge page to ALL visitors until disabled.
				</p>
			{/if}
		</div>
	{:else}
		{@render progressView(
			currentAction === 'attack-mode-on' ? 'Enabling attack mode...' : 'Setting normal security...',
			'Complete'
		)}
	{/if}

	{#snippet footer()}
		{#if !actionInProgress && !actionComplete}
			<Button variant="ghost" onclick={closeActionModal}>Cancel</Button>
			<Button variant={currentAction === 'attack-mode-on' ? 'destructive' : 'primary'} onclick={() => executeAction(currentAction!)}>
				{currentAction === 'attack-mode-on' ? 'Enable Attack Mode' : 'Set Normal Security'} for {count} Zone{count !== 1 ? 's' : ''}
			</Button>
		{:else if actionComplete}
			<Button variant="secondary" onclick={closeActionModal}>Close</Button>
		{:else}
			<Button variant="ghost" disabled>Processing...</Button>
		{/if}
	{/snippet}
</Modal>

{#snippet progressView(inProgressText: string, completeText: string)}
	<div class="space-y-4">
		<div class="flex items-center justify-between">
			<span class="text-sm text-zinc-400">
				{#if actionInProgress}
					{inProgressText}
				{:else}
					{completeText}
				{/if}
			</span>
			<span class="text-sm tabular-nums text-zinc-500">
				{completedCount + errorCount}/{actionProgress.length}
			</span>
		</div>

		<Progress value={progressPercent} size="md" />

		<div class="max-h-64 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900/50">
			{#each actionProgress as item}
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

		{#if actionComplete}
			<div class="flex items-center justify-between rounded-lg bg-zinc-800/50 px-3 py-2">
				<span class="text-sm text-zinc-300">
					{completedCount} succeeded, {errorCount} failed
				</span>
			</div>
		{/if}
	</div>
{/snippet}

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

	/* Actions Dropdown */
	.actions-dropdown {
		position: relative;
	}

	.actions-menu {
		position: absolute;
		bottom: 100%;
		left: 50%;
		transform: translateX(-50%);
		margin-bottom: 0.5rem;
		min-width: 200px;
		padding: 0.375rem;
		background: rgb(24 24 27);
		border: 1px solid rgb(63 63 70);
		border-radius: 0.5rem;
		box-shadow: 0 10px 40px -10px rgba(0, 0, 0, 0.5);
		z-index: 10;
	}

	.menu-section {
		padding: 0.25rem 0;
	}

	.menu-label {
		padding: 0.25rem 0.75rem;
		font-size: 0.65rem;
		font-weight: 500;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: rgb(113 113 122);
	}

	.menu-item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		padding: 0.5rem 0.75rem;
		font-size: 0.875rem;
		color: rgb(244 244 245);
		background: transparent;
		border: none;
		border-radius: 0.375rem;
		cursor: pointer;
		text-align: left;
		transition: background-color 0.1s ease;
	}

	.menu-item:hover {
		background: rgb(63 63 70);
	}

	.menu-item-disabled,
	.menu-item-loading {
		cursor: default;
	}

	.menu-item-disabled:hover,
	.menu-item-loading:hover {
		background: transparent;
	}

	.menu-divider {
		height: 1px;
		margin: 0.25rem 0.5rem;
		background: rgb(63 63 70);
	}
</style>
