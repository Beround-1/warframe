import { DAY } from '../src/utils/tenno.ts';

// Respect both HTTP-date and delay-seconds. A forbidden response stops market
// requests for a day even if the vendor did not specify a retry time.
export function marketPause(status: number, retry: string | null, now: number) {
	if (status !== 429 && status !== 403) return 0;
	const min = now + (status === 403 ? DAY : 300_000);
	const limit = retry && /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry ?? '');
	return Number.isFinite(limit) ? Math.max(min, limit) : min;
}
