import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { relay } from '../server/relay.ts';
import { command } from '../src/utils/vex.ts';
import { newLook } from '../src/utils/studio.ts';
function setup() {
	const db = new DatabaseSync(':memory:');
	const r = relay(db);
	const write = (me: string, action: string, args = {}) => r.write(me, { action, ...args });
	const read = (me: string, q = '') => r.read(me, new URLSearchParams(q));
	for (const name of ['Alpha', 'Beta', 'Gamma', 'Delta', 'Omega']) write(name, 'enter', { frame: 'ash' });
	return { db, write, read };
}
test('friends, private channels, notices, blocking', () => {
	const { read, write } = setup();
	write('Alpha', 'friend', { target: 'Beta' });
	assert.throws(() => write('Alpha', 'message', { text: 'test', target: 'Beta' }));
	write('Beta', 'friend', { target: 'Alpha' });
	write('Alpha', 'message', { text: 'test', target: 'Beta' });
	assert.equal(read('Beta', 'dm=Alpha').chat[0].text, 'test');
	assert.equal(read('Gamma', 'dm=Alpha').chat.length, 0);
	assert.equal(read('Beta').chat.length, 0);
	assert.equal(read('').notes.length, 0);
	write('Beta', 'block', { target: 'Alpha' });
	assert.equal(read('Beta', 'dm=Alpha').chat.length, 0);
	assert.throws(() => write('Alpha', 'friend', { target: 'Beta' }));
});
test('four Tenno maximum, group chat is scoped, squad expires', () => {
	const { read, write, db } = setup();
	write('Alpha', 'create', { kind: 'squad', title: 'Test', goal: 'Реликвии', platform: 'PC', lang: 'RU' });
	const id = 1;
	for (const name of ['Beta', 'Gamma', 'Delta']) write(name, 'join', { id });
	assert.throws(() => write('Omega', 'join', { id }));
	write('Alpha', 'message', { id, text: 'group' });
	assert.equal(read('Beta', 'team=1').chat.length, 1);
	assert.equal(read('Omega', 'team=1').chat.length, 0);
	assert.equal(read('Alpha').chat.length, 0);
	db.exec('UPDATE teams SET expires=1');
	assert.equal(read('Beta').teams.length, 0);
	assert.throws(() => write('Beta', 'message', { id, text: 'expired' }));
});
test('clan permissions and cascading deletion', () => {
	const { read, write } = setup();
	write('Alpha', 'create', { kind: 'clan', title: 'Lotus' });
	const id = 1,
		target = 'Beta';
	assert.throws(() => write('Beta', 'join', { id }));
	write('Alpha', 'invite', { id, target });
	write('Beta', 'join', { id });
	assert.throws(() => write('Beta', 'task', { id, title: 'Quest' }));
	write('Alpha', 'promote', { id, target });
	write('Beta', 'task', { id, title: 'Quest' });
	assert.equal(read('Gamma').teams[0].tasks.length, 0);
	write('Beta', 'complete', { id, task: 1 });
	assert.equal(read('Alpha').teams[0].completed, 1);
	assert.throws(() => write('Beta', 'kick', { id, target: 'Alpha' }));
	write('Alpha', 'leave', { id });
	assert.equal(read('Beta').teams.length, 0);
});
test('public builds and looks only include approved fields, votes, saves and weekly contest', () => {
	const { read, write } = setup();
	const content = { parts: [], reactor: true, aura: 0, private: 'hidden' };
	const post = { title: 'Ash', frame: 'ash', content, kind: 'kit' };
	write('Beta', 'follow', { target: 'Alpha' });
	write('Alpha', 'post', post);
	assert.throws(() => write('Alpha', 'post', { ...post, content: { ...content, parts: [{ name: 'Bad' }] } }));
	assert.ok(!JSON.stringify(read('', 'kind=kit')).includes('hidden'));
	const color = '#ffffff';
	const look = newLook('ash', {
		primary: color,
		secondary: color,
		tertiary: color,
		accents: color,
		emissive: color,
		tintStrength: 1,
	});
	const entry = { ...post, kind: 'look', content: look, contest: true };
	write('Alpha', 'post', entry);
	assert.throws(() => write('Alpha', 'post', entry));
	assert.throws(() => write('Alpha', 'like', { id: 2 }));
	write('Beta', 'like', { id: 2 });
	write('Beta', 'save', { id: 2 });
	write('Beta', 'comment', { id: 2, text: 'nice' });
	assert.equal(read('Beta', 'sort=saved').posts[0].comments.length, 1);
	assert.equal(read('Gamma', 'sort=saved').posts.length, 0);
	assert.throws(() => write('Gamma', 'delete', { id: 2 }));
	assert.equal(read('', 'sort=contest').posts.length, 1);
	write('Alpha', 'delete', { id: 2 });
	assert.equal(read('Beta', 'sort=saved').posts.length, 0);
});
test('VEX dispatches social queries before generic farm and workshop actions', () => {
	const path = (s: string) =>
		(command(s, [{ name: 'Volt', ru: 'Вольт', slug: 'volt' }]) as { path: string }).path;
	assert.equal(decodeURIComponent(path('Найди мне отряд на фарм реликвий')), '/relay/?tab=1&goal=Реликвии');
	assert.equal(path('Покажи лучшие билды на Вольта'), '/relay/?tab=4&sort=top&frame=volt');
	assert.equal(path('Кто из моих друзей сейчас онлайн?'), '/relay/?tab=5');
});
