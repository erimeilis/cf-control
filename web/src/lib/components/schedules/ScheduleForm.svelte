<script lang="ts">
	import { Modal, Button, Input, Select } from '$lib/components/ui';
	import ZoneMultiSelect from '$lib/components/zones/ZoneMultiSelect.svelte';
	import { zonesStore, type Zone } from '$lib/stores/zones';
	import { zoneSetsStore, type ZoneSet } from '$lib/stores/zoneSets';
	import type {
		SchedulableActionType,
		ScheduleType,
		CreateScheduledActionRequest,
		CronValidationResult,
		ScheduledActionWithRuns
	} from '$lib/types/scheduler';

	interface Props {
		open: boolean;
		editSchedule?: ScheduledActionWithRuns | null;
		onclose?: () => void;
		onsave?: () => void;
	}

	let { open = $bindable(false), editSchedule = null, onclose, onsave }: Props = $props();

	const isEditing = $derived(!!editSchedule);

	// Form state
	let name = $state('');
	let description = $state('');
	let actionType = $state<SchedulableActionType>('purge-all');
	let scheduleType = $state<ScheduleType>('recurring');
	let cronExpression = $state('0 * * * *');
	let runAt = $state('');
	let timezone = $state('UTC');
	let zoneSelectionMode = $state<'set' | 'zones'>('set');
	let selectedZoneSetId = $state('');
	let selectedZones = $state<Zone[]>([]);

	// Action options
	let purgeUrls = $state('');
	let purgeTags = $state('');
	let purgePrefixes = $state('');

	// Notifications
	let notifyOnFailure = $state(true);
	let notifyOnSuccess = $state(false);
	let notifyEmail = $state('');

	// UI state
	let saving = $state(false);
	let error = $state('');
	let cronValid = $state<CronValidationResult | null>(null);
	let cronValidating = $state(false);
	let zones = $state<Zone[]>([]);
	let zoneSets = $state<ZoneSet[]>([]);
	let loadingData = $state(true);

	const actionTypes: { value: SchedulableActionType; label: string; description: string }[] = [
		{ value: 'purge-all', label: 'Purge All Cache', description: 'Clear entire zone cache' },
		{ value: 'purge-url', label: 'Purge URLs', description: 'Clear specific URLs from cache' },
		{ value: 'purge-tag', label: 'Purge by Tag', description: 'Clear cache by tag (Enterprise)' },
		{
			value: 'purge-prefix',
			label: 'Purge by Prefix',
			description: 'Clear cache by prefix (Enterprise)'
		},
		{ value: 'dev-mode-on', label: 'Enable Dev Mode', description: 'Turn on development mode' },
		{ value: 'dev-mode-off', label: 'Disable Dev Mode', description: 'Turn off development mode' },
		{
			value: 'attack-mode-on',
			label: 'Enable Attack Mode',
			description: "Set security to 'Under Attack'"
		},
		{
			value: 'attack-mode-off',
			label: 'Disable Attack Mode',
			description: 'Set security to normal'
		}
	];

	const cronPresets = [
		{ label: 'Every hour', value: '0 * * * *' },
		{ label: 'Every 6 hours', value: '0 */6 * * *' },
		{ label: 'Every day at midnight', value: '0 0 * * *' },
		{ label: 'Every day at 6am', value: '0 6 * * *' },
		{ label: 'Every Monday at midnight', value: '0 0 * * 1' },
		{ label: 'First of every month', value: '0 0 1 * *' }
	];

	const timezones = [
		'UTC',
		'America/New_York',
		'America/Chicago',
		'America/Denver',
		'America/Los_Angeles',
		'Europe/London',
		'Europe/Paris',
		'Europe/Berlin',
		'Asia/Tokyo',
		'Asia/Shanghai',
		'Asia/Singapore',
		'Australia/Sydney'
	];

	const needsOptions = $derived(
		actionType === 'purge-url' || actionType === 'purge-tag' || actionType === 'purge-prefix'
	);

	// Load zones and zone sets when modal opens
	$effect(() => {
		if (open) {
			loadData();
		}
	});

	// Populate form when editing
	$effect(() => {
		if (editSchedule && open) {
			name = editSchedule.name;
			description = editSchedule.description || '';
			actionType = editSchedule.actionType;
			scheduleType = editSchedule.scheduleType;
			cronExpression = editSchedule.cronExpression || '0 * * * *';
			timezone = editSchedule.timezone || 'UTC';
			notifyOnFailure = editSchedule.notifyOnFailure ?? true;
			notifyOnSuccess = editSchedule.notifyOnSuccess ?? false;
			notifyEmail = editSchedule.notifyEmail || '';

			// Handle runAt for one-time schedules
			if (editSchedule.runAt) {
				const d = new Date(editSchedule.runAt);
				// Format as YYYY-MM-DDTHH:mm for datetime-local input
				runAt = d.toISOString().slice(0, 16);
			} else {
				runAt = '';
			}

			// Handle zone selection
			if (editSchedule.zoneSetId) {
				zoneSelectionMode = 'set';
				selectedZoneSetId = editSchedule.zoneSetId;
				selectedZones = [];
			} else if (editSchedule.zoneIds && editSchedule.zoneIds.length > 0) {
				zoneSelectionMode = 'zones';
				selectedZoneSetId = '';
				// Zones will be mapped after they load
			}

			// Handle action options
			if (editSchedule.actionOptions) {
				const opts = editSchedule.actionOptions as Record<string, unknown>;
				if ('urls' in opts && Array.isArray(opts.urls)) {
					purgeUrls = (opts.urls as string[]).join('\n');
				}
				if ('tags' in opts && Array.isArray(opts.tags)) {
					purgeTags = (opts.tags as string[]).join('\n');
				}
				if ('prefixes' in opts && Array.isArray(opts.prefixes)) {
					purgePrefixes = (opts.prefixes as string[]).join('\n');
				}
			} else {
				purgeUrls = '';
				purgeTags = '';
				purgePrefixes = '';
			}
		} else if (!editSchedule && open) {
			// Reset form when creating new
			resetForm();
		}
	});

	// Map zone IDs to zone objects when zones are loaded (for editing)
	$effect(() => {
		if (editSchedule?.zoneIds && zones.length > 0 && zoneSelectionMode === 'zones') {
			selectedZones = zones.filter((z) => editSchedule.zoneIds!.includes(z.id));
		}
	});

	async function loadData() {
		loadingData = true;
		try {
			// Load zones
			const zonesRes = await fetch('/api/zones');
			if (zonesRes.ok) {
				const data = await zonesRes.json();
				zones = data.zones || [];
				zonesStore.setZones(zones);
			}

			// Load zone sets
			await zoneSetsStore.load();
			zoneSetsStore.subscribe((sets) => {
				zoneSets = sets;
			});
		} catch (err) {
			console.error('[ScheduleForm] Failed to load data:', err);
		} finally {
			loadingData = false;
		}
	}

	// Validate cron expression when it changes
	let cronDebounceTimer: ReturnType<typeof setTimeout>;
	$effect(() => {
		if (scheduleType === 'recurring' && cronExpression) {
			clearTimeout(cronDebounceTimer);
			cronDebounceTimer = setTimeout(validateCron, 500);
		}
	});

	async function validateCron() {
		if (!cronExpression.trim()) {
			cronValid = null;
			return;
		}

		cronValidating = true;
		try {
			const res = await fetch('/api/schedules/validate-cron', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ cronExpression, timezone })
			});
			cronValid = await res.json();
		} catch {
			cronValid = { valid: false, error: 'Failed to validate' };
		} finally {
			cronValidating = false;
		}
	}

	async function handleSubmit() {
		// Validation
		if (!name.trim()) {
			error = 'Name is required';
			return;
		}

		if (zoneSelectionMode === 'set' && !selectedZoneSetId) {
			error = 'Please select a zone set';
			return;
		}

		if (zoneSelectionMode === 'zones' && selectedZones.length === 0) {
			error = 'Please select at least one zone';
			return;
		}

		if (scheduleType === 'recurring' && !cronExpression.trim()) {
			error = 'Cron expression is required for recurring schedules';
			return;
		}

		if (scheduleType === 'once' && !runAt) {
			error = 'Run time is required for one-time schedules';
			return;
		}

		if (needsOptions) {
			if (actionType === 'purge-url' && !purgeUrls.trim()) {
				error = 'URLs are required for URL purge';
				return;
			}
			if (actionType === 'purge-tag' && !purgeTags.trim()) {
				error = 'Tags are required for tag purge';
				return;
			}
			if (actionType === 'purge-prefix' && !purgePrefixes.trim()) {
				error = 'Prefixes are required for prefix purge';
				return;
			}
		}

		saving = true;
		error = '';

		try {
			// Build action options
			let actionOptions: Record<string, unknown> | undefined;
			if (actionType === 'purge-url') {
				actionOptions = {
					urls: purgeUrls
						.split('\n')
						.map((u) => u.trim())
						.filter(Boolean)
				};
			} else if (actionType === 'purge-tag') {
				actionOptions = {
					tags: purgeTags
						.split('\n')
						.map((t) => t.trim())
						.filter(Boolean)
				};
			} else if (actionType === 'purge-prefix') {
				actionOptions = {
					prefixes: purgePrefixes
						.split('\n')
						.map((p) => p.trim())
						.filter(Boolean)
				};
			}

			const body: CreateScheduledActionRequest = {
				name: name.trim(),
				description: description.trim() || undefined,
				actionType,
				actionOptions: actionOptions as CreateScheduledActionRequest['actionOptions'],
				scheduleType,
				timezone,
				notifyOnFailure,
				notifyOnSuccess,
				notifyEmail: notifyEmail.trim() || undefined
			};

			if (zoneSelectionMode === 'set') {
				body.zoneSetId = selectedZoneSetId;
			} else {
				body.zoneIds = selectedZones.map((z) => z.id);
			}

			if (scheduleType === 'recurring') {
				body.cronExpression = cronExpression;
			} else {
				body.runAt = new Date(runAt).toISOString();
			}

			const url = isEditing ? `/api/schedules/${editSchedule!.id}` : '/api/schedules';
			const method = isEditing ? 'PATCH' : 'POST';

			const res = await fetch(url, {
				method,
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});

			if (!res.ok) {
				const data = await res.json();
				throw new Error(data.error || data.message || `Failed to ${isEditing ? 'update' : 'create'} schedule`);
			}

			resetForm();
			open = false;
			onsave?.();
		} catch (err) {
			console.error('[ScheduleForm] Save error:', err);
			error = err instanceof Error ? err.message : `Failed to ${isEditing ? 'update' : 'create'} schedule`;
		} finally {
			saving = false;
		}
	}

	function resetForm() {
		name = '';
		description = '';
		actionType = 'purge-all';
		scheduleType = 'recurring';
		cronExpression = '0 * * * *';
		runAt = '';
		timezone = 'UTC';
		zoneSelectionMode = 'set';
		selectedZoneSetId = '';
		selectedZones = [];
		purgeUrls = '';
		purgeTags = '';
		purgePrefixes = '';
		notifyOnFailure = true;
		notifyOnSuccess = false;
		notifyEmail = '';
		error = '';
		cronValid = null;
	}

	function handleClose() {
		if (!saving) {
			open = false;
			onclose?.();
		}
	}
</script>

<Modal bind:open title={isEditing ? 'Edit Scheduled Action' : 'New Scheduled Action'} size="lg" onclose={handleClose}>
	{#if loadingData}
		<div class="flex items-center justify-center py-12">
			<svg class="h-6 w-6 animate-spin text-zinc-400" viewBox="0 0 24 24" fill="none">
				<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"
				></circle>
				<path
					class="opacity-75"
					fill="currentColor"
					d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
				></path>
			</svg>
			<span class="ml-2 text-zinc-400">Loading...</span>
		</div>
	{:else}
		<form
			onsubmit={(e) => {
				e.preventDefault();
				handleSubmit();
			}}
			class="space-y-5"
		>
			{#if error}
				<div class="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
					{error}
				</div>
			{/if}

			<!-- Basic Info -->
			<div class="space-y-4">
				<div>
					<label for="name" class="mb-1.5 block text-sm font-medium text-zinc-300">Name</label>
					<Input
						id="name"
						type="text"
						bind:value={name}
						placeholder="e.g., Daily Cache Purge"
						disabled={saving}
					/>
				</div>

				<div>
					<label for="description" class="mb-1.5 block text-sm font-medium text-zinc-300">
						Description <span class="text-zinc-500">(optional)</span>
					</label>
					<Input
						id="description"
						type="text"
						bind:value={description}
						placeholder="e.g., Clear all cache at midnight"
						disabled={saving}
					/>
				</div>
			</div>

			<!-- Action Type -->
			<div>
				<label for="actionType" class="mb-1.5 block text-sm font-medium text-zinc-300">Action</label
				>
				<Select id="actionType" bind:value={actionType} disabled={saving}>
					{#each actionTypes as action}
						<option value={action.value}>{action.label}</option>
					{/each}
				</Select>
				<p class="mt-1 text-xs text-zinc-500">
					{actionTypes.find((a) => a.value === actionType)?.description}
				</p>
			</div>

			<!-- Action Options -->
			{#if needsOptions}
				<div>
					{#if actionType === 'purge-url'}
						<label for="purgeUrls" class="mb-1.5 block text-sm font-medium text-zinc-300">
							URLs <span class="text-zinc-500">(one per line)</span>
						</label>
						<textarea
							id="purgeUrls"
							bind:value={purgeUrls}
							class="h-24 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-zinc-700 focus:bg-zinc-900 focus:outline-none"
							placeholder="https://example.com/page1&#10;https://example.com/page2"
							disabled={saving}
						></textarea>
					{:else if actionType === 'purge-tag'}
						<label for="purgeTags" class="mb-1.5 block text-sm font-medium text-zinc-300">
							Cache Tags <span class="text-zinc-500">(one per line)</span>
						</label>
						<textarea
							id="purgeTags"
							bind:value={purgeTags}
							class="h-24 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-zinc-700 focus:bg-zinc-900 focus:outline-none"
							placeholder="product-123&#10;category-456"
							disabled={saving}
						></textarea>
					{:else if actionType === 'purge-prefix'}
						<label for="purgePrefixes" class="mb-1.5 block text-sm font-medium text-zinc-300">
							URL Prefixes <span class="text-zinc-500">(one per line)</span>
						</label>
						<textarea
							id="purgePrefixes"
							bind:value={purgePrefixes}
							class="h-24 w-full resize-none rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-zinc-700 focus:bg-zinc-900 focus:outline-none"
							placeholder="https://example.com/api/&#10;https://example.com/assets/"
							disabled={saving}
						></textarea>
					{/if}
				</div>
			{/if}

			<!-- Zone Selection -->
			<div>
				<span class="mb-2 block text-sm font-medium text-zinc-300">Target Zones</span>
				<div class="mb-3 flex gap-4">
					<label class="flex cursor-pointer items-center gap-2">
						<input
							type="radio"
							name="zoneMode"
							value="set"
							bind:group={zoneSelectionMode}
							class="accent-orange-500"
							disabled={saving}
						/>
						<span class="text-sm text-zinc-300">Zone Set</span>
					</label>
					<label class="flex cursor-pointer items-center gap-2">
						<input
							type="radio"
							name="zoneMode"
							value="zones"
							bind:group={zoneSelectionMode}
							class="accent-orange-500"
							disabled={saving}
						/>
						<span class="text-sm text-zinc-300">Individual Zones</span>
					</label>
				</div>

				{#if zoneSelectionMode === 'set'}
					<Select bind:value={selectedZoneSetId} disabled={saving}>
						<option value="">Select a zone set...</option>
						{#each zoneSets as set}
							<option value={set.id}>{set.name} ({set.memberCount} zones)</option>
						{/each}
					</Select>
					{#if zoneSets.length === 0}
						<p class="mt-1 text-xs text-zinc-500">
							No zone sets available. Create one in the Zones page first.
						</p>
					{/if}
				{:else}
					<ZoneMultiSelect {zones} bind:selected={selectedZones} placeholder="Search zones..." />
					{#if selectedZones.length > 0}
						<p class="mt-1 text-xs text-zinc-500">{selectedZones.length} zone(s) selected</p>
					{/if}
				{/if}
			</div>

			<!-- Schedule Type -->
			<div>
				<span class="mb-2 block text-sm font-medium text-zinc-300">Schedule</span>
				<div class="mb-3 flex gap-4">
					<label class="flex cursor-pointer items-center gap-2">
						<input
							type="radio"
							name="scheduleType"
							value="recurring"
							bind:group={scheduleType}
							class="accent-orange-500"
							disabled={saving}
						/>
						<span class="text-sm text-zinc-300">Recurring</span>
					</label>
					<label class="flex cursor-pointer items-center gap-2">
						<input
							type="radio"
							name="scheduleType"
							value="once"
							bind:group={scheduleType}
							class="accent-orange-500"
							disabled={saving}
						/>
						<span class="text-sm text-zinc-300">One-time</span>
					</label>
				</div>

				{#if scheduleType === 'recurring'}
					<div class="space-y-2">
						<div class="flex gap-2">
							<div class="flex-1">
								<Input
									type="text"
									bind:value={cronExpression}
									placeholder="0 * * * *"
									disabled={saving}
								/>
							</div>
							<Select bind:value={timezone} disabled={saving} class="w-44">
								{#each timezones as tz}
									<option value={tz}>{tz}</option>
								{/each}
							</Select>
						</div>

						<div class="flex flex-wrap gap-1.5">
							{#each cronPresets as preset}
								<button
									type="button"
									class="rounded-md border border-zinc-700 bg-zinc-800/50 px-2 py-1 text-xs text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-300"
									onclick={() => (cronExpression = preset.value)}
									disabled={saving}
								>
									{preset.label}
								</button>
							{/each}
						</div>

						{#if cronValidating}
							<div class="flex items-center gap-1 text-xs text-zinc-500">
								<svg class="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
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
										d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
									></path>
								</svg>
								Validating...
							</div>
						{:else if cronValid}
							{#if cronValid.valid}
								<div class="text-xs text-green-400">
									Next runs: {cronValid.nextRuns
										?.slice(0, 3)
										.map((d) => new Date(d).toLocaleString())
										.join(', ')}
								</div>
							{:else}
								<div class="text-xs text-red-400">{cronValid.error}</div>
							{/if}
						{/if}
					</div>
				{:else}
					<div class="flex gap-2">
						<div class="flex-1">
							<Input type="datetime-local" bind:value={runAt} disabled={saving} />
						</div>
						<Select bind:value={timezone} disabled={saving} class="w-44">
							{#each timezones as tz}
								<option value={tz}>{tz}</option>
							{/each}
						</Select>
					</div>
				{/if}
			</div>

			<!-- Notifications -->
			<div>
				<span class="mb-2 block text-sm font-medium text-zinc-300">Notifications</span>
				<div class="space-y-2">
					<label class="flex cursor-pointer items-center gap-2">
						<input
							type="checkbox"
							bind:checked={notifyOnFailure}
							class="h-4 w-4 rounded border-zinc-700 bg-zinc-800 accent-orange-500"
							disabled={saving}
						/>
						<span class="text-sm text-zinc-300">Notify on failure</span>
					</label>
					<label class="flex cursor-pointer items-center gap-2">
						<input
							type="checkbox"
							bind:checked={notifyOnSuccess}
							class="h-4 w-4 rounded border-zinc-700 bg-zinc-800 accent-orange-500"
							disabled={saving}
						/>
						<span class="text-sm text-zinc-300">Notify on success</span>
					</label>
					{#if notifyOnFailure || notifyOnSuccess}
						<div class="mt-2">
							<Input
								type="email"
								bind:value={notifyEmail}
								placeholder="Email address (optional - defaults to your account email)"
								disabled={saving}
							/>
						</div>
					{/if}
				</div>
			</div>
		</form>
	{/if}

	{#snippet footer()}
		<Button variant="ghost" onclick={handleClose} disabled={saving}>Cancel</Button>
		<Button onclick={handleSubmit} disabled={saving || loadingData}>
			{#if saving}
				<svg class="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
					<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"
					></circle>
					<path
						class="opacity-75"
						fill="currentColor"
						d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
					></path>
				</svg>
				{isEditing ? 'Saving...' : 'Creating...'}
			{:else}
				{isEditing ? 'Save Changes' : 'Create Schedule'}
			{/if}
		</Button>
	{/snippet}
</Modal>
