#!/usr/bin/env python3
"""從 Notion 眼鏡清單產生 vocab-feed.json (HUD 555 每日單字 feed)。

讀眼鏡清單資料庫待看/進行中列，Name 格式「英文 — 短例句. (中文)」，
解析成 {date, items[{word,pos,zh,example,exampleZh,source}]}。
排序: 收藏 (最早一批) 在前，其餘新到舊，讓當日 BBC 字排前面。
解析不出的列跳過並印出。用法: python3 scripts/update-vocab-feed.py
"""
import json
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

DATA_SOURCE = "collection://43764d10-b78f-81c8-8d5d-000b76f1693a"
OUT = Path(__file__).resolve().parent.parent / "vocab-feed.json"
LINE = re.compile(r"^(.+?)\s+—\s+(.+?)\s+\((.+)\)$")


def fetch_rows():
    args = {
        "data": {
            "mode": "sql",
            "data_source_urls": [DATA_SOURCE],
            "query": (
                f'SELECT "Name", "狀態", "分類", createdTime FROM "{DATA_SOURCE}" '
                'WHERE "狀態" IN (?,?) ORDER BY createdTime'
            ),
            "params": ["待看", "進行中"],
        }
    }
    out = subprocess.run(
        ["/opt/hatch/bin/notion-cli", "call-tool", "--name",
         "notion-query-data-sources", "--arguments-json", json.dumps(args)],
        capture_output=True, text=True, timeout=120,
    )
    if out.returncode != 0:
        sys.exit(f"notion-cli failed: {out.stderr[:500]}")
    payload = json.loads(out.stdout)
    return json.loads(payload["content"][0]["text"])["results"]


def main():
    rows = fetch_rows()
    items, skipped = [], []
    for row in rows:
        m = LINE.match((row.get("Name") or "").strip())
        if not m:
            skipped.append(row.get("Name"))
            continue
        word, example, zh = (g.strip() for g in m.groups())
        # 2026-12-15 首批為收藏字，其後為每日 BBC 字
        source = "favorite" if str(row.get("createdTime", "")) < "2026-12-16" else "bbc"
        items.append({
            "word": word,
            "pos": "phr." if " " in word else "",
            "zh": zh,
            "example": example,
            "exampleZh": "",
            "source": source,
            "_created": str(row.get("createdTime", "")),
        })
    favorites = [i for i in items if i["source"] == "favorite"]
    rest = sorted((i for i in items if i["source"] != "favorite"),
                  key=lambda i: i["_created"], reverse=True)
    ordered = favorites + rest
    for i in ordered:
        del i["_created"]
    feed = {
        "date": datetime.now(ZoneInfo("Asia/Taipei")).strftime("%Y-%m-%d"),
        "items": ordered,
    }
    OUT.write_text(json.dumps(feed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"vocab-feed.json: {len(ordered)} items, skipped {len(skipped)}")
    for s in skipped:
        print(f"  skipped: {s}")


if __name__ == "__main__":
    main()
