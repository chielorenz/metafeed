// Light / dark theme. "system" follows the device; a choice is remembered in
// localStorage and applied before the page paints (see app.html).
type ThemeChoice = 'system' | 'light' | 'dark';

const KEY = 'metafeed.theme';

class Theme {
	/** Whether the page is dark now, whatever the reason. */
	dark = $state(false);

	/** Reads the current state; call it in the browser (from an effect). */
	sync() {
		const set = document.documentElement.dataset.theme;
		this.dark = set ? set === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
	}

	toggle() {
		const target = this.dark ? 'light' : 'dark';
		const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
		this.#set(target === system ? 'system' : target);
	}

	#set(choice: ThemeChoice) {
		const root = document.documentElement;
		if (choice === 'system') delete root.dataset.theme;
		else root.dataset.theme = choice;
		try {
			if (choice === 'system') localStorage.removeItem(KEY);
			else localStorage.setItem(KEY, choice);
		} catch {
			// private mode: the choice lasts until reload
		}
		this.sync();
	}
}

export const theme = new Theme();
