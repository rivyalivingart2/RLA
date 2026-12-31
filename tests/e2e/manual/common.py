"""Shared settings for the manual browser checks. See README.md in this folder."""
import json, os, struct, urllib.request, zlib

BASE = os.environ.get("QA_BASE", "http://localhost:3100")          # the site, built and started on the local database
DB = os.environ.get("QA_DB", "http://localhost:4444/sql")          # the throwaway local database (npm run db:local)
CHROME = os.environ.get("QA_CHROME", "/usr/bin/google-chrome")     # path of Chrome or Chromium on this computer
OUT = os.environ.get("QA_OUT", "/tmp/rla-qa")                      # screenshots and sample files go here
PW = "correct horse battery staple 1"                               # test password, used on the local database only

os.makedirs(OUT, exist_ok=True)
os.chdir(OUT)


def sql(query):
    """Runs one statement on the LOCAL database and returns its rows. Never point QA_DB at Neon."""
    request = urllib.request.Request(DB, data=json.dumps({"query": query, "params": []}).encode(), method="POST")
    return json.loads(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request).read()).get("rows")


def _png(path, size, rgb):
    row = b"\x00" + bytes(rgb) * size
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(row * size)) + chunk(b"IEND", b""))


def make_samples():
    """Two plain pictures and one file that only pretends to be a picture, for the upload checks."""
    _png(os.path.join(OUT, "ref1.png"), 600, (18, 61, 50))
    _png(os.path.join(OUT, "ref2.png"), 400, (201, 168, 121))
    with open(os.path.join(OUT, "notpic.jpg"), "w") as f:
        f.write("this is text, not a picture")


make_samples()
