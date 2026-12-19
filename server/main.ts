import { profiles } from './profile.ts';
import { createDialog, gemini, quota } from './vex.ts';
import { createServer } from 'node:http';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import sirv from 'sirv';
import { worker } from './worker.ts';
import { comparisonSummary } from '../src/utils/tenno.ts';

const dailyLimit = Number(process.env.VEX_DAILY_LIMIT ?? 0);
const provider =
	process.env.VEX_GEMINI_KEY && Number.isSafeInteger(dailyLimit) && dailyLimit > 0
		? gemini(process.env.VEX_GEMINI_KEY)
		: undefined;
const dialog = createDialog(provider, quota(resolve(process.env.TENNO_DATA_DIR || '.tenno'), dailyLimit));
const port = Number(process.env.PORT ?? 4521);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');
if (!process.argv.includes('--dev') && !existsSync('dist/index.html')) {
	throw Error('Сначала собери сайт командой npm run build');
}
const zip = promisify(gzip);
const assets = sirv('dist', { dev: true, etag: true });
const profile = profiles(
	resolve(process.env.TENNO_DATA_DIR || '.tenno'),
	process.argv.includes('--dev') ? 'http://127.0.0.1:' + port : undefined
);
const local = createServer();
const starting = (_req: unknown, res: import('node:http').ServerResponse) => {
	res.writeHead(503, { 'Retry-After': '2' }).end('Starting Tenno OS');
};
local.on('request', starting);
await new Promise<void>((done, fail) => local.once('error', fail).listen(port, '127.0.0.1', done));
const { feed, revision, stop, pro, detail, board, pause, backups } = await worker(
	resolve(process.env.TENNO_DATA_DIR || '.tenno')
);
local.removeListener('request', starting);
let last = -1,
	cached: Buffer | undefined;
local.on('request', async (req, res) => {
	const path = req.url?.split('?')[0];
	if (path?.startsWith('/api/tenno/profile/')) return profile(req, res);
	if (path && /^\/profile\/[a-zA-Z0-9_-]{3,24}\/?$/.test(path)) req.url = '/profile/';
	if (path?.startsWith('/api/tenno')) {
		res.setHeader('Content-Type', 'application/json; charset=utf-8');
		res.setHeader('Cache-Control', 'no-cache');
		if (path === '/api/tenno/vex') return dialog(req, res);
		if (path === '/api/tenno/board') {
			const data = board();
			const tag = 'W/"daily-' + (data.dates.at(-1) ?? 0) + '-' + data.dates.length + '"';
			res.setHeader('ETag', tag);
			if (req.headers['if-none-match'] === tag) {
				res.writeHead(304).end();
				return;
			}
			const body = JSON.stringify(data);
			if (req.headers['accept-encoding']?.includes('gzip')) {
				res.setHeader('Content-Encoding', 'gzip');
				res.end(await zip(body));
			} else res.end(body);
			return;
		}
		if (path.startsWith('/api/tenno/pro/')) {
			try {
				const value = await pro(path.slice('/api/tenno/pro/'.length));
				if (!value) {
					res.writeHead(404).end('{}');
					return;
				}
				res.end(JSON.stringify(value));
			} catch {
				res.writeHead(503, { 'Retry-After': '5' }).end('{}');
			}
			return;
		}
		if (path.startsWith('/api/tenno/items/')) {
			try {
				const data = await detail(path.slice('/api/tenno/items/'.length));
				if (!data) {
					res.writeHead(404).end('{}');
					return;
				}
				res.end(JSON.stringify(data));
			} catch {
				res.writeHead(503, { 'Retry-After': '5' }).end('{}');
			}
			return;
		}
		if (path === '/api/tenno/status') {
			res.end(
				JSON.stringify({
					vexProvider: provider?.name,
					world: feed.world?.at,
					stateStamp: feed.world?.data.stamp,
					directStamp: feed.direct?.stamp,
					daily: board().dates.at(-1),
					boardApi: true,
					archive: feed.visits?.at,
					catalog: feed.catalog?.at,
					relics: feed.catalog?.data.relics.length,
					tracking: feed.catalog?.data.tracked.length,
					summary: comparisonSummary(feed, Date.now()),
					communityAt: feed.communityBuilds?.at,
					communityCount: feed.communityBuilds?.data.length,
					marketRetryAt: pause()?.until,
					marketStatus: pause()?.status,
					...backups(),
					closed: Object.keys(feed.market.closed).length,
					books: Object.keys(feed.market.books).length,
					issues: feed.issues,
					version: 'ev-1',
					market: 'pc-crossplay',
				})
			);
			return;
		}
		if (path !== '/api/tenno') {
			res.writeHead(404).end('{}');
			return;
		}
		const rev = revision();
		const tag = 'W/"' + rev + '-' + feed.world?.at + '"';
		res.setHeader('ETag', tag);
		if (req.headers['if-none-match'] === tag) {
			res.writeHead(304).end();
			return;
		}
		if (req.headers['accept-encoding']?.includes('gzip')) {
			if (!cached || rev !== last) {
				cached = await zip(JSON.stringify(feed));
				last = rev;
			}
			res.setHeader('Content-Encoding', 'gzip');
			res.end(cached);
		} else res.end(JSON.stringify(feed));
		return;
	}
	assets(req, res);
});
console.log('Tenno OS at http://127.0.0.1:' + port);
if (process.argv.includes('--open') && process.platform === 'win32') {
	execFile('explorer.exe', ['http://127.0.0.1:' + port + '/'], { windowsHide: true });
}
if (process.argv.includes('--dev')) {
	const { dev } = await import('astro');
	await dev({});
}
async function halt() {
	local.close();
	await stop();
	process.exit();
}
process.once('SIGINT', halt);
process.once('SIGTERM', halt);
