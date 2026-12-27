<script lang="ts">
	// Page to try the voice on any text, and see where and how fast it runs.
	import { playerLog } from '#lib/player-log.svelte.js';
	import Speak from '#lib/Speak.svelte';
	import { forSpeech } from '#lib/speech.js';
	import { loadVoice, loadWavEncoder } from '#lib/voice.js';

	let text = $state(
		'Il deploy del nuovo framework di machine learning è andato a buon fine. ' +
			'Il team ha usato Kubernetes e una pipeline di CI/CD su GitHub Actions.'
	);
	let info = $state('');
	let measuring = $state(false);
	let wav = $state<string>();
	let copied = $state(false);

	async function copyLog() {
		await navigator.clipboard.writeText(playerLog.text());
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}

	async function measure() {
		measuring = true;
		info = 'Misuro…';
		try {
			const tts = await loadVoice();
			const start = performance.now();
			const pcm = await tts.synth(forSpeech(text));
			const encodeWav = await loadWavEncoder();
			if (wav) URL.revokeObjectURL(wav);
			wav = URL.createObjectURL(encodeWav(pcm, tts.sampleRate));
			const seconds = (performance.now() - start) / 1000;
			const audio = pcm.length / tts.sampleRate;
			info =
				`${tts.device} (${tts.deviceReason}), ${tts.threads} thread (${tts.threadsReason}). ` +
				`${audio.toFixed(1)} s di audio in ${seconds.toFixed(1)} s: ${(audio / seconds).toFixed(1)}× il tempo reale.`;
		} catch (error) {
			info = `Errore: ${error instanceof Error ? error.message : error}`;
		} finally {
			measuring = false;
		}
	}
</script>

<svelte:head><title>Voce · Metafeed</title></svelte:head>

<h1 class="page-title">Prova la voce</h1>
<textarea bind:value={text} rows="6"></textarea>
<div class="row">
	<Speak {text} title="Prova voce" />
	<button onclick={measure} disabled={measuring}>Misura velocità</button>
	{#if wav}<a class="button" href={wav} download="voce.wav">Scarica WAV</a>{/if}
</div>
{#if info}<p class="muted">{info}</p>{/if}
{#if wav}
	<!-- One whole file, as a music app plays it: to try with the screen off
	     against the player, which plays the text in pieces. -->
	<audio class="whole" controls src={wav}></audio>
{/if}

<section class="log">
	<div class="head">
		<h2 class="label">Registro del lettore</h2>
		<button class="small" onclick={copyLog} disabled={!playerLog.entries.length}>{copied ? 'Copiato' : 'Copia'}</button>
		<button class="small" onclick={() => playerLog.clear()} disabled={!playerLog.entries.length}>Svuota</button>
	</div>
	<p class="muted">
		Cosa fa il lettore, con l'ora: per capire dove si ferma a schermo spento. "[nascosta]": la pagina non era
		visibile.
	</p>
	{#if playerLog.entries.length}
		<pre>{playerLog.text()}</pre>
	{:else}
		<p class="muted">Vuoto: ascolta qualcosa e torna qui.</p>
	{/if}
</section>

<style>
	textarea {
		width: 100%;
	}

	.whole {
		width: 100%;
	}

	.log {
		margin-top: 2rem;
	}

	.log .head {
		display: flex;
		gap: 0.4rem;
		align-items: center;
	}

	.log h2 {
		margin: 0 auto 0 0;
	}

	pre {
		overflow-x: auto;
		padding: 0.75rem;
		border-radius: 8px;
		background: var(--surface);
		font-size: 0.75rem;
		line-height: 1.5;
		white-space: pre-wrap;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0.6rem 0;
	}
</style>
