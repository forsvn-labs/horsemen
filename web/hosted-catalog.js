/* Authentication stays on the Worker. GitHub content stays in this document. */
(function () {
  'use strict';
  const R = HorsemenReader;
  const meta = key => document.querySelector(`meta[name="horsemen-${key}"]`)?.content;
  const anonymous = meta('mode') === 'public';
  const headers = anonymous ? {} : {'X-Horsemen-Session':meta('session')};
  const login = meta('login') || 'Public';
  let refreshing;
  async function request(path, retry = true) {
    const response = await fetch((anonymous ? '/pub' : '/gh') + path, { headers, cache:'no-store' });
    const data = await response.json();
    if (response.status === 401 && !anonymous) {
      if (retry && data.code === 'expired') {
        refreshing ||= fetch('/auth/refresh', {method:'POST',headers}).finally(() => { refreshing = null; });
        if ((await refreshing).ok) return request(path,false);
      }
      location.assign('/auth/login?next=' + encodeURIComponent(location.pathname + location.search + location.hash));
    }
    if (!response.ok) throw new R.ProviderError(data.error || 'GitHub could not read this file.', response.status);
    return data;
  }

  /* The last discovery for this account stays on this device: repository names, push times,
     revisions, record paths and product files. Record text is never saved. */
  const STORE = 'horsemen:scan:v1:';
  const storeKey = STORE + login.toLowerCase();
  function saved() {
    if (anonymous) return null;
    try {
      const value = JSON.parse(localStorage.getItem(storeKey));
      return value?.version === 1 && Array.isArray(value.list) && value.repos ? value : null;
    } catch { return null; }
  }
  function save(found, cache) {
    // A page for one owner lists only that owner's repositories; keep the others.
    const mine = r => r.full_name.split('/')[0].toLowerCase() === owner?.toLowerCase();
    const list = owner ? [...(saved()?.list || []).filter(r => !mine(r)), ...found] : found;
    const names = new Set(list.map(r => r.full_name));
    const repos = Object.fromEntries([...cache].filter(([name]) => names.has(name)));
    const keep = ({id,full_name,default_branch,pushed_at,private:hidden}) => ({id,full_name,default_branch,pushed_at,private:hidden});
    try { localStorage.setItem(storeKey, JSON.stringify({version:1, list:list.map(keep), repos})); } catch { /* Storage full or blocked: scan next time. */ }
  }

  const [owner, target] = location.pathname.split('/').filter(Boolean);
  const workspace = target?.startsWith('~') ? owner.toLowerCase() + '/' + target.slice(1) : '';
  const scope = repos => target && !workspace
    ? repos.filter(r => r.full_name.toLowerCase() === `${owner}/${target}`.toLowerCase()) : repos;
  const cache = new Map(Object.entries(saved()?.repos || {}));
  async function discover(repositories) {
    const reader = new R.Reader(request, repositories, 30000, login, anonymous ? null : cache);
    reader.workspace = workspace;
    // Signed-in discovery reads 5 repositories per request, in parallel; the public view reads one repository.
    if (!anonymous) reader.heads = names => request('/heads?' + names.map(n => 'repo=' + encodeURIComponent(n)).join('&'));
    const next = new R.ScanState(reader, {concurrency:12});
    await next.scanSync();
    return next;
  }

  let state;
  // Show the last discovery at once. It makes no GitHub calls, because every repository is saved.
  async function cached() {
    const last = saved();
    if (!last) return null;
    state = await discover(async () => scope(last.list.filter(r => owner ? r.full_name.split('/')[0].toLowerCase() === owner.toLowerCase() : true)));
    return state.snapshot();
  }
  async function scan() {
    const issues = [];
    let all = null;
    const repositories = async () => {
      if (anonymous) return [await request(`/repos/${owner}/${target}`)];
      const repos = await R.installationRepos(request, owner, error => issues.push({message:error.message}));
      if (!repos.length) issues.push({message:'No accessible repositories. Check your GitHub account and choose repositories for the Horsemen installation.'});
      if (!issues.length) all = repos;
      return scope(repos);
    };
    const next = await discover(repositories);
    next.data.issues.push(...issues);
    // Swap only after the new discovery ends. Records opened from the saved discovery keep
    // their registered links while their revision is unchanged.
    for (const [id, project] of next.projects) {
      const links = state?.links.get(id);
      if (links && state.projects.get(id)?.revision === project.revision) next.links.set(id, links);
    }
    state = next;
    if (!anonymous && all) save(all, cache);
    return state.snapshot();
  }
  async function retry(repoName) {
    const repo = state.repos.get(repoName);
    const {revision,projects} = await state.reader.scanRepoDetailed(repo, {fresh:true});
    state.replaceRepo(repo,revision,projects);
    state.data.issues = state.data.issues.filter(issue => issue.repo !== repoName);
    return state.snapshot();
  }

  async function load(project, summaryOnly) {
    const p = await state.project(project.id);
    const {records} = await state.reader.load(p, summaryOnly);
    state.registerLinks(p.id, Object.values(records));
    return records;
  }
  async function image(project, link) {
    const data = await state.loadImage(project.id, link.id);
    return URL.createObjectURL(new Blob([data.bytes], {type:data.type}));
  }
  async function menu(container) {
    function add(title,href) {
      const a = document.createElement('a');
      a.textContent = title;
      a.href = href;
      container.append(a);
    }
    if (anonymous) return add('Sign in with GitHub','/auth/login?next=' + encodeURIComponent(location.pathname + location.search + location.hash));
    add('Switch account', '/auth/login?account=switch');
    add('Add account', '/auth/login?account=add');
    const out = document.createElement('button');
    out.textContent = 'Sign out';
    out.onclick = async () => {
      for (const key of Object.keys(localStorage)) if (key.startsWith(STORE)) localStorage.removeItem(key);
      await fetch('/auth/logout', {method:'POST',headers});
      location.replace('/');
    };
    container.append(out);
    const session = await fetch('/api/session', {headers,cache:'no-store'});
    if (session.ok) add('Choose repositories', (await session.json()).install_url);
  }
  window.HorsemenHostedCatalog = {cached,scan,retry,load,image,menu,login,anonymous};
})();
