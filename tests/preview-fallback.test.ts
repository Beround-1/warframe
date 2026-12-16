import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import hosted from '../server/hosted.ts';
import { HOUR, DAY } from '../src/utils/tenno.ts';

test('owner preview stays readable during storage failure, persists HTTP 403 and never turns quotes into sales', async (t) => {
	const at = Date.now();
	const seed = {
		issues: [],
		world: { at, data: { stamp: at, fissures: [], news: [], trader: { offers: [] } } },
		catalog: {
			at,
			data: {
				items: { sample: { slug: 'sample', name: 'test', ru: 'test' } },
				tracked: ['sample'],
				relics: [],
			},
		},
		visits: { at, data: [] },
		primes: { at, data: {} },
		rivens: { at, data: [] },
		notes: { at, data: [] },
		market: {
			closed: {
				sample: {
					at: at - 6 * HOUR,
					data: { daily: [{ t: at - DAY, price: 5, volume: 7 }], hourly: [] },
				},
			},
			books: {},
		},
	};
	Object.assign(globalThis, {
		SNAPSHOT: gzipSync(JSON.stringify(seed)).toString('base64'),
		BUILD_AT: at,
	});
	let calls = 0;
	t.mock.method(globalThis, 'fetch', async (url: string) => {
		if (new URL(url).hostname === 'api.warframe.market') calls++;
		return new Response('', { status: 403 });
	});
	let stored = '',
		unavailable = true;
	const bucket = {
		async get(key: string) {
			if (unavailable) throw Error('cache unavailable');
			if (key !== 'latest-v3' || !stored) return null;
			return { etag: '1', json: async <T>() => JSON.parse(stored) as T };
		},
		async put(_key: string, value: string) {
			stored = value;
		},
	};
	async function read(path = '') {
		const pending: Promise<unknown>[] = [];
		const res = await hosted.fetch(
			new Request('https://example.invalid/api/tenno' + path),
			{ BUCKET: bucket },
			{ waitUntil: (p) => pending.push(p) }
		);
		await Promise.all(pending);
		assert.equal(res.status, 200);
		return res.json();
	}
	const offline = await read();
	assert.ok(offline.issues.includes('storage'));
	assert.deepEqual((await read('/items/sample')).closed, seed.market.closed.sample);
	assert.equal(calls, 0);
	unavailable = false;
	await read();
	const status = await read('/status');
	assert.ok(status.marketRetryAt >= at + DAY);
	assert.ok(status.communityCount > 0);
	assert.equal(calls, 1);
	const cached = await read('/items/sample');
	assert.deepEqual(cached.closed, seed.market.closed.sample);
	assert.deepEqual(cached.books, []);
	const saved = JSON.parse(stored);
	assert.equal(saved.coolDown, status.marketRetryAt);
	saved.baseline = at - 1;
	saved.lastBatch = at + 5000;
	stored = JSON.stringify(saved);
	const retry = await read();
	assert.equal(retry.marketRetryAt, status.marketRetryAt);
	assert.equal(calls, 1);
	assert.ok(retry.preview);
	assert.equal(retry.primeLog, undefined);
	assert.equal(retry.coolDown, undefined);
});
