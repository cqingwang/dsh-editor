import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(root, 'lib/client.js'), 'utf8');
const controller = readFileSync(join(root, 'src/client/controller.ts'), 'utf8');

function cssRule(selector) {
  const marker = `'${selector} {',`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `missing rule: ${selector}`);
  const end = source.indexOf("      '}',", start);
  assert.notEqual(end, -1, `unterminated rule: ${selector}`);
  return source.slice(start, end + "      '}',".length);
}

test('the composer remains sticky inside the host scrollport', () => {
  /* The host's active-phase layout pins the composer with `position: sticky;
     bottom: 0`. Converting that to absolute positioning anchored the input to the
     chat body's full content height, so scrolling carried it off screen. */
  const block = cssRule('[data-dsh-editor-active] [data-composer-seat]');
  assert.match(block, /position: sticky !important;/);
  assert.match(block, /bottom: 0 !important;/);
  assert.match(block, /margin-top: auto !important;/);
  assert.doesNotMatch(block, /position: absolute !important;/);
});

test('the seat keeps the chat column geometry without a percentage-width child', () => {
  const block = cssRule('[data-dsh-editor-active] [data-composer-seat]');
  assert.match(block, /width: var\(--dsh-editor-chat-width, 35%\) !important;/);
  assert.match(block, /margin-left: var\(--dsh-editor-chat-offset, 65%\) !important;/);
  assert.match(block, /margin-right: 0 !important;/);
});

test('a blank-session hero column nested under conversation.view keeps the chat width', () => {
  /* DSH 0.3.0-rc.2 inserts display:contents anchors between the session slot
     and the view item; a direct-child-only rule no longer claims the column. */
  assert.match(
    source,
    /'\[data-dsh-editor-active\] \[data-slot="conversation.session"\] > div,',/,
  );
  assert.match(
    source,
    /'\[data-dsh-editor-active\] \[data-slot="conversation.session"\] \[data-slot="conversation.view"\] > div \{',/,
  );
});

test('the host structural scrollport remains the transcript scroller', () => {
  const block = cssRule('[data-dsh-editor-active] [data-conversation-scroll]');
  assert.match(block, /overflow-x: hidden !important;/);
  assert.match(block, /overflow-y: auto !important;/);
  assert.doesNotMatch(block, /overflow: hidden !important;/);
  assert.doesNotMatch(block, /position: relative !important;/);
});

test('the active scrollport drops the host end gutter so the chat width has one basis', () => {
  /* Session Panel docking publishes padding-inline-end on scrollBody from its own
     content model; that padding shrinks the containing block of the percentage
     view column when the left sidebar collapses. */
  const start = source.indexOf("'[data-dsh-editor-active] [data-conversation-scroll] {'");
  const end = source.indexOf("'[data-dsh-editor-active] [data-conversation-scroll] [data-slot=\"conversation.session\"] {'", start);
  assert.ok(start >= 0 && end > start);
  const region = source.slice(start, end);
  assert.match(region, /'  padding-inline-end: 0 !important;'/);
  assert.doesNotMatch(region, /padding-inline-end: var\(--dsh-chat-end-inset/);
});

test('chat scrolling is driven through the stable host data attribute', () => {
  /* Hash-named CSS modules change between host builds. Searching for the old
     `.kiGsTW_viewArea` silently returned null, so automatic pinning and the
     down-arrow badge no longer worked while the transcript appeared fine. */
  assert.match(controller, /function chatScrollArea\(/);
  assert.match(controller, /querySelector<HTMLElement>\(':scope > \[data-conversation-scroll\]'\)/);
  const behaviour = controller.slice(
    controller.indexOf('function chatScrollArea('),
    controller.indexOf('/**', controller.indexOf('function chatScrollArea(') + 1),
  );
  assert.doesNotMatch(behaviour, /\.kiGsTW_viewArea/);
});

test('the transcript is not capped to one viewport', () => {
  /* The scrollport lets its children grow. Forcing the session slot and View area
     to height:100% clips long messages instead of producing a scroll range. */
  const sessionBlock = cssRule(
    '[data-dsh-editor-active] [data-conversation-scroll] [data-slot="conversation.session"]',
  );
  assert.match(sessionBlock, /flex: none !important;/);
  assert.doesNotMatch(sessionBlock, /height: 100% !important;/);
});

test('the transcript stays in normal flow inside the scrollport', () => {
  /* The session slot and View area must contribute their expanded height to the
     scroll range. Capping either at the viewport clips messages behind the input. */
  for (const selector of [
    "'[data-dsh-editor-active] [data-conversation-scroll] [data-slot=\"conversation.session\"] > div {',",
    "'[data-dsh-editor-active] [data-conversation-scroll] [data-slot=\"conversation.session\"] > div > div {',",
  ]) {
    const block = cssRule(selector.slice(1, -3).trimEnd());
    assert.match(block, /flex: none !important;/);
    assert.match(block, /min-height: auto !important;/);
    assert.doesNotMatch(block, /height: 100% !important;/);
    assert.doesNotMatch(block, /overflow/);
  }
});

test('neither host hash class is used as a layout or scroll hook', () => {
  assert.doesNotMatch(controller, /querySelector(?:<[^>]+>)?\(['"`]\.kiGsTW_viewArea/);
  assert.doesNotMatch(source, /'\[data-dsh-editor-active\][^']*\.kiGsTW_viewArea/);
  assert.doesNotMatch(source, /'\[data-dsh-editor-active\][^']*\.tnXGgG_column/);
});
