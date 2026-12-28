"""Keep the Cloudflare Vite preview on the last successful SHOWCHASR build."""

import ctypes
import os
from pathlib import Path
import subprocess
import tempfile
import time


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
IGNORED = {'.git', '.github', '.gstack', 'dist', 'node_modules', 'out'}


def snapshot():
    files = {}
    for base, dirs, names in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in IGNORED]
        for name in names:
            path = Path(base) / name
            try:
                info = path.stat()
            except FileNotFoundError:  # an editor replaced a file during the scan
                continue
            files[path] = (info.st_ino, info.st_size, info.st_mtime_ns)
    return files


def publish(version):
    # Stage on the same volume, outside both the watched files and the live build.
    with tempfile.TemporaryDirectory(dir=ROOT / 'node_modules', prefix='.preview-') as stage:
        subprocess.run(['npm', 'run', 'build', '--', '--outDir', stage], cwd=ROOT,
                       check=True, timeout=180)
        if not (Path(stage) / 'index.html').is_file():
            raise RuntimeError('Preview build is missing index.html')
        if snapshot() != version:
            return  # More edits arrived during the build.
        if not DIST.exists():
            os.rename(stage, DIST)
        else:
            # Linux renameat2(RENAME_EXCHANGE) swaps directories in one operation.
            # TemporaryDirectory then cleans up the previous build, not the new one.
            libc = ctypes.CDLL(None, use_errno=True)
            if libc.renameat2(-100, os.fsencode(stage), -100, os.fsencode(DIST), 2):
                code = ctypes.get_errno()
                raise OSError(code, os.strerror(code))
        print('Preview updated.', flush=True)


def main():
    previous = attempted = None
    while True:
        current = snapshot()
        if current == previous and current != attempted:
            attempted = current
            try:
                publish(current)
            except (OSError, RuntimeError, subprocess.SubprocessError) as error:
                print(f'Keeping previous preview until next edit: {error}', flush=True)
        previous = current
        time.sleep(1)


if __name__ == '__main__':
    main()
