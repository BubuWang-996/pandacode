import test from 'node:test';
import assert from 'node:assert/strict';
import { advertisedModelsOnly, modelEndpointLabels } from '../src/model-catalog.ts';
import { approvalMode, approvalModes } from '../src/approval-modes.ts';

test('advertisedModelsOnly restricts Antigravity along with GitHub Copilot and Devin', () => {
  assert.equal(advertisedModelsOnly('antigravity'), true);
  assert.equal(advertisedModelsOnly('github-copilot'), true);
  assert.equal(advertisedModelsOnly('devin'), true);
  assert.equal(advertisedModelsOnly('claude'), false);
  assert.equal(advertisedModelsOnly('codex'), false);
});

test('approvalModes describes Antigravity native ACP modes instead of generic fallbacks', () => {
  const modes = approvalModes('antigravity');
  assert.deepEqual(modes.map(mode => mode.id), ['ask', 'auto', 'plan', 'full']);

  const byId = new Map(modes.map(mode => [mode.id, mode]));
  assert.match(byId.get('ask').description, /Antigravity 默认模式/i);
  assert.doesNotMatch(byId.get('ask').description, /使用 CLI 的正常规则/i);

  assert.match(byId.get('auto').description, /Antigravity 自动批准编辑模式/i);
  assert.doesNotMatch(byId.get('auto').description, /自动批准服务端提供的编辑请求/i);

  assert.match(byId.get('plan').description, /Antigravity 计划模式/i);
  assert.doesNotMatch(byId.get('plan').description, /实施前先调查并起草计划/i);

  assert.match(byId.get('full').description, /Antigravity 的 Auto 模式/i);
  assert.match(byId.get('full').description, /自动批准权限请求/i);
  assert.doesNotMatch(byId.get('full').description, /--dangerously-skip-permissions/);
  assert.match(byId.get('full').description, /服务端限制仍适用/i);

  for (const id of ['ask', 'auto', 'plan', 'full']) {
    assert.deepEqual(approvalMode('antigravity', id), byId.get(id));
  }
});

test('OpenCode endpoint labels keep known names, literal prefixes and collision IDs', () => {
  const models = [
    { id: 'opencode-go/argon', name: 'Argon' },
    { id: 'opencode/argon', name: 'Argon' },
    { id: 'opencode-zen/other', name: 'Other' },
    { id: 'zen/other', name: 'Other' },
    { id: 'Custom-Endpoint/argon/v2', name: 'Argon' },
    { id: 'default', name: 'Default' },
    { id: 'unqualified', name: 'Unqualified' },
  ];
  assert.deepEqual([...modelEndpointLabels('opencode', models)], [
    ['opencode-go/argon', 'OpenCode Go'],
    ['opencode/argon', 'OpenCode Zen'],
    ['opencode-zen/other', 'OpenCode Zen · opencode-zen/other'],
    ['zen/other', 'OpenCode Zen · zen/other'],
    ['Custom-Endpoint/argon/v2', 'Custom-Endpoint'],
  ]);
  assert.deepEqual([...modelEndpointLabels('codex', models)], []);
});
