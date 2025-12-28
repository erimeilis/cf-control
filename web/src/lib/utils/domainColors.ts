/**
 * Generate a stable color for a domain name
 * Uses a hash function to ensure the same domain always gets the same color
 */

// Predefined color palette - muted, professional colors that work on dark backgrounds
const colorPalette = [
	{ bg: 'rgba(251, 146, 60, 0.15)', border: 'rgba(251, 146, 60, 0.3)', text: 'rgb(251, 186, 116)' }, // Orange
	{ bg: 'rgba(34, 197, 94, 0.15)', border: 'rgba(34, 197, 94, 0.3)', text: 'rgb(134, 239, 172)' }, // Green
	{ bg: 'rgba(59, 130, 246, 0.15)', border: 'rgba(59, 130, 246, 0.3)', text: 'rgb(147, 197, 253)' }, // Blue
	{ bg: 'rgba(168, 85, 247, 0.15)', border: 'rgba(168, 85, 247, 0.3)', text: 'rgb(216, 180, 254)' }, // Purple
	{ bg: 'rgba(236, 72, 153, 0.15)', border: 'rgba(236, 72, 153, 0.3)', text: 'rgb(249, 168, 212)' }, // Pink
	{ bg: 'rgba(6, 182, 212, 0.15)', border: 'rgba(6, 182, 212, 0.3)', text: 'rgb(103, 232, 249)' }, // Cyan
	{ bg: 'rgba(234, 179, 8, 0.15)', border: 'rgba(234, 179, 8, 0.3)', text: 'rgb(253, 224, 71)' }, // Yellow
	{ bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.3)', text: 'rgb(252, 165, 165)' }, // Red
	{ bg: 'rgba(132, 204, 22, 0.15)', border: 'rgba(132, 204, 22, 0.3)', text: 'rgb(190, 242, 100)' }, // Lime
	{ bg: 'rgba(244, 114, 182, 0.15)', border: 'rgba(244, 114, 182, 0.3)', text: 'rgb(251, 207, 232)' }, // Rose
];

/**
 * Simple hash function for strings
 */
function hashString(str: string): number {
	let hash = 0;
	for (let i = 0; i < str.length; i++) {
		const char = str.charCodeAt(i);
		hash = ((hash << 5) - hash) + char;
		hash = hash & hash; // Convert to 32-bit integer
	}
	return Math.abs(hash);
}

/**
 * Get domain base from full domain name
 * e.g., "www.example.com" -> "example"
 * e.g., "sub.example.co.uk" -> "example"
 */
function getDomainBase(domain: string): string {
	// Remove common prefixes
	let cleaned = domain.replace(/^(www\.|m\.|app\.|api\.|dev\.|staging\.)/, '');

	// Split by dots and get the main domain part
	const parts = cleaned.split('.');

	// Handle common TLDs like .co.uk, .com.au
	if (parts.length >= 3) {
		const lastTwo = parts.slice(-2).join('.');
		if (['co.uk', 'com.au', 'co.nz', 'com.br', 'co.jp'].includes(lastTwo)) {
			return parts[parts.length - 3];
		}
	}

	// Return second-to-last part (main domain name)
	if (parts.length >= 2) {
		return parts[parts.length - 2];
	}

	return parts[0];
}

export interface DomainColor {
	bg: string;
	border: string;
	text: string;
}

/**
 * Get a stable color for a domain name
 * Same domain will always get the same color
 */
export function getDomainColor(domain: string): DomainColor {
	const base = getDomainBase(domain);
	const hash = hashString(base.toLowerCase());
	const index = hash % colorPalette.length;
	return colorPalette[index];
}

/**
 * Get CSS style string for a domain chip
 */
export function getDomainChipStyle(domain: string): string {
	const color = getDomainColor(domain);
	return `background-color: ${color.bg}; border-color: ${color.border}; color: ${color.text}`;
}
