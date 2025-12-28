<script lang="ts">
	import { Badge, Button, ConfirmModal } from '$lib/components/ui';
	import ScheduleForm from '$lib/components/schedules/ScheduleForm.svelte';
	import type {
		ScheduledActionWithRuns,
		RunStatus,
		SchedulableActionType
	} from '$lib/types/scheduler';

	let schedules = $state<ScheduledActionWithRuns[]>([]);
	let loading = $state(true);
	let error = $state('');
	let showFormModal = $state(false);
	let editSchedule = $state<ScheduledActionWithRuns | null>(null);
	let triggeringId = $state<string | null>(null);
	let triggeredId = $state<{ id: string; success: boolean } | null>(null);
	let togglingId = $state<string | null>(null);
	let toggledId = $state<{ id: string; success: boolean } | null>(null);
	let deletingId = $state<string | null>(null);
	let deleteConfirmId = $state<string | null>(null);

	function openCreateModal() {
		editSchedule = null;
		showFormModal = true;
	}

	function openEditModal(schedule: ScheduledActionWithRuns) {
		editSchedule = schedule;
		showFormModal = true;
	}

	function closeFormModal() {
		showFormModal = false;
		editSchedule = null;
	}

	$effect(() => {
		loadSchedules();
	});

	async function loadSchedules() {
		loading = true;
		error = '';

		try {
			const res = await fetch('/api/schedules');
			if (!res.ok) {
				throw new Error('Failed to load schedules');
			}
			const data = await res.json();
			schedules = data.actions;
		} catch (err) {
			console.error('[Schedules] Load error:', err);
			error = err instanceof Error ? err.message : 'Failed to load schedules';
		} finally {
			loading = false;
		}
	}

	async function triggerSchedule(id: string) {
		triggeringId = id;
		error = '';

		try {
			const res = await fetch(`/api/schedules/${id}/trigger`, {
				method: 'POST'
			});

			if (!res.ok) {
				const data = await res.json();
				throw new Error(data.error || data.message || 'Failed to trigger schedule');
			}

			const triggerData = await res.json();
			const runId = triggerData.runId;

			// Poll for actual result (max 10 seconds)
			let actualSuccess: boolean | null = null;
			for (let i = 0; i < 20; i++) {
				await new Promise((r) => setTimeout(r, 500));

				const statusRes = await fetch('/api/schedules');
				if (statusRes.ok) {
					const statusData = await statusRes.json();
					const schedule = statusData.actions.find((s: ScheduledActionWithRuns) => s.id === id);
					const run = schedule?.recentRuns?.find((r: { id: string }) => r.id === runId);

					if (run && run.status !== 'pending' && run.status !== 'running') {
						actualSuccess = run.status === 'success';
						schedules = statusData.actions; // Update list
						break;
					}
				}
			}

			// Show result
			triggeringId = null;
			triggeredId = { id, success: actualSuccess ?? false };
			setTimeout(() => {
				triggeredId = null;
			}, 1500);

		} catch (err) {
			console.error('[Schedules] Trigger error:', err);
			error = err instanceof Error ? err.message : 'Failed to trigger schedule';
			triggeringId = null;
			triggeredId = { id, success: false };
			setTimeout(() => {
				triggeredId = null;
			}, 1500);
		}
	}

	async function toggleEnabled(schedule: ScheduledActionWithRuns) {
		togglingId = schedule.id;
		error = '';

		const startTime = Date.now();
		const minDuration = 600; // Minimum spinner duration for visual feedback
		let success = false;

		try {
			const res = await fetch(`/api/schedules/${schedule.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ enabled: !schedule.enabled })
			});

			if (!res.ok) {
				throw new Error('Failed to update schedule');
			}

			success = true;
		} catch (err) {
			console.error('[Schedules] Toggle error:', err);
			error = err instanceof Error ? err.message : 'Failed to update schedule';
			success = false;
		}

		// Ensure minimum spinner duration
		const elapsed = Date.now() - startTime;
		if (elapsed < minDuration) {
			await new Promise((r) => setTimeout(r, minDuration - elapsed));
		}

		// Show result state briefly
		togglingId = null;
		toggledId = { id: schedule.id, success };
		setTimeout(() => {
			toggledId = null;
		}, 1500);

		if (success) {
			await loadSchedules();
		}
	}

	function confirmDeleteSchedule(id: string) {
		deleteConfirmId = id;
	}

	async function deleteSchedule() {
		if (!deleteConfirmId) return;

		deletingId = deleteConfirmId;
		error = '';

		try {
			const res = await fetch(`/api/schedules/${deleteConfirmId}`, {
				method: 'DELETE'
			});

			if (!res.ok) {
				throw new Error('Failed to delete schedule');
			}

			await loadSchedules();
		} catch (err) {
			console.error('[Schedules] Delete error:', err);
			error = err instanceof Error ? err.message : 'Failed to delete schedule';
		} finally {
			deletingId = null;
			deleteConfirmId = null;
		}
	}

	function formatDate(date: Date | string | null) {
		if (!date) return '-';
		const d = typeof date === 'string' ? new Date(date) : date;
		return d.toLocaleString();
	}

	function formatRelative(date: Date | string | null) {
		if (!date) return '-';
		const d = typeof date === 'string' ? new Date(date) : date;
		const now = new Date();
		const diff = d.getTime() - now.getTime();

		if (diff < 0) return 'overdue';

		const mins = Math.floor(diff / 60000);
		if (mins < 60) return `in ${mins}m`;

		const hours = Math.floor(mins / 60);
		if (hours < 24) return `in ${hours}h`;

		const days = Math.floor(hours / 24);
		return `in ${days}d`;
	}

	function getStatusBadge(status: RunStatus | null): 'success' | 'error' | 'warning' | 'default' {
		if (!status) return 'default';
		if (status === 'success') return 'success';
		if (status === 'failed') return 'error';
		if (status === 'partial') return 'warning';
		return 'default';
	}

	function getActionIcon(actionType: SchedulableActionType) {
		switch (actionType) {
			case 'purge-all':
			case 'purge-url':
			case 'purge-tag':
			case 'purge-prefix':
				return 'M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2';
			case 'dev-mode-on':
			case 'dev-mode-off':
				return 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z';
			case 'attack-mode-on':
			case 'attack-mode-off':
				return 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z';
			default:
				return 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z';
		}
	}

	function getActionName(actionType: SchedulableActionType) {
		const names: Record<SchedulableActionType, string> = {
			'purge-all': 'Purge All Cache',
			'purge-url': 'Purge URLs',
			'purge-tag': 'Purge by Tag',
			'purge-prefix': 'Purge by Prefix',
			'dev-mode-on': 'Enable Dev Mode',
			'dev-mode-off': 'Disable Dev Mode',
			'attack-mode-on': 'Enable Attack Mode',
			'attack-mode-off': 'Disable Attack Mode'
		};
		return names[actionType] || actionType;
	}
</script>

<svelte:head>
	<title>Scheduled Actions - CF Control</title>
</svelte:head>

<main class="mx-auto max-w-5xl px-4 py-8">
	<div class="mb-6 flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-zinc-100">Scheduled Actions</h1>
			<p class="mt-1 text-sm text-zinc-500">Automate recurring zone operations</p>
		</div>
		<div class="flex gap-2">
			<Button variant="ghost" size="sm" onclick={loadSchedules} disabled={loading}>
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
			<Button size="sm" onclick={openCreateModal}>
				<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M12 4v16m8-8H4" />
				</svg>
				New Schedule
			</Button>
		</div>
	</div>

	{#if error}
		<div class="rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>
	{:else if loading}
		<div class="space-y-3">
			{#each Array(3) as _}
				<div class="animate-pulse rounded-lg border border-zinc-800 bg-zinc-900/50 p-4">
					<div class="flex items-center gap-4">
						<div class="h-10 w-10 rounded-lg bg-zinc-800"></div>
						<div class="flex-1 space-y-2">
							<div class="h-5 w-48 rounded bg-zinc-800"></div>
							<div class="h-4 w-32 rounded bg-zinc-800"></div>
						</div>
						<div class="h-6 w-20 rounded bg-zinc-800"></div>
					</div>
				</div>
			{/each}
		</div>
	{:else if schedules.length === 0}
		<div class="rounded-lg border border-zinc-800 bg-zinc-900/50 py-12 text-center">
			<svg
				class="mx-auto h-12 w-12 text-zinc-600"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.5"
			>
				<path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
			</svg>
			<p class="mt-4 text-zinc-400">No scheduled actions yet</p>
			<p class="mt-1 text-sm text-zinc-500">Create a schedule to automate zone operations</p>
			<Button class="mt-4" onclick={openCreateModal}>
				<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M12 4v16m8-8H4" />
				</svg>
				Create Schedule
			</Button>
		</div>
	{:else}
		<div class="space-y-3">
			{#each schedules as schedule (schedule.id)}
				<div
					class="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 transition-colors hover:border-zinc-700"
				>
					<div class="flex items-start gap-4">
						<!-- Icon -->
						<div
							class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg {schedule.enabled
								? 'bg-orange-500/10'
								: 'bg-zinc-800'}"
						>
							<svg
								class="h-5 w-5 {schedule.enabled ? 'text-orange-500' : 'text-zinc-500'}"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
							>
								<path d={getActionIcon(schedule.actionType)} />
							</svg>
						</div>

						<!-- Content -->
						<div class="min-w-0 flex-1">
							<div class="flex items-center gap-2">
								<h3 class="font-medium text-zinc-100">{schedule.name}</h3>
								{#if !schedule.enabled}
									<Badge variant="default">Paused</Badge>
								{/if}
								{#if schedule.zoneSet}
									<span
										class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
										style="background-color: {schedule.zoneSet.color}20; color: {schedule.zoneSet.color}"
									>
										{schedule.zoneSet.name}
									</span>
								{/if}
							</div>

							<div class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-500">
								<span>{getActionName(schedule.actionType)}</span>
								<span class="text-zinc-700">|</span>
								{#if schedule.scheduleType === 'recurring'}
									<span title={schedule.cronExpression || ''}>
										<svg
											class="inline h-3.5 w-3.5"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
										>
											<path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
										</svg>
										{schedule.cronExpression}
									</span>
								{:else}
									<span>
										<svg
											class="inline h-3.5 w-3.5"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
										>
											<path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
										</svg>
										One-time
									</span>
								{/if}
								{#if schedule.zoneIds}
									<span>{schedule.zoneIds.length} zone(s)</span>
								{/if}
							</div>

							{#if schedule.recentRuns.length > 0}
								<div class="mt-2 flex items-center gap-2 text-xs">
									<span class="text-zinc-500">Last run:</span>
									<Badge variant={getStatusBadge(schedule.lastRunStatus)}>
										{schedule.lastRunStatus || 'pending'}
									</Badge>
									<span class="text-zinc-500">{formatDate(schedule.lastRunAt)}</span>
								</div>
							{/if}
						</div>

						<!-- Next Run -->
						<div class="shrink-0 text-right">
							<div class="text-sm text-zinc-400">Next run</div>
							<div class="font-mono text-sm text-zinc-100">
								{schedule.enabled ? formatRelative(schedule.nextRunAt) : '-'}
							</div>
						</div>

						<!-- Actions -->
						<div class="flex shrink-0 items-center gap-0.5">
							<!-- Execution controls (grouped) -->
							<div class="flex items-center rounded-lg bg-zinc-800/50 p-0.5">
								<!-- Run Now -->
								<button
									class="group relative rounded-md p-1.5 transition-colors hover:bg-zinc-700 disabled:opacity-50"
									onclick={() => triggerSchedule(schedule.id)}
									disabled={triggeringId === schedule.id || triggeredId?.id === schedule.id}
								>
									{#if triggeringId === schedule.id}
										<svg class="h-4 w-4 animate-spin text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<circle cx="12" cy="12" r="10" stroke-opacity="0.25" />
											<path d="M12 2a10 10 0 0110 10" />
										</svg>
									{:else if triggeredId?.id === schedule.id && triggeredId.success}
										<svg class="h-4 w-4 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
											<path d="M5 13l4 4L19 7" />
										</svg>
									{:else if triggeredId?.id === schedule.id && !triggeredId.success}
										<svg class="h-4 w-4 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
											<path d="M6 18L18 6M6 6l12 12" />
										</svg>
									{:else}
										<svg class="h-4 w-4 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<path d="M5 3l14 9-14 9V3z" />
										</svg>
									{/if}
									<span class="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-zinc-900 px-2 py-1 text-xs text-zinc-300 opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
										{#if triggeredId?.id === schedule.id}
											{triggeredId.success ? 'Success!' : 'Failed!'}
										{:else}
											Run now
										{/if}
									</span>
								</button>

								<!-- Pause/Resume -->
								<button
									class="group relative rounded-md p-1.5 transition-colors hover:bg-zinc-700 disabled:opacity-50"
									onclick={() => toggleEnabled(schedule)}
									disabled={togglingId === schedule.id || toggledId?.id === schedule.id}
								>
									{#if togglingId === schedule.id}
										<svg class="h-4 w-4 animate-spin text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<circle cx="12" cy="12" r="10" stroke-opacity="0.25" />
											<path d="M12 2a10 10 0 0110 10" />
										</svg>
									{:else if toggledId?.id === schedule.id && toggledId.success}
										<svg class="h-4 w-4 text-emerald-400 animate-bounce" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
											<path d="M5 13l4 4L19 7" />
										</svg>
									{:else if toggledId?.id === schedule.id && !toggledId.success}
										<svg class="h-4 w-4 text-red-400 animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
											<path d="M6 18L18 6M6 6l12 12" />
										</svg>
									{:else if schedule.enabled}
										<svg class="h-4 w-4 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<path d="M6 4h4v16H6zM14 4h4v16h-4z" />
										</svg>
									{:else}
										<svg class="h-4 w-4 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<path d="M5 3l14 9-14 9V3z" />
										</svg>
									{/if}
									<span class="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-zinc-900 px-2 py-1 text-xs text-zinc-300 opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
										{#if toggledId?.id === schedule.id}
											{toggledId.success ? (schedule.enabled ? 'Paused!' : 'Resumed!') : 'Failed!'}
										{:else if schedule.enabled}
											Pause schedule
										{:else}
											Resume schedule
										{/if}
									</span>
								</button>
							</div>

							<!-- Management controls (grouped) -->
							<div class="flex items-center">
								<!-- Edit -->
								<button
									class="group relative rounded-md p-1.5 transition-colors hover:bg-zinc-800"
									onclick={() => openEditModal(schedule)}
								>
									<svg class="h-4 w-4 text-zinc-400 transition-colors group-hover:text-zinc-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
										<path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
									</svg>
									<span class="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-zinc-900 px-2 py-1 text-xs text-zinc-300 opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
										Edit
									</span>
								</button>

								<!-- Delete -->
								<button
									class="group relative rounded-md p-1.5 transition-colors hover:bg-zinc-800 disabled:opacity-50"
									onclick={() => confirmDeleteSchedule(schedule.id)}
									disabled={deletingId === schedule.id}
								>
									{#if deletingId === schedule.id}
										<svg class="h-4 w-4 animate-spin text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<circle cx="12" cy="12" r="10" stroke-opacity="0.25" />
											<path d="M12 2a10 10 0 0110 10" />
										</svg>
									{:else}
										<svg class="h-4 w-4 text-zinc-500 transition-colors group-hover:text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
										</svg>
										<span class="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-zinc-900 px-2 py-1 text-xs text-zinc-300 opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
											Delete
										</span>
									{/if}
								</button>
							</div>
						</div>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</main>

<!-- Schedule Form Modal -->
<ScheduleForm
	bind:open={showFormModal}
	{editSchedule}
	onclose={closeFormModal}
	onsave={loadSchedules}
/>

<!-- Delete Confirmation Modal -->
<ConfirmModal
	open={deleteConfirmId !== null}
	title="Delete Schedule"
	message="Are you sure you want to delete this schedule? This action cannot be undone."
	confirmText="Delete"
	variant="danger"
	onconfirm={deleteSchedule}
	oncancel={() => (deleteConfirmId = null)}
/>
