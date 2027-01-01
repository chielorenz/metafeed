<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import '../app.css';
	import { untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import BrandMark from '#lib/BrandMark.svelte';
	import Icon from '#lib/Icon.svelte';
	import { help } from '#lib/help.svelte.js';
	import PlayerBar from '#lib/PlayerBar.svelte';
	import type { QueueEntry } from '#lib/articles.js';
	import { player } from '#lib/player.svelte.js';
	import QueuePanel from '#lib/QueuePanel.svelte';
	import { queue } from '#lib/queue.svelte.js';
	import { pollWhileVisible } from '#lib/poll.js';
	import ShortcutsHelp from '#lib/ShortcutsHelp.svelte';
	import { theme } from '#lib/theme.svelte.js';

	let { data, children } = $props();
	let playerHeight = $state(0);
	let queuePanel: QueuePanel | undefined = $state();
	let queueOpen = $state(false);
	const openQueue = () => { void queuePanel?.open(); };
	const toggleQueue = () => queueOpen ? queuePanel?.close() : openQueue();
	beforeNavigate(() => queuePanel?.close(false));

	// The player plays the listening queue (kept on the server): the browser's
	// copy starts from the layout data and follows every change.
	player.use(() => queue.entries.map((entry) => ({ track: queue.track(entry), listened: player.isListened(entry.key) })));
	$effect.pre(() => queue.seed(data.queue));
	$effect(() => {
		void queue.entries;
		untrack(() => player.playlistChanged());
	});
	$effect(() => {
		if (page.url.pathname !== '/login') return pollWhileVisible(8000, (signal) => queue.load(signal));
	});
	let entries = $derived(queue.view(data.queue as QueueEntry[]));

	// Sections: in the header on desktop, in a bottom tab bar on mobile.
	// The archive is a secondary view inside the inbox.
	const sections = [
		{ href: '/', label: m.feed.inbox, icon: 'feed' },
		{ href: '/recap', label: m.nav.recap, icon: 'recap' }
	] as const;

	function isCurrent(href: string) {
		const { pathname } = page.url;
		return href === '/' ? pathname === '/' : pathname.startsWith(href);
	}

	const current = (href: string) => (isCurrent(href) ? 'page' : undefined);

	// The theme as set before the page painted, and the system's changes.
	$effect(() => {
		theme.sync();
		const system = matchMedia('(prefers-color-scheme: dark)');
		const onchange = () => theme.sync();
		system.addEventListener('change', onchange);
		return () => system.removeEventListener('change', onchange);
	});
</script>

{#if page.url.pathname === '/login'}
	{@render children()}
{:else}

	<header>
		<a class="logo" href="/" aria-label="Metafeed"><BrandMark detailed /></a>
		<div class="sections">
			{#each sections as section (section.href)}
				{#if isCurrent(section.href)}
					<h1>{section.label}</h1>
				{:else}
					<a href={section.href}>{section.label}</a>
				{/if}
			{/each}
		</div>
		<div class="tools">
			<!-- The shortcuts are the list's, and only for a keyboard. -->
			{#if page.url.pathname === '/'}
				<button class="icon-button help" onclick={() => (help.open = true)} title={m.nav.shortcuts}>?</button>
			{/if}
			<button
				class="icon-button theme-toggle"
				role="switch"
				aria-label={m.nav.darkTheme}
				aria-checked={theme.dark}
				title={theme.dark ? m.nav.toLight : m.nav.toDark}
				onclick={() => theme.toggle()}
			>
				<!-- Both in the markup: CSS shows the right one from the first paint, before hydration. -->
				<span class="when-light"><Icon name="sun" /></span>
				<span class="when-dark"><Icon name="moon" /></span>
			</button>
			<a
				class="icon-button"
				href="/settings"
				aria-label={m.nav.settings}
				title={m.nav.settings}
				aria-current={current('/settings')}
			><Icon name="settings" /></a>
		</div>
	</header>

	<main inert={queueOpen} style:--player-height={`${playerHeight}px`}>
		{@render children()}
	</main>
	{#if queueOpen}
		<button class="queue-backdrop" tabindex="-1" aria-label={m.player.closeQueue}
			onwheel={(event) => event.preventDefault()} onmousedown={(event) => event.preventDefault()} onclick={() => queuePanel?.close()}></button>
	{/if}
	<div class="bottom-dock">
		<QueuePanel {entries} bind:this={queuePanel} bind:opened={queueOpen} />
		<PlayerBar bind:height={playerHeight} {queueOpen} {toggleQueue} />
		<nav class="tabbar" aria-label={m.nav.sections}>
			{#each sections as section (section.icon)}
				<a href={section.href} aria-current={current(section.href)}>
					<span class="tab-icon"><Icon name={section.icon} size={18} /></span>
					{section.label}
				</a>
			{/each}
		</nav>
	</div>

	{#if help.open}
		<ShortcutsHelp onclose={() => (help.open = false)} />
	{/if}
{/if}

<style>
	header,
	main {
		max-width: var(--content-width);
		margin: 0 auto;
		padding-inline: var(--content-inset);
	}

	header {
		display: flex;
		gap: clamp(0.5rem, 3vw, 1.5rem);
		align-items: center;
		/* The space under it is the same on every page: pages start with no
		   margin on top. */
		padding-block: calc(env(safe-area-inset-top) + 0.5rem) 1rem;
	}

	.theme-toggle span {
		display: contents;
	}

	.theme-toggle .when-dark,
	:global(:root[data-theme='dark']) .theme-toggle .when-light {
		display: none;
	}

	:global(:root[data-theme='dark']) .theme-toggle .when-dark {
		display: contents;
	}

	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme])) .theme-toggle .when-light {
			display: none;
		}

		:global(:root:not([data-theme])) .theme-toggle .when-dark {
			display: contents;
		}
	}

	.logo {
		/* The section names are sized to match it (about 1.5 times their font size). */
		--brand-mark-size: 1.5rem;
		display: grid;
		flex-shrink: 0;
	}

	.sections {
		display: flex;
		gap: 1.5rem;
		align-items: center;
		min-width: 0;
	}

	/* Centered on the capitals, not the whole line box: in line with the fox. */
	.sections h1,
	.sections a {
		text-box: trim-both cap alphabetic;
	}

	.sections h1 {
		margin: 0;
		font-size: var(--text-xl);
		font-weight: 600;
		letter-spacing: -0.02em;
	}

	.sections a {
		display: none;
		color: var(--muted);
		font-size: var(--text-sm);
		font-weight: 500;
		text-decoration: none;
	}

	.sections a:hover {
		color: var(--fg);
	}

	.tools {
		display: flex;
		gap: 0.25rem;
		align-items: center;
		margin-left: auto;
		margin-right: var(--edge);
	}

	.help {
		display: none;
	}

	@media (min-width: 900px) and (hover: hover) {
		.help {
			display: inline-grid;
		}
	}

	main {
		padding-bottom: calc(var(--tabbar) + var(--player-height) + 3rem);
	}

	.queue-backdrop {
		position: fixed;
		inset: 0;
		z-index: 9;
		border: 0;
		border-radius: 0;
		background: rgb(0 0 0 / 0.32);
		touch-action: none;
		/* Together with the queue's slide-in (same length and easing). */
		animation: fade-in 200ms ease-out;
	}

	@keyframes fade-in {
		from { opacity: 0; }
	}

	@media (prefers-reduced-motion: reduce) {
		.queue-backdrop { animation: none; }
	}

	.bottom-dock {
		position: fixed;
		inset: auto 0 0;
		z-index: 10;
		display: flex;
		flex-direction: column;
		min-width: 0;
		/* Full width, but only its parts take clicks: beside the queue (narrower
		   than the page on desktop) a click reaches the backdrop and closes it. */
		pointer-events: none;
	}

	.bottom-dock > :global(*) {
		pointer-events: auto;
	}

	.tabbar {
		position: relative;
		z-index: 1;
		display: flex;
		justify-content: space-around;
		height: var(--tabbar);
		padding-bottom: env(safe-area-inset-bottom);
		border-top: 1px solid var(--border);
		background: var(--surface);
	}

	.tabbar a {
		display: flex;
		flex: 1;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		gap: 0.1rem;
		color: var(--muted);
		font-size: var(--text-2xs);
		font-weight: 500;
		text-decoration: none;
	}

	.tabbar a[aria-current='page'] {
		color: var(--accent);
	}

	/* Desktop: the sections sit in the header. */
	@media (min-width: 900px) {
		header {
			padding-block: 1.25rem 1.5rem;
		}


		/* Several in a row, like .ghost buttons: one weight for all (so nothing
		   moves from page to page), the grey background only on hover; the
		   current one is told by its darker text. */
		.sections {
			gap: 0.25rem;
		}

		.sections a,
		.sections h1 {
			display: flex;
			align-items: center;
			height: 2.25rem;
			padding: 0 0.75rem;
			border-radius: 8px;
			text-box: none;
			font-size: var(--text-sm);
			font-weight: 500;
			letter-spacing: -0.01em;
		}

		.sections h1 {
			color: var(--fg);
		}

		.sections a:hover {
			background: var(--hover);
		}

		.tabbar {
			display: none;
		}
	}

	.tab-icon {
		display: inline-flex;
	}
</style>
