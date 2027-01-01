"""Package the tested app without shipping npm, build caches or campaign data."""
import sys
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "release"
OUT.mkdir(exist_ok=True)


def include(archive, source, archive_name):
    file = ROOT / source
    if not file.is_file() or file.is_symlink():
        raise ValueError(f"Expected a regular file at {source}")
    info = ZipInfo(archive_name)
    info.create_system = 3
    mode = 0o755 if file.suffix == ".sh" else 0o644
    info.external_attr = (0o100000 | mode) << 16
    info.compress_type = (ZIP_STORED if file.suffix in
                          {".mp3", ".webp", ".png", ".woff2"} else ZIP_DEFLATED)
    data = file.read_bytes()
    if file.suffix == ".cmd" or file.name == "START-HERE.txt":
        data = data.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
    archive.writestr(info, data)


def add_tree(archive, root, directory, flatten=False):
    base = ROOT / directory
    for file in sorted(base.rglob("*")):
        if not file.is_file() or file.name.startswith(".") or "__pycache__" in file.parts:
            continue
        path = file.relative_to(base if flatten else ROOT)
        include(archive, file.relative_to(ROOT), f"{root}/{path.as_posix()}")


def write_zip(name, source=False):
    path = OUT / name
    root = "adventureframe" if source else "Adventure Frame"
    with ZipFile(path, "w") as archive:
        include(archive, "README.md", f"{root}/README.md")
        # Campaigns are user imports, never resources of the hosted or offline app.
        for directory in ("server", "docs"):
            add_tree(archive, root, directory)
        for example in sorted((ROOT / "examples").glob("*.json")):
            if source or not example.name.endswith(".adventure.json"):
                include(archive, example, f"{root}/examples/{example.name}")
        add_tree(archive, root, "packaging", flatten=not source)
        if source:
            for filename in ("package.json", "package-lock.json", "tsconfig.json",
                             ".gitignore", ".prettierrc.json", "index.html"):
                include(archive, filename, f"{root}/{filename}")
            for directory in ("scripts", "public", "src", "tests"):
                add_tree(archive, root, directory)
        else:
            add_tree(archive, root, "dist")
    with ZipFile(path) as archive:
        if not source and any(n.endswith(".adventure.json") for n in archive.namelist()):
            raise ValueError("Hosted package contains an adventure")
        bad_file = archive.testzip()
        if bad_file:
            raise ValueError(f"Archive integrity check failed for {bad_file}")
        print(f"{path.name} · {len(archive.namelist())} files · {path.stat().st_size:,} bytes")


def offline_zip():
    path = OUT / "Adventure-Frame-Offline.zip"
    with ZipFile(path, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for source, target in (
            ("release/Adventure Frame.html", "Adventure-Frame.html"),
            ("scripts/guide/START-HERE.txt", "START-HERE.txt"),
            ("release/Expedition-Guide.html", "Expedition-Guide.html"),
            ("release/Greywater-Vale.png", "Greywater-Vale.png"),
            ("examples/Wayfarer.calendar.json", "Wayfarer.calendar.json"),
            ("docs/EXPEDITION.md", "Travel-and-Camp.md"),
            ("release/Workshop-Guide.html", "Workshop-Guide.html"),
            ("release/Handouts-Guide.html", "Handouts-Guide.html"),
            ("release/Adventure-Frame-Guide.html", "Adventure-Frame-Guide.html"),
            ("docs/TABLETOP.md", "Tabletop-TV.md"),
            ("dist/notices.txt", "Notices.txt"),
        ):
            include(archive, source, f"Adventure Frame/{target}")
    with ZipFile(path) as archive:
        if archive.testzip():
            raise ValueError("Offline archive integrity check failed")
        print(f"{path.name} · {len(archive.namelist())} files · {path.stat().st_size:,} bytes")


if __name__ == "__main__":
    for name in ("dist/index.html", "dist/app.js", "dist/sw.js",
                 "dist/notices.txt", "release/Adventure Frame.html"):
        if not (ROOT / name).is_file():
            raise SystemExit("Run npm run portable before packaging.")
    if "--offline" in sys.argv:
        offline_zip()
    else:
        write_zip("Adventure-Frame.zip")
        write_zip("Adventure-Frame-Source.zip", source=True)
