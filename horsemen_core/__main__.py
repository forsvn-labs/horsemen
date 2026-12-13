if __package__:
    from .cli import main
else:  # Run by path without installing the package.
    import sys
    from pathlib import Path
    sys.path[0] = str(Path(__file__).resolve().parent.parent)
    from horsemen_core.cli import main
raise SystemExit(main())
