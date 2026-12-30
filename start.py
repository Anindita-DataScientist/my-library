"""Starts your library. Run:  python start.py   Stop: Ctrl + C"""
import ctypes
import json
import os
import re
import threading
import time
import uuid
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"
BOOKS = ROOT / "books"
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


class FileOperation(ctypes.Structure):
    """The form Windows wants filled in to move a file to the Recycle Bin."""
    _fields_ = [
        ("hwnd", ctypes.c_void_p), ("wFunc", ctypes.c_uint),
        ("pFrom", ctypes.c_wchar_p), ("pTo", ctypes.c_wchar_p),
        ("fFlags", ctypes.c_ushort), ("fAnyOperationsAborted", ctypes.c_int),
        ("hNameMappings", ctypes.c_void_p), ("lpszProgressTitle", ctypes.c_wchar_p),
    ]


def recycle(path):
    """Move a file to the Recycle Bin (other systems: delete it)."""
    if os.name != "nt":
        return path.unlink()
    # 3 = delete; flags = allow undo, no confirmation, silent, no error window
    job = FileOperation(wFunc=3, pFrom=str(path) + "\0", fFlags=0x40 | 0x10 | 0x4 | 0x400)
    for _ in range(5):  # the file can stay busy for a moment after its cover was shown
        ctypes.windll.shell32.SHFileOperationW(ctypes.byref(job))
        if not path.exists():
            return
        time.sleep(0.3)
    raise OSError("the file is in use")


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
            self.send_json({"id": name}, 201)
        except OSError:
            self.send_json({"error": "it couldn't be saved in the books folder"}, 500)
        finally:
            temp.unlink(missing_ok=True)

    def do_DELETE(self):
        url = urlsplit(self.path)
        # The extra header stops other websites from deleting files behind your back
        if url.path != "/api/books" or self.headers.get("X-Library") != "delete":
            return self.send_error(403)
        name = parse_qs(url.query).get("name", [""])[0]
        try:
            with save_lock:
                # Only a PDF that is really on the shelf can be deleted
                book = next((f for f in BOOKS.iterdir() if f.name == name and f.is_file()
                             and not name.startswith(".") and name.lower().endswith(".pdf")), None)
                if not book:
                    return self.send_json({"error": "it isn't in the books folder"}, 404)
                recycle(book)
            self.send_json({"id": name})
        except OSError:
            self.send_json({"error": "the file is in use. Close it in other programs and try again"}, 500)

    def send_book_list(self):
        files = sorted(f.name for f in BOOKS.iterdir()
                       if f.is_file() and not f.name.startswith("."))
        self.send_json({
            "books": [n for n in files if n.lower().endswith(".pdf")],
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