"""Verify the deployed evidence and answer against pinned public sources."""
import json
import os
import re
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

base = os.environ["EXPERT_ENDPOINT"]
token = os.environ["RS_EXPERT_TOKEN"]
question = "S2C 异源变化检测中，对比损失如何训练？请同时给出论文和代码位置。"


def call(path, *, ask=False, authenticated=True):
    headers = {"User-Agent": "RS-Agent-Cloud-Verification/1.0"}
    if authenticated:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if ask:
        data = json.dumps({"question": question, "scope": "all"}).encode()
        headers["Content-Type"] = "application/json"
    request = Request(base + path, data=data, headers=headers)
    try:
        with urlopen(request, timeout=90) as response:
            return json.load(response)
    except HTTPError as error:
        error.add_note(error.read(400).decode(errors="replace"))
        raise


for attempt in range(12):
    try:
        assert call("/healthz") == {"status": "ready", "sources": {"paper": 2, "code": 5}}
        try:
            call("/v1/search", ask=True, authenticated=False)
        except HTTPError as error:
            assert error.code == 401
        else:
            raise AssertionError("Unauthenticated search unexpectedly succeeded")
        started = monotonic()
        result = call("/v1/search", ask=True)
        break
    except (URLError, AssertionError):
        if attempt == 11:
            raise
        sleep(10)

sources = result["sources"]
assert any(re.fullmatch(r"https://arxiv\.org/pdf/2502\.12604v1#page=\d+", s["url"]) for s in sources if s["kind"] == "paper")
assert any(re.fullmatch(r"https://github\.com/DingLei14/S2C/blob/7bcec8658af25bfed87bc0be2109c74e5106a677/.+#L\d+(?:-L\d+)?", s["url"]) for s in sources if s["kind"] == "code")
print(f"Cloud evidence verified in {(monotonic() - started) * 1000:.0f} ms ({len(sources)} citations).")
for source in sources:
    print(source["kind"], source["location"], source["url"])

started = monotonic()
answer = call("/v1/ask", ask=True)
assert answer["mode"] == "generated", answer.get("notice", "No grounded answer")
cited = {int(n) for n in re.findall(r"\[(\d+)\]", answer["answer"])}
assert cited and all(1 <= n <= len(answer["sources"]) for n in cited), "Invalid source references"
assert {"paper", "code"} == {answer["sources"][n - 1]["kind"] for n in cited}, "The answer must cite paper and code"
print(f"Cloud generation verified in {monotonic() - started:.2f} s with {answer['model']}.")
print(answer["answer"])
