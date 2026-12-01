import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const playwrightRoot = '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright';
const chromium = existsSync(playwrightRoot)
  ? (await import(`${join(playwrightRoot, 'index.mjs')}`)).chromium
  : null;
const executablePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const skip = chromium === null || !existsSync(executablePath) ? 'Chromium is unavailable' : false;

/* These are the real structural rules from @deepseek-ai/dsh-client-ui-conversation.
   The module hash in front of each class varies between host builds, so this fixture
   pins the relationships the plugin must honour instead of one build's class name. */
const HOST_SHAPE = `
  html, body { margin: 0; width: 100%; height: 100%; }
  body { font: 14px sans-serif; }
  [data-dsh-editor-active], [data-slot="main.conversation"] { width: 100%; height: 100%; min-height: 0; }
  .root { display: flex; flex-direction: column; flex: 1; min-width: 0; height: 100%; position: relative; }
  .header { box-sizing: border-box; flex: none; min-height: 76px; }
  .viewArea { display: flex; flex-direction: column; flex: 1; min-height: 0; }
  .composerStack { display: flex; flex-direction: column; gap: 6px; }
  .composerSeat { display: flex; flex-direction: column; flex: none; }
  .root[data-phase=active] { overflow: hidden; }
  .body {
    display: flex; flex: 1; flex-direction: column; min-height: 0; position: relative;
    --dsh-chat-content-width: min(calc(100% - 32px), 920px);
    --dsh-composer-side-clearance: 8px;
  }
  .embeddedBody { overflow: hidden; }
  .scrollBody {
    display: flex; flex: 1; flex-direction: column; min-height: 0;
    height: 0;
    overflow-y: auto; position: relative;
  }
  .root[data-phase=active] .viewArea,
  .embeddedBody[data-content-phase=active] .viewArea { flex: 1 0 auto; min-height: auto; }
  .root[data-phase=active] .composerSeat,
  .embeddedBody[data-content-phase=active] .composerSeat {
    z-index: 9; margin-top: auto; position: sticky; bottom: 0;
    overflow-anchor: none;
  }
  .transcript { display: flex; flex-direction: column; padding: 16px; height: 1800px; background: #fafafa; }
  .composer { height: 132px; box-sizing: border-box; border: 2px solid #36f; background: white; }
  .scrollBody[data-width="chat-only"] > [data-slot="conversation.session"] > .viewArea { width: 35%; margin-left: 65%; }
  .scrollBody[data-width="chat-only"] > [data-composer-seat] {
    width: 35%; margin-left: 65%; margin-right: 0;
  }
  /* The host slot wrapper is display:contents; the rendered View below it owns
     the chat column's width so the editor remains outside this subtree. */
  [data-dsh-editor-active] [data-conversation-scroll] [data-slot="conversation.session"] {
    display: contents;
    flex: none;
    width: 35%; margin-left: 65%; position: relative; z-index: 2;
  }
  [data-dsh-editor-active] [data-conversation-scroll] [data-slot="conversation.session"] > div {
    display: block;
    flex: none;
    width: 35%; margin-left: 65%;
  }
`;

const HOST_MARKUP = `
  <div class="root" data-phase="active">
    <header class="header">Conversation header</header>
    <div class="body embeddedBody" data-conversation-content data-conversation-region="chat" data-content-phase="active">
      <div class="scrollBody" data-conversation-scroll>
        <div data-slot="conversation.session">
          <div class="viewArea">
            <div class="transcript" data-transcript>Long transcript</div>
          </div>
        </div>
        <div class="composerSeat" data-composer-seat data-conversation-region="composer">
          <div class="composerStack"><div class="composer">Message input</div></div>
        </div>
      </div>
    </div>
  </div>
`;

const PLUGIN_FIXTURE_CSS = `
  [data-plugin-active] [data-composer-seat] {
    position: sticky !important;
    bottom: 0 !important;
    margin-top: auto !important;
    width: 35% !important;
    margin-left: 65% !important;
    margin-right: 0 !important;
    z-index: 4 !important;
  }
  [data-plugin-active] [data-conversation-scroll] {
    overflow-x: hidden !important;
    overflow-y: auto !important;
    z-index: 1 !important;
  }
  [data-plugin-active] [data-conversation-scroll] [data-slot="conversation.session"] {
    flex: none !important;
  }
  [data-plugin-active] [data-conversation-scroll] [data-slot="conversation.session"] > div {
    flex: none !important;
    min-height: auto !important;
  }
  [data-plugin-active] [data-conversation-scroll] [data-slot="conversation.session"] > div > div {
    flex: none !important;
    min-height: auto !important;
  }
`;

function assertComposerAtViewportBottom(metrics) {
  assert.ok(metrics.scrollHeight > metrics.clientHeight, 'the fixture must render a scrollable transcript');
  assert.ok(Math.abs(metrics.composerBottom - metrics.viewportBottom) <= 1.01, 'the input must end at the visible bottom');
  assert.ok(Math.abs(metrics.composerLeft - metrics.chatLeft) <= 1.01, 'the input must align with the chat column');
  assert.ok(Math.abs(metrics.composerWidth - metrics.chatWidth) <= 1.01, 'the input must span the chat column');
}

async function measure(page, scrollTo) {
  return page.evaluate(({ scrollTo }) => {
    const scroller = document.querySelector('[data-conversation-scroll]');
    const composer = document.querySelector('[data-composer-seat]');
    const view = document.querySelector('[data-slot="conversation.session"] > div');
    if (!(scroller instanceof HTMLElement) || !(composer instanceof HTMLElement) || !(view instanceof HTMLElement)) {
      throw new Error('fixture is missing a host layout element');
    }
    scroller.scrollTop = scrollTo === 'end' ? scroller.scrollHeight : 0;
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
      const column = composer.getBoundingClientRect();
      const chat = view.getBoundingClientRect();
      const scrollport = scroller.getBoundingClientRect();
      resolve({
        scrollTop: scroller.scrollTop,
        scrollHeight: scroller.scrollHeight,
        clientHeight: scroller.clientHeight,
        viewportBottom: scrollport.bottom,
        composerTop: column.top,
        composerBottom: column.bottom,
        composerLeft: column.left,
        composerWidth: column.width,
        chatLeft: chat.left,
        chatWidth: chat.width,
      });
    })));
  }, { scrollTo });
}

test(
  'the sticky composer stays at the visible bottom while a long transcript scrolls',
  { skip },
  async () => {
    const browser = await chromium.launch({ headless: true, executablePath });
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
      await page.setContent(
        `<!doctype html><html><head><meta charset="utf-8"><style>${HOST_SHAPE}</style></head>` +
          `<body data-plugin-active><div data-dsh-editor-active><div data-slot="main.conversation"><div class="root" data-phase="active">` +
          HOST_MARKUP +
          `</div></div></div><style>${PLUGIN_FIXTURE_CSS}</style></body></html>`,
      );

      /* At rest the host already pins the composer. */
      const start = await measure(page, 'start');
      assertComposerAtViewportBottom(start);

      /* This is the reported failure: the old absolute rule let wheel scrolling
         carry the composer off screen while the transcript remained scrollable. */
      const end = await measure(page, 'end');
      assert.ok(end.scrollTop > 0, 'the transcript must actually scroll');
      assertComposerAtViewportBottom(end);
      assert.ok(Math.abs(end.composerTop - start.composerTop) <= 1.01, 'the composer must not move vertically');
    } finally {
      await browser.close();
    }
  },
);

test(
  'absolute positioning reproduces the drifting composer failure',
  { skip },
  async () => {
    const browser = await chromium.launch({ headless: true, executablePath });
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
      await page.setContent(
        `<!doctype html><html><head><meta charset="utf-8"><style>${HOST_SHAPE}` +
          `[data-plugin-active] [data-composer-seat] { position: absolute !important; bottom: 0 !important; right: 0 !important; width: 35% !important; margin-left: 0 !important; }` +
          `[data-plugin-active] [data-conversation-scroll] { overflow: hidden !important; position: relative !important; }` +
          `[data-plugin-active] [data-conversation-scroll] [data-slot="conversation.session"] { height: 100% !important; }` +
          `[data-plugin-active] [data-conversation-scroll] [data-slot="conversation.session"] > div { height: 100% !important; min-height: 0 !important; }` +
          `</style></head><body data-plugin-active><div data-dsh-editor-active><div data-slot="main.conversation">` +
          HOST_MARKUP +
          `</div></div></body></html>`,
      );
      const start = await measure(page, 'start');
      const end = await measure(page, 'end');
      assert.ok(start.composerTop > end.composerTop + 100, 'the old layout must visibly drag the composer upward');
    } finally {
      await browser.close();
    }
  },
);
