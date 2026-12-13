"""Read the working files of a master workspace and its indexed checkouts."""
import base64
import hashlib
from pathlib import Path
import re
import subprocess
from urllib.parse import quote

from . import gui


def inside(root, path):
    try:
        resolved = path.resolve()
    except (OSError, RuntimeError):
        return None
    return resolved if resolved.is_relative_to(root) else None


class SessionReader(gui.GitHubReader):
    def __init__(self, root, repo=None):
        self.root = Path(root).resolve(strict=True)
        if repo is None:
            remote = subprocess.run(['git', '-C', str(self.root), 'remote', 'get-url', 'origin'],
                                    capture_output=True, text=True).stdout.strip()
            match = re.fullmatch(r'(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)([\w.-]+/[\w.-]+)', remote)
            if not match:
                raise ValueError('The project needs a github.com origin for source links.')
            repo = match[1].removesuffix('.git')
        self.repo = repo
        self.key = hashlib.sha256(str(self.root).encode()).hexdigest()[:24]

    def profile(self):
        return 'Working copy'

    def changes(self, project, sha=None, since=None):
        raise gui.ProviderError('Catch-up reads GitHub history. A working-copy preview has none; open the project from GitHub.', 422)

    def repositories(self):
        return [{'full_name': self.repo}]

    def scan_repo(self, repo):
        candidates = [self.root / n for n in gui.FILES.values()]
        folder = inside(self.root, self.root / gui.CANVAS_DIR)
        if folder and folder.is_dir():
            candidates.extend(folder.glob('*.canvas'))
        entries = []
        for path in candidates:
            real = inside(self.root, path)
            if real and real.is_file():
                entries.append(dict(path=path.relative_to(self.root).as_posix(), type='blob', mode='100644'))
        roots = gui.discover_roots(entries)
        if '' not in roots:
            raise gui.ProviderError('Open the folder that contains the Horsemen records.', 422)
        return [dict(id=self.key, repo=self.repo, root='', name=self.root.name, branch='HEAD',
                     revision='HEAD', working_copy=True, files=roots[''], canvases=gui.discover_canvases(entries, roots)[''],
                     private=True, archived=False, missing=[k for k in gui.CORE if k not in roots['']], scanned_at=gui.now())]

    def _bytes(self, path, limit):
        real = inside(self.root, self.root / path)
        if not real or '.git' in real.relative_to(self.root).parts or not real.is_file():
            raise gui.ProviderError('The file is unavailable in this working copy.', 404)
        try:
            with real.open('rb') as source:
                data = source.read(limit + 1)
        except OSError as error:
            raise gui.ProviderError('Cannot read this file.', 404) from error
        if len(data) > limit:
            raise gui.ProviderError('The file exceeds the preview size limit.', 413)
        return data

    def _text(self, path, name, drawing=False):
        rec = dict(name=name, path=path, url=f'https://github.com/{self.repo}/blob/HEAD/{quote(path)}')
        try:
            data = self._bytes(path, gui.MAX_FILE)
            text = data.decode('utf-8-sig')
            links = gui.canvas_links(text, path, '', self.repo, 'HEAD') if drawing else gui.connections(text, path, self.repo, 'HEAD')
            rec.update(content=text, connections=links, blob=hashlib.sha256(data).hexdigest())
            if not drawing:
                rec['sections'] = dict(gui.sections(text))
        except (gui.ProviderError, UnicodeError) as error:
            rec['error'] = str(error)
        return rec

    def load_canvas(self, project, name):
        return self._text(project['canvases'][name]['path'], name, True)

    def load_record(self, project, key, default):
        file = project['files'].get(key)
        if not file:
            return dict(name=default, error='Record is missing from this project root.')
        return self._text(file['path'], Path(file['path']).name)

    def load_document(self, project, link):
        return self._text(link['path'], Path(link['path']).name)

    def _blob(self, path):
        data = self._bytes(path, gui.MAX_IMAGE)
        return dict(type='file', encoding='base64', size=len(data), content=base64.b64encode(data).decode())

    def load_image(self, project, link):
        kind, data = gui.decode_image(self._blob(link['path']), link['path'])
        return dict(type=kind, bytes=data, size=len(data))

    def load_table(self, project, link):
        return gui.decode_table(self._blob(link['path']), link['path'])

    def pull_request(self, project, number):
        raise gui.ProviderError('Open this pull request on GitHub to see its details.', 422)


class WorkspaceReader:
    """Expose only the verified children of this master, plus its shared records."""

    def __init__(self, root):
        self.root = Path(root).resolve(strict=True)
        if not self.root.is_dir() or (self.root / '.git').exists():
            raise ValueError('Choose a master folder, not a Git repository.')

    def profile(self):
        return 'Local'

    def repositories(self):
        from . import workspace
        result = workspace.rollup(self.root, dry_run=True)
        index = result['index']
        if not index:
            raise gui.ProviderError('Run horsemen in the master folder to set up the workspace.', 422)
        master = {k: index[k] for k in ('id', 'name', 'owner')}
        repos = [dict(full_name=f"{master['owner']}/~{master['id']}", master=master)]
        errors = {f['path']: f['message'] for f in result['findings'] if f['severity'] == 'error'}
        for child in index['children']:
            path = child['path']
            repos.append(dict(full_name=child['github'] or f"{master['owner']}/{child['id']}",
                              master=master, child=child, error=errors.get(path) or errors.get(f'{path}/{workspace.PRODUCT}')))
        return repos

    def scan_repo(self, repo):
        from . import workspace
        child, master = repo.get('child'), repo['master']
        root = self.root / child['path'] if child else self.root
        project = dict(repo=repo['full_name'], root='', revision='HEAD', working_copy=True,
                       local_only=not child or not child['github'], private=True, canvases={},
                       id=hashlib.sha256(str(root).encode()).hexdigest()[:24], files={})
        if child:
            try:
                product = None if repo['error'] else workspace.read_product(root)
            except (ValueError, OSError):
                product = None
            if not product or product['workspace'] != master or product['id'] != child['id']:
                project.update(unavailable=repo['error'] or 'Cannot verify this checkout.',
                               master=master, name=child['id'])
                return [project]
            handoff = workspace.handoff(root)
            project.update(product=product, name=product['name'], checkout=child['path'],
                           legacy=handoff['state'] == 'legacy')
            names = handoff['records']
        else:
            project.update(shared=master, name=master['name'])
            names = workspace.SHARED
        for name in names:
            path = root / name
            if path.is_file() and not path.is_symlink():
                project['files'][path.stem.lower()] = dict(path=name)
        project['records'] = list(project['files'])
        return [project]

    def _reader(self, project):
        if project.get('unavailable'):
            raise gui.ProviderError('Checkout unavailable. Refresh the workspace.', 404)
        root = self.root / project.get('checkout', '')
        if inside(self.root, root) != root:
            raise gui.ProviderError('Checkout moved. Refresh the workspace.', 409)
        return SessionReader(root, repo=project['repo'])

    def load(self, project):
        reader = self._reader(project)
        records = {key: file if project.get('legacy') or key == 'usage'
                   else reader.load_record(project, key, file['path'])
                   for key, file in project['files'].items()}
        return dict(project=gui.public(project), records=records, canvases={}, loaded_at=gui.now())

    def load_image(self, project, link):
        if project.get('shared'):
            raise gui.ProviderError('Shared records do not load project files.', 404)
        return self._reader(project).load_image(project, link)
