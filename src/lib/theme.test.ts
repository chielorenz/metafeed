import { afterEach, expect, test, vi } from 'vitest';
import { theme } from './theme.svelte.js';

afterEach(() => vi.unstubAllGlobals());

test.each([true, false])('theme toggles away from and back to the system preference (%s)', (dark) => {
	const dataset: { theme?: string } = {};
	const localStorage = { setItem: vi.fn(), removeItem: vi.fn() };
	vi.stubGlobal('document', { documentElement: { dataset } });
	vi.stubGlobal('matchMedia', () => ({ matches: dark }));
	vi.stubGlobal('localStorage', localStorage);

	theme.sync();
	expect(theme.dark).toBe(dark);
	theme.toggle();
	expect(theme.dark).toBe(!dark);
	expect(dataset.theme).toBe(dark ? 'light' : 'dark');
	expect(localStorage.setItem).toHaveBeenCalledWith('metafeed.theme', dataset.theme);
	theme.toggle();
	expect(theme.dark).toBe(dark);
	expect(dataset.theme).toBeUndefined();
	expect(localStorage.removeItem).toHaveBeenCalledWith('metafeed.theme');
});
