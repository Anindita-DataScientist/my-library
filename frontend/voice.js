/* Reading aloud, with the voices built into the browser (Web Speech API).
   This file only knows about text and voices; app.js shows the page and marks the words. */
const synth = window.speechSynthesis;
export const canSpeak = !!synth && "SpeechSynthesisUtterance" in window;

/* ---------- Your choices, remembered in this browser ---------- */
export const prefs = { lang: "auto", rate: 1, en: "", hi: "" };
try { Object.assign(prefs, JSON.parse(localStorage.getItem("voice"))); } catch { /* first visit */ }
export function setPref(key, value) {
  prefs[key] = value;
  try { localStorage.setItem("voice", JSON.stringify(prefs)); } catch { /* fine */ }
}

/* ---------- Voices ---------- */
export function voicesFor(lang) {
  const score = (v) => (/natural/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (/[-_]IN/i.test(v.lang) ? 1 : 0);
  return synth.getVoices().filter((v) => new RegExp(`^${lang}([-_]|$)`, "i").test(v.lang)).sort((a, b) => score(b) - score(a));
}
export function voiceFor(lang) {
  const list = voicesFor(lang);
  return list.find((v) => v.voiceURI === prefs[lang]) || list[0];
}
export const onVoices = (fn) => synth.addEventListener?.("voiceschanged", fn);

/* Hindi is written in Devanagari letters, English in Latin ones */
export function langOf(text) {
  if (prefs.lang !== "auto") return prefs.lang;
  const hi = text.match(/\p{Script=Devanagari}/gu)?.length || 0;
  return hi > (text.match(/\p{Script=Latin}/gu)?.length || 0) ? "hi" : "en";
}

/* Many PDFs store Hindi the way it looks, with the short "i" sign before its letter, and lose some signs */
const fixHindi = (t) => t.replace(/^म\0$/, "में").replace(/\0/g, "")
  .replace(/(^|[^\u0915-\u0939\u0958-\u095F\u093C])\u093F((?:[\u0915-\u0939\u0958-\u095F]\u093C?\u094D)*[\u0915-\u0939\u0958-\u095F]\u093C?)/g, "$1$2\u093F");

/* ---------- Turn the words of a page into sentences ---------- */
const SHORT = /^["'“‘(]*(mr|mrs|ms|dr|prof|st|vs|etc|no|fig|e\.g|i\.e|\p{Lu})\.$/iu;
export function sentencesOf(words, ratio) {
  const out = [];
  let cur = null;
  const close = () => { if (cur && /[\p{L}\p{N}]/u.test(cur.text)) out.push(cur); cur = null; };
  for (const w of words) {
    if (/^\d+$/.test(w.text) && (w.y < 0.08 || w.y + w.h > 0.92)) continue; // the page number
    let last = cur?.words.at(-1);
    const newLine = last && Math.abs(w.y - last.y) > last.h * 0.5;
    if (newLine && w.y - last.y > last.h * 2.1) { close(); last = null; } // a gap: new paragraph or heading
    cur ||= { text: "", words: [], starts: [] };
    if (last) {
      const touching = !newLine && w.x >= last.x && w.x - (last.x + last.w) < last.h * ratio * 0.08;
      if (newLine && /\p{L}-$/u.test(cur.text) && /^\p{Ll}/u.test(w.text)) cur.text = cur.text.slice(0, -1); // a word split over two lines
      else if (!touching) cur.text += " ";
    }
    cur.starts.push(cur.text.length);
    cur.words.push(w);
    cur.text += fixHindi(w.text);
    // browsers stop long speeches halfway, so very long sentences are cut at a comma
    const n = cur.text.length;
    if ((/[.!?।॥…]["'”’)\]]*$/u.test(w.text) && !SHORT.test(w.text)) || (n > 120 && /[,;:]$/.test(w.text)) || n > 200) close();
  }
  close();
  return out;
}

/* ---------- Speaking ---------- */
let speaking = null, timer = 0; // "speaking" also keeps the browser from forgetting the speech halfway
export function hush() {
  clearTimeout(timer);
  speaking = null;
  synth.cancel();
}
export const unlock = () => synth.speak(new SpeechSynthesisUtterance("")); // iPhones only allow speech that starts with a tap

/* Says one sentence. Calls onWord(index) where the voice supports it, then onEnd() or onProblem(message). */
export function say(sentence, { onWord, onEnd, onProblem }) {
  hush();
  const lang = langOf(sentence.text), voice = voiceFor(lang);
  if (!voice && synth.getVoices().length)
    return onProblem(`This browser has no ${lang === "hi" ? "Hindi" : "English"} voice. Try Microsoft Edge or Google Chrome, or add the voice in your device's speech settings.`);
  const u = new SpeechSynthesisUtterance(sentence.text);
  if (voice) u.voice = voice;
  u.lang = voice ? voice.lang.replace("_", "-") : lang === "hi" ? "hi-IN" : "en-US";
  u.rate = prefs.rate;
  const mine = (fn) => (e) => { if (speaking === u) fn(e); }; // ignore speeches that were stopped
  const done = (fn) => mine((e) => { clearTimeout(timer); speaking = null; fn(e); });
  u.onstart = mine(() => clearTimeout(timer));
  u.onboundary = mine((e) => {
    if (e.name && e.name !== "word") return;
    let i = sentence.starts.length - 1;
    while (i > 0 && sentence.starts[i] > e.charIndex) i--;
    onWord(i);
  });
  u.onend = done(onEnd);
  u.onerror = done((e) => onProblem(e.error === "not-allowed" ? "Press Play to start the voice."
    : "The voice stopped working. Check your internet connection or choose another voice."));
  speaking = u;
  timer = setTimeout(() => { // the short wait avoids a browser bug where speech right after a stop is lost
    if (speaking !== u) return;
    synth.resume();
    synth.speak(u);
    timer = setTimeout(mine(() => { hush(); onProblem("The voice didn't start. Choose another voice, or press Play to try again."); }), 10000);
  }, 80);
}
if (canSpeak) addEventListener("pagehide", hush);
