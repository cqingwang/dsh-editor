import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { loadTypeScriptModule } from './ts-source.mjs';

const root = new URL('../', import.meta.url);
const modelSource = await readFile(new URL('src/client/components/editor/editor-theme-model.ts', root), 'utf8');
const styleModelSource = await readFile(new URL('src/client/components/editor/editor-style-model.ts', root), 'utf8');
const injectedCss = await readFile(new URL('src/client/injected-css.ts', root), 'utf8');
const editorCoreSource = await readFile(new URL('src/client/editor-core.ts', root), 'utf8');
const helpers = loadTypeScriptModule(modelSource, [
  'IDEA_LIGHT_THEME_ID',
  'IDEA_LIGHT_TOKEN_COLORS',
  'ideaLightSemanticDecorationRules',
  'ideaLightTokenRules',
]);
const styleHelpers = loadTypeScriptModule(styleModelSource, ['IDEA_LIGHT_EDITOR_CHROME']);

test('IDEA Light palette keeps the observed semantic colors', () => {
  assert.equal(helpers.IDEA_LIGHT_THEME_ID, 'dsh-editor-idea-light');
  assert.deepEqual(
    {
      keyword: helpers.IDEA_LIGHT_TOKEN_COLORS.keyword,
      string: helpers.IDEA_LIGHT_TOKEN_COLORS.string,
      number: helpers.IDEA_LIGHT_TOKEN_COLORS.number,
      comment: helpers.IDEA_LIGHT_TOKEN_COLORS.comment,
      localVariable: helpers.IDEA_LIGHT_TOKEN_COLORS.localVariable,
      globalVariable: helpers.IDEA_LIGHT_TOKEN_COLORS.globalVariable,
      method: helpers.IDEA_LIGHT_TOKEN_COLORS.method,
      property: helpers.IDEA_LIGHT_TOKEN_COLORS.property,
      typeParameter: helpers.IDEA_LIGHT_TOKEN_COLORS.typeParameter,
      annotation: helpers.IDEA_LIGHT_TOKEN_COLORS.annotation,
      jsxComponent: helpers.IDEA_LIGHT_TOKEN_COLORS.jsxComponent,
      class: helpers.IDEA_LIGHT_TOKEN_COLORS.class,
      interface: helpers.IDEA_LIGHT_TOKEN_COLORS.interface,
      enum: helpers.IDEA_LIGHT_TOKEN_COLORS.enum,
      typeAlias: helpers.IDEA_LIGHT_TOKEN_COLORS.typeAlias,
      typeReference: helpers.IDEA_LIGHT_TOKEN_COLORS.typeReference,
    },
    {
      keyword: '0033b3',
      string: '067d17',
      number: '1750eb',
      comment: '8c8c8c',
      localVariable: '2a8c7c',
      globalVariable: '830091',
      method: '914c07',
      property: '871094',
      typeParameter: '007e8a',
      annotation: '9e880d',
      jsxComponent: 'b21dbf',
      class: '000000',
      interface: '000000',
      enum: '000000',
      typeAlias: '000000',
      typeReference: '660e7a',
    },
  );
});

test('the grammar rules carry the IDEA font styles with the palette', () => {
  const rules = helpers.ideaLightTokenRules();
  const byToken = new Map(rules.map((rule) => [rule.token, rule]));
  assert.deepEqual(byToken.get('keyword'), {
    token: 'keyword',
    foreground: '0033b3',
  });
  assert.deepEqual(byToken.get('comment'), {
    token: 'comment',
    foreground: '8c8c8c',
    fontStyle: 'italic',
  });
  assert.deepEqual(byToken.get('ideaGlobalVariable'), {
    token: 'ideaGlobalVariable',
    foreground: '830091',
    fontStyle: 'italic',
  });
  assert.equal(byToken.get('ideaMethod').foreground, '914c07');
  assert.equal(byToken.get('ideaParameter').foreground, '000000');
  assert.equal(byToken.get('ideaClass').fontStyle, undefined);
  assert.equal(byToken.get('ideaClass').foreground, '000000');
  assert.equal(byToken.get('ideaInterface').foreground, '000000');
  assert.equal(byToken.get('ideaTypeAlias').foreground, '000000');
  assert.equal(byToken.get('ideaTypeReference').foreground, '660e7a');
  assert.equal(byToken.get('ideaJsxComponent').foreground, 'b21dbf');
  assert.deepEqual(byToken.get('ideaAnnotation'), {
    token: 'ideaAnnotation',
    foreground: '9e880d',
  });
  assert.deepEqual(byToken.get('ideaFunction'), {
    token: 'ideaFunction',
    foreground: '000000',
    fontStyle: 'italic',
  });
  assert.deepEqual(byToken.get('ideaConstant'), {
    token: 'ideaConstant',
    foreground: '871094',
    fontStyle: 'italic',
  });
});

test('IDEA Light code token rules never use bold fontStyle', () => {
  const boldTokens = helpers.ideaLightTokenRules().filter((rule) => /bold/u.test(rule.fontStyle ?? ''));
  assert.deepEqual(boldTokens, []);
});

test('every Monaco token color uses the six-digit color format it accepts', () => {
  const invalid = helpers
    .ideaLightTokenRules()
    .filter((rule) => !/^#?[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/u.test(rule.foreground ?? ''));
  assert.deepEqual(invalid, []);
  assert.equal(helpers.IDEA_LIGHT_TOKEN_COLORS.escape, '0037a6');
});

test('shared code surfaces force the shared 500 weight even for unlisted Monaco tokens', () => {
  assert.match(
    injectedCss,
    /\[data-dsh-editor-workspace\] \.monaco-editor \.view-lines \.view-line \*,[\s\S]*?\[data-dsh-editor-workspace\] \.dsh-editor-code-preview-line[\s\S]*?font-weight: \$\{EDITOR_BASE_FONT_WEIGHT\} !important;/u,
  );
});

test('shared code surfaces force the shared 500 weight on Monaco line containers and every descendant', () => {
  assert.match(
    injectedCss,
    /\[data-dsh-editor-workspace\] \.monaco-editor \.view-lines \.view-line,[\s\S]*?\[data-dsh-editor-workspace\] \.monaco-editor \.view-lines \.view-line \*,[\s\S]*?font-weight: \$\{EDITOR_BASE_FONT_WEIGHT\} !important;/u,
  );
});

test('Monaco line numbers use the same shared code weight as the editor text', () => {
  assert.match(
    injectedCss,
    /\[data-dsh-editor-workspace\] \.monaco-editor \.margin-view-overlays,[\s\S]*?\[data-dsh-editor-workspace\] \.monaco-editor \.margin-view-overlays \*,[\s\S]*?font-weight: \$\{EDITOR_BASE_FONT_WEIGHT\} !important;/u,
  );
});

test('annotate source rows force the shared code weight through the shared surface gate', () => {
  assert.match(
    injectedCss,
    /\[data-dsh-editor-workspace\] \.dsh-editor-annotate-code,[\s\S]*?\[data-dsh-editor-workspace\] \.dsh-editor-annotate-code \* \{[\s\S]*?font-weight: \$\{EDITOR_BASE_FONT_WEIGHT\} !important;/u,
  );
});

test('editor UI and native controls inherit the shared global 500 weight', () => {
  assert.match(injectedCss, /--dsh-editor-font-weight: \$\{EDITOR_BASE_FONT_WEIGHT\}/u);
  assert.match(injectedCss, /font-weight: var\(--dsh-editor-font-weight, 500\);/u);
  assert.match(
    injectedCss,
    /\[data-dsh-editor-workspace\] button,[\s\S]*?\[data-dsh-editor-workspace\] select \{[\s\S]*?font-weight: inherit;/u,
  );
});

test('lightweight preview colorizer explicitly uses the shared editor theme', async () => {
  const commitDomain = await readFile(new URL('src/client/commit.ts', root), 'utf8');
  assert.match(commitDomain, /ensureEditorTheme/u);
  assert.match(commitDomain, /monaco\.editor\.setTheme\(ensureEditorTheme\(monaco\)\)/u);
});

test('semantic decoration classes are installed by the shared stylesheet', () => {
  const rules = helpers.ideaLightSemanticDecorationRules().join('\n');
  assert.match(rules, /\.dsh-idea-token-variable \{[\s\S]*?color: #2a8c7c !important;/u);
  assert.match(rules, /\.dsh-idea-token-method \{[\s\S]*?color: #914c07 !important;/u);
  assert.match(rules, /\.dsh-idea-token-function \{[\s\S]*?color: #000000 !important; font-style: italic;/u);
  assert.match(rules, /\.dsh-idea-token-global-variable \{[\s\S]*?color: #830091 !important; font-style: italic;/u);
  assert.match(injectedCss, /\.\.\.ideaLightSemanticDecorationRules\(\)/u);
});

test('editor surfaces consume the shared IDEA Light theme instead of raw vs', async () => {
  const core = await readFile(new URL('src/client/editor-core.ts', root), 'utf8');
  const repositoryVersion = await readFile(
    new URL('src/client/components/diff/RepositoryVersionPreview.tsx', root),
    'utf8',
  );
  const diff = await readFile(new URL('src/client/components/diff/DiffPreview.tsx', root), 'utf8');

  assert.match(core, /ensureEditorTheme\(monaco\)/u);
  assert.match(core, /ensureIdeaLightSemanticTokens\(monaco\)/u);
  assert.match(core, /registerDocumentRangeSemanticTokensProvider/u);
  assert.match(core, /provideDocumentRangeSemanticTokens/u);
  assert.match(core, /getValueInRange\(expandedRange\)/u);
  assert.match(core, /semanticTokenLineWindow/u);
  assert.match(core, /end - start \+ 1/u);
  assert.match(core, /'rust'/u);
  assert.match(core, /'java'/u);
  assert.match(core, /'cpp'/u);
  assert.match(core, /'semanticHighlighting\.enabled': true/u);
  assert.match(core, /rules:\s*base === 'vs' \? ideaLightTokenRules\(\) : \[\]/u);
  assert.match(repositoryVersion, /theme:\s*ensureEditorTheme\(monaco\)/u);
  assert.match(repositoryVersion, /'semanticHighlighting\.enabled': true/u);
  assert.match(diff, /theme:\s*ensureDiffTheme\(monaco\)/u);
  assert.match(diff, /'semanticHighlighting\.enabled': true/u);
});

test('IDEA Light inlay hints use the screenshot gray pill and stay enabled', () => {
  assert.equal(styleHelpers.IDEA_LIGHT_EDITOR_CHROME.inlayHintForeground, '#7a7a7a');
  assert.equal(styleHelpers.IDEA_LIGHT_EDITOR_CHROME.inlayHintBackground, '#f6f6f6');
  assert.match(
    editorCoreSource,
    /'editorInlayHint\.foreground': IDEA_LIGHT_EDITOR_CHROME\.inlayHintForeground/u,
  );
  assert.match(editorCoreSource, /'editorInlayHint\.typeBackground': IDEA_LIGHT_EDITOR_CHROME\.inlayHintBackground/u);
  assert.match(editorCoreSource, /inlayHints:\s*\{\s*enabled:\s*'on',\s*padding:\s*true\s*\}/u);
});
