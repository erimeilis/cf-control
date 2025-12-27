<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes, HTMLAnchorAttributes } from 'svelte/elements';

	type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'outline';
	type Size = 'sm' | 'md' | 'lg' | 'icon';

	interface ButtonProps {
		variant?: Variant;
		size?: Size;
		href?: string;
		disabled?: boolean;
		class?: string;
		children: Snippet;
	}

	type Props = ButtonProps & Omit<HTMLButtonAttributes, 'class'> & Omit<HTMLAnchorAttributes, 'class' | 'href'>;

	let {
		variant = 'primary',
		size = 'md',
		href,
		disabled = false,
		class: className = '',
		children,
		...restProps
	}: Props = $props();

	const baseClasses = 'inline-flex items-center justify-center font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:pointer-events-none disabled:opacity-50';

	const variantClasses: Record<Variant, string> = {
		primary: 'bg-primary text-primary-foreground hover:bg-orange-600',
		secondary: 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100',
		ghost: 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50',
		destructive: 'bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300',
		outline: 'border border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100'
	};

	const sizeClasses: Record<Size, string> = {
		sm: 'h-7 px-3 text-xs rounded-md gap-1.5',
		md: 'h-9 px-4 text-sm rounded-lg gap-2',
		lg: 'h-11 px-5 text-sm rounded-lg gap-2',
		icon: 'h-9 w-9 rounded-lg'
	};

	const classes = $derived(`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`);
</script>

{#if href && !disabled}
	<a {href} class={classes} {...restProps}>
		{@render children()}
	</a>
{:else}
	<button {disabled} class={classes} {...restProps}>
		{@render children()}
	</button>
{/if}
