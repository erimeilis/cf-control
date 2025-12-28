<script lang="ts">
	import type { Zone } from '$lib/stores/zones';
	import { Input } from '$lib/components/ui';
	import { getDomainChipStyle } from '$lib/utils/domainColors';

	interface Props {
		zones: Zone[];
		selected?: Zone[];
		placeholder?: string;
	}

	let {
		zones,
		selected = $bindable([]),
		placeholder = 'Search zones...'
	}: Props = $props();

	let searchQuery = $state('');
	let isOpen = $state(false);
	let inputRef: HTMLInputElement;

	const filteredZones = $derived(() => {
		const query = searchQuery.toLowerCase();
		return zones
			.filter((z) => !selected.some((s) => s.id === z.id))
			.filter((z) => !query || z.name.toLowerCase().includes(query));
	});

	function addZone(zone: Zone) {
		selected = [...selected, zone];
		searchQuery = '';
		inputRef?.focus();
	}

	function removeZone(zoneId: string) {
		selected = selected.filter((z) => z.id !== zoneId);
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Backspace' && !searchQuery && selected.length > 0) {
			removeZone(selected[selected.length - 1].id);
		}
		if (e.key === 'Escape') {
			isOpen = false;
			inputRef?.blur();
		}
		if (e.key === 'ArrowDown' && filteredZones().length > 0) {
			isOpen = true;
		}
	}

	function handleBlur(e: FocusEvent) {
		// Delay to allow click on dropdown
		setTimeout(() => {
			if (!e.relatedTarget || !(e.relatedTarget as HTMLElement).closest('.zone-dropdown')) {
				isOpen = false;
			}
		}, 150);
	}
</script>

<div class="zone-multiselect">
	<!-- Selected chips + input -->
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<div
		class="chips-container"
		onclick={() => inputRef?.focus()}
		role="button"
		tabindex="-1"
	>
		{#each selected as zone (zone.id)}
			<button
				type="button"
				class="chip"
				style={getDomainChipStyle(zone.name)}
				onclick={(e) => {
					e.stopPropagation();
					removeZone(zone.id);
				}}
			>
				<span class="chip-name">{zone.name}</span>
				<svg class="chip-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M18 6L6 18M6 6l12 12" />
				</svg>
			</button>
		{/each}
		<input
			bind:this={inputRef}
			bind:value={searchQuery}
			type="text"
			{placeholder}
			class="chips-input"
			onfocus={() => (isOpen = true)}
			onblur={handleBlur}
			onkeydown={handleKeydown}
		/>
	</div>

	<!-- Dropdown -->
	{#if isOpen && filteredZones().length > 0}
		<div class="zone-dropdown">
			{#each filteredZones().slice(0, 10) as zone (zone.id)}
				<button
					type="button"
					class="zone-option"
					onmousedown={() => addZone(zone)}
				>
					<span class="zone-name">{zone.name}</span>
					<span class="zone-account">{zone.account}</span>
				</button>
			{/each}
			{#if filteredZones().length > 10}
				<div class="zone-more">
					+{filteredZones().length - 10} more zones
				</div>
			{/if}
		</div>
	{/if}

	{#if isOpen && filteredZones().length === 0 && searchQuery}
		<div class="zone-dropdown">
			<div class="zone-empty">No zones found</div>
		</div>
	{/if}
</div>

<!-- Hidden inputs for form submission -->
{#each selected as zone, i}
	<input type="hidden" name="zoneIds" value={zone.id} />
{/each}

<style>
	.zone-multiselect {
		position: relative;
	}

	.chips-container {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding: 0.5rem;
		min-height: 2.75rem;
		background-color: rgba(24, 24, 27, 0.5);
		border: 1px solid rgb(39 39 42);
		border-radius: 0.75rem;
		cursor: text;
		transition: all 0.15s ease;
	}

	.chips-container:focus-within {
		border-color: rgb(63 63 70);
		background-color: rgb(24 24 27);
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		padding: 0.25rem 0.5rem;
		border-width: 1px;
		border-style: solid;
		border-radius: 0.5rem;
		font-size: 0.8125rem;
		cursor: pointer;
		transition: all 0.15s ease;
	}

	.chip:hover {
		filter: brightness(1.2);
	}

	.chip-name {
		max-width: 150px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.chip-x {
		width: 0.875rem;
		height: 0.875rem;
		opacity: 0.7;
	}

	.chip:hover .chip-x {
		opacity: 1;
	}

	.chips-input {
		flex: 1;
		min-width: 120px;
		padding: 0.25rem;
		background: transparent;
		border: none;
		outline: none;
		color: rgb(244 244 245);
		font-size: 0.875rem;
	}

	.chips-input::placeholder {
		color: rgb(113 113 122);
	}

	.zone-dropdown {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		z-index: 50;
		margin-top: 0.25rem;
		padding: 0.25rem;
		background-color: rgb(24 24 27);
		border: 1px solid rgb(39 39 42);
		border-radius: 0.75rem;
		box-shadow: 0 10px 40px -10px rgba(0, 0, 0, 0.5);
		max-height: 280px;
		overflow-y: auto;
	}

	.zone-option {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		width: 100%;
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		text-align: left;
		color: rgb(244 244 245);
		transition: background-color 0.1s ease;
	}

	.zone-option:hover {
		background-color: rgb(39 39 42);
	}

	.zone-name {
		font-size: 0.875rem;
		font-weight: 500;
	}

	.zone-account {
		font-size: 0.75rem;
		color: rgb(113 113 122);
	}

	.zone-more {
		padding: 0.5rem 0.75rem;
		font-size: 0.75rem;
		color: rgb(113 113 122);
		text-align: center;
	}

	.zone-empty {
		padding: 0.75rem;
		font-size: 0.875rem;
		color: rgb(113 113 122);
		text-align: center;
	}
</style>
