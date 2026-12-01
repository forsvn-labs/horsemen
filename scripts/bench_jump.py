"""Measure Jump in an isolated browser using fictional projects. Run from any checkout."""
import argparse
import json
import subprocess
import sys
import threading
from pathlib import Path
from uuid import uuid4

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "tests"))
from test_gui import Fake, GitHubReader, ScanState, make_server

parser = argparse.ArgumentParser()
parser.add_argument("--projects", type=int, default=1000)
args = parser.parse_args()
if args.projects < 1:
    parser.error("--projects must be positive")
server = make_server(0, ScanState(GitHubReader(Fake())), root / "web")
threading.Thread(target=server.serve_forever, daemon=True).start()
session = "jump-bench-" + uuid4().hex[:12]

def browser(*args):
    return subprocess.check_output(["agent-browser", "--session", session, *args], text=True)

try:
    browser("open", f"http://127.0.0.1:{server.server_port}")
    browser("wait", "--fn", 'document.body.dataset.state==="ready"')
    browser("eval", f'''const template=projects[0]; projects=Array.from({{length:{args.projects}}},(_,i)=>({{
      ...template,id:'bench-'+i,name:'Project '+i,repo:'example/project-'+i
    }}));current=0''')
    report = browser("eval", """(() => {
      const input=document.querySelector('#palette-input'),list=document.querySelector('#palette-list');
      const key=(name='ArrowDown')=>input.dispatchEvent(new KeyboardEvent('keydown',{key:name,bubbles:true}));
      function median(run,setup=()=>{}){
        const times=[];
        for(let i=0;i<15;i++){setup();const start=performance.now();run();void list.offsetHeight;
          if(i>=4)times.push(performance.now()-start)}
        return times.sort((a,b)=>a-b)[Math.floor(times.length/2)];
      }
      const open=median(()=>{if(palette.open)palette.close();openPalette()});
      const mounted=list.querySelectorAll('[role=option]').length;
      const arrows=median(()=>{for(let i=0;i<12;i++)key()});
      const filter=median(()=>{input.value='project 99';input.dispatchEvent(new Event('input'));
        input.value='';input.dispatchEvent(new Event('input'))});
      const wrap=median(()=>key('ArrowUp'),()=>{palette.close();openPalette();void list.offsetHeight});
      const wrapMounted=list.querySelectorAll('[role=option]').length;
      return {reverseWrapMs:wrap,reverseWrapOptionsMounted:wrapMounted,projects:projects.length,initialOptionsMounted:mounted,openMs:open,
        twelveArrowKeysMs:arrows,filterAndClearMs:filter};
    })()""")
    print(json.dumps(json.loads(report), indent=2))
finally:
    try:
        browser("close")
    finally:
        server.shutdown()
        server.server_close()
