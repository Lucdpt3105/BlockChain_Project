from pathlib import Path
import shutil
root = Path(__file__).resolve().parents[2]
target = root / 'client' / 'pref'
assert target.parent == root / 'client' and target.name == 'pref'
if target.is_symlink():
    raise RuntimeError('Refusing symlink deletion')
if target.exists():
    count = sum(1 for p in target.rglob('*') if p.is_file())
    shutil.rmtree(target)
    print(f'Removed client/pref ({count} files) as requested')
else:
    print('client/pref already absent')
