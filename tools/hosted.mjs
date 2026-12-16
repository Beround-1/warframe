import { readFile, writeFile, mkdir, cp, rename, access } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { resolve } from 'node:path';
// The deployment checkout is intentionally separate from the local Node server.
const config = JSON.parse(await readFile('.openai/hosting.json', 'utf8'));
if (!config.project_id || config.r2 !== 'BUCKET' || config.static)
	throw Error('Missing private deployment manifest');
const fallback = 'preview.json.gz';
if (process.argv.includes('--capture')) {
	const response = await fetch('http://127.0.0.1:4521/api/tenno');
	if (!response.ok) throw Error('Cannot capture preview');
	const { catalog, market, world, issues, notes, visits, rivens, primes, direct, boardApi } =
		await response.json();
	if (!catalog?.data.methods || !world || !visits || !notes || !market.closed)
		throw Error('Incomplete snapshot');
	const whitelist = new Set(catalog.data.tracked);
	for (const map of [market.closed, market.books])
		for (const key of Object.keys(map)) if (!whitelist.has(key)) delete map[key];
	const local = { world, direct };
	const { supplement } = await import('../server/void.ts');
	await supplement(local, async (url) =>
		(await fetch(url, { signal: AbortSignal.timeout(6500) })).json()
	).catch(() => {});
	const publicData = JSON.stringify({
		catalog,
		market,
		world,
		issues,
		notes,
		visits,
		rivens,
		primes,
		direct: local.direct,
	});
	if (/"(user|token|email|password|authorization|account)"\s*:/i.test(publicData))
		throw Error('Unexpected account data');
	await writeFile(fallback, gzipSync(publicData, { level: 9 }));
	const snapshot = await fetch(
		'http://127.0.0.1:4521' + (boardApi ? '/api/tenno/board' : '/data/market.json')
	);
	if (snapshot.ok) {
		const { dates, rows, variants } = await snapshot.json();
		if (!dates.length || dates.length > 30 || !rows || !variants) throw Error('Invalid daily board');
		const data = JSON.stringify({ dates, rows, variants });
		if (/"(user|token|email|password|authorization|account|id)"\s*:/i.test(data))
			throw Error('Unexpected daily field');
		await mkdir('.tenno', { recursive: true });
		await writeFile('.tenno/daily-board.json', data);
	}
	console.log('Saved normalized PC snapshot', whitelist.size);
} else {
	const snapshot = (await readFile(fallback)).toString('base64');
	await access('dist/index.html');
	await rename(resolve('dist'), resolve('astro-output'));
	await mkdir('dist/server', { recursive: true });
	await rename(resolve('astro-output'), resolve('dist/client'));
	await mkdir('dist/.openai', { recursive: true });
	await cp('.openai/hosting.json', 'dist/.openai/hosting.json');
	await build({
		entryPoints: ['server/hosted.ts'],
		platform: 'browser',
		format: 'esm',
		target: 'es2022',
		bundle: true,
		minify: true,
		define: { SNAPSHOT: JSON.stringify(snapshot), BUILD_AT: String(Date.now()) },
		outfile: 'dist/server/index.js',
	});
}
