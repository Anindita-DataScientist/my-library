/* The room itself: the drawing, the lighting, the weather, the sounds and the cat.
   Everything is drawn on a 1600 x 900 stage that is scaled to fit the window. */
const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- Drawing helpers ---------- */
let seed = 11;
const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const pick = (list) => list[Math.floor(rnd(0, list.length))];

function slats() { // the hanging wooden ceiling
  let s = "";
  for (let r = 0; r < 6; r++) {
    const y = 182 - r * 33, h = 7 + r * 2.4, len = 110 + r * 42;
    for (let x = -800 - rnd(0, len); x < 2400; x += len + rnd(14, 40 + r * 10)) {
      const dy = rnd(-9, 9), w = len * rnd(0.8, 1.05);
      s += `<path d="M${x + w * 0.2} ${y + dy}V0M${x + w * 0.8} ${y + dy}V0" stroke="#1c120d" stroke-width="2"/>
        <rect x="${x}" y="${y + dy}" width="${w}" height="${h}" fill="${pick(["#a9683a", "#b97845", "#9a5c33", "#c08350"])}"/>
        <rect x="${x}" y="${y + dy + h}" width="${w}" height="${3 + r * 0.7}" fill="#5d351f"/>`;
    }
  }
  return s;
}
function plainBooks(x, y, width) { // quiet, untitled books for the side shelves
  let s = "", at = x;
  while (at < x + width - 12) {
    const w = rnd(10, 18), h = rnd(66, 102);
    s += `<rect x="${at}" y="${y - h}" width="${w}" height="${h}" rx="1.5" fill="${pick(["#e4d3b8", "#c9b08d", "#7f8c74", "#a86f4e", "#5f6d70", "#d8bd94", "#94604a"])}"/>
      <rect x="${at}" y="${y - h + 12}" width="${w}" height="4" fill="#0002"/>`;
    at += w + 1.5;
  }
  return s;
}
const pot = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">
  <g class="sway"><path d="M0-40Q-34-66-30-100Q-4-84 0-40M0-40Q-6-88 16-116Q28-78 4-40M2-40Q22-76 46-78Q40-48 6-36" fill="#6f8a58"/>
  <path d="M0-40Q-20-70-30-100M2-40Q10-80 16-116M4-38Q26-62 46-78" stroke="#4f6a41" stroke-width="2" fill="none"/></g>
  <path d="M-24-42H28L21 0H-17Z" fill="#c9694a"/><rect x="-28" y="-46" width="60" height="10" rx="3" fill="#d98060"/></g>`;

const cushion = (x, y, w, c, dark) =>
  `<path d="M${x} ${y}q${w * 0.02}-34 ${w * 0.18}-36q${w * 0.32}-7 ${w * 0.64} 0q${w * 0.16} 2 ${w * 0.18} 36q-${w * 0.5} 14-${w} 0" fill="${c}"/>
   <path d="M${x + w * 0.1} ${y - 14}q${w * 0.4} 10 ${w * 0.8} 0" stroke="${dark}" stroke-width="2" fill="none" opacity=".6"/>`;

function planks() {
  let s = "";
  for (let x = -1900; x <= 3500; x += 110) s += `<path d="M${800 + (x - 800) * 0.42} 664L${x} 900"/>`;
  for (const [y, n] of [[690, 23], [728, 17], [780, 13], [845, 9]])
    for (let i = 0; i < n; i++) { const x = rnd(-700, 2300); s += `<path d="M${x} ${y}h${(y - 640) * 0.6}"/>`; }
  return s;
}

const BACK = `
<defs>
  <linearGradient id="oak" x2="0" y2="1"><stop stop-color="#dcae74"/><stop offset="1" stop-color="#c48f55"/></linearGradient>
  <linearGradient id="floorG" x2="0" y2="1"><stop stop-color="#9c5f38"/><stop offset="1" stop-color="#7a4527"/></linearGradient>
  <linearGradient id="skyG" x2="0" y2="1"><stop style="stop-color:var(--sky1)"/><stop offset="1" style="stop-color:var(--sky2)"/></linearGradient>
  <clipPath id="pane"><path d="M1066 580V350a134 134 0 0 1 268 0V580Z"/></clipPath>
</defs>
<rect x="-800" width="3200" height="215" fill="#2b1c15"/>${slats()}
<rect x="-800" y="200" width="3200" height="466" fill="#ecdcc4"/>
<rect x="-800" y="200" width="3200" height="16" fill="#0002"/>
<path d="M-800 640H2400V666H-800Z" fill="#b98350"/>

<!-- bookcase -->
<rect x="66" y="222" width="916" height="446" fill="#0002"/>
<rect x="58" y="214" width="912" height="452" fill="url(#oak)"/>
${[226, 372, 518].map((y) => `
  <rect x="70" y="${y}" width="134" height="118" fill="#94613a"/><rect x="216" y="${y}" width="598" height="118" fill="#7d4f2e"/><rect x="826" y="${y}" width="132" height="118" fill="#94613a"/>
  <path d="M70 ${y}H204V${y + 10}H70ZM216 ${y}H814V${y + 10}H216ZM826 ${y}H958V${y + 10}H826Z" fill="#0003"/>
  <path d="M58 ${y + 118}H970" stroke="#f0cb97" stroke-width="3"/>`).join("")}
${plainBooks(74, 344, 74)}${pot(176, 344, 0.62)}
${plainBooks(830, 344, 126)}
${plainBooks(112, 490, 92)}<path d="M76 490q-6-40 8-48v-14h12v14q14 8 8 48Z" fill="#e9dcc7"/>
<rect x="838" y="446" width="104" height="14" rx="2" fill="#7f8c74"/><rect x="832" y="461" width="112" height="14" rx="2" fill="#e4d3b8"/><rect x="842" y="476" width="98" height="14" rx="2" fill="#a86f4e"/>
<circle cx="890" cy="418" r="24" fill="#5b8a94"/><path d="M876 406q14-10 20 4t-12 10zM892 424q14-4 12 6t-14 4z" fill="#a9bd84"/><path d="M890 442V446" stroke="#d9a441" stroke-width="6"/>
${plainBooks(74, 636, 128)}
${plainBooks(872, 636, 84)}<path d="M836 636v-44q0-14 14-14t14 14v44Z" fill="#c9694a"/><path d="M850 580q-10-34-4-52M850 580q12-26 10-44" stroke="#8a7a4d" stroke-width="3" fill="none"/>

<!-- window -->
<path d="M1050 588V350a150 150 0 0 1 300 0V588Z" fill="url(#oak)"/>
<g clip-path="url(#pane)">
  <rect x="1060" y="210" width="280" height="380" fill="url(#skyG)"/>
  <g class="stars" fill="#fff6dc"><circle cx="1110" cy="300" r="2"/><circle cx="1160" cy="262" r="1.6"/><circle cx="1290" cy="300" r="2.2"/><circle cx="1236" cy="246" r="1.6"/><circle cx="1312" cy="368" r="1.8"/><circle cx="1090" cy="380" r="1.6"/><circle cx="1180" cy="352" r="1.8"/></g>
  <circle class="orb" cx="1262" cy="348" r="30"/>
  <path d="M1060 500Q1130 440 1200 486T1340 462V590H1060Z" fill="var(--hill1)"/>
  <path d="M1060 540Q1150 492 1230 530T1340 520V590H1060Z" fill="var(--hill2)"/>
  <g fill="var(--hill2)"><path d="M1096 540l18-62 18 62ZM1124 540l14-48 14 48Z"/></g>
  <g class="rain" stroke="#dce9f2" stroke-width="2" stroke-linecap="round">${Array.from({ length: 34 }, () => {
    const x = rnd(1066, 1380), y = rnd(170, 580); return `<path d="M${x} ${y}l-6 22"/><path d="M${x} ${y - 400}l-6 22"/>`; }).join("")}</g>
</g>
<path d="M1200 216V588M1066 372H1334M1066 480H1334" stroke="#d3a269" stroke-width="10"/>

<!-- window seat -->
<rect x="1022" y="598" width="356" height="70" fill="url(#oak)"/><path d="M1140 604V666M1260 604V666" stroke="#a87342" stroke-width="3"/>
<rect x="1014" y="580" width="372" height="26" rx="12" fill="#56676b"/><path d="M1026 588H1374" stroke="#74878b" stroke-width="3" stroke-linecap="round"/>
${cushion(1026, 584, 84, "#d9a441", "#a87a28")}

<!-- floor and curved steps -->
<rect x="-800" y="664" width="3200" height="240" fill="url(#floorG)"/>
<g stroke="#5e321b" stroke-width="2" opacity=".5">${planks()}</g>
<ellipse cx="1040" cy="852" rx="400" ry="60" fill="#cdb58f"/><ellipse cx="1040" cy="852" rx="372" ry="53" fill="none" stroke="#a86f4e" stroke-width="5"/>
<g transform="translate(0 30)" fill="#445257"><path d="M-800 700H540C730 700 740 752 640 784C540 814 470 812 420 846C398 862 392 880 390 940H-800Z"/></g>
<path d="M-800 700H540C730 700 740 752 640 784C540 814 470 812 420 846C398 862 392 880 390 940H-800Z" fill="url(#oak)"/>
<g transform="translate(0 26)" fill="#4f5f64"><path d="M-800 684H330C470 684 470 722 380 744C290 764 250 772 214 800C196 816 190 850 190 940H-800Z"/></g>
<path d="M-800 684H330C470 684 470 722 380 744C290 764 250 772 214 800C196 816 190 850 190 940H-800Z" fill="#e2b77f"/>
${cushion(60, 742, 130, "#7f8f5f", "#5b6a41")}${cushion(170, 750, 110, "#c9694a", "#96472f")}
${cushion(470, 768, 120, "#e9dcc7", "#b9a582")}
${pot(1480, 716, 1.75)}`;

const FRONT = `
<!-- round table -->
<ellipse cx="1040" cy="874" rx="180" ry="24" fill="#0004"/>
<path d="M960 800H1120L1140 866Q1040 888 940 866Z" fill="#445257"/>
<ellipse cx="1040" cy="800" rx="250" ry="52" fill="#a06a3c"/><ellipse cx="1040" cy="788" rx="250" ry="52" fill="#dfb27a"/>
<path d="M850 786Q1040 756 1230 786M880 806Q1040 780 1200 806" stroke="#c9965c" stroke-width="2" fill="none"/>
<!-- mug -->
<ellipse cx="1196" cy="792" rx="36" ry="9" fill="#0002"/><path d="M1168 746H1218V778Q1218 792 1193 792T1168 778Z" fill="#f3e6d2"/><ellipse cx="1193" cy="746" rx="25" ry="7" fill="#6b3d22"/>
<path d="M1218 754q18 0 16 14t-18 12" stroke="#f3e6d2" stroke-width="6" fill="none"/>
<g class="steam" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"><path d="M1184 734q-10-14 0-26t0-26"/><path d="M1202 734q10-14 0-26t0-26"/></g>
<!-- candle -->
<ellipse cx="864" cy="788" rx="26" ry="8" fill="#0002"/><rect x="848" y="742" width="32" height="46" rx="5" fill="#f3e6d2"/><path d="M864 742v-9" stroke="#3a241a" stroke-width="3"/>
<g class="flame"><path d="M864 700q15 19 9 30t-18 0q-4-13 9-30" fill="#ffb640"/><path d="M864 715q7 9 4 15t-8 0q-2-6 4-15" fill="#fff1b8"/></g>
<!-- cat -->
<g class="cat">
  <path class="tail" d="M1330 572q34 4 34 30t-22 22" stroke="#d58a4c" stroke-width="13" fill="none" stroke-linecap="round"/>
  <g class="breath"><path d="M1208 582q-4-46 54-48q70-2 74 48Z" fill="#d58a4c"/><path d="M1268 535q6 12 2 22M1290 539q8 12 3 22M1310 549q7 10 1 20" stroke="#b06a33" stroke-width="5" fill="none" stroke-linecap="round"/></g>
  <g class="head"><path d="M1190 534l2-28 20 14ZM1244 534l-2-28-20 14Z" fill="#d58a4c"/><path d="M1196 524l1-10 8 6ZM1238 524l-1-10-8 6Z" fill="#f1b7a0"/>
    <ellipse cx="1217" cy="546" rx="32" ry="27" fill="#e09a5c"/><path d="M1217 520v12M1207 522l2 9M1227 522l-2 9" stroke="#b06a33" stroke-width="4" stroke-linecap="round"/>
    <g class="shut" stroke="#4a2a18" stroke-width="3" fill="none" stroke-linecap="round"><path d="M1199 546q6 6 12 0M1223 546q6 6 12 0"/></g>
    <g class="open" fill="#4a2a18"><ellipse cx="1205" cy="545" rx="4.5" ry="6"/><ellipse cx="1229" cy="545" rx="4.5" ry="6"/></g>
    <path d="M1213 555h8l-4 5Z" fill="#a8503e"/><path d="M1217 560q-5 6-9 2M1217 560q5 6 9 2" stroke="#4a2a18" stroke-width="2" fill="none"/></g>
  <ellipse cx="1222" cy="580" rx="17" ry="8" fill="#f0c090"/>
</g>
<!-- hanging lamps -->
${[[330, 196], [700, 196], [1010, 236]].map(([x, y]) => `<g><path d="M${x} 0V${y - 30}" stroke="#1c120d" stroke-width="3"/>
  <circle class="bulb" cx="${x}" cy="${y + 4}" r="13"/><path d="M${x - 36} ${y}q4-34 36-36q32 2 36 36Z" fill="#445257"/><path d="M${x - 36} ${y}H${x + 36}" stroke="#d9a441" stroke-width="4"/></g>`).join("")}`;

/* ---------- Sounds, made by the browser (no audio files) ---------- */
let audio = null, noise, rainGain;
function startAudio() {
  if (audio) { audio.resume(); return; }
  audio = new AudioContext();
  noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function hiss(type, freq, q = 0.7) {
  const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = noise; src.loop = true;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.value = 0;
  src.connect(f).connect(g).connect(audio.destination);
  src.start();
  return { src, f, g: g.gain };
}
function updateRainSound() {
  if (!audio && !(look.sound && look.rain)) return;
  startAudio();
  rainGain ||= hiss("lowpass", 1100).g;
  rainGain.setTargetAtTime(look.sound && look.rain ? 0.09 : 0, audio.currentTime, 0.5);
}
export function pageSound() {
  if (!look.sound) return;
  startAudio();
  const { src, f, g } = hiss("bandpass", 1800, 0.8), t = audio.currentTime;
  f.frequency.linearRampToValueAtTime(4200, t + 0.3);
  g.linearRampToValueAtTime(0.1, t + 0.08);
  g.linearRampToValueAtTime(0, t + 0.36);
  src.stop(t + 0.4);
}
function purr() {
  if (!look.sound) return;
  startAudio();
  const { src, g } = hiss("lowpass", 170), t = audio.currentTime;
  for (let i = 0; i < 56; i++) g.setValueAtTime(i % 2 ? 0.12 : 0.5 * Math.sin((Math.PI * i) / 56) + 0.05, t + i * 0.045);
  g.linearRampToValueAtTime(0, t + 2.6);
  src.stop(t + 2.7);
}

/* ---------- Light, weather and the cat ---------- */
const hour = new Date().getHours();
const look = { time: hour >= 6 && hour < 16 ? "day" : hour >= 16 && hour < 20 ? "evening" : "night", lamps: true, candle: true, rain: false, sound: true };
try { Object.assign(look, JSON.parse(localStorage.getItem("room-look"))); } catch { /* first visit */ }

function show() {
  const r = $("room");
  r.dataset.time = look.time;
  for (const k of ["lamps", "candle", "rain"]) r.classList.toggle(k, look[k]);
  $("timeBtn").textContent = { day: "Daylight", evening: "Evening", night: "Night" }[look.time];
  $("rainBtn").setAttribute("aria-pressed", look.rain);
  $("lampBtn").setAttribute("aria-pressed", look.lamps);
  $("soundBtn").setAttribute("aria-pressed", look.sound);
  $("greeting").textContent = hour < 5 ? "Up late with a book?" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}
function set(key, value) {
  look[key] = value;
  show();
  if (key === "rain" || key === "sound") updateRainSound();
  const { time, ...keep } = look; // the time of day follows the clock on each visit
  try { localStorage.setItem("room-look", JSON.stringify(keep)); } catch { /* fine */ }
}
const flip = (key) => () => set(key, !look[key]);

let napTimer;
function petCat() {
  $("room").classList.add("awake");
  clearTimeout(napTimer);
  napTimer = setTimeout(() => $("room").classList.remove("awake"), 2800);
  purr();
  if (calm.matches) return;
  for (let i = 0; i < 4; i++) {
    const h = document.createElement("span");
    h.className = "heart";
    h.textContent = "♥";
    h.style.left = 1200 + i * 22 + "px";
    h.style.animationDelay = i * 0.18 + "s";
    h.onanimationend = () => h.remove();
    $("frontLayer").append(h);
  }
}

/* ---------- Fit the 1600 x 900 stage to the window ---------- */
function fit() {
  const w = innerWidth, h = innerHeight;
  const k = Math.max(h / 900, Math.min(w / 1600, h / 770));
  const st = $("roomStage").style;
  st.transform = `scale(${k})`;
  st.top = h - 900 * k + "px";
  st.left = Math.max(0, (w - 1600 * k) / 2) + "px";
  $("roomSpace").style.width = Math.max(w, 1600 * k) + "px"; // lets phones slide sideways
}

export function initRoom() {
  $("backArt").innerHTML = BACK;
  $("frontArt").innerHTML = FRONT;
  $("dust").innerHTML = Array.from({ length: 16 }, () =>
    `<i style="left:${rnd(980, 1500)}px;top:${rnd(260, 760)}px;animation-delay:-${rnd(0, 14)}s;animation-duration:${rnd(9, 16)}s"></i>`).join("");
  const times = ["day", "evening", "night"];
  $("timeBtn").onclick = () => set("time", times[(times.indexOf(look.time) + 1) % 3]);
  $("rainBtn").onclick = $("hotWindow").onclick = flip("rain");
  $("lampBtn").onclick = $("hotLamp").onclick = flip("lamps");
  $("hotCandle").onclick = flip("candle");
  $("soundBtn").onclick = flip("sound");
  $("hotCat").onclick = petCat;
  // browsers only allow sound after the first click
  addEventListener("pointerdown", updateRainSound, { once: true });
  addEventListener("resize", fit);
  $("room").addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || calm.matches) return;
    $("roomStage").style.setProperty("--mx", (e.clientX / innerWidth - 0.5).toFixed(3));
  });
  show();
  fit();
}
