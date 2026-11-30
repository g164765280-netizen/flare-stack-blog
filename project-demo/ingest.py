"""Build a read-only SQLite index from a manifest of approved files."""
import argparse
from hashlib import file_digest
import json
from pathlib import Path
import re
import sqlite3
from urllib.parse import quote, urlsplit

from pypdf import PdfReader


def validate_url(value):
    url = urlsplit(value)
    if url.scheme != "https" or url.hostname not in {"arxiv.org", "github.com"} or url.username or url.password:
        raise ValueError(f"Unapproved source URL: {url.hostname}")
    return value


def paper_chunks(path):
    for page, data in enumerate(PdfReader(path).pages, start=1):
        content = " ".join((data.extract_text() or "").split())
        content = content.encode("utf-8", errors="replace").decode()
        for start in range(0, len(content), 760):
            text = content[start:start + 940].strip()
            if len(text) >= 45:
                yield text, page


def checked_file(root, source):
    path = (root / source["file"]).resolve(strict=True)
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("Source must be a regular file below the manifest directory")
    with path.open("rb") as stream:
        if file_digest(stream, "sha256").hexdigest() != source["sha256"]:
            raise ValueError(f"SHA-256 differs for {path.name}")
    return path


def build(manifest, target):
    root = manifest.resolve().parent
    data = json.loads(manifest.read_text())
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(".sqlite.tmp")
    if temporary.exists():
        raise RuntimeError("Another index build is present. Check or remove its temporary database.")
    try:
        with sqlite3.connect(temporary) as db:
            db.executescript("""
              CREATE TABLE sources(id TEXT PRIMARY KEY, kind TEXT, title TEXT, url TEXT);
              CREATE TABLE evidence(id INTEGER PRIMARY KEY, source_id TEXT, location TEXT, url TEXT, text TEXT);
              CREATE VIRTUAL TABLE search USING fts5(title, text, tokenize='unicode61');
            """)
            for source in data:
                path = checked_file(root, source)
                identifier, kind, title = (source[field] for field in ("id", "kind", "title"))
                url = validate_url(source["url"])
                if kind == "code":
                    if not re.fullmatch(r"[a-f0-9]{40}", source["commit"]):
                        raise ValueError("A full Git commit is required")
                    url += "/blob/" + source["commit"] + "/" + quote(source["path"], safe="/")
                db.execute("INSERT INTO sources VALUES(?, ?, ?, ?)", (identifier, kind, title, url))
                if kind == "paper":
                    chunks = ((chunk, f"第 {page} 页", url + f"#page={page}") for chunk, page in paper_chunks(path))
                elif kind == "code":
                    lines = path.read_text().splitlines()
                    chunks = (("\n".join(lines[i:i + 28]), f"{source['path']} · L{i+1}–{min(i+28, len(lines))}",
                               f"{url}#L{i+1}-L{min(i+28, len(lines))}") for i in range(0, len(lines), 20))
                else:
                    raise ValueError("Unsupported source category")
                for text, location, anchor in chunks:
                    if not text.strip():
                        continue
                    index = db.execute("INSERT INTO evidence(source_id,location,url,text) VALUES(?,?,?,?)",
                                       (identifier, location, anchor, text)).lastrowid
                    db.execute("INSERT INTO search(rowid,title,text) VALUES(?,?,?)", (index, title, text))
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("manifest", type=Path)
    cli.add_argument("index", type=Path)
    args = cli.parse_args()
    build(args.manifest, args.index)
