import test from 'node:test';
import assert from 'node:assert/strict';
import { errorDisplayText, errorText, ERROR_TEXT_LIMIT } from '../src/error-text.ts';

test('Error gives its message', () => assert.equal(errorText(new Error('boom')), 'boom'));
test('Error with an empty message falls back', () => assert.equal(errorText(new Error('')), '出错了。'));
test('strings are trimmed; blank strings fall back', () => {
  assert.equal(errorText('  nope \n'), 'nope');
  assert.equal(errorText('   ', 'custom'), 'custom');
});
test('objects use message, then error', () => {
  assert.equal(errorText({ message: 'tauri failed' }), 'tauri failed');
  assert.equal(errorText({ error: 'denied' }), 'denied');
  assert.equal(errorText({ message: '', error: 'second' }), 'second');
});
test('plain objects, null and undefined fall back, never [object Object]', () => {
  assert.equal(errorText({ code: 1 }), '出错了。');
  assert.equal(errorText({ message: 5 }, 'x'), 'x');
  assert.equal(errorText(null), '出错了。');
  assert.equal(errorText(undefined, 'custom'), 'custom');
});
test('numbers and booleans stringify', () => {
  assert.equal(errorText(404), '404');
  assert.equal(errorText(false), 'false');
});
test('long text is bounded with an ellipsis', () => {
  const out = errorText('x'.repeat(ERROR_TEXT_LIMIT + 50));
  assert.equal(out.length, ERROR_TEXT_LIMIT);
  assert.ok(out.endsWith('…'));
});

test('known errors get a translated heading without replacing diagnostics or lookup values', () => {
  const detail = 'Project folder is unavailable: C:/projects/example';
  assert.equal(errorText(new Error(detail)), detail);
  assert.equal(errorDisplayText(detail), `无法访问项目文件夹（${detail}）`);
  assert.equal(errorDisplayText('Unknown provider reply: C:/projects/example'), 'Unknown provider reply: C:/projects/example');
});
