<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	async function handleGoogleLogin() {
		try {
			const response = await fetch('/api/auth/sign-in/social', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				credentials: 'include',
				body: JSON.stringify({
					provider: 'google',
					callbackURL: '/dashboard'
				})
			});

			if (response.ok) {
				const data = await response.json();
				if (data.url) {
					window.location.href = data.url;
				}
			} else {
				console.error('OAuth initiation failed:', response.status);
			}
		} catch (err) {
			console.error('OAuth error:', err);
		}
	}
</script>

<svelte:head>
	<title>Login - CF Control</title>
</svelte:head>

<div class="flex min-h-screen items-center justify-center px-4">
	<div class="w-full max-w-md rounded-lg border border-zinc-800 bg-zinc-900 p-8">
		<div class="mb-6 text-center">
			<div class="mb-3 flex justify-center">
				<svg
					class="h-12 w-12 text-orange-500"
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
			</div>
			<h1 class="text-2xl font-bold text-zinc-50">CF Control</h1>
			<p class="mt-2 text-zinc-400">Cloudflare Multi-Account Manager</p>
		</div>

		{#if data.error === 'access_denied'}
			<div class="mb-4 rounded-lg bg-red-500/10 p-4 text-center">
				<p class="font-medium text-red-400">Access Denied</p>
				<p class="mt-1 text-sm text-red-400/80">
					{data.email} is not authorized to access this application.
				</p>
				<p class="mt-2 text-xs text-zinc-500">
					Contact an administrator to request access.
				</p>
				<a
					href="/logout"
					class="mt-3 inline-block text-sm text-zinc-400 underline hover:text-zinc-300"
				>
					Sign out and try another account
				</a>
			</div>
		{:else if data.error}
			<div class="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
				{#if data.error === 'unauthorized'}
					Please login to continue
				{:else if data.error === 'session_failed'}
					Session expired. Please login again.
				{:else}
					{data.error}
				{/if}
			</div>
		{/if}

		{#if data.error !== 'access_denied'}
			<p class="mb-6 text-center text-sm text-zinc-500">
				Sign in with your authorized Google account
			</p>

			<button
				onclick={handleGoogleLogin}
				class="flex w-full items-center justify-center gap-3 rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-3 font-medium text-zinc-50 transition-colors hover:bg-zinc-700"
			>
				<svg class="h-5 w-5" viewBox="0 0 24 24">
					<path
						fill="currentColor"
						d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
					/>
					<path
						fill="currentColor"
						d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
					/>
					<path
						fill="currentColor"
						d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
					/>
					<path
						fill="currentColor"
						d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
					/>
				</svg>
				Continue with Google
			</button>
		{/if}
	</div>
</div>
