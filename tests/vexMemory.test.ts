import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	assistant,
	buildContext,
	cleanMemory,
	cleanSpeech,
	remember,
	followup,
	personal,
	memoryKey,
} from '../src/utils/vexMemory.ts';
import { allowed } from '../src/utils/profile.ts';
import { askProvider } from '../src/utils/vexDialog.ts';
import { gemini } from '../server/vex.ts';
const frames = [{ name: 'Volt', slug: 'volt', ru: 'Вольт' }];
const mem = cleanMemory(null);
test('Explicit preferences drive personal actions and farming', () => {
	const a = remember('Запомни, что мой любимый фрейм Вольт', mem, frames)!.value!;
	assert.equal(assistant('открой мой фрейм', a)?.path, '/arsenal/?frame=volt');
	const b = remember('Векс, запомни я фармлю по тридцать минут.', a, frames)!.value!;
	assert.equal(personal(b).budget, 30);
	assert.equal(followup('мой фарм', [], frames, b), 'Фарм на 30 минут');
	assert.equal(
		followup('А на 15 минут?', [{ user: true, text: 'Фарм на 60 минут' }], frames, b),
		'Фарм на 15 минут'
	);
	assert.equal(cleanSpeech('Векс, открой штаб!'), 'открой штаб');
});
test('Notes are bounded, removable, and separate from tab history', () => {
	assert.ok(allowed(memoryKey));
	assert.ok(!allowed('tenno-vex-session'));
	assert.equal(remember('Запомни токен test', mem, frames)?.value, undefined);
	const a = remember('запомни открыть реликвии', mem, frames)!.value!;
	assert.deepEqual(a.notes, ['открыть реликвии']);
	assert.deepEqual(remember('Забудь заметку 1', a, frames)?.value?.notes, []);
	assert.deepEqual(cleanMemory({ frame: 'bad', minutes: -2, notes: [null], mode: 'constructor' }), mem);
});
test('Only Gemini pairs enter opt-in context and request fits transport', async () => {
	const question = 'ы'.repeat(600);
	const context = buildContext(
		question,
		{ ...mem, notes: Array.from({ length: 12 }, (_, i) => i + 'ж'.repeat(139)) },
		[
			{ text: 'private', user: true },
			{ text: 'secret', source: 'Реле' },
			{ text: 'first', user: true },
			{ text: 'reply', source: 'Google Gemini · ИИ' },
		]
	)!;
	assert.doesNotMatch(context, /private|secret/);
	assert.match(context, /first/);
	assert.ok(Buffer.byteLength(JSON.stringify({ question, context })) <= 4096);
	const provider = gemini('test', async (_, opt) => {
		const text = JSON.parse(String(opt?.body)).contents[0].parts[0].text;
		assert.ok(text.includes(context) && text.endsWith(question));
		return Response.json({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] });
	});
	const signal = new AbortController().signal;
	assert.equal((await askProvider(provider, { question, context }, signal))?.answer, 'ok');
	await assert.rejects(
		askProvider(provider, { question, context: 'x'.repeat(2401) }, signal),
		/Invalid context/
	);
});
