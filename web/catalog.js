/* Pure projections of the v3 records. A missing field never implies "clear". */
(function (root) {
  'use strict';
  const keys = ['vision', 'progress', 'anatomy', 'binary', 'design', 'features', 'readme', 'changelog'];
  const files = Object.fromEntries([...keys,'decisions','usage'].map(k => [k, k.toUpperCase() + '.md']));
  // The same rule as horsemen_core/layout.py: one document in .horsemen/ moves the whole set there.
  const documents = ['vision','progress','features','anatomy','binary','design','decisions'];
  const folder = key => `.horsemen/${files[key]}`;
  function paths(has) {
    const moved = documents.some(k => has(folder(k)));
    return Object.fromEntries(Object.keys(files).map(k => [k, moved && documents.includes(k) ? folder(k) : files[k]]));
  }
  const recordPaths = [...Object.values(files), ...documents.map(folder)];
  const recordAt = path => Object.keys(files).find(k => path === files[k] || (documents.includes(k) && path === folder(k)));
  const slug = text => text.toLowerCase().replace(/[^\p{Letter}\p{Number}\s_-]/gu, '').trim().replace(/\s/g, '-');
  const validSlug = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
  function membership(project) {
    const p = project.product, w = p?.workspace;
    if (project.root || p?.version !== 3 || !validSlug(p.id) || !validSlug(w?.id) ||
        ![p.name, w.name, w.owner, p.color].every(s => typeof s === 'string' && s.trim()) ||
        w.owner.length > 39 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(w.owner) || !/^#[a-f0-9]{6}$/i.test(p.color)) return null;
    const owner = w.owner.toLowerCase();
    if (!(project.working_copy && project.local_only) && owner !== project.repo.split('/')[0].toLowerCase()) return null;
    return `${owner}/${w.id}`;
  }
  function groups(projects) {
    const result = new Map();
    for (const p of projects) {
      const key = membership(p);
      if (!key) continue;
      if (!result.has(key)) result.set(key, []);
      result.get(key).push(p);
    }
    return result;
  }

  // Retain examples verbatim, but do not treat their headings or fields as records.
  function sections(text, level = 2, prose = false) {
    const result = [];
    let fence, current;
    for (const line of String(text || '').replace(/<!--[^]*?-->/g, '').split(/\r?\n/)) {
      const code = line.match(/^ {0,3}(`{3,}|~{3,})/);
      const heading = !fence && line.match(/^(#{1,6})\s+(.+?)\s*$/);
      if (heading && heading[1].length <= level) {
        current = null;
        if (heading[1].length === level) {
          current = { title:heading[2], id:slug(heading[2]), lines:[] };
          result.push(current);
        }
      } else if (current) {
        if (heading) current.lead ??= current.lines.length;
        if (!prose || (!code && !fence)) current.lines.push(line);
      }
      if (code) {
        if (!fence) fence = code[1];
        else if (code[1].startsWith(fence) && line.trim() === code[1]) fence = null;
      }
    }
    const joined = lines => lines.join('\n').trim();
    // `lead` is the text before the first deeper heading, and `more` is the rest.
    return result.map(({title,id,lines,lead = lines.length}) =>
      ({title,id,body:joined(lines),lead:joined(lines.slice(0,lead)),more:joined(lines.slice(lead))}));
  }
  const section = (text, id) => sections(text).find(s => s.id === id)?.body || '';
  const tasks = text => sections(section(text, 'features'), 3);
  const compact = text => text?.trim().replace(/\s+/g, ' ') || '';
  // One line for an excerpt. Each list item becomes a sentence, or a part after a dot.
  const plain = text => compact(String(text || '').replace(/^\s*[-*+]\s+/, '')
    .replace(/([.!?:]?)\s*\n\s*[-*+]\s+/g, (_, end) => end ? end + ' ' : ' · ')
    .replace(/!?\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, ''));
  // A wrapped sentence is one line. A list in a day's field keeps its lines, so that it stays a list.
  const hasList = text => /^\s*(?:[-*+]|1[.)])\s+\S/m.test(text || '');
  function fields(body, list = false) {
    const result = Object.create(null), gap = list ? ' ' : '\n';
    let field;
    for (const line of body.split('\n')) {
      const m = line.match(/^([-*] )?\*\*([a-z ]+):\*\*\s*(.*)$/i);
      if (m && (!list || m[1])) {
        field = m[2].toLowerCase();
        const value = m[3].trim().replace(/^`(.*)`$/, '$1');
        result[field] = result[field] ? result[field] + gap + value : value;
      } else if (field && (!list || /^\s+/.test(line))) result[field] += gap + (list ? line.trim() : line.trimEnd());
    }
    for (const k of Object.keys(result)) result[k] = list || hasList(result[k]) ? result[k].trim() : compact(result[k]);
    return result;
  }
  function validDate(day) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day))) return false;
    return new Date(day).toISOString().startsWith(day);
  }
  const newest = (a,b) => b.date.localeCompare(a.date);
  function summary(records) {
    const has = key => typeof records[key]?.content === 'string' || !!records[key]?.path;
    const text = records.progress?.content || '';
    // A day's fields end at its first heading, such as `### Open work`. That text keeps its own layout.
    const whole = sections(text);
    const days = sections(text, 2, true).map((s,i) => ({date:s.title, ...fields(s.lead), more:whole[i].more}))
      .filter(day => validDate(day.date)).sort(newest);
    const complete = keys.every(has) && ['shipped','for people','next','blocked','proof'].every(key => days[0]?.[key]);
    const v2 = ['vision','usage','progress','anatomy'].every(has);
    const coverage = keys.filter(has).length;
    const error = Object.values(records).find(r => r?.path && r.error)?.error;
    if (error) return { state:'unavailable', error, latest:{}, days:[], blocked:null, coverage:null };
    if (!complete && v2) return { state:'legacy', latest:{}, days:[], blocked:null, coverage:null };
    const state = complete ? 'v3' : coverage || has('decisions') || has('usage') ? 'incomplete' : 'missing';
    const latest = days[0] || {};
    const value = compact(latest.blocked);
    const blocked = !value || /^(?:unknown|not recorded)\.?$|^</i.test(value) ? null : !/^none\.?$/i.test(value);
    return { state, latest, days, blocked, coverage };
  }

  function freshness(asset, today = new Date().toISOString().slice(0,10)) {
    const {verified, revision, pinned} = asset;
    if (!validDate(verified) || verified > today || !revision || /^unknown$/i.test(revision)) return 'Unverified';
    if (pinned) return revision === pinned ? 'Pinned' : 'Stale';
    return Date.parse(today) - Date.parse(verified) > 30 * 86400000 ? 'Stale' : 'Verified';
  }
  function assets(text) {
    const seen = new Map(), result = [];
    for (const {title,body} of sections(section(text,'assets'), 3, true)) {
      const asset = { ...fields(body,true), id:title, ids:[title] };
      try { asset.locator = JSON.parse(asset.locator); } catch { asset.locator = null; }
      const valid = validLocator(asset);
      asset.state = valid ? freshness(asset) : 'Unverified';
      if (valid) {
        const fields = [...Object.keys(asset.locator), ...Object.keys(asset.locator.source || {})].sort();
        const key = asset.store + ':' + JSON.stringify(asset.locator, fields);
        const earlier = seen.get(key);
        if (earlier) {
          earlier.ids.push(title);
          earlier['used by'] = [earlier['used by'],asset['used by']].filter(Boolean).join(' · ');
          if (earlier.state !== asset.state || earlier.revision !== asset.revision) earlier.state = 'Unverified';
          continue;
        }
        seen.set(key,asset);
      }
      result.push(asset);
    }
    return result;
  }
  const required = { drive:['fileId'], figma:['fileKey'], miro:['boardId'], dropbox:['id'], onedrive:['driveId','itemId'], doop:['canvasId'] };
  const optional = { drive:['driveId','sheetId'], figma:['nodeId'], miro:['itemId'], doop:['frameId'] };
  const identifier = s => typeof s === 'string' && !!s.trim() && !/^\.{1,2}$|[\u0000-\u001f\ud800-\udfff]/u.test(s);
  function validLocator({store,locator:l}) {
    if (!l || typeof l !== 'object' || Array.isArray(l)) return false;
    if (store === 'pencil' || store === 'excalidraw') return ['drive','dropbox','onedrive'].includes(l.backing) &&
      Object.keys(l).every(k => ['backing','source','elementId'].includes(k)) &&
      (!('elementId' in l) || identifier(l.elementId)) && validLocator({store:l.backing,locator:l.source});
    if (!Object.hasOwn(required,store) || !required[store].every(k => identifier(l[k]))) return false;
    if (store === 'dropbox' && !/^id:.+/.test(l.id)) return false;
    return Object.keys(l).every(k => (required[store].includes(k) || optional[store]?.includes(k)) &&
      (k === 'sheetId' ? Number.isSafeInteger(l[k]) && l[k] >= 0 : identifier(l[k])));
  }
  const enc = encodeURIComponent;
  function original(a) {
    if (a.open) {
      try {
        const u = new URL(a.open.replace(/^\[.*?\]\((.*)\)$/, '$1'));
        if (u.protocol === 'https:' && !u.username && !u.password) return u.href;
      } catch { /* Derive the canonical link when possible. */ }
    }
    if (!validLocator(a)) return '';
    const l = a.locator;
    switch (a.store) {
      case 'drive': return l.sheetId != null ? `https://docs.google.com/spreadsheets/d/${enc(l.fileId)}/edit#gid=${enc(l.sheetId)}` : `https://drive.google.com/open?id=${enc(l.fileId)}`;
      case 'doop': return `https://doop.design/c/${enc(l.canvasId)}` + (l.frameId ? `?frame=${enc(l.frameId)}` : '');
      case 'figma': return `https://www.figma.com/design/${enc(l.fileKey)}` + (l.nodeId ? `?node-id=${enc(l.nodeId)}` : '');
      case 'miro': return `https://miro.com/app/board/${enc(l.boardId)}/` + (l.itemId ? `?moveToWidget=${enc(l.itemId)}` : '');
      default: return '';
    }
  }
  function fetchSteps(a) {
    const l = a.locator, folder = a.kind === 'folder';
    switch (a.store) {
      case 'drive': {
        const path = `/files/${enc(l.fileId)}`;
        const get = `Drive v3 GET ${path}?supportsAllDrives=true&fields=id,name,mimeType,trashed,version,modifiedTime,webViewLink,driveId. `;
        if (l.sheetId != null) return get + `Sheets v4 spreadsheets.get: resolve sheetId ${l.sheetId}, then values.get for the quoted tab and range.`;
        if (folder) return get + 'Paginate files.list for untrashed children with shared-drive flags.';
        return get + `For native documents GET ${path}/export?mimeType=application%2Fpdf; otherwise GET ${path}?alt=media&supportsAllDrives=true.`;
      }
      case 'figma': return `Figma v1 GET /files/${enc(l.fileKey)}?depth=1. GET /files/${enc(l.fileKey)}` + (l.nodeId ? `/nodes?ids=${enc(l.nodeId)}. Confirm a non-null node.` : '.');
      case 'miro': return `Miro v2 GET /boards/${enc(l.boardId)} then GET /boards/${enc(l.boardId)}/items` + (l.itemId ? `/${enc(l.itemId)}.` : ' by cursor.');
      case 'dropbox': return `Dropbox v2 POST /files/get_metadata ${JSON.stringify({path:l.id})}. ` + (folder ? 'Paginate /files/list_folder and /files/list_folder/continue.' : 'Use the same JSON as Dropbox-API-Arg on the content host POST /files/download.');
      case 'onedrive': return `Graph v1.0 GET /drives/${enc(l.driveId)}/items/${enc(l.itemId)}. Check eTag. ` + (folder ? 'Append /children and follow @odata.nextLink.' : 'Append /content and follow the redirect without credentials.');
      case 'doop': return `Open ${original({...a,open:''})}. Confirm the canvas and frame manually; compare revision or export hash.`;
      case 'pencil': case 'excalidraw': return fetchSteps({store:l.backing,locator:l.source}) + ` Open in ${a.store === 'pencil' ? 'Pencil (open_document, batch_get)' : 'Excalidraw (import JSON)'}.` + (l.elementId ? ` Check element ${l.elementId}.` : '');
    }
  }
  function recipe(a) {
    if (!validLocator(a) || !a.account) return 'Check the account and locator in BINARY.md before fetching.';
    return `Use ${a.account} from ANATOMY.md with read-only access. Confirm ${a.kind || 'file'} identity, selector and ${a.pinned ? 'pinned ' : ''}revision ${a.pinned || a.revision || 'unknown'} before downloading. ${fetchSteps(a)}`;
  }
  const api = {paths, recordAt, recordPaths, membership, groups, keys, files, slug, hasList, plain, section, sections, tasks, summary, assets, freshness, original, recipe };
  if (typeof module !== 'undefined') module.exports = api;
  else root.HorsemenCatalog = api;
})(globalThis);
