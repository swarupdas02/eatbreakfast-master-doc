const GITHUB_API = 'https://api.github.com';
const API_VERSION = '2022-11-28';

function getRepoConfig() {
  const token = process.env.GITHUB_TOKEN?.trim() || '';
  const repo = (process.env.GITHUB_REPO || 'swarupdas02/eatbreakfast-master-doc').trim();
  const branch = (process.env.GITHUB_BRANCH || 'main').trim();
  return { token, repo, branch };
}

export function isGitHubConfigured(): boolean {
  if (process.env.GITHUB_PAGES === 'true') {
    return false;
  }
  const { token, repo } = getRepoConfig();
  return Boolean(token && repo.includes('/'));
}

function githubHeaders(token: string, accept = 'application/vnd.github+json'): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    'X-GitHub-Api-Version': API_VERSION,
    'Content-Type': 'application/json',
  };
}

export async function readGitHubJson<T>(repoPath: string): Promise<T | null> {
  const { token, repo, branch } = getRepoConfig();
  if (!token) return null;

  const encodedPath = repoPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const url = `${GITHUB_API}/repos/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;

  const res = await fetch(url, {
    headers: githubHeaders(token, 'application/vnd.github.raw+json'),
    cache: 'no-store',
  });

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    throw new Error(`GitHub read failed (${res.status}) for ${repoPath}`);
  }

  return (await res.json()) as T;
}

export interface GitHubFileCommit {
  path: string;
  content: string;
}

export async function commitFilesToGitHub(
  files: GitHubFileCommit[],
  message: string
): Promise<{ sha: string; url: string }> {
  const { token, repo, branch } = getRepoConfig();
  if (!token) {
    throw new Error('GITHUB_TOKEN is not configured.');
  }
  if (files.length === 0) {
    throw new Error('No files to commit.');
  }

  // 1. Get current branch HEAD commit SHA
  const refRes = await fetch(
    `${GITHUB_API}/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
    {
      headers: githubHeaders(token),
      cache: 'no-store',
    }
  );
  if (!refRes.ok) {
    throw new Error(`Failed to fetch branch ref (${refRes.status}).`);
  }
  const refData = (await refRes.json()) as { object: { sha: string } };
  const headSha = refData.object.sha;

  // 2. Get base tree SHA from HEAD commit
  const commitRes = await fetch(
    `${GITHUB_API}/repos/${repo}/git/commits/${headSha}`,
    {
      headers: githubHeaders(token),
      cache: 'no-store',
    }
  );
  if (!commitRes.ok) {
    throw new Error(`Failed to fetch HEAD commit (${commitRes.status}).`);
  }
  const commitData = (await commitRes.json()) as { tree: { sha: string } };
  const baseTreeSha = commitData.tree.sha;

  // 3. Create new tree containing all updated files atomically
  const treeRes = await fetch(`${GITHUB_API}/repos/${repo}/git/trees`, {
    method: 'POST',
    headers: githubHeaders(token),
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: files.map((file) => ({
        path: file.path,
        mode: '100644',
        type: 'blob',
        content: file.content,
      })),
    }),
  });
  if (!treeRes.ok) {
    const errText = await treeRes.text();
    throw new Error(`Failed to create git tree (${treeRes.status}): ${errText}`);
  }
  const treeData = (await treeRes.json()) as { sha: string };

  // 4. Create commit pointing at the new tree
  const newCommitRes = await fetch(`${GITHUB_API}/repos/${repo}/git/commits`, {
    method: 'POST',
    headers: githubHeaders(token),
    body: JSON.stringify({
      message,
      tree: treeData.sha,
      parents: [headSha],
    }),
  });
  if (!newCommitRes.ok) {
    const errText = await newCommitRes.text();
    throw new Error(`Failed to create git commit (${newCommitRes.status}): ${errText}`);
  }
  const newCommit = (await newCommitRes.json()) as { sha: string; html_url: string };

  // 5. Fast-forward branch ref to the new commit
  const updateRefRes = await fetch(
    `${GITHUB_API}/repos/${repo}/git/refs/heads/${encodeURIComponent(branch)}`,
    {
      method: 'PATCH',
      headers: githubHeaders(token),
      body: JSON.stringify({ sha: newCommit.sha }),
    }
  );
  if (!updateRefRes.ok) {
    const errText = await updateRefRes.text();
    throw new Error(`Failed to update branch ref (${updateRefRes.status}): ${errText}`);
  }

  return { sha: newCommit.sha, url: newCommit.html_url };
}
