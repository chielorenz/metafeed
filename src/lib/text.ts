// Small text helpers for the UI (Italian).

/** "1 articolo", "3 articoli". */
export function count(n: number, one: string, many: string) {
	return `${n} ${n === 1 ? one : many}`;
}
