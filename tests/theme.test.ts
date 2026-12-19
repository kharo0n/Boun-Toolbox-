import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTheme } from '../src/lib/theme';

test('a saved theme wins over the system setting, which decides otherwise', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme(null, true), 'dark');
  assert.equal(resolveTheme(null, false), 'light');
  assert.equal(resolveTheme('blue', true), 'dark');
});
