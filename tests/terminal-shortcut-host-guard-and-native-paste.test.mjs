import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(root, 'lib/client.js'), 'utf8');
const controller = readFileSync(join(root, 'src/client/controller.ts'), 'utf8');
const screen = readFileSync(join(root, 'src/client/components/terminal/TerminalScreen.tsx'), 'utf8');

function extractFunction(name) {
  const start = source.indexOf(`    function ${name}(`);
  assert.notEqual(start, -1, `${name} is missing`);
  let paramsIndex = source.indexOf('(', start);
  let paramsDepth = 0;
  for (; paramsIndex < source.length; paramsIndex += 1) {
    if (source[paramsIndex] === '(') paramsDepth += 1;
    else if (source[paramsIndex] === ')') {
      paramsDepth -= 1;
      if (paramsDepth === 0) break;
    }
  }
  let index = source.indexOf('{', paramsIndex);
  let depth = 0;
  for (; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error(`unbalanced ${name}`);
}

test('the host shortcut guard belongs only to ⌘K inside xterm', () => {
  class TestElement {}
  const terminalOwnsShortcut = new Function(
    'Element',
    `${extractFunction('terminalOwnsShortcut')}; return terminalOwnsShortcut;`,
  )(TestElement);
  const terminalTarget = Object.create(TestElement.prototype);
  terminalTarget.closest = (selector) => (selector === '.xterm' ? terminalTarget : null);
  const outside = Object.create(TestElement.prototype);
  outside.closest = () => null;
  const gesture = { metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, code: 'KeyK' };

  assert.equal(terminalOwnsShortcut(terminalTarget, gesture), true);
  assert.equal(terminalOwnsShortcut(terminalTarget, { ...gesture, metaKey: false, ctrlKey: true }), false);
  assert.equal(terminalOwnsShortcut(terminalTarget, { ...gesture, code: 'KeyC' }), false);
  assert.equal(terminalOwnsShortcut(terminalTarget, { ...gesture, code: 'KeyV' }), false);
  assert.equal(terminalOwnsShortcut(outside, gesture), false);
  assert.match(
    controller,
    /shortcuts\.observeFixedInput\?\.\(\(input\) => \{[\s\S]*?terminalOwnsShortcut\(input\.context\.target,[\s\S]*?input\.consume\?\.\(\);/u,
  );
});

test('xterm native paste event is consumed once and written to the current PTY', () => {
  const handleTerminalPasteEvent = new Function(
    `${extractFunction('handleTerminalPasteEvent')}; return handleTerminalPasteEvent;`,
  )();
  const calls = [];
  const event = {
    clipboardData: { getData: (type) => (type === 'text/plain' ? 'PASTE_CHECK_123' : '') },
    preventDefault: () => calls.push('preventDefault'),
    stopPropagation: () => calls.push('stopPropagation'),
  };
  assert.equal(handleTerminalPasteEvent(event, (text) => calls.push(text)), true);
  assert.deepEqual(calls, ['preventDefault', 'stopPropagation', 'PASTE_CHECK_123']);

  const emptyCalls = [];
  const empty = {
    clipboardData: { getData: () => '' },
    preventDefault: () => emptyCalls.push('preventDefault'),
    stopPropagation: () => emptyCalls.push('stopPropagation'),
  };
  assert.equal(handleTerminalPasteEvent(empty, (text) => emptyCalls.push(text)), false);
  assert.deepEqual(emptyCalls, []);
});

test('the shared terminal screen uses refs so tab switches never write to the old PTY', () => {
  assert.match(screen, /const terminalIdRef = React\.useRef\(terminalId\);/);
  assert.match(screen, /const translationRef = React\.useRef\(t\);/);
  assert.match(screen, /terminalIdRef\.current = terminalId;/);
  assert.match(screen, /translationRef\.current = t;/);
  assert.match(screen, /const currentTerminalId = terminalIdRef\.current;/);
  assert.match(screen, /node\.addEventListener\('paste', paste, true\);/);
  assert.match(screen, /removePaste = \(\) => node\.removeEventListener\('paste', paste, true\);/);
});
