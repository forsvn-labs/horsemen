"""Serve one master workspace from local working files, read-only."""
import argparse
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from horsemen_core.cli import main as cli

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,default=8787)
    parser.add_argument('--workspace', type=Path, default=Path.cwd(), help='Master folder with .horsemen/workspace.json.')
    args=parser.parse_args()
    return cli(["serve", str(args.workspace), "--port", str(args.port)])

if __name__=='__main__':
    raise SystemExit(main())
