<script lang="ts">
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>CF Control</title>
</svelte:head>

{@render children()}
