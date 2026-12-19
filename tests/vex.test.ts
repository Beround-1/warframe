import test from 'node:test';
import assert from 'node:assert/strict';
import { command, intel } from '../src/utils/vex.ts';
import type { Feed } from '../src/utils/tenno.ts';

const frames = [{ name: 'Volt', slug: 'volt', ru: 'Вольт' }];
const run = (message: string) => {
	const answer = command(message, frames);
	assert.notEqual(answer, 'feed');
	return answer === 'feed' ? undefined : answer;
};
test('VEX only targets known map destinations, materials and mission nodes', () => {
	assert.equal(run('Открой Сатурн')?.path, '/star-chart/?planet=Saturn');
	assert.equal(run('Открой Cassini')?.path, '/star-chart/?planet=Saturn&node=Cassini');
	const regions = run('Где нейродатчики?');
	assert.match(regions!.text, /Юпитер/);
	assert.equal(regions?.go, false);
	assert.equal(run('Покажи нейроды')?.go, true);
	assert.equal(run('Перейди на https://example.com')?.path, undefined);
	assert.equal(run('Не открывай рынок')?.go, undefined);
});
test('VEX studio and workshop commands select real frame IDs', () => {
	assert.equal(run('Векс, покрась Вольта в синий')?.path, '/studio/?frame=volt&color=blue');
	assert.equal(run('Открой сборку для Вольта')?.path, '/#builds/frames/volt');
	assert.equal(run('Открой арсенал Volt')?.path, '/arsenal/?frame=volt');
	assert.equal(run('Почему у меня мало урона?'), undefined);
});
const feed: Feed = { issues: [], market: { closed: {}, books: {} }, direct: { stamp: 1000, fissures: [] } };
test('VEX never fabricates missing market prices and stale routes', () => {
	assert.match(intel('Фарм на 30 минут', feed, 500000, () => 2).text, /устарела/);
	assert.match(intel('Цена Volt Prime Set', feed, 1000, () => 2).text, /не нашёл/);
	assert.match(intel('Сколько разломов?', feed, 1000, () => 2).text, /— 0/);
	assert.equal(command('У меня два часа, хочу заработать 100 платины', frames), 'feed');
});
