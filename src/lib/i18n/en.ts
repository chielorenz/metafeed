// English. To add a language, copy this file, translate it and register it in
// languages.ts (see "Adding a language" in the README).
import { count } from '../text.js';

export const en = {
	// --- The language itself -------------------------------------------------
	// Its name in English: the prompts ask the LLM to write in it.
	name: 'English',
	// Dates and numbers (Intl): en-GB has 24-hour times and day-month dates.
	locale: 'en-GB',
	// The default Phonon voice (VOICE_MODEL and VOICE_URL override it). The
	// language code of this file is also the one phonon-tts reads with.
	voice: { model: 'gradium/phonon-31m-en', url: '' },
	// The voice splits sentences on every full stop, so "1.0" is read "1 point 0".
	point: 'point',
	// Before the summary's takeaway, when read aloud.
	takeaway: 'In short',
	// Examples of foreign words respelled the way a speaker of this language
	// says them, for the summaries the voice reads (empty: none).
	respelling: '',

	dates: {
		now: 'now',
		yesterday: 'yesterday',
		at: (time: string) => `at ${time}`,
		dayAt: (day: string, time: string) => `${day} at ${time}`
	},

	nav: {
		feed: 'Feed',
		recap: 'Recap',
		settings: 'Settings',
		sections: 'Sections',
		shortcuts: 'Shortcuts (?)',
		darkTheme: 'Dark theme',
		toLight: 'Switch to the light theme',
		toDark: 'Switch to the dark theme'
	},

	shortcuts: {
		title: 'Shortcuts',
		label: 'Keyboard shortcuts',
		enter: 'Enter',
		keys: {
			move: 'next / previous article',
			open: 'open the discussion (or the original)',
			page: "open the article's page (its summary)",
			archive: 'archive / move back to the list',
			summarize: 'summarize',
			undo: 'undo the last one (again: the one before)',
			search: 'search',
			refresh: 'refresh the feeds',
			help: 'show this help'
		}
	},

	login: {
		token: 'Access token',
		submit: 'Log in',
		tooMany: 'Too many attempts, try again in a minute.',
		invalid: 'Invalid token.'
	},

	card: {
		archive: 'Archive',
		unarchive: 'Move back to the list',
		summarize: 'Summarize',
		summaryRequested: 'Summary already requested',
		summaryPending: 'Summary in progress…',
		summaryDone: 'Read the summary',
		summaryFailed: 'Summary failed',
		onlySource: 'Only this source',
		pause: 'Pause',
		listenSummary: 'Listen to the summary',
		dequeue: 'Remove from the queue',
		listenLater: 'Listen later (add to queue)',
		showLess: 'Show less',
		showAll: 'Show all',
		openInApp: 'Open in Metafeed',
		discussion: 'Open the discussion',
		comments: 'Comments',
		original: 'Original',
		openOriginal: 'Open the original',
		share: "Share (copy the page's link)",
		copied: 'Link copied'
	},

	feed: {
		inbox: 'Inbox',
		archived: 'Archived',
		status: 'Status',
		clearFilters: 'Clear the filters',
		filter: 'Search and filter (/)',
		search: 'Search',
		source: 'Source',
		allSources: 'All sources',
		summariesReady: (n: number) => count(n, 'summary ready', 'summaries ready'),
		adding: 'Adding…',
		addToQueue: 'Add to queue',
		noSources: 'No sources yet.',
		addFeed: 'Add a feed',
		toStart: 'to start.',
		noResults: 'No articles found.',
		emptyInbox: 'Empty list: you archived everything.',
		emptyArchive: 'No archived articles.',
		movedOut: (n: number) => count(n, 'archived', 'archived'),
		movedBack: (n: number) => count(n, 'moved back to the list', 'moved back to the list'),
		archivedOne: 'Archived',
		movedBackOne: 'Moved back to the list',
		showThem: 'Show them',
		groupThem: 'Group them',
		undo: 'Undo',
		undoLast: 'Undo the last one',
		loading: 'Loading…',
		loadMore: 'Load more',
		queueFailed: 'Could not add the summaries to the queue, try again.',
		saveFailed: 'Saving failed, try again.',
		summaryFailed: 'Requesting the summary failed, try again.',
		loadFailed: 'Loading failed, try again.',
		refreshFailed: 'Refreshing failed, try again.'
	},

	article: {
		inProgress: 'Summary in progress…',
		retry: 'Try again',
		summary: 'Summary',
		redo: 'Redo the summary',
		keyIdeas: 'Key ideas',
		takeaway: 'Takeaway',
		failed: 'Summary failed',
		notFound: 'Article not found',
		invalidStatus: 'Invalid status',
		noSummary: 'No summary'
	},

	recap: {
		intro: 'A summary of the articles you have yet to read.',
		prepare: 'Prepare the recap',
		preparing: (n: number) => `Preparing the recap of ${count(n, 'article', 'articles')} to read…`,
		refresh: 'Refresh the recap',
		refreshing: 'Refreshing the recap…',
		failed: (error: string) => `Refresh failed: ${error}`,
		text: 'Recap text',
		updated: (time: string) => `Updated ${time}`,
		picks: "Don't miss",
		changeFailed: 'The change failed, try again.',
		// Written by the server when there is nothing to summarize.
		empty: 'Nothing to read: you are all caught up.'
	},

	player: {
		listen: 'Listen',
		listening: 'Listening',
		pause: 'Pause',
		resume: 'Resume',
		listenLater: 'Listen later',
		addToQueue: 'Add to queue',
		queued: 'Queued',
		dequeue: 'Remove from the queue',
		player: 'Player',
		queueLabel: 'Listening queue',
		queue: 'Queue',
		clear: 'Stop and clear the queue',
		openTrack: "Open the track's page",
		openQueue: 'Show the queue',
		closeQueue: 'Close the queue',
		previous: 'Previous',
		fromStart: 'From the start',
		next: 'Next',
		drag: 'Drag to move (or ↑ ↓)',
		playNow: 'Play now',
		remove: 'Remove',
		preparingText: 'Preparing the text…',
		preparingVoice: 'Preparing the voice…',
		downloading: (percent: number) => `Downloading the voice… ${percent}%`,
		failed: (error: string) => `Reading failed: ${error}`,
		stillWriting: 'The summary is still being written',
		unavailable: 'Summary not available',
		noVoice: 'The voice model is not available on the server yet'
	},

	settings: {
		title: 'Settings',
		sources: 'Sources',
		refreshAll: 'Refresh all',
		feedAddress: 'Feed address',
		feedPlaceholder: 'Address of an RSS or Atom feed',
		add: 'Add',
		articles: (n: number) => count(n, 'article', 'articles'),
		paused: 'paused',
		updated: (ago: string) => `updated ${ago}`,
		neverUpdated: 'never updated',
		lastFailed: 'Last update failed',
		pause: 'Pause',
		resume: 'Resume',
		confirmDelete: 'Delete the feed and all its articles?',
		delete: 'Delete',
		noFeeds: 'No feeds yet: add one by its address.',
		mcpHint: 'Add this address as an MCP server (connector) in your assistant.',
		copy: 'Copy',
		copied: 'Copied',
		localOnly: 'This address is reachable only from this device.',
		connected: (ago: string) => `connected ${ago}`,
		used: (ago: string) => `used ${ago}`,
		confirmDisconnect: (name: string) => `Disconnect ${name} from Metafeed?`,
		disconnect: 'Disconnect',
		disconnectName: (name: string) => `Disconnect ${name}`,
		statistics: 'Statistics',
		statsHint: 'Reading, archive and AI usage.',
		openStats: 'Open the statistics',
		account: 'Account',
		logout: 'Log out',
		duplicate: 'This feed is already there.',
		invalidUrl: 'Invalid URL.',
		httpOnly: 'The URL must start with http:// or https://.'
	},

	stats: {
		title: 'Statistics',
		back: '← Settings',
		reading: 'Reading',
		summaries: 'Summaries',
		recap: 'Recap',
		toRead: 'To read',
		archived: 'Archived',
		archivedTotal: 'Archived over time',
		totalNote: (date: string) =>
			`The total over time includes the archive as of ${date} and the first archiving of each article since.`,
		stored: 'Articles stored',
		inList: 'In the list',
		read: 'Read',
		summarized: 'With a summary',
		usage: 'AI usage',
		period: 'Period of AI usage',
		allTime: 'All time',
		last30: 'Last 30 days',
		measure: 'Measure',
		answers: 'Answers counted',
		tokens: 'Total tokens',
		input: 'Input',
		cached: 'Of which cached',
		output: 'Output',
		estimate: 'Estimate at API prices',
		noUsage: 'No usage recorded in this period.',
		recapSince: (date: string) => `The recap history starts on ${date}.`,
		olderSummaries: 'Older summaries with usage data appear only in “All time”.',
		estimateNote: 'The estimate includes only the answers whose provider reports an API price.',
		sources: 'Sources',
		source: 'Source',
		articles: 'Articles',
		paused: 'Paused',
		noSources: 'No sources configured.'
	},

	oauth: {
		title: 'Connect an assistant',
		invalid: 'Invalid connection',
		retry: 'Try again from the assistant.',
		connect: 'Connect',
		toMetafeed: 'to Metafeed?',
		explain:
			'It will be able to read your feeds, articles, summaries and recaps, ask for new summaries and archive articles. You can disconnect it at any time from the Settings.',
		back: 'You will go back to',
		deny: 'Deny',
		allow: 'Allow',
		assistant: 'Assistant',
		unknownClient: 'Unknown assistant: connect it again from the assistant.',
		badRedirect: 'Return address not registered.',
		unsupported: 'Unsupported request.',
		noPkce: 'PKCE (S256) is missing.'
	},

	errors: {
		feedTooLarge: 'Feed too large',
		notAFeed: 'The content is not an RSS or Atom feed.',
		untitled: '(untitled)'
	}
};

export type Messages = typeof en;
