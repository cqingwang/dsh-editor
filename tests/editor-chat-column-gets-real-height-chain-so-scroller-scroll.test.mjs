import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(root, 'lib/client.js'), 'utf8');

function cssRule(selector) {
  const marker = `'${selector} {',`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `missing rule: ${selector}`);
  const end = source.indexOf("      '}',", start);
  assert.notEqual(end, -1, `unterminated rule: ${selector}`);
  return source.slice(start, end + "      '}',".length);
}

test('the conversation scroll body owns a real scroll range', () => {
  /* In the current host `[data-conversation-scroll]` is the transcript scrollport;
     the old CSS targeted an unrelated hash class, leaving the body hidden and the
     message column oversized. */
  const block = cssRule('[data-dsh-editor-active] [data-conversation-scroll]');
  assert.match(block, /overflow-y: auto !important;/);
  assert.match(
    source,
    /'\[data-dsh-editor-active\] \[data-conversation-scroll\] \{',\n\s+'  overscroll-behavior: contain;',/,
  );
});

test('the wheel reaches the chat column instead of the editor host', () => {
  const start = source.indexOf(
    "'[data-dsh-editor-active] [data-conversation-scroll] [data-slot=\"conversation.session\"] *',",
  );
  assert.notEqual(start, -1, 'the chat subtree must keep pointer events enabled');
  assert.match(source.slice(start, start + 500), /pointer-events: auto !important;/);
});
