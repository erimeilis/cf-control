<script lang="ts">
	import { onMount } from 'svelte';

	interface Props {
		email?: string;
		currentPage?: 'dashboard' | 'zones' | 'purge';
	}

	let { email, currentPage }: Props = $props();
	let scrolled = $state(false);

	onMount(() => {
		const handleScroll = () => {
			scrolled = window.scrollY > 10;
		};
		window.addEventListener('scroll', handleScroll, { passive: true });
		handleScroll();
		return () => window.removeEventListener('scroll', handleScroll);
	});
</script>

<header
	class="header-glass"
	class:scrolled
>
	<div
		class="header-content mx-auto flex max-w-7xl items-center justify-between px-4"
		style="padding-top: {scrolled ? '0.75rem' : '1rem'}; padding-bottom: {scrolled ? '0.5rem' : '0.75rem'};"
	>
		<a href="/dashboard" class="flex shrink-0 items-center gap-2.5">
			<svg
				class="h-5 w-5 shrink-0 text-primary"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M13.031 7.007c2.469 -.007 3.295 1.293 3.969 2.993c4 0 4.994 3.825 5 6h-20c-.001 -1.64 1.36 -2.954 3 -3c0 -1.5 1 -3 3 -3c.66 -1.942 2.562 -2.986 5.031 -2.993z" />
				<path d="M12 13h6" />
				<path d="M17 10l-2.5 6" />
			</svg>
			<span class="whitespace-nowrap text-sm font-semibold text-zinc-100">CF Control</span>
		</a>
		<div class="flex items-center gap-4">
			{#if email}
				<span class="text-sm text-zinc-500">{email}</span>
			{/if}
			<span class="font-medium text-sm text-zinc-300 hover:text-zinc-100 transition-colors cursor-pointer">
				<a href="/logout">Logout</a>
			</span>
		</div>
	</div>

	<!-- Navigation -->
	{#if currentPage}
		<nav
			class="nav-section"
			style="padding-bottom: {scrolled ? '0.5rem' : '0.75rem'};"
		>
			<div class="mx-auto flex max-w-7xl gap-6 px-4">
				<a
					href="/dashboard"
					class="nav-link text-sm {currentPage === 'dashboard'
						? 'font-medium text-zinc-100'
						: 'text-zinc-500 hover:text-zinc-300'}"
				>
					Dashboard
				</a>
				<a
					href="/zones"
					class="nav-link text-sm {currentPage === 'zones'
						? 'font-medium text-zinc-100'
						: 'text-zinc-500 hover:text-zinc-300'}"
				>
					Zones
				</a>
				<a
					href="/purge"
					class="nav-link text-sm {currentPage === 'purge'
						? 'font-medium text-zinc-100'
						: 'text-zinc-500 hover:text-zinc-300'}"
				>
					Purge
				</a>
			</div>
		</nav>
	{/if}

	<!-- Glowing flare line -->
	<div class="flare-line" class:visible={scrolled}></div>
</header>

<!-- Spacer for fixed header -->
{#if currentPage}
	<div class="header-spacer" style="height: {scrolled ? '80px' : '104px'};"></div>
{:else}
	<div class="header-spacer" style="height: {scrolled ? '48px' : '56px'};"></div>
{/if}

<style>
	.header-glass {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: 9999;
		/* Glass effect: semi-transparent with blur */
		background: rgba(9, 9, 11, 0.55);
		backdrop-filter: blur(16px) saturate(180%);
		-webkit-backdrop-filter: blur(16px) saturate(180%);
		border-bottom: 1px solid rgba(255, 255, 255, 0.05);
		transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.header-glass.scrolled {
		/* More opaque when scrolled but still glassy */
		background: rgba(9, 9, 11, 0.75);
		backdrop-filter: blur(24px) saturate(180%);
		-webkit-backdrop-filter: blur(24px) saturate(180%);
		border-bottom: 1px solid rgba(251, 146, 60, 0.1);
		box-shadow:
			0 4px 30px -4px rgba(0, 0, 0, 0.5),
			0 0 40px -15px rgba(251, 146, 60, 0.15);
	}

	.header-content {
		transition: padding 0.5s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.nav-section {
		transition: padding 0.5s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.nav-link {
		transition: color 0.2s ease, border-color 0.2s ease;
	}

	.header-spacer {
		transition: height 0.5s cubic-bezier(0.16, 1, 0.3, 1);
	}

	/* Glowing flare line - the magic */
	.flare-line {
		position: absolute;
		bottom: 0;
		left: 0;
		right: 0;
		height: 1px;
		background: linear-gradient(
			90deg,
			transparent 0%,
			transparent 10%,
			rgba(251, 146, 60, 0.1) 20%,
			rgba(251, 146, 60, 0.4) 35%,
			rgba(251, 146, 60, 0.8) 45%,
			rgba(253, 186, 116, 1) 50%,
			rgba(251, 146, 60, 0.8) 55%,
			rgba(251, 146, 60, 0.4) 65%,
			rgba(251, 146, 60, 0.1) 80%,
			transparent 90%,
			transparent 100%
		);
		opacity: 0;
		transform: scaleX(0.3);
		transition: all 0.7s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.flare-line::before {
		content: '';
		position: absolute;
		bottom: 0;
		left: 50%;
		transform: translateX(-50%);
		width: 40%;
		height: 8px;
		background: radial-gradient(
			ellipse at center bottom,
			rgba(251, 146, 60, 0.3) 0%,
			rgba(251, 146, 60, 0.1) 40%,
			transparent 70%
		);
		opacity: 0;
		transition: opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1);
	}

	.flare-line.visible {
		opacity: 1;
		transform: scaleX(1);
	}

	.flare-line.visible::before {
		opacity: 1;
	}
</style>
