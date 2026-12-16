import { setTimeout as wait } from 'node:timers/promises';
import { marketPause } from './limits.ts';

export type Pause = { until: number; status: number };
export function marketGate(initial: Pause | undefined, save: (pause: Pause) => Promise<void>) {
	let pause = initial;
	let next = 0;
	let turn = Promise.resolve();
	function current() {
		return pause && pause.until > Date.now() ? pause : undefined;
	}
	function reserve() {
		const slot = turn.then(async () => {
			if (current()) throw Error('Access limited');
			await wait(Math.max(0, next - Date.now()));
			if (current()) throw Error('Access limited');
			next = Date.now() + 750;
		});
		turn = slot.catch(() => {});
		return slot;
	}
	async function block(status: number, retry: string | null) {
		const until = marketPause(status, retry, Date.now());
		if (!until || until <= (current()?.until ?? 0)) return;
		pause = { status, until };
		await save(pause);
	}
	return { current, reserve, block };
}
