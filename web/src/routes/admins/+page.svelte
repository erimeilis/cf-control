<script lang="ts">
	import type { PageData } from './$types';
	import { Input, Button, Badge, Modal, DataTable, ConfirmModal } from '$lib/components/ui';

	let { data }: { data: PageData } = $props();

	interface Admin {
		id?: number;
		email: string;
		source: 'env' | 'db';
		addedBy?: string;
		addedAt?: string;
		note?: string | null;
	}

	let admins = $state<Admin[]>([]);
	$effect.pre(() => {
		admins = data.admins;
	});
	let showAddModal = $state(false);
	let isAdding = $state(false);
	let error = $state('');

	let adminEmail = $state('');
	let adminNote = $state('');

	// Confirm dialog state
	let showConfirmDialog = $state(false);
	let confirmDialogMessage = $state('');
	let confirmDialogTitle = $state('');
	let confirmDialogVariant = $state<'danger' | 'warning' | 'default'>('default');
	let pendingAdminToRemove = $state<Admin | null>(null);
	let showErrorDialog = $state(false);
	let errorMessage = $state('');

	const currentUserEmail = $derived(data.user.email);

	async function addAdmin() {
		if (!adminEmail.trim() || !adminEmail.includes('@')) {
			error = 'Valid email is required';
			return;
		}

		isAdding = true;
		error = '';

		try {
			const response = await fetch('/api/admins', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					email: adminEmail.trim(),
					note: adminNote.trim() || undefined
				})
			});

			const result = await response.json();

			if (!response.ok) {
				throw new Error(result.error || 'Failed to add admin');
			}

			admins = [...admins, result.admin];
			adminEmail = '';
			adminNote = '';
			showAddModal = false;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to add admin';
		} finally {
			isAdding = false;
		}
	}

	function confirmRemoveAdmin(admin: Admin) {
		if (!admin.id) return;
		if (admin.email.toLowerCase() === currentUserEmail.toLowerCase()) {
			errorMessage = 'You cannot remove yourself from admins.';
			showErrorDialog = true;
			return;
		}
		pendingAdminToRemove = admin;
		confirmDialogTitle = 'Remove Admin';
		confirmDialogMessage = `Remove "${admin.email}" from admins? This action cannot be undone.`;
		confirmDialogVariant = 'danger';
		showConfirmDialog = true;
	}

	async function executeRemoveAdmin() {
		if (!pendingAdminToRemove?.id) return;

		try {
			const response = await fetch('/api/admins', {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id: pendingAdminToRemove.id })
			});

			if (!response.ok) {
				const result = await response.json();
				throw new Error(result.error || 'Failed to remove admin');
			}

			admins = admins.filter((a) => a.id !== pendingAdminToRemove!.id);
		} catch (e) {
			errorMessage = e instanceof Error ? e.message : 'Failed to remove admin';
			showErrorDialog = true;
		} finally {
			pendingAdminToRemove = null;
		}
	}

	function closeModal() {
		showAddModal = false;
		adminEmail = '';
		adminNote = '';
		error = '';
	}
</script>

<svelte:head>
	<title>Admins - CF Control</title>
</svelte:head>

<main class="mx-auto max-w-4xl px-4 py-8">
	<div class="mb-6 flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold text-zinc-100">Admin Users</h1>
			<p class="mt-1 text-sm text-zinc-500">Manage who can access this control panel</p>
		</div>
		<Button size="icon" round onclick={() => (showAddModal = true)} aria-label="Add admin">
			<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M12 5v14m-7-7h14" />
			</svg>
		</Button>
	</div>

	<DataTable items={admins}>
		{#snippet header()}
			<tr>
				<th class="px-4 py-3 text-left text-sm font-medium text-zinc-400">Email</th>
				<th class="px-4 py-3 text-left text-sm font-medium text-zinc-400">Src</th>
				<th class="w-12 px-4 py-3"></th>
			</tr>
		{/snippet}
		{#snippet row(admin)}
			<tr class="hover:bg-zinc-800/30">
				<td class="px-4 py-3">
					<div class="flex items-center gap-2">
						<span class="font-medium text-zinc-100">{admin.email}</span>
						{#if admin.email.toLowerCase() === currentUserEmail.toLowerCase()}
							<Badge variant="default">You</Badge>
						{/if}
					</div>
					{#if admin.note}
						<p class="mt-0.5 text-xs text-zinc-500">{admin.note}</p>
					{/if}
				</td>
				<td class="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
					{admin.source}
				</td>
				<td class="whitespace-nowrap px-4 py-3 text-right">
					{#if admin.source === 'db' && admin.email.toLowerCase() !== currentUserEmail.toLowerCase()}
						<Button variant="ghost" size="icon" round onclick={() => confirmRemoveAdmin(admin)} aria-label="Remove admin">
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
					No admins configured. Add admins via environment variables or the button above.
				</td>
			</tr>
		{/snippet}
	</DataTable>

	<div class="mt-6 rounded-lg border border-zinc-800/50 bg-zinc-900/30 p-4">
		<h3 class="text-sm font-medium text-zinc-300">About Admin Sources</h3>
		<ul class="mt-2 space-y-1 text-sm text-zinc-500">
			<li>
				<span class="inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-xs font-medium text-zinc-400">env</span>
				admins are defined in <code class="text-zinc-400">ADMIN_EMAILS</code> and cannot be removed from here.
			</li>
			<li>
				<span class="inline-block rounded bg-green-500/10 px-1.5 py-0.5 text-xs font-medium text-green-400">db</span>
				admins are added via this UI and can be removed (except yourself).
			</li>
		</ul>
	</div>
</main>

<Modal bind:open={showAddModal} title="Add Admin User" onclose={closeModal}>
	<form class="space-y-4" onsubmit={(e) => { e.preventDefault(); addAdmin(); }}>
		{#if error}
			<div class="rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>
		{/if}

		<div>
			<label for="admin-email" class="mb-1 block text-sm font-medium text-zinc-300">Email</label>
			<Input id="admin-email" type="email" placeholder="admin@example.com" bind:value={adminEmail} required />
			<p class="mt-1 text-xs text-zinc-500">The user must sign in with this Google account email</p>
		</div>

		<div>
			<label for="admin-note" class="mb-1 block text-sm font-medium text-zinc-300">Note (optional)</label>
			<Input id="admin-note" type="text" placeholder="e.g., DevOps team lead" bind:value={adminNote} />
		</div>

		<div class="flex justify-end gap-3 pt-2">
			<Button type="button" variant="ghost" onclick={closeModal}>Cancel</Button>
			<Button type="submit" disabled={isAdding}>
				{#if isAdding}Adding...{:else}Add Admin{/if}
			</Button>
		</div>
	</form>
</Modal>

<ConfirmModal
	bind:open={showConfirmDialog}
	title={confirmDialogTitle}
	message={confirmDialogMessage}
	variant={confirmDialogVariant}
	confirmText="Remove"
	onconfirm={executeRemoveAdmin}
	oncancel={() => (pendingAdminToRemove = null)}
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
