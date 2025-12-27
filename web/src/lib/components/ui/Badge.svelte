<script lang="ts">
	import type { Snippet } from 'svelte';

	type Variant = 'default' | 'success' | 'warning' | 'error' | 'info';
	type Size = 'sm' | 'md';

	interface Props {
		variant?: Variant;
		size?: Size;
		class?: string;
		children: Snippet;
	}

	let {
		variant = 'default',
		size = 'sm',
		class: className = '',
		children
	}: Props = $props();

	const baseClasses = 'inline-flex items-center font-medium rounded-full';

	const variantClasses: Record<Variant, string> = {
		default: 'bg-secondary text-secondary-foreground',
		success: 'bg-green-500/10 text-green-500',
		warning: 'bg-yellow-500/10 text-yellow-500',
		error: 'bg-red-500/10 text-red-400',
		info: 'bg-blue-500/10 text-blue-400'
	};

	const sizeClasses: Record<Size, string> = {
		sm: 'px-2 py-0.5 text-xs',
		md: 'px-2.5 py-1 text-sm'
	};

	const classes = $derived(`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`);
</script>

<span class={classes}>
	{@render children()}
</span>
