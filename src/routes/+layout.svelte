<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import Icon from '#lib/Icon.svelte';
	import PlayerBar from '#lib/PlayerBar.svelte';
	import { player } from '#lib/player.svelte.js';

	let { children } = $props();

	// Sections: in the header on desktop, in a bottom tab bar on mobile.
	const sections = [
		{ href: '/', label: 'Da leggere', icon: 'feed' },
		{ href: '/?status=read', label: 'Letti', icon: 'archive' },
		{ href: '/recap', label: 'Recap', icon: 'recap' }
	] as const;

	function isCurrent(href: string) {
		const { pathname, searchParams } = page.url;
		const read = searchParams.get('status') === 'read';
		if (href === '/') return pathname === '/' && !read;
		if (href === '/?status=read') return pathname === '/' && read;
		return pathname.startsWith(href);
	}

	const current = (href: string) => (isCurrent(href) ? 'page' : undefined);

	// Light / dark, remembered; without a choice the system decides.
	let dark = $state(false);
	$effect(() => {
		const theme = document.documentElement.dataset.theme;
		dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
	});

	function toggleTheme() {
		dark = !dark;
		const theme = dark ? 'dark' : 'light';
		document.documentElement.dataset.theme = theme;
		try {
			localStorage.setItem('metafeed.theme', theme);
		} catch {
			// private mode: the choice lasts until reload
		}
	}
</script>

{#if page.url.pathname === '/login'}
	{@render children()}
{:else}
	{#snippet brand()}
		<a class="brand" href="/">
			<span class="logo"><Icon name="rss" size={22} /></span>
			Metafeed
		</a>
	{/snippet}

	<!-- Mobile: brand and tools on top, sections in a bottom tab bar. -->
	<header>
		{@render brand()}
		<div class="tools">
			<button class="icon-button" onclick={toggleTheme} title={dark ? 'Tema chiaro' : 'Tema scuro'}>
				<Icon name={dark ? 'sun' : 'moon'} size={20} />
			</button>
			<a class="icon-button" href="/settings" title="Impostazioni" aria-current={current('/settings')}>
				<Icon name="settings" size={20} />
			</a>
		</div>
	</header>

	<!-- Desktop: everything in a sidebar on the left. -->
	<aside class="sidebar">
		{@render brand()}
		<nav aria-label="Sezioni">
			{#each sections as section (section.href)}
				<a href={section.href} aria-current={current(section.href)}>
					<Icon name={section.icon} size={20} />
					{section.label}
				</a>
			{/each}
		</nav>
		<div class="bottom">
			<a href="/settings" aria-current={current('/settings')}>
				<Icon name="settings" size={20} />
				Impostazioni
			</a>
			<button onclick={toggleTheme}>
				<Icon name={dark ? 'sun' : 'moon'} size={20} />
				{dark ? 'Tema chiaro' : 'Tema scuro'}
			</button>
		</div>
	</aside>

	<main class={{ listening: player.active }}>
		{@render children()}
	</main>
	<PlayerBar />
	<nav class="tabbar" aria-label="Sezioni">
		{#each sections as section (section.href)}
			<a href={section.href} aria-current={current(section.href)}>
				<Icon name={section.icon} size={20} />
				{section.label}
			</a>
		{/each}
	</nav>
{/if}

<style>
	header,
	main {
		max-width: 720px;
		margin: 0 auto;
		padding: 0 1.25rem;
	}

	header {
		display: flex;
		align-items: center;
		padding-block: 1.25rem 0.5rem;
	}

	.brand {
		display: flex;
		gap: 0.6rem;
		align-items: center;
		color: var(--fg);
		font-size: 1.4rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		text-decoration: none;
	}

	.logo {
		display: grid;
		color: var(--accent);
	}

	.tools {
		display: flex;
		gap: 0.25rem;
		align-items: center;
		margin-left: auto;
	}

	.tools a[aria-current='page'] {
		color: var(--accent);
	}

	main {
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
		gap: 0.2rem;
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 500;
		text-decoration: none;
	}

	.tabbar a[aria-current='page'] {
		color: var(--accent);
		font-weight: 600;
	}

	.sidebar {
		position: fixed;
		inset: 0 auto 0 0;
		display: none;
		flex-direction: column;
		width: var(--sidebar);
		padding: 1.5rem 0.75rem 1rem;
		border-right: 1px solid var(--border);
		background: var(--surface);
		z-index: 10;
	}

	.sidebar .brand {
		margin: 0 0.75rem 1.75rem;
	}

	.sidebar nav,
	.bottom {
		display: grid;
		gap: 0.15rem;
	}

	.bottom {
		margin-top: auto;
	}

	.sidebar nav a,
	.bottom a,
	.bottom button {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		padding: 0.55rem 0.75rem;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--muted);
		font-size: 0.95rem;
		font-weight: 500;
		text-align: left;
		text-decoration: none;
	}

	.sidebar nav a:hover,
	.bottom a:hover,
	.bottom button:hover {
		background: var(--bg);
		color: var(--fg);
	}

	.sidebar a[aria-current='page'] {
		background: var(--accent-soft);
		color: var(--accent);
		font-weight: 600;
	}

	/* Desktop: the sidebar replaces the header and the tab bar. */
	@media (min-width: 900px) {
		.sidebar {
			display: flex;
		}

		header,
		.tabbar {
			display: none;
		}

		main {
			margin-left: max(var(--sidebar), calc(var(--sidebar) + (100vw - var(--sidebar) - 720px) / 2));
			padding-top: 1.25rem;
		}
	}
</style>
