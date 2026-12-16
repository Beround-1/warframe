import { parseBackup, type PersonalBackup } from './desk.ts';
import { frames, restoreKit } from './workbench.ts';

type StorageIO = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// localStorage has no multi-key transaction. Preflight the entire copy and keep
// previous values until the last write succeeds, including deletions of old kits.
export function writeBackup(storage: StorageIO, input: PersonalBackup) {
	const copy = parseBackup(input, (id, raw) => {
		const frame = frames.find((f) => f.id === id);
		return !!frame && !!restoreKit(frame, raw);
	});
	if (!copy) throw Error('Invalid backup');
	const next = new Map<string, string | null>();
	if (copy.kits)
		for (const frame of frames) {
			const raw = copy.kits[frame.id];
			next.set('tenno-kit-v1-' + frame.id, raw ? JSON.stringify(restoreKit(frame, raw)) : null);
		}
	if (copy.farm) next.set('tenno-farm-v1', JSON.stringify(copy.farm));
	if (copy.favorites) next.set('tenno-watch', JSON.stringify(copy.favorites));
	next.set('tenno-desk-v1', JSON.stringify(copy.data));
	const delta = [...next]
		.map(([key, value]) => ({ key, value, previous: storage.getItem(key) }))
		.filter((r) => r.value !== r.previous);
	const write = (key: string, value: string | null) =>
		value === null ? storage.removeItem(key) : storage.setItem(key, value);
	const done: typeof delta = [];
	try {
		for (const row of delta) {
			write(row.key, row.value);
			done.push(row);
		}
	} catch (error) {
		const failures = [];
		for (const row of done.reverse()) {
			try {
				write(row.key, row.previous);
			} catch (e) {
				failures.push(e);
			}
		}
		if (failures.length) throw new AggregateError([error, ...failures], 'Backup rollback failed');
		throw error;
	}
}
