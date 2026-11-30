"""Fetch pinned public repository paths and resolve arXiv documents."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from urllib.parse import quote
from urllib.request import urlopen


def prepare(catalog: Path, target: Path, pdf_dir: Path | None):
    files = target.parent / "files"
    files.mkdir(parents=True, exist_ok=True)

    def copy(source):
        filename = files / source["id"]
        if source["kind"] == "paper":
            url = "https://arxiv.org/pdf/" + source["arxiv"]
            local = pdf_dir / (source["arxiv"] + ".pdf") if pdf_dir else None
            if local and local.is_file():
                data = local.read_bytes()
            else:
                with urlopen(url, timeout=40) as upstream:
                    data = upstream.read(64 * 1024 * 1024 + 1)
            if not data.startswith(b"%PDF") or len(data) > 64 * 1024 * 1024:
                raise ValueError(f"Invalid PDF: {source['arxiv']}")
        else:
            url = "https://github.com/" + source["repo"]
            data = subprocess.check_output(["gh", "api", "-H", "Accept: application/vnd.github.raw+json",
                f"repos/{source['repo']}/contents/{quote(source['path'], safe='/')}?ref={source['commit']}"], timeout=35)
        filename.write_bytes(data)
        return {**source, "url": url, "file": str(filename.relative_to(target.parent)), "sha256": sha256(data).hexdigest()}

    with ThreadPoolExecutor(4) as workers:
        entries = list(workers.map(copy, json.loads(catalog.read_text())))
    target.write_text(json.dumps(entries, ensure_ascii=False, indent=2))
    print(f"Prepared {len(entries)} pinned sources")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--pdf-dir", type=Path)
    args = parser.parse_args()
    prepare(args.catalog, args.output, args.pdf_dir)
