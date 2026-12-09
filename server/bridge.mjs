const API_ROOT = 'https://api.github.com';
const API_VERSION = '2022-11-28';

function parseRepository(value) {
  const match = typeof value === 'string' ? value.trim().match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/) : null;
  return match ? { owner: match[1], repo: match[2] } : null;
}

function validBranch(value) {
  return typeof value === 'string' && /^[A-Za-z0-9._/-]{1,100}$/.test(value) &&
    !value.includes('..') && !value.startsWith('/') && !value.endsWith('/') && !value.endsWith('.lock');
}

export function getBridgeStatus(env = process.env) {
  const repository = parseRepository(env.NEXUS_GITHUB_REPOSITORY);
  const configured = Boolean(env.NEXUS_GITHUB_TOKEN && repository);
  const branch = env.NEXUS_BRIDGE_BRANCH || 'nexus-bridge-inbox';
  const baseBranch = env.NEXUS_BRIDGE_BASE_BRANCH || 'nexus-initial-build';
  return {
    configured: configured && validBranch(branch) && validBranch(baseBranch),
    repository: repository ? repository.owner + '/' + repository.repo : null,
    branch,
    baseBranch,
    storage: configured ? 'github' : 'local-only',
    reason: !repository ? 'repository_missing' : !env.NEXUS_GITHUB_TOKEN ? 'token_missing' :
      !validBranch(branch) || !validBranch(baseBranch) ? 'invalid_branch' : null
  };
}

export async function publishBridgeReport(report, env = process.env, fetchImpl = fetch) {
  const status = getBridgeStatus(env);
  const repository = parseRepository(env.NEXUS_GITHUB_REPOSITORY);
  if (!status.configured || !env.NEXUS_GITHUB_TOKEN || !repository) {
    return { published: false, storage: 'local-only', reason: status.reason || 'not_configured' };
  }
  if (!report || typeof report !== 'object' || typeof report.id !== 'string' ||
      !/^[a-zA-Z0-9-]{8,80}$/.test(report.id)) {
    const error = new Error('Bridge report ID is invalid.');
    error.status = 400;
    throw error;
  }
  const serialized = JSON.stringify(report, null, 2);
  if (Buffer.byteLength(serialized, 'utf8') > 28000) {
    const error = new Error('Bridge report exceeds the 28 KB limit.');
    error.status = 413;
    throw error;
  }

  const repoPath = '/repos/' + repository.owner + '/' + repository.repo;
  const branch = status.branch;
  const baseBranch = status.baseBranch;
  async function request(path, options = {}) {
    const response = await fetchImpl(API_ROOT + path, {
      ...options,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + env.NEXUS_GITHUB_TOKEN,
        'X-GitHub-Api-Version': API_VERSION,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch {}
    if (!response.ok) {
      const error = new Error(response.status === 401 || response.status === 403
        ? 'GitHub bridge token is invalid or lacks Contents: Read and write permission.'
        : response.status === 404
          ? 'GitHub bridge repository or base branch was not found.'
          : 'GitHub bridge request failed (' + response.status + ').');
      error.status = response.status === 404 ? 404 : 502;
      throw error;
    }
    return data;
  }

  const branchRefPath = repoPath + '/git/ref/heads/' + encodeURIComponent(branch);
  try {
    await request(branchRefPath);
  } catch (error) {
    if (error.status !== 404) throw error;
    const baseRef = await request(repoPath + '/git/ref/heads/' + baseBranch.split('/').map(encodeURIComponent).join('/'));
    const baseSha = baseRef.object?.sha;
    if (!baseSha) throw new Error('GitHub did not return the bridge base commit.');
    try {
      await request(repoPath + '/git/refs', {
        method: 'POST',
        body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: baseSha })
      });
    } catch (createError) {
      // A parallel report may have created the shared inbox branch first.
      if (createError.status !== 422) throw createError;
      await request(branchRefPath);
    }
  }

  const date = new Date(report.createdAt || Date.now()).toISOString().slice(0, 10);
  const path = 'nexus-bridge/inbox/' + date + '-' + report.id + '.json';
  const encoded = Buffer.from(serialized, 'utf8').toString('base64');
  const saved = await request(repoPath + '/contents/' + path.split('/').map(encodeURIComponent).join('/'), {
    method: 'PUT',
    body: JSON.stringify({
      message: 'NEXUS Bridge: ' + String(report.title || report.type || 'agent report').slice(0, 100),
      content: encoded,
      branch
    })
  });
  return {
    published: true,
    storage: 'github',
    repository: status.repository,
    branch,
    path,
    url: saved.content?.html_url || null,
    commitSha: saved.commit?.sha || null
  };
}
