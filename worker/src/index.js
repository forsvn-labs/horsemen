/* Read-only GitHub App and static workspace viewer. */
const SESSION = '__Host-horsemen';
const STATE = '__Host-horsemen-state';
const enc = new TextEncoder();
const dec = new TextDecoder();

const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: https:; media-src https:; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const SECURITY = {
  'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY', 'strict-transport-security': 'max-age=31536000', 'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

/* ---------------------------------------------------------------- helpers */
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const escapeHTML = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function respond(body, status = 200, headers = {}) {
  const h = new Headers({ ...SECURITY, 'cache-control': 'no-store', ...headers });
  return new Response(body, { status, headers: h });
}
const json = (body, status = 200, headers = {}) => respond(JSON.stringify(body), status, { 'content-type': 'application/json; charset=utf-8', ...headers });
const redirect = (location, headers = {}) => respond(null, 302, { location, ...headers });
const cookieHeader = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAge))}`;
const clearCookie = name => `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
function readCookie(request, name) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

/* ---------------------------------------------------------------- config and keys */
function configured(env) {
  try { return !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && env.GITHUB_APP_SLUG && env.SESSION_KEY && unb64url(env.SESSION_KEY).length >= 32); }
  catch { return false; }
}
const web = env => (env.GITHUB_WEB || 'https://github.com').replace(/\/$/, '');
const apiBase = env => (env.GITHUB_API || 'https://api.github.com').replace(/\/$/, '');

const keyCache = new Map();
async function keys(env) {
  if (keyCache.has(env.SESSION_KEY)) return keyCache.get(env.SESSION_KEY);
  const base = await crypto.subtle.importKey('raw', unb64url(env.SESSION_KEY), 'HKDF', false, ['deriveKey']);
  const derive = (info, algorithm, usage) => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode(info) }, base, algorithm, false, usage);
  const result = {
    aes: await derive('horsemen cookie v1', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']),
    hmac: await derive('horsemen csrf v1', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign', 'verify']),
  };
  keyCache.set(env.SESSION_KEY, result);
  return result;
}
async function seal(env, purpose, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(purpose) }, (await keys(env)).aes, enc.encode(JSON.stringify(value)));
  return b64url(iv) + '.' + b64url(data);
}
async function open(env, purpose, sealed) {
  if (!sealed || !/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{20,8000}$/.test(sealed)) return null;
  try {
    const [iv, data] = sealed.split('.').map(unb64url);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(purpose) }, (await keys(env)).aes, data);
    return JSON.parse(dec.decode(plain));
  } catch { return null; }
}
const csrfFor = async (env, session) => b64url(await crypto.subtle.sign('HMAC', (await keys(env)).hmac, enc.encode(session.n)));
async function csrfValid(env, session, token) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return false;
  try { return await crypto.subtle.verify('HMAC', (await keys(env)).hmac, unb64url(token), enc.encode(session.n)); } catch { return false; }
}

/* ---------------------------------------------------------------- sessions */
function newSession(token, previous = {}) {
  const now = Date.now();
  return {
    t: token.access_token, r: token.refresh_token || null,
    e: token.expires_in ? now + token.expires_in * 1000 : 0,
    re: token.refresh_token_expires_in ? now + token.refresh_token_expires_in * 1000 : 0,
    l: previous.l || null, n: previous.n || b64url(crypto.getRandomValues(new Uint8Array(16))),
  };
}
async function writeSession(env, session) {
  const maxAge = session.re ? (session.re - Date.now()) / 1000 : session.e ? 8 * 3600 : 30 * 86400;
  return cookieHeader(SESSION, await seal(env, SESSION, session), maxAge);
}
const readSession = (env, request) => open(env, SESSION, readCookie(request, SESSION));

/* GitHub sometimes fails one request. A sign-in step runs once more after no answer, an answer that breaks
   off, a 5xx, or a status in `again`. The error names the step and GitHub's status, never GitHub's text. */
class StepError extends Error {}
async function step(name, url, init, again = []) {
  const attempt = async () => {
    const res = await fetch(url, init);
    return { status: res.status, data: res.ok ? await res.json() : null };
  };
  let answer = await attempt().catch(() => null);
  if (!answer || answer.status >= 500 || again.includes(answer.status)) {
    await new Promise(done => setTimeout(done, 400));
    answer = await attempt().catch(() => null);
  }
  if (!answer?.data) throw new StepError(`${name} step (${answer ? answer.status : 'no valid answer'})`);
  return answer.data;
}
async function tokenRequest(env, params) {
  const {GITHUB_CLIENT_ID: id, GITHUB_CLIENT_SECRET: secret} = env;
  const body = new URLSearchParams({ client_id: id, client_secret: secret, ...params });
  const data = await step('token', web(env) + '/login/oauth/access_token', { method: 'POST', body, headers: { accept: 'application/json', 'user-agent': 'horsemen-viewer' } });
  if (!data.access_token) throw new StepError('token step');
  return data;
}
/* Revoke a user token of the viewer app. A failure does not stop a sign-out. */
async function revoke(env, token) {
  const {GITHUB_CLIENT_ID: id, GITHUB_CLIENT_SECRET: secret} = env;
  try {
    await fetch(`${apiBase(env)}/applications/${encodeURIComponent(id)}/token`, {
      method: 'DELETE', body: JSON.stringify({ access_token: token }),
      headers: { authorization: 'Basic ' + btoa(id + ':' + secret), accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'horsemen-viewer' },
    });
  } catch { /* Sign-out still clears the token from the cookie. */ }
}
const githubHeaders = token => ({ authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'horsemen-viewer' });

/* ---------------------------------------------------------------- page files
   Scripts and styles link to this deploy's version, so browsers keep them until the next deploy. */
const version = env => { const id = env.CF_VERSION_METADATA?.id; return typeof id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(id) ? id : null; };
function versioned(env, html) {
  const id = version(env);
  return id ? html.replace(/((?:src|href)="\/[A-Za-z0-9_-]+\.(?:js|css))"/g, `$1?v=${id}"`) : html;
}

/* ---------------------------------------------------------------- pages */
function page(title, body, status = 200, headers = {}, env = {}) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(title)}</title>
<link rel="icon" href="/assets/icons/knight.svg" type="image/svg+xml"><link rel="stylesheet" href="/catalog.css"></head>
<body><header><a class="brand" href="/"><img src="/assets/icons/knight.svg" alt="">Horsemen</a></header>
<main class="intro signin wall ridge"><div>${body}</div></main></body></html>`;
  return respond(versioned(env, html), status, { 'content-type': 'text/html; charset=utf-8', ...headers });
}
const signInPage = (env, headers = {}, target = null, next = null) => page('Horsemen · Sign in', `
<h1>Workspaces</h1>
${target ? `<p>Sign in to open <b>${escapeHTML(target)}</b>. You need GitHub access to the selected repositories.</p>` : '<p>See what shipped, what’s blocked and which product needs you next.</p>'}
<a class="btn" href="/auth/login${next ? '?next=' + encodeURIComponent(next) : ''}">Sign in with GitHub</a>
${next ? '<script src="/signin.js" defer></script>' : ''}
<p><b>Read-only viewer.</b> Install the GitHub App on the repositories you want to read. Horsemen stores none of your project data.</p>
<small><a href="https://github.com/forsvn-labs/horsemen">Horsemen on GitHub</a></small>`, 200, headers, env);
const errorPage = (status, message, headers = {}) => page('Horsemen', `<h1>${escapeHTML(message)}</h1><p><a class="btn" href="/auth/login">Sign in again</a></p>`, status, headers);

/* ---------------------------------------------------------------- GitHub proxy */
const NAME = '[A-Za-z0-9_.-]{1,100}';
const ROUTES = [
  [/^\/user$/, []],
  [/^\/user\/installations$/, ['per_page', 'page']],
  [/^\/user\/installations\/[1-9][0-9]{0,12}\/repositories$/, ['per_page', 'page']],
  [new RegExp(`^/repos/${NAME}/${NAME}/commits/[^/]{1,255}$`), [], 'ref'],
  [new RegExp(`^/repos/${NAME}/${NAME}/git/trees/[0-9a-f]{40}(?:[0-9a-f]{24})?$`), ['recursive']],
  [new RegExp(`^/repos/${NAME}/${NAME}/contents/[^?#]{1,1024}$`), ['ref'], 'file'],
  [new RegExp(`^/repos/${NAME}/${NAME}/pulls/[1-9][0-9]{0,8}$`), []],
  /* Catch-up: the commits of one branch head since or until a time, optionally for one path. */
  [new RegExp(`^/repos/${NAME}/${NAME}/commits$`), ['sha', 'since', 'until', 'path', 'per_page', 'page'], 'commits'],
  [new RegExp(`^/repos/${NAME}/${NAME}/pulls$`), ['state', 'head', 'sort', 'direction', 'per_page'], 'pulls'],
];
const PER_PAGE = /^(?:[1-9]|[1-9][0-9]|100)$/;
const PULLS_QUERY = { state: /^(?:open|closed)$/, sort: /^updated$/, direction: /^desc$/, per_page: PER_PAGE };
/* The commit list: a full commit SHA, a UTC time to the second, and a record path inside the repository. */
const RECORD_PATH = /^(?!.*(?:^|\/)\.{1,2}(?:\/|$))[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+){0,19}$/;
const COMMITS_QUERY = { sha: /^[0-9a-f]{40}$/, since: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/, until: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
  path: RECORD_PATH, per_page: PER_PAGE, page: /^(?:[1-9]|10)$/ };
const commitsQueryValid = query => query.has('sha') && (query.has('since') || query.has('until'));
const QUERY_RULES = { pulls: PULLS_QUERY, commits: COMMITS_QUERY, file: {ref: /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/} };
// A raw blob ID says nothing about the file it names. Require a pinned, readable path.
const RECORD = /^(?:\.horsemen\/product\.json|(?:\.horsemen\/)?(?:VISION|ANATOMY|BINARY|DESIGN|PROGRESS|FEATURES|DECISIONS)\.md|(?:README|CHANGELOG)\.md)$/;
const ERRORS = {
  401: [401, 'Your GitHub session ended. Sign in again.'],
  403: [403, 'GitHub denied access or reached a rate limit. Check access, then retry.'],
  429: [403, 'GitHub denied access or reached a rate limit. Check access, then retry.'],
  404: [404, 'Repository or record is no longer accessible.'],
  409: [409, 'Empty repository.'],
  422: [422, 'GitHub could not read this path.'],
};
function allowedTarget(path, search, routes = ROUTES) {
  const route = routes.find(([pattern]) => pattern.test(path));
  if (!route) return null;
  const segments = path.split('/').slice(1);
  for (const [i, segment] of segments.entries()) {
    let decoded; try { decoded = decodeURIComponent(segment); } catch { return null; }
    if (/[\\\0]/.test(decoded) || decoded.split('/').some(p => p === '.' || p === '..')) return null;
    if (decoded.includes('/') && !(route[2] === 'ref' && i === segments.length - 1)) return null;
  }
  const query = new URLSearchParams();
  /* A query value that breaks its rule rejects the request; an unknown key is dropped. */
  const rules = QUERY_RULES[route[2]];
  for (const [k, v] of new URLSearchParams(search)) {
    if (!route[1].includes(k) || query.has(k)) continue;
    if (!(rules?.[k] || /^[A-Za-z0-9._-]{1,255}$/).test(v)) { if (rules) return null; continue; }
    query.append(k, v);
  }
  if (route[2] === 'pulls' && (!query.has('state') || query.has('head'))) return null;
  if (route[2] === 'commits' && !commitsQueryValid(query)) return null;
  if (route[2] === 'file') {
    const file = decodeURIComponent(segments.slice(4).join('/'));
    if (!query.has('ref') || file.startsWith('/') || file.includes('//') ||
        !(RECORD.test(file) || /[^/]\.(?:png|jpe?g|gif|webp|svg)$/i.test(file))) return null;
  }
  const qs = query.toString();
  return path + (qs ? '?' + qs : '');
}
/* First-visit discovery: one GraphQL read gives the default-branch head, record paths and product file of up to
   40 repositories. The query text is fixed; repository names travel only as variables. A repository that this
   read cannot answer exactly comes back as null, and the viewer reads it through the REST routes above. */
const HEAD_FILES = ['.horsemen/product.json', 'VISION.md', 'PROGRESS.md', 'ANATOMY.md', 'BINARY.md', 'DESIGN.md', 'FEATURES.md', 'README.md', 'CHANGELOG.md', 'DECISIONS.md', 'USAGE.md',
  ...['VISION', 'PROGRESS', 'FEATURES', 'ANATOMY', 'BINARY', 'DESIGN', 'DECISIONS'].map(name => `.horsemen/${name}.md`)];
const HEADS_MAX = 40;
const REPO_NAME = new RegExp(`^${NAME}/${NAME}$`);
const BLOB_MODES = new Set([0o100644, 0o100755]);
function headsQuery(count) {
  const vars = Array.from({ length: count }, (_, i) => `$o${i}:String!,$n${i}:String!`).join(',');
  const files = HEAD_FILES.map((path, j) => `f${j}:file(path:${JSON.stringify(path)}){mode type oid object{...on Blob{byteSize${j ? '' : ' text isBinary isTruncated'}}}}`).join(' ');
  const repos = Array.from({ length: count }, (_, i) => `r${i}:repository(owner:$o${i},name:$n${i}){defaultBranchRef{name target{oid ...on Commit{${files}}}}}`).join(' ');
  return `query(${vars}){${repos}}`;
}
function headOf(repo) {
  const ref = repo?.defaultBranchRef, commit = ref?.target;
  if (typeof ref?.name !== 'string' || !/^[0-9a-f]{40}$/.test(commit?.oid || '')) return null;
  const files = {};
  let product = null;
  for (const [j, path] of HEAD_FILES.entries()) {
    const entry = commit['f' + j];
    if (!entry || entry.type !== 'blob' || !BLOB_MODES.has(entry.mode)) continue;
    const size = entry.object?.byteSize;
    if (!Number.isInteger(size) || size < 0 || !/^[0-9a-f]{40}$/.test(entry.oid || '')) return null;
    files[path] = { sha: entry.oid, size, mode: entry.mode.toString(8) };
    if (j === 0) {
      const { text, isBinary, isTruncated } = entry.object;
      if (typeof text !== 'string' || isBinary || isTruncated || size > 512 * 1024) return null;
      product = text;
    }
  }
  return { branch: ref.name, revision: commit.oid, files, product };
}
async function heads(env, session, search) {
  const names = [...new Set(new URLSearchParams(search).getAll('repo'))];
  if (!names.length || names.length > HEADS_MAX || !names.every(n => REPO_NAME.test(n) && !n.split('/').some(p => p === '.' || p === '..')))
    return json({ error: 'Not found.' }, 404);
  const variables = Object.fromEntries(names.flatMap((n, i) => { const [o, r] = n.split('/'); return [['o' + i, o], ['n' + i, r]]; }));
  let res;
  try {
    res = await fetch(apiBase(env) + '/graphql', { method: 'POST', headers: { ...githubHeaders(session.t), 'content-type': 'application/json' },
      body: JSON.stringify({ query: headsQuery(names.length), variables }) });
  } catch { return json({ error: 'GitHub request failed. Retry.' }, 502); }
  if (!res.ok) {
    const [status, error] = ERRORS[res.status] || [502, 'GitHub request failed. Retry.'];
    return json({ error, ...(status === 401 ? { code: 'signin' } : {}) }, status);
  }
  const data = (await res.json().catch(() => null))?.data;
  if (!data || typeof data !== 'object') return json({ error: 'GitHub request failed. Retry.' }, 502);
  return json({ repos: Object.fromEntries(names.map((n, i) => [n, headOf(data['r' + i])])) });
}

async function proxy(env, request, session, path) {
  if (request.method !== 'GET') return json({ error: 'Only reads are allowed.' }, 405);
  if (path === '/heads') {
    if (session.e && Date.now() >= session.e) return json({ error: 'Your GitHub session needs a refresh.', code: 'expired' }, 401);
    return heads(env, session, new URL(request.url).search);
  }
  const target = allowedTarget(path, new URL(request.url).search);
  if (!target) return json({ error: 'Not found.' }, 404);
  if (session.e && Date.now() >= session.e) return json({ error: 'Your GitHub session needs a refresh.', code: 'expired' }, 401);
  const headers = githubHeaders(session.t);
  const etag = request.headers.get('if-none-match');
  if (etag && etag.length < 200) headers['if-none-match'] = etag;
  let res;
  try { res = await fetch(apiBase(env) + target, { headers }); }
  catch { return json({ error: 'GitHub request failed. Retry.' }, 502); }
  if (res.status === 304) return respond(null, 304, res.headers.get('etag') ? { etag: res.headers.get('etag') } : {});
  if (!res.ok) {
    const [status, error] = ERRORS[res.status] || [502, 'GitHub request failed. Retry.'];
    return json({ error, ...(status === 401 ? { code: 'signin' } : {}) }, status);
  }
  const out = { 'content-type': 'application/json; charset=utf-8' };
  if (res.headers.get('etag')) out.etag = res.headers.get('etag');
  return respond(res.body, 200, out);
}

/* ---------------------------------------------------------------- app */
/* Share links: /owner/~workspace or /owner/repo with an optional record and anchor. */
const RESERVED = new Set(['assets', 'auth', 'api', 'gh', 'pub', 'healthz', 'vendor', 'write']);
const SHARE_PATH = /^\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9_.-]{1,100}|~[a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;
function shareRepo(path) {
  const m = path.match(SHARE_PATH);
  if (!m || m[1].endsWith('-') || m[1].includes('--') || RESERVED.has(m[1].toLowerCase()) ||
      m[2] === '.' || m[2] === '..') return null;
  return `${m[1]}/${m[2]}`;
}
/* The page to return to after sign-in: the home page or a share link, never another site or app route. */
const RECORDS = new Set(['vision','anatomy','binary','design','features','progress','readme','changelog','decisions']);
function safeNext(next) {
  if (typeof next !== 'string' || next.length > 300 || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/';
  let u; try { u = new URL(next, 'https://horsemen.invalid'); } catch { return '/'; }
  if (u.origin !== 'https://horsemen.invalid' || (u.pathname !== '/' && !shareRepo(u.pathname))) return '/';
  const record = u.searchParams.get('record');
  return u.pathname + (RECORDS.has(record) ? `?record=${record}${u.hash}` : '');
}

/* ---------------------------------------------------------------- public view
   Anyone can read a public repository's records without signing in. Reads never use
   a user token (see publicHeaders), and every read first checks
   that the repository is public. No project data is cached at the edge. */
const PUBLIC_ROUTES = [[new RegExp(`^/repos/${NAME}/${NAME}$`), []], ...ROUTES.filter(([pattern, , mode]) => pattern.source.startsWith('^\\/repos') && mode !== 'pulls')];
/* GitHub refuses GitHub App client credentials on repository reads. Public reads use an optional
   public-read token (a fine-grained token with no permissions, secret GITHUB_PUBLIC_TOKEN) for the
   5,000/hour limit, or no credentials (60/hour per Cloudflare IP). GitHub answers 401 to an expired
   token, also for public repositories, so that read is tried again without it. */
const publicHeaders = token => ({ ...(token ? { authorization: 'Bearer ' + token } : {}), accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'horsemen-viewer' });
const PASS = ['etag', 'x-ratelimit-limit', 'x-ratelimit-remaining'];
async function publicFetch(env, target, token = env.GITHUB_PUBLIC_TOKEN) {
  try {
    const res = await fetch(apiBase(env) + target, { headers: publicHeaders(token), cache:'no-store' });
    return token && res.status === 401 ? publicFetch(env, target, '') : res;
  } catch { return null; }
}
function publicError(res) {
  const [status, error] = (res && res.status !== 401 && ERRORS[res.status]) || [502, 'GitHub request failed. Retry.'];
  return json({ error }, status);
}
/* Repository metadata when the repository is public; otherwise null. */
async function publicRepo(env, repo, res) {
  res ??= await publicFetch(env, `/repos/${repo}`);
  if (!res || !res.ok) return null;
  try { const meta = await res.clone().json(); return meta && meta.private === false ? meta : null; } catch { return null; }
}
async function publicProxy(env, request, path) {
  if (request.method !== 'GET') return json({ error: 'Only reads are allowed.' }, 405);
  if (!sameOrigin(request)) return json({ error: 'Request rejected.' }, 403);
  const url = new URL(request.url), target = allowedTarget(path, url.search, PUBLIC_ROUTES);
  if (!target) return json({ error: 'Not found.' }, 404);
  const repo = path.split('/').slice(2, 4).join('/'), about = await publicFetch(env, `/repos/${repo}`);
  if (!about || (!about.ok && about.status !== 404)) return publicError(about);
  if (!(await publicRepo(env, repo, about))) return json({ error: 'Repository or record is not public.' }, 404);
  const res = await publicFetch(env, target);
  if (!res?.ok) return publicError(res);
  const headers = { 'content-type': 'application/json; charset=utf-8' };
  for (const h of PASS) if (res.headers.get(h)) headers[h] = res.headers.get(h);
  if (headers.etag && request.headers.get('if-none-match') === headers.etag) return respond(null, 304, { etag: headers.etag });
  return respond(res.body, 200, headers);
}

async function appPage(env, request, session, mode = 'hosted') {
  const res = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
  if (!res.ok) return respond('App files are missing.', 500);
  let html = await res.text();
  const anchor = '<script src="/viewer.js" defer>';
  if (!html.includes('__SESSION__') || !html.includes(anchor)) return respond('App page is incompatible with hosted mode.', 500);
  const meta = mode === 'public' ? '<meta name="horsemen-mode" content="public">'
    : '<meta name="horsemen-mode" content="hosted"><meta name="horsemen-login" content="' + escapeHTML(session.l || '') + '">';
  html = html.replace('__SESSION__', mode === 'public' ? '' : await csrfFor(env, session))
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">' + meta)
    .replace(/<title>[^<]*<\/title>/, '<title>Horsemen</title>')
    .replace(anchor, '<script src="/hosted-reader.js" defer></script><script src="/hosted-catalog.js" defer></script>' + anchor);
  return respond(versioned(env, html), 200, { 'content-type': 'text/html; charset=utf-8' });
}

const STATIC = /^\/(?:[A-Za-z0-9_-]+\.(?:js|css)|vendor\/[A-Za-z0-9][A-Za-z0-9._-]*\.js|assets\/(?:[A-Za-z0-9][A-Za-z0-9_-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.(?:svg|png|webp|woff2|txt))$/;
async function staticFile(env, request, path) {
  if (!STATIC.test(path) || path.includes('..')) return respond('Not found.', 404);
  // Pass the browser's copy along, so an unchanged file answers 304 instead of its whole body.
  const conditional = {};
  for (const h of ['if-none-match', 'if-modified-since']) if (request.headers.get(h)) conditional[h] = request.headers.get(h);
  const res = await env.ASSETS.fetch(new Request(new URL(path, request.url), { headers: conditional }));
  if (!res.ok && res.status !== 304) return respond('Not found.', 404);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY)) headers.set(k, v);
  const v = new URL(request.url).searchParams.get('v');
  if (v && v === version(env) && /\.(?:js|css)$/.test(path)) headers.set('cache-control', 'public, max-age=31536000, immutable');
  else if (path.startsWith('/assets/')) headers.set('cache-control', 'public, max-age=86400');
  return new Response(res.status === 304 ? null : res.body, { status: res.status, headers });
}

function sameOrigin(request) {
  const url = new URL(request.url), origin = request.headers.get('origin'), site = request.headers.get('sec-fetch-site');
  if (origin && origin !== url.origin) return false;
  if (site && site !== 'same-origin') return false;
  return true;
}

async function handle(request, env) {
  const url = new URL(request.url), path = url.pathname;
  if (path === '/healthz') return json({ ok: configured(env) }, configured(env) ? 200 : 503);
  if (!configured(env)) return page('Horsemen', '<h1>This Horsemen instance is not configured yet.</h1><p>The operator must add the GitHub App settings. See worker/README.md.</p>', 503);

  if (path === '/auth/login') {
    if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405);
    const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
    const to = new URL(web(env) + '/login/oauth/authorize');
    to.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
    to.searchParams.set('redirect_uri', url.origin + '/auth/callback');
    to.searchParams.set('state', state);
    const account = url.searchParams.get('account');
    if (account === 'add' || account === 'switch') {
      to.searchParams.set('prompt', 'select_account');
      const login = url.searchParams.get('login');
      if (account === 'switch' && login && /^[a-z0-9-]{1,39}$/i.test(login)) to.searchParams.set('login', login);
    }
    const next = safeNext(url.searchParams.get('next'));
    return redirect(to.toString(), { 'set-cookie': cookieHeader(STATE, await seal(env, STATE, { s: state, x: Date.now() + 600000, n: next }), 600) });
  }
  if (path === '/auth/callback') {
    const p = url.searchParams, clear = { 'set-cookie': clearCookie(STATE) };
    if (p.get('error')) return redirect('/', clear);
    if (!p.get('state')) return p.get('code') ? redirect('/auth/login', clear) : errorPage(400, 'Sign-in did not finish.', clear);
    const saved = await open(env, STATE, readCookie(request, STATE));
    if (!saved || saved.s !== p.get('state') || Date.now() > saved.x || !p.get('code')) return errorPage(400, 'Sign-in expired or started in another tab.', clear);
    let session;
    try {
      const token = await tokenRequest(env, { code: p.get('code'), redirect_uri: url.origin + '/auth/callback' });
      session = newSession(token);
      // GitHub can answer 401 to a token that is seconds old.
      const user = await step('profile', apiBase(env) + '/user', { headers: githubHeaders(session.t) }, [401]);
      session.l = String(user.login || '');
    } catch (e) { return errorPage(502, `GitHub sign-in failed${e instanceof StepError ? ' at the ' + e.message : ''}. Try again.`, clear); }
    const headers = new Headers({ location: safeNext(saved.n) });
    headers.append('set-cookie', clearCookie(STATE));
    headers.append('set-cookie', await writeSession(env, session));
    return new Response(null, { status: 302, headers: withSecurity(headers) });
  }

  const session = await readSession(env, request);
  if (path === '/' || path === '/index.html') return session ? appPage(env, request, session) : signInPage(env);
  if (path.startsWith('/pub/')) return publicProxy(env, request, path.slice(4));
  const shared = shareRepo(path);
  if (shared) {
    if (session && url.searchParams.get('view') !== 'public') return appPage(env, request, session);
    if (!shared.includes('/~') && await publicRepo(env, shared)) return appPage(env, request, null, 'public');
    return session ? appPage(env, request, session) : signInPage(env, {}, shared, path + url.search);
  }

  const guarded = path.startsWith('/api/') || path.startsWith('/gh/') || path === '/auth/refresh' || path === '/auth/logout';
  if (!guarded) return staticFile(env, request, path);
  if (!session) return json({ error: 'Sign in with GitHub.', code: 'signin' }, 401, { 'set-cookie': clearCookie(SESSION) });
  if (!sameOrigin(request) || !(await csrfValid(env, session, request.headers.get('x-horsemen-session')))) return json({ error: 'Request rejected.' }, 403);

  if (path === '/api/session') {
    if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405);
    return json({login: session.l, expires_at: session.e || null, install_url: `${web(env)}/apps/${env.GITHUB_APP_SLUG}/installations/new`});
  }
  if (path === '/auth/refresh') {
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
    try {
      if (!session.r) throw new Error('no refresh token');
      const next = newSession(await tokenRequest(env, { grant_type: 'refresh_token', refresh_token: session.r }), session);
      return json({ expires_at: next.e || null }, 200, { 'set-cookie': await writeSession(env, next) });
    } catch { return json({ error: 'Sign in with GitHub again.', code: 'signin' }, 401, { 'set-cookie': clearCookie(SESSION) }); }
  }
  if (path === '/auth/logout') {
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
    await revoke(env, session.t);
    return json({ signed_out: true }, 200, { 'set-cookie': clearCookie(SESSION) });
  }
  if (path.startsWith('/gh/')) return proxy(env, request, session, path.slice(3));
  return json({ error: 'Not found.' }, 404);
}

function withSecurity(headers) {
  for (const [k, v] of Object.entries({ ...SECURITY, 'cache-control': 'no-store' })) headers.set(k, v);
  return headers;
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch { return respond('Horsemen failed to handle this request. Retry.', 500); }
  },
};
