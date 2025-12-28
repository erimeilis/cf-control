<script lang="ts">
	import '../app.css';
	import { page } from '$app/stores';
	import Header from '$lib/components/Header.svelte';
	import type { LayoutData } from './$types';

	let { children, data }: { children: any; data: LayoutData } = $props();

	const authPages = ['/login', '/logout', '/'];
	const currentPage = $derived(
		$page.url.pathname.startsWith('/dashboard')
			? 'dashboard'
			: $page.url.pathname.startsWith('/zones')
				? 'zones'
				: $page.url.pathname.startsWith('/purge')
					? 'purge'
					: $page.url.pathname.startsWith('/accounts')
						? 'accounts'
						: $page.url.pathname.startsWith('/admins')
							? 'admins'
							: $page.url.pathname.startsWith('/history')
								? 'history'
								: $page.url.pathname.startsWith('/schedules')
									? 'schedules'
									: undefined
	);
	const showHeader = $derived(!authPages.includes($page.url.pathname) && data.user);
</script>

<svelte:head>
	<title>CF Control</title>
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
</svelte:head>

{#if showHeader}
	<Header email={data.user?.email} image={data.user?.image} {currentPage} />
{/if}
{@render children()}
