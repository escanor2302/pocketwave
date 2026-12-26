"""Package only project files and checked fixtures, never the workspace itself."""
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "public"
DIST = ROOT / "dist"
DIST.mkdir(exist_ok=True)


def files(folder):
    for path in sorted(folder.rglob("*")):
        if path.is_symlink() or not path.resolve().is_relative_to(folder.resolve()):
            raise ValueError(path)
        if path.is_file():
            yield path


def pack(name, entries):
    output = DIST / name
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path, target in entries:
            if path.suffix.lower() in {".gb", ".gbc", ".sav", ".pws", ".zip"}:
                raise ValueError(target)
            archive.write(path, target)
    with zipfile.ZipFile(output) as archive:
        assert archive.testzip() is None
        assert set(archive.namelist()) == {name for _, name in entries}
        for path, name in entries:
            assert archive.read(name) == path.read_bytes()
        print(output.name, len(entries), "fichiers vérifiés,", output.stat().st_size, "octets")


manifest = (SITE / "sw.js").read_text(encoding="utf-8").split("const FILES = ", 1)[1]
cached, _ = json.JSONDecoder().raw_decode(manifest)
site = [(path, path.relative_to(SITE).as_posix()) for path in files(SITE)]
if {name for _, name in site} != set(cached) | {".nojekyll", "sw.js"}:
    raise ValueError("Rebuild with node scripts/build.mjs before packaging.")
pack("Pocketwave-site.zip", site)

sources = [ROOT / name for name in (
    "README.md", ".gitignore", ".gitattributes", ".github/workflows/pages.yml",
    "package.json", "package-lock.json",
)]
sources += [path for path, _ in site]
for folder in ("docs", "scripts", "source", "tests"):
    for path in files(ROOT / folder):
        if path.suffix.lower() in {".gb", ".gbc"}:
            continue  # The source release includes the generator only.
        if not re.fullmatch(r".+\.(mjs|js|py|md|c|h|txt|json|def)|LICENSE", path.name):
            raise ValueError(path)
        sources.append(path)
pack("Pocketwave-sources.zip", [(path, path.relative_to(ROOT).as_posix()) for path in sources])
