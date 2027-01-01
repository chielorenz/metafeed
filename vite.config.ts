import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			adapter: adapter(),
			// The origin check is done in hooks.server.ts, which lets the OAuth
			// token endpoint receive server-to-server form posts.
			csrf: { trustedOrigins: ['*'] },
			// Vitest and the dev server load different .env files.
			...(mode === 'test' ? { outDir: '.svelte-kit/test' } : {})
		})
	],
	// phonon-tts finds its worker and wasm files next to its modules: don't pre-bundle it.
	optimizeDeps: { exclude: ['phonon-tts'] },
	// Its worker is a module that starts more workers (threads).
	worker: { format: 'es' },
	// Values come from .env.test; each test file gets its own in-memory
	// database (modules are isolated per file).
	test: { include: ['src/**/*.test.ts'], setupFiles: ['src/test-setup.ts'] }
}));
