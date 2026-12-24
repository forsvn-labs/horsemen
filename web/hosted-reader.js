'use strict';
/* Read only products with verified workspace membership at a pinned GitHub commit. */
(function (root) {
  const catalog = typeof module !== 'undefined' ? require('./catalog.js') : root.HorsemenCatalog;
  const MAX_FILE = 512 * 1024;
  const HEADS_BATCH = 5; // GitHub answers 5 repositories in about 1.3 s; one request for 40 takes 3–11 s and can time out.
  class ProviderError extends Error { constructor(message, status = 502) { super(message); this.status = status; } }
  const now = () => new Date().toISOString().slice(0, 19) + '+00:00';

  async function sha24(text) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
  }

  /* Python urllib.parse.quote / unquote. */
  const UNRESERVED = /[A-Za-z0-9_.\-~]/;
  function quote(text, safe = '/') {
    let out = '';
    for (const ch of text) {
      if (ch.length === 1 && (UNRESERVED.test(ch) || safe.includes(ch))) { out += ch; continue; }
      for (const b of new TextEncoder().encode(ch)) out += '%' + b.toString(16).toUpperCase().padStart(2, '0');
    }
    return out;
  }
  function unquote(text) {
    if (!text.includes('%')) return text;
    const decoder = new TextDecoder('utf-8');
    return text.replace(/(?:%[0-9A-Fa-f]{2})+/g, run => decoder.decode(new Uint8Array(run.slice(1).split('%').map(h => parseInt(h, 16)))));
  }
  /* Python urllib.parse.urlsplit, for the parts that links use. */
  function urlsplit(url) {
    url = url.replace(/^[\x00-\x20]+/, '').replace(/[\t\r\n]/g, '');
    let scheme = '', netloc = '', query = '', fragment = '';
    const i = url.indexOf(':');
    if (i > 0 && /^[A-Za-z][A-Za-z0-9+\-.]*$/.test(url.slice(0, i))) { scheme = url.slice(0, i).toLowerCase(); url = url.slice(i + 1); }
    if (url.startsWith('//')) {
      let end = url.length;
      for (const c of '/?#') { const at = url.indexOf(c, 2); if (at >= 0) end = Math.min(end, at); }
      netloc = url.slice(2, end); url = url.slice(end);
      if ((netloc.includes('[') && !netloc.includes(']')) || (netloc.includes(']') && !netloc.includes('['))) throw new Error('Invalid IPv6 URL');
    }
    const hash = url.indexOf('#'); if (hash >= 0) { fragment = url.slice(hash + 1); url = url.slice(0, hash); }
    const q = url.indexOf('?'); if (q >= 0) { query = url.slice(q + 1); url = url.slice(0, q); }
    return { scheme, netloc, path: url, query, fragment };
  }
  /* Python posixpath helpers. */
  function normpath(path) {
    if (path === '') return '.';
    let initial = path.startsWith('/') ? 1 : 0;
    if (initial && path.startsWith('//') && !path.startsWith('///')) initial = 2;
    const parts = [];
    for (const comp of path.split('/')) {
      if (comp === '' || comp === '.') continue;
      if (comp !== '..' || (!initial && !parts.length) || (parts.length && parts[parts.length - 1] === '..')) parts.push(comp);
      else if (parts.length) parts.pop();
    }
    const out = '/'.repeat(initial) + parts.join('/');
    return out || '.';
  }
  function dirname(path) {
    let head = path.slice(0, path.lastIndexOf('/') + 1);
    if (head && head !== '/'.repeat(head.length)) head = head.replace(/\/+$/, '');
    return head;
  }
  const join = (a, b) => b.startsWith('/') ? b : (!a || a.endsWith('/') ? a + b : a + '/' + b);

  async function connections(text, sourcePath, repo, revision) {
    // Examples inside fenced/inline code and HTML comments are not relationships.
    text = text.replace(/<!--[\s\S]*?-->/g, '');
    text = text.replace(/^[ \t\n\r\f\v]*(`{3,}|~{3,})[^]*?^[ \t\n\r\f\v]*\1[ \t\n\r\f\v]*$/gm, '');
    text = text.replace(/`[^`\n]*`/g, '');
    const result = [], seen = new Set();
    const pattern = /(!?)\[([^\]\n]+)\]\(\s*<?([^\s)>]+)>?(?:\s+["'][^\n]*?["'])?\s*\)/g;
    for (const match of text.matchAll(pattern)) {
      const [, image, title, target] = match;
      let url; try { url = urlsplit(target); } catch { continue; }
      if (!url.path && !url.netloc) continue;
      if (url.scheme && url.scheme !== 'https' && url.scheme !== 'http') continue;
      if (url.netloc && !url.scheme) continue;
      let href, path, kind;
      if (url.scheme) { href = target; path = null; kind = 'external'; }
      else {
        const raw = unquote(url.path);
        if (raw.includes('\\') || raw.includes('\x00')) continue;
        path = raw.startsWith('/') ? normpath(raw.replace(/^\/+/, '')) : normpath(join(dirname(sourcePath), raw));
        if (path === '..' || path.startsWith('../')) continue;
        href = `https://github.com/${repo}/blob/${revision}/${quote(path, '/')}`;
        if (url.fragment) href += '#' + quote(unquote(url.fragment));
        const lower = path.toLowerCase();
        kind = (lower.endsWith('.md') || lower.endsWith('.markdown')) && !image ? 'document' : 'attachment';
      }
      if (seen.has(href)) continue;
      seen.add(href);
      result.push({ id: await sha24(sourcePath + '\0' + href), title, href, path, kind, source: sourcePath });
      if (result.length >= 200) break;
    }
    return result;
  }

  /* Python str.splitlines boundaries. */
  const LINE_BREAK = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/;
  function sections(text) {
    const lines = text.split(LINE_BREAK);
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    if (text === '') lines.length = 0;
    const out = {}; let title = null, body = [];
    for (const line of lines) {
      const match = line.match(/^##\s+(.*?)\s*$/);
      if (match) { if (title !== null) out[title] = body.join('\n'); title = match[1].toLowerCase(); body = []; }
      else if (title !== null) body.push(line);
    }
    if (title !== null) out[title] = body.join('\n');
    return out;
  }

  const RECORD_WORDS = { encoding: 'Unsupported record encoding.', unreadable: 'Record could not be decoded as UTF-8 Markdown.', large: 'Record exceeds the size limit.' };
  function decodeBlob(blob, words = RECORD_WORDS) {
    if (!blob || blob.encoding !== 'base64') throw new ProviderError(words.encoding);
    if (typeof blob.content !== 'string') throw new ProviderError(words.unreadable);
    const encoded = blob.content.replace(/\s/g, '');
    if (encoded.length > MAX_FILE * 2) throw new ProviderError(words.large, 413);
    if (encoded.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new ProviderError(words.unreadable);
    let bytes;
    try { bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0)); } catch { throw new ProviderError(words.unreadable); }
    if (bytes.length > MAX_FILE) throw new ProviderError(words.large, 413);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { throw new ProviderError(words.unreadable); }
  }

  /* Repository images. Same rules and messages as decode_image in horsemen_core.gui. GitHub's contents API
     returns inline base64 only for files up to 1 MB, so 1 MiB is the limit. */
  const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
  const MAX_IMAGE = 1024 * 1024;
  const IMAGE_TOO_LARGE = 'Image is larger than 1 MiB. Open it on GitHub.';
  const IMAGE_MISSING = 'The image is not in the repository at this commit.';
  function imageType(path) {
    const name = String(path || '').split('/').pop(), dot = name.lastIndexOf('.');
    return dot > 0 ? IMAGE_TYPES[name.slice(dot).toLowerCase()] || null : null;
  }
  function imageMatches(kind, b) {
    const starts = bytes => bytes.every((x, i) => b[i] === x), text = (from, to) => String.fromCharCode(...b.subarray(from, to));
    if (kind === 'image/png') return starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (kind === 'image/jpeg') return starts([0xff, 0xd8, 0xff]);
    if (kind === 'image/gif') return ['GIF87a', 'GIF89a'].includes(text(0, 6));
    if (kind === 'image/webp') return text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP';
    let head = ''; for (const x of b.subarray(0, 4096)) head += String.fromCharCode(x >= 65 && x <= 90 ? x + 32 : x);
    return head.includes('<svg');
  }
  function decodeImage(blob, path) {
    const kind = imageType(path);
    if (!blob || typeof blob !== 'object' || Array.isArray(blob) || blob.type !== 'file') throw new ProviderError('The linked path is not a readable file.', 422);
    if (!kind) throw new ProviderError('The file is not a supported image type.', 415);
    const size = blob.size;
    if (typeof size !== 'number' || !Number.isInteger(size) || size < 0) throw new ProviderError('The linked path is not a readable file.', 422);
    if (size > MAX_IMAGE || blob.encoding === 'none') throw new ProviderError(IMAGE_TOO_LARGE, 413);
    if (blob.encoding !== 'base64' || typeof blob.content !== 'string') throw new ProviderError('Unsupported image encoding.');
    const encoded = blob.content.replace(/\s/g, '');
    if (encoded.length > MAX_IMAGE * 2) throw new ProviderError(IMAGE_TOO_LARGE, 413);
    if (encoded.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new ProviderError('The image could not be decoded.');
    let bytes;
    try { bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0)); } catch { throw new ProviderError('The image could not be decoded.'); }
    if (bytes.length > MAX_IMAGE) throw new ProviderError(IMAGE_TOO_LARGE, 413);
    if (!imageMatches(kind, bytes)) throw new ProviderError('The file does not match its image type.', 415);
    return { type: kind, bytes };
  }

  const without = (obj, key) => Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key));
  /* A project without its file lists, for the project list and a loaded project. */
  const publicProject = project => without(project, 'files');
  const clone = value => structuredClone(value);

  // User installation endpoints intersect the app grant with the reader's grant.
  async function installationRepos(api, owner = '', onIssue = error => { throw error; }) {
    const repos = new Map(), matches = login => !owner || login?.toLowerCase() === owner.toLowerCase();
    for (let page = 1; ; page++) {
      const { installations } = await api(`/user/installations?per_page=100&page=${page}`);
      for (const app of installations) {
        if (!matches(app.account?.login)) continue;
        try {
          for (let p = 1; ; p++) {
            const { repositories } = await api(`/user/installations/${app.id}/repositories?per_page=100&page=${p}`);
            for (const repo of repositories) if (matches(repo.full_name.split('/')[0])) repos.set(repo.id, repo);
            if (repositories.length < 100) break;
          }
        } catch (error) { onIssue(error); }
      }
      if (installations.length < 100) break;
    }
    return [...repos.values()];
  }

  class Reader {
    /* cache: optional Map-like store of the last result per repository. Each entry holds the
       repository's pushed_at, default branch, revision, record paths and product file, never record text. */
    constructor(api, repositories, profileTtl = 30000, knownLogin = null, cache = null) { this.api = api; this.repositories = repositories; this.profileTtl = profileTtl; this.knownLogin = knownLogin; this.profileCache = null; this.cache = cache; }
    async profile() {
      // Hosted pages know the signed-in account; a new sign-in loads a new page.
      if (this.knownLogin) return this.knownLogin;
      if (this.profileCache && Date.now() - this.profileCache.at < this.profileTtl) return this.profileCache.login;
      const login = (await this.api('/user')).login; this.profileCache = { login, at: Date.now() }; return login;
    }
    async scanRepo(repo) { return (await this.scanRepoDetailed(repo)).projects; }
    /* The saved result while the repository has no new push. GitHub updates pushed_at on every push. */
    savedResult(repo) {
      const saved = repo.pushed_at && this.cache?.get(repo.full_name);
      return saved && saved.pushed_at === repo.pushed_at && saved.branch === repo.default_branch ? saved.result : null;
    }
    /* heads: optional function that reads HEADS_BATCH repositories in one request (the Worker's /gh/heads).
       Start those reads now for every repository without a saved result; scanRepoAll awaits them. */
    prefetch(repos) {
      this.pending = new Map();
      if (!this.heads) return;
      const stale = repos.filter(r => r.default_branch && !this.savedResult(r));
      for (let i = 0; i < stale.length; i += HEADS_BATCH) {
        const names = stale.slice(i, i + HEADS_BATCH).map(r => r.full_name);
        const batch = this.heads(names).then(answer => answer?.repos || {}, () => ({}));
        for (const name of names) this.pending.set(name, batch);
      }
    }
    async scanRepoDetailed(repo, { fresh = false } = {}) {
      const name = repo.full_name, branch = repo.default_branch;
      if (!branch) return { revision: null, projects: [] };
      let result = fresh ? null : this.savedResult(repo);
      if (!result) {
        result = await this.scanRepoAll(repo, { fresh });
        if (repo.pushed_at) this.cache?.set(name, { pushed_at: repo.pushed_at, branch, result });
      }
      // Saved results keep every workspace's products; filter for this view only.
      const projects = result.projects.filter(p => !this.workspace || catalog.membership(p) === this.workspace)
        .map(p => ({ ...structuredClone(p), private: !!repo.private }));
      return { revision: result.revision, projects };
    }
    async scanRepoAll(repo, { fresh = false } = {}) {
      const name = repo.full_name, branch = repo.default_branch;
      const batch = this.pending?.get(name);
      this.pending?.delete(name);
      const head = !fresh && batch ? (await batch)[name] : null;
      // The batch answers only what it can read exactly; anything else takes the full read.
      if (head && head.branch === branch && typeof head.revision === 'string' && head.files && typeof head.files === 'object' &&
          (head.product === null ? !head.files['.horsemen/product.json'] : typeof head.product === 'string' && !head.product.includes('\uFFFD'))) {
        const blobs = new Map(Object.entries(head.files).map(([path, f]) => [path, { path, mode: f.mode, type: 'blob', sha: f.sha, size: f.size }]));
        return this.product(repo, head.revision, blobs, async () => () => head.product.replace(/^\uFEFF/, ''));
      }
      const commit = await this.api(`/repos/${name}/commits/${quote(branch, '')}`);
      const revision = commit.sha, treeSha = commit.commit.tree.sha;
      const tree = await this.api(`/repos/${name}/git/trees/${treeSha}?recursive=1`);
      if (tree.truncated) throw new ProviderError('Repository tree is too large for a complete scan. Use a smaller repository or a future explicit-root import.', 422);
      const blobs = new Map(tree.tree.filter(e => e.type === 'blob' && ['100644','100755'].includes(e.mode)).map(e => [e.path,e]));
      return this.product(repo, revision, blobs, async manifest => {
        const blob = await this.api(`/repos/${name}/contents/${manifest.path}?ref=${revision}`);
        return () => decodeBlob(blob);
      });
    }
    /* load(manifest) reads the product file and returns its decoder. Read errors pass through; decode errors do not. */
    async product(repo, revision, blobs, load) {
      const name = repo.full_name, branch = repo.default_branch;
      const manifest = blobs.get('.horsemen/product.json');
      if (!manifest) return { revision, projects:[] };
      if (manifest.size > MAX_FILE) throw new ProviderError('Product membership exceeds 512 KiB.', 413);
      const decode = await load(manifest);
      let product;
      try { product = JSON.parse(decode()); }
      catch { throw new ProviderError('Cannot read .horsemen/product.json.', 422); }
      const key = catalog.membership({repo:name,product});
      if (!key) {
        // A fork or a mirror keeps its source's product file. It belongs to that workspace, so it is no fault here.
        if (catalog.membership({repo:product?.workspace?.owner + '/source',product})) return { revision, projects:[] };
        throw new ProviderError('Check the product name, color and workspace owner.', 422);
      }
      const files = {};
      for (const [k,path] of Object.entries(catalog.paths(path => blobs.has(path)))) if (blobs.has(path)) files[k] = blobs.get(path);
      return { revision, projects:[{ id:await sha24(`${repo.id}:`), repo:name, root:'', name:product.name,
        private:!!repo.private, branch, revision, files, product, records:Object.keys(files) }] };
    }
    async load(project, summaryOnly = false) {
      const records = {};
      for (const [key,file] of Object.entries(project.files)) records[key] = { path:file.path };
      const definitelyLegacy = !catalog.keys.every(k => records[k]) && catalog.summary(records).state === 'legacy';
      if (!definitelyLegacy && records.progress) records.progress = await this.loadRecord(project, 'progress', catalog.files.progress);
      if (catalog.summary(records).state === 'legacy') {
        records.progress = {path:catalog.files.progress};
      } else if (!summaryOnly) {
        await Promise.all(Object.keys(records).filter(k => k !== 'progress' && k !== 'usage').map(async key => {
          records[key] = await this.loadRecord(project,key,catalog.files[key]);
        }));
      }
      return {project:publicProject(project), records};
    }
    async loadRecord(project, key, fallback, blob = null) {
      const file = project.files[key];
      if (!file) return { name: fallback, error: 'Record is missing from this project root.' };
      const path = file.path, name = path.split('/').pop();
      const rec = { name, path, url: `https://github.com/${project.repo}/blob/${project.revision}/${quote(path, '/')}`, blob: file.sha };
      try {
        if (file.size == null || file.size > MAX_FILE) throw new ProviderError('Record exceeds the 512 KiB size limit.', 413);
        if (blob === null) blob = await this.api(`/repos/${project.repo}/contents/${path}?ref=${project.revision}`);
        const text = decodeBlob(blob);
        Object.assign(rec, { content: text, sections: sections(text), connections: await connections(text, path, project.repo, project.revision) });
      } catch (error) {
        rec.error = error instanceof ProviderError ? error.message : 'Record could not be decoded as UTF-8 Markdown.';
      }
      return rec;
    }
    async loadImage(project, link) {
      const path = link.path;
      if (!imageType(path)) throw new ProviderError('The file is not a supported image type.', 415);
      let blob;
      try { blob = await this.api(`/repos/${project.repo}/contents/${quote(path, '/')}?ref=${project.revision}`); }
      catch (error) { if (error instanceof ProviderError && error.status === 404) throw new ProviderError(IMAGE_MISSING, 404); throw error; }
      const { type, bytes } = decodeImage(blob, path);
      return { type, bytes, size: bytes.length };
    }
  }

  const blank = () => ({ phase: 'idle', account: null, projects: [], issues: [], completed: 0, total: 0, finished_at: null });

  /* Same lifecycle as the Python ScanState: generations cancel stale work. */
  class ScanState {
    constructor(reader, { concurrency = 4 } = {}) { this.concurrency = concurrency; this.reader = reader; this.generation = 0; this.data = blank(); this.projects = new Map(); this.links = new Map(); this.repos = new Map(); this.running = null; }
    snapshot() { return clone(this.data); }
    clear() { this.generation++; this.repos = new Map(); this.projects = new Map(); this.links = new Map(); this.data = blank(); this.running = null; }
    begin() { if (this.data.phase === 'scanning') return null; this.clear(); this.reader.profileCache = null; this.data.phase = 'scanning'; return this.generation; }
    start() { const generation = this.begin(); if (generation === null) return false; this.running = this.scan(generation); return true; }
    async scanSync() { const generation = this.begin(); if (generation !== null) await this.scan(generation); }
    /* GitHub answers in any order. Keep the order of the repository list, so the same result never redraws the page. */
    publish() {
      const place = new Map([...this.repos.keys()].map((name, i) => [name, i]));
      this.data.projects = [...this.projects.values()].sort((a, b) => place.get(a.repo) - place.get(b.repo)).map(publicProject);
    }
    async scan(generation) {
      const live = () => generation === this.generation;
      try {
        const account = await this.reader.profile(); const repos = await this.reader.repositories();
        if (!live()) return;
        this.reader.prefetch?.(repos);
        Object.assign(this.data, { account, total: repos.length });
        let next = 0;
        const worker = async () => {
          while (live() && next < repos.length) {
            const repo = repos[next++]; let found = [], issue = null;
            this.repos.set(repo.full_name, repo);
            try { const result = await this.reader.scanRepoDetailed(repo); found = result.projects; this.repos.set(repo.full_name, { ...repo, revision: result.revision }); }
            catch (error) {
              if (error instanceof ProviderError) issue = error.status === 409 ? null : { repo: repo.full_name, message: error.message };
              else issue = { repo: repo.full_name, message: 'Could not inspect repository. Retry the scan.' };
            }
            if (!live()) return;
            for (const project of found) this.projects.set(project.id, project);
            if (issue) this.data.issues.push(issue);
            this.data.completed++; this.publish();
          }
        };
        await Promise.all(Array.from({ length: this.concurrency }, worker));
        if (live()) Object.assign(this.data, { phase: this.data.issues.length ? 'partial' : 'ready', finished_at: now() });
      } catch (error) {
        if (live()) {
          this.projects = new Map();
          Object.assign(this.data, { phase: 'error', projects: [], account: null, finished_at: now(),
            issues: [{ message: error instanceof ProviderError ? error.message : 'Discovery failed. Retry the scan.' }] });
        }
      }
    }
    async project(key) {
      const generation = this.generation, account = this.data.account, project = this.projects.get(key);
      if (!project) throw new ProviderError('Project is not in the current discovery result. Scan again.', 404);
      let active;
      try { active = await this.reader.profile(); }
      catch (error) { if (generation === this.generation) this.clear(); throw error; }
      if (generation !== this.generation) throw new ProviderError('Discovery changed. Open the project again.', 409);
      if (active !== account) { this.clear(); throw new ProviderError('GitHub account changed. Scan again before opening a project.', 409); }
      return clone(project);
    }
    registerLinks(key, records) {
      const known = this.links.get(key) || new Map(); this.links.set(key, known);
      for (const record of records) for (const link of record.connections || []) if (known.size < 4000) known.set(link.id, link);
    }
    async loadImage(key, linkId) {
      const generation = this.generation, project = await this.project(key);
      if (generation !== this.generation) throw new ProviderError('Discovery changed. Open the project again.', 409);
      const link = this.links.get(key)?.get(linkId);
      if (!link || link.kind !== 'attachment' || !imageType(link.path)) throw new ProviderError('Open an image linked from a loaded record.', 404);
      const image = await this.reader.loadImage(project, clone(link));
      if (generation !== this.generation) throw new ProviderError('Discovery changed. Open the project again.', 409);
      return image;
    }
    replaceRepo(repo, revision, found) {
      for (const [id, p] of this.projects) if (p.repo === repo.full_name) { this.projects.delete(id); this.links.delete(id); }
      for (const p of found) this.projects.set(p.id, p);
      this.repos.set(repo.full_name, { ...repo, revision });
      this.publish();
    }
  }
  const api = { installationRepos, MAX_IMAGE, imageType, decodeImage, MAX_FILE, ProviderError, connections, sections, decodeBlob, Reader, ScanState };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HorsemenReader = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
