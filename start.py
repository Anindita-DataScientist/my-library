"""Starts your library. Run:  python start.py   Stop: Ctrl + C"""
import json
import os
import re
import threading
import uuid
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"
BOOKS = ROOT / "books"            # private: never leaves this PC
DELETED = BOOKS / "deleted"       # deleted books wait here
FREE = FRONTEND / "free"          # books anyone may read: these go online
SHARED_LIST = FRONTEND / "books.json"  # the free books visitors see online
MAX_MB = 300  # biggest PDF that can be uploaded
PORT = 5500  # keep this the same: the browser stores highlights per address

save_lock = threading.Lock()


def safe_name(name):
    """Turn an uploaded file's name into one that is safe to save on Windows."""
    name = re.split(r"[\\/]", name)[-1]                    # no folders
    name = re.sub(r'[<>:"|?*\x00-\x1f]', "", name)
    stem = re.sub(r"\.pdf$", "", name, flags=re.I).strip(" .")[:150].strip(" .")
    if re.fullmatch(r"con|prn|aux|nul|com\d|lpt\d", stem.split(".")[0], re.I):
        stem = "Book " + stem
    return (stem or "Untitled book") + ".pdf"


def pdf_ids():
    private = [f.name for f in BOOKS.glob("*") if f.suffix.lower() == ".pdf" and not f.name.startswith(".")]
    free = ["free/" + f.name for f in FREE.glob("*") if f.suffix.lower() == ".pdf"]
    return sorted(private) + sorted(free)


def make_title(book_id):
    title = re.sub(r"\.pdf$", "", book_id.split("/")[-1], flags=re.I).replace("_", " ").strip()
    if " " not in title:
        title = title.replace("-", " ")
    return re.sub(r"\s+", " ", title)


def update_shared_list():
    """Keep books.json in step with the free folder, without undoing your own edits.
    Books in the private folder are never written there, because the file goes online."""
    try:
        old = {b["id"]: b for b in json.loads(SHARED_LIST.read_text("utf-8"))}
    except FileNotFoundError:
        old = {}
    except (ValueError, KeyError, TypeError):
        print("frontend/books.json has a typing mistake, so it was left alone.")
        return {}
    new = [old.get(i) or {"id": i, "title": make_title(i), "show": True} for i in pdf_ids() if i.startswith("free/")]
    if new != list(old.values()) or not SHARED_LIST.exists():
        rows = ",\n".join("  " + json.dumps(b, ensure_ascii=False) for b in new)
        SHARED_LIST.write_text(f"[\n{rows}\n]\n" if rows else "[]\n", "utf-8")
    return {b["id"]: b.get("title") or make_title(b["id"]) for b in new}


class Handler(SimpleHTTPRequestHandler):
    # Set the types ourselves, because some Windows PCs report .js wrongly
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html", ".css": "text/css",
        ".js": "text/javascript", ".mjs": "text/javascript",
        ".pdf": "application/pdf", ".wasm": "application/wasm",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FRONTEND), **kwargs)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == "/api/books":
            return self.send_book_list()
        super().do_GET()

    def do_POST(self):
        url = urlsplit(self.path)
        # The extra header stops other websites from adding files behind your back
        if url.path != "/api/books" or self.headers.get("X-Library") != "upload":
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", 0))
        except ValueError:
            size = 0
        if not 0 < size <= MAX_MB * 1024 * 1024:
            return self.send_json({"error": f"it must be smaller than {MAX_MB} MB"}, 413)

        name = safe_name(parse_qs(url.query).get("name", [""])[0])
        # Save under a temporary name, so a broken upload never reaches the shelf
        temp = BOOKS / f".upload-{uuid.uuid4().hex}"
        try:
            start, left = b"", size
            with open(temp, "wb") as f:
                while left:
                    chunk = self.rfile.read(min(left, 1024 * 1024))
                    if not chunk:
                        return  # the upload was cancelled
                    if len(start) < 1024:
                        start += chunk[:1024]
                    f.write(chunk)
                    left -= len(chunk)
            if b"%PDF-" not in start[:1024]:
                return self.send_json({"error": "it isn't a real PDF"}, 415)
            with save_lock:
                if (BOOKS / name).exists():
                    return self.send_json({"error": "a book with that name is already here"}, 409)
                temp.rename(BOOKS / name)
                update_shared_list()
            self.send_json({"id": name}, 201)
        except OSError:
            self.send_json({"error": "it couldn't be saved in the books folder"}, 500)
        finally:
            temp.unlink(missing_ok=True)

    def do_DELETE(self):
        url = urlsplit(self.path)
        book_id = parse_qs(url.query).get("name", [""])[0]
        if url.path != "/api/books" or self.headers.get("X-Library") != "delete" or book_id not in pdf_ids():
            return self.send_json({"error": "that book isn't in the library"}, 404)
        source = FREE / book_id[5:] if book_id.startswith("free/") else BOOKS / book_id
        try:
            # Moved, not erased, so a mistake can be undone
            DELETED.mkdir(exist_ok=True)
            target, n = DELETED / source.name, 2
            while target.exists():
                target, n = DELETED / f"{source.stem} ({n}).pdf", n + 1
            source.rename(target)
            update_shared_list()
            self.send_json({"ok": True})
        except OSError:
            self.send_json({"error": "the file is open in another program"}, 500)

    def send_book_list(self):
        files = sorted(f.name for f in BOOKS.iterdir()
                       if f.is_file() and not f.name.startswith("."))
        self.send_json({
            "books": pdf_ids(),
            "titles": {**{i: make_title(i) for i in pdf_ids()}, **update_shared_list()},
            "skipped": [n for n in files if not n.lower().endswith(".pdf")],
        })

    def send_json(self, data, status=200):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def translate_path(self, path):
        clean = unquote(urlsplit(path).path)
        if clean.startswith("/books/"):
            # .name keeps only the file name, so nothing outside books/ is reachable
            return str(BOOKS / Path(clean).name)
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    allow_reuse_address = os.name != "nt"


if __name__ == "__main__":
    BOOKS.mkdir(exist_ok=True)
    FREE.mkdir(exist_ok=True)
    update_shared_list()
    url = f"http://127.0.0.1:{PORT}"
    try:
        server = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        raise SystemExit(f"Port {PORT} is busy. Your library may already be running: open {url}")
    print(f"Your library is open at {url}")
    print("Keep this terminal open while you read. Press Ctrl + C to stop.")
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nLibrary closed.")
