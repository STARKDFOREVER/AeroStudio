#!/usr/bin/env python3
"""
AeroStudio Official Datasheet Sync & Auto-Updater
Fetches MCU & Sensor datasheets directly from official vendor URLs (ST, TDK, Bosch,
Espressif, Raspberry Pi, u-blox, TE Connectivity) with ETag / Last-Modified / SHA-256
revision detection, local PDF caching, version archiving, and an optional local HTTP
bridge for the AeroStudio IDE.
"""
import argparse
import datetime
import hashlib
import http.server
import json
import os
import shutil
import sys
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DS_DIR = os.path.join(ROOT, "datasheets")
REG_PATH = os.path.join(DS_DIR, "registry.json")
STATE_PATH = os.path.join(DS_DIR, "manifest.json")
CACHE_DIR = os.path.join(DS_DIR, "cache")
ARCHIVE_DIR = os.path.join(DS_DIR, "archive")
USER_AGENT = "AeroStudio-DatasheetSync/15.1 (+https://github.com/aerostudio-ide/aerostudio)"


def load_json(path, default):
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    return default


def save_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def check_remote_header(chip, state_entry):
    headers = {"User-Agent": USER_AGENT}
    if state_entry.get("etag"):
        headers["If-None-Match"] = state_entry["etag"]
    if state_entry.get("last_modified"):
        headers["If-Modified-Since"] = state_entry["last_modified"]
    req = urllib.request.Request(chip["official_url"], headers=headers, method="HEAD")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return {
                "status": "update_available" if state_entry.get("sha256") else "not_downloaded",
                "http_code": resp.status,
                "etag": resp.headers.get("ETag", ""),
                "last_modified": resp.headers.get("Last-Modified", ""),
                "content_length": resp.headers.get("Content-Length", ""),
            }
    except urllib.error.HTTPError as e:
        if e.code == 304:
            return {"status": "up_to_date", "http_code": 304, "etag": state_entry.get("etag", ""), "last_modified": state_entry.get("last_modified", "")}
        return {"status": "error", "http_code": e.code, "error": str(e)}
    except Exception as e:
        return {"status": "error", "http_code": 0, "error": str(e)}


def sync_chip(chip, state, force=False):
    os.makedirs(CACHE_DIR, exist_ok=True)
    os.makedirs(ARCHIVE_DIR, exist_ok=True)
    cid = chip["id"]
    prev = state.get(cid, {})
    if not force:
        chk = check_remote_header(chip, prev)
        if chk["status"] == "up_to_date":
            return {"id": cid, "part": chip["part"], "action": "unchanged", "http_code": 304}

    req = urllib.request.Request(chip["official_url"], headers={"User-Agent": USER_AGENT})
    tmp_path = os.path.join(CACHE_DIR, f"{cid}.tmp")
    final_ext = ".pdf" if chip["official_url"].lower().endswith(".pdf") else ".html"
    final_path = os.path.join(CACHE_DIR, f"{cid}{final_ext}")
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            data = resp.read()
            etag = resp.headers.get("ETag", "")
            last_mod = resp.headers.get("Last-Modified", "")
        with open(tmp_path, "wb") as f:
            f.write(data)
        digest = sha256_file(tmp_path)
        if prev.get("sha256") == digest and os.path.exists(final_path):
            os.remove(tmp_path)
            action = "verified_unchanged"
        else:
            if os.path.exists(final_path) and prev.get("sha256"):
                ts = datetime.datetime.utcnow().strftime("%Y%m%d_%H%M%S")
                shutil.copy2(final_path, os.path.join(ARCHIVE_DIR, f"{cid}_{ts}_{prev['sha256'][:8]}{final_ext}"))
                action = "updated"
            else:
                action = "downloaded"
            shutil.move(tmp_path, final_path)
        state[cid] = {
            "part": chip["part"],
            "vendor": chip["vendor"],
            "official_url": chip["official_url"],
            "etag": etag,
            "last_modified": last_mod,
            "sha256": digest,
            "size_bytes": len(data),
            "local_file": os.path.relpath(final_path, ROOT),
            "synced_at": datetime.datetime.utcnow().isoformat() + "Z",
        }
        return {"id": cid, "part": chip["part"], "action": action, "bytes": len(data), "sha256": digest[:12]}
    except Exception as e:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        return {"id": cid, "part": chip["part"], "action": "error", "error": str(e)}


def serve_bridge(port=7842):
    class Handler(http.server.BaseHTTPRequestHandler):
        def _cors(self):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

        def do_OPTIONS(self):
            self.send_response(204)
            self._cors()
            self.end_headers()

        def do_GET(self):
            reg = load_json(REG_PATH, {"chips": []})
            state = load_json(STATE_PATH, {})
            if self.path == "/api/datasheets":
                payload = {"registry": reg, "manifest": state}
            elif self.path == "/api/datasheets/check":
                results = [dict(id=c["id"], part=c["part"], **check_remote_header(c, state.get(c["id"], {}))) for c in reg["chips"]]
                payload = {"checked_at": datetime.datetime.utcnow().isoformat() + "Z", "results": results}
            elif self.path == "/api/datasheets/sync":
                results = [sync_chip(c, state) for c in reg["chips"]]
                save_json(STATE_PATH, state)
                payload = {"synced_at": datetime.datetime.utcnow().isoformat() + "Z", "results": results}
            else:
                self.send_response(404)
                self._cors()
                self.end_headers()
                return
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, fmt, *args):
            sys.stdout.write(f"[AeroStudio Datasheet Bridge] {fmt % args}\n")

    print(f"AeroStudio Official Datasheet Bridge listening on http://127.0.0.1:{port}")
    http.server.HTTPServer(("127.0.0.1", port), Handler).serve_forever()


def main():
    p = argparse.ArgumentParser(description="AeroStudio Official Datasheet Sync & Updater")
    p.add_argument("--list", action="store_true", help="List registered official chip datasheets")
    p.add_argument("--check", action="store_true", help="Check official vendor URLs for new revisions (HTTP HEAD / ETag)")
    p.add_argument("--sync", action="store_true", help="Download new/updated official datasheets to datasheets/cache/")
    p.add_argument("--force", action="store_true", help="Force re-download even if ETag matches")
    p.add_argument("--add", nargs=4, metavar=("ID", "PART", "VENDOR", "URL"), help="Add a new official datasheet URL")
    p.add_argument("--serve", action="store_true", help="Start local HTTP bridge (port 7842) for AeroStudio IDE")
    p.add_argument("--port", type=int, default=7842)
    args = p.parse_args()

    reg = load_json(REG_PATH, {"schema_version": "1.0", "chips": []})
    state = load_json(STATE_PATH, {})

    if args.add:
        cid, part, vendor, url = args.add
        reg["chips"] = [c for c in reg["chips"] if c["id"] != cid]
        reg["chips"].append({
            "id": cid, "part": part, "vendor": vendor, "category": "Custom",
            "doc_type": "Datasheet", "revision": "Official Latest",
            "official_url": url, "product_page": url, "auto_update": True
        })
        save_json(REG_PATH, reg)
        print(f"Added {part} ({vendor}) -> {url}")
        return

    if args.list:
        print(f"AeroStudio Official Datasheet Registry ({len(reg['chips'])} entries):")
        for c in reg["chips"]:
            print(f"  - [{c['category']:4}] {c['part']:20} | {c['vendor']:18} | {c['official_url']}")
        return

    if args.check:
        for c in reg["chips"]:
            res = check_remote_header(c, state.get(c["id"], {}))
            print(f"  {c['part']:20} -> {res['status']} (HTTP {res['http_code']})")
        return

    if args.sync:
        for c in reg["chips"]:
            res = sync_chip(c, state, force=args.force)
            print(f"  {c['part']:20} -> {res['action']} {res.get('sha256','')}")
        save_json(STATE_PATH, state)
        print(f"Updated manifest: {STATE_PATH}")
        return

    if args.serve:
        serve_bridge(args.port)
        return

    p.print_help()


if __name__ == "__main__":
    main()
