import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { workspaceFileOperations } from '../lib/index.js';

test('Project listings distinguish IDEA exclusions from Git ignores', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-editor-idea-exclusions-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, '.idea', 'modules'), { recursive: true });
  await mkdir(join(root, 'library'));
  await mkdir(join(root, 'node_modules'));
  await mkdir(join(root, 'dist'));
  await mkdir(join(root, 'ordinary'));
  await writeFile(join(root, 'ignored.log'), 'ignored\n');
  await writeFile(join(root, '.gitignore'), 'node_modules/\ndist/\nignored.log\n');
  await writeFile(
    join(root, '.idea', 'modules', 'workspace.iml'),
    `<module version="4"><component name="AdditionalModuleElements"><content url="file://$MODULE_DIR$/../.."><excludeFolder url="file://$MODULE_DIR$/../../library" /></content></component></module>`,
  );
  execFileSync('git', ['init', '-q', root]);

  const listing = await workspaceFileOperations.list(root, '', { showHidden: true, showExcluded: true, projectMetadata: true });
  const byName = new Map(listing.entries.map((entry) => [entry.name, entry]));
  assert.equal(byName.get('library')?.ideaExcluded, true);
  assert.equal(byName.get('node_modules')?.ideaExcluded, true);
  assert.equal(byName.get('node_modules')?.gitIgnored, true);
  assert.notEqual(byName.get('dist')?.ideaExcluded, true);
  assert.equal(byName.get('dist')?.gitIgnored, true);
  assert.notEqual(byName.get('ordinary')?.ideaExcluded, true);
  assert.equal(byName.get('ordinary')?.gitIgnored, undefined);
  assert.equal(byName.get('ignored.log')?.gitIgnored, true);
  assert.notEqual(byName.get('ignored.log')?.ideaExcluded, true);
});

test('metadata-free internal listings do not read Project exclusion metadata', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-editor-list-metadata-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'nested'));
  const listing = await workspaceFileOperations.list(root, '', { metadata: false });
  assert.ok(listing.entries.every((entry) => entry.ideaExcluded === undefined && entry.gitIgnored === undefined));
});

test('Gradle and Node project folders follow IDEA dynamic exclusion without recoloring every Git ignore', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-editor-idea-generated-exclusions-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const name of ['.gradle', '.idea', 'dist', 'log', 'node_modules', 'source']) {
    await mkdir(join(root, name));
  }
  await writeFile(join(root, '.gitignore'), '.gradle\n.idea\ndist\nlog\nnode_modules\n');
  await writeFile(join(root, 'settings.gradle'), "rootProject.name = 'fixture'\n");
  await writeFile(join(root, 'package.json'), '{"name":"fixture"}\n');
  execFileSync('git', ['init', '-q', root]);

  const listing = await workspaceFileOperations.list(root, '', {
    showHidden: true,
    showExcluded: true,
    projectMetadata: true,
  });
  const byName = new Map(listing.entries.map((entry) => [entry.name, entry]));
  for (const name of ['.gradle', 'node_modules']) {
    assert.equal(byName.get(name)?.ideaExcluded, true, `${name} should carry IDEA's generated exclusion state`);
    assert.equal(byName.get(name)?.gitIgnored, true);
  }
  for (const name of ['.idea', 'dist', 'log']) {
    assert.notEqual(byName.get(name)?.ideaExcluded, true, `${name} is Git ignored but not IDEA excluded`);
    assert.equal(byName.get(name)?.gitIgnored, true);
  }
});
