import test from 'node:test';
import assert from 'node:assert/strict';
import { newLook, packLook, unpackLook, readLook } from '../src/utils/studio.ts';
const look = newLook('mag', {
	primary: '#f1f2f3',
	secondary: '#aabbcc',
	tertiary: '#111122',
	accents: '#aa0033',
	emissive: '#abcdef',
	tintStrength: 0.55,
});
test('links preserve the whole outfit without extra fields', () => {
	const outfit = {
		...look,
		syandana: true,
		blade: true,
		exposure: 0.45,
		bg: 'clear' as const,
		fx: 'vortex' as const,
		finish: 'metal' as const,
	};
	assert.deepEqual(unpackLook(packLook(outfit), ['mag']), outfit);
	assert.deepEqual(readLook({ ...outfit, unknown: 'skip' }, ['mag']), outfit);
});
test('reject unrecognised assets and malformed palettes', () => {
	assert.equal(unpackLook('#look=no', []), null);
	assert.equal(readLook({ ...look, frame: '../path' }, ['mag']), null);
	assert.equal(readLook({ ...look, colors: { ...look.colors, primary: 'url(invalid)' } }, ['mag']), null);
	assert.equal(readLook({ ...look, colors: { ...look.colors, tintStrength: 1.5 } }, ['mag']), null);
	assert.deepEqual(readLook({ ...look, bg: '__proto__', finish: 'other', exposure: 900 }, ['mag']), {
		...look,
		exposure: 2.5,
	});
});
