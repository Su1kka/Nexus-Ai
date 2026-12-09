import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateAgentResult } from '../server/agent-contracts.mjs';
import { readWorkspaceSnapshot, createUnifiedDiff, isSafeWorkspacePath } from '../server/workspace.mjs';
import { applyApprovedProposal } from '../server/github-apply.mjs';
import { createTestPlan } from '../server/test-runner.mjs';
import { getProviderStatus, generateWithProvider } from '../server/providers.mjs';
import { getModelCatalog } from '../server/model-catalog.mjs';

let child;
let baseUrl;
let dataDir;

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

before(async () => {
  const port = await freePort();
  dataDir = await mkdtemp(join(tmpdir(), 'nexus-api-test-'));
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['server/index.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, NEXUS_HOST: '127.0.0.1', NEXUS_PORT: String(port), NEXUS_DATA_DIR: dataDir, NEXUS_ENABLE_PROVIDER_CALLS: 'false', NEXUS_GITHUB_TOKEN: '', NEXUS_GITHUB_REPOSITORY: '' },
    stdio: 'ignore'
  });

  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const response = await fetch(baseUrl + '/api/health');
      if (response.ok) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, 'API server should start within four seconds');
});

after(async () => {
  if (child && child.exitCode === null) child.kill('SIGTERM');
  if (dataDir) await rm(dataDir, { recursive: true, force: true });
});

test('NEXUS Bridge reports are stored locally and expose safe connection status', async () => {
  const statusResponse = await fetch(baseUrl + '/api/bridge/status');
  const status = await statusResponse.json();
  assert.equal(statusResponse.status, 200);
  assert.equal(status.configured, false);
  assert.equal(status.storage, 'local-only');

  const created = await fetch(baseUrl + '/api/bridge/reports', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'agent.completed',
      title: 'Developer report',
      summary: 'Prepared a reviewed implementation proposal.',
      agent: 'Developer',
      runId: 'test-run-bridge',
      payload: { files: ['src/App.jsx'], checks: ['unit tests'] }
    })
  });
  assert.equal(created.status, 201);
  const data = await created.json();
  assert.equal(data.report.title, 'Developer report');
  assert.equal(data.report.delivery.published, false);
  assert.equal(data.report.delivery.storage, 'local-only');

  const inbox = await (await fetch(baseUrl + '/api/bridge/reports')).json();
  assert.ok(inbox.reports.some(report => report.id === data.report.id));
  assert.equal(JSON.stringify(status).includes('TOKEN'), false);
});

test('NEXUS Bridge rejects empty report summaries', async () => {
  const response = await fetch(baseUrl + '/api/bridge/reports', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Empty report', summary: '   ' })
  });
  assert.equal(response.status, 400);
});

test('NEXUS Bridge retry endpoint refuses to publish without GitHub configuration', async () => {
  const response = await fetch(baseUrl + '/api/bridge/retry', { method: 'POST' });
  assert.equal(response.status, 503);
});

test('Tester history endpoint is available and reports no active run initially', async () => {
  const response = await fetch(baseUrl + '/api/test-runs');
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.running, false);
  assert.ok(Array.isArray(data.testRuns));
});

test('model catalog endpoint returns model metadata and provider readiness', async () => {
  const response = await fetch(baseUrl + '/api/models/catalog');
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.ok(data.models.some(model => model.provider === 'ollama'));
  assert.equal(data.providers.ollama.requiresKey, false);
  assert.equal(data.providerCallsEnabled, false);
});

test('health endpoint reports API readiness without exposing secrets', async () => {
  const response = await fetch(baseUrl + '/api/health');
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
  assert.equal(typeof data.providers.openai.configured, 'boolean');
  assert.equal(data.providers.openai.enabled, false);
  assert.equal(data.providerCallsEnabled, false);
  assert.equal(JSON.stringify(data).includes('sk-'), false);
});

test('tasks are created and persisted in API state', async () => {
  const created = await fetch(baseUrl + '/api/tasks', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Test persistence' })
  });
  assert.equal(created.status, 201);
  const data = await created.json();
  assert.equal(data.task.title, 'Test persistence');

  const stateResponse = await fetch(baseUrl + '/api/state');
  const state = await stateResponse.json();
  assert.ok(state.tasks.some(task => task.id === data.task.id));
});

test('approval decisions are recorded and create a task only when approved', async () => {
  const created = await fetch(baseUrl + '/api/approvals', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Approved change', detail: 'Test only', agent: 'Tester' })
  });
  assert.equal(created.status, 201);
  const { approval } = await created.json();

  const decision = await fetch(baseUrl + '/api/approvals/' + approval.id + '/decision', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ decision: 'approved' })
  });
  assert.equal(decision.status, 200);
  const result = await decision.json();
  assert.ok(result.state.tasks.some(task => task.title === 'Approved change'));
  assert.ok(!result.state.approvals.some(item => item.id === approval.id));
});


test('orchestrator creates an explicit preview plan without calling external models', async () => {
  const response = await fetch(baseUrl + '/api/orchestrator/plan', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ objective: 'Добавить поиск по задачам', brain: 'Claude' })
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.mode, 'preview-only');
  assert.equal(data.plan.objective, 'Добавить поиск по задачам');
  assert.equal(data.plan.steps.length, 5);
  assert.ok(data.plan.steps.some(step => step.agent === 'ProductAnalyst'));
  assert.match(data.plan.explanation, /не ответ языковой модели/);
});

test('orchestrator run is marked simulated and creates role tasks', async () => {
  const response = await fetch(baseUrl + '/api/orchestrator/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ objective: 'Подготовить систему памяти', brain: 'ChatGPT' })
  });
  assert.equal(response.status, 201);
  const data = await response.json();
  assert.equal(data.run.mode, 'simulated');
  assert.equal(data.run.status, 'preview');
  assert.equal(data.run.steps.length, 5);
  assert.match(data.run.explanation, /не запускались/);
  assert.ok(data.state.tasks.some(task => task.title === 'Уточнить требования и архитектуру'));

  const history = await fetch(baseUrl + '/api/orchestrator/runs');
  const historyData = await history.json();
  assert.ok(historyData.runs.some(run => run.id === data.run.id));
});



test('per-agent model assignments are validated and persisted without exposing API keys', async () => {
  const response = await fetch(baseUrl + '/api/settings/agents', {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agentModels: {
      Architect: { provider: 'openai', model: 'gpt-4.1-mini' },
      ProductAnalyst: { provider: 'gemini', model: 'gemini-2.0-flash' },
      Developer: { provider: 'deepseek', model: 'deepseek-flash' },
      Reviewer: { provider: 'groq', model: 'openai/gpt-oss-120b' },
      Tester: { provider: 'qwen', model: 'qwen-plus' }
    } })
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.agentModels.Developer.provider, 'deepseek');
  assert.equal(JSON.stringify(data).includes('API_KEY'), false);
  const state = await (await fetch(baseUrl + '/api/state')).json();
  assert.equal(state.agentModels.Reviewer.model, 'openai/gpt-oss-120b');
});

test('shared project context is saved and returned', async () => {
  const response = await fetch(baseUrl + '/api/orchestrator/context', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content: 'Use small modules and keep approvals manual.', source: 'Руководитель' })
  });
  assert.equal(response.status, 201);
  const data = await response.json();
  assert.equal(data.entry.content, 'Use small modules and keep approvals manual.');
  assert.ok(data.context.some(item => item.id === data.entry.id));
});

test('agent result must satisfy its role contract and wait for human approval', async () => {
  const runResponse = await fetch(baseUrl + '/api/orchestrator/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ objective: 'Проверить workflow', brain: 'Ручной режим' })
  });
  const { run } = await runResponse.json();

  const invalid = await fetch(baseUrl + `/api/orchestrator/runs/${run.id}/steps/architecture/submit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ summary: 'План готов', result: { plan: ['step'] } })
  });
  assert.equal(invalid.status, 400);

  const submitted = await fetch(baseUrl + `/api/orchestrator/runs/${run.id}/steps/architecture/submit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      summary: 'Архитектурный план подготовлен.',
      result: {
        assumptions: ['Локальный режим пока сохраняется'],
        plan: ['Определить модули', 'Добавить проверки'],
        risks: ['Нет реальных вызовов моделей'],
        acceptanceCriteria: ['Тесты проходят']
      }
    })
  });
  assert.equal(submitted.status, 201);
  const submission = await submitted.json();
  assert.equal(submission.run.status, 'waiting_approval');
  assert.equal(submission.run.steps[0].status, 'waiting_approval');

  const decision = await fetch(baseUrl + '/api/approvals/' + submission.approval.id + '/decision', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ decision: 'approved' })
  });
  assert.equal(decision.status, 200);
  const result = await decision.json();
  const updatedRun = result.state.orchestratorRuns.find(item => item.id === run.id);
  assert.equal(updatedRun.steps[0].status, 'approved');
});


test('workspace file proposals are stored for approval and never applied automatically', async () => {
  const created = await fetch(baseUrl + '/api/workspace/proposals', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title: 'Add a small feature',
      summary: 'Developer proposes a change for review.',
      files: [{ path: 'src/example.mjs', content: 'export const value = 1;\\n' }]
    })
  });
  assert.equal(created.status, 201);
  const data = await created.json();
  assert.equal(data.proposal.status, 'pending_approval');
  assert.equal(data.approval.proposalId, data.proposal.id);

  const fetched = await fetch(baseUrl + '/api/workspace/proposals/' + data.proposal.id);
  const full = await fetched.json();
  assert.equal(full.proposal.files[0].content, 'export const value = 1;\\n');

  const decision = await fetch(baseUrl + '/api/approvals/' + data.approval.id + '/decision', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ decision: 'approved' })
  });
  assert.equal(decision.status, 200);
  const state = await (await fetch(baseUrl + '/api/state')).json();
  const proposal = state.workspaceProposals.find(item => item.id === data.proposal.id);
  assert.equal(proposal.status, 'approved_for_manual_application');
  assert.equal(proposal.files[0].content, 'export const value = 1;\\n');
});

test('workspace proposals reject unsafe paths and oversized file sets', async () => {
  const unsafe = await fetch(baseUrl + '/api/workspace/proposals', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Unsafe', summary: 'No', files: [{ path: '../.env', content: 'secret' }] })
  });
  assert.equal(unsafe.status, 400);

  const forbidden = await fetch(baseUrl + '/api/workspace/proposals', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Workflow change', summary: 'No', files: [{ path: '.env.example', content: 'x' }] })
  });
  assert.equal(forbidden.status, 400);
});

test('agent execution is safely disabled until explicitly enabled on the server', async () => {
  const response = await fetch(baseUrl + '/api/agents/execute', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'openai', role: 'Architect', prompt: 'Plan a small feature.' })
  });
  assert.equal(response.status, 503);
  const data = await response.json();
  assert.match(data.error, /disabled/);
});

test('agent execution rejects unknown agent roles', async () => {
  const response = await fetch(baseUrl + '/api/agents/execute', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'openai', role: 'Root', prompt: 'Run something.' })
  });
  assert.equal(response.status, 400);
});


test('runtime model limits can be read, updated, clamped, and persisted', async () => {
  const initial = await fetch(baseUrl + '/api/settings/runtime');
  assert.equal(initial.status, 200);
  const initialData = await initial.json();
  assert.equal(initialData.settings.requestTimeoutMs, 30000);
  assert.equal(initialData.settings.maxOutputTokens, 1200);

  const saved = await fetch(baseUrl + '/api/settings/runtime', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ settings: {
      requestTimeoutMs: 45000,
      maxOutputTokens: 2400,
      maxPromptChars: 20000,
      requestsPerMinute: 7
    } })
  });
  assert.equal(saved.status, 200);
  const savedData = await saved.json();
  assert.deepEqual(savedData.settings, {
    requestTimeoutMs: 45000,
    maxOutputTokens: 2400,
    maxPromptChars: 20000,
    requestsPerMinute: 7
  });

  const clamped = await fetch(baseUrl + '/api/settings/runtime', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ requestTimeoutMs: 1, maxOutputTokens: 99999, maxPromptChars: -1, requestsPerMinute: 999 })
  });
  const clampedData = await clamped.json();
  assert.deepEqual(clampedData.settings, {
    requestTimeoutMs: 5000,
    maxOutputTokens: 8192,
    maxPromptChars: 1000,
    requestsPerMinute: 60
  });
});


test('live orchestration requires a real selectable provider and remains disabled by default', async () => {
  const manual = await fetch(baseUrl + '/api/orchestrator/live-run', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ objective: 'Test agents', brain: 'Ручной режим' })
  });
  assert.equal(manual.status, 400);

  const disabled = await fetch(baseUrl + '/api/orchestrator/live-run', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ objective: 'Test agents', brain: 'ChatGPT' })
  });
  assert.equal(disabled.status, 503);
  const data = await disabled.json();
  assert.match(data.error, /disabled/);
  assert.equal(data.run.status, 'failed');
});

test('Developer contract accepts safe complete file proposals and rejects unsafe paths', () => {
  const base = {
    changeSummary: 'Add a new helper.',
    files: ['server/helper.mjs'],
    implementationNotes: ['Create a standalone helper.']
  };
  assert.equal(validateAgentResult('Developer', { ...base, fileChanges: [{ path: 'server/helper.mjs', content: 'export const ok = true;\\n' }] }).valid, true);
  assert.equal(validateAgentResult('Developer', { ...base, fileChanges: [{ path: '../.env', content: 'secret' }] }).valid, false);
  assert.equal(validateAgentResult('Developer', { ...base, fileChanges: [{ path: 'server/a.mjs', content: 'a' }, { path: 'server/a.mjs', content: 'b' }] }).valid, false);
  assert.equal(validateAgentResult('Developer', { ...base, fileChanges: Array.from({ length: 6 }, (_, i) => ({ path: 'server/f' + i + '.mjs', content: '' })) }).valid, false);
});


test('workspace snapshot reads project source while excluding secrets and dependencies', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nexus-workspace-test-'));
  try {
    await mkdir(join(root, 'src'), { recursive: true });
    await mkdir(join(root, 'node_modules', 'pkg'), { recursive: true });
    await writeFile(join(root, 'src', 'app.jsx'), 'export default 1;');
    await writeFile(join(root, 'README.md'), '# Project');
    await writeFile(join(root, '.env'), 'TOKEN=do-not-read');
    await writeFile(join(root, '.env.example'), 'TOKEN=placeholder');
    await writeFile(join(root, 'node_modules', 'pkg', 'index.js'), 'ignored');
    const snapshot = await readWorkspaceSnapshot(root);
    const paths = snapshot.files.map(file => file.path);
    assert.deepEqual(paths, ['README.md', 'src/app.jsx']);
    assert.equal(snapshot.files.some(file => file.content.includes('do-not-read')), false);
    assert.equal(snapshot.truncated, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('workspace snapshot endpoint exposes read-only repository context without environment files', async () => {
  const response = await fetch(baseUrl + '/api/workspace/snapshot');
  assert.equal(response.status, 200);
  const snapshot = await response.json();
  assert.ok(snapshot.files.some(file => file.path === 'server/index.mjs'));
  assert.equal(snapshot.files.some(file => file.path.startsWith('node_modules/')), false);
  assert.equal(snapshot.files.some(file => file.path.startsWith('.env')), false);
});


test('workspace diffs show additions and removals and path policy permits safe config files', () => {
  const diff = createUnifiedDiff('vite.config.js', 'const oldValue = 1;', 'const newValue = 2;');
  assert.match(diff, /-const oldValue = 1;/);
  assert.match(diff, /\+const newValue = 2;/);
  assert.equal(isSafeWorkspacePath('vite.config.js'), true);
  assert.equal(isSafeWorkspacePath('.github/workflows/build.yml'), true);
  assert.equal(isSafeWorkspacePath('../.env'), false);
  assert.equal(isSafeWorkspacePath('server\\\\..\\\\.env'), false);
  assert.equal(isSafeWorkspacePath('private/id_rsa'), false);
});


test('GitHub publisher creates a dedicated branch only after validating original file contents', async () => {
  const calls = [];
  const fetchMock = async (url, options = {}) => {
    calls.push({ url, options });
    let payload = {};
    if (url.endsWith('/git/ref/heads/main')) payload = { object: { sha: 'base-sha' } };
    else if (url.endsWith('/git/commits/base-sha')) payload = { tree: { sha: 'base-tree' } };
    else if (url.endsWith('/git/trees/base-tree?recursive=1')) payload = { truncated: false, tree: [{ path: 'src/app.js', type: 'blob', sha: 'old-blob' }] };
    else if (url.endsWith('/git/blobs/old-blob')) payload = { encoding: 'base64', content: Buffer.from('old content').toString('base64') };
    else if (url.endsWith('/git/trees')) payload = { sha: 'new-tree' };
    else if (url.endsWith('/git/commits')) payload = { sha: 'new-commit', html_url: 'https://github.com/acme/nexus/commit/new-commit' };
    else if (url.endsWith('/git/refs')) payload = { url: 'https://api.github.com/repos/acme/nexus/git/refs/heads/nexus/approved-proposal123' };
    else throw new Error('Unexpected GitHub request: ' + url);
    return { ok: true, status: 200, text: async () => JSON.stringify(payload) };
  };
  const result = await applyApprovedProposal({
    id: 'proposal-123',
    title: 'Update app',
    status: 'approved_for_manual_application',
    files: [{ path: 'src/app.js', oldContent: 'old content', content: 'new content' }]
  }, {
    NEXUS_GITHUB_TOKEN: 'test-token',
    NEXUS_GITHUB_REPOSITORY: 'acme/nexus',
    NEXUS_GITHUB_BASE_BRANCH: 'main'
  }, fetchMock);
  assert.equal(result.branch, 'nexus/approved-proposal-123');
  assert.equal(result.commitSha, 'new-commit');
  assert.equal(result.branchUrl, 'https://github.com/acme/nexus/tree/nexus/approved-proposal-123');
  assert.ok(calls.some(call => call.url.endsWith('/git/refs') && call.options.method === 'POST'));
  const treeCall = calls.find(call => call.url.endsWith('/git/trees'));
  assert.equal(JSON.parse(treeCall.options.body).tree[0].path, 'src/app.js');
  assert.equal(calls.every(call => call.options.headers.Authorization === 'Bearer test-token'), true);
});

test('GitHub publisher refuses stale file proposals before creating a branch', async () => {
  const calls = [];
  const fetchMock = async url => {
    calls.push(url);
    let payload = {};
    if (url.endsWith('/git/ref/heads/main')) payload = { object: { sha: 'base-sha' } };
    else if (url.endsWith('/git/commits/base-sha')) payload = { tree: { sha: 'base-tree' } };
    else if (url.endsWith('/git/trees/base-tree?recursive=1')) payload = { truncated: false, tree: [{ path: 'src/app.js', type: 'blob', sha: 'old-blob' }] };
    else if (url.endsWith('/git/blobs/old-blob')) payload = { encoding: 'base64', content: Buffer.from('changed remotely').toString('base64') };
    else throw new Error('Unexpected GitHub request: ' + url);
    return { ok: true, status: 200, text: async () => JSON.stringify(payload) };
  };
  await assert.rejects(() => applyApprovedProposal({
    id: 'proposal-456', status: 'approved_for_manual_application',
    files: [{ path: 'src/app.js', oldContent: 'old content', content: 'proposed content' }]
  }, { NEXUS_GITHUB_TOKEN: 'test-token', NEXUS_GITHUB_REPOSITORY: 'acme/nexus' }, fetchMock), /File changed since the proposal was generated/);
  assert.equal(calls.some(url => url.endsWith('/git/refs')), false);
});

test('GitHub publisher refuses to run without server-side credentials', async () => {
  await assert.rejects(() => applyApprovedProposal({
    id: 'proposal-789', status: 'approved_for_manual_application',
    files: [{ path: 'README.md', oldContent: null, content: '# NEXUS' }]
  }, {}), error => error.status === 503);
});


test('workspace proposal cannot be applied before approval and reports missing GitHub setup after approval', async () => {
  const created = await fetch(baseUrl + '/api/workspace/proposals', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Branch test', summary: 'Check approval gate', files: [{ path: 'src/branch-test.txt', content: 'branch test' }] })
  });
  const createdData = await created.json();
  assert.equal(created.status, 201);
  const proposalId = createdData.proposal.id;
  const beforeApproval = await fetch(baseUrl + '/api/workspace/proposals/' + proposalId + '/apply', { method: 'POST' });
  assert.equal(beforeApproval.status, 409);

  const approved = await fetch(baseUrl + '/api/approvals/' + createdData.approval.id + '/decision', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ decision: 'approved' })
  });
  assert.equal(approved.status, 200);
  const afterApproval = await fetch(baseUrl + '/api/workspace/proposals/' + proposalId + '/apply', { method: 'POST' });
  assert.equal(afterApproval.status, 503);
  const result = await afterApproval.json();
  assert.match(result.error, /NEXUS_GITHUB_TOKEN/);
});


test('Tester exposes only a fixed, shell-free project check plan', () => {
  const plan = createTestPlan();
  assert.ok(plan.some(step => step.args[0] === '--check'));
  assert.ok(plan.some(step => step.args[0] === '--test'));
  assert.ok(plan.some(step => step.args[0] === 'node_modules/vite/bin/vite.js'));
  assert.equal(plan.every(step => Array.isArray(step.args) && step.args.every(arg => typeof arg === 'string')), true);
  assert.equal(plan.some(step => step.args.includes('sh') || step.args.includes('bash') || step.args.includes('-c')), false);
  assert.equal(plan.length, 12);
});


test('model catalog exposes local and free-tier coding options with provider labels', () => {
  const models = getModelCatalog();
  assert.ok(models.some(model => model.provider === 'ollama' && model.id === 'qwen2.5-coder:7b' && model.free));
  assert.ok(models.some(model => model.provider === 'groq' && model.free));
  assert.ok(models.some(model => model.provider === 'openrouter' && model.free));
  for (const provider of ['cerebras', 'mistral', 'together', 'sambanova', 'deepseek', 'qwen', 'nvidia']) assert.ok(models.some(model => model.provider === provider));
  assert.ok(models.every(model => typeof model.coding === 'string' && typeof model.label === 'string'));
});

test('provider status distinguishes keyless local Ollama from hosted providers', () => {
  const status = getProviderStatus({ NEXUS_ENABLE_PROVIDER_CALLS: 'true' });
  assert.equal(status.ollama.requiresKey, false);
  assert.equal(status.ollama.enabled, true);
  assert.equal(status.groq.requiresKey, true);
  assert.equal(status.groq.configured, false);
  assert.equal(status.openrouter.configured, false);
  for (const provider of ['cerebras', 'mistral', 'together', 'sambanova']) {
    assert.equal(status[provider].requiresKey, true);
    assert.equal(status[provider].configured, false);
    assert.equal(status[provider].enabled, false);
  }
});

test('Groq adapter uses OpenAI-compatible chat completions and selected coding model', async () => {
  let request;
  const fakeFetch = async (url, options) => {
    request = { url, options, body: JSON.parse(options.body) };
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'test output' } }], usage: { total_tokens: 9 } }) };
  };
  const result = await generateWithProvider({
    provider: 'groq', model: 'openai/gpt-oss-120b', system: 'You are Developer.',
    messages: [{ role: 'user', content: 'Write a test.' }]
  }, { NEXUS_ENABLE_PROVIDER_CALLS: 'true', GROQ_API_KEY: 'test-key' }, fakeFetch);
  assert.equal(request.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(request.body.model, 'openai/gpt-oss-120b');
  assert.equal(request.body.messages[0].role, 'system');
  assert.equal(result.text, 'test output');
});


test('new cloud adapters use their provider-specific OpenAI-compatible endpoints', async () => {
  const providers = [
    ['cerebras', 'gpt-oss-120b', 'CEREBRAS_API_KEY', 'https://api.cerebras.ai/v1/chat/completions'],
    ['mistral', 'mistral-small-latest', 'MISTRAL_API_KEY', 'https://api.mistral.ai/v1/chat/completions'],
    ['together', 'openai/gpt-oss-120b', 'TOGETHER_API_KEY', 'https://api.together.ai/v1/chat/completions'],
    ['sambanova', 'GLM-5.3', 'SAMBANOVA_API_KEY', 'https://api.sambanova.ai/v1/chat/completions']
  ];
  for (const [provider, model, keyName, endpoint] of providers) {
    let request;
    const result = await generateWithProvider({
      provider, model, system: 'You are a coding agent.',
      messages: [{ role: 'user', content: 'Review this small change.' }]
    }, { NEXUS_ENABLE_PROVIDER_CALLS: 'true', [keyName]: 'test-only-key' }, async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return { ok: true, json: async () => ({ choices: [{ message: { content: provider + ' response' } }], usage: { total_tokens: 5 } }) };
    });
    assert.equal(request.url, endpoint);
    assert.equal(request.body.model, model);
    assert.equal(request.body.messages[0].role, 'system');
    assert.equal(result.text, provider + ' response');
  }
});

test('additional cloud adapters use DeepSeek, Qwen and NVIDIA-compatible endpoints', async () => {
  const providers = [
    ['deepseek', 'deepseek-flash', 'DEEPSEEK_API_KEY', 'https://api.deepseek.com/chat/completions'],
    ['qwen', 'qwen-plus', 'DASHSCOPE_API_KEY', 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions'],
    ['nvidia', 'deepseek-ai/deepseek-v4-flash', 'NVIDIA_API_KEY', 'https://integrate.api.nvidia.com/v1/chat/completions']
  ];
  for (const [provider, model, keyName, endpoint] of providers) {
    let request;
    const result = await generateWithProvider({
      provider, model, system: 'You are a coding agent.',
      messages: [{ role: 'user', content: 'Review this small change.' }]
    }, { NEXUS_ENABLE_PROVIDER_CALLS: 'true', [keyName]: 'test-only-key' }, async (url, options) => {
      request = { url, body: JSON.parse(options.body) };
      return { ok: true, json: async () => ({ choices: [{ message: { content: provider + ' response' } }], usage: { total_tokens: 5 } }) };
    });
    assert.equal(request.url, endpoint);
    assert.equal(request.body.model, model);
    assert.equal(result.text, provider + ' response');
  }
});

test('Ollama adapter uses local chat endpoint without an API key', async () => {
  let request;
  const fakeFetch = async (url, options) => {
    request = { url, body: JSON.parse(options.body) };
    return { ok: true, json: async () => ({ message: { content: 'local output' }, eval_count: 12 }) };
  };
  const result = await generateWithProvider({
    provider: 'ollama', model: 'qwen2.5-coder:7b', messages: [{ role: 'user', content: 'Explain this function.' }]
  }, { NEXUS_ENABLE_PROVIDER_CALLS: 'true' }, fakeFetch);
  assert.equal(request.url, 'http://127.0.0.1:11434/api/chat');
  assert.equal(request.body.model, 'qwen2.5-coder:7b');
  assert.equal(result.text, 'local output');
});
