<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import BrandMark from '#lib/BrandMark.svelte';
	import Icon from '#lib/Icon.svelte';
	import { help } from '#lib/help.svelte.js';
	import PlayerBar from '#lib/PlayerBar.svelte';
	import { player } from '#lib/player.svelte.js';
	import ShortcutsHelp from '#lib/ShortcutsHelp.svelte';
	import { theme } from '#lib/theme.svelte.js';

	let { children } = $props();
	let playerHeight = $state(0);

	// Sections: in the header on desktop, in a bottom tab bar on mobile.
	// "In arrivo" and "Archiviati" are tabs inside the feed.
	const sections = [
		{ href: '/', label: 'Feed', icon: 'feed' },
		{ href: '/recap', label: 'Recap', icon: 'recap' }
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
				<button class="icon-button help" onclick={() => (help.open = true)} title="Scorciatoie (?)">?</button>
			{/if}
			<button
				class="icon-button theme-toggle"
				role="switch"
				aria-label="Tema scuro"
				aria-checked={theme.dark}
				title={theme.dark ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
				onclick={() => theme.toggle()}
			>
				<!-- Tutte e due nel markup: il CSS mostra quella giusta già al primo paint, prima dell'idratazione. -->
				<span class="when-light"><Icon name="sun" /></span>
				<span class="when-dark"><Icon name="moon" /></span>
			</button>
			<a
				class="icon-button"
				href="/settings"
				aria-label="Impostazioni"
				title="Impostazioni"
				aria-current={current('/settings')}
			><Icon name="settings" /></a>
		</div>
	</header>

	<main style:--player-height={player.visible ? `${playerHeight}px` : '0px'}>
		{@render children()}
	</main>
	<PlayerBar bind:height={playerHeight} />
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
		max-width: var(--content-width);
		margin: 0 auto;
		padding-inline: var(--content-inset);
	}

	header {
		display: flex;
		gap: clamp(0.5rem, 3vw, 1.5rem);
		align-items: center;
		padding-block: calc(env(safe-area-inset-top) + 0.5rem) 0.75rem;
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
		/* Il testo delle sezioni scala con questo (circa 1,5 volte la dimensione del font). */
		--brand-mark-size: 2rem;
		display: grid;
		flex-shrink: 0;
	}

	.sections {
		display: flex;
		gap: 1.5rem;
		align-items: center;
		min-width: 0;
	}

	/* Centrate sulle maiuscole, non sull'intera line box: così stanno in asse con la volpe. */
	.sections h1,
	.sections a {
		text-box: trim-both cap alphabetic;
	}

	.sections h1 {
		margin: 0;
		font-size: 1.3rem;
		font-weight: 700;
		letter-spacing: -0.02em;
	}

	.sections a {
		display: none;
		color: var(--muted);
		font-size: 0.95rem;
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
		font-weight: 600;
	}

	@media (min-width: 900px) and (hover: hover) {
		.help {
			display: inline-grid;
		}
	}

	main {
		padding-bottom: calc(var(--tabbar) + var(--player-height) + 3rem);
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

	/* Desktop: the sections sit in the header. */
	@media (min-width: 900px) {
		header {
			padding-block: 1.25rem 0.75rem;
		}

		.sections a,
		.sections h1 {
			display: block;
			/* Più voci in fila: più piccole del titolo singolo su mobile. */
			font-size: 1.05rem;
			font-weight: 700;
			letter-spacing: -0.02em;
		}

		.sections h1 {
			color: var(--accent);
		}

		.tabbar {
			display: none;
		}
	}
</style>
