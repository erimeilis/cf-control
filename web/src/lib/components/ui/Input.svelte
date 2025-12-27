<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Size = 'sm' | 'md' | 'lg';

	interface InputProps {
		size?: Size;
		error?: boolean;
		class?: string;
		value?: string;
	}

	type Props = InputProps & Omit<HTMLInputAttributes, 'class' | 'size'>;

	let {
		size = 'md',
		error = false,
		class: className = '',
		value = $bindable(''),
		...restProps
	}: Props = $props();

	const baseClasses = 'w-full border bg-zinc-900/50 text-zinc-100 placeholder-zinc-500 transition-all focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

	const sizeClasses: Record<Size, string> = {
		sm: 'h-8 px-3 text-sm rounded-lg',
		md: 'h-10 px-4 text-sm rounded-xl',
		lg: 'h-12 px-4 text-sm rounded-xl'
	};

	const stateClasses = $derived(
		error
			? 'border-red-500/50 focus:border-red-500 focus:bg-zinc-900'
			: 'border-zinc-800 focus:border-zinc-700 focus:bg-zinc-900'
	);

	const classes = $derived(`${baseClasses} ${sizeClasses[size]} ${stateClasses} ${className}`);
</script>

<input bind:value class={classes} {...restProps} />
