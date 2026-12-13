"""Serve one master workspace from local working files, read-only."""
import argparse
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from horsemen_core.gui import ScanState, make_server
from horsemen_core.session_reader import WorkspaceReader

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,default=8787)
    parser.add_argument('--workspace', type=Path, default=Path.cwd(), help='Master folder with .horsemen/workspace.json.')
    args=parser.parse_args()
    try:
        reader = WorkspaceReader(args.workspace)
    except (ValueError, OSError) as error:
        parser.error(str(error))
    server=make_server(args.port,ScanState(reader),Path(__file__).resolve().parents[1]/'web')
    print(f'Horsemen local workspace: http://127.0.0.1:{server.server_port}',flush=True)
    print('Read-only working files. Refresh after edits. Ctrl+C stops the server.', flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()

if __name__=='__main__':main()
