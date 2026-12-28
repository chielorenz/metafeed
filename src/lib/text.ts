// Small text helpers for the UI.

/** "1 article", "3 articles". */
export function count(n: number, one: string, many: string) {
	return `${n} ${n === 1 ? one : many}`;
}
