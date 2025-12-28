<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes, HTMLAnchorAttributes } from 'svelte/elements';

	type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'outline';
	type Size = 'sm' | 'md' | 'lg' | 'icon';

	interface ButtonProps {
		variant?: Variant;
		size?: Size;
		round?: boolean;
		href?: string;
		disabled?: boolean;
		class?: string;
		children: Snippet;
	}

	type Props = ButtonProps & Omit<HTMLButtonAttributes, 'class'> & Omit<HTMLAnchorAttributes, 'class' | 'href'>;

	let {
		variant = 'primary',
		size = 'md',
		round = false,
		href,
		disabled = false,
		class: className = '',
		children,
		...restProps
	}: Props = $props();

	const baseClasses = 'inline-flex items-center justify-center whitespace-nowrap font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:pointer-events-none disabled:opacity-50';

	const variantClasses: Record<Variant, string> = {
		primary: 'bg-gradient-to-b from-orange-400 to-orange-500 text-primary-foreground shadow-[0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.2)] hover:from-orange-500 hover:to-orange-600 hover:shadow-[0_2px_8px_rgba(251,146,60,0.4),inset_0_1px_0_rgba(255,255,255,0.15)] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.2)]',
		secondary: 'bg-gradient-to-b from-zinc-700 to-zinc-800 text-zinc-300 shadow-[0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.05)] hover:from-zinc-600 hover:to-zinc-700 hover:text-zinc-100 hover:shadow-[0_2px_8px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.08)]',
		ghost: 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50',
		destructive: 'bg-gradient-to-b from-red-500/20 to-red-500/10 text-red-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:from-red-500/30 hover:to-red-500/20 hover:text-red-300 hover:shadow-[0_2px_8px_rgba(239,68,68,0.2),inset_0_1px_0_rgba(255,255,255,0.05)]',
		outline: 'border border-zinc-700 bg-transparent text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 hover:border-zinc-600'
	};

	const sizeClasses: Record<Size, string> = {
		sm: 'h-7 px-3 text-xs rounded-md gap-1.5',
		md: 'h-9 px-4 text-sm rounded-lg gap-2',
		lg: 'h-11 px-5 text-sm rounded-lg gap-2',
		icon: 'h-9 w-9 p-0'
	};

	const roundClasses = $derived(round ? 'rounded-full' : (size === 'icon' ? 'rounded-lg' : ''));

	const classes = $derived(`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${roundClasses} ${className}`);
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
