import * as pdfjs from "./lib/pdfjs/pdf.min.mjs";
import { initRoom, pageSound } from "./room.js";
import * as tts from "./voice.js";

const LIB = new URL("./lib/pdfjs/", import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = LIB + "pdf.worker.min.mjs";

const $ = (id) => document.getElementById(id);
const COLORS = ["#ffe04d", "#9be37f", "#8fd0ff", "#ffa6c9", "#e0402f"];
const SPINES = ["#2f6f73", "#a33f4f", "#3f5a94", "#8a6420", "#5c4a8f", "#3f7350"];

/* ============================================================
   1. SAVING  (IndexedDB: a small database inside the browser)
   "books" has one record per book: { id, status, page, total, lastRead, marks }
   "files" has the PDFs a visitor adds online, which stay in their own browser
   ============================================================ */
const db = await new Promise((ok, fail) => {
  const req = indexedDB.open("my-library", 2);
  req.onupgradeneeded = () => {
    for (const name of ["books", "files"])
      if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: "id" });
  };
  req.onblocked = () => ($("roomNote").textContent = "Please close your other library tabs, then refresh.");
  req.onsuccess = () => {
    req.result.onversionchange = () => req.result.close();
    ok(req.result);
  };
  req.onerror = () => fail(req.error);
});
function dbRun(mode, action, store = "books") {
  return new Promise((ok, fail) => {
    const tx = db.transaction(store, mode);
    const req = action(tx.objectStore(store));
    tx.commit?.(); // write right away, even if the tab is closed next
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = tx.onabort = () => fail(tx.error);
  });
}
async function save(record) {
  try {
    await dbRun("readwrite", (s) => s.put(record));
    $("saveNote").textContent = "Saved";
  } catch {
    $("saveNote").textContent = "Not saved! Your browser storage may be full or blocked.";
  }
}
navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear it

/* ============================================================
   2. THE ROOM
   ============================================================ */
initRoom();
let books = [];
const arriving = new Set(); // books that should drop onto the shelf

// On your PC, start.py gives us the books folder. Online (GitHub Pages) there is no server:
// visitors see the titles in books.json, open the free books, and add their own PDFs.
const LOCAL = ["127.0.0.1", "localhost"].includes(location.hostname);
let titles = {};
let ownFiles = new Set(); // ids of PDFs kept in this browser

const titleOf = (id) => titles[id] || id.replace(/^free\//, "").replace(/\.pdf$/i, "").replace(/_+/g, " ").trim();
const isLocked = (id) => !LOCAL && !ownFiles.has(id) && !id.startsWith("free/");

async function getList() {
  if (LOCAL) {
    const res = await fetch("/api/books");
    if (!res.ok) throw new Error();
    return res.json();
  }
  const res = await fetch("books.json", { cache: "no-cache" });
  const shared = res.ok ? (await res.json()).filter((b) => b.show !== false) : [];
  ownFiles = new Set(await dbRun("readonly", (s) => s.getAllKeys(), "files"));
  return {
    books: [...new Set([...shared.map((b) => b.id), ...ownFiles])],
    titles: Object.fromEntries(shared.map((b) => [b.id, b.title])),
    skipped: [],
  };
}
const hash = (s) => [...s].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7);
const spineColor = (id) => SPINES[hash(id) % SPINES.length];

const newBook = (id) => ({ id, status: "not_started", page: 1, total: 0, lastRead: 0, marks: {} });

async function loadRoom() {
  let list;
  try {
    list = await getList();
    titles = list.titles || {};
  } catch {
    $("roomNote").textContent = LOCAL
      ? "Can't read the books folder. Start the library with: python start.py"
      : "The book list couldn't be loaded. Please refresh the page.";
    return;
  }
  const saved = new Map((await dbRun("readonly", (s) => s.getAll())).map((r) => [r.id, r]));
  books = list.books.map((id) => saved.get(id) || newBook(id));
  $("roomNote").textContent = !list.books.length
    ? "Your shelf is empty. Click Add book to choose a PDF."
    : list.skipped.length ? `Only PDF books work for now. Skipped: ${list.skipped.join(", ")}` : "";
  drawRoom();
}

function drawRoom() {
  const emptyText = { reading: "Pick a book to begin.", not_started: "Add a book, or drag a PDF in here.", finished: "Books you finish will rest here." };
  for (const status of Object.keys(emptyText)) {
    const row = $("row-" + status);
    row.replaceChildren();
    const mine = books.filter((b) => b.status === status);
    for (const b of mine) {
      const el = document.createElement("button");
      el.className = "spine";
      el.textContent = el.dataset.tip = titleOf(b.id);
      if (arriving.has(b.id)) el.classList.add("arrive");
      el.style.background = spineColor(b.id);
      el.style.height = 90 + (hash(b.id) % 5) * 4 + "px";
      el.onclick = () => openCard(b);
      row.append(el);
    }
    if (!mine.length) {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = emptyText[status];
      row.append(p);
    }
    if (status === "not_started") {
      const add = document.createElement("button");
      add.className = "addSpine";
      add.textContent = "+";
      add.dataset.tip = "Add a book";
      add.setAttribute("aria-label", "Add a book");
      add.onclick = () => $("addFile").click();
      row.append(add);
    }
    row.insertAdjacentHTML("beforeend", DECOR[status]);
  }
  const current = books.filter((b) => b.status === "reading").sort((a, b) => b.lastRead - a.lastRead)[0];
  $("deskBook").hidden = !current;
  if (current) {
    const label = document.createElement("span");
    label.textContent = titleOf(current.id);
    $("deskBook").replaceChildren(label);
    $("deskBook").dataset.tip = `Continue from page ${current.page}`;
    $("deskBook").style.backgroundColor = spineColor(current.id);
    $("deskBook").onclick = () => openCard(current);
  }
  arriving.clear();
  pinQuote();
}
/* A sentence you highlighted, pinned to the wall */
let quoteAt = -1;
function pinQuote() {
  const lines = books.flatMap((b) => Object.entries(b.marks).flatMap(([n, list]) =>
    list.filter((m) => m.text).map((m) => ({ b, n, text: m.text }))));
  const [q, small] = $("wallNote").children;
  if (!lines.length) {
    q.textContent = "Sentences you highlight will be pinned here.";
    small.textContent = "";
    return;
  }
  quoteAt = quoteAt < 0 ? Math.floor(Math.random() * lines.length) : (quoteAt + 1) % lines.length;
  const line = lines[quoteAt];
  q.textContent = line.text;
  small.textContent = `${titleOf(line.b.id)}, page ${line.n}`;
}
$("wallNote").onclick = pinQuote;

/* Little labels that appear when you point at something */
function showTip(e) {
  const el = e.target.closest?.("[data-tip]");
  $("tip").hidden = !el;
  if (!el) return;
  const stage = $("roomStage").getBoundingClientRect(), k = stage.width / 1600, r = el.getBoundingClientRect();
  $("tip").textContent = el.dataset.tip;
  $("tip").style.left = Math.max(120, (r.left + r.width / 2 - stage.left) / k) + "px";
  $("tip").style.top = (r.top - stage.top) / k - (el.id === "deskBook" ? 34 : 8) + "px";
}
$("roomStage").addEventListener("pointerover", showTip);
$("roomStage").addEventListener("focusin", showTip);
$("roomStage").addEventListener("pointerleave", () => ($("tip").hidden = true));

const DECOR = {
  reading: `<svg class="decor" viewBox="0 0 58 80" aria-hidden="true"><path d="M28 52Q6 34 12 8Q30 26 30 52M30 52Q32 22 50 14Q50 40 32 54" fill="#5f8f6b"/><path d="M14 50H46L41 80H19Z" fill="#f3d9c4"/></svg>`,
  not_started: `<svg class="decor" viewBox="0 0 58 80" aria-hidden="true"><circle cx="29" cy="38" r="22" fill="#3f7f96"/><path d="M18 26q12-8 16 4t-10 10zM34 44q12-4 10 6t-12 4z" fill="#9dc48a"/><path d="M29 60V72M14 78H44" stroke="#f0b35b" stroke-width="5" stroke-linecap="round"/></svg>`,
  finished: `<svg class="decor" viewBox="0 0 58 80" aria-hidden="true"><path d="M15 26H43V42Q43 58 29 58T15 42Z" fill="#f0b35b"/><path d="M15 31H7Q7 45 17 46M43 31H51Q51 45 41 46" stroke="#f0b35b" stroke-width="4" fill="none"/><path d="M26 56H32V70H26ZM17 70H41V80H17Z" fill="#c98a3a"/></svg>`,
};

/* ---------- Adding books: the file is sent to start.py, which saves it in books/ ---------- */
const MAX_MB = 300; // keep the same as in start.py
let uploading = false;

// Finds the shelf book a file belongs to, even if the copy was renamed a little, like "Book (1).pdf"
const plainName = (name) => name.replace(/^free\//, "").replace(/\.pdf$/i, "").replace(/\s*\(\d+\)$/, "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
const shelfId = (name) => books.find((b) => b.id === name)?.id
  || (plainName(name) && books.find((b) => isLocked(b.id) && plainName(b.id) === plainName(name))?.id);

async function keepInBrowser(file, id = file.name) {
  if (!(await file.slice(0, 1024).text()).includes("%PDF-")) throw new Error("it isn't a real PDF");
  if (ownFiles.has(id)) throw new Error("a book with that name is already here");
  try {
    await dbRun("readwrite", (s) => s.put({ id, file }), "files");
  } catch { throw new Error("this browser has no room left for it"); }
  ownFiles.add(id);
  return id;
}
function sendBook(file, onProgress) {
  if (!LOCAL) return keepInBrowser(file, shelfId(file.name) || file.name);
  return new Promise((ok, fail) => {
    const req = new XMLHttpRequest(); // unlike fetch, this can report progress
    req.open("POST", "/api/books?name=" + encodeURIComponent(file.name));
    req.setRequestHeader("X-Library", "upload");
    req.upload.onprogress = (e) => onProgress(Math.round((e.loaded / e.total) * 100));
    req.onload = () => {
      let answer = {};
      try { answer = JSON.parse(req.responseText); } catch { /* not our server */ }
      if (req.status === 201) ok(answer.id);
      else fail(new Error(answer.error || "the library needs a restart: press Ctrl + C, then run python start.py"));
    };
    req.onerror = () => fail(new Error("the library isn't running. Start it with: python start.py"));
    req.send(file);
  });
}
async function addBooks(files) {
  if (!files.length) return;
  const note = $("roomNote");
  if (uploading) { note.textContent = "Please wait for the current upload to finish."; return; }
  uploading = true;
  const added = [], problems = [];
  for (const file of files) {
    try {
      if (!/\.pdf$/i.test(file.name)) throw new Error("only PDF books work for now");
      if (file.size > MAX_MB * 1024 * 1024) throw new Error(`it must be smaller than ${MAX_MB} MB`);
      note.textContent = `Adding ${titleOf(file.name)}…`;
      const id = await sendBook(file, (p) => (note.textContent = `Adding ${titleOf(file.name)}… ${p}%`));
      if (!books.some((b) => b.id === id)) books.push(newBook(id));
      arriving.add(id);
      added.push(titleOf(id));
      if (!book) drawRoom();
    } catch (err) {
      problems.push(`${file.name} wasn't added: ${err.message}.`);
    }
  }
  uploading = false;
  const good = added.length === 1 ? `${added[0]} is on your shelf.` : added.length ? `${added.length} books are on your shelf.` : "";
  const where = good && !LOCAL ? "Saved in this browser only, nobody else can open it." : "";
  const text = (note.textContent = [good, where, ...problems].filter(Boolean).join(" "));
  if (!problems.length) setTimeout(() => { if (note.textContent === text) note.textContent = ""; }, 5000);
}
$("addBtn").onclick = () => $("addFile").click();
$("addFile").onchange = (e) => { const files = [...e.target.files]; e.target.value = ""; addBooks(files); };

const hasFiles = (e) => e.dataTransfer?.types.includes("Files");
addEventListener("dragover", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault(); // otherwise the browser would leave the library and open the PDF
  $("dropHint").hidden = !!book;
});
addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("dropHint").hidden = true; });
addEventListener("drop", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  $("dropHint").hidden = true;
  if (!book) addBooks([...e.dataTransfer.files]);
});

/* ---------- PDF files ---------- */
let openPdf = null; // { id, promise }
function getPdf(id) {
  if (openPdf?.id === id) return openPdf.promise;
  openPdf?.promise.then((p) => p.loadingTask.destroy()).catch(() => {});
  const promise = (async () => pdfjs.getDocument({
    ...(ownFiles.has(id)
      ? { data: await (await dbRun("readonly", (s) => s.get(id), "files")).file.arrayBuffer() }
      : { url: id.startsWith("free/") ? "free/" + encodeURIComponent(id.slice(5)) : "/books/" + encodeURIComponent(id) }),
    cMapUrl: LIB + "cmaps/", cMapPacked: true,
    standardFontDataUrl: LIB + "standard_fonts/", wasmUrl: LIB + "wasm/",
  }).promise)();
  openPdf = { id, promise };
  promise.catch(() => { if (openPdf?.promise === promise) openPdf = null; });
  return promise;
}

/* ---------- The card for a selected book ---------- */
let cardBook = null;
async function openCard(b) {
  cardBook = b;
  $("cardTitle").textContent = titleOf(b.id);
  $("cardInfo").textContent = "Opening…";
  $("cardBar").style.width = "0";
  $("cardRead").disabled = $("cardListen").disabled = true;
  $("cardListen").hidden = isLocked(b.id) || !tts.canSpeak;
  $("cardRead").textContent = b.status === "finished" ? "Read again"
    : b.status === "reading" ? `Continue from page ${b.page}` : "Start reading";
  $("cardMarks").hidden = !Object.values(b.marks).some((m) => m.length);
  const cover = $("cardCover");
  cover.width = 380; cover.height = 540;
  $("cardDelete").hidden = !LOCAL && !ownFiles.has(b.id);
  if (!$("card").open) $("card").showModal();
  if (isLocked(b.id)) {
    const c = cover.getContext("2d");
    c.fillStyle = spineColor(b.id);
    c.fillRect(0, 0, 380, 540);
    c.fillStyle = "#ffffff55";
    c.fillRect(24, 0, 4, 540);
    $("cardInfo").textContent = "To read here, choose this book's PDF from your computer. You can select all your books at once. You only do this once: they stay in this browser and are never uploaded.";
    $("cardRead").textContent = "Choose my PDFs";
    $("cardRead").disabled = false;
    return;
  }
  try {
    const pdf = await getPdf(b.id);
    if (cardBook !== b) return;
    b.total = pdf.numPages;
    const done = b.status === "finished" ? 100 : b.status === "reading" ? Math.round((b.page / b.total) * 100) : 0;
    $("cardInfo").textContent = `${b.total} pages, ${done}% read`;
    $("cardBar").style.width = done + "%";
    $("cardRead").disabled = $("cardListen").disabled = false;
    const page = await pdf.getPage(1);
    const vp = page.getViewport({ scale: 380 / page.getViewport({ scale: 1 }).width });
    const temp = document.createElement("canvas");
    temp.width = 380; temp.height = Math.round(vp.height);
    await page.render({ canvas: temp, viewport: vp }).promise;
    if (cardBook !== b) return;
    cover.height = temp.height;
    cover.getContext("2d").drawImage(temp, 0, 0);
  } catch (err) {
    if (cardBook !== b) return;
    $("cardInfo").textContent = err?.name === "PasswordException"
      ? "This PDF is locked with a password, so it can't be opened."
      : "This file couldn't be opened. It may be damaged.";
  }
}
$("cardClose").onclick = () => $("card").close();
$("cardListen").onclick = async () => {
  tts.unlock();
  await startReading();
  startVoice();
};
$("cardRead").onclick = () => startReading();
async function startReading() {
  const b = cardBook;
  if (isLocked(b.id)) { $("copyFile").click(); return; }
  const cover = document.createElement("img"), box = document.createElement("div"), scene = document.createElement("div");
  cover.src = $("cardCover").toDataURL();
  cover.alt = "";
  scene.id = "opening";
  box.append(cover);
  scene.append(box);
  $("card").close();
  document.body.append(scene); // the cover swings open while the reader gets ready
  pageSound();
  const wait = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1100;
  try {
    await Promise.all([openReader(b, b.status === "finished" ? 1 : b.page), new Promise((ok) => setTimeout(ok, wait))]);
  } finally { scene.remove(); }
}
$("copyFile").onchange = async (e) => {
  const files = [...e.target.files], b = cardBook, problems = [];
  e.target.value = "";
  if (!files.length) return;
  $("cardRead").disabled = true;
  $("cardInfo").textContent = "Adding…";
  let added = 0;
  for (const file of files) {
    // one file that matches no title is taken as the copy of the book on this card
    const id = shelfId(file.name) || (files.length === 1 ? b.id : file.name);
    if (ownFiles.has(id)) continue;
    try { await keepInBrowser(file, id); added++; }
    catch (err) { problems.push(`${file.name} wasn't added: ${err.message}.`); }
  }
  await loadRoom();
  const text = [added === 1 ? "1 book is ready to read in this browser." : added ? `${added} books are ready to read in this browser.` : "", ...problems].filter(Boolean).join(" ");
  $("roomNote").textContent = text;
  if (!problems.length) setTimeout(() => { if ($("roomNote").textContent === text) $("roomNote").textContent = ""; }, 5000);
  if (!$("card").open || cardBook !== b) return;
  await openCard(books.find((x) => x.id === b.id) || b);
  if (isLocked(b.id)) $("cardInfo").textContent = problems.join(" ") || "None of those files matched this book. Choose its PDF to read it here.";
};
$("cardDelete").onclick = async () => {
  const id = cardBook.id, title = titleOf(id);
  if (!confirm(LOCAL
    ? `Delete "${title}" from your library? The file moves to books/deleted, and your highlights are kept.`
    : `Remove "${title}" from this browser? Your highlights are kept.`)) return;
  try {
    if (openPdf?.id === id) { // let go of the file first
      const old = openPdf.promise;
      openPdf = null;
      await old.then((p) => p.loadingTask.destroy()).catch(() => {});
    }
    if (LOCAL) {
      const res = await fetch("/api/books?name=" + encodeURIComponent(id), { method: "DELETE", headers: { "X-Library": "delete" } });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "restart the library and try again");
    } else await dbRun("readwrite", (s) => s.delete(id), "files");
  } catch (err) {
    $("cardInfo").textContent = `The book wasn't deleted: ${err.message}.`;
    return;
  }
  $("card").close();
  await loadRoom();
  $("roomNote").textContent = `${title} was removed.`;
};
$("cardMarks").onclick = () => showMarks(cardBook);

/* ============================================================
   3. THE READER
   ============================================================ */
let book = null, pdf = null;
let current = 1;          // the page (or left page of the pair) you are on
let twoPages = true;      // two pages on wide screens, one on narrow
let ratio = 1.4;          // page height / width
let zoom = 1;
let pageW = 0, pageH = 0;
let pages = new Map();    // page number -> { el, svg, words }
let undoList = [];

async function openReader(b, page) {
  pdf = await getPdf(b.id);
  book = b;
  b.total = pdf.numPages;
  if (b.status === "not_started") b.status = "reading";
  b.lastRead = Date.now();
  undoList = []; zoom = 1;
  const first = (await pdf.getPage(Math.min(2, b.total))).getViewport({ scale: 1 });
  ratio = first.height / first.width;
  $("readTitle").textContent = titleOf(b.id);
  $("room").hidden = true;
  $("reader").hidden = false;
  setTool("read");
  current = page;
  layout();
  save(b);
}

/* In a real book, page 1 is alone on the right, then 2-3, 4-5, ... */
const spreadOf = (n) => (twoPages ? (n % 2 ? n - 1 : n) : n);   // left page number
const shown = (s) => (twoPages ? [s, s + 1] : [s]).filter((n) => n >= 1 && n <= book.total);
const nextOf = (s) => { const n = s + (twoPages ? 2 : 1); return n <= book.total ? n : null; };
const prevOf = (s) => { const n = s - (twoPages ? 2 : 1); return n >= (twoPages ? 0 : 1) ? n : null; };

function layout() {
  if (!book) return;
  stopTurn();
  const keep = Math.max(1, current);
  const pad = parseFloat(getComputedStyle($("stage")).paddingLeft) * 2;
  const w = $("stage").clientWidth - pad, h = $("stage").clientHeight - pad;
  const sideways = innerHeight <= 500 && w > h; // a phone held sideways: one big page that you scroll
  twoPages = !sideways && w > h * 1.05 && w > 760;
  const fit = sideways ? Math.min(w, 680) : Math.min(h / ratio, twoPages ? w / 2 : w);
  pageW = Math.floor(fit * zoom);
  pageH = Math.floor(pageW * ratio);
  $("book").style.width = pageW * (twoPages ? 2 : 1) + "px";
  $("book").style.height = pageH + "px";
  pages.clear();
  current = spreadOf(keep);
  showSpread();
}

function makePage(n) {
  if (pages.has(n)) return pages.get(n);
  const el = document.createElement("div");
  el.className = "page" + (twoPages ? (n % 2 ? " right" : " left") : "");
  el.dataset.page = n;
  const canvas = document.createElement("canvas");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 1000 ${1000 * ratio}`);
  svg.setAttribute("preserveAspectRatio", "none");
  const spoken = svg.cloneNode(); // the sentence being read aloud
  el.append(canvas, spoken, svg);
  const p = { n, el, svg, spoken, words: [] };
  pages.set(n, p);
  drawMarks(p);
  if (voice.on && n === voice.page) drawSpoken();
  const doc = pdf;
  (async () => {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vp = page.getViewport({ scale: (pageW * dpr) / base.width });
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    p.words = readWords(await page.getTextContent(), base);
    await page.render({ canvas, viewport: vp }).promise;
  })().catch((err) => { if (doc === pdf) console.error("Page " + n, err); });
  return p;
}

function slot(side, n) {
  const d = document.createElement("div");
  d.className = "slot";
  d.style.width = pageW + "px";
  d.style.left = side === "right" && twoPages ? pageW + "px" : "0";
  if (n >= 1 && n <= book.total) d.append(makePage(n).el);
  return d;
}

function showSpread() {
  $("book").replaceChildren(...(twoPages
    ? [slot("left", current), slot("right", current + 1)] : [slot("left", current)]));
  // prepare the neighbours so turning is instant, and forget far pages
  const near = [current, nextOf(current), prevOf(current)].filter((s) => s !== null).flatMap(shown);
  near.forEach(makePage);
  for (const n of pages.keys()) if (!near.includes(n)) pages.delete(n);

  const now = shown(current);
  $("pageLabel").textContent = `Page ${now.join("–")} of ${book.total}`;
  $("prevBtn").disabled = prevOf(current) === null;
  $("nextBtn").disabled = nextOf(current) === null;
  $("finishBtn").hidden = nextOf(current) !== null || book.status === "finished";
  syncVoice();
}

/* ---------- Page turning ---------- */
let turn = null; // { dir, target, leaf, t, frame }

function startTurn(dir) {
  const target = dir > 0 ? nextOf(current) : prevOf(current);
  if (target === null) return false;
  const leaf = document.createElement("div");
  leaf.className = "leaf";
  leaf.style.width = pageW + "px";
  leaf.style.left = twoPages ? pageW + "px" : "0";
  leaf.style.transformOrigin = "left center";
  const front = document.createElement("div"), back = document.createElement("div");
  front.className = "face"; back.className = "face back";
  leaf.append(front, back);
  const [from, to] = dir > 0 ? [current, target] : [target, current];
  let under;
  if (twoPages) {
    under = [slot("left", from), slot("right", to + 1)];
    if (from + 1 <= book.total) front.append(makePage(from + 1).el);
    if (to <= book.total) back.append(makePage(to).el);
  } else {
    under = [slot("left", to)];
    front.append(makePage(from).el);
  }
  $("book").replaceChildren(...under, leaf);
  turn = { dir, target, leaf, t: 0, frame: 0 };
  setTurn(0);
  return true;
}
function setTurn(t) {
  turn.t = t;
  const angle = turn.dir > 0 ? -180 * t : -180 * (1 - t);
  turn.leaf.style.transform = `rotateY(${angle}deg)`;
}
function finishTurn(commit) {
  const begin = turn.t, end = commit ? 1 : 0, t0 = performance.now();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ms = calm ? 1 : 520 * Math.abs(end - begin) + 60;
  const step = (now) => {
    const k = Math.min(1, Math.max(0, (now - t0) / ms));
    setTurn(begin + (end - begin) * (1 - (1 - k) ** 3));
    if (k < 1) { turn.frame = requestAnimationFrame(step); return; }
    settle(commit);
  };
  if (commit) pageSound();
  turn.settling = true;
  turn.commit = commit;
  turn.frame = requestAnimationFrame(step);
}
function settle(commit) {
  if (commit) {
    current = turn.target;
    if (!twoPages) $("stage").scrollTop = 0;
    book.page = Math.max(1, current);
    book.lastRead = Date.now();
    save(book);
  }
  turn = null;
  showSpread();
}
function stopTurn() {
  if (!turn) return;
  cancelAnimationFrame(turn.frame);
  settle(!!turn.commit);
}
function go(dir) {
  endDrag();
  stopTurn();
  if (startTurn(dir)) finishTurn(true);
}
function jumpTo(n) { stopTurn(); current = spreadOf(n); book.page = n; showSpread(); save(book); }

/* ============================================================
   4. HIGHLIGHTS AND DRAWINGS
   Every position is a fraction of the page (0 to 1), never pixels,
   so marks stay on the same words at any screen size.
   ============================================================ */
let tool = "read", color = COLORS[0];
const pencilWidth = 3;

/* Find where each word sits on the page */
function readWords(content, vp) {
  const ctx = (readWords.ctx ||= document.createElement("canvas").getContext("2d"));
  const words = [];
  for (const item of content.items) {
    if (!item.str?.trim()) continue;
    const m = pdfjs.Util.transform(vp.transform, item.transform);
    if (Math.abs(m[1]) > Math.abs(m[0]) * 0.1) continue; // skip sideways text
    const size = Math.hypot(m[2], m[3]);
    ctx.font = `100px ${content.styles[item.fontName]?.fontFamily || "serif"}`;
    const full = ctx.measureText(item.str).width || 1;
    for (const hit of item.str.matchAll(/\S+/g)) {
      const a = ctx.measureText(item.str.slice(0, hit.index)).width / full;
      const b = ctx.measureText(item.str.slice(0, hit.index + hit[0].length)).width / full;
      words.push({
        text: hit[0],
        x: (m[4] + a * item.width) / vp.width, w: ((b - a) * item.width) / vp.width,
        y: (m[5] - size * 0.88) / vp.height, h: (size * 1.14) / vp.height,
      });
    }
  }
  return words;
}
function nearestWord(words, pt) {
  let best = -1, bestD = Infinity;
  words.forEach((w, i) => {
    const dx = Math.max(w.x - pt.x, 0, pt.x - w.x - w.w);
    const dy = Math.max(w.y - pt.y, 0, pt.y - w.y - w.h) * ratio;
    const d = dx + dy * 6; // prefer the same line
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
function highlightBetween(p, a, b) {
  const picked = p.words.slice(Math.min(a, b), Math.max(a, b) + 1);
  const areas = [];
  let text = "";
  for (const w of picked) {
    const last = areas.at(-1);
    const sameLine = last && Math.abs(w.y - last.y) < last.h * 0.5 && w.x >= last.x;
    const touching = sameLine && w.x - (last.x + last.w) < last.h * ratio * 0.08;
    text += (text && !touching ? " " : "") + w.text;
    if (sameLine) last.w = Math.max(last.w, w.x + w.w - last.x);
    else areas.push({ x: w.x, y: w.y, w: w.w, h: w.h });
  }
  return { type: "highlight", color, text, areas };
}

function markToSvg(mark) {
  const NS = "http://www.w3.org/2000/svg", H = 1000 * ratio;
  if (mark.type === "highlight") {
    const g = document.createElementNS(NS, "g");
    for (const a of mark.areas) {
      const r = document.createElementNS(NS, "rect");
      for (const [k, v] of Object.entries({ x: a.x * 1000 - 2, y: a.y * H, width: a.w * 1000 + 4, height: a.h * H, rx: 3, fill: mark.color })) r.setAttribute(k, v);
      g.append(r);
    }
    return g;
  }
  const line = document.createElementNS(NS, "polyline");
  const pts = mark.points.length > 1 ? mark.points : [mark.points[0], mark.points[0]];
  for (const [k, v] of Object.entries({
    points: pts.map((q) => `${(q.x * 1000).toFixed(1)},${(q.y * H).toFixed(1)}`).join(" "),
    fill: "none", stroke: mark.color, "stroke-width": mark.width, "stroke-linecap": "round", "stroke-linejoin": "round",
  })) line.setAttribute(k, v);
  return line;
}
const marksOn = (n) => (book.marks[n] ||= []);
function drawMarks(p, extra) {
  p.svg.replaceChildren(...[...(book.marks[p.n] || []), ...(extra ? [extra] : [])].map(markToSvg));
}
function change(n, before) { // remember the old list for Undo, then save
  undoList.push({ n, before });
  if (pages.has(n)) drawMarks(pages.get(n));
  save(book);
}
function undo() {
  const last = undoList.pop();
  if (!last) return;
  book.marks[last.n] = last.before;
  if (pages.has(last.n)) drawMarks(pages.get(last.n));
  else jumpTo(last.n);
  save(book);
}
function hits(mark, pt) {
  if (mark.type === "highlight")
    return mark.areas.some((a) => pt.x >= a.x && pt.x <= a.x + a.w && pt.y >= a.y && pt.y <= a.y + a.h);
  const reach = 0.008 + mark.width / 2000;
  const q = mark.points;
  return q.some((b, i) => {
    const a = q[Math.max(0, i - 1)];
    const dx = b.x - a.x, dy = (b.y - a.y) * ratio, px = pt.x - a.x, py = (pt.y - a.y) * ratio;
    const k = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - k * dx, py - k * dy) < reach;
  });
}

/* ---------- Mouse, pen and finger ---------- */
let drag = null;
const pointOn = (p, e) => {
  const r = p.el.getBoundingClientRect();
  const clamp = (v) => Math.max(0, Math.min(1, v));
  return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
};
function endDrag() {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.p) drawMarks(d.p);
}

$("stage").addEventListener("pointerdown", (e) => {
  if (drag || e.button !== 0) return;
  const box = $("stage").getBoundingClientRect(); // leave the scrollbars alone
  if (e.clientX > box.left + $("stage").clientWidth || e.clientY > box.top + $("stage").clientHeight) return;
  if (tool === "read") {
    stopTurn();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp };
  } else {
    stopTurn();
    const el = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList?.contains("page"));
    if (!el) return;
    const p = pages.get(+el.dataset.page), pt = pointOn(p, e);
    drag = { id: e.pointerId, p, before: [...marksOn(p.n)] };
    // A scanned page has no words, so the highlighter becomes a wide marker
    if (tool === "highlight" && p.words.length) drag.word = nearestWord(p.words, pt);
    else if (tool !== "eraser") drag.mark = {
      type: tool === "pencil" ? "pencil" : "marker", color, points: [pt], width: tool === "pencil" ? pencilWidth : 22,
    };
    if (tool === "eraser") erase(pt);
    if (tool === "pencil") drawMarks(p, drag.mark);
  }
  $("stage").setPointerCapture(e.pointerId);
});

function erase(pt) {
  const { p } = drag, list = marksOn(p.n), left = list.filter((m) => !hits(m, pt));
  if (left.length !== list.length) { book.marks[p.n] = left; drawMarks(p); }
}

$("stage").addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.p) { // Read mode: the page follows your hand
    const dx = e.clientX - drag.x;
    if (!turn) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
      drag.dir = dx < 0 ? 1 : -1;
      if (!startTurn(drag.dir)) { drag = null; return; }
    }
    const reach = pageW * (twoPages ? 1.6 : 1);
    setTurn(Math.max(0, Math.min(1, (-dx * drag.dir) / reach)));
    return;
  }
  const pt = pointOn(drag.p, e);
  if (drag.word !== undefined) {
    drag.mark = highlightBetween(drag.p, drag.word, nearestWord(drag.p.words, pt));
    drawMarks(drag.p, drag.mark);
  } else if (drag.mark) {
    for (const ev of e.getCoalescedEvents?.() || [e]) drag.mark.points.push(pointOn(drag.p, ev));
    drawMarks(drag.p, drag.mark);
  } else erase(pt);
});

$("stage").addEventListener("pointerup", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (!d.p) {
    if (turn) {
      const quick = Math.abs(e.clientX - d.x) > 40 && e.timeStamp - d.time < 300;
      finishTurn(turn.t > 0.25 || (quick && turn.t > 0.02));
    }
    return;
  }
  const list = marksOn(d.p.n);
  if (d.mark && (d.mark.type !== "marker" || d.mark.points.length > 2)) {
    list.push(d.mark);
    change(d.p.n, d.before);
  } else if (list.length !== d.before.length) change(d.p.n, d.before);
  else drawMarks(d.p);
});
$("stage").addEventListener("pointercancel", () => {
  const d = drag;
  if (d?.p) book.marks[d.p.n] = d.before;
  endDrag();
  if (turn && !turn.settling) finishTurn(false);
});

/* ---------- Toolbar ---------- */
function setTool(name) {
  tool = name;
  $("stage").dataset.tool = name;
  document.querySelectorAll("[data-tool]").forEach((b) => {
    if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", b.dataset.tool === name);
  });
}
document.querySelectorAll(".tools button").forEach((b) => (b.onclick = () => setTool(b.dataset.tool)));
["Yellow", "Green", "Blue", "Pink", "Red"].forEach((name, i) => {
  const b = document.createElement("button");
  b.style.backgroundColor = COLORS[i];
  b.title = name;
  b.setAttribute("aria-label", name);
  b.setAttribute("aria-pressed", i === 0);
  b.onclick = () => {
    color = COLORS[i];
    [...$("colors").children].forEach((c) => c.setAttribute("aria-pressed", c === b));
  };
  $("colors").append(b);
});
$("undoBtn").onclick = undo;
$("prevBtn").onclick = () => go(-1);
$("nextBtn").onclick = () => go(1);
$("zoomIn").onclick = () => { zoom = Math.min(2.5, zoom + 0.25); layout(); };
$("zoomOut").onclick = () => { zoom = Math.max(1, zoom - 0.25); layout(); };
$("marksBtn").onclick = () => showMarks(book);
$("finishBtn").onclick = () => { 
  const title = titleOf(book.id);
  book.status = "finished";
  arriving.add(book.id);
  closeReader();
  $("roomNote").textContent = `You finished ${title}. It's on your shelf now.`;
  setTimeout(() => ($("roomNote").textContent = ""), 6000);
};
$("backBtn").onclick = closeReader;
function setWarm(on) {
  $("stage").classList.toggle("warm", on);
  $("warmBtn").setAttribute("aria-pressed", on);
  try { localStorage.setItem("warm-page", on); } catch { /* fine */ }
}
let warm = true;
try { warm = localStorage.getItem("warm-page") !== "false"; } catch { /* fine */ }
setWarm(warm);
$("warmBtn").onclick = () => setWarm(!$("stage").classList.contains("warm"));

function closeReader() {
  stopVoice();
  endDrag();
  stopTurn();
  save(book);
  book = null;
  pages.clear();
  $("book").replaceChildren();
  $("reader").hidden = true;
  $("room").hidden = false;
  drawRoom();
}

document.addEventListener("keydown", (e) => {
  if (!book || document.querySelector("dialog[open]")) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); }
  else if (e.ctrlKey || e.metaKey || e.altKey) return;
  else if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(1); }
  else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
  else if ("1234".includes(e.key)) setTool(["read", "highlight", "pencil", "eraser"][e.key - 1]);
});
let resizeTimer;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 150); });

/* ============================================================
   5. LISTENING: a voice reads the page, marks the sentence and turns the pages
   ============================================================ */
const voice = { on: false, paused: false, page: 0, list: [], at: 0, word: -1, lang: "en", run: 0, moving: false, heard: false };

function startVoice() {
  if (!book || voice.on) return;
  voice.on = true;
  voice.heard = false;
  $("voiceBar").hidden = false;
  layout(); // the bar takes some of the page's space
  navigator.wakeLock?.request("screen").then((lock) => { if (voice.on) voice.lock = lock; else lock.release(); }).catch(() => {});
  readFrom(shown(current)[0]);
}
function stopVoice() {
  if (!voice.on) return;
  voice.run++;
  tts.hush();
  Object.assign(voice, { on: false, paused: false, page: 0, list: [], at: 0, word: -1 });
  voice.lock?.release().catch(() => {});
  voice.lock = null;
  $("voiceBar").hidden = true;
  showVoice();
  drawSpoken();
}
function pauseVoice(message = "") {
  voice.run++;
  tts.hush();
  voice.paused = true;
  showVoice(message);
}

/* Read page n. Pages without text, like covers and pictures, are passed over. */
async function readFrom(n, last = false) {
  const run = ++voice.run, doc = pdf, first = n;
  tts.hush();
  Object.assign(voice, { paused: false, page: n, list: [], at: 0, word: -1 });
  showVoice("Finding the words…");
  drawSpoken();
  let list = [];
  try {
    for (; n <= book.total && n < first + 30; n++) {
      const page = await doc.getPage(n);
      const words = readWords(await page.getTextContent(), page.getViewport({ scale: 1 }));
      if (run !== voice.run) return;
      if ((list = tts.sentencesOf(words, ratio)).length) break;
    }
  } catch {
    if (run === voice.run) pauseVoice("This page couldn't be read.");
    return;
  }
  if (!list.length) {
    pauseVoice(voice.heard && n > book.total ? "That's the end of the book."
      : "There's no text here to read. These pages look like scanned pictures, which the voice can't read.");
    return;
  }
  Object.assign(voice, { page: n, list, at: last ? list.length - 1 : 0 });
  if (!shown(current).includes(n)) {
    voice.moving = true; // this page turn is ours, so don't start over because of it
    if (shown(nextOf(current) ?? current).includes(n)) go(1); else jumpTo(n);
    voice.moving = false;
  }
  speak();
}
function speak() {
  const run = ++voice.run, s = voice.list[voice.at];
  if (!s) {
    if (voice.page < book.total) readFrom(voice.page + 1);
    else pauseVoice("That's the end of the book.");
    return;
  }
  const live = (fn) => (x) => { if (run === voice.run) fn(x); };
  voice.paused = false;
  voice.heard = true;
  voice.word = -1;
  voice.lang = tts.langOf(s.text);
  showVoice();
  drawSpoken(true);
  tts.say(s, {
    onWord: live((i) => { voice.word = i; drawSpoken(); }),
    onEnd: live(() => { voice.at++; speak(); }),
    onProblem: live(pauseVoice),
  });
}
function syncVoice() { // you turned the page yourself: carry on from there
  if (!voice.on || voice.moving || turn || shown(current).includes(voice.page)) return;
  const n = shown(current)[0];
  if (voice.paused) Object.assign(voice, { page: n, list: [], at: 0 });
  else readFrom(n);
}
function playVoice() { if (voice.list.length) speak(); else readFrom(shown(current)[0]); }

function drawSpoken(follow = false) {
  for (const p of pages.values()) p.spoken.replaceChildren();
  const p = pages.get(voice.page), s = voice.list[voice.at];
  if (!p || !s) return;
  const { areas } = highlightBetween(s, 0, s.words.length - 1);
  p.spoken.append(markToSvg({ type: "highlight", color: "#cfe6ff", areas }));
  if (s.words[voice.word]) p.spoken.append(markToSvg({ type: "highlight", color: "#7fbcff", areas: [s.words[voice.word]] }));
  const stage = $("stage"); // on a zoomed or sideways page, keep the sentence in view
  if (follow && stage.scrollHeight > stage.clientHeight) {
    const box = p.spoken.getBoundingClientRect(), y = box.top + areas[0].y * box.height - stage.getBoundingClientRect().top;
    if (y < 10 || y > stage.clientHeight * 0.75) stage.scrollBy({ top: y - stage.clientHeight * 0.2, behavior: "smooth" });
  }
}

function showVoice(message = "") {
  $("voiceBtn").setAttribute("aria-pressed", voice.on);
  $("voicePlay").textContent = voice.paused ? "Play" : "Pause";
  if (!voice.on) return;
  const lang = tts.prefs.lang === "auto" ? voice.lang : tts.prefs.lang;
  const list = tts.voicesFor(lang), chosen = tts.voiceFor(lang);
  const key = lang + list.map((v) => v.voiceURI).join();
  if ($("voicePick").dataset.key !== key) { // don't rebuild the list while you're choosing
    $("voicePick").dataset.key = key;
    $("voicePick").replaceChildren(...list.map((v) => new Option(v.name.replace(/^Microsoft | - .*$/g, "") + (v.localService ? "" : " (online)"), v.voiceURI)));
    if (!list.length) $("voicePick").append(new Option("Device voice", ""));
  }
  $("voicePick").value = chosen?.voiceURI || "";
  $("voiceNote").textContent = message || (chosen && !chosen.localService ? "Online voice: the text is sent to the voice's provider to be spoken." : "");
}

$("voiceBtn").hidden = !tts.canSpeak;
$("voiceBtn").onclick = () => {
  if (voice.on) { stopVoice(); layout(); } else { tts.unlock(); startVoice(); }
};
$("voiceStop").onclick = () => { stopVoice(); layout(); };
$("voicePlay").onclick = () => (voice.paused ? playVoice() : pauseVoice());
$("voiceSkip").onclick = () => { if (voice.list.length) { voice.at++; speak(); } };
$("voiceBack").onclick = () => {
  if (voice.at > 0) { voice.at--; speak(); }
  else if (voice.page > 1) readFrom(voice.page - 1, true);
};
$("voiceLang").value = tts.prefs.lang;
$("voiceRate").value = tts.prefs.rate;
function choose(key, value) { // use the new choice right away
  tts.setPref(key, value);
  if (voice.on && !voice.paused && voice.list.length) speak(); else showVoice();
}
$("voiceLang").onchange = (e) => choose("lang", e.target.value);
$("voiceRate").onchange = (e) => choose("rate", +e.target.value);
$("voicePick").onchange = (e) => choose(tts.prefs.lang === "auto" ? voice.lang : tts.prefs.lang, e.target.value);
if (tts.canSpeak) tts.onVoices(() => showVoice($("voiceNote").textContent));

/* ============================================================
   6. MY HIGHLIGHTS, BACKUP AND RESTORE
   ============================================================ */
function showMarks(b) {
  const items = Object.entries(b.marks).sort((x, y) => x[0] - y[0])
    .flatMap(([n, list]) => list.map((m) => [+n, m]));
  $("marksList").replaceChildren(...items.map(([n, m]) => {
    const el = document.createElement("button"), small = document.createElement("small");
    el.textContent = m.text || (m.type === "pencil" ? "Pencil drawing" : "Marked area");
    el.style.borderLeft = `8px solid ${m.color}`;
    small.textContent = "Page " + n;
    el.append(small);
    el.onclick = async () => {
      $("marksPanel").close();
      if ($("card").open) $("card").close();
      if (isLocked(b.id)) { openCard(b); return; }
      if (book) jumpTo(n); else await openReader(b, n);
    };
    return el;
  }));
  if (!items.length) $("marksList").textContent = "Nothing yet. Choose Highlight and drag over a sentence you like.";
  $("marksPanel").showModal();
}
$("marksClose").onclick = () => $("marksPanel").close();

$("backupBtn").onclick = async () => {
  const data = await dbRun("readonly", (s) => s.getAll());
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: "my-library", books: data })], { type: "application/json" }));
  a.download = "library-backup.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $("roomNote").textContent = "Backup saved to your Downloads folder.";
};
$("restoreBtn").onclick = () => $("restoreFile").click();
$("restoreFile").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  let data;
  try {
    data = JSON.parse(await file.text());
    if (data.app !== "my-library" || !Array.isArray(data.books)) throw new Error();
  } catch {
    $("roomNote").textContent = "That isn't a library backup file.";
    return;
  }
  if (!confirm("Replace the highlights you have now with the ones in this backup?")) return;
  await dbRun("readwrite", (s) => { data.books.forEach((b) => s.put(b)); });
  await loadRoom();
  $("roomNote").textContent = "Backup restored.";
};

loadRoom();
