<script lang="ts">
	import type { PageData } from './$types';
	import { Input, Button, Modal, DataTable, ConfirmModal } from '$lib/components/ui';

	let { data }: { data: PageData } = $props();

	interface Account {
		id?: string;
		name: string;
		source: 'env' | 'db';
		tokenPreview: string;
	}

	let accounts = $state<Account[]>([]);
	$effect.pre(() => {
		accounts = data.accounts;
	});
	let showAddModal = $state(false);
	let isAdding = $state(false);
	let error = $state('');

	let accountName = $state('');
	let accountToken = $state('');
	let accountNote = $state('');

	// Confirm dialog state
	let showConfirmDialog = $state(false);
	let pendingAccountToRemove = $state<Account | null>(null);
	let showErrorDialog = $state(false);
	let errorMessage = $state('');

	async function addAccount() {
		if (!accountName.trim() || !accountToken.trim()) {
			error = 'Name and token are required';
			return;
		}

		isAdding = true;
		error = '';

		try {
			const response = await fetch('/api/accounts', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: accountName.trim(),
					token: accountToken.trim(),
					note: accountNote.trim() || undefined
				})
			});

			const result = await response.json();

			if (!response.ok) {
				throw new Error(result.error || 'Failed to add account');
			}

			accounts = [...accounts, result.account];
			accountName = '';
			accountToken = '';
			accountNote = '';
			showAddModal = false;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to add account';
		} finally {
			isAdding = false;
		}
	}

	function confirmRemoveAccount(account: Account) {
		if (!account.id) return;
		pendingAccountToRemove = account;
		showConfirmDialog = true;
	}

	async function executeRemoveAccount() {
		if (!pendingAccountToRemove?.id) return;

		try {
			const response = await fetch('/api/accounts', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: pendingAccountToRemove.id })
			});

			if (!response.ok) {
				const result = await response.json();
				throw new Error(result.error || 'Failed to remove account');
			}

			accounts = accounts.filter((a) => a.id !== pendingAccountToRemove!.id);
		} catch (e) {
			errorMessage = e instanceof Error ? e.message : 'Failed to remove account';
			showErrorDialog = true;
		} finally {
			pendingAccountToRemove = null;
		}
	}

	function closeModal() {
		showAddModal = false;
		accountName = '';
		accountToken = '';
		accountNote = '';
		error = '';
	}
</script>

<svelte:head>
	<title>Accounts - CF Control</title>
</svelte:head>

<main class="mx-auto max-w-4xl px-4 py-8">
	<div class="mb-6 flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-zinc-100">Cloudflare Accounts</h1>
			<p class="mt-1 text-sm text-zinc-500">Manage connected Cloudflare accounts</p>
		</div>
		<Button size="icon" round onclick={() => (showAddModal = true)} aria-label="Add account">
			<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M12 5v14m-7-7h14" />
			</svg>
		</Button>
	</div>

	<DataTable items={accounts}>
		{#snippet header()}
			<tr>
				<th class="px-4 py-3 text-left text-sm font-medium text-zinc-400">Name</th>
				<th class="px-4 py-3 text-left text-sm font-medium text-zinc-400">Src</th>
				<th class="w-12 px-4 py-3"></th>
			</tr>
		{/snippet}
		{#snippet row(account)}
			<tr class="hover:bg-zinc-800/30">
				<td class="whitespace-nowrap px-4 py-3 font-medium text-zinc-100">
					{account.name}
				</td>
				<td class="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
					{account.source}
				</td>
				<td class="whitespace-nowrap px-4 py-3 text-right">
					{#if account.source === 'db'}
						<Button variant="ghost" size="icon" round onclick={() => confirmRemoveAccount(account)} aria-label="Remove account">
							<svg class="h-4 w-4 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
							</svg>
						</Button>
					{:else}
						<svg class="mx-auto h-4 w-4 text-zinc-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
							<path d="M7 11V7a5 5 0 0110 0v4" />
						</svg>
					{/if}
				</td>
			</tr>
		{/snippet}
		{#snippet empty()}
			<tr>
				<td colspan="3" class="px-4 py-8 text-center text-zinc-500">
					No accounts configured. Add accounts via environment variables or the button above.
				</td>
			</tr>
		{/snippet}
	</DataTable>

	<div class="mt-6 rounded-lg border border-zinc-800/50 bg-zinc-900/30 p-4">
		<h3 class="text-sm font-medium text-zinc-300">About Account Sources</h3>
		<ul class="mt-2 space-y-1 text-sm text-zinc-500">
			<li>
				<span class="inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-xs font-medium text-zinc-400">env</span>
				accounts are defined in <code class="text-zinc-400">CF_TOKENS</code> and cannot be removed from here.
			</li>
			<li>
				<span class="inline-block rounded bg-green-500/10 px-1.5 py-0.5 text-xs font-medium text-green-400">db</span>
				accounts are added via this UI and can be removed.
			</li>
		</ul>
	</div>
</main>

<Modal bind:open={showAddModal} title="Add Cloudflare Account" onclose={closeModal}>
	<form class="space-y-4" onsubmit={(e) => { e.preventDefault(); addAccount(); }}>
		{#if error}
			<div class="rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>
		{/if}

		<div>
			<label for="account-name" class="mb-1 block text-sm font-medium text-zinc-300">Account Name</label>
			<Input id="account-name" type="text" placeholder="e.g., Main Account" bind:value={accountName} required />
			<p class="mt-1 text-xs text-zinc-500">A friendly name to identify this account</p>
		</div>

		<div>
			<label for="account-token" class="mb-1 block text-sm font-medium text-zinc-300">API Token</label>
			<Input id="account-token" type="password" placeholder="Your Cloudflare API token" bind:value={accountToken} required />
			<p class="mt-1 text-xs text-zinc-500">
				Create an API token at
				<a href="https://dash.cloudflare.com/profile/api-tokens" target="_blank" rel="noopener noreferrer" class="text-primary hover:underline">Cloudflare Dashboard</a>
			</p>
		</div>

		<div>
			<label for="account-note" class="mb-1 block text-sm font-medium text-zinc-300">Note (optional)</label>
			<Input id="account-note" type="text" placeholder="Optional note about this account" bind:value={accountNote} />
		</div>

		<div class="flex justify-end gap-3 pt-2">
			<Button type="button" variant="ghost" onclick={closeModal}>Cancel</Button>
			<Button type="submit" disabled={isAdding}>
				{#if isAdding}Adding...{:else}Add Account{/if}
			</Button>
		</div>
	</form>
</Modal>

<ConfirmModal
	bind:open={showConfirmDialog}
	title="Remove Account"
	message={pendingAccountToRemove ? `Remove "${pendingAccountToRemove.name}"? This action cannot be undone.` : ''}
	variant="danger"
	confirmText="Remove"
	onconfirm={executeRemoveAccount}
	oncancel={() => (pendingAccountToRemove = null)}
/>

<ConfirmModal
	bind:open={showErrorDialog}
	title="Error"
	message={errorMessage}
	variant="warning"
	confirmText="OK"
	onconfirm={() => {}}
	oncancel={() => {}}
/>
