import { spawn } from 'node:child_process';

const SYNTAX_FILES = [
  'server/index.mjs',
  'server/test-runner.mjs',
  'server/providers.mjs',
  'server/model-catalog.mjs',
  'server/runtime-settings.mjs',
  'server/agent-contracts.mjs',
  'server/workspace.mjs',
  'server/github-apply.mjs',
  'scripts/dev.mjs',
  'vite.config.js'
];
const MAX_OUTPUT = 16000;
const DEFAULT_TIMEOUT_MS = 120000;

export function createTestPlan() {
  return [
    ...SYNTAX_FILES.map(path => ({ id: 'syntax-' + path.replace(/[^a-z0-9]+/gi, '-'), label: 'Синтаксис: ' + path, args: ['--check', path], timeoutMs: 15000 })),
    { id: 'api-tests', label: 'API и модульные тесты', args: ['--test'], timeoutMs: 120000 },
    { id: 'frontend-build', label: 'Сборка интерфейса', args: ['node_modules/vite/bin/vite.js', 'build'], timeoutMs: 120000 }
  ];
}

function runNode(root, args, timeoutMs) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, args, {
      cwd: root,
      env: { ...process.env, CI: 'true' },
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    let settled = false;
    let timedOut = false;
    const append = chunk => {
      output += chunk.toString();
      if (output.length > MAX_OUTPUT) output = output.slice(-MAX_OUTPUT);
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ...result, output: output.trim() || (result.ok ? 'Завершено без дополнительного вывода.' : 'Команда завершилась без вывода.') });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      const forceTimer = setTimeout(() => child.kill('SIGKILL'), 3000);
      forceTimer.unref?.();
    }, timeoutMs);
    child.once('error', error => finish({ ok: false, exitCode: null, error: error.message }));
    child.once('close', (code, signal) => finish({
      ok: !timedOut && code === 0,
      exitCode: code,
      signal,
      timedOut,
      error: timedOut ? 'Проверка превысила лимит времени (' + Math.round(timeoutMs / 1000) + ' секунд).' : null
    }));
  });
}

export async function runProjectChecks(root, options = {}) {
  const plan = createTestPlan();
  const results = [];
  const timeoutMs = Math.min(180000, Math.max(10000, Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS));
  for (const step of plan) {
    await options.onStep?.({ ...step, status: 'running', startedAt: new Date().toISOString() });
    const result = await runNode(root, step.args, step.timeoutMs || timeoutMs);
    const completed = {
      id: step.id,
      label: step.label,
      status: result.ok ? 'passed' : 'failed',
      ok: result.ok,
      exitCode: result.exitCode,
      timedOut: Boolean(result.timedOut),
      error: result.error || null,
      output: result.output,
      completedAt: new Date().toISOString()
    };
    results.push(completed);
    await options.onStep?.(completed);
  }
  return {
    status: results.every(step => step.ok) ? 'passed' : 'failed',
    steps: results,
    startedAt: results[0]?.startedAt || null,
    completedAt: new Date().toISOString(),
    summary: results.filter(step => step.ok).length + '/' + results.length + ' проверок пройдено.'
  };
}
