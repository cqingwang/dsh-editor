import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const panel = await readFile(new URL('../src/client/components/project/ProjectPanel.tsx', import.meta.url), 'utf8');
const workspace = await readFile(new URL('../src/client/editor-workspace.tsx', import.meta.url), 'utf8');

test('drag completion auto-refreshes without turning the result into a refreshable error', () => {
  const start = workspace.indexOf('const moveEntry =');
  assert.notEqual(start, -1);
  const block = workspace.slice(start, workspace.indexOf('/* Resolve one conflicted file', start));

  const refreshAt = block.indexOf('await refreshTree();');
  const noticeAt = block.indexOf('return moveNotice;');
  assert.ok(refreshAt >= 0 && noticeAt > refreshAt, 'the notice must follow the automatic tree refresh');
  assert.doesNotMatch(block, /setTreeError\(moveNotice\)/u);
  assert.match(block, /if \(plan\.intoSelf\.length > 0\) return t\('editor\.moveIntoSelf'\);/u);
  assert.match(block, /if \(plan\.conflicts\.length > 0\) return t\('editor\.moveConflict'/u);
  assert.match(panel, /const \[moveNotice, setMoveNotice\] = React\.useState<string \| null>\(null\);/u);
  assert.match(panel, /void onDropMove\(sources, destination\)/u);
});

test('upload, search-index, error and drag-result notices share one bottom notice bar', () => {
  const fileTreeAt = panel.indexOf('      <FileTreeView');
  const barAt = panel.indexOf('<ProjectNoticeBar notices={projectNotices} />');
  assert.ok(fileTreeAt >= 0 && barAt > fileTreeAt, 'the notice bar must follow the tree');
  assert.match(panel, /function ProjectNoticeBar\(\{ notices \}: \{ notices: ProjectNotice\[\] \}\)/u);
  assert.match(panel, /fontSize: EDITOR_FONT_SIZE_SCALE\.symbol/u);
  assert.equal((panel.match(/function ProjectNoticeBar\(/g) ?? []).length, 1);
  assert.equal((panel.match(/data-dsh-project-notice-bar=''/g) ?? []).length, 1);
  assert.equal((panel.match(/role='progressbar'/g) ?? []).length, 1);
  assert.equal((panel.match(/projectNotices\.push\(/g) ?? []).length, 4);

  for (const id of ["id: 'tree-error'", "id: 'tree-notice'", "id: 'upload-progress'", "id: 'search-index-progress'"]) {
    const at = panel.indexOf(id);
    assert.ok(at > 0 && at < barAt, `${id} must feed the shared notice bar`);
  }
  assert.equal((panel.match(/'data-dsh-project-index-progress'/g) ?? []).length, 1);
  assert.equal((panel.match(/'data-dsh-upload-cancel'/g) ?? []).length, 1);
  assert.equal((panel.match(/'data-dsh-index-cancel'/g) ?? []).length, 1);
});

test('the shared notice bar renders actions only when a notice supplies one', () => {
  assert.match(panel, /notice\.action === undefined \? null : \(/u);
  assert.match(panel, /progress === undefined \? null : \(/u);

  const errorAt = panel.indexOf("id: 'tree-error'");
  const noticeAt = panel.indexOf("id: 'tree-notice'");
  const uploadAt = panel.indexOf("id: 'upload-progress'");
  assert.ok(errorAt >= 0 && noticeAt > errorAt && uploadAt > noticeAt);
  assert.match(panel.slice(errorAt, noticeAt), /t\('editor\.refresh'\)/u);
  assert.doesNotMatch(panel.slice(noticeAt, uploadAt), /action:/u);
  assert.doesNotMatch(panel.slice(noticeAt, uploadAt), /t\('editor\.refresh'\)/u);
});
