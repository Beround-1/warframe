import { test } from 'node:test';
import assert from 'node:assert/strict';
import hosted from '../server/hosted.ts';
import { DAY } from '../src/utils/tenno.ts';

test('hosted item lookup persists the pause, serves cached data and keeps other sources available', async (t) => {
	const now = Date.now();
	const state = {
		lastBatch: now,
		lastWorld: now,
		baseline: now,
		issues: [],
		market: { closed: {}, books: {} },
		catalog: { data: { items: { a: { slug: 'a' }, b: { slug: 'b' } }, tracked: ['a', 'b'] }, at: now },
		primeLog: [{ at: now, data: { b: [42, 19] } }],
	};
	let stored = JSON.stringify(state);
	let calls = 0;
	const env = {
		BUCKET: {
			get: async (key: string) =>
				key === 'latest-v3' ? { etag: 'one', json: async <T>() => JSON.parse(stored) as T } : null,
			put: async (key: string, s: string) => {
				assert.equal(key, 'latest-v3');
				stored = s;
			},
		},
	};
	const ctx = {
		waitUntil: () => {
			throw Error('unexpected refresh');
		},
	};
	const request = (suffix: string) =>
		hosted.fetch(new Request('https://preview.test/api/tenno' + suffix), env, ctx);
	const orig = globalThis.fetch;
	Object.assign(globalThis, { BUILD_AT: now });
	t.after(() => {
		globalThis.fetch = orig;
		Reflect.deleteProperty(globalThis, 'BUILD_AT');
	});
	globalThis.fetch = async () => {
		calls++;
		return new Response(null, { status: 403 });
	};
	await request('/items/a');
	const saved = JSON.parse(stored);
	assert.ok(saved.coolDown >= now + DAY);
	assert.ok(saved.issues.includes('market'));
	const b = await (await request('/items/b')).json();
	assert.equal(b.primeHistory[0].price, 42);
	assert.equal(calls, 1);
	const body = await (await request('')).json();
	assert.equal(body.marketRetryAt, saved.coolDown);
	assert.equal(body.primeLog, undefined);
	assert.equal((await request('/items/unknown')).status, 404);
});
