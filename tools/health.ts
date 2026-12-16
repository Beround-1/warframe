import { assess } from '../server/health.ts';
import { comparisonSummary } from '../src/utils/tenno.ts';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
const port = Number(process.env.PORT ?? 4521);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');
const res = await fetch('http://127.0.0.1:' + port + '/api/tenno/status', {
	signal: AbortSignal.timeout(5000),
	redirect: 'error',
});
if (!res.ok) throw Error('Status HTTP ' + res.status);
const info = await res.json();
if (info.version !== 'ev-1') throw Error('Unknown application');
if (!info.summary) {
	// The previous client already serves the same public feed and daily file.
	// Keep its process alive while diagnosing it and flag the pending restart.
	const get = async (path: string) => {
		const r = await fetch('http://127.0.0.1:' + port + path, {
			signal: AbortSignal.timeout(8000),
			redirect: 'error',
		});
		return r.ok ? await r.json() : undefined;
	};
	const feed = await get('/api/tenno');
	if (!feed?.market) throw Error('Incomplete feed');
	info.summary = comparisonSummary(feed, Date.now());
	info.stateStamp = feed.world?.data.stamp;
	info.directStamp =
		feed.direct?.stamp ?? (await get('/data/fissures.json').catch(() => undefined))?.stamp;
	info.daily = (
		await get(info.boardApi ? '/api/tenno/board' : '/data/market.json').catch(() => undefined)
	)?.dates?.at(-1);
	info.communityAt = feed.communityBuilds?.at;
	const folder = join(process.env.TENNO_DATA_DIR || '.tenno', 'backups');
	const latest = (await readdir(folder).catch(() => []))
		.filter((p) => /^\d{4}-\d{2}-\d{2}\.tgz$/.test(p))
		.sort()
		.at(-1);
	if (latest) info.backupAt = Math.floor((await stat(join(folder, latest))).mtimeMs);
	info.issues = [...(info.issues ?? []), 'restart-required'];
}
const result = assess(info, Date.now());
console.log(JSON.stringify({ ...result, checkedAt: new Date().toISOString(), ...info }, null, 2));
if (!result.healthy) process.exitCode = 2;
