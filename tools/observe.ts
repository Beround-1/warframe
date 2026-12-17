import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { assess } from '../server/health.ts';

// One finite check. Only the local status endpoint is polled, never a supplier or item endpoint.
const port = Number(process.env.PORT ?? 4521);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');
const folder = join(process.env.TENNO_DATA_DIR || '.tenno', 'checks');
await mkdir(folder, { recursive: true, mode: 0o700 });
const started = Date.now();
const file = join(
	folder,
	'health-' + new Date(started).toISOString().replaceAll(':', '-') + '.jsonl'
);
await writeFile(file, '', { flag: 'wx', mode: 0o600 });
const interval = 5 * 60_000;
const intervals = (24 * 3600_000) / interval;
const start = performance.now();
let failed = 0;
let missed = 0;
const records = [];
for (let slot = 0; slot <= intervals; slot++) {
	const due = start + slot * interval;
	if (performance.now() < due) await wait(Math.ceil(due - performance.now()));
	// Never fill a missed interval with a burst of current readings.
	if (performance.now() - due >= interval) {
		missed++;
		continue;
	}
	const at = Date.now();
	let record;
	try {
		const res = await fetch('http://127.0.0.1:' + port + '/api/tenno/status', {
			signal: AbortSignal.timeout(5000),
			redirect: 'error',
		});
		if (!res.ok) throw Error('HTTP ' + res.status);
		const state = await res.json();
		if (state.version !== 'ev-1' || !state.summary) throw Error('Invalid status');
		const { warnings } = assess(state, at);
		const {
			stateStamp,
			directStamp,
			daily,
			catalog,
			communityAt,
			backupAt,
			tracking,
			books,
			closed,
		} = state;
		const { fresh24h, fresh7d, latestClosedAt, latestBookAt } = state.summary;
		const stamps = {
			world: Math.max(stateStamp ?? 0, directStamp ?? 0),
			daily,
			backupAt,
			latestClosedAt,
			latestBookAt,
		};
		records.push(stamps);
		record = {
			warnings,
			...stamps,
			catalog,
			communityAt,
			tracking,
			books,
			closed,
			fresh24h,
			fresh7d,
		};
	} catch {
		record = { warnings: ['status-unavailable'] };
	}
	if (record.warnings.length) failed++;
	await appendFile(
		file,
		JSON.stringify({ slot, checkedAt: new Date(at).toISOString(), ...record }) + '\n'
	);
}
const first = records[0];
const last = records.at(-1);
const stagnant =
	first && last
		? (Object.keys(first) as (keyof typeof first)[]).filter((k) => !(last[k] > first[k]))
		: ['no-data'];
const result = { samples: intervals + 1 - missed, failed, missed, stagnant };
await appendFile(file, JSON.stringify({ finishedAt: new Date().toISOString(), ...result }) + '\n');
console.log(JSON.stringify(result));
if (failed || missed || stagnant.length) process.exitCode = 2;
