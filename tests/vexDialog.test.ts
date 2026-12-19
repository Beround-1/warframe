import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askProvider, validateReply } from '../src/utils/vexDialog.ts';

test('VEX defaults to local commands without a connected provider', async () => {
	assert.equal(await askProvider(undefined, { question: 'Привет' }, new AbortController().signal), null);
});
test('Server adapter accepts different providers and returns only text', async () => {
	for (const name of ['A', 'B']) {
		const fake = { name, answer: async (q: string) => 'Ответ ' + q };
		const signal = new AbortController().signal;
		assert.deepEqual(await askProvider(fake, { question: ' вопрос ' }, signal), {
			answer: 'Ответ вопрос',
			provider: name,
		});
		await assert.rejects(askProvider(fake, { question: 'a'.repeat(601) }, signal));
		await assert.rejects(askProvider(fake, { question: 'вопрос' }, AbortSignal.abort()));
	}
	assert.deepEqual(validateReply({ answer: 'OK', provider: 'A', go: true, path: '/#ops' }), {
		answer: 'OK',
		provider: 'A',
	});
	assert.throws(() => validateReply({ answer: ' ', provider: 'A' }));
});
