import assert from 'node:assert/strict';
import test from 'node:test';

import { workspaceRootForRequest } from '../lib/index.js';

test('DSH 0.4 workspace ids resolve through their default environment', () => {
  const asked = [];
  const resolved = workspaceRootForRequest({
    sessions: {
      get: () => {
        throw new Error('session lookup must not run');
      },
    },
    workingDirectory: { get: () => '/wrong/session/root' },
    workspaceRegistry: {
      list: () => [{ id: 'workspace-a', title: 'project-a', defaultEnvironmentId: 'env-a' }],
      environments: {
        mainDirectory: (environmentId) => {
          asked.push(environmentId);
          return '/private/tmp/project-a';
        },
      },
    },
    sessionId: '',
    workspaceId: 'workspace-a',
  });
  assert.equal(resolved, '/private/tmp/project-a');
  assert.deepEqual(asked, ['env-a']);
});

test('a workspace without a resolvable environment is still refused', () => {
  assert.throws(
    () =>
      workspaceRootForRequest({
        sessions: { get: () => undefined },
        workingDirectory: null,
        workspaceRegistry: {
          list: () => [{ id: 'workspace-a', defaultEnvironmentId: 'env-missing' }],
          environments: { mainDirectory: () => '/wrong/environment' },
        },
        sessionId: '',
        workspaceId: 'workspace-b',
      }),
    /not registered/,
  );
  assert.throws(
    () =>
      workspaceRootForRequest({
        sessions: { get: () => undefined },
        workingDirectory: null,
        workspaceRegistry: {
          list: () => [{ id: 'workspace-a', defaultEnvironmentId: 'env-missing' }],
          environments: {
            mainDirectory: () => {
              throw new Error('environment unknown');
            },
          },
        },
        sessionId: '',
        workspaceId: 'workspace-a',
      }),
    /not registered/,
  );
});
