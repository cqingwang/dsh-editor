import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(root, 'lib/client.js'), 'utf8');

test('⌘K clears the screen of the terminal that owns the key handler', () => {
  const xtermStart = source.indexOf('function installTerminalKeyHandler(');
  const start = source.indexOf("if (action === 'clear')", xtermStart);
  assert.notEqual(start, -1);
  const block = source.slice(start, start + 500);
  assert.match(block, /emulator\.clear\(\)/);
  assert.match(block, /emulator\.clearSelection\(\)/);
  assert.doesNotMatch(block, /splitEmulatorRef|focusedPaneRef/);
});

test('⌘K does not kill the shell, only the screen', () => {
  const xtermStart = source.indexOf('function installTerminalKeyHandler(');
  const start = source.indexOf("if (action === 'clear')", xtermStart);
  const block = source.slice(start, start + 500);
  /* `clear()` keeps the scrollback; the buffer-dropping variant has its own entry. */
  assert.doesNotMatch(block, /dispose|kill|reset/);
});
