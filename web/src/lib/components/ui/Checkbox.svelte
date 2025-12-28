<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	interface CheckboxProps {
		checked?: boolean;
		indeterminate?: boolean;
		size?: 'sm' | 'md';
		class?: string;
	}

	type Props = CheckboxProps & Omit<HTMLInputAttributes, 'class' | 'type' | 'size'>;

	let {
		checked = $bindable(false),
		indeterminate = false,
		size = 'md',
		class: className = '',
		...restProps
	}: Props = $props();

	let inputRef: HTMLInputElement;

	$effect(() => {
		if (inputRef) {
			inputRef.indeterminate = indeterminate;
		}
	});

	const sizeClasses = {
		sm: 'h-3.5 w-3.5',
		md: 'h-4 w-4'
	};
</script>

<input
	bind:this={inputRef}
	bind:checked
	type="checkbox"
	class="checkbox {sizeClasses[size]} {className}"
	{...restProps}
/>

<style>
	.checkbox {
		appearance: none;
		border: 1.5px solid rgb(113 113 122); /* zinc-500 */
		border-radius: 4px;
		background-color: transparent;
		cursor: pointer;
		transition: all 0.15s ease;
		position: relative;
		flex-shrink: 0;
	}

	.checkbox:hover {
		border-color: rgb(161 161 170); /* zinc-400 */
		background-color: rgba(255, 255, 255, 0.05);
	}

	.checkbox:focus {
		outline: none;
		border-color: rgb(251 146 60); /* orange-400 */
		box-shadow: 0 0 0 2px rgba(251, 146, 60, 0.2);
	}

	.checkbox:checked {
		background-color: rgb(251 146 60); /* primary/orange-400 */
		border-color: rgb(251 146 60);
	}

	.checkbox:checked::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 45%;
		width: 35%;
		height: 60%;
		border: solid rgb(9 9 11); /* zinc-950 */
		border-width: 0 2px 2px 0;
		transform: translate(-50%, -50%) rotate(45deg);
	}

	.checkbox:indeterminate {
		background-color: rgb(251 146 60);
		border-color: rgb(251 146 60);
	}

	.checkbox:indeterminate::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		width: 55%;
		height: 2px;
		background-color: rgb(9 9 11);
		transform: translate(-50%, -50%);
	}

	.checkbox:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
</style>
