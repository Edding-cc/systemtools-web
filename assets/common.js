"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem("st." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("st." + k, JSON.stringify(v)); } catch {} }
};
/* Social gibt es nur noch in der WP 8.1 Version: Anmeldung und Merkliste von früher hier entfernen */
["cfg", "favs", "bsky"].forEach(k => { try { localStorage.removeItem("st.social." + k); } catch {} });
let toastTimer;
function toast(msg) {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Kopiert"); }
  catch { toast("Kopieren nicht möglich"); }
}
const nf = (n, d = 1) => Number(n).toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d });
function fmtBits(bps) {
  if (!isFinite(bps) || bps <= 0) return "–";
  if (bps >= 1e9) return nf(bps / 1e9, 2) + " Gbit/s";
  if (bps >= 1e6) return nf(bps / 1e6, 1) + " Mbit/s";
  return nf(bps / 1e3, 0) + " kbit/s";
}
function fmtBytes(b) {
  if (b == null || !isFinite(b)) return "–";
  const u = ["B","KB","MB","GB","TB"]; let i = 0;
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
  return nf(b, i ? 1 : 0) + " " + u[i];
}
const kv = obj => "<dl class='kv'>" + Object.entries(obj).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v == null || v === "" ? "–" : esc(v)}</dd>`).join("") + "</dl>";
const supported = ok => ok ? "<span class='badge ok'>verfügbar</span>" : "<span class='badge err'>nicht verfügbar</span>";

/* ---------- Icons ---------- */
const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  calc: I('<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/>'),
  speed: I('<path d="M12 14l4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>'),
  bewegung: I('<path d="M2 12h4l2.5-7 5 14L16 12h6"/>'),
  sensors: I('<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2"/>'),
  devices: I('<rect x="2" y="4" width="14" height="10" rx="2"/><rect x="17" y="8" width="5" height="12" rx="1"/><path d="M6 18h6M9 14v4"/>'),
  fps: I('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>'),
  battery: I('<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2M6 10v4M10 10v4"/>'),
  palette: I('<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2A5.6 5.6 0 0 0 22 11c0-5-4.5-9-10-9z"/>'),
  shortcut: I('<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>'),
  torch: I('<path d="M18 6H6l2 5v10h8V11z"/><path d="M6 2h12v4H6zM12 14v2"/>'),
  info: I('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
  network: I('<path d="M5 12.6a10 10 0 0 1 14 0M8.5 16.1a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 20 0M12 20h.01"/>'),
  screen: I('<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>'),
  mic: I('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>'),
  minesweeper: I('<circle cx="12" cy="13" r="6"/><path d="M12 3v3M12 20v1M3 13h1M20 13h1M5.6 6.6l1.4 1.4M18.4 6.6L17 8"/>'),
  g2048: I('<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>'),
  snake: I('<path d="M3 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h10"/><circle cx="19" cy="7" r="1"/>'),
  tetris: I('<path d="M4 4h16v6h-5v10H9V10H4z"/>'),
  sudoku: I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>'),
  memory: I('<rect x="3" y="6" width="10" height="14" rx="2"/><path d="M9 6V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/>'),
  schiebepuzzle: I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18M12 3v18"/><path d="M15 15h3v3h-3z"/>'),
  tictactoe: I('<path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>'),
  notizen: I('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
  todo: I('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>'),
  stoppuhr: I('<circle cx="12" cy="14" r="8"/><path d="M12 10v4l2 2M10 2h4M12 2v4"/>'),
  timer: I('<path d="M6 2h12M6 22h12M7 2v4l5 6 5-6V2M7 22v-4l5-6 5 6v4"/>'),
  wuerfel: I('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="16" cy="16" r="1.2"/>'),
  einmal: I('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3.5 7.5L12 13.5l8.5-6"/><path d="M12 3v1M8 3.5l.5 1M16 3.5l-.5 1"/>'),
  qr: I('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v3M14 21v-1M17.5 20.5H21V20"/>'),
  passwort: I('<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L20 3M16 7l3 3M18 5l2 2"/>'),
  einheiten: I('<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>'),
  prozent: I('<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>'),
  trinkgeld: I('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>'),
  zaehler: I('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12h8M12 8v8"/>'),
  datum: I('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 15h2"/>'),
  ausgaben: I('<rect x="2" y="6" width="20" height="13" rx="2"/><circle cx="12" cy="12.5" r="2.8"/><path d="M5.5 12.5h.01M18.5 12.5h.01"/>'),
  listen: I('<path d="M9 6h11M9 12h11M9 18h6M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/><path d="M19 16v5M16.5 18.5h5"/>'),
  terminfinder: I('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 9.5h18M7 14l1.5 1.5L11 13M14 14.5h3M7 18h3M14 18h3"/>'),
  text: I('<path d="M4 7V4h16v3M9 20h6M12 4v16"/>'),
  uebersetzer: I('<path d="M4 5h9M8.5 3v2M11 5c-.8 3.6-3.2 6.6-6.5 8.5M6 8.5c1.2 2 3 3.7 5.5 5"/><path d="M12.5 21l4.25-10L21 21M14 17.7h5.5"/>'),
  textvergleich: I('<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/><path d="M5.5 8.5h2M5.5 12h2M5.5 15.5h2M16.5 8.5h2M16.5 15.5h2"/><circle cx="17.5" cy="12" r=".6"/>'),
  subnetz: I('<rect x="9" y="2" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="16" y="16" width="6" height="6" rx="1"/><path d="M12 8v4M5 16v-4h14v4"/>'),
  zahlensysteme: I('<path d="M5 4h2v6M5 10h4M17 4a2 2 0 0 0-2 2v2a2 2 0 0 0 4 0V6a2 2 0 0 0-2-2zM7 14a2 2 0 0 0-2 2v2a2 2 0 0 0 4 0v-2a2 2 0 0 0-2-2zM15 14h2v6M15 20h4"/>'),
  ports: I('<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>'),
  phishing: I('<circle cx="14" cy="4" r="1.8"/><path d="M14 6v9a4.5 4.5 0 0 1-9 0v-3l3 3"/><path d="M18 11h3M18 15h3"/>'),
  lernkarten: I('<path d="M12 2L2 7l10 5 10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>'),
  befehle: I('<path d="M4 17l6-6-6-6M12 19h8"/>'),
  buchstabieren: I('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/>'),
  vierreihe: I('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><circle cx="12" cy="9" r="1.5"/><circle cx="16" cy="9" r="1.5"/><circle cx="8" cy="15" r="1.5"/><circle cx="12" cy="15" r="1.5"/><circle cx="16" cy="15" r="1.5"/>'),
  schiffe: I('<path d="M3 15h18l-2.5 4h-13z"/><path d="M6 15V9h6v6M12 11h4l1 4M8 9V5"/><path d="M2 21c1.5 0 2-1 3.5-1s2 1 3.5 1 2-1 3.5-1 2 1 3.5 1 2-1 3.5-1"/>'),
  schach: I('<path d="M8 21h8M9 18h6l1 3H8zM10 18l-1-6h6l-1 6M9 12c-2-1-2-4 0-5l1-2h4l1 2c2 1 2 4 0 5M12 3v2"/>'),
  bubbles: I('<circle cx="7" cy="7" r="3"/><circle cx="14" cy="7" r="3"/><circle cx="10.5" cy="13" r="3"/><path d="M12 22v-4M9 19l3-3 3 3"/>'),
  asteroiden: I('<circle cx="16" cy="8" r="4"/><circle cx="7" cy="17" r="2.5"/><path d="M3 9l4 2-4 2M19 17h.01"/>'),
  imposter: I('<path d="M3 11h18M6.5 11l1.7-6h7.6l1.7 6"/><circle cx="7.8" cy="16.5" r="2.8"/><circle cx="16.2" cy="16.5" r="2.8"/><path d="M10.6 16h2.8"/>'),
  stadtland: I('<path d="M3 20V10l4-3 4 3v10M11 20v-6h4v6M3 20h18"/><path d="M14 9l3-5 4 7"/><path d="M15.5 17.5q1.4-1.2 2.8 0t2.7 0"/>'),
  bluescreen: I('<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 16.5v4M8 8.2l2 2M10 8.2l-2 2M14 8.2l2 2M16 8.2l-2 2M10 13.4q2-1.4 4 0"/>'),
  quiz: I('<path d="M4 4h16v11h-9l-4 4v-4H4z"/><path d="M9.8 8a2.2 2.2 0 1 1 3.1 2q-.9.4-.9 1.1M12 13h.01"/>'),
  luegenbecher: I('<path d="M7.500 3.500q4.500-1.500 9 0L19.500 15q-7.500 3-15 0z"/><path d="M6.200 8.500q5.800 2.200 11.600 0"/><path d="M8 20.500h.01M12 21h.01M16 20.500h.01"/>'),
  maumau: I('<rect x="3.5" y="7" width="9" height="13" rx="1.5" transform="rotate(-10 8 13.5)"/><path d="M12.5 5.200l6 1.100a1.5 1.5 0 0 1 1.2 1.700l-1.8 10a1.5 1.5 0 0 1-1.7 1.200l-1.7-.3"/><path d="M8.2 11l1.8 2.5-1.8 2.5-1.8-2.500z"/>'),
  montagsmaler: I('<path d="M20 4a2.1 2.1 0 0 0-3 0L7.5 13.5l3 3L20 7a2.1 2.1 0 0 0 0-3z"/><path d="M7.5 13.5C5 13.5 5.5 17 3 18.5c2 1.5 7.5 1.5 7.5-2"/><path d="M14 20h7M18 16.5h3"/>'),
  krakelkette: I('<path d="M3 3.5h9v6.5H7.5L5 12.5V10H3z"/><path d="M13.5 12.5h7.5V20h-7.5z"/><path d="M14.5 18.5l2-2.5 1.3 1.3 1.2-1.3 1.5 2M15.5 6.5H18v3M8.5 17.5H6V15"/>'),
  flunkern: I('<path d="M5 4h14v16H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h12"/><path d="M10 8.2a2 2 0 1 1 2.8 1.8c-.6.3-.8.6-.8 1.2M12 13.3v.1"/>'),
  drumherum: I('<path d="M4 5h16v10h-8l-4 4v-4H4z"/><path d="M8 8.5l3 3M11 8.5l-3 3M14 10h3"/>'),
  schaetzrunde: I('<path d="M3 17h18M5 14v6M12 15v4M19 14v6"/><path d="M12 11L8.5 5h7z"/>'),
  funkspruch: I('<path d="M7 9h10v12H7zM9.5 9V3M10 12.5h4M10 16h.01M14 16h.01M10 18.5h.01M14 18.5h.01"/><path d="M14 5.5a3 3 0 0 1 3 0M13.5 2.5a6 6 0 0 1 5 0"/>'),
  wortbombe: I('<circle cx="10" cy="14" r="7"/><path d="M14.5 8.5l1.8-1.8M15 5.5l3 3M17 7q1-3 3.5-2.5M7 12.5q.6-2 2.5-2.6"/><path d="M21.5 2v.01"/>'),
  werwolf: I('<path d="M4 20l3-9 2 3 3-8 3 8 2-3 3 9z"/><path d="M10 15h.01M14 15h.01"/>'),
  ultimate: I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/><path d="M5 5l2 2M7 5L5 7M18 17a1 1 0 1 1-2 0 1 1 0 0 1 2 0"/>'),
  mancala: I('<ellipse cx="12" cy="12" rx="10" ry="6"/><circle cx="8" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="16" cy="12" r="1.5"/>'),
  kaesekaestchen: I('<circle cx="5" cy="5" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="19" cy="5" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><path d="M5 5h7v7H5z"/>'),
  ludo: I('<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M12 8v8M8 12h8"/>'),
  backgammon: I('<path d="M3 4h18v16H3z"/><path d="M6 4l2 7 2-7M14 20l2-7 2 7M12 4v16"/>'),
  ssp: I('<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6 7s-6-2-7-5l-1.5-3a1.5 1.5 0 0 1 2.6-1.5L8 13"/>'),
  reflex: I('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  mathe: I('<path d="M5 7h6M8 4v6M14 7h5M5 17h6M14 15l5 5M19 15l-5 5"/>'),
  stb: I('<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8V5M11 8V4M15 8V5M19 8V6"/>'),
  leiter: I('<path d="M7 3v18M14 3v18M7 7h7M7 12h7M7 17h7M18 4c3 4-2 8 1 12"/>'),
  kartoffel: I('<path d="M12 3c4 0 7 3 7 8s-3 10-7 10-7-4-7-9 3-9 7-9z"/><path d="M9 9h.01M14 12h.01M10 15h.01"/>'),
  tauziehen: I('<path d="M12 2v20M7 6l5-3 5 3M7 18l5 3 5-3"/><circle cx="12" cy="12" r="2"/>'),
  hockey: I('<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M4 12h16M9 2h6M9 22h6"/><circle cx="12" cy="16" r="2"/>'),
  schlangen: I('<path d="M4 20V8h6v8h6V4h4"/>'),
  zielschiessen: I('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  schleuder: I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h7M14 12h7"/><circle cx="8" cy="17" r="1.6"/><circle cx="15" cy="7" r="1.6"/>'),
  slotcars: I('<path d="M5 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0"/><path d="M3 17h2M9 17h6M19 17h2v-4l-3-4H8l-3 4H3z"/>'),
  autoduell: I('<path d="M3 15h18M6 15l2-4h7l3 4"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/><circle cx="11" cy="7" r="2"/>'),
  taxirennen: I('<path d="M4 16V11l2-5h12l2 5v5M4 16h16M7 16v2M17 16v2M10 3h4v3h-4z"/>'),
  western: I('<path d="M3 15c3 2.5 15 2.5 18 0"/><path d="M6.5 14.5 8 8c.6-2 2.6-1.6 4-.6 1.4-1 3.4-1.4 4 .6l1.5 6.5"/>'),
  sumo: I('<circle cx="12" cy="12" r="10"/><circle cx="8.5" cy="12" r="3"/><circle cx="15.5" cy="12" r="3"/>'),
  saebel: I('<path d="M4 20 18 6l2-2"/><path d="M6 14l4 4M3 21l2-2"/><path d="M20 20 6 6 4 4"/><path d="M18 14l-4 4M21 21l-2-2"/>'),
  kicker: I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18"/><path d="M8 7.5v3M16 7.5v3M12 13.5v3"/>'),
  carrom: I('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="6.5" cy="6.5" r="1.3"/><circle cx="17.5" cy="6.5" r="1.3"/><circle cx="6.5" cy="17.5" r="1.3"/><circle cx="17.5" cy="17.5" r="1.3"/><circle cx="12" cy="12" r="2.2"/>'),
  weristes: I('<circle cx="12" cy="9" r="4"/><path d="M5 21c1-4 4-6 7-6s6 2 7 6"/><path d="M11 8.5c.3-1 1.7-1 2 0 .2.8-.9 1-1 1.9M12 12.2v.1"/>'),
  messer: I('<circle cx="12" cy="8" r="5"/><path d="M12 13v4"/><path d="M10.5 17h3v5h-3z"/>'),
  wheelie: I('<circle cx="6" cy="17" r="3"/><circle cx="17" cy="8" r="3"/><path d="M6 17l5-4 6-5"/><path d="M8 12h4"/>'),
  holzfaeller: I('<path d="M9 2h6v20H9z"/><path d="M15 7h5"/><path d="M4 13h5"/>'),
  blockpuzzle: I('<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/>'),
  ringsort: I('<path d="M6 21V7M18 21V7M3 21h18"/><rect x="2.5" y="15" width="7" height="3" rx="1.5"/><rect x="14.5" y="15" width="7" height="3" rx="1.5"/><rect x="14.5" y="11" width="7" height="3" rx="1.5"/>'),
  parkplatz: I('<rect x="6.5" y="2.5" width="11" height="19" rx="3"/><path d="M4 6.5v3M20 6.5v3M4 14.5v3M20 14.5v3M9 9c2-1 4-1 6 0M9.5 16.5c1.7.6 3.3.6 5 0"/>'),
  matheheft: I('<path d="M12 3c2 0 3 1.5 4.5 1.8 2 .4 3.5 2 3.5 4.2 0 1.6-1 2.4-.8 4 .3 2-1 4.2-3.2 4.8-1.5.4-2.6 1.9-4 1.9s-2.5-1.5-4-1.9C5.8 17.2 4.5 15 4.8 13 5 11.4 4 10.6 4 9c0-2.2 1.5-3.8 3.5-4.2C9 4.5 10 3 12 3z"/><circle cx="10" cy="11" r="1"/><circle cx="14" cy="11" r="1"/>'),
  popit: I('<circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="7" r="2.5"/><circle cx="12" cy="12" r="2.5"/><circle cx="7" cy="17" r="2.5"/><circle cx="17" cy="17" r="2.5"/>'),
  zahlenpaare: I('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8l2-1v10"/><path d="M13 7h4l-3 10"/>'),
  popitduell: I('<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.5"/><circle cx="12" cy="8" r="1.5"/><circle cx="16" cy="8" r="1.5"/><circle cx="8" cy="12" r="1.5"/><circle cx="12" cy="16" r="1.5"/><circle cx="16" cy="16" r="1.5"/>'),
  happybirds: I('<path d="M4 12c0-4 3-7 8-7s8 3 8 7-4 7-8 7-8-3-8-7z"/><path d="M20 12l2 1-2 1"/><circle cx="15" cy="10" r="1"/><path d="M8 11l3 2-3 1"/>'),
  gravityrun: I('<path d="M4 3v18M20 3v18"/><circle cx="8" cy="15" r="2"/><path d="M10 9l6-3M16 6l-2 3"/>'),
  spikes: I('<rect x="4" y="4" width="16" height="16"/><path d="M8 1v3M12 1v3M16 1v3M8 20v3M12 20v3"/><rect x="9" y="9" width="4" height="4"/>'),
  brokentiles: I('<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><path d="M14 14l3 3-2 3"/>'),
  dame: I('<rect x="3" y="3" width="18" height="18"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/><circle cx="6" cy="6" r="1.6"/><circle cx="18" cy="18" r="1.6"/>'),
  symbole: I('<circle cx="8" cy="12" r="6"/><circle cx="16" cy="12" r="6"/><path d="M12 9l1 2 2 .3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1L9 11.3l2-.3z"/>'),
  animaltower: I('<path d="M5 20h14"/><rect x="8" y="14" width="8" height="5" rx="2"/><rect x="6" y="9" width="10" height="4" rx="2"/><circle cx="12" cy="6" r="2.5"/>'),
  turnier: I('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5H4v2a3 3 0 0 0 4 3M16 5h4v2a3 3 0 0 1-4 3M12 13v4M8 20h8M9.5 17h5v3h-5z"/>'),
  spieleabend: I('<path d="M4 8l4 4 4-7 4 7 4-4-2 9H6z"/><path d="M6 20.5h12"/>'),
  tagesaufgabe: I('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M9 15l2.2 2.2L15.5 13"/>'),
  reversi: I('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/>'),
  codeknacken: I('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><path d="M12 15v2"/>'),
  galgen: I('<path d="M4 21h10M7 21V3h9v3"/><circle cx="16" cy="9" r="2.5"/><path d="M16 11.5V16M13.5 14h5"/>'),
  mauerbrecher: I('<rect x="3" y="4" width="5" height="3"/><rect x="9.5" y="4" width="5" height="3"/><rect x="16" y="4" width="5" height="3"/><circle cx="12" cy="13" r="1.5"/><path d="M8 19h8"/>'),
  flattervogel: I('<circle cx="11" cy="12" r="7"/><path d="M18 11l3 1-3 1"/><path d="M13 9h.01"/><path d="M5 13c2 0 3-1 4-2"/>'),
  farbfolge: I('<path d="M12 3a9 9 0 0 1 9 9h-9z"/><path d="M12 21a9 9 0 0 1-9-9h9z"/><path d="M3 12a9 9 0 0 1 9-9v9z"/><path d="M21 12a9 9 0 0 1-9 9v-9z"/>'),
  lichteraus: I('<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>'),
  reaktion: I('<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>'),
  solitaer: I('<rect x="3" y="5" width="11" height="15" rx="2"/><path d="M10 5V4a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-5"/><path d="M8.5 10l2 2.5-2 2.5-2-2.5z"/>'),
  fuenfwuerfel: I('<rect x="3" y="3" width="11" height="11" rx="2"/><path d="M14 10h5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-5"/><path d="M7 7h.01M10 10h.01M14.5 14.5h.01M17 17h.01"/>'),
  pingpong: I('<rect x="7" y="3" width="10" height="3" rx="1"/><rect x="7" y="18" width="10" height="3" rx="1"/><circle cx="13" cy="12" r="1.8"/>'),
  zeichnen: I('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  gluecksrad: I('<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/>'),
  laufschrift: I('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 12h8M14 9l3 3-3 3"/>')
};

/* ---------- Werkzeuge / Apps ----------
   TOOLS-Felder:
     id     Ordnername (tools/<id>/ bzw. apps/<id>/)
     group  Gruppe auf der Startseite (siehe GROUPS)
     dir    "tools" oder "apps" (Oberordner)
     icon   Schlüssel in ICONS (unbekannt -> "info")
     title  Anzeigename (auch Seitentitel: "<title> · edding sytes")
     desc   Kurzbeschreibung auf der Kachel
*/
const GROUPS = ["Werkzeuge", "Spiele", "Unterhaltung", "Alltag", "Technik & Lernen"];
const TOOLS = [
  { id: "rechner", group: "Werkzeuge", dir: "tools", icon: "calc", title: "Rechner", desc: "Ausdrucksrechner mit Tastenfeld und Schnellrechnen" },
  { id: "transkription", group: "Werkzeuge", dir: "tools", icon: "mic", title: "Transkription", desc: "Audio- und Videodateien in Text umwandeln, lokal auf dem Gerät" },
  { id: "speedtest", group: "Werkzeuge", dir: "tools", icon: "speed", title: "Speedtest", desc: "Internetgeschwindigkeit messen (M-Lab + Cloudflare)" },
  { id: "sensoren", group: "Werkzeuge", dir: "tools", icon: "sensors", title: "Sensoren", desc: "Bewegung, Lage, Kompass, Licht und GPS live" },
  { id: "bewegung", group: "Werkzeuge", dir: "tools", icon: "bewegung", title: "Bewegung", desc: "Verlauf der Gerätebewegung in alle Richtungen als Graphen" },
  { id: "geraete", group: "Werkzeuge", dir: "tools", icon: "devices", title: "Verbundene Geräte", desc: "Audio, Kameras, Controller, USB, HID, Bluetooth, Seriell" },
  { id: "fps", group: "Werkzeuge", dir: "tools", icon: "fps", title: "Bildrate (FPS)", desc: "Bildrate und Bildwiederholrate messen, mit Overlay" },
  { id: "akku", group: "Werkzeuge", dir: "tools", icon: "battery", title: "Akku", desc: "Ladestand und Ladezustand" },
  { id: "netzwerk", group: "Werkzeuge", dir: "tools", icon: "network", title: "Netzwerk", desc: "Verbindungstyp, öffentliche IP, Rechenzentrum" },
  { id: "geraeteinfo", group: "Werkzeuge", dir: "tools", icon: "info", title: "Geräteinfo", desc: "Bildschirm, Prozessor, Speicher, Browser, Grafik" },
  { id: "palette", group: "Werkzeuge", dir: "tools", icon: "palette", title: "Farbe & Palette", desc: "Akzentfarbe wählen und Farbtöne erzeugen" },
  { id: "verknuepfungen", group: "Werkzeuge", dir: "tools", icon: "shortcut", title: "Verknüpfungen", desc: "Links und Texte sammeln, Werkzeuge direkt verlinken" },
  { id: "licht", group: "Werkzeuge", dir: "tools", icon: "torch", title: "Taschenlampe & Bildschirm", desc: "Kamerablitz, Bildschirmlicht, wach halten, Vibration" },
  { id: "minesweeper", group: "Spiele", dir: "apps", icon: "minesweeper", title: "Minesweeper", desc: "Minen finden, mit Flaggenmodus für Touch" },
  { id: "2048", group: "Spiele", dir: "apps", icon: "g2048", title: "2048", desc: "Zahlen per Wischen verschmelzen" },
  { id: "snake", group: "Spiele", dir: "apps", icon: "snake", title: "Snake", desc: "Klassiker mit Wischen und Touch-Tasten" },
  { id: "asteroiden", group: "Spiele", dir: "apps", icon: "asteroiden", title: "Asteroiden", desc: "Brocken im All zerschießen, mit Rangliste" },
  { id: "bubbles", group: "Spiele", dir: "apps", icon: "bubbles", title: "Bubble Shooter", desc: "Farbige Kugeln abschießen, mit Rangliste" },
  { id: "tetris", group: "Spiele", dir: "apps", icon: "tetris", title: "Tetris", desc: "Fallende Blöcke mit Touch-Tasten" },
  { id: "sudoku", group: "Spiele", dir: "apps", icon: "sudoku", title: "Sudoku", desc: "Drei Schwierigkeitsstufen, Notizen und Tipps" },
  { id: "memory", group: "Spiele", dir: "apps", icon: "memory", title: "Memory", desc: "Paare finden, allein oder zu zweit" },
  { id: "schiebepuzzle", group: "Spiele", dir: "apps", icon: "schiebepuzzle", title: "Schiebepuzzle", desc: "Zahlen in die richtige Reihenfolge schieben" },
  { id: "tictactoe", group: "Spiele", dir: "apps", icon: "tictactoe", title: "Tic-Tac-Toe", desc: "Gegen Gerät, Zufall oder Freund – auch online" },
  { id: "vierreihe", group: "Spiele", dir: "apps", icon: "vierreihe", title: "4 Gewinnt", desc: "Steine einwerfen – gegen Gerät, Zufall oder Freund" },
  { id: "reversi", group: "Spiele", dir: "apps", icon: "reversi", title: "Reversi", desc: "Steine einschließen und umdrehen – gegen Gerät, Zufall oder Freund" },
  { id: "spieleabend", group: "Spiele", dir: "apps", icon: "spieleabend", title: "Spieleabend", desc: "Einmal beitreten, viele Spiele, eine Gesamtwertung – online oder am Tisch" },
  { id: "turnier", group: "Spiele", dir: "apps", icon: "turnier", title: "Turnier", desc: "4 bis 8 Leute im K.-o.-System, mit Code – z. B. Schach oder 4 Gewinnt" },
  { id: "imposter", group: "Spiele", dir: "apps", icon: "imposter", title: "Imposter", desc: "Einer kennt das Wort nicht – online, am Tisch oder auf einem Gerät" },
  { id: "stadtland", group: "Spiele", dir: "apps", icon: "stadtland", title: "Stadt, Land, Fluss", desc: "Ein Buchstabe, viele Kategorien, auch Quatsch und eigene – online, am Tisch oder auf Papier" },
  { id: "luegenbecher", group: "Spiele", dir: "apps", icon: "luegenbecher", title: "Lügenbecher", desc: "Verdeckt würfeln, ansagen, schwindeln – online oder allein gegen Bots" },
  { id: "maumau", group: "Spiele", dir: "apps", icon: "maumau", title: "Mau-Mau", desc: "Bube wünscht, Sieben zieht zwei – online oder allein gegen Bots" },
  { id: "bluescreen", group: "Spiele", dir: "apps", icon: "bluescreen", title: "Bluescreen", desc: "Finde den Trojaner, bevor er eure Rechner infiziert" },
  { id: "quiz", group: "Spiele", dir: "apps", icon: "quiz", title: "Live-Quiz", desc: "Eigene Fragen auf dem Beamer, alle antworten am Handy" },
  { id: "montagsmaler", group: "Spiele", dir: "apps", icon: "montagsmaler", title: "Montagsmaler", desc: "Einer zeichnet, alle raten um die Wette" },
  { id: "krakelkette", group: "Spiele", dir: "apps", icon: "krakelkette", title: "Krakelkette", desc: "Stille Post mit Bildern: malen, beschreiben, lachen" },
  { id: "flunkern", group: "Spiele", dir: "apps", icon: "flunkern", title: "Flunker-Lexikon", desc: "Erfindet Erklärungen für seltsame Wörter und findet die echte – online, am Tisch oder auf einem Gerät" },
  { id: "drumherum", group: "Spiele", dir: "apps", icon: "drumherum", title: "Drumherum", desc: "Begriffe erklären in zwei Teams, ohne die verbotenen Wörter zu sagen" },
  { id: "schaetzrunde", group: "Spiele", dir: "apps", icon: "schaetzrunde", title: "Schätzrunde", desc: "Alle schätzen eine Zahl, wer am nächsten liegt, bekommt die meisten Punkte" },
  { id: "funkspruch", group: "Spiele", dir: "apps", icon: "funkspruch", title: "Funkspruch", desc: "Ein Wort, eine Zahl: Zwei Teams suchen ihre geheimen Wörter" },
  { id: "wortbombe", group: "Spiele", dir: "apps", icon: "wortbombe", title: "Wortbombe", desc: "Wort mit der Buchstabenfolge finden, bevor es knallt – online oder auf einem Gerät" },
  { id: "werwolf", group: "Spiele", dir: "apps", icon: "werwolf", title: "Werwolf", desc: "Das Dorf gegen die Werwölfe – online, am Tisch oder als Spielleiter-Hilfe" },
  { id: "ultimate", group: "Spiele", dir: "apps", icon: "ultimate", title: "Ultimate Tic-Tac-Toe", desc: "Neun Felder in einem – gegen Gerät, Zufall oder Freund" },
  { id: "mancala", group: "Spiele", dir: "apps", icon: "mancala", title: "Mancala", desc: "Steine säen und fangen – gegen Gerät, Zufall oder Freund" },
  { id: "kaesekaestchen", group: "Spiele", dir: "apps", icon: "kaesekaestchen", title: "Käsekästchen", desc: "Linien ziehen, Kästchen schließen – gegen Gerät, Zufall oder Freund" },
  { id: "ludo", group: "Spiele", dir: "apps", icon: "ludo", title: "Mensch ärgere dich nicht", desc: "Würfeln, rauswerfen, heimbringen – bis zu 4 Spieler" },
  { id: "backgammon", group: "Spiele", dir: "apps", icon: "backgammon", title: "Backgammon", desc: "Würfeln, ziehen, auswürfeln – gegen Gerät, Zufall oder Freund" },
  { id: "ssp", group: "Spiele", dir: "apps", icon: "ssp", title: "Schere, Stein, Papier", desc: "Wer zuerst 3 Runden gewinnt – gegen Gerät, Zufall oder Freund" },
  { id: "reflex", group: "Spiele", dir: "apps", icon: "reflex", title: "Reflex-Rennen", desc: "Wer tippt schneller? Zu zweit, gegen das Gerät oder online" },
  { id: "mathe", group: "Spiele", dir: "apps", icon: "mathe", title: "Mathe-Duell", desc: "Kopfrechnen um die Wette – zu zweit, gegen das Gerät oder online" },
  { id: "stb", group: "Spiele", dir: "apps", icon: "stb", title: "Shut the Box", desc: "Klappen umlegen mit zwei Würfeln – allein, zu mehreren oder gegen das Gerät" },
  { id: "leiter", group: "Spiele", dir: "apps", icon: "leiter", title: "Leiterspiel", desc: "Leitern hoch, Rutschen runter – gegen Gerät, zu viert oder online" },
  { id: "kartoffel", group: "Spiele", dir: "apps", icon: "kartoffel", title: "Heiße Kartoffel", desc: "Schnell weiterwerfen, bevor sie zu heiß wird" },
  { id: "tauziehen", group: "Spiele", dir: "apps", icon: "tauziehen", title: "Tauziehen", desc: "Wer schneller tippt, zieht das Seil zu sich" },
  { id: "hockey", group: "Spiele", dir: "apps", icon: "hockey", title: "Luft-Hockey", desc: "Puck ins Tor – zu zweit an einem Gerät oder gegen das Gerät" },
  { id: "schlangen", group: "Spiele", dir: "apps", icon: "schlangen", title: "Schlangen-Duell", desc: "Frei kriechen wie bei slither.io, den anderen abschneiden" },
  { id: "zielschiessen", group: "Spiele", dir: "apps", icon: "zielschiessen", title: "Zielschießen", desc: "Bogen spannen und die drehenden Zielscheiben treffen" },
  { id: "schleuder", group: "Spiele", dir: "apps", icon: "schleuder", title: "Schleuder-Puck", desc: "Pucks durchs Loch schießen, bevor der andere es schafft" },
  { id: "slotcars", group: "Spiele", dir: "apps", icon: "slotcars", title: "Slot Cars", desc: "Carrera-Rennen: Gas geben, aber nicht aus der Kurve fliegen" },
  { id: "autoduell", group: "Spiele", dir: "apps", icon: "autoduell", title: "Auto-Duell", desc: "Triff den Kopf des anderen Fahrers, bevor das Wasser steigt" },
  { id: "taxirennen", group: "Spiele", dir: "apps", icon: "taxirennen", title: "Taxi-Rennen", desc: "Spur wechseln, über Autos springen – wer ist zuerst im Ziel?" },
  { id: "western", group: "Spiele", dir: "apps", icon: "western", title: "Western-Duell", desc: "Wer zieht schneller? Zu früh tippen verliert" },
  { id: "sumo", group: "Spiele", dir: "apps", icon: "sumo", title: "Sumo", desc: "Im richtigen Moment vorstoßen und den anderen aus dem Ring schieben" },
  { id: "saebel", group: "Spiele", dir: "apps", icon: "saebel", title: "Säbel", desc: "Früchte zerschneiden – aber nur Früchte!" },
  { id: "kicker", group: "Spiele", dir: "apps", icon: "kicker", title: "Tischfußball", desc: "Stangen schieben, im richtigen Moment schießen" },
  { id: "carrom", group: "Spiele", dir: "apps", icon: "carrom", title: "Carrom", desc: "Steine ins Loch schnippen – zu zweit oder gegen das Gerät" },
  { id: "weristes", group: "Spiele", dir: "apps", icon: "weristes", title: "Wer ist es?", desc: "Geheime Figur erraten – gegen Gerät, Zufall oder Freund" },
  { id: "messer", group: "Spiele", dir: "apps", icon: "messer", title: "Messerwurf", desc: "Messer in den drehenden Stamm werfen, mit Rangliste" },
  { id: "wheelie", group: "Spiele", dir: "apps", icon: "wheelie", title: "Wheelie", desc: "Auf dem Hinterrad so weit wie möglich, mit Rangliste" },
  { id: "holzfaeller", group: "Spiele", dir: "apps", icon: "holzfaeller", title: "Holzfäller", desc: "Baum fällen, ohne vom Ast getroffen zu werden, mit Rangliste" },
  { id: "blockpuzzle", group: "Spiele", dir: "apps", icon: "blockpuzzle", title: "Block-Puzzle", desc: "Teile setzen, volle Reihen abräumen, mit Rangliste" },
  { id: "ringsort", group: "Spiele", dir: "apps", icon: "ringsort", title: "Ringe sortieren", desc: "Farbige Ringe auf die Stäbe sortieren, mit Rangliste" },
  { id: "tagesaufgabe", group: "Spiele", dir: "apps", icon: "tagesaufgabe", title: "Tagesaufgabe", desc: "Jeden Tag ein Rätsel für alle, mit Tagesrangliste" },
  { id: "parkplatz", group: "Spiele", dir: "apps", icon: "parkplatz", title: "Parkplatzchaos", desc: "Autos verschieben, bis dein Auto rauskommt, mit Rangliste" },
  { id: "matheheft", group: "Spiele", dir: "apps", icon: "matheheft", title: "Matheheft-Jagd", desc: "Tropfen sammeln, Radierern ausweichen, mit Rangliste" },
  { id: "popit", group: "Spiele", dir: "apps", icon: "popit", title: "Pop-It", desc: "Leuchtende Blasen drücken, mit Rangliste" },
  { id: "zahlenpaare", group: "Spiele", dir: "apps", icon: "zahlenpaare", title: "Zahlenpaare", desc: "Gleiche Zahlen oder Summe 10 streichen, mit Rangliste" },
  { id: "popitduell", group: "Spiele", dir: "apps", icon: "popitduell", title: "Pop-It zu zweit", desc: "Abwechselnd drücken, wer die letzte Blase drückt, verliert" },
  { id: "happybirds", group: "Spiele", dir: "apps", icon: "happybirds", title: "Happy Birds", desc: "Flattern und den Zacken ausweichen, zu zweit oder gegen das Gerät" },
  { id: "gravityrun", group: "Spiele", dir: "apps", icon: "gravityrun", title: "Gravity Run", desc: "Schwerkraft umdrehen, Kisten und Lücken ausweichen, zu zweit oder gegen das Gerät" },
  { id: "spikes", group: "Spiele", dir: "apps", icon: "spikes", title: "Spikes", desc: "Hinter Steinen vor Spießen in Deckung gehen, zu zweit oder gegen das Gerät" },
  { id: "brokentiles", group: "Spiele", dir: "apps", icon: "brokentiles", title: "Broken Tiles", desc: "Pinguine auf brechendem Eis, zu zweit oder gegen das Gerät" },
  { id: "dame", group: "Spiele", dir: "apps", icon: "dame", title: "Dame", desc: "Klassisches Damespiel nach deutschen Regeln, auch online" },
  { id: "symbole", group: "Spiele", dir: "apps", icon: "symbole", title: "Double", desc: "Das gemeinsame Symbol zweier Karten finden, auch online und mit Rangliste" },
  { id: "animaltower", group: "Spiele", dir: "apps", icon: "animaltower", title: "Animal Tower", desc: "Tiere stapeln, ohne dass der Turm umfällt, allein mit Rangliste oder zu zweit" },
  { id: "schach", group: "Spiele", dir: "apps", icon: "schach", title: "Schach", desc: "Volle Regeln, drei Stufen – gegen Gerät, Zufall oder Freund" },
  { id: "schiffe", group: "Spiele", dir: "apps", icon: "schiffe", title: "Schiffe versenken", desc: "Flotte setzen und versenken – gegen Gerät, Zufall oder Freund" },
  { id: "codeknacken", group: "Spiele", dir: "apps", icon: "codeknacken", title: "Code knacken", desc: "Geheimen Farbcode in zehn Versuchen erraten" },
  { id: "galgen", group: "Spiele", dir: "apps", icon: "galgen", title: "Galgenmännchen", desc: "Wörter raten, auch mit eigenem Wort zu zweit" },
  { id: "mauerbrecher", group: "Spiele", dir: "apps", icon: "mauerbrecher", title: "Mauerbrecher", desc: "Mit Ball und Schläger Steine abräumen" },
  { id: "flattervogel", group: "Spiele", dir: "apps", icon: "flattervogel", title: "Flattervogel", desc: "Antippen zum Flattern, Säulen ausweichen" },
  { id: "farbfolge", group: "Spiele", dir: "apps", icon: "farbfolge", title: "Farbfolge", desc: "Leuchtende Reihenfolge merken und nachtippen" },
  { id: "lichteraus", group: "Spiele", dir: "apps", icon: "lichteraus", title: "Lichter aus", desc: "Knobelrätsel: alle Felder ausschalten" },
  { id: "reaktion", group: "Spiele", dir: "apps", icon: "reaktion", title: "Reaktionstest", desc: "Wie schnell tippst du, wenn es grün wird?" },
  { id: "solitaer", group: "Spiele", dir: "apps", icon: "solitaer", title: "Solitär", desc: "Klassische Patience, 1 oder 3 Karten ziehen" },
  { id: "fuenfwuerfel", group: "Spiele", dir: "apps", icon: "fuenfwuerfel", title: "Fünf Würfel", desc: "Würfelspiel mit Wertungsblock, allein oder zu zweit" },
  { id: "pingpong", group: "Spiele", dir: "apps", icon: "pingpong", title: "Ping-Pong", desc: "Gegen den Computer oder zu zweit am Gerät" },
  { id: "zeichnen", group: "Unterhaltung", dir: "apps", icon: "zeichnen", title: "Zeichenblock", desc: "Mit dem Finger malen, als Bild anzeigen" },
  { id: "gluecksrad", group: "Unterhaltung", dir: "apps", icon: "gluecksrad", title: "Glücksrad", desc: "Eigene Einträge, fair per Zufall gedreht" },
  { id: "laufschrift", group: "Unterhaltung", dir: "apps", icon: "laufschrift", title: "Laufschrift", desc: "Großer Lauftext für Konzert, Abholung, Party" },
  { id: "notizen", group: "Alltag", dir: "apps", icon: "notizen", title: "Notizen", desc: "Notizen schreiben, anheften und durchsuchen" },
  { id: "todo", group: "Alltag", dir: "apps", icon: "todo", title: "To-do-Liste", desc: "Aufgaben mit Priorität abhaken" },
  { id: "listen", group: "Alltag", dir: "apps", icon: "listen", title: "Gemeinsame Listen", desc: "Einkauf und To-do per Link teilen, alle haken live ab" },
  { id: "stoppuhr", group: "Alltag", dir: "apps", icon: "stoppuhr", title: "Stoppuhr", desc: "Zeit messen mit Runden" },
  { id: "timer", group: "Alltag", dir: "apps", icon: "timer", title: "Timer & Pomodoro", desc: "Countdown und Fokus-Intervalle" },
  { id: "wuerfel", group: "Alltag", dir: "apps", icon: "wuerfel", title: "Würfel & Münze", desc: "Würfeln, Münzwurf und Zufallszahlen" },
  { id: "passwort", group: "Alltag", dir: "apps", icon: "passwort", title: "Passwortgenerator", desc: "Sichere Passwörter und PINs, mit Prüfung" },
  { id: "einmal", group: "Alltag", dir: "apps", icon: "einmal", title: "Einmal-Nachricht", desc: "Text oder Datei per Link, nach dem Öffnen gelöscht" },
  { id: "qr", group: "Alltag", dir: "apps", icon: "qr", title: "QR-Code", desc: "Für Links, Texte, WLAN und Kontakte, mit Icon" },
  { id: "einheiten", group: "Alltag", dir: "apps", icon: "einheiten", title: "Einheitenrechner", desc: "Länge, Gewicht, Daten, Temperatur und mehr" },
  { id: "prozent", group: "Alltag", dir: "apps", icon: "prozent", title: "Prozentrechner", desc: "Prozente, Veränderung und Mehrwertsteuer" },
  { id: "trinkgeld", group: "Alltag", dir: "apps", icon: "trinkgeld", title: "Trinkgeldrechner", desc: "Trinkgeld berechnen und Rechnung teilen" },
  { id: "zaehler", group: "Alltag", dir: "apps", icon: "zaehler", title: "Zähler", desc: "Mehrere Strichlisten zum Antippen" },
  { id: "datum", group: "Alltag", dir: "apps", icon: "datum", title: "Datum & Fristen", desc: "Tage zählen, Fristen, Kalenderwoche" },
  { id: "ausgaben", group: "Alltag", dir: "apps", icon: "ausgaben", title: "Ausgaben teilen", desc: "Wer hat was bezahlt, wer schuldet wem wie viel, ohne Konto" },
  { id: "terminfinder", group: "Alltag", dir: "apps", icon: "terminfinder", title: "Terminfinder", desc: "Termine vorschlagen und abstimmen lassen, ohne Konto" },
  { id: "text", group: "Alltag", dir: "apps", icon: "text", title: "Textwerkzeuge", desc: "Zeichen zählen, Base64, URL, SHA-256" },
  { id: "textvergleich", group: "Alltag", dir: "apps", icon: "textvergleich", title: "Text-Vergleich", desc: "Zwei Codes oder Texte auf Unterschiede prüfen" },
  { id: "uebersetzer", group: "Alltag", dir: "apps", icon: "uebersetzer", title: "Übersetzer", desc: "Texte von und nach Deutsch, auf dem eigenen Server übersetzt" },
  { id: "subnetz", group: "Technik & Lernen", dir: "apps", icon: "subnetz", title: "Subnetzrechner", desc: "IPv4-Netze, Masken und Aufteilung" },
  { id: "zahlensysteme", group: "Technik & Lernen", dir: "apps", icon: "zahlensysteme", title: "Zahlensysteme", desc: "Binär, Hex, Dezimal umrechnen und üben" },
  { id: "ports", group: "Technik & Lernen", dir: "apps", icon: "ports", title: "Ports", desc: "Bekannte TCP- und UDP-Ports nachschlagen" },
  { id: "lernkarten", group: "Technik & Lernen", dir: "apps", icon: "lernkarten", title: "Lernkarten Netzwerk", desc: "OSI-Modell, Protokolle, Adressen üben" },
  { id: "phishing", group: "Technik & Lernen", dir: "apps", icon: "phishing", title: "Phishing-Trainer", desc: "Echte von gefälschten Mails unterscheiden, auch für Schulungen am Beamer" },
  { id: "befehle", group: "Technik & Lernen", dir: "apps", icon: "befehle", title: "Befehle", desc: "Spickzettel für Windows und Linux" },
  { id: "buchstabieren", group: "Technik & Lernen", dir: "apps", icon: "buchstabieren", title: "Buchstabieren & Morse", desc: "NATO-Alphabet, deutsche Tafel, Morsecode" }
];
const toolHref = (t, root = ROOT) => root + t.dir + "/" + t.id + "/";

/* ---------- Einstellungen / Theme ---------- */
const settings = Object.assign({}, store.get("settings", {}));
function hexToRgb(h) { h = h.replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&"); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function luminance(hex) { return hexToRgb(hex).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); }
const mql = matchMedia("(prefers-color-scheme: dark)");
/* Design (Holo, Neutral, Metro), Akzentfarbe und Hell/Dunkel kommen zentral aus assets/design.js
   und werden auf der edding-Startseite eingestellt. Hier nur in die CSS-Variablen dieser App übertragen. */
const DESIGN = window.UI ? UI.design : "neutral";
function applyTheme() {
  const r = document.documentElement;
  if (!window.UI) return;
  const c = UI.c;
  r.setAttribute("data-theme", c.dark ? "dark" : "light");
  r.dataset.dark = c.dark ? "1" : "0";
  r.classList.toggle("oled", UI.oled && DESIGN === "neutral" && c.dark);
  const map = { "--bg": c.bg, "--surface": c.sf, "--surface-2": c.sf2, "--text": c.tx, "--muted": c.mu, "--border": c.bd,
    "--accent": c.ac, "--accent-t": c.act, "--on-accent": c.onac, "--accent-soft": c.acs, "--ok": c.ok, "--err": c.err, "--link": c.link };
  for (const k in map) r.style.setProperty(k, map[k]);
  const mt = $('meta[name="theme-color"]'); if (mt) mt.content = c.bg;
}
applyTheme();
if (window.UI) UI.on(applyTheme);
function saveSettings() { store.set("settings", settings); }
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return [h, s * 100, l * 100];
}
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return "#" + f(0) + f(8) + f(4);
}

/* ---------- FPS-Overlay (seitenübergreifend) ---------- */
const fpsCfg = Object.assign({ on: false, pos: 2, color: "#ffffff", bg: "#000000", bgOn: true, bgAlpha: 60, size: 16, radius: 8 }, store.get("fps", {}));
const fpsMeter = {
  frames: [], subs: new Set(), raf: 0, fps: 0,
  tick(t) {
    const f = fpsMeter.frames; f.push(t);
    while (f.length && t - f[0] > 1000) f.shift();
    fpsMeter.fps = f.length;
    fpsMeter.subs.forEach(fn => fn(t));
    fpsMeter.raf = requestAnimationFrame(fpsMeter.tick);
  },
  sub(fn) { fpsMeter.subs.add(fn); if (!fpsMeter.raf) fpsMeter.raf = requestAnimationFrame(fpsMeter.tick); return () => { fpsMeter.subs.delete(fn); if (!fpsMeter.subs.size) { cancelAnimationFrame(fpsMeter.raf); fpsMeter.raf = 0; fpsMeter.frames = []; } }; }
};
let overlayUnsub = null;
function applyOverlay() {
  store.set("fps", fpsCfg);
  let o = $("#fpsOverlay");
  if (!fpsCfg.on) { if (o) o.style.display = "none"; overlayUnsub?.(); overlayUnsub = null; return; }
  if (!o) { o = document.createElement("div"); o.id = "fpsOverlay"; document.body.appendChild(o); }
  const col = fpsCfg.pos % 3, row = Math.floor(fpsCfg.pos / 3);
  const [r, g, b] = hexToRgb(fpsCfg.bg);
  Object.assign(o.style, {
    display: "block", color: fpsCfg.color, fontSize: fpsCfg.size + "px", borderRadius: fpsCfg.radius + "px",
    background: fpsCfg.bgOn ? `rgba(${r},${g},${b},${fpsCfg.bgAlpha / 100})` : "transparent",
    top: row === 0 ? "calc(8px + env(safe-area-inset-top))" : row === 1 ? "50%" : "auto",
    bottom: row === 2 ? "calc(8px + env(safe-area-inset-bottom))" : "auto",
    left: col === 0 ? "8px" : col === 1 ? "50%" : "auto", right: col === 2 ? "8px" : "auto",
    transform: `translate(${col === 1 ? "-50%" : "0"},${row === 1 ? "-50%" : "0"})`
  });
  if (!overlayUnsub) { let last = 0; overlayUnsub = fpsMeter.sub(t => { if (t - last > 250) { last = t; o.textContent = fpsMeter.fps + " FPS"; } }); }
}


/* ---------- Seiten-Grundgerüst ---------- */
// Wurzelpfad der Seite ("../../" bei tools/NAME/, "../" bei einstellungen/, sonst "")
if (typeof ROOT === "undefined") window.ROOT = "";
// Aufräumfunktionen beim Verlassen der Seite (früher: Router-Wechsel)
const cleanup = [];
const onLeave = fn => cleanup.push(fn);
addEventListener("pagehide", () => { cleanup.splice(0).forEach(fn => { try { fn(); } catch {} }); });
// Aus dem Zurück-/Vorwärts-Cache wiederhergestellte Seiten neu laden (Zustand wäre sonst abgeräumt)
addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
// Das FPS-Overlay gilt auf allen Seiten
if (document.body) applyOverlay(); else addEventListener("DOMContentLoaded", applyOverlay);
addEventListener("scroll", () => { const t = $("#top"); if (t) t.classList.toggle("scrolled", scrollY > 4); }, { passive: true });

/* ---------- Als App installieren (PWA) ---------- */
if ("serviceWorker" in navigator && isSecureContext) {
  addEventListener("load", () => navigator.serviceWorker.register(ROOT + "sw.js").catch(() => {}));
}
// Chrome/Edge/Android: Installationsangebot merken und über installApp() auslösen
const install = {
  prompt: null,
  get standalone() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; },
  get ios() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); },
  subs: new Set(),
  notify() { this.subs.forEach(fn => { try { fn(); } catch {} }); }
};
addEventListener("beforeinstallprompt", e => { e.preventDefault(); install.prompt = e; install.notify(); });
addEventListener("appinstalled", () => { install.prompt = null; toast("Als App installiert"); install.notify(); });
async function installApp() {
  if (!install.prompt) return false;
  install.prompt.prompt();
  const { outcome } = await install.prompt.userChoice;
  install.prompt = null; install.notify();
  return outcome === "accepted";
}

/* ---------- Helfer für Apps und Spiele ---------- */
// Zufall über crypto.getRandomValues, gleichverteilt (Ablehnungsverfahren gegen Modulo-Verzerrung)
function randU32() { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; }
function rnd(n) { const lim = 2 ** 32 - (2 ** 32 % n); let x; do x = randU32(); while (x >= lim); return x % n; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const pad = (n, len = 2) => String(n).padStart(len, "0");
// ms → "1:02:03" bzw. "02:03", mit tenths ",4"
function fmtDur(ms, tenths) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  const out = (h ? h + ":" + pad(m) : pad(m)) + ":" + pad(s % 60);
  return tenths ? out + "," + Math.floor(ms % 1000 / 100) : out;
}
// "1.234,5" oder "1234.5" → Zahl, sonst NaN
function parseNum(v) {
  v = String(v ?? "").replace(/[\s ']/g, "");
  if (v.includes(",")) v = v.replace(/\./g, "").replace(",", ".");
  return /^[+\-]?(\d+\.?\d*|\.\d+)(e[+\-]?\d+)?$/i.test(v) ? parseFloat(v) : NaN;
}
// Löst sofort beim Antippen aus; mit repeat (ms) wiederholt beim Halten
function onPress(el, fn, repeat) {
  let t1, t2;
  const stop = () => { clearTimeout(t1); clearInterval(t2); };
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", e => {
    if (e.button > 0) return;
    e.preventDefault(); stop(); fn(e);
    if (repeat) t1 = setTimeout(() => { t2 = setInterval(fn, repeat); }, 280);
  });
  addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
}
// Wischgeste: fn("left" | "right" | "up" | "down")
function onSwipe(el, fn, minDist = 24) {
  let sx = 0, sy = 0, active = false;
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", e => { sx = e.clientX; sy = e.clientY; active = true; });
  addEventListener("pointerup", e => {
    if (!active) return; active = false;
    const dx = e.clientX - sx, dy = e.clientY - sy, ax = Math.abs(dx), ay = Math.abs(dy);
    if (Math.max(ax, ay) >= minDist) fn(ax > ay ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  });
  addEventListener("pointercancel", () => { active = false; });
}
// Pfeiltasten und WASD: fn("left" | ...)
function onArrows(fn) {
  const K = { ArrowLeft: "left", ArrowUp: "up", ArrowRight: "right", ArrowDown: "down", a: "left", w: "up", d: "right", s: "down" };
  addEventListener("keydown", e => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = K[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (k) { e.preventDefault(); fn(k, e); }
  });
}
// Signal am Ende eines Timers: Vibration, Ton, Blinken
let audioCtx = null;
function beep(times = 3) {
  try { navigator.vibrate?.([300, 150, 300, 150, 300]); } catch {}
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + i * .45;
      o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(.25, t0); g.gain.setValueAtTime(0, t0 + .3);
      o.start(t0); o.stop(t0 + .32);
    }
  } catch {}
  let n = 0;
  const iv = setInterval(() => { document.body.classList.toggle("alarm", n % 2 === 0); if (++n >= times * 2) { clearInterval(iv); document.body.classList.remove("alarm"); } }, 350);
}

/* ---------- Töne ----------
   Alle Töne entstehen live per WebAudio, es gibt keine Sounddateien. Ein/Aus und Lautstärke gelten für alle Apps
   (Schlüssel st.snd = {on, vol}; vol 0 = Leise, 1 = Mittel, 2 = Laut; Standard: an, Mittel).
   Im Hintergrund (Tab verdeckt) bleibt alles stumm.
     SND.play("zug")          spielt einen Ton (Namen siehe SND_LIB), optional SND.play("wuerfel", {n: 2}); {delay: s} verzögert, {vol: 0–1} leiser
     SND.pen("fein")           Dauerton für den Zeichenblock: .move(px pro ms), .stop()
     SND.loop("summen")       Dauerton (Namen siehe SND_LOOP) -> {stop} oder null
     SND.end(true|false|null)  Spielende: gewonnen / verloren / unentschieden
     SND.fx((ac, out, t) => …) eigener Klang;  SND.on() / SND.set({on, vol}) / SND.cfg()
   Spiele in SND_APPS bekommen in der Kopfzeile einen Lautsprecher-Knopf (gilt für alle Apps).
   SND_LIB-Einträge bekommen (ac, out, t, o): ac = AudioContext, out = Ziel-Knoten, t = Startzeit. */
const SND_LIB = (() => {
  let nb = null;
  // 1 s weißes Rauschen, einmal pro AudioContext
  const noiseBuf = ac => {
    if (nb && nb.sampleRate === ac.sampleRate && nb._ac === ac) return nb;
    nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); nb._ac = ac;
    const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return nb;
  };
  // Einzelton mit Hüllkurve; f2 = Zielfrequenz (Gleiten)
  function tone(ac, out, t, f, dur, { type = "sine", vol = .5, f2 = 0, att = .005, curve = "exp" } = {}) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + att);
    if (curve === "exp") g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    else { g.gain.setValueAtTime(vol, t + dur * .7); g.gain.linearRampToValueAtTime(0.0001, t + dur); }
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02);
  }
  // Gefiltertes Rauschen; ff2 = Ziel-Filterfrequenz
  function noise(ac, out, t, dur, { vol = .5, ft = "bandpass", ff = 2000, ff2 = 0, q = 1, att = .002 } = {}) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf(ac); f.type = ft; f.frequency.setValueAtTime(ff, t); f.Q.value = q;
    if (ff2) f.frequency.exponentialRampToValueAtTime(ff2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  }
  const notes = (ac, out, t, fs, step, dur, opt) => fs.forEach((f, i) => tone(ac, out, t + i * step, f, dur, opt));
  // Holz auf Holz: kurzer heller Anschlag + dumpfer Körper
  const clack = (ac, out, t, k = 1, v = 1) => {
    noise(ac, out, t, .035, { vol: .7 * v, ff: 2400 * k, q: 4 });
    tone(ac, out, t, 520 * k, .06, { vol: .35 * v, f2: 380 * k });
    tone(ac, out, t, 190 * k, .09, { vol: .3 * v, f2: 140 * k });
  };
  const L = {
    /* --- Brettspiele (dezent, „echt“) --- */
    zug: (ac, o, t) => clack(ac, o, t),
    schlag: (ac, o, t) => { clack(ac, o, t, 1.1, .8); clack(ac, o, t + .07, .85, 1.1); },
    rochade: (ac, o, t) => { clack(ac, o, t); clack(ac, o, t + .16, 1.08); },
    schach: (ac, o, t) => { clack(ac, o, t); tone(ac, o, t + .05, 880, .5, { vol: .22 }); tone(ac, o, t + .05, 1320, .4, { vol: .12 }); },
    stein: (ac, o, t) => { noise(ac, o, t, .05, { vol: .6, ff: 1500, q: 2 }); tone(ac, o, t, 260, .1, { vol: .35, f2: 180 }); },
    linie: (ac, o, t) => noise(ac, o, t, .12, { vol: .4, ft: "highpass", ff: 2500, ff2: 5000, att: .03 }),
    wuerfel: (ac, o, t, p = {}) => {
      const n = p.n || 1; let x = t;
      for (let i = 0; i < 7 + n * 2; i++) { const k = .8 + Math.random() * .7; for (let j = 0; j < n; j++) clack(ac, o, x + j * .013, k * 1.2, .55 + Math.random() * .35); x += .04 + i * .012 + Math.random() * .03; }
    },
    muenze: (ac, o, t) => {
      [0, .22, .38, .5, .58, .63].forEach((d, i) => {
        const v = .3 * (1 - i * .14);
        tone(ac, o, t + d, 2093, .5 - i * .06, { vol: v }); tone(ac, o, t + d, 2960, .35 - i * .04, { vol: v * .6 }); tone(ac, o, t + d, 5200, .15, { vol: v * .25 });
      });
    },
    karte: (ac, o, t) => noise(ac, o, t, .09, { vol: .45, ft: "highpass", ff: 1800, ff2: 4500, att: .015 }),
    ratsche: (ac, o, t) => { noise(ac, o, t, .02, { vol: .6, ff: 3200, q: 5 }); tone(ac, o, t, 1800, .02, { vol: .12 }); },
    klick: (ac, o, t) => { tone(ac, o, t, 1100, .03, { vol: .22, f2: 700 }); noise(ac, o, t, .012, { vol: .2, ff: 4000, q: 2 }); },
    plop: (ac, o, t) => tone(ac, o, t, 190 + Math.random() * 20, .12, { vol: .6, f2: 540, att: .003 }),   // Pop-It: weicher Plop, tief nach hoch
    tropfen: (ac, o, t) => { const k = .96 + Math.random() * .08; tone(ac, o, t, 480 * k, .07, { vol: .26, f2: 1300 * k, att: .003 }); },   // Matheheft-Jagd: Tintentropfen, „Blubb“
    pop: (ac, o, t) => tone(ac, o, t, 700 + Math.random() * 150, .09, { vol: .5, f2: 140, att: .002 }),
    /* --- Schiffe versenken --- */
    platsch: (ac, o, t) => {
      noise(ac, o, t, .55, { vol: .55, ft: "lowpass", ff: 3500, ff2: 300, att: .01 });
      [0, .08, .17].forEach((d, i) => tone(ac, o, t + .05 + d, 900 - i * 180, .07, { vol: .12, f2: 1500 - i * 200 }));
    },
    explosion: (ac, o, t) => {
      noise(ac, o, t, 1.1, { vol: .7, ft: "lowpass", ff: 1600, ff2: 60, att: .005 });
      tone(ac, o, t, 90, .6, { vol: .6, f2: 30 });
    },
    versenkt: (ac, o, t) => {
      L.explosion(ac, o, t);
      tone(ac, o, t + .35, 330, 1.1, { type: "triangle", vol: .18, f2: 70 });
      noise(ac, o, t + .5, 1, { vol: .25, ft: "lowpass", ff: 900, ff2: 150, att: .3 });
    },
    /* --- Spielende / Ansagen --- */
    sieg: (ac, o, t) => { notes(ac, o, t, [523, 659, 784], .11, .25, { type: "triangle", vol: .3 }); tone(ac, o, t + .33, 1047, .7, { type: "triangle", vol: .32 }); tone(ac, o, t + .33, 1319, .6, { vol: .1 }); },
    niederlage: (ac, o, t) => { notes(ac, o, t, [392, 311], .22, .3, { type: "triangle", vol: .28 }); tone(ac, o, t + .44, 262, .7, { type: "triangle", vol: .28, f2: 247 }); },
    remis: (ac, o, t) => { tone(ac, o, t, 523, .3, { type: "triangle", vol: .25 }); tone(ac, o, t + .2, 523, .5, { type: "triangle", vol: .22 }); },
    dran: (ac, o, t) => { tone(ac, o, t, 784, .45, { vol: .28 }); tone(ac, o, t + .18, 659, .6, { vol: .25 }); },
    tick: (ac, o, t) => tone(ac, o, t, 880, .1, { vol: .3 }),
    los: (ac, o, t) => { tone(ac, o, t, 1319, .35, { vol: .32 }); tone(ac, o, t, 659, .35, { vol: .15 }); },
    /* --- Arcade (Retro) --- */
    schuss: (ac, o, t) => tone(ac, o, t, 1400, .16, { type: "square", vol: .26, f2: 180 }),
    treffer: (ac, o, t) => { noise(ac, o, t, .18, { vol: .5, ft: "lowpass", ff: 3000, ff2: 200 }); tone(ac, o, t, 220, .14, { type: "square", vol: .22, f2: 55 }); },
    punkt: (ac, o, t) => { tone(ac, o, t, 988, .07, { type: "square", vol: .22, curve: "lin" }); tone(ac, o, t + .07, 1319, .2, { type: "square", vol: .22 }); },
    sprung: (ac, o, t) => tone(ac, o, t, 280, .14, { type: "square", vol: .22, f2: 760 }),
    flattern: (ac, o, t) => { tone(ac, o, t, 420, .09, { type: "triangle", vol: .25, f2: 820 }); noise(ac, o, t, .06, { vol: .15, ff: 1800, q: .8 }); },
    abprall: (ac, o, t) => tone(ac, o, t, 520, .05, { type: "square", vol: .26, curve: "lin" }),
    wand: (ac, o, t) => tone(ac, o, t, 260, .05, { type: "square", vol: .26, curve: "lin" }),
    reihe: (ac, o, t) => notes(ac, o, t, [523, 659, 784, 1047, 1319], .05, .12, { type: "square", vol: .20 }),
    aus: (ac, o, t) => { notes(ac, o, t, [392, 330, 262], .16, .18, { type: "square", vol: .22, curve: "lin" }); tone(ac, o, t + .48, 196, .6, { type: "square", vol: .22, f2: 98 }); },
    bonus: (ac, o, t) => notes(ac, o, t, [784, 988, 1175, 1568], .045, .1, { type: "square", vol: .18 }),
    zisch: (ac, o, t) => noise(ac, o, t, .22, { vol: .45, ft: "bandpass", ff: 1200, ff2: 5000, q: 1.5, att: .04 }),
    /* --- Bluescreen --- */
    schritt1: (ac, o, t) => { noise(ac, o, t, .05, { vol: .22, ft: "lowpass", ff: 520, ff2: 180, q: .7, att: .004 }); tone(ac, o, t, 105, .055, { vol: .16, f2: 70 }); noise(ac, o, t + .012, .018, { vol: .05, ff: 2600, q: 1.5 }); },
    schritt2: (ac, o, t) => { noise(ac, o, t, .05, { vol: .2, ft: "lowpass", ff: 640, ff2: 200, q: .7, att: .004 }); tone(ac, o, t, 122, .055, { vol: .14, f2: 80 }); noise(ac, o, t + .012, .018, { vol: .04, ff: 3100, q: 1.5 }); },
    stecker: (ac, o, t) => { noise(ac, o, t, .05, { vol: .3, ff: 1900, ff2: 3200, q: 1.2, att: .02 }); noise(ac, o, t + .06, .025, { vol: .7, ff: 2100, q: 4 }); tone(ac, o, t + .06, 340, .07, { vol: .35, f2: 210 }); tone(ac, o, t + .1, 1568, .12, { vol: .1 }); },
    falsch: (ac, o, t) => { tone(ac, o, t, 150, .11, { type: "square", vol: .16, curve: "lin" }); tone(ac, o, t + .13, 120, .16, { type: "square", vol: .16, curve: "lin" }); },
    wischen: (ac, o, t) => noise(ac, o, t, .16, { vol: .3, ff: 1500 + Math.random() * 500, ff2: 3600, q: .9, att: .05 }),
    luefteran: (ac, o, t) => { tone(ac, o, t, 60, 1.4, { type: "triangle", vol: .22, f2: 190, att: .5, curve: "lin" }); noise(ac, o, t, 1.5, { vol: .3, ft: "bandpass", ff: 260, ff2: 1300, q: .7, att: .7 }); },
    platteraus: (ac, o, t) => { noise(ac, o, t, .18, { vol: .32, ff: 900, ff2: 2300, q: 1.6, att: .05 }); noise(ac, o, t + .17, .025, { vol: .5, ff: 1500, q: 3 }); },
    platterein: (ac, o, t) => { noise(ac, o, t, .16, { vol: .32, ff: 2300, ff2: 900, q: 1.6, att: .04 }); clack(ac, o, t + .16, .75, .9); tone(ac, o, t + .3, 1175, .09, { vol: .16 }); tone(ac, o, t + .39, 1568, .14, { vol: .16 }); },
    hebel: (ac, o, t) => { noise(ac, o, t, .02, { vol: .7, ff: 2800, q: 3 }); tone(ac, o, t, 240, .08, { vol: .4, f2: 130 }); noise(ac, o, t + .035, .03, { vol: .35, ff: 1200, q: 2 }); },
    stroman: (ac, o, t) => { clack(ac, o, t, .6, 1.2); tone(ac, o, t + .06, 50, .9, { type: "sawtooth", vol: .16, f2: 100, att: .1 }); tone(ac, o, t + .06, 200, .9, { vol: .16, f2: 400, att: .25 }); },
    kassette: (ac, o, t) => { clack(ac, o, t, .9, .6); noise(ac, o, t + .05, .03, { vol: .3, ff: 3400, q: 3 }); clack(ac, o, t + .1, 1.15, .4); },
    tasse: (ac, o, t) => { tone(ac, o, t, 2350, .16, { vol: .16 }); tone(ac, o, t, 3720, .1, { vol: .08 }); tone(ac, o, t, 300, .06, { vol: .3, f2: 200 }); },
    schalter: (ac, o, t) => { noise(ac, o, t, .016, { vol: .55, ff: 3400, q: 3 }); tone(ac, o, t, 420, .04, { vol: .3, f2: 260 }); },
    generator: (ac, o, t) => { [0, .13, .26].forEach((d, i) => tone(ac, o, t + d, 62 + i * 9, .1, { type: "sawtooth", vol: .3 })); tone(ac, o, t + .4, 74, .9, { type: "sawtooth", vol: .24, f2: 98, att: .06, curve: "lin" }); noise(ac, o, t + .4, .9, { vol: .18, ft: "lowpass", ff: 500, att: .1 }); },
    ventil: (ac, o, t) => { const k = .9 + Math.random() * .25; tone(ac, o, t, 620 * k, .14, { type: "triangle", vol: .11, f2: 880 * k, att: .04 }); noise(ac, o, t, .12, { vol: .14, ff: 1700 * k, q: 6, att: .04 }); },
    wasser: (ac, o, t) => { noise(ac, o, t, 1.3, { vol: .34, ft: "bandpass", ff: 500, ff2: 1600, q: .6, att: .3 }); for (let i = 0; i < 6; i++) tone(ac, o, t + .15 + i * .14, 420 + Math.random() * 500, .07, { vol: .08, f2: 1100 + Math.random() * 400 }); },
    rechneraus: (ac, o, t) => { noise(ac, o, t, .06, { vol: .6, ft: "highpass", ff: 1500 }); for (let i = 0; i < 6; i++) tone(ac, o, t + .05 + i * .055, [880, 233, 740, 185, 587, 147][i], .05, { type: "square", vol: .2, curve: "lin" }); tone(ac, o, t + .4, 330, 1.15, { type: "sawtooth", vol: .22, f2: 38 }); tone(ac, o, t + .4, 311, 1.15, { type: "square", vol: .1, f2: 35 }); tone(ac, o, t + 1.45, 58, .45, { vol: .5, f2: 34 }); },
    alarm: (ac, o, t) => { [0, .34, .68].forEach(d => { tone(ac, o, t + d, 622, .16, { type: "square", vol: .19, curve: "lin" }); tone(ac, o, t + d, 932, .16, { type: "triangle", vol: .16, curve: "lin" }); tone(ac, o, t + d + .17, 466, .16, { type: "square", vol: .19, curve: "lin" }); tone(ac, o, t + d + .17, 698, .16, { type: "triangle", vol: .16, curve: "lin" }); }); },
    hitze: (ac, o, t) => { tone(ac, o, t, 440, .2, { type: "square", vol: .13, f2: 520, curve: "lin", att: .02 }); tone(ac, o, t, 220, .22, { type: "triangle", vol: .22, curve: "lin", att: .02 }); },
    lichtaus: (ac, o, t) => { clack(ac, o, t, .55, 1.1); tone(ac, o, t + .04, 240, .95, { type: "triangle", vol: .3, f2: 42 }); noise(ac, o, t + .04, .7, { vol: .14, ft: "lowpass", ff: 1200, ff2: 100 }); },
    lichtan: (ac, o, t) => { clack(ac, o, t, .7, .9); [0, .07, .19].forEach(d => noise(ac, o, t + .08 + d, .03, { vol: .22, ff: 4200, q: 3 })); tone(ac, o, t + .3, 220, .4, { type: "triangle", vol: .18, f2: 440, att: .05 }); },
    nachricht: (ac, o, t) => { tone(ac, o, t, 660, .06, { vol: .17 }); tone(ac, o, t + .055, 990, .11, { vol: .15 }); },
    stimme: (ac, o, t) => { tone(ac, o, t, 200, .07, { vol: .34, f2: 120 }); noise(ac, o, t, .035, { vol: .3, ff: 900, q: 1.5 }); },
    sekunde: (ac, o, t) => { noise(ac, o, t, .014, { vol: .4, ff: 2600, q: 6 }); tone(ac, o, t, 1250, .035, { vol: .2, f2: 900 }); },
    letzte: (ac, o, t) => { noise(ac, o, t, .014, { vol: .45, ff: 3200, q: 6 }); tone(ac, o, t, 1660, .16, { vol: .22 }); },
    kommt: (ac, o, t) => { tone(ac, o, t, 392, .1, { type: "triangle", vol: .24 }); tone(ac, o, t + .09, 587, .2, { type: "triangle", vol: .24 }); }
  };
  return L;
})();
// Dauertöne für SND.loop: (ac, out) => stop()
const SND_LOOP = {
  summen: (ac, out) => {
    const g = ac.createGain(), teile = [], b = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = b.getChannelData(0); let x = 0;
    for (let i = 0; i < d.length; i++) { x = x * .97 + (Math.random() * 2 - 1) * .03; d[i] = x * 5; }
    for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[d.length - 4000 + i] * (1 - k); }   // Anfang und Ende gehen ineinander über
    const r = ac.createBufferSource(); r.buffer = b; r.loop = true; r.loopEnd = (d.length - 4000) / ac.sampleRate; const rg = ac.createGain(); rg.gain.value = .075; r.connect(rg); rg.connect(g); teile.push(r);
    [[100, .02], [150.4, .012], [201, .007]].forEach(([f, v]) => { const s = ac.createOscillator(), sg = ac.createGain(); s.frequency.value = f; s.type = "triangle"; sg.gain.value = v; s.connect(sg); sg.connect(g); teile.push(s); });
    g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(1, ac.currentTime + 1.2); g.connect(out); teile.forEach(s => s.start());
    return () => { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, .15); setTimeout(() => teile.forEach(s => { try { s.stop(); } catch (e) {} }), 900); };
  },
  // Kaffee läuft ein
  kaffee: (ac, out) => {
    const g = ac.createGain(), b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const r = ac.createBufferSource(), f = ac.createBiquadFilter(), s = ac.createOscillator(), sg = ac.createGain(); r.buffer = b; r.loop = true; f.type = "bandpass"; f.frequency.setValueAtTime(700, ac.currentTime); f.frequency.linearRampToValueAtTime(1700, ac.currentTime + 2); f.Q.value = 1.4;
    s.type = "sawtooth"; s.frequency.value = 55; sg.gain.value = .07; r.connect(f); f.connect(g); s.connect(sg); sg.connect(g); g.gain.value = 0.0001; g.gain.linearRampToValueAtTime(.32, ac.currentTime + .08); g.connect(out); r.start(); s.start();
    return () => { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, .05); setTimeout(() => { try { r.stop(); s.stop(); } catch (e) {} }, 500); };
  }
};

const SND = (() => {
  const VOL = [.3, .6, 1];
  let ac = null, out = null;
  const cfg = () => { const c = store.get("snd", null) || {}; return { on: c.on !== false, vol: VOL[c.vol] != null ? c.vol : 1 }; };
  function ctx() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      try { ac = new AC(); } catch { return null; }
      out = ac.createGain(); const comp = ac.createDynamicsCompressor();
      out.connect(comp); comp.connect(ac.destination);
    }
    if (ac.state === "suspended" && !document.hidden) ac.resume().catch(() => {});
    out.gain.value = VOL[cfg().vol];
    return ac;
  }
  // Browser geben Ton erst nach einer Berührung/Taste frei
  const unlock = () => { if (cfg().on) ctx(); };
  ["pointerdown", "touchend", "keydown"].forEach(e => addEventListener(e, unlock, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); else if (cfg().on) ac.resume().catch(() => {}); });
  function play(name, opt) {
    const f = SND_LIB[name]; if (!f || !cfg().on || document.hidden) return;
    const a = ctx(); if (!a) return;
    let o = out;
    if (opt && opt.vol != null) { o = a.createGain(); o.gain.value = Math.max(0, Math.min(1, opt.vol)); o.connect(out); }
    try { f(a, o, a.currentTime + .01 + ((opt && opt.delay) || 0), opt || {}); } catch {}
  }
  // Zeichenblock: Rauschen, dessen Lautstärke dem Strichtempo folgt
  const PEN = {
    fein: { ft: "bandpass", f: 7500, q: .8, v: .22 },
    mittel: { ft: "bandpass", f: 6000, q: .7, v: .25 },
    dick: { ft: "bandpass", f: 4600, q: .6, v: .27 },
    marker: { ft: "bandpass", f: 3200, q: .5, v: .3 },
    radierer: { ft: "lowpass", f: 700, q: .5, v: 1, grain: 1 }
  };
  function pen(kind) {
    const p = PEN[kind] || PEN.mittel, none = { move() {}, stop() {} };
    if (!cfg().on || document.hidden) return none;
    const a = ctx(); if (!a) return none;
    const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
    const b = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = b.getChannelData(0);
    // Stifte: gleichmäßiges Zischen; Radierer: körnig (Gummi auf Papier)
    for (let i = 0, k = 1; i < d.length; i++) { if (p.grain && i % 180 === 0) k = .5 + Math.random(); d[i] = (Math.random() * 2 - 1) * k; }
    s.buffer = b; s.loop = true; fl.type = p.ft; fl.frequency.value = p.f; fl.Q.value = p.q;
    g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(out); s.start();
    let done = false;
    return {
      move(v) {
        if (done) return;
        const now = a.currentTime, x = Math.min(1, Math.max(0, v) / 1.6);
        if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(now); else g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(p.v * .5 * Math.sqrt(x), now, p.grain ? .03 : .06);
        g.gain.setTargetAtTime(0, now + .12, .08); // Stift steht still -> leiser
        fl.frequency.setTargetAtTime(p.f * (.9 + x * .2), now, .1);
      },
      stop() {
        if (done) return; done = true;
        g.gain.setTargetAtTime(0, a.currentTime, .03);
        setTimeout(() => { try { s.stop(); s.disconnect(); } catch {} }, 300);
      }
    };
  }
  const set = c => { store.set("snd", Object.assign({}, store.get("snd", {}), c)); if (ac) { out.gain.value = VOL[cfg().vol]; if (cfg().on) ctx(); else ac.suspend().catch(() => {}); } };
  // Dauerton (SND_LOOP); null, wenn gerade kein Ton möglich ist
  function loop(name) { const f = SND_LOOP[name]; if (!f || !cfg().on || document.hidden) return null; const a = ctx(); if (!a) return null; try { return { stop: f(a, out) }; } catch { return null; } }
  // eigener Klang (z. B. Farbfolge): fn(ac, out, t)
  function fx(fn) { if (!cfg().on || document.hidden) return; const a = ctx(); if (!a) return; try { fn(a, out, a.currentTime + .01); } catch {} }
  // Spielende: w = true gewonnen, false verloren, null unentschieden
  const end = w => play(w == null ? "remis" : w ? "sieg" : "niederlage");
  return { play, pen, loop, fx, end, cfg, set, on: () => cfg().on, names: () => Object.keys(SND_LIB) };
})();
window.SND = SND;   // für ES5-Skripte, die w.SND prüfen (duell.js)

// Apps mit Tönen: Lautsprecher-Knopf in der Kopfzeile
const SND_APPS = ["spieleabend", "turnier", "bluescreen", "quiz", "montagsmaler", "krakelkette", "drumherum", "funkspruch", "wortbombe", "schaetzrunde", "stadtland", "flunkern", "maumau", "luegenbecher", "schach", "dame", "reversi", "mancala", "backgammon", "ludo", "leiter", "tictactoe", "ultimate", "vierreihe",
  "kaesekaestchen", "weristes", "carrom", "stb", "fuenfwuerfel", "schiffe", "zeichnen", "farbfolge",
  "autoduell", "brokentiles", "gravityrun", "happybirds", "hockey", "kartoffel", "kicker", "mathe", "popitduell", "reflex",
  "saebel", "schlangen", "schleuder", "slotcars", "spikes", "sumo", "symbole", "tauziehen", "taxirennen", "western", "zielschiessen",
  "asteroiden", "snake", "tetris", "mauerbrecher", "flattervogel", "pingpong", "bubbles", "messer", "holzfaeller", "wheelie", "animaltower", "blockpuzzle",
  "minesweeper", "2048", "sudoku", "memory", "solitaer", "popit", "ringsort", "parkplatz", "tagesaufgabe", "matheheft", "zahlenpaare", "codeknacken", "galgen", "schiebepuzzle", "lichteraus", "reaktion", "wuerfel", "gluecksrad", "zaehler"];
const SPK = on => I('<path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor"/>' + (on ? '<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>' : '<path d="M16 9l5 6M21 9l-5 6"/>'));
function initSndBtn() {
  const m = /\/apps\/([^/]+)\/(index\.html)?$/.exec(location.pathname), hd = $("header.top .wrap");
  if (!m || !hd || ROOT !== "../../" || !SND_APPS.includes(decodeURIComponent(m[1])) || $("#sndBtn")) return;
  const b = document.createElement("button");
  b.className = "iconbtn"; b.id = "sndBtn";
  const upd = () => { const on = SND.on(); b.innerHTML = SPK(on); b.setAttribute("aria-pressed", on); b.title = on ? "Ton aus" : "Ton an"; b.setAttribute("aria-label", b.title); };
  b.onclick = () => { const on = !SND.on(); SND.set({ on }); upd(); if (on) SND.play("klick"); toast(on ? "Ton an" : "Ton aus"); };
  upd();
  hd.insertBefore(b, $("#favBtn") || $("#fsBtn") || hd.querySelector('a[href$="einstellungen/"]'));
}

/* ---------- Vollbild (App-Seiten unter apps/) ----------
   Ein Knopf in der Kopfzeile blendet Kopfzeile und Hilfetexte (.help) aus; Spiele passen ihr Feld
   mit fitWidth/availHeight an die Fensterhöhe an. Wo möglich zusätzlich echtes Vollbild.
   Kann der Browser echtes Vollbild, folgt die Ansicht ihm (Wunsch vom 21.12.2026): Beendet das Gerät es, kommt sofort die normale
   Ansicht zurück, und jede Seite startet normal, weil der Browser es bei jedem Seitenwechsel beendet.
   Ohne echtes Vollbild bleibt die Ansicht wie gewählt und gilt für alle Apps (Schlüssel st.fs). */
const isApp = ROOT === "../../" && /\/apps\/[^/]+\/(index\.html)?$/.test(location.pathname);
const canFs = !!document.fullscreenEnabled;
let fsOn = isApp && !canFs && !!store.get("fs", false), fsReal = false;
const isFs = () => fsOn;
if (isApp) document.documentElement.classList.toggle("fs", fsOn);
// Nutzbare Inhaltsbreite für Spielfelder (Breite von <main> ohne Innenabstand)
function contentWidth() {
  const m = $("main");
  if (!m) return Math.max(160, Math.min(innerWidth, 760) - 32);
  const cs = getComputedStyle(m);
  return Math.max(160, m.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0));
}
// Höhe, die ein Spielfeld bekommen darf: Fensterhöhe minus alles andere auf der Seite (.fsx darf darunter liegen)
function availHeight(board) {
  const vh = innerHeight;
  if (!board || !document.body) return vh;
  // Mindesthöhe der Vollbild-Zentrierung beim Messen abschalten, sonst zählt der Leerraum als "belegt"
  const root = document.documentElement; root.classList.add("fs-measure");
  let other = document.body.offsetHeight - board.offsetHeight;
  $$(".fsx").forEach(x => { const cs = getComputedStyle(x); other -= x.offsetHeight + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0); });
  root.classList.remove("fs-measure");
  return Math.max(120, vh - other - 4);
}
// Breite eines Spielfelds mit Seitenverhältnis aspect (Höhe/Breite); im Vollbild zusätzlich höhenbegrenzt
function fitWidth(maxW, aspect, board, minW) {
  const W = Math.min(contentWidth(), maxW || 1e5);
  if (board && (fsOn || (W > 728 && document.documentElement.classList.contains("breit")))) {
    // Breite Seite (Verwaltung → Seitenbreite): nicht höher als das Fenster, aber nie kleiner als minW (sonst: als bei normaler Breite)
    return Math.max(fsOn ? 160 : minW || 728, Math.min(W, Math.floor(availHeight(board) / aspect)));
  }
  return W;
}
// Spielfelder mit data-fit="Höhe/Breite" werden im Vollbild in der Breite so begrenzt, dass sie in die Fensterhöhe passen
function fitBoards() {
  $$("[data-fit]").forEach(b => {
    if (!fsOn) { b.style.maxWidth = ""; return; }
    b.style.maxWidth = "";
    b.style.maxWidth = Math.max(160, Math.floor(availHeight(b) / (parseFloat(b.dataset.fit) || 1))) + "px";
  });
}
addEventListener("resize", fitBoards);
// Im Vollbild den Inhalt senkrecht mittig setzen (freie Höhe je zur Hälfte oben und unten)
function centerFs() {
  const root = document.documentElement;
  if (!fsOn || !document.body) { root.style.removeProperty("--fs-center"); return; }
  root.classList.add("fs-measure");
  const h = document.body.offsetHeight;
  root.classList.remove("fs-measure");
  root.style.setProperty("--fs-center", Math.max(0, Math.floor((innerHeight - h) / 2)) + "px");
}
addEventListener("resize", centerFs);
const relayout = () => dispatchEvent(new Event("resize"));
function setFs(on) {
  fsOn = on; if (!canFs) store.set("fs", on);
  document.documentElement.classList.toggle("fs", on);
}
// Echtes Vollbild ist zu Ende (Gerät, Esc, Zurück-Taste): Ansicht zurückschalten
function syncFs() {
  if (document.fullscreenElement) { fsReal = true; return; }
  if (!fsReal) return;
  fsReal = false;
  if (fsOn) { setFs(false); relayout(); setTimeout(relayout, 350); }
}
if (isApp && canFs) ["fullscreenchange", "visibilitychange"].forEach(e => document.addEventListener(e, syncFs));
function toggleFs() {
  setFs(!fsOn);
  const el = document.documentElement;
  try {
    if (fsOn) el.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  } catch {}
  scrollTo(0, 0); relayout(); setTimeout(relayout, 350);
}
function initFs() {
  const hd = $("header.top .wrap");
  if (!isApp || !hd) return;
  const b = document.createElement("button");
  b.className = "iconbtn"; b.id = "fsBtn"; b.setAttribute("aria-label", "Vollbild"); b.title = "Vollbild";
  b.innerHTML = I('<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>');
  hd.insertBefore(b, hd.querySelector('a[href$="einstellungen/"]'));
  const x = document.createElement("button");
  x.id = "fsExit"; x.setAttribute("aria-label", "Vollbild beenden"); x.title = "Vollbild beenden";
  x.innerHTML = I('<path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"/>');
  const m = $("main"); if (m) m.prepend(x); else document.body.append(x);
  b.onclick = x.onclick = toggleFs;
  if (fsOn) { relayout(); setTimeout(relayout, 50); }
  // Ändert ein Spiel seinen Inhalt (Meldungen, neue Runde), neu zentrieren; der Zentrier-Abstand selbst ändert die Größe von <main> nicht
  if (m && window.ResizeObserver) { let q = 0; new ResizeObserver(() => { cancelAnimationFrame(q); q = requestAnimationFrame(centerFs); }).observe(m); }
}
if (document.body) initFs(); else addEventListener("DOMContentLoaded", initFs);

/* ---------- Spieleabend ----------
   Läuft in diesem Browser ein Spieleabend, führt abend.js von Spiel zu Spiel. */
try {
  if (window.UI && UI.onServer && localStorage.getItem("ab.id") && /\/apps\//.test(location.pathname)) {
    const s = document.createElement("script"); s.src = ROOT + "assets/abend.js"; document.head.appendChild(s);
  }
} catch {}

/* ---------- Favoriten ----------
   Apps und Tools lassen sich mit dem Stern als Favorit markieren (Schlüssel st.fav, nur in diesem Browser).
   Auf der Startseite stehen die Favoriten des gewählten Bereichs (Tools oder Spiele) oben; auf jeder App-/Tool-Seite gibt es den Stern in der Kopfzeile. */
const favList = () => { const f = store.get("fav", []); return Array.isArray(f) ? f : []; };
const isFav = id => favList().includes(id);
function toggleFav(id) {
  const f = favList(), i = f.indexOf(id);
  if (i >= 0) f.splice(i, 1); else f.push(id);
  store.set("fav", f);
  return i < 0;
}
const STAR = on => `<svg viewBox="0 0 24 24" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>`;
function initFavBtn() {
  const m = /\/(apps|tools)\/([^/]+)\/(index\.html)?$/.exec(location.pathname), hd = $("header.top .wrap");
  if (!m || !hd || ROOT !== "../../" || $("#favBtn")) return;
  const id = decodeURIComponent(m[2]), b = document.createElement("button");
  b.className = "iconbtn fav-btn"; b.id = "favBtn";
  const upd = () => { const on = isFav(id); b.innerHTML = STAR(on); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.title = b.ariaLabel = on ? "Aus Favoriten entfernen" : "Als Favorit markieren"; b.setAttribute("aria-label", b.title); };
  b.onclick = () => { toast(toggleFav(id) ? "Zu den Favoriten hinzugefügt" : "Aus den Favoriten entfernt"); upd(); };
  upd();
  hd.insertBefore(b, $("#fsBtn") || hd.querySelector('a[href$="einstellungen/"]'));
}
if (document.body) initFavBtn(); else addEventListener("DOMContentLoaded", initFavBtn);
if (document.body) initSndBtn(); else addEventListener("DOMContentLoaded", initSndBtn);

/* ---------- Gleiten statt springen (assets/gleiten.js) ----------
   Auf Seiten mit Listen und Formularen bewegt sich alles von selbst, wenn etwas dazukommt oder wegfällt. Spiele bewegen ihre Felder selbst.
   Neue Werkzeug-App: Ordnername hier ergänzen (gleiche Liste in beiden Repos). Die Klasse „gleitet“ hält den Platz der Bildlaufleiste frei. */
(function (w, d) {
  var SEITEN = " akku bewegung fps geraete geraeteinfo netzwerk palette rechner sensoren speedtest transkription verknuepfungen datenvolumen " +
      "ausgaben datum einheiten einmal listen notizen passwort prozent qr stoppuhr terminfinder text textvergleich timer todo trinkgeld uebersetzer wuerfel zaehler " +
      "befehle buchstabieren lernkarten phishing ports subnetz zahlensysteme gluecksrad social spieleabend turnier einstellungen ",
    m = /([^\/]+)\/[^\/]*$/.exec(w.location.pathname), src = d.currentScript && d.currentScript.src, s, i;
  for (i = 0; !src && i < d.scripts.length; i++) { if (/\/common\.js/.test(d.scripts[i].src)) { src = d.scripts[i].src; } }   // IE11 kennt currentScript nicht
  if (!m || SEITEN.indexOf(" " + m[1] + " ") < 0 || !src) { return; }
  d.documentElement.className += " gleitet";
  s = d.createElement("script"); s.src = src.replace(/common\.js/, "gleiten.js"); s.async = true;
  s.onload = function () {
    function los() { setTimeout(function () { Gleiten.auto(d.querySelector("main")); }, 0); }
    if (d.readyState === "loading") { d.addEventListener("DOMContentLoaded", los, false); } else { los(); }
  };
  d.head.appendChild(s);
})(window, document);

/* ---------- Spielanleitung (Fragezeichen in der Kopfzeile, Wunsch vom 31.12.2026) ----------
   Jedes Spiel aus der Liste bekommt neben dem Stern ein Fragezeichen. Ein Tipp lädt assets/anleitung.js und die Anleitung des Spiels
   (apps/<id>/anleitung.js, Aufbau steht in assets/anleitung.js) und zeigt sie über dem Spiel.
   Neues Spiel: Ordnername hier ergänzen (gleiche Liste in beiden Repos) und anleitung.js mitliefern.
   Passt der Titel nicht neben alle Knöpfe, verschwinden in Spielen Stern und Zahnrad (Klasse „eng“); beides gibt es auch auf der Übersicht.
   Anleitung.halten(true) hält alles an, was über requestAnimationFrame läuft, bis halten(false) kommt. */
(function (w, d) {
  var SPIELE = " minesweeper 2048 snake asteroiden bubbles tetris sudoku memory schiebepuzzle tictactoe vierreihe reversi spieleabend turnier imposter flunkern " +
      "stadtland maumau luegenbecher bluescreen quiz montagsmaler krakelkette drumherum funkspruch wortbombe schaetzrunde werwolf ultimate mancala kaesekaestchen ludo backgammon ssp reflex mathe stb leiter " +
      "kartoffel tauziehen hockey schlangen zielschiessen schleuder slotcars autoduell taxirennen western sumo saebel kicker carrom weristes messer " +
      "wheelie holzfaeller blockpuzzle ringsort tagesaufgabe parkplatz matheheft popit zahlenpaare popitduell happybirds gravityrun spikes " +
      "brokentiles dame symbole animaltower schach schiffe codeknacken galgen mauerbrecher flattervogel farbfolge lichteraus reaktion solitaer " +
      "fuenfwuerfel pingpong ",
    m = /\/apps\/([^\/]+)\/(index\.html)?$/.exec(w.location.pathname), src = d.currentScript && d.currentScript.src, id, hd, b, i,
    raf = w.requestAnimationFrame, caf = w.cancelAnimationFrame, halt = false, warte = [], nr = 0, laedt = false;
  for (i = 0; !src && i < d.scripts.length; i++) { if (/\/common\.js/.test(d.scripts[i].src)) { src = d.scripts[i].src; } }   // IE11 kennt currentScript nicht
  id = m && decodeURIComponent(m[1]);
  if (!id || SPIELE.indexOf(" " + id + " ") < 0 || !src || !d.addEventListener) { return; }
  w.Anleitung = {
    offen: false,
    halten: function (an) { var l = warte, k; halt = an; if (!an) { warte = []; for (k = 0; k < l.length; k++) { raf.call(w, l[k].f); } } }
  };
  if (raf && caf) {
    w.requestAnimationFrame = function (f) { if (!halt) { return raf.call(w, f); } warte.push({ n: --nr, f: f }); return nr; };
    w.cancelAnimationFrame = function (n) { var k; if (n >= 0) { caf.call(w, n); return; } for (k = 0; k < warte.length; k++) { if (warte[k].n === n) { warte.splice(k, 1); return; } } };
  }
  function lade(url, ok) {
    var s = d.createElement("script"); s.src = url; s.onload = ok;
    s.onerror = function () { laedt = false; if (s.parentNode) { s.parentNode.removeChild(s); } toast("Die Anleitung lässt sich gerade nicht laden"); };
    d.getElementsByTagName("head")[0].appendChild(s);
  }
  function zeig() {
    if (w.Anleitung.auf) { w.Anleitung.auf(); return; }
    if (laedt) { return; }
    laedt = true;
    lade(src.replace(/common\.js/, "anleitung.js"), function () {
      var auf = w.Anleitung.auf; w.Anleitung.auf = null;   // erst freigeben, wenn auch der Text da ist
      lade("anleitung.js", function () { laedt = false; w.Anleitung.auf = auf; auf(); });
    });
  }
  function platz() {
    var h = hd.querySelector("h1");
    if (!h || !hd.clientWidth) { return; }                  // im Vollbild ist die Kopfzeile weg
    hd.className = hd.className.replace(/\s*\beng\b/, "");
    if (h.scrollWidth > h.clientWidth + 1) { hd.className += " eng"; }
  }
  function init() {
    hd = d.querySelector("header.top .wrap");
    if (!hd) { return; }
    b = d.createElement("button"); b.type = "button"; b.className = "iconbtn"; b.id = "anlBtn"; b.title = "Spielanleitung"; b.setAttribute("aria-label", "Spielanleitung");
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.2a2.8 2.8 0 1 1 4 2.6c-.9.4-1.3 1-1.3 2M12 17h.01"/></svg>';
    b.onclick = zeig;
    hd.insertBefore(b, d.getElementById("favBtn") || d.getElementById("fsBtn") || hd.querySelector('a[href$="einstellungen/"]') || null);
    platz();
    w.addEventListener("resize", platz, false); w.addEventListener("load", platz, false);
  }
  if (d.body) { init(); } else { d.addEventListener("DOMContentLoaded", init, false); }
})(window, document);
