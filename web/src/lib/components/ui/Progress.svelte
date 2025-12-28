<script lang="ts">
	interface Props {
		value: number; // 0-100
		size?: 'sm' | 'md';
		variant?: 'default' | 'success' | 'error';
		showLabel?: boolean;
		class?: string;
	}

	let {
		value = 0,
		size = 'md',
		variant = 'default',
		showLabel = false,
		class: className = ''
	}: Props = $props();

	const clampedValue = $derived(Math.min(100, Math.max(0, value)));

	const sizeClasses = {
		sm: 'h-1.5',
		md: 'h-2'
	};

	const variantClasses = {
		default: 'bg-primary',
		success: 'bg-green-500',
		error: 'bg-red-500'
	};
</script>

<div class="flex items-center gap-3 {className}">
	<div class="progress-track {sizeClasses[size]}">
		<div
			class="progress-bar {sizeClasses[size]} {variantClasses[variant]}"
			style="width: {clampedValue}%"
		></div>
	</div>
	{#if showLabel}
		<span class="text-xs text-zinc-400 tabular-nums">{Math.round(clampedValue)}%</span>
	{/if}
</div>

<style>
	.progress-track {
		flex: 1;
		background-color: rgb(39 39 42); /* zinc-800 */
		border-radius: 9999px;
		overflow: hidden;
	}

	.progress-bar {
		border-radius: 9999px;
		transition: width 0.3s ease;
	}
</style>
