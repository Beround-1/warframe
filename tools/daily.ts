import { readFile, writeFile, mkdir, rename, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { emptyBoard, mergeDay } from '../server/daily.ts';
import { dayKey, dailyFile, type Board } from '../src/utils/daily.ts';
import type { Feed } from '../src/utils/tenno.ts';

const file = '.tenno/daily-board.json';
if (process.argv.includes('--history')) {
	const c = (
		(await (await fetch('http://127.0.0.1:' + (process.env.PORT || 4521) + '/api/tenno')).json()) as Feed
	).catalog?.data;
	if (!c?.tracked.length) throw Error('Start Tenno OS and wait for its catalog');
	const get = async (url: string) => {
		const r = await fetch(url, {
			signal: AbortSignal.timeout(60_000),
			headers: { 'User-Agent': 'TennoOS/0.3 (+https://github.com/Beround-1/warframe)' },
		});
		if (!r.ok) throw Error('Archive HTTP ' + r.status);
		return r.json();
	};
	const current: Board = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : emptyBoard();
	const manifest: { sha: string; commit: { committer: { date: string } } }[] = await get(
		'https://git.yumeo.dev/api/v1/repos/Yumeo/wfmarket-prices/commits?limit=35&stat=false&verification=false&files=false'
	);
	const now = Date.now();
	let board = emptyBoard();
	const days = new Set<number>();
	await mkdir('.tenno', { recursive: true });
	for (const { sha, commit } of manifest.slice(0, 35).reverse()) {
		const iso = commit.committer.date.slice(0, 10),
			day = dayKey(Date.parse(iso));
		if (
			!/^[a-f0-9]{40}$/.test(sha) ||
			!/^\d{4}-\d{2}-\d{2}$/.test(iso) ||
			day <= dayKey(now) - 30 ||
			days.has(day)
		)
			continue;
		days.add(day);
		const idx = current.dates.findIndex((t) => dayKey(t) === day);
		if (idx !== -1) {
			board.dates.push(current.dates[idx]);
			for (const slug of new Set([...Object.keys(board.rows), ...Object.keys(current.rows)])) {
				const row = current.rows[slug];
				const list = (board.rows[slug] ??= Array(board.dates.length - 1).fill(null));
				list.push(row?.[idx] ?? null);
				if (current.variants[slug]) board.variants[slug] = current.variants[slug];
			}
			continue;
		}
		const path = '.tenno/daily/' + iso + '.json';
		if (!existsSync(path)) await wait(2000);
		const raw = existsSync(path)
			? JSON.parse(await readFile(path, 'utf8'))
			: await get(
					'https://git.yumeo.dev/Yumeo/wfmarket-prices/raw/commit/' +
						sha +
						'/data/warframe-market-prices.json'
				);
		if (dayKey(Date.parse(raw.generatedAt)) !== day) throw Error('Date mismatch');
		board = mergeDay(board, raw, c, now);
	}
	if (!board.dates.length || (current.dates.at(-1) ?? 0) > (board.dates.at(-1) ?? 0))
		throw Error('Archive is older than the cache');
	await writeFile(file + '.building', JSON.stringify(board));
	await rename(file + '.building', file);
	console.log(
		'Daily entries',
		board.dates.length,
		Object.values(board.rows).filter((r) => r.at(-1)).length
	);
}
if (existsSync(file) && existsSync('dist/index.html')) {
	await mkdir('dist/data', { recursive: true });
	await copyFile(file, 'dist' + dailyFile + '.tmp');
	await rename('dist' + dailyFile + '.tmp', 'dist' + dailyFile);
}
