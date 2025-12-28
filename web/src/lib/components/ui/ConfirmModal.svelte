<script lang="ts">
	import Modal from './Modal.svelte';
	import Button from './Button.svelte';

	interface Props {
		open: boolean;
		title?: string;
		message: string;
		confirmText?: string;
		cancelText?: string;
		variant?: 'danger' | 'warning' | 'default';
		onconfirm: () => void;
		oncancel: () => void;
	}

	let {
		open = $bindable(false),
		title = 'Confirm',
		message,
		confirmText = 'Confirm',
		cancelText = 'Cancel',
		variant = 'default',
		onconfirm,
		oncancel
	}: Props = $props();

	function handleConfirm() {
		open = false;
		onconfirm();
	}

	function handleCancel() {
		open = false;
		oncancel();
	}

	const iconColors = {
		danger: 'text-red-400',
		warning: 'text-yellow-400',
		default: 'text-zinc-400'
	};

	const iconBgColors = {
		danger: 'bg-red-500/10',
		warning: 'bg-yellow-500/10',
		default: 'bg-zinc-500/10'
	};
</script>

<Modal bind:open size="sm" title={title} onclose={handleCancel}>
	<div class="flex gap-4">
		<div class="flex-shrink-0">
			<div class="flex h-10 w-10 items-center justify-center rounded-full {iconBgColors[variant]}">
				{#if variant === 'danger'}
					<svg class="h-5 w-5 {iconColors[variant]}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M12 9v4m0 4h.01M3 12a9 9 0 1118 0 9 9 0 01-18 0z" stroke-linecap="round" stroke-linejoin="round" />
					</svg>
				{:else if variant === 'warning'}
					<svg class="h-5 w-5 {iconColors[variant]}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" stroke-linecap="round" stroke-linejoin="round" />
					</svg>
				{:else}
					<svg class="h-5 w-5 {iconColors[variant]}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" stroke-linecap="round" stroke-linejoin="round" />
					</svg>
				{/if}
			</div>
		</div>
		<div class="flex-1">
			<p class="text-sm text-zinc-400">{message}</p>
		</div>
	</div>
	<div class="mt-6 flex justify-end gap-3">
		<Button variant="ghost" onclick={handleCancel}>{cancelText}</Button>
		{#if variant === 'danger'}
			<Button variant="destructive" onclick={handleConfirm}>{confirmText}</Button>
		{:else}
			<Button onclick={handleConfirm}>{confirmText}</Button>
		{/if}
	</div>
</Modal>
