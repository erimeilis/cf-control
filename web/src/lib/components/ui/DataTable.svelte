<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';

	interface Props {
		items: T[];
		loading?: boolean;
		loadingRows?: number;
		class?: string;
		header: Snippet;
		row: Snippet<[T, number]>;
		empty?: Snippet;
		skeleton?: Snippet;
	}

	let {
		items,
		loading = false,
		loadingRows = 5,
		class: className = '',
		header,
		row,
		empty,
		skeleton
	}: Props = $props();
</script>

<div class="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/50 {className}">
	<table class="w-full">
		<thead class="border-b border-zinc-800 bg-zinc-900">
			{@render header()}
		</thead>
		<tbody class="divide-y divide-zinc-800">
			{#if loading}
				{#each Array(loadingRows) as _, i}
					{#if skeleton}
						{@render skeleton()}
					{:else}
						<tr class="bg-zinc-900/50">
							<td colspan="99" class="px-4 py-3">
								<div class="h-5 w-48 animate-pulse rounded bg-zinc-800"></div>
							</td>
						</tr>
					{/if}
				{/each}
			{:else if items.length === 0}
				{#if empty}
					{@render empty()}
				{:else}
					<tr>
						<td colspan="99" class="px-4 py-8 text-center text-zinc-500">
							No data available
						</td>
					</tr>
				{/if}
			{:else}
				{#each items as item, index}
					{@render row(item, index)}
				{/each}
			{/if}
		</tbody>
	</table>
</div>
