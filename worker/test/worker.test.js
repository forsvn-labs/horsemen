/* Hosted viewer Worker contract. Failure modes covered:
   - missing configuration; signed-out visitors; tampered or foreign cookies
   - OAuth: state mismatch, install redirects without state, denied consent,
     token exchange errors, expired tokens, refresh rotation and failure, sign-out
   - CSRF: missing or wrong token, cross-site fetches, wrong methods
   - proxy: only allowlisted GitHub reads, traversal, unknown query keys,
     GitHub errors mapped without echoing provider text, conditional requests
   - static files: no Markdown or dotfiles; security and no-store headers */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';

const ORIGIN = 'https://horsemen.example';
const indexHTML = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8');
const env = (extra = {}) => ({
  GITHUB_CLIENT_ID: 'Iv1.fictional', GITHUB_CLIENT_SECRET: 'fictional-secret', GITHUB_APP_SLUG: 'horsemen-test',
  SESSION_KEY: Buffer.alloc(32, 7).toString('base64'), GITHUB_API: 'https://api.github.test', GITHUB_WEB: 'https://github.test',
  ASSETS: { fetch: async req => {
    const p = new URL(req.url).pathname;
    if (p === '/index.html' || p === '/') return new Response(indexHTML, { headers: { 'content-type': 'text/html' } });
    if (p === '/app.js') return new Response('/*app*/', { headers: { 'content-type': 'text/javascript' } });
    if (p === '/vendor/mermaid.min.js') return new Response('/*mermaid*/', { headers: { 'content-type': 'text/javascript' } });
    return new Response('not found', { status: 404 });
  } },
  ...extra,
});

let calls = [];
function mockFetch(handler) {
  calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const req = new Request(input, init); calls.push(req);
    return handler(req);
  };
}
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const call = (path, init = {}, e = env()) => worker.fetch(new Request(ORIGIN + path, init), e);
const cookieOf = (res, name = '__Host-horsemen') => res.headers.getSetCookie().map(c => c.split(';')[0]).find(c => c.startsWith(name + '=')) || '';

/* Sign in through the fake GitHub and return the session cookie and CSRF token. */
async function signIn(e = env(), token = { access_token: 'ghu_one', refresh_token: 'ghr_one', expires_in: 28800, refresh_token_expires_in: 15897600 }) {
  mockFetch(async req => {
    if (req.url.endsWith('/login/oauth/access_token')) return json(token);
    if (req.url.endsWith('/user')) return json({ login: 'operator', id: 1 });
    return json({}, 404);
  });
  const login = await call('/auth/login', {}, e);
  const state = new URL(login.headers.get('location')).searchParams.get('state');
  const res = await call(`/auth/callback?code=abc&state=${state}`, { headers: { cookie: cookieOf(login, '__Host-horsemen-state') } }, e);
  assert.equal(res.status, 302);
  const cookie = cookieOf(res);
  const page = await (await call('/', { headers: { cookie } }, e)).text();
  const csrf = page.match(/name="horsemen-session" content="([^"]+)"/)[1];
  return { cookie, csrf, headers: { cookie, 'x-horsemen-session': csrf } };
}

test('missing configuration returns a clear 503, not a crash', async () => {
  const res = await call('/', {}, env({ GITHUB_CLIENT_SECRET: '' }));
  assert.equal(res.status, 503); assert.match(await res.text(), /not configured/i);
  assert.equal((await call('/healthz', {}, env({ SESSION_KEY: '' }))).status, 503);
  assert.equal((await call('/healthz')).status, 200);
});

test('signed-out visitors get the sign-in page with security headers', async () => {
  const res = await call('/');
  assert.equal(res.status, 200); const html = await res.text();
  assert.match(html, /knight.svg/); assert.match(html, /Sign in with GitHub/); assert.match(html, /stores none of your project data/i);
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal((await call('/api/session')).status, 401);
  assert.equal((await call('/gh/user')).status, 401);
});

test('the sign-in page uses the shared Bauhaus stylesheet without inline scripts', async () => {
  const html = await (await call('/')).text();
  assert.match(html, /href="\/catalog.css"/);
  assert.doesNotMatch(html, /data-type=/, 'the old type sets are gone');
  assert.doesNotMatch(html, /<script>/, 'no inline script: the CSP allows only same-origin script files');
});

test('workspace links require sign-in, never probe public repositories, and survive OAuth', async () => {
  const { headers } = await signIn();
  const path = '/orchard/~east';
  mockFetch(() => json({}, 404));
  assert.match(await (await call(path)).text(), /next=%2Forchard%2F~east/);
  assert.match(await (await call(path, { headers })).text(), /horsemen-mode" content="hosted"/);
  assert.equal(calls.length, 0);
  assert.equal((await call('/orchard/~../bad')).status, 404);
  const login = await call('/auth/login?next=' + encodeURIComponent(path));
  const state = new URL(login.headers.get('location')).searchParams.get('state');
  mockFetch(req => json(req.url.endsWith('/user') ? {login:'farmer'} : {access_token:'fictional'}));
  const back = await call(`/auth/callback?state=${state}&code=ok`, {headers:{cookie:cookieOf(login, '__Host-horsemen-state')}});
  assert.equal(back.headers.get('location'), path);
});

test('login redirects to GitHub with a state bound to a short-lived cookie', async () => {
  const res = await call('/auth/login');
  assert.equal(res.status, 302);
  const to = new URL(res.headers.get('location'));
  assert.equal(to.origin + to.pathname, 'https://github.test/login/oauth/authorize');
  assert.equal(to.searchParams.get('client_id'), 'Iv1.fictional');
  assert.equal(to.searchParams.get('redirect_uri'), ORIGIN + '/auth/callback');
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /^__Host-horsemen-state=/); assert.match(cookie, /HttpOnly/); assert.match(cookie, /Secure/); assert.match(cookie, /SameSite=Lax/); assert.match(cookie, /Max-Age=600/);
  assert.ok(cookie.includes(to.searchParams.get('state')) === false, 'the cookie does not expose the raw state');
});

test('callback rejects a wrong state, restarts after install, and handles denial and exchange errors', async () => {
  const login = await call('/auth/login');
  const bad = await call('/auth/callback?code=abc&state=forged', { headers: { cookie: cookieOf(login, '__Host-horsemen-state') } });
  assert.equal(bad.status, 400); assert.doesNotMatch(bad.headers.get('set-cookie') || '', /__Host-horsemen=[^;]/);
  const install = await call('/auth/callback?code=abc&installation_id=5&setup_action=install');
  assert.equal(install.status, 302); assert.equal(install.headers.get('location'), '/auth/login');
  const denied = await call('/auth/callback?error=access_denied&state=x');
  assert.equal(denied.status, 302); assert.equal(denied.headers.get('location'), '/');
  mockFetch(async () => json({ error: 'bad_verification_code', error_description: 'secret provider text' }));
  const login2 = await call('/auth/login'); const state = new URL(login2.headers.get('location')).searchParams.get('state');
  const failed = await call(`/auth/callback?code=abc&state=${state}`, { headers: { cookie: cookieOf(login2, '__Host-horsemen-state') } });
  assert.equal(failed.status, 502); const text = await failed.text();
  assert.doesNotMatch(text, /secret provider text/); assert.doesNotMatch(failed.headers.get('set-cookie') || '', /__Host-horsemen=[^;]/);
});

/* GitHub sometimes fails one request. Failure modes: no answer, an answer that breaks off or a 5xx at both
   steps; a 401 for a token that is seconds old at the profile step; a refused code, which is final. */
async function callback(token, profile) {
  const seen = { token: 0, profile: 0 };
  const broken = () => new Response(new ReadableStream({ pull(c) { c.error(new TypeError('network')); } }), { status: 200 });
  const answer = step => { if (step === 'down') throw new TypeError('network'); if (step === 'broken') return broken(); return typeof step === 'number' ? json({ message: 'secret provider text' }, step) : json(step); };
  mockFetch(async req => req.url.endsWith('/login/oauth/access_token') ? answer(token[Math.min(seen.token++, token.length - 1)]) : answer(profile[Math.min(seen.profile++, profile.length - 1)]));
  const login = await call('/auth/login'), state = new URL(login.headers.get('location')).searchParams.get('state');
  return { seen, res: await call(`/auth/callback?code=abc&state=${state}`, { headers: { cookie: cookieOf(login, '__Host-horsemen-state') } }) };
}
const TOKEN = { access_token: 'ghu_one' }, PROFILE = { login: 'operator' };

test('sign-in survives one failed request to GitHub', async () => {
  for (const [token, profile, expected] of [
    [['down', TOKEN], [PROFILE], { token: 2, profile: 1 }], [[503, TOKEN], [PROFILE], { token: 2, profile: 1 }],
    [['broken', TOKEN], [PROFILE], { token: 2, profile: 1 }], [[TOKEN], ['broken', PROFILE], { token: 1, profile: 2 }],
    [[TOKEN], ['down', PROFILE], { token: 1, profile: 2 }], [[TOKEN], [502, PROFILE], { token: 1, profile: 2 }], [[TOKEN], [401, PROFILE], { token: 1, profile: 2 }],
  ]) {
    const { res, seen } = await callback(token, profile), name = JSON.stringify([token, profile]);
    assert.equal(res.status, 302, name); assert.ok(cookieOf(res).length > 40, name); assert.deepEqual(seen, expected, name);
  }
});

test('a sign-in that fails names the step, tries at most twice and sets no session', async () => {
  for (const [token, profile, expected, step] of [
    [[{ error: 'bad_verification_code' }], [PROFILE], { token: 1, profile: 0 }, /token step/], [[404], [PROFILE], { token: 1, profile: 0 }, /token step \(404\)/],
    [['down'], [PROFILE], { token: 2, profile: 0 }, /token step \(no valid answer\)/], [[503], [PROFILE], { token: 2, profile: 0 }, /token step \(503\)/],
    [['broken'], [PROFILE], { token: 2, profile: 0 }, /token step \(no valid answer\)/], [[TOKEN], ['broken'], { token: 1, profile: 2 }, /profile step \(no valid answer\)/],
    [[TOKEN], [401], { token: 1, profile: 2 }, /profile step \(401\)/], [[TOKEN], [403], { token: 1, profile: 1 }, /profile step \(403\)/],
  ]) {
    const { res, seen } = await callback(token, profile), name = JSON.stringify([token, profile]), text = await res.text();
    assert.equal(res.status, 502, name); assert.match(text, step, name); assert.match(text, /Sign in again/, name);
    assert.doesNotMatch(text, /secret provider text|bad_verification_code|ghu_one/, name); assert.equal(cookieOf(res), '', name); assert.deepEqual(seen, expected, name);
  }
});

test('one failed request to GitHub does not sign a visitor out during a refresh', async () => {
  const { headers } = await signIn(); let tries = 0;
  mockFetch(async () => ++tries === 1 ? json({}, 503) : json({ access_token: 'ghu_new', refresh_token: 'ghr_new', expires_in: 28800 }));
  const res = await call('/auth/refresh', { method: 'POST', headers });
  assert.equal(res.status, 200); assert.equal(tries, 2); assert.ok(cookieOf(res).length > 40);
});

test('a successful sign-in stores tokens only in an encrypted HttpOnly cookie', async () => {
  const { cookie, csrf } = await signIn();
  assert.match(cookie, /^__Host-horsemen=/); assert.doesNotMatch(cookie, /ghu_one|ghr_one|operator/);
  assert.match(csrf, /^[A-Za-z0-9_-]{43}$/);
  const exchange = calls.find(r => r.url.endsWith('/login/oauth/access_token'));
  assert.ok(exchange, 'code exchange happened');
  const page = await (await call('/', { headers: { cookie } })).text();
  assert.match(page, /<meta name="horsemen-mode" content="hosted">/);
  assert.ok(page.indexOf('/hosted-reader.js') > 0 && page.indexOf('/hosted-reader.js') < page.indexOf('/viewer.js'));
  assert.doesNotMatch(page, /__SESSION__/);
  assert.match(page, /<meta name="horsemen-login" content="operator">/);
});

test('the login meta is escaped', async () => {
  const e = env();
  mockFetch(async req => req.url.endsWith('/login/oauth/access_token') ? json({ access_token: 't' }) : json({ login: '"><script>x</script>' }));
  const login = await call('/auth/login', {}, e); const state = new URL(login.headers.get('location')).searchParams.get('state');
  const res = await call(`/auth/callback?code=c&state=${state}`, { headers: { cookie: cookieOf(login, '__Host-horsemen-state') } }, e);
  const page = await (await call('/', { headers: { cookie: cookieOf(res) } }, e)).text();
  assert.doesNotMatch(page, /<script>x/); assert.match(page, /content="&quot;&gt;&lt;script&gt;/);
});

test('tampered cookies and cookies from another key are signed out', async () => {
  const { cookie, csrf } = await signIn();
  const flipped = cookie.slice(0, -2) + (cookie.at(-2) === 'A' ? 'B' : 'A') + cookie.at(-1);
  assert.match(await (await call('/', { headers: { cookie: flipped } })).text(), /Sign in with GitHub/);
  const other = env({ SESSION_KEY: Buffer.alloc(32, 9).toString('base64') });
  assert.equal((await call('/api/session', { headers: { cookie, 'x-horsemen-session': csrf } }, other)).status, 401);
});

test('API calls need the CSRF token, a same-origin request, and the right method', async () => {
  const { cookie, csrf, headers } = await signIn();
  assert.equal((await call('/api/session', { headers: { cookie } })).status, 403);
  assert.equal((await call('/api/session', { headers: { cookie, 'x-horsemen-session': csrf.replace(/^./, c => c === 'a' ? 'b' : 'a') } })).status, 403);
  assert.equal((await call('/api/session', { headers: { ...headers, 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.equal((await call('/api/session', { headers: { ...headers, origin: 'https://evil.example' } })).status, 403);
  assert.equal((await call('/gh/user', { method: 'POST', headers })).status, 405);
  assert.equal((await call('/auth/logout', { headers })).status, 405);
  const session = await (await call('/api/session', { headers })).json();
  assert.equal(session.login, 'operator'); assert.equal(session.install_url, 'https://github.test/apps/horsemen-test/installations/new');
  assert.ok(session.expires_at > Date.now());
});

test('the proxy forwards only allowlisted GitHub reads with the user token', async () => {
  const { headers } = await signIn();
  mockFetch(async () => json({ ok: true }, 200, { etag: 'W/"1"', 'x-ratelimit-remaining': '4999' }));
  const sha = 'a'.repeat(40);
  const allowed = ['/user', '/user/installations?per_page=100&page=2', '/user/installations/5/repositories?per_page=100&page=1',
    '/repos/example/alpha/commits/feature%2Fx', `/repos/example/alpha/git/trees/${sha}?recursive=1`, '/repos/example/alpha/pulls/7',
    `/repos/example/alpha/contents/.horsemen/product.json?ref=${sha}`, `/repos/example/alpha/contents/VISION.md?ref=${sha}`, `/repos/example/alpha/contents/.horsemen/VISION.md?ref=${sha}`,
    `/repos/example/alpha/contents/docs/a%20b.png?ref=${sha}`,
    `/repos/example/alpha/contents/.horsemen/media/board-1a2b3c4d.png?ref=${sha}`, `/repos/example/alpha/contents/apps/web/.horsemen/media/route-map.svg?ref=${sha}`];
  for (const p of allowed) {
    const res = await call('/gh' + p, { headers }); assert.equal(res.status, 200, p);
    const forwarded = calls.at(-1); assert.equal(forwarded.url, 'https://api.github.test' + p);
    assert.equal(forwarded.headers.get('authorization'), 'Bearer ghu_one'); assert.equal(forwarded.method, 'GET');
    assert.equal(res.headers.get('cache-control'), 'no-store'); assert.equal(res.headers.get('x-ratelimit-remaining'), null);
  }
  const before = calls.length;
  const denied = ['/user/repos', '/repos/example/alpha', '/repos/example/alpha/contents/../secrets', '/repos/example/alpha/contents/docs/%2E%2E%2Fsecrets',
    '/repos/../alpha/pulls/1', '/repos/example/alpha/pulls/0', '/repos/example/alpha/git/blobs/xyz', '/orgs/example/repos', '/repos/example/alpha/actions/secrets',
    `/repos/example/alpha/contents/a%5Cb.png?ref=${sha}`, `/repos/example/alpha/git/blobs/${sha}`,
    `/repos/example/alpha/contents/docs/a%20b.md?ref=${sha}`, `/repos/example/alpha/contents/.horsemen/rollup.md?ref=${sha}`,
    `/repos/example/alpha/contents/.horsemen/workspace.json?ref=${sha}`, '/repos/example/alpha/contents/VISION.md?ref=main'];
  for (const p of denied) assert.equal((await call('/gh' + p, { headers })).status, 404, p);
  assert.equal(calls.length, before, 'denied paths never reach GitHub');
  await call('/gh/user?per_page=1&access_token=x', { headers });
  assert.equal(calls.at(-1).url, 'https://api.github.test/user', 'unknown query keys are dropped');
});

/* Catch-up reads (web/hosted-reader.js Reader.changes): the commit list of one branch since or until a time, optionally
   for one record path, and the open or recently closed pull requests of the repository. Strict queries only. */
test('the proxy forwards catch-up commit and pull request lists with strict queries', async () => {
  const { headers } = await signIn();
  mockFetch(async () => json([]));
  const sha = 'a'.repeat(40);
  const allowed = [
    [`/repos/example/alpha/commits?sha=${sha}&until=2026-11-26T09:00:00Z&per_page=1`, `/repos/example/alpha/commits?sha=${sha}&until=2026-11-26T09%3A00%3A00Z&per_page=1`],
    [`/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09:00:00Z&per_page=100&page=3`, `/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09%3A00%3A00Z&per_page=100&page=3`],
    [`/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09:00:00Z&path=apps/web/DECISIONS.md&per_page=100&page=1&evil=1`, `/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09%3A00%3A00Z&path=apps%2Fweb%2FDECISIONS.md&per_page=100&page=1`],
    ['/repos/example/alpha/pulls?state=closed&sort=updated&direction=desc&per_page=100', '/repos/example/alpha/pulls?state=closed&sort=updated&direction=desc&per_page=100'],
    ['/repos/example/alpha/pulls?state=open&per_page=100', '/repos/example/alpha/pulls?state=open&per_page=100'],
  ];
  for (const [p, forwarded] of allowed) {
    const res = await call('/gh' + p, { headers }); assert.equal(res.status, 200, p);
    assert.equal(calls.at(-1).url, 'https://api.github.test' + forwarded, p);
    assert.equal(calls.at(-1).headers.get('authorization'), 'Bearer ghu_one');
  }
  const before = calls.length;
  const denied = [
    '/repos/example/alpha/commits', `/repos/example/alpha/commits?since=2026-11-26T09:00:00Z`, '/repos/example/alpha/commits?sha=main&since=2026-11-26T09:00:00Z',
    `/repos/example/alpha/commits?sha=${sha}`, `/repos/example/alpha/commits?sha=${sha}&since=yesterday`, `/repos/example/alpha/commits?sha=${sha}&since=2026-11-26`,
    `/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09:00:00Z&path=../secrets`, `/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09:00:00Z&path=a/./b.md`,
    `/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09:00:00Z&path=/etc/passwd`, `/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09:00:00Z&per_page=101`,
    `/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09:00:00Z&page=11`, `/repos/example/alpha/commits?sha=${sha}&since=2026-11-26T09:00:00Z&author=ada`.replace('&author=ada', '&per_page=0'),
    '/repos/example/alpha/pulls?state=all', '/repos/example/alpha/pulls?state=closed&sort=created', '/repos/example/alpha/pulls?state=closed&direction=asc',
    '/repos/example/alpha/pulls', '/repos/example/alpha/pulls?state=open&per_page=1000', '/repos/example/alpha/pulls?state=closed&head=example:main',
    '/search/issues?q=repo:example/alpha', '/repos/example/alpha/compare/main...dev',
  ];
  for (const p of denied) assert.equal((await call('/gh' + p, { headers })).status, 404, p);
  assert.equal(calls.length, before, 'denied queries never reach GitHub');
});

test('GitHub errors map to plain messages without provider text; 304 passes through', async () => {
  const { headers } = await signIn();
  for (const [status, expected] of [[401, 401], [403, 403], [429, 403], [404, 404], [409, 409], [422, 422], [500, 502]]) {
    mockFetch(async () => json({ message: 'provider detail with private path' }, status));
    const res = await call('/gh/user', { headers }); assert.equal(res.status, expected, String(status));
    const body = await res.json(); assert.ok(body.error); assert.doesNotMatch(body.error, /private path/);
  }
  mockFetch(async () => { throw new TypeError('network down'); });
  assert.equal((await call('/gh/user', { headers })).status, 502);
  mockFetch(async req => req.headers.get('if-none-match') === 'W/"1"' ? new Response(null, { status: 304, headers: { etag: 'W/"1"' } }) : json({}));
  const res = await call('/gh/user', { headers: { ...headers, 'if-none-match': 'W/"1"' } });
  assert.equal(res.status, 304); assert.equal(res.headers.get('etag'), 'W/"1"');
});

test('expired tokens ask for a refresh; refresh rotates the cookie or signs out', async () => {
  const e = env();
  const { headers } = await signIn(e, { access_token: 'ghu_old', refresh_token: 'ghr_old', expires_in: -10, refresh_token_expires_in: 1000 });
  mockFetch(async () => json({}));
  const expired = await call('/gh/user', { headers }, e);
  assert.equal(expired.status, 401); assert.equal((await expired.json()).code, 'expired'); assert.equal(calls.length, 0);
  mockFetch(async req => req.url.endsWith('/login/oauth/access_token') ? json({ access_token: 'ghu_new', refresh_token: 'ghr_new', expires_in: 28800, refresh_token_expires_in: 1000 }) : json({}));
  const refreshed = await call('/auth/refresh', { method: 'POST', headers }, e);
  assert.equal(refreshed.status, 200); const body = new URLSearchParams(await calls[0].text());
  assert.equal(body.get('grant_type'), 'refresh_token'); assert.equal(body.get('refresh_token'), 'ghr_old');
  const cookie = cookieOf(refreshed); assert.notEqual(cookie, headers.cookie);
  mockFetch(async () => json({ ok: true }));
  assert.equal((await call('/gh/user', { headers: { cookie, 'x-horsemen-session': headers['x-horsemen-session'] } }, e)).status, 200);
  assert.equal(calls.at(-1).headers.get('authorization'), 'Bearer ghu_new');
  mockFetch(async () => json({ error: 'bad_refresh_token' }));
  const failed = await call('/auth/refresh', { method: 'POST', headers }, e);
  assert.equal(failed.status, 401); assert.match(failed.headers.get('set-cookie'), /__Host-horsemen=; .*Max-Age=0/);
});

test('sign-out revokes the token and clears the cookie', async () => {
  const { headers } = await signIn();
  mockFetch(async () => new Response(null, { status: 204 }));
  const res = await call('/auth/logout', { method: 'POST', headers });
  assert.equal(res.status, 200); assert.match(res.headers.get('set-cookie'), /Max-Age=0/);
  const revoke = calls[0]; assert.equal(revoke.method, 'DELETE'); assert.equal(revoke.url, 'https://api.github.test/applications/Iv1.fictional/token');
  assert.equal(revoke.headers.get('authorization'), 'Basic ' + Buffer.from('Iv1.fictional:fictional-secret').toString('base64'));
  mockFetch(async () => { throw new TypeError('down'); });
  assert.equal((await call('/auth/logout', { method: 'POST', headers })).status, 200, 'sign-out works when GitHub is down');
});

test('static files exclude Markdown and dotfiles and carry security headers', async () => {
  for (const p of ['/README.md', '/.assetsignore', '/assets/../README.md', '/unknown']) assert.equal((await call(p)).status, 404, p);
  const js = await call('/app.js'); assert.equal(js.status, 200);
  assert.equal(js.headers.get('x-content-type-options'), 'nosniff'); assert.match(js.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

/* Page files. Failure modes: every visit downloads every file again; a deploy leaves an old script cached
   beside a new page; a wallpaper or font revalidates on every visit. */
const versioned = () => env({ CF_VERSION_METADATA: { id: 'v1-fictional' }, ASSETS: { fetch: async req => {
  const p = new URL(req.url).pathname;
  if (p === '/' || p === '/index.html') return new Response(indexHTML, { headers: { 'content-type': 'text/html' } });
  if (req.headers.get('if-none-match') === '"same"') return new Response(null, { status: 304, headers: { etag: '"same"' } });
  return new Response('x', { headers: { etag: '"same"', 'cache-control': 'public, max-age=0, must-revalidate' } });
} } });

test('page files revalidate with the browser copy instead of downloading again', async () => {
  for (const p of ['/viewer.js', '/catalog.css', '/assets/wall/ridge-wide.webp']) {
    const res = await call(p, { headers: { 'if-none-match': '"same"' } }, versioned());
    assert.equal(res.status, 304, p);
    assert.equal(res.headers.get('etag'), '"same"');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  }
});

test('the app links scripts and styles to this deploy, and only those links are cached for good', async () => {
  const e = versioned(), { headers } = await signIn(e);
  const html = await (await call('/', { headers }, e)).text();
  for (const f of ['catalog.css', 'markdown.js', 'media.js', 'catalog.js', 'viewer.js', 'hosted-reader.js', 'hosted-catalog.js'])
    assert.match(html, new RegExp(`(?:src|href)="/${f.replace('.', '\\.')}\\?v=v1-fictional"`), f);
  assert.match((await (await call('/', {}, e)).text()), /href="\/catalog\.css\?v=v1-fictional"/, 'sign-in page');
  const forever = await call('/viewer.js?v=v1-fictional', {}, e);
  assert.equal(forever.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  for (const p of ['/viewer.js', '/viewer.js?v=v0-old'])
    assert.equal((await call(p, {}, e)).headers.get('cache-control'), 'public, max-age=0, must-revalidate', p);
  assert.equal((await call('/assets/wall/ridge-wide.webp', {}, e)).headers.get('cache-control'), 'public, max-age=86400');
  const plain = await (await call('/', { headers: (await signIn()).headers })).text();
  assert.match(plain, /src="\/viewer\.js"/, 'without version metadata, links stay plain');
});

/* Share links. Failure modes: a shared path loses its target through sign-in;
   an open redirect through `next`; reserved app paths served as projects. */
test('a shared project path opens the app, or sign-in that returns to the same link', async () => {
  const signedOut = await call('/example/alpha?record=progress');
  assert.equal(signedOut.status, 200); const html = await signedOut.text();
  assert.match(html, /Sign in to open <b>example\/alpha<\/b>/);
  assert.match(html, /href="\/auth\/login\?next=%2Fexample%2Falpha%3Frecord%3Dprogress"/);
  const login = await call('/auth/login?next=' + encodeURIComponent('/example/alpha?record=progress'));
  const state = new URL(login.headers.get('location')).searchParams.get('state');
  mockFetch(async req => req.url.endsWith('/login/oauth/access_token') ? json({ access_token: 't' }) : json({ login: 'operator' }));
  const back = await call(`/auth/callback?code=c&state=${state}`, { headers: { cookie: cookieOf(login, '__Host-horsemen-state') } });
  assert.equal(back.status, 302); assert.equal(back.headers.get('location'), '/example/alpha?record=progress');
  const app = await call('/example/alpha?record=progress', { headers: { cookie: cookieOf(back) } });
  assert.match(await app.text(), /<meta name="horsemen-mode" content="hosted">/);
});

test('viewer mode disables write routes even with legacy credentials', async () => {
  const e = env({GITHUB_APP_MODE:'single', EDITOR_CLIENT_ID:'old', EDITOR_CLIENT_SECRET:'old', EDITOR_APP_SLUG:'old'});
  const {cookie,csrf} = await signIn(e);
  const headers = {cookie, 'x-horsemen-session':csrf};
  for (const path of ['/auth/edit/login','/write/access','/write/target','/write/canvas']) {
    assert.equal((await call(path,{headers},e)).status,404,path);
  }
  const session = await (await call('/api/session',{headers},e)).json();
  assert.equal(session.editor,undefined);
});

test('sign-in retains only v3 record links', async () => {
  const link = '/example/alpha?root=apps%2Fweb&canvas=progress&node=s-shipped&record=progress';
  const signedOut = await call(link);
  assert.match(await signedOut.text(), new RegExp('href="/auth/login\\?next=' + encodeURIComponent(link).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"'));
  const back = async next => {
    const login = await call('/auth/login?next=' + encodeURIComponent(next));
    const state = new URL(login.headers.get('location')).searchParams.get('state');
    mockFetch(async req => req.url.endsWith('/login/oauth/access_token') ? json({ access_token: 't' }) : json({ login: 'operator' }));
    return (await call(`/auth/callback?code=c&state=${state}`, { headers: { cookie: cookieOf(login, '__Host-horsemen-state') } })).headers.get('location');
  };
  assert.equal(await back(link), '/example/alpha?record=progress');
  for (const [next, expected] of [
    ['/example/alpha?canvas=progress&node=s-shipped&evil=1&next=//evil.example', '/example/alpha'],
    ['/example/alpha?record=usage', '/example/alpha'],
    ['/example/alpha?record=structure', '/example/alpha'],
    ['/example/alpha?record=features#export-board', '/example/alpha?record=features#export-board'],
    ['/?canvas=progress&node=s-shipped', '/'],
  ]) assert.equal(await back(next), expected, next);
});

test('sign-in never redirects outside the app', async () => {
  for (const next of ['//evil.example/x', 'https://evil.example', '/\\evil.example', '/auth/logout', '/gh/user', 'javascript:alert(1)', '/' + 'a'.repeat(400), '/a/b/c']) {
    const login = await call('/auth/login?next=' + encodeURIComponent(next));
    const state = new URL(login.headers.get('location')).searchParams.get('state');
    mockFetch(async req => req.url.endsWith('/login/oauth/access_token') ? json({ access_token: 't' }) : json({ login: 'operator' }));
    const back = await call(`/auth/callback?code=c&state=${state}`, { headers: { cookie: cookieOf(login, '__Host-horsemen-state') } });
    assert.equal(back.headers.get('location'), '/', next);
  }
});

test('reserved paths are not project links', async () => {
  for (const p of ['/assets/icons', '/api/x', '/gh/x', '/auth/x', '/a/b/c']) {
    const res = await call(p); assert.doesNotMatch(await res.text(), /Sign in to open/, p);
  }
});

/* Diagrams and images. Failure modes: the Mermaid file served as a share link or
   not at all; other vendor files or traversal served; images blocked by the CSP;
   scripts allowed to use eval. */
test('the Mermaid file is a static file, and the CSP allows blob images only', async () => {
  const res = await call('/vendor/mermaid.min.js');
  assert.equal(res.status, 200); assert.equal(await res.text(), '/*mermaid*/');
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /img-src 'self' blob: https:;/); assert.match(csp, /script-src 'self';/); assert.doesNotMatch(csp, /unsafe-eval|data:/);
  for (const p of ['/vendor/README.md', '/vendor/mermaid.LICENSE.txt', '/vendor/mermaid.min.js.map', '/vendor/a/b.js', '/vendor/.hidden.js']) {
    const r = await call(p); assert.equal(r.status, 404, p); assert.doesNotMatch(await r.text(), /Sign in to open/, p);
  }
});

/* Public view. Failure modes: a private repository leaks to an anonymous visitor;
   a user token is used for anonymous reads; non-repository GitHub routes become
   public; cross-site pages use the proxy; GitHub is called for every view. */
function memoryCache() {
  const store = new Map();
  return { store, match: async req => store.get(new Request(req).url)?.clone(), put: async (req, res) => { store.set(new Request(req).url, res.clone()); } };
}
function publicGitHub({ privateRepo = false } = {}) {
  mockFetch(async req => {
    const u = new URL(req.url);
    if (u.pathname === '/repos/example/open') return json({ id: 7, full_name: 'example/open', private: false, visibility: 'public', default_branch: 'main' });
    if (u.pathname === '/repos/example/secret') return privateRepo ? json({ id: 8, full_name: 'example/secret', private: true }) : json({ message: 'Not Found' }, 404);
    if (u.pathname.startsWith('/repos/example/open/commits/')) return req.headers.get('if-none-match') === '"c1"' ? new Response(null, { status: 304, headers: { etag: '"c1"' } }) : json({ sha: 'a'.repeat(40) }, 200, { etag: '"c1"', 'x-ratelimit-limit': '5000', 'x-ratelimit-remaining': '4999' });
    if (u.pathname === '/repos/example/open/contents/VISION.md') return json({ encoding: 'base64', content: 'IyBIaQ==' });
    if (u.pathname === '/repos/example/open/commits') return json([]);
    return json({ message: 'Not Found' }, 404);
  });
}
// GitHub rejects GitHub App client credentials on repository reads, so public reads use a
// dedicated public-read token when one is set, and no credentials otherwise. Never a user token.
const anonymous = null, publicToken = 'Bearer github_pat_public_fictional';

test('a signed-out visitor sees a public product without signing in', async () => {
  publicGitHub(); const e = env({ CACHE: memoryCache() });
  const res = await call('/example/open?record=progress', {}, e);
  const html = await res.text();
  assert.match(html, /<meta name="horsemen-mode" content="public">/); assert.doesNotMatch(html, /Sign in with GitHub<\/a>\n<small>/);
  assert.equal(res.headers.get('set-cookie'), null, 'no cookie for public view');
  assert.doesNotMatch(html, /__SESSION__/);
  assert.equal(calls[0].headers.get('authorization'), anonymous, 'repository check sends no user token');
});

test('private, missing, and unreadable repositories still ask for sign-in', async () => {
  for (const privateRepo of [true, false]) {
    publicGitHub({ privateRepo });
    const html = await (await call('/example/secret', {}, env({ CACHE: memoryCache() }))).text();
    assert.match(html, /Sign in to open <b>example\/secret<\/b>/, String(privateRepo));
  }
  mockFetch(async () => { throw new TypeError('down'); });
  assert.match(await (await call('/example/open', {}, env({ CACHE: memoryCache() }))).text(), /Sign in to open/);
});

test('the public proxy reads only public repositories, without user credentials', async () => {
  publicGitHub({ privateRepo: true }); const e = env({ CACHE: memoryCache() });
  const h = { 'sec-fetch-site': 'same-origin' };
  const ok = await call('/pub/repos/example/open/contents/VISION.md?ref=' + 'b'.repeat(40), { headers: h }, e);
  assert.equal(ok.status, 200); assert.equal((await ok.json()).encoding, 'base64');
  assert.ok(calls.every(r => r.headers.get('authorization') === anonymous));
  assert.equal((await call('/pub/repos/example/open', { headers: h }, e)).status, 200);
  const before = calls.length;
  for (const p of ['/pub/repos/example/secret/contents/VISION.md?ref=' + 'b'.repeat(40), '/pub/user', '/pub/user/installations', '/pub/repos/example/open/actions/secrets', '/pub/repos/example/open/contents/../x'])
    assert.equal((await call(p, { headers: h }, e)).status, 404, p);
  assert.ok(calls.slice(before).every(r => new URL(r.url).pathname === '/repos/example/secret'), 'denied routes never fetch content');
  assert.equal((await call('/pub/repos/example/open', { method: 'POST', headers: h }, e)).status, 405);
  assert.equal((await call('/pub/repos/example/open', { headers: { 'sec-fetch-site': 'cross-site' } }, e)).status, 403);
});

test('a signed-in visitor never sends a user token through the public proxy', async () => {
  const { headers } = await signIn(); publicGitHub();
  await call('/pub/repos/example/open/commits/main', { headers: { ...headers, 'sec-fetch-site': 'same-origin' } }, env({ CACHE: memoryCache() }));
  assert.ok(calls.length && calls.every(r => r.headers.get('authorization') === anonymous));
  publicGitHub();
  await call('/pub/repos/example/open/commits/main', { headers: { ...headers, 'sec-fetch-site': 'same-origin' } }, env({ CACHE: memoryCache(), GITHUB_PUBLIC_TOKEN: 'github_pat_public_fictional' }));
  assert.ok(calls.length && calls.every(r => r.headers.get('authorization') === publicToken), 'the public-read token when set');
});

test('a public token that GitHub rejects does not make public repositories look private', async () => {
  publicGitHub(); const github = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    const res = await github(...args);
    return calls.at(-1).headers.get('authorization') === publicToken ? json({ message: 'Bad credentials' }, 401) : res;
  };
  const e = env({ GITHUB_PUBLIC_TOKEN: 'github_pat_public_fictional' }), h = { 'sec-fetch-site': 'same-origin' };
  assert.match(await (await call('/example/open', {}, e)).text(), /<meta name="horsemen-mode" content="public">/);
  assert.equal((await call('/pub/repos/example/open/contents/VISION.md?ref=' + 'b'.repeat(40), { headers: h }, e)).status, 200);
  assert.equal((await call('/pub/repos/example/secret', { headers: h }, e)).status, 404);
  assert.deepEqual([...new Set(calls.map(r => r.headers.get('authorization')))], [publicToken, anonymous], 'the token first, then no credentials');
});

test('the public proxy says that GitHub refused a read, not that the repository is private', async () => {
  const h = { 'sec-fetch-site': 'same-origin' }, read = async () => { const res = await call('/pub/repos/example/open', { headers: h }); return [res.status, (await res.json()).error]; };
  for (const [status, expected] of [[403, [403, /rate limit/]], [429, [403, /rate limit/]], [401, [502, /Retry/]], [500, [502, /Retry/]], [404, [404, /not public/]]]) {
    mockFetch(async () => json({ message: 'x' }, status));
    const [got, error] = await read();
    assert.equal(got, expected[0], String(status)); assert.match(error, expected[1]);
  }
  mockFetch(async () => { throw new TypeError('down'); });
  assert.equal((await read())[0], 502);
  publicGitHub({ privateRepo: true });
  assert.equal((await call('/pub/repos/example/secret', { headers: h })).status, 404);
});

test('public reads recheck access and keep no copies at the edge, with 304 support', async () => {
  publicGitHub(); const cache = memoryCache(); const e = env({ CACHE: cache }); const h = { 'sec-fetch-site': 'same-origin' };
  const blob = '/pub/repos/example/open/contents/VISION.md?ref=' + 'c'.repeat(40);
  await call(blob, { headers: h }, e); const n = calls.length;
  const again = await call(blob, { headers: h }, e);
  assert.equal(again.status, 200); assert.ok(calls.length > n, 'access is checked on each read');
  assert.equal(again.headers.get('cache-control'), 'no-store');
  const head = await call('/pub/repos/example/open/commits/main', { headers: h }, e);
  assert.equal(head.headers.get('etag'), '"c1"'); assert.equal(head.headers.get('x-ratelimit-limit'), '5000');
  const same = await call('/pub/repos/example/open/commits/main', { headers: { ...h, 'if-none-match': '"c1"' } }, e);
  assert.equal(same.status, 304);
});

test('a signed-in visitor can open the public view of a public repository', async () => {
  const { cookie } = await signIn(); publicGitHub();
  const html = await (await call('/example/open?view=public', { headers: { cookie } }, env({ CACHE: memoryCache() }))).text();
  assert.match(html, /<meta name="horsemen-mode" content="public">/);
});

test('the sign-in page links to the open source project', async () => {
  assert.match(await (await call('/')).text(), /href="https:\/\/github.com\/forsvn-labs\/horsemen"/);
});

test('every response disables frames and prevents embedding Horsemen', async () => {
  const directive = (csp, name) => (csp.split(';').map(p => p.trim()).find(p => p.startsWith(name + ' ')) || '').split(/\s+/).slice(1);
  const { headers } = await signIn();
  publicGitHub(); const pub = await call('/example/open?canvas=pilot', {}, env({ CACHE: memoryCache() }));
  const responses = { signIn: await call('/'), app: await call('/', { headers }), public: pub, script: await call('/app.js'), missing: await call('/unknown'), api: await call('/api/session', { headers }) };
  for (const [name, res] of Object.entries(responses)) {
    const csp = res.headers.get('content-security-policy');
    assert.deepEqual(directive(csp, 'frame-src'), ["'none'"], name);
    assert.deepEqual(directive(csp, 'frame-ancestors'), ["'none'"], name);
    assert.equal(res.headers.get('x-frame-options'), 'DENY', name);
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer', name + ': the page keeps no-referrer; only the YouTube frame sends the origin');
    assert.deepEqual(directive(csp, 'img-src'), ["'self'", 'blob:', 'https:'], name + ': images may be loaded over HTTPS');
    assert.deepEqual(directive(csp, 'connect-src'), ["'self'"], name);
  }
});

test('adding or switching an account uses GitHub account selection and keeps the OAuth state', async () => {
  for (const [query, login] of [['?account=add', null], ['?account=switch&login=pilot-2','pilot-2'], ['?account=switch&login=bad%2Fname',null], ['',null]]) {
    const res = await call('/auth/login' + query);
    const params = new URL(res.headers.get('location')).searchParams;
    assert.equal(params.get('prompt'), query ? 'select_account' : null);
    assert.equal(params.get('login'), login);
    assert.ok(params.get('state'));
  }
});

test('the public proxy reads commit lists of public repositories but no pull request lists', async () => {
  publicGitHub(); const e = env({ CACHE: memoryCache() }), h = { 'sec-fetch-site': 'same-origin' }, sha = 'a'.repeat(40);
  assert.equal((await call(`/pub/repos/example/open/commits?sha=${sha}&since=2026-11-26T09:00:00Z&per_page=100&page=1`, { headers: h }, e)).status, 200);
  assert.ok(calls.every(r => r.headers.get('authorization') === anonymous));
  for (const q of ['state=open&per_page=100', 'state=closed&sort=updated&direction=desc&per_page=100'])
    assert.equal((await call('/pub/repos/example/open/pulls?' + q, { headers: h }, e)).status, 404, q);
});

test('sign-in opens on the ridge wallpaper, and wallpapers load as static images', async () => {
  const html = await (await call('/')).text();
  assert.match(html, /<main class="intro signin wall ridge">/);
  assert.doesNotMatch(html, /catalog\.svg/);
  const assets = env({ ASSETS: { fetch: async req => new Response('webp', { headers: { 'content-type': 'image/webp' } }) } });
  for (const name of ['ridge-wide', 'ridge-tall', 'banner-wide', 'banner-tall']) {
    const res = await call(`/assets/wall/${name}.webp`, {}, assets);
    assert.equal(res.status, 200, name); assert.equal(res.headers.get('content-type'), 'image/webp');
  }
});

/* First-visit discovery (web/hosted-reader.js Reader.prefetch): one GraphQL read answers many repositories.
   Failure modes: a query built from client text, writes, too many repositories, bad names, symlinks or folders
   at record paths, unreadable product files, missing or empty repositories, and GitHub errors. */
const SHA = c => c.repeat(40);
function graphqlRepo({ product = '{"version":3}', files = {}, branch = 'main' } = {}) {
  const paths = ['.horsemen/product.json', 'VISION.md', 'PROGRESS.md', 'ANATOMY.md', 'BINARY.md', 'DESIGN.md', 'FEATURES.md', 'README.md', 'CHANGELOG.md', 'DECISIONS.md', 'USAGE.md'];
  const commit = { oid: SHA('c') };
  paths.forEach((path, i) => {
    const entry = i === 0 ? (product === null ? null : { mode: 0o100644, type: 'blob', oid: SHA('f'), object: { byteSize: product.length, text: product, isBinary: false, isTruncated: false } }) : files[path];
    commit['f' + i] = entry ?? null;
  });
  return { defaultBranchRef: { name: branch, target: commit } };
}

test('one discovery read answers many repositories through a fixed GraphQL query', async () => {
  const { headers } = await signIn();
  let body;
  mockFetch(async req => { body = await req.clone().json(); return json({ data: {
    r0: graphqlRepo({ files: { 'PROGRESS.md': { mode: 0o100755, type: 'blob', oid: SHA('a'), object: { byteSize: 12 } },
      'VISION.md': { mode: 0o120000, type: 'blob', oid: SHA('b'), object: { byteSize: 9 } },
      'DESIGN.md': { mode: 0o040000, type: 'tree', oid: SHA('d'), object: {} } } }),
    r1: graphqlRepo({ product: null, files: { 'README.md': { mode: 0o100644, type: 'blob', oid: SHA('e'), object: { byteSize: 3 } } } }),
    r2: null,
    r3: { defaultBranchRef: null },
  }, errors: [{ type: 'NOT_FOUND', path: ['r2'], message: 'private detail' }] }); });
  const res = await call('/gh/heads?repo=example/alpha&repo=example/plain&repo=example/gone&repo=example/empty&repo=example/alpha', { headers });
  assert.equal(res.status, 200);
  const forwarded = calls.at(-1);
  assert.equal(forwarded.url, 'https://api.github.test/graphql');
  assert.equal(forwarded.method, 'POST');
  assert.equal(forwarded.headers.get('authorization'), 'Bearer ghu_one');
  assert.doesNotMatch(body.query, /mutation|example|alpha/, 'names travel only as variables');
  assert.deepEqual(body.variables, { o0: 'example', n0: 'alpha', o1: 'example', n1: 'plain', o2: 'example', n2: 'gone', o3: 'example', n3: 'empty' });
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await res.json()).repos, {
    'example/alpha': { branch: 'main', revision: SHA('c'), product: '{"version":3}',
      files: { '.horsemen/product.json': { sha: SHA('f'), size: 13, mode: '100644' }, 'PROGRESS.md': { sha: SHA('a'), size: 12, mode: '100755' } } },
    'example/plain': { branch: 'main', revision: SHA('c'), product: null, files: { 'README.md': { sha: SHA('e'), size: 3, mode: '100644' } } },
    'example/gone': null,
    'example/empty': null,
  });
});

test('a product file GitHub cannot give as text leaves that repository to the full read', async () => {
  const { headers } = await signIn();
  const odd = patch => { const repo = graphqlRepo(); Object.assign(repo.defaultBranchRef.target.f0.object, patch); return repo; };
  mockFetch(async () => json({ data: { r0: odd({ isBinary: true, text: null }), r1: odd({ isTruncated: true }), r2: odd({ byteSize: 512 * 1024 + 1 }), r3: graphqlRepo() } }));
  const res = await call('/gh/heads?repo=a/b&repo=a/c&repo=a/d&repo=a/e', { headers });
  const { repos } = await res.json();
  assert.deepEqual([repos['a/b'], repos['a/c'], repos['a/d']], [null, null, null]);
  assert.equal(repos['a/e'].product, '{"version":3}');
});

test('discovery reads reject bad names, too many repositories and writes before GitHub', async () => {
  const { headers } = await signIn();
  mockFetch(async () => json({ data: {} }));
  const many = Array.from({ length: 41 }, (_, i) => 'repo=example/r' + i).join('&');
  for (const q of ['', 'repo=example', 'repo=../alpha/x', 'repo=example/alpha/x', 'repo=ex%20ample/alpha', many])
    assert.equal((await call('/gh/heads?' + q, { headers })).status, 404, q.slice(0, 40));
  assert.equal((await call('/gh/heads?repo=example/alpha', { method: 'POST', headers })).status, 405);
  assert.equal(calls.length, 0);
  for (const [status, expected] of [[401, 401], [403, 403], [500, 502]]) {
    mockFetch(async () => json({ message: 'provider detail' }, status));
    const res = await call('/gh/heads?repo=example/alpha', { headers });
    assert.equal(res.status, expected); assert.doesNotMatch((await res.json()).error, /provider/);
  }
  mockFetch(async () => json({ errors: [{ message: 'provider detail' }] }));
  assert.equal((await call('/gh/heads?repo=example/alpha', { headers })).status, 502);
});

test('discovery reads ask for every record path the viewer opens', async () => {
  const catalog = (await import('../../web/catalog.js')).default;
  const { headers } = await signIn();
  let body;
  mockFetch(async req => { body = await req.clone().json(); return json({ data: { r0: null } }); });
  await call('/gh/heads?repo=example/alpha', { headers });
  const paths = [...body.query.matchAll(/file\(path:"([^"]+)"\)/g)].map(m => m[1]);
  assert.deepEqual(paths.slice(1).sort(), catalog.recordPaths.toSorted());
  assert.ok(paths.includes('.horsemen/VISION.md') && paths.includes('VISION.md') && !paths.includes('.horsemen/README.md'));
  assert.equal(paths[0], '.horsemen/product.json');
});
