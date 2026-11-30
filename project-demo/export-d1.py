"""Emit D1-compatible SQL without copying SQLite FTS shadow tables."""
from pathlib import Path
import sqlite3
import sys

source, destination = map(Path, sys.argv[1:])
with sqlite3.connect(source.as_uri() + "?mode=ro", uri=True) as db, destination.open("w") as out:
    for table in ("sources", "evidence", "search"):
        ddl = db.execute("SELECT sql FROM sqlite_schema WHERE name = ?", (table,)).fetchone()[0]
        key = "CREATE VIRTUAL TABLE " if ddl.startswith("CREATE VIRTUAL TABLE ") else "CREATE TABLE "
        out.write(ddl.replace(key, key + "IF NOT EXISTS ", 1) + ";\n")
        fields = {"sources": "id,kind,title,url", "evidence": "id,source_id,location,url,text", "search": "rowid,title,text"}[table]
        quoted = ",".join("quote(" + column + ")" for column in fields.split(","))
        for row in db.execute(f"SELECT {quoted} FROM {table}"):
            out.write(f"INSERT OR REPLACE INTO {table}({fields}) VALUES({','.join(row)});\n")
