<script lang="ts">
	import { onMount } from 'svelte';

	interface Props {
		email?: string;
		image?: string | null;
		currentPage?: 'dashboard' | 'zones' | 'purge' | 'accounts' | 'admins' | 'history' | 'schedules';
	}

	let { email, image, currentPage }: Props = $props();
	let scrolled = $state(false);

	// Generate avatar initials and color from email
	function getInitials(email: string): string {
		const parts = email.split('@')[0].split(/[._-]/);
		if (parts.length >= 2) {
			return (parts[0][0] + parts[1][0]).toUpperCase();
		}
		return email.slice(0, 2).toUpperCase();
	}

	function getAvatarGradient(email: string): string {
		// Generate consistent gradient from email hash
		let hash = 0;
		for (let i = 0; i < email.length; i++) {
			hash = email.charCodeAt(i) + ((hash << 5) - hash);
		}
		const gradients = [
			'linear-gradient(135deg, #f97316, #ea580c)', // Orange
			'linear-gradient(135deg, #8b5cf6, #7c3aed)', // Purple
			'linear-gradient(135deg, #06b6d4, #0891b2)', // Cyan
			'linear-gradient(135deg, #10b981, #059669)', // Emerald
			'linear-gradient(135deg, #f43f5e, #e11d48)', // Rose
			'linear-gradient(135deg, #3b82f6, #2563eb)', // Blue
		];
		return gradients[Math.abs(hash) % gradients.length];
	}

	const initials = $derived(email ? getInitials(email) : '??');
	const avatarGradient = $derived(email ? getAvatarGradient(email) : 'linear-gradient(135deg, #71717a, #52525b)');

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
		<div class="flex items-center gap-3">
			{#if email}
				<div class="flex items-center gap-2.5">
					{#if image}
						<img
							src={image}
							alt="Avatar"
							class="avatar"
							referrerpolicy="no-referrer"
						/>
					{:else}
						<div
							class="avatar"
							style="background: {avatarGradient}"
						>
							<span class="avatar-initials">{initials}</span>
						</div>
					{/if}
					<span class="text-sm text-zinc-400 hidden sm:inline">{email}</span>
				</div>
			{/if}
			<a href="/logout" class="logout-btn" title="Logout">
				<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
					<polyline points="16 17 21 12 16 7" />
					<line x1="21" y1="12" x2="9" y2="12" />
				</svg>
			</a>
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
					href="/accounts"
					class="nav-link text-sm {currentPage === 'accounts'
						? 'font-medium text-zinc-100'
						: 'text-zinc-500 hover:text-zinc-300'}"
				>
					Accounts
				</a>
				<a
					href="/admins"
					class="nav-link text-sm {currentPage === 'admins'
						? 'font-medium text-zinc-100'
						: 'text-zinc-500 hover:text-zinc-300'}"
				>
					Admins
				</a>
				<a
					href="/history"
					class="nav-link text-sm {currentPage === 'history'
						? 'font-medium text-zinc-100'
						: 'text-zinc-500 hover:text-zinc-300'}"
				>
					History
				</a>
				<a
					href="/schedules"
					class="nav-link text-sm {currentPage === 'schedules'
						? 'font-medium text-zinc-100'
						: 'text-zinc-500 hover:text-zinc-300'}"
				>
					Schedules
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
	.avatar {
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow:
			0 0 0 1px rgba(255, 255, 255, 0.1),
			0 2px 8px -2px rgba(0, 0, 0, 0.3);
		object-fit: cover;
	}

	.avatar-initials {
		font-size: 0.625rem;
		font-weight: 600;
		color: white;
		text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
	}

	.logout-btn {
		padding: 0.375rem;
		color: rgb(161 161 170);
		border-radius: 0.375rem;
		transition: all 0.15s ease;
	}

	.logout-btn:hover {
		color: rgb(244 244 245);
		background-color: rgba(63, 63, 70, 0.5);
	}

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
