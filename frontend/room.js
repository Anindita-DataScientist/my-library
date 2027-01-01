/* The room itself: the drawing, the lighting, the weather, the sounds and the couple.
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

/* The couple sitting on the sofa. The picture ends at the waist, so the legs are drawn here.
   Everything uses the picture's own size (1580 x 1600); "scale" makes it fit the room. */
const limb = (d, color, w) => // a leg: a thick rounded line with a dark outline
  `<path d="${d}" fill="none" stroke-width="${w + 18}"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
const COUPLE = `<g transform="translate(1086 308) scale(.178)" stroke="#2a1512" stroke-width="9" stroke-linejoin="round" stroke-linecap="round">
  <ellipse cx="780" cy="2130" rx="740" ry="46" fill="#0004" stroke="none"/>
  <image href="images/couple.webp" width="1580" height="1600"/>
  <!-- one ankle resting on the other knee -->
  <path d="M106 1610Q106 1545 190 1545H630Q714 1545 714 1610V1680Q714 1730 650 1730H190Q106 1730 106 1650Z" fill="#2f4164"/>
  ${limb("M236 1660L262 1990", "#2b3b5c", 176)}
  <path d="M174 2050H352V2130H104Q100 2078 174 2050Z" fill="#f3e6d2"/>
  <path d="M170 1590L92 1572Q20 1500 -14 1530Q-34 1560 0 1640L36 1752Q50 1786 92 1776L176 1756Z" fill="#f3e6d2"/><path d="M-14 1530Q-34 1560 0 1640L36 1752Q50 1786 92 1776" stroke="#c9b08d" stroke-width="20" fill="none"/>
  ${limb("M610 1640Q650 1700 590 1696L236 1674", "#33466b", 180)}
  <path d="M206 1598Q190 1676 206 1752M560 1640Q610 1650 640 1700" stroke="#1f2d49" fill="none"/>
  <!-- legs crossed at the knee -->
  <path d="M846 1620Q846 1555 930 1555H1356Q1440 1555 1440 1620V1660Q1440 1710 1380 1710H960Q846 1710 846 1620Z" fill="#eaa5c0"/>
  ${limb("M1330 1660L1150 1720L1096 1990", "#e79dba", 166)}
  <path d="M1014 1984L1178 2010" stroke="#d8336b" stroke-width="14"/>
  <path d="M1010 2050H1180V2130H934Q930 2078 1010 2050Z" fill="#d8336b"/>
  <path d="M1356 1936L1510 1884Q1590 1950 1606 2020Q1600 2064 1552 2056Q1420 2040 1356 1936Z" fill="#d8336b"/>
  ${limb("M946 1652L1300 1690L1412 1880", "#f3b3cb", 172)}
  <path d="M1356 1936L1500 1850" stroke="#d8336b" stroke-width="14"/>
  <path d="M1210 1640Q1290 1640 1330 1690" stroke="#c96d92" fill="none"/>
</g>`;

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

<!-- floor and curved steps -->
<rect x="-800" y="664" width="3200" height="240" fill="url(#floorG)"/>
<g stroke="#5e321b" stroke-width="2" opacity=".5">${planks()}</g>
<g class="deskOnly"><ellipse cx="1040" cy="852" rx="400" ry="60" fill="#cdb58f"/><ellipse cx="1040" cy="852" rx="372" ry="53" fill="none" stroke="#a86f4e" stroke-width="5"/>
<g transform="translate(0 30)" fill="#445257"><path d="M-800 700H540C730 700 740 752 640 784C540 814 470 812 420 846C398 862 392 880 390 940H-800Z"/></g>
<path d="M-800 700H540C730 700 740 752 640 784C540 814 470 812 420 846C398 862 392 880 390 940H-800Z" fill="url(#oak)"/>
<g transform="translate(0 26)" fill="#4f5f64"><path d="M-800 684H330C470 684 470 722 380 744C290 764 250 772 214 800C196 816 190 850 190 940H-800Z"/></g>
<path d="M-800 684H330C470 684 470 722 380 744C290 764 250 772 214 800C196 816 190 850 190 940H-800Z" fill="#e2b77f"/>
${cushion(60, 742, 130, "#7f8f5f", "#5b6a41")}${cushion(170, 750, 110, "#c9694a", "#96472f")}
${cushion(470, 768, 120, "#e9dcc7", "#b9a582")}
</g>
<g class="tallOnly"><rect x="-800" y="903" width="3200" height="1400" fill="#7a4527"/>
  <g stroke="#5e321b" stroke-width="3" opacity=".5">${Array.from({ length: 50 }, (_, i) => { const d = (i - 25) * 110 + 50; return `<path d="M${800 + d} 900L${800 + d * 3.7} 2000"/>`; }).join("")}</g></g>
<g id="nook"><!-- sofa under the window; on phones it moves in front of the shelf -->
<g class="tallOnly"><ellipse cx="1200" cy="684" rx="246" ry="27" fill="#cdb58f"/><ellipse cx="1200" cy="684" rx="228" ry="22" fill="none" stroke="#a86f4e" stroke-width="4"/></g>
<ellipse cx="1200" cy="676" rx="212" ry="10" fill="#0003"/>
<path d="M1022 660h22v16h-16ZM1356 660h22l-6 16h-16Z" fill="#5d351f"/>
<rect x="1012" y="500" width="376" height="120" rx="26" fill="#56676b"/><path d="M1200 508V584" stroke="#445257" stroke-width="3"/><path d="M1040 508H1360" stroke="#74878b" stroke-width="3" stroke-linecap="round"/>
<rect x="1014" y="600" width="372" height="64" rx="8" fill="#4a5a5e"/>
<rect x="1026" y="574" width="173" height="38" rx="12" fill="#647679"/><rect x="1201" y="574" width="173" height="38" rx="12" fill="#647679"/>
<path d="M1040 580H1186M1214 580H1360" stroke="#7f9195" stroke-width="3" stroke-linecap="round"/>
<rect x="992" y="546" width="42" height="120" rx="19" fill="#56676b"/><rect x="1366" y="546" width="42" height="120" rx="19" fill="#56676b"/>
<path d="M1004 556q9-7 18 0M1378 556q9-7 18 0" stroke="#74878b" stroke-width="3" fill="none" stroke-linecap="round"/>
${cushion(1030, 578, 76, "#d9a441", "#a87a28")}

${COUPLE}</g>
${pot(1500, 716, 1.6)}`;

const FRONT = `
<g class="deskOnly"><!-- round table -->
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
/* ---------- Light and weather ---------- */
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

/* ---------- Upright phones: the shelf fills the width, and the sofa stands in front of it ---------- */
function fitTall(w, h) {
  const k = w / 638; // the shelf with your books is 638 wide, starting at x = 196
  const top = document.querySelector(".room-head").offsetHeight - 24 - 206 * k;
  const room = (h - top) / k - 668; // floor left below the shelf
  const s = Math.max(0.62, Math.min(1.3, (room - 30) / 372));
  const st = $("roomStage").style;
  st.transform = `scale(${k})`;
  st.top = top + "px";
  st.left = -196 * k + "px";
  $("roomSpace").style.width = "100%";
  const feet = 668 + Math.max(372 * s, room / 2 + 186 * s);
  $("nook").style.transform = `translate(${515 - 1200 * s}px, ${feet - 692 * s}px) scale(${s})`;
}

/* ---------- Fit the 1600 x 900 stage to the window ---------- */
function fit() {
  const w = innerWidth, h = innerHeight, tall = w / h < 0.8;
  $("room").classList.toggle("tall", tall); // phones and tablets held upright
  if (tall) return fitTall(w, h);
  $("nook").style.transform = "";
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
  // browsers only allow sound after the first click
  addEventListener("pointerdown", updateRainSound, { once: true });
  addEventListener("resize", fit);
  // the title bar changes height when it wraps, or when you come back from the reader
  new ResizeObserver(() => { if (!$("room").hidden) fit(); }).observe(document.querySelector(".room-head"));
  $("room").addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || calm.matches) return;
    $("roomStage").style.setProperty("--mx", (e.clientX / innerWidth - 0.5).toFixed(3));
  });
  show();
  fit();
}
