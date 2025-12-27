<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLSelectAttributes } from 'svelte/elements';

	type Size = 'sm' | 'md' | 'lg';

	interface SelectProps {
		size?: Size;
		error?: boolean;
		class?: string;
		value?: string;
		children: Snippet;
	}

	type Props = SelectProps & Omit<HTMLSelectAttributes, 'class' | 'size'>;

	let {
		size = 'md',
		error = false,
		class: className = '',
		value = $bindable(''),
		children,
		...restProps
	}: Props = $props();

	const baseClasses = 'appearance-none border bg-zinc-900/50 text-zinc-100 transition-all focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer bg-no-repeat';

	const sizeClasses: Record<Size, string> = {
		sm: 'h-8 pl-3 pr-8 text-sm rounded-lg',
		md: 'h-10 pl-4 pr-10 text-sm rounded-xl',
		lg: 'h-12 pl-4 pr-10 text-sm rounded-xl'
	};

	const stateClasses = $derived(
		error
			? 'border-red-500/50 focus:border-red-500 focus:bg-zinc-900'
			: 'border-zinc-800 hover:border-zinc-700 focus:border-zinc-700 focus:bg-zinc-900'
	);

	const classes = $derived(`${baseClasses} ${sizeClasses[size]} ${stateClasses} ${className}`);

	// Chevron icon as data URI for consistent cross-browser styling
	const chevronStyle = $derived(`background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2371717a' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E"); background-position: right ${size === 'sm' ? '0.5rem' : '0.75rem'} center;`);
</script>

<select bind:value class={classes} style={chevronStyle} {...restProps}>
	{@render children()}
</select>
