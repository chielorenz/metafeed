<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import Icon from '#lib/Icon.svelte';
	import { help } from '#lib/help.svelte.js';
	import PlayerBar from '#lib/PlayerBar.svelte';
	import { player } from '#lib/player.svelte.js';
	import ShortcutsHelp from '#lib/ShortcutsHelp.svelte';
	import { theme } from '#lib/theme.svelte.js';

	let { children } = $props();

	// Sections: in the header on desktop, in a bottom tab bar on mobile.
	// "In arrivo" and "Archiviati" are tabs inside the feed.
	const sections = [
		{ href: '/', label: 'Feed', icon: 'feed' },
		{ href: '/recap', label: 'Recap', icon: 'recap' },
		{ href: '/settings', label: 'Impostazioni', icon: 'settings' }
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

	<!-- Desktop only: logo and sections on the left, help and theme on the right.
	     On mobile the sections are in the tab bar and the theme in Impostazioni. -->
	<header>
		<a class="logo" href="/" title="Metafeed"><Icon name="rss" size={22} /></a>
		<!-- Desktop: text only; the current one is brighter and bolder. -->
		<nav class="sections" aria-label="Sezioni">
			{#each sections as section (section.href)}
				<a href={section.href} aria-current={current(section.href)}>{section.label}</a>
			{/each}
		</nav>
		<div class="tools">
			<!-- The shortcuts are the list's, and only for a keyboard. -->
			{#if page.url.pathname === '/'}
				<button class="icon-button help" onclick={() => (help.open = true)} title="Scorciatoie (?)">?</button>
			{/if}
			<button class="icon-button" onclick={() => theme.toggle()} title={theme.dark ? 'Tema chiaro' : 'Tema scuro'}>
				<Icon name={theme.dark ? 'sun' : 'moon'} size={18} />
			</button>
		</div>
	</header>

	<main class={{ listening: player.visible }}>
		{@render children()}
	</main>
	<PlayerBar />
	<!-- Mobile: the sections at the bottom, within reach of the thumb. -->
	<nav class="tabbar" aria-label="Sezioni">
		{#each sections as section (section.href)}
			<a href={section.href} aria-current={current(section.href)}>
				<Icon name={section.icon} size={18} />
				{section.label}
			</a>
		{/each}
	</nav>

	{#if help.open}
		<ShortcutsHelp onclose={() => (help.open = false)} />
	{/if}
{/if}

<style>
	header,
	main {
		max-width: 720px;
		margin: 0 auto;
		padding: 0 1.25rem;
	}

	header {
		display: none;
		gap: 1.5rem;
		align-items: center;
		padding-block: 1.25rem 0.5rem;
	}

	.logo {
		display: grid;
		color: var(--accent);
	}

	.sections {
		display: none;
		gap: 1.5rem;
	}

	.sections a {
		color: var(--muted);
		font-size: 0.95rem;
		font-weight: 500;
		text-decoration: none;
	}

	.sections a:hover,
	.sections a[aria-current='page'] {
		color: var(--fg);
	}

	.sections a[aria-current='page'] {
		font-weight: 600;
	}

	.tools {
		display: flex;
		gap: 0.25rem;
		align-items: center;
		margin-left: auto;
		margin-right: var(--edge);
	}

	.help {
		font-weight: 600;
	}

	/* The keyboard help is useless on touch screens. */
	@media (hover: none) {
		.help {
			display: none;
		}
	}

	/* Mobile: no header, the page starts at the top (below the status bar of
	   the installed app, when it draws under it). */
	main {
		padding-top: env(safe-area-inset-top);
		padding-bottom: calc(var(--tabbar) + 3rem);
	}

	main.listening {
		padding-bottom: calc(var(--tabbar) + 6rem);
	}

	.tabbar {
		position: fixed;
		inset: auto 0 0;
		display: flex;
		justify-content: space-around;
		height: var(--tabbar);
		padding-bottom: env(safe-area-inset-bottom);
		border-top: 1px solid var(--border);
		background: var(--surface);
		z-index: 10;
	}

	.tabbar a {
		display: flex;
		flex: 1;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		gap: 0.1rem;
		color: var(--muted);
		font-size: 0.7rem;
		font-weight: 500;
		text-decoration: none;
	}

	.tabbar a[aria-current='page'] {
		color: var(--accent);
		font-weight: 600;
	}

	/* Desktop: the header, with the sections, instead of the tab bar. */
	@media (min-width: 900px) {
		header,
		.sections {
			display: flex;
		}

		.tabbar {
			display: none;
		}

		main {
			padding-top: 0;
		}
	}
</style>
