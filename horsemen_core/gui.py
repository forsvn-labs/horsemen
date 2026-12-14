"""Read-only loopback API for a Horsemen workspace."""
import base64
import copy
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path, PurePosixPath
import re
import secrets
import socketserver
import threading
from urllib.parse import parse_qs, urlsplit
from . import records_v3
from .gui_links import connections

MAX_FILE = 512 * 1024


def sections(text):
    return {title.lower(): '\n'.join(body)
            for _, title, body in records_v3.sections(text.splitlines())}

# Repository images: GitHub's contents API returns inline base64 only for files up to 1 MB, so 1 MiB is the limit.
IMAGE_TYPES = {'.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.gif':'image/gif', '.webp':'image/webp', '.svg':'image/svg+xml'}
MAX_IMAGE = 1024 * 1024
IMAGE_TOO_LARGE = 'Image is larger than 1 MiB. Open it on GitHub.'
IMAGE_MISSING = 'The image is not in the repository at this commit.'

def image_type(path):
    return IMAGE_TYPES.get(PurePosixPath(path or '').suffix.lower())

def _image_matches(kind, data):
    if kind == 'image/png': return data.startswith(b'\x89PNG\r\n\x1a\n')
    if kind == 'image/jpeg': return data.startswith(b'\xff\xd8\xff')
    if kind == 'image/gif': return data[:6] in (b'GIF87a', b'GIF89a')
    if kind == 'image/webp': return data[:4] == b'RIFF' and data[8:12] == b'WEBP'
    return b'<svg' in data[:4096].lower()

def decode_image(blob, path):
    """Bytes and content type of a contents-API response. The bytes must match the file's image type."""
    kind = image_type(path)
    if not isinstance(blob, dict) or blob.get('type') != 'file': raise ProviderError('The linked path is not a readable file.', 422)
    if not kind: raise ProviderError('The file is not a supported image type.', 415)
    size = blob.get('size')
    if not isinstance(size, int) or isinstance(size, bool) or size < 0: raise ProviderError('The linked path is not a readable file.', 422)
    if size > MAX_IMAGE or blob.get('encoding') == 'none': raise ProviderError(IMAGE_TOO_LARGE, 413)
    if blob.get('encoding') != 'base64' or not isinstance(blob.get('content'), str): raise ProviderError('Unsupported image encoding.')
    encoded = re.sub(r'\s', '', blob['content'])
    if len(encoded) > MAX_IMAGE * 2: raise ProviderError(IMAGE_TOO_LARGE, 413)
    try: data = base64.b64decode(encoded, validate=True)
    except ValueError as error: raise ProviderError('The image could not be decoded.') from error
    if len(data) > MAX_IMAGE: raise ProviderError(IMAGE_TOO_LARGE, 413)
    if not _image_matches(kind, data): raise ProviderError('The file does not match its image type.', 415)
    return kind, data

def now(): return datetime.now(timezone.utc).isoformat(timespec='seconds')

class ProviderError(Exception):
    def __init__(self, message, status=502): super().__init__(message); self.status = status

def public(project):
    """A project without its file lists, for the project list and a loaded project."""
    return {k:v for k,v in project.items() if k not in ('files','checkout')}

class ScanState:
    def __init__(self, reader):
        self.reader=reader;self.lock=threading.RLock();self.generation=0;self.worker=None
        self.data={'phase':'idle','account':None,'projects':[],'issues':[],'completed':0,'total':0,'finished_at':None}
        self.projects={};self.cache={};self.links={}
    def snapshot(self):
        with self.lock: return copy.deepcopy(self.data)
    def clear(self):
        with self.lock:
            self.generation+=1;self.projects={};self.cache={};self.links={}
            self.data={'phase':'idle','account':None,'projects':[],'issues':[],'completed':0,'total':0,'finished_at':None}
    def _begin(self):
        with self.lock:
            if self.data['phase']=='scanning': return None
            self.clear();self.data['phase']='scanning';return self.generation
    def start(self):
        generation=self._begin()
        if generation is None:return False
        self.worker=threading.Thread(target=self._scan,args=(generation,),daemon=True);self.worker.start();return True
    def scan_sync(self):
        generation=self._begin()
        if generation is not None:self._scan(generation)
    def _scan(self, generation):
        try:
            account=self.reader.profile();repos=self.reader.repositories()
            with self.lock:
                if generation!=self.generation:return
                self.data.update(account=account,total=len(repos))
            with ThreadPoolExecutor(max_workers=4) as pool:
                jobs={pool.submit(self.reader.scan_repo,repo):repo for repo in repos}
                for future in as_completed(jobs):
                    with self.lock:
                        if generation!=self.generation:
                            for job in jobs:job.cancel()
                            return
                    try: found=future.result();issue=None
                    except ProviderError as error:
                        found=[];issue=None if error.status==409 else {'repo':jobs[future]['full_name'],'message':str(error)}
                    except Exception:
                        found=[];issue={'repo':jobs[future]['full_name'],'message':'Could not inspect repository. Retry the scan.'}
                    with self.lock:
                        if generation!=self.generation:return
                        for project in found:self.projects[project['id']]=project
                        if issue:self.data['issues'].append(issue)
                        self.data['completed']+=1
                        self.data['projects']=[public(p) for p in self.projects.values()]
            with self.lock:
                if generation==self.generation:self.data.update(phase='partial' if self.data['issues'] else 'ready',finished_at=now())
        except Exception as error:
            with self.lock:
                if generation==self.generation:
                    self.projects={};self.data.update(phase='error',projects=[],account=None,issues=[{'message':str(error) if isinstance(error,ProviderError) else 'Discovery failed. Retry the scan.'}],finished_at=now())
    def load_project(self, key):
        with self.lock:generation=self.generation
        project=self.project(key)  # Revalidate the account even on a cache hit.
        with self.lock:
            if generation!=self.generation:raise ProviderError('Discovery changed. Open the project again.',409)
            if key in self.cache:return copy.deepcopy(self.cache[key])
        result=self.reader.load(project)
        with self.lock:
            if generation!=self.generation:raise ProviderError('Discovery changed. Open the project again.',409)
            self.register_links(key, result['records'].values())
            if all('content' in record for record in result['records'].values()):
                if len(self.cache)>=16:self.cache.pop(next(iter(self.cache)))
                self.cache[key]=copy.deepcopy(result)
        return result

    def register_links(self, key, records):
        known=self.links.setdefault(key,{})
        for record in records:
            for link in record.get('connections',[]):
                if len(known)<4000:known[link['id']]=link

    def load_image(self, key, link_id):
        """Bytes of an image that a loaded record links to, in the same repository at the scanned revision."""
        with self.lock:generation=self.generation
        project=self.project(key)
        with self.lock:
            if generation!=self.generation:raise ProviderError('Discovery changed. Open the project again.',409)
            link=copy.deepcopy(self.links.get(key,{}).get(link_id))
            if not link or link['kind']!='attachment' or not image_type(link.get('path')):raise ProviderError('Open an image linked from a loaded record.',404)
        image=self.reader.load_image(project,link)
        with self.lock:
            if generation!=self.generation:raise ProviderError('Discovery changed. Open the project again.',409)
        return image

    def project(self, key):
        with self.lock:
            project=self.projects.get(key);account=self.data['account'];generation=self.generation
            if project is None:raise ProviderError('Project is not in the current discovery result. Scan again.',404)
            project=copy.deepcopy(project)
        try: active=self.reader.profile()
        except ProviderError:
            with self.lock:
                if generation==self.generation:self.clear()
            raise
        with self.lock:
            if generation!=self.generation:
                raise ProviderError('Discovery changed. Open the project again.',409)
            if active!=account:
                self.clear();raise ProviderError('GitHub account changed. Scan again before opening a project.',409)
        return project

ASSET_NAME=re.compile(r'[A-Za-z0-9][A-Za-z0-9._-]*')
ASSET_TYPES={'.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'}

# Repository images show as blob: URLs. Script stays same-origin only, with no eval.
PAGE_CSP="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: https:; media-src https:; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
# Image bytes never run as a document, even an SVG opened on its own.
IMAGE_CSP="default-src 'none'; style-src 'unsafe-inline'; sandbox"

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_): pass  # No personal project paths or URLs in request logs.
    def address_string(self): return self.client_address[0]
    def respond(self, status, body, kind='application/json', csp=PAGE_CSP):
        raw = json.dumps(body).encode() if kind=='application/json' else body
        self.send_response(status);self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(raw)))
        self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',csp)
        self.end_headers();self.wfile.write(raw)
    def allowed(self, api=False):
        host=self.headers.get('Host','');expected=f'127.0.0.1:{self.server.server_port}'
        if host!=expected:return False
        origin=self.headers.get('Origin')
        if origin and origin!='http://'+expected:return False
        if api and not secrets.compare_digest(self.headers.get('X-Horsemen-Session',''),self.server.session):return False
        return True
    def do_GET(self):
        path=urlsplit(self.path).path;api=path.startswith('/api/')
        if not self.allowed(api):return self.respond(403,{'error':'Local session required.'})
        try:
            if path=='/api/status': return self.respond(200,self.server.state.snapshot())
            query=parse_qs(urlsplit(self.path).query)
            if path=='/api/project':
                return self.respond(200,self.server.state.load_project(query.get('id',[''])[0]))
            if path=='/api/image':
                image=self.server.state.load_image(query.get('id',[''])[0],query.get('link',[''])[0])
                return self.respond(200,image['bytes'],image['type'],IMAGE_CSP)
            files = {'/': ('index.html', 'text/html; charset=utf-8')}
            files.update({f'/{name}.js': (f'{name}.js','text/javascript; charset=utf-8')
                          for name in ('catalog', 'viewer', 'markdown', 'media', 'vendor/mermaid.min')})
            files['/catalog.css'] = ('catalog.css', 'text/css; charset=utf-8')
            if (not api and not path.startswith(('/assets/', '/vendor/'))
                    and re.fullmatch(r'/[A-Za-z0-9][A-Za-z0-9-]*/(?:~[a-z0-9-]+|[A-Za-z0-9_.-]+)/?', path)
                    and path.split('/')[2] not in ('.', '..')):
                path = '/'
            if path.startswith('/assets/'):
                # Bundled fonts and icons only: plain names, known types, no traversal or links.
                parts=path[len('/assets/'):].split('/')
                target=(self.server.assets/'assets').joinpath(*parts) if all(ASSET_NAME.fullmatch(part) for part in parts) else None
                kind=ASSET_TYPES.get(target.suffix) if target else None
                if not kind or target.is_symlink() or not target.is_file():return self.respond(404,{'error':'Not found.'})
                return self.respond(200,target.read_bytes(),kind)
            if path not in files:return self.respond(404,{'error':'Not found.'})
            filename,kind=files[path];body=(self.server.assets/filename).read_bytes()
            if path=='/':body=body.replace(b'__SESSION__',self.server.session.encode())
            return self.respond(200,body,kind)
        except ProviderError as error:return self.respond(error.status,{'error':str(error)})
        except (BrokenPipeError,ConnectionResetError):return
        except Exception:return self.respond(500,{'error':'Local reader failed. Retry the request.'})
    def do_POST(self):
        if not self.allowed(True):return self.respond(403,{'error':'Local session required.'})
        if self.path=='/api/scan':return self.respond(202,{'started':self.server.state.start()})
        if self.path=='/api/clear':self.server.state.clear();return self.respond(200,{'cleared':True})
        self.respond(404,{'error':'Not found.'})
    def do_OPTIONS(self): self.respond(403,{'error':'Cross-origin requests are not allowed.'})

class WorkspaceServer(ThreadingHTTPServer):
    # A browser opens several connections at once for the page files. The default queue of 5 refuses some of them.
    request_queue_size=128
    def server_bind(self):
        # Loopback-only server: skip HTTPServer's socket.getfqdn() reverse-DNS lookup (~35s hang on macOS runners).
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]
def make_server(port, state, assets):
    server=WorkspaceServer(('127.0.0.1',port),Handler)
    server.daemon_threads=True;server.state=state;server.assets=Path(assets);server.session=secrets.token_urlsafe(32)
    return server
