import { isSafeWorkspacePath } from './workspace.mjs';

const API_ROOT = 'https://api.github.com';
const API_VERSION = '2022-11-28';

function parseRepository(value) {
  const match = typeof value === 'string' ? value.trim().match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/) : null;
  return match ? { owner: match[1], repo: match[2] } : null;
}

export async function applyApprovedProposal(proposal, env = process.env, fetchImpl = fetch) {
  const token = env.NEXUS_GITHUB_TOKEN;
  const repository = parseRepository(env.NEXUS_GITHUB_REPOSITORY);
  const baseBranch = env.NEXUS_GITHUB_BASE_BRANCH || 'main';
  if (!token || !repository) {
    const error = new Error('GitHub integration is not configured. Set NEXUS_GITHUB_TOKEN and NEXUS_GITHUB_REPOSITORY on the server.');
    error.status = 503;
    throw error;
  }
  if (!/^[A-Za-z0-9._/-]{1,100}$/.test(baseBranch) || baseBranch.includes('..') || baseBranch.startsWith('/') || baseBranch.endsWith('/')) {
    const error = new Error('Configured GitHub base branch is invalid.');
    error.status = 500;
    throw error;
  }
  if (!proposal || proposal.status !== 'approved_for_manual_application') {
    const error = new Error('Proposal must be explicitly approved before it can be applied.');
    error.status = 409;
    throw error;
  }
  if (!Array.isArray(proposal.files) || proposal.files.length < 1 || proposal.files.length > 8) {
    const error = new Error('Proposal file count is invalid.');
    error.status = 400;
    throw error;
  }
  let totalBytes = 0;
  for (const file of proposal.files) {
    if (!isSafeWorkspacePath(file?.path) || typeof file.content !== 'string' || file.content.length > 24000) {
      const error = new Error('Proposal contains an invalid file or unsafe path.');
      error.status = 400;
      throw error;
    }
    totalBytes += Buffer.byteLength(file.content, 'utf8');
  }
  if (totalBytes > 48000) {
    const error = new Error('Proposal exceeds the total content limit.');
    error.status = 413;
    throw error;
  }

  async function request(path, options = {}) {
    const response = await fetchImpl(API_ROOT + path, {
      ...options,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + token,
        'X-GitHub-Api-Version': API_VERSION,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    });
    const text = await response.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch {}
    if (!response.ok) {
      const message = response.status === 409 ? 'GitHub reported a conflict. The branch or base repository changed; refresh and review the proposal.' :
        response.status === 404 ? 'GitHub repository, branch, or file was not found.' :
        response.status === 401 || response.status === 403 ? 'GitHub rejected the server token or its repository permissions.' :
        'GitHub request failed with status ' + response.status + '.';
      const error = new Error(message);
      error.status = response.status === 422 ? 409 : 502;
      throw error;
    }
    return data;
  }

  const repoPath = '/repos/' + repository.owner + '/' + repository.repo;
  const refPath = baseBranch.split('/').map(encodeURIComponent).join('/');
  const ref = await request(repoPath + '/git/ref/heads/' + refPath);
  const baseSha = ref.object?.sha;
  if (!baseSha) throw new Error('GitHub did not return the base branch commit.');
  const commit = await request(repoPath + '/git/commits/' + baseSha);
  const baseTreeSha = commit.tree?.sha;
  if (!baseTreeSha) throw new Error('GitHub did not return the base tree.');
  const tree = await request(repoPath + '/git/trees/' + baseTreeSha + '?recursive=1');
  if (tree.truncated) {
    const error = new Error('Repository tree is too large to validate safely. No branch was created.');
    error.status = 409;
    throw error;
  }
  const remoteFiles = new Map((tree.tree || []).filter(item => item.type === 'blob').map(item => [item.path, item.sha]));

  const entries = [];
  for (const file of proposal.files) {
    const remoteBlobSha = remoteFiles.get(file.path);
    if (remoteBlobSha) {
      if (typeof file.oldContent !== 'string') {
        const error = new Error('File already exists on GitHub but the proposal has no original version: ' + file.path);
        error.status = 409;
        throw error;
      }
      const blob = await request(repoPath + '/git/blobs/' + remoteBlobSha);
      if (blob.encoding !== 'base64' || typeof blob.content !== 'string') {
        const error = new Error('Could not verify the current version of ' + file.path + '.');
        error.status = 409;
        throw error;
      }
      const remoteContent = Buffer.from(blob.content.replace(/\n/g, ''), 'base64').toString('utf8');
      if (remoteContent !== file.oldContent) {
        const error = new Error('File changed since the proposal was generated: ' + file.path);
        error.status = 409;
        throw error;
      }
    } else if (file.oldContent !== null && file.oldContent !== undefined) {
      const error = new Error('File was removed from GitHub since the proposal was generated: ' + file.path);
      error.status = 409;
      throw error;
    }
    entries.push({ path: file.path, mode: '100644', type: 'blob', content: file.content });
  }

  const createdTree = await request(repoPath + '/git/trees', {
    method: 'POST',
    body: JSON.stringify({ base_tree: baseTreeSha, tree: entries })
  });
  const createdCommit = await request(repoPath + '/git/commits', {
    method: 'POST',
    body: JSON.stringify({
      message: 'NEXUS: ' + String(proposal.title || 'Approved changes').slice(0, 120),
      tree: createdTree.sha,
      parents: [baseSha]
    })
  });
  const branch = 'nexus/approved-' + String(proposal.id).replace(/[^a-zA-Z0-9-]/g, '').slice(0, 20);
  const createdRef = await request(repoPath + '/git/refs', {
    method: 'POST',
    body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: createdCommit.sha })
  });
  return {
    repository: repository.owner + '/' + repository.repo,
    baseBranch,
    baseSha,
    branch,
    commitSha: createdCommit.sha,
    branchUrl: createdRef.url || 'https://github.com/' + repository.owner + '/' + repository.repo + '/tree/' + branch,
    commitUrl: createdCommit.html_url || null
  };
}
