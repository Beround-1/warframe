import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { gemini, createDialog, quota } from '../server/vex.ts';

test('Gemini receives only the current question and returns text without thoughts', async () => {
	const provider = gemini('test-only', async (url, options) => {
		assert.ok(String(url).startsWith('https://generativelanguage.googleapis.com/'));
		assert.ok(!String(url).includes('test-only'));
		assert.equal(new Headers(options?.headers).get('x-goog-api-key'), 'test-only');
		assert.deepEqual(JSON.parse(String(options?.body)).contents, [
			{ role: 'user', parts: [{ text: 'Вольт' }] },
		]);
		return Response.json({
			candidates: [{ content: { parts: [{ thought: true, text: 'ignore' }, { text: 'Ответ' }] } }],
		});
	});
	assert.equal(await provider.answer('Вольт', new AbortController().signal), 'Ответ');
});
test('Persistent daily cap, client cooldown and UTC rollover', () => {
	const root = mkdtempSync(join(tmpdir(), 'vex-'));
	try {
		const take = quota(root, 2);
		assert.ok(take('a', 0));
		assert.ok(!take('a', 200));
		assert.ok(take('a', 30000));
		assert.ok(!quota(root, 2)('b', 40000));
		assert.ok(take('b', 86400000));
	} finally {
		rmSync(root, { recursive: true });
	}
});
test('Only same-origin bounded questions reach provider and errors stay private', async () => {
	let calls = 0;
	const server = createServer(
		createDialog(
			{
				name: 'demo',
				answer: async (q) => {
					calls++;
					if (q === 'fail') throw Error('private');
					return 'OK';
				},
			},
			() => true
		)
	);
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	try {
		const address = server.address();
		assert.ok(address && typeof address !== 'string');
		const post = (question: string, origin = 'https://warframe.anisolo.online') =>
			fetch('http://127.0.0.1:' + address.port, {
				method: 'POST',
				headers: { origin, 'content-type': 'application/json' },
				body: JSON.stringify({ question }),
			});
		assert.equal((await post('abc', 'https://example.org')).status, 403);
		assert.equal((await post('x'.repeat(601))).status, 400);
		assert.equal((await post('x'.repeat(4096))).status, 413);
		assert.equal(calls, 0);
		assert.deepEqual(await (await post('ok')).json(), { answer: 'OK', provider: 'demo' });
		const failed = await post('fail');
		assert.equal(failed.status, 502);
		assert.equal(await failed.text(), '{}');
	} finally {
		server.close();
	}
});
