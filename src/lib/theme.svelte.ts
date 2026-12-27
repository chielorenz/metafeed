// Light / dark theme. "system" follows the device; a choice is remembered in
// localStorage and applied before the page paints (see app.html).
export type ThemeChoice = 'system' | 'light' | 'dark';

const KEY = 'metafeed.theme';

class Theme {
	choice = $state<ThemeChoice>('system');
	/** Whether the page is dark now, whatever the reason. */
	dark = $state(false);

	/** Reads the current state; call it in the browser (from an effect). */
	sync() {
		const set = document.documentElement.dataset.theme;
		this.choice = set === 'light' || set === 'dark' ? set : 'system';
		this.dark = set ? set === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
	}

	set(choice: ThemeChoice) {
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

	/** The header button: the opposite of what is shown now. */
	toggle() {
		this.set(this.dark ? 'light' : 'dark');
	}
}

export const theme = new Theme();
