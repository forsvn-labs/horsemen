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

  let state;
  async function scan() {
    const [owner, target] = location.pathname.split('/').filter(Boolean);
    const workspace = target?.startsWith('~') ? owner.toLowerCase() + '/' + target.slice(1) : '';
    const issues = [];
    const repositories = async () => {
      if (anonymous) return [await request(`/repos/${owner}/${target}`)];
      const repos = await R.installationRepos(request, owner, error => issues.push({message:error.message}));
      if (!repos.length) issues.push({message:'No accessible repositories. Check your GitHub account and choose repositories for the Horsemen installation.'});
      if (target && !workspace) return repos.filter(r => r.full_name.toLowerCase() === `${owner}/${target}`.toLowerCase());
      return repos;
    };
    const reader = new R.Reader(request, repositories, 30000, login);
    reader.workspace = workspace;
    state = new R.ScanState(reader, {concurrency:6});
    await state.scanSync();
    state.data.issues.push(...issues);
    return state.snapshot();
  }
  async function retry(repoName) {
    const repo = state.repos.get(repoName);
    const {revision,projects} = await state.reader.scanRepoDetailed(repo);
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
      await fetch('/auth/logout', {method:'POST',headers});
      location.replace('/');
    };
    container.append(out);
    const session = await fetch('/api/session', {headers,cache:'no-store'});
    if (session.ok) add('Choose repositories', (await session.json()).install_url);
  }
  window.HorsemenHostedCatalog = {scan,retry,load,image,menu,login,anonymous};
})();
