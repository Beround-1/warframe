import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles } from '../server/profile.ts';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { identity, profileKey, project, validSave } from '../src/utils/profile.ts';
test('only approved local keys and explicitly published fields cross boundaries', () => {
	const save = { [profileKey]: '{}', 'tenno-watch': '[]', 'tenno-kit-v1-ash': '{}', 'tenno-pilot': 'Ash' };
	assert.ok(validSave(save));
	assert.ok(!validSave({ ...save, 'access-token': '123' }));
	assert.ok(!validSave({ ...save, 'tenno-watch': 'invalid' }));
	const card = {
		...identity(),
		name: 'Тест',
		items: { secret: 1 },
		badges: [1, 200],
		looks: [],
		kits: [{ name: 'Ash', mods: ['Vitality'], secret: 'secret' }],
	};
	assert.deepEqual(project(card).badges, [1]);
	assert.ok(!JSON.stringify(project(card)).includes('secret'));
});
test('private saves, concurrent sessions, opt-in publication and revocation', async (t) => {
	const dir = mkdtempSync(join(tmpdir(), 'tenno-profile-'));
	const origin = 'http://localhost';
	const api = profiles(dir, origin);
	const server = createServer(api);
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	t.after(() => {
		server.close();
	});
	const addr = server.address();
	if (!addr || typeof addr === 'string') throw Error();
	const url = 'http://127.0.0.1:' + addr.port + '/api/tenno/profile/';
	function post(path: string, data: object, cookie = '', site = origin) {
		const raw = JSON.stringify(data);
		const headers: Record<string, string> = { origin: site, cookie, 'content-type': 'application/json' };
		if (path === 'save') headers['content-encoding'] = 'gzip';
		return fetch(url + path, {
			method: 'POST',
			headers,
			body: path === 'save' ? new Uint8Array(gzipSync(raw)) : raw,
		});
	}
	const handle = 'Tester';
	assert.equal((await post('register', { handle }, '', 'https://example.org')).status, 403);
	const r = await post('register', { handle });
	const cookie = r.headers.get('set-cookie')!.split(';')[0];
	const { code } = await r.json();
	assert.equal(code.length, 43);
	assert.equal((await post('register', { handle: 'tester' })).status, 409);
	assert.equal((await post('login', { handle, code: 'wrong' })).status, 401);
	const second = (await post('login', { handle, code })).headers.get('set-cookie')!.split(';')[0];
	const save = { [profileKey]: '{}', 'tenno-watch': '["private"]' };
	const data = { handle, save, revision: 0 };
	assert.equal((await post('save', data)).status, 401);
	assert.equal((await post('save', data, cookie)).status, 200);
	assert.equal((await post('save', data, second)).status, 409);
	assert.deepEqual((await (await post('load', { handle }, second)).json()).save, save);
	const view = url + 'view/tester';
	assert.equal((await fetch(view)).status, 404);
	const card = { ...identity(), badges: [], kits: [], looks: [], save };
	assert.equal((await post('publish', { handle, revision: 1, card }, cookie)).status, 200);
	const result = await (await fetch(view)).json();
	assert.deepEqual(result, { handle, card: project(card) });
	assert.equal((await post('publish', { handle, revision: 2, card: null }, second)).status, 200);
	assert.equal((await fetch(view)).status, 404);
	await post('logout', {}, cookie);
	assert.equal((await post('load', { handle }, cookie)).status, 401);
});
