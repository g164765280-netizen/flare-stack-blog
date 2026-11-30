"""Resolve the dedicated evidence database and generate deployment config."""
import json
import os
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

NAME = "rs-agent-expert-blog"
HOSTNAME = "expert.1026.online"


def call(path, data=None):
    account = os.environ["CLOUDFLARE_ACCOUNT_ID"]
    request = Request(
        f"https://api.cloudflare.com/client/v4/accounts/{account}/{path}",
        data=None if data is None else json.dumps(data).encode(),
        headers={
            "Authorization": "Bearer " + os.environ["CLOUDFLARE_API_TOKEN"],
            "Content-Type": "application/json",
        },
    )
    try:
        with urlopen(request, timeout=30) as response:
            result = json.load(response)
    except HTTPError as error:
        try:
            details = [(e.get("code"), e.get("message")) for e in json.load(error).get("errors", [])]
        except (ValueError, AttributeError):
            details = []
        raise SystemExit(f"Cloudflare request failed ({path}, HTTP {error.code}): {details}") from None
    if not result["success"]:
        raise SystemExit(f"Cloudflare rejected {path}: {result.get('errors')}")
    return result["result"]


if __name__ == "__main__":
    databases = call(f"d1/database?name={NAME}")
    existing = next((database for database in databases if database["name"] == NAME), None)
    database = existing or call("d1/database", {"name": NAME})
    domains = call(f"workers/domains?hostname={HOSTNAME}")
    if any(domain["service"] != NAME for domain in domains):
        raise SystemExit("The expert hostname is already assigned to another Worker.")
    config = {
        "name": NAME,
        "main": "worker.mjs",
        "compatibility_date": "2026-02-17",
        "workers_dev": False,
        "routes": [{"pattern": HOSTNAME, "custom_domain": True}],
        "preview_urls": False,
        "d1_databases": [{"binding": "EXPERT_DB", "database_name": NAME, "database_id": database["uuid"]}],
        "ai": {"binding": "AI"},
        "observability": {"enabled": True},
    }
    Path(__file__).with_name("wrangler.deploy.json").write_text(json.dumps(config, indent=2))
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        print(f"endpoint=https://{HOSTNAME}", file=output)
