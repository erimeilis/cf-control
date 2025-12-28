<script lang="ts">
	import { Modal, Button, Input } from '$lib/components/ui';
	import { zoneSetsStore, type ZoneSet } from '$lib/stores/zoneSets';
	import type { Zone } from '$lib/stores/zones';
	import ZoneMultiSelect from './ZoneMultiSelect.svelte';

	interface Props {
		open: boolean;
		zones: Zone[];
		selectedZones: Zone[];
		editingSet?: ZoneSet | null;
		onclose?: () => void;
		onsave?: (set: ZoneSet) => void;
	}

	let {
		open = $bindable(false),
		zones,
		selectedZones,
		editingSet = null,
		onclose,
		onsave
	}: Props = $props();

	let name = $state('');
	let description = $state('');
	let color = $state('#F59E0B');
	let saving = $state(false);
	let error = $state('');
	let formSelectedZones = $state<Zone[]>([]);

	const presetColors = [
		'#F59E0B', // Orange (default)
		'#22C55E', // Green
		'#3B82F6', // Blue
		'#A855F7', // Purple
		'#EF4444', // Red
		'#EC4899', // Pink
		'#06B6D4', // Cyan
		'#84CC16'  // Lime
	];

	const isEditing = $derived(!!editingSet);
	const title = $derived(isEditing ? 'Edit Zone Set' : 'Create Zone Set');

	// Reset form when modal opens
	$effect(() => {
		if (open) {
			if (editingSet) {
				name = editingSet.name;
				description = editingSet.description || '';
				color = editingSet.color;
				formSelectedZones = zones.filter((z) =>
					editingSet.members.some((m) => m.zoneId === z.id)
				);
			} else {
				name = '';
				description = '';
				color = '#F59E0B';
				// If parent passed pre-selected zones, use those
				formSelectedZones = [...selectedZones];
			}
			error = '';
		}
	});

	async function handleSubmit() {
		if (!name.trim()) {
			error = 'Name is required';
			return;
		}

		if (formSelectedZones.length === 0) {
			error = 'At least one zone is required';
			return;
		}

		saving = true;
		error = '';

		try {
			let result: ZoneSet | null;

			if (isEditing && editingSet) {
				result = await zoneSetsStore.update(editingSet.id, {
					name: name.trim(),
					description: description.trim() || undefined,
					color,
					zones: formSelectedZones
				});
			} else {
				result = await zoneSetsStore.create(name.trim(), formSelectedZones, {
					description: description.trim() || undefined,
					color
				});
			}

			if (result) {
				onsave?.(result);
				open = false;
			} else {
				error = 'Failed to save zone set';
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to save zone set';
		} finally {
			saving = false;
		}
	}

	function handleClose() {
		if (!saving) {
			open = false;
			onclose?.();
		}
	}
</script>

<Modal bind:open title={title} size="md" onclose={handleClose}>
	<form
		onsubmit={(e) => {
			e.preventDefault();
			handleSubmit();
		}}
		class="space-y-4"
	>
		{#if error}
			<div class="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
				{error}
			</div>
		{/if}

		<div>
			<label for="set-name" class="mb-1.5 block text-sm font-medium text-zinc-300">
				Name
			</label>
			<Input
				id="set-name"
				type="text"
				bind:value={name}
				placeholder="e.g., Production Sites"
				disabled={saving}
			/>
		</div>

		<div>
			<label for="set-description" class="mb-1.5 block text-sm font-medium text-zinc-300">
				Description <span class="text-zinc-500">(optional)</span>
			</label>
			<Input
				id="set-description"
				type="text"
				bind:value={description}
				placeholder="e.g., All production domains"
				disabled={saving}
			/>
		</div>

		<div>
			<span class="mb-1.5 block text-sm font-medium text-zinc-300">Color</span>
			<div class="flex flex-wrap gap-2">
				{#each presetColors as preset}
					<button
						type="button"
						class="color-swatch"
						class:selected={color === preset}
						style="background-color: {preset}"
						onclick={() => (color = preset)}
						disabled={saving}
					>
						{#if color === preset}
							<svg class="h-3 w-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
								<path d="M5 13l4 4L19 7" />
							</svg>
						{/if}
					</button>
				{/each}
			</div>
		</div>

		<div>
			<span class="mb-1.5 block text-sm font-medium text-zinc-300">
				Zones
				{#if formSelectedZones.length > 0}
					<span class="text-primary">({formSelectedZones.length})</span>
				{/if}
			</span>
			<ZoneMultiSelect
				{zones}
				bind:selected={formSelectedZones}
				placeholder="Search and select zones..."
			/>
		</div>
	</form>

	{#snippet footer()}
		<Button variant="ghost" onclick={handleClose} disabled={saving}>
			Cancel
		</Button>
		<Button onclick={handleSubmit} disabled={saving || formSelectedZones.length === 0}>
			{#if saving}
				<svg class="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
					<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
					<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
				</svg>
				Saving...
			{:else}
				{isEditing ? 'Update Set' : 'Create Set'}
			{/if}
		</Button>
	{/snippet}
</Modal>

<style>
	.color-swatch {
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 0.375rem;
		border: 2px solid transparent;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.15s ease;
	}

	.color-swatch:hover {
		transform: scale(1.1);
	}

	.color-swatch.selected {
		border-color: white;
		box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.2);
	}
</style>
