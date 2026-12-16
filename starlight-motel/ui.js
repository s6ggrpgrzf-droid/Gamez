/*UI-BEGIN*/
const app = document.getElementById('app');
const SAVE_KEY = 'starlight_motel_v1';
const WD = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const WDS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']; // the deskbar's register: short days, never an ellipsis (Pass 0 fix, 2026-12-13)
let G = null;
let draft = null;
let uiView = 'desk', uiPhase = null;
let uiTab = 'tonight'; // the morning's three drawers: tonight / house / office
const LAND = () => { try { return !!(window.matchMedia && matchMedia('(orientation: landscape)').matches); } catch(e){ return false; } };
// Pass 0 fix (2026-12-13): in landscape the decision tabs get the full dawn
// building, as the House tab has — the slim postcard strip stretched over a
// tall pane was two-thirds empty sky. Portrait keeps the strip.
let catOpen = 'shop'; // the catalog section to land on (consumed by renderCatalog)
let prestigeMore = false; // the grounds card: one line until tapped for more
let uiFlash = null, uiKnockKey = null;
let deskSay = null; // the desk speaks when a door refuses — never silence
let queueRise = false; // the queue rises once, as a group, when the desk opens (Pass F)
let exitBusy = false;  // a guest is mid-exit; the desk's queue clicks wait (Pass F)
// Let a guest leave before the queue reflows: mark the card, give the
// exit its beat, then commit the sim answer (Projectionist P6).
function exitCard(id, commit){
  const card = document.querySelector(`[data-guest="${id}"]`);
  if (!card){ commit(); return; }
  exitBusy = true;
  card.classList.add('leaving');
  setTimeout(() => { exitBusy = false; commit(); }, 330);
}
let renovPick = null, fitPick = null, roomPick = null;
let lastViewKey = null;

/* ---------- sound: a small synthesized evening ----------
   Pass 0 sound pass (2026-12-13, the adopted craft rules): three helpers
   only — tone(), noiseBurst(), modes() — through the one master bus.
   Jitter is by class: pitched ±1.5%, modal partials ±4%, noise centre
   ±20%; identity sounds (the bell) take almost none. Every pitched
   sound lives in the music pad's A-minor family. Materials are modal:
   a beep may not carry a material name.
   iOS silent switch — DECIDED, not defaulted into: the game follows
   the phone. WebAudio's ambient behaviour means the switch mutes the
   whole synthesized evening, and that is the house rule here — the
   desk's own SOUND toggle is the in-game control; the switch is the
   room's. Written down so nobody re-litigates it per pass. */
const audio = { ctx: null, master: null, music: null, ambience: null, on: (() => { try { const v = localStorage.getItem('starlight_sound'); return v === null ? true : v === 'on'; } catch(e){ return true; } })() };
function ensureAudio(){
  try {
    if (!audio.ctx){
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.85;
      audio.master.connect(audio.ctx.destination);
    }
    if (audio.ctx.state === 'suspended' || audio.ctx.state === 'interrupted') audio.ctx.resume();
  } catch(e){}
}
function tone(f, delay, dur, type, vol, slide, jit, lp){
  if (!audio.ctx) return;
  const ctx = audio.ctx, t = ctx.currentTime + (delay || 0);
  const jf = 1 + (Math.random() * 2 - 1) * (jit == null ? 0.015 : jit); // pitched class: ±1.5%
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f * jf, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide * jf, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  if (lp){ const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); fl.connect(g); }
  else o.connect(g);
  g.connect(audio.master); o.start(t); o.stop(t + dur + 0.05);
}
function noiseBurst(delay, dur, vol, freq){
  if (!audio.ctx) return;
  const ctx = audio.ctx, t = ctx.currentTime + (delay || 0);
  const len = Math.max(1, (dur * ctx.sampleRate) | 0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const fl = ctx.createBiquadFilter(); fl.type = 'lowpass';
  fl.frequency.value = (freq || 900) * (1 + (Math.random() * 2 - 1) * 0.2); // noise class: centre ±20%
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(fl); fl.connect(g); g.connect(audio.master); src.start(t);
}
/* modes(): a struck material is inharmonic partials, each decaying at its
   own rate — the highs die first. [ratio, relative decay, relative gain].
   Wood's highs die in a tenth of a second; brass rings for seconds. */
const MODES = {
  wood:  [[1, 1.0, 1.0], [2.7, 0.45, 0.5], [5.1, 0.22, 0.22]],
  metal: [[1, 1.0, 1.0], [2.76, 0.55, 0.55], [5.4, 0.3, 0.3], [8.9, 0.16, 0.16]],
  bell:  [[1, 1.0, 1.0], [2.02, 0.7, 0.6], [2.74, 0.5, 0.42], [3.76, 0.32, 0.26], [5.4, 0.18, 0.14]]
};
function modes(table, base, dur, vol, delay){
  if (!audio.ctx) return;
  const ctx = audio.ctx, t = ctx.currentTime + (delay || 0);
  for (const [ratio, rel, gain] of MODES[table]){
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(base * ratio * (1 + (Math.random() * 2 - 1) * 0.04), t); // modal class: ±4%
    const d = Math.max(0.03, dur * rel);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(g); g.connect(audio.master); o.start(t); o.stop(t + d + 0.05);
  }
}
function sfx(name){
  if (!audio.on) return;
  try {
    ensureAudio(); if (!audio.ctx) return;
    switch (name){
      case 'tick':  tone(1318.5, 0, 0.05, 'sine', 0.045); break;              // E6 — the pad's family
      case 'stamp': noiseBurst(0, 0.07, 0.20, 700); modes('wood', 170, 0.11, 0.20); tone(150, 0, 0.09, 'sine', 0.12, 70); break;
      case 'assign': tone(392, 0, 0.10, 'sine', 0.09); tone(587, 0.07, 0.15, 'sine', 0.09); noiseBurst(0, 0.04, 0.05, 2200); break;
      case 'knock': tone(110, 0, 0.10, 'sine', 0.22, 60); tone(110, 0.19, 0.11, 'sine', 0.19, 60); break;
      case 'coin':  modes('metal', 1568, 0.16, 0.10); modes('metal', 2093, 0.22, 0.07, 0.055); break;  // struck metal, not two beeps
      case 'bell':  modes('bell', 1318.5, 1.15, 0.085); break;                 // the desk bell — an identity sound, near-zero jitter in the table's nature
      case 'page':  noiseBurst(0, 0.16, 0.06, 1400); break;
      case 'deny':  tone(196, 0, 0.15, 'sine', 0.064, 147, 0.01, 520); break;  // short, falling, lowpassed, ~3.5 dB under a success
      case 'night': tone(330, 0, 1.15, 'triangle', 0.05, 262); tone(262, 0.18, 1.3, 'triangle', 0.045, 196); tone(196, 0.4, 1.4, 'sine', 0.035, 147); break;
      case 'till':  modes('metal', 1174.7, 0.3, 0.09); noiseBurst(0.03, 0.09, 0.05, 640); modes('metal', 1568, 0.18, 0.05, 0.07); break; // the register: bell, drawer, change
      case 'ledger': tone(220, 0, 0.22, 'sine', 0.06, 175); noiseBurst(0, 0.14, 0.05, 1200); break;
    }
  } catch(e){}
}
// Pass H4: the dusk loop's place layer — a distant highway under the
// chords. A looped wash of low-filtered noise breathes on a slow cycle,
// and every twenty-odd seconds a car passes far off: a band swell that
// rises and falls away. It starts and stops with the music, on the same
// gesture-gated, opt-in sound the game already keeps.
function startAmbience(){
  if (!audio.ctx || audio.ambience) return;
  const ctx = audio.ctx;
  const g = ctx.createGain(); g.gain.value = 0; g.connect(audio.master);
  g.gain.linearRampToValueAtTime(0.016, ctx.currentTime + 3);
  const len = 2 * ctx.sampleRate;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++){ const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; } // brownish wash
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 420;
  src.connect(fl); fl.connect(g); src.start();
  const lfo = ctx.createOscillator(); lfo.frequency.value = 1 / 17;
  const lfoG = ctx.createGain(); lfoG.gain.value = 0.005;
  lfo.connect(lfoG); lfoG.connect(g.gain); lfo.start();
  const passCar = () => {
    if (!audio.ambience) return;
    try {
      const t = ctx.currentTime;
      const cs = ctx.createBufferSource(); cs.buffer = buf; cs.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(280, t);
      bp.frequency.linearRampToValueAtTime(880, t + 1.7);
      bp.frequency.linearRampToValueAtTime(240, t + 3.6);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0, t);
      cg.gain.linearRampToValueAtTime(0.035, t + 1.6);
      cg.gain.linearRampToValueAtTime(0, t + 3.8);
      cs.connect(bp); bp.connect(cg); cg.connect(audio.master);
      cs.start(t); cs.stop(t + 4);
    } catch(e){}
    audio.ambience.iv = setTimeout(passCar, 17000 + Math.random() * 16000);
  };
  audio.ambience = { gain: g, src, lfo, iv: null };
  buildWeatherLayer(); // Weather Pass: the sky joins the room tone
  audio.ambience.iv = setTimeout(passCar, 6000 + Math.random() * 8000);
}
// Weather Pass: a rain layer on the house's ambience, keyed to the
// night's dealt weather — a band-passed noise wash for rain, lower
// and louder for a storm, with a low rumble rolling through now and
// then while a storm stands over the court. It hangs off the
// existing ambience object and dies with it; buildWeatherLayer is
// re-asked on every render, so the sky follows the night as it turns.
function weatherKindNow(){
  try { if (typeof G !== 'undefined' && G && G.night && typeof SIM !== 'undefined') return SIM.weatherFor(G, G.night).id; } catch(e){}
  return 'clear';
}
function buildWeatherLayer(){
  const a = audio.ambience; if (!a || !audio.ctx) return;
  const kind = weatherKindNow();
  if (a.wxKind === kind) return;
  clearWeatherLayer();
  a.wxKind = kind;
  if (kind !== 'rain' && kind !== 'storm') return;
  const ctx = audio.ctx;
  const len = 2 * ctx.sampleRate;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = kind === 'storm' ? 900 : 1400; bp.Q.value = 0.6;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  const g = ctx.createGain(); g.gain.value = 0;
  g.gain.linearRampToValueAtTime(kind === 'storm' ? 0.020 : 0.011, ctx.currentTime + 2);
  src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(audio.master);
  src.start();
  a.wx = { src, gain: g };
  if (kind === 'storm'){
    const rumble = () => {
      if (!audio.ambience || audio.ambience.wxKind !== 'storm') return;
      try {
        const t = ctx.currentTime;
        const rs = ctx.createBufferSource(); rs.buffer = buf; rs.loop = true;
        const rf2 = ctx.createBiquadFilter(); rf2.type = 'lowpass'; rf2.frequency.value = 110;
        const rg = ctx.createGain();
        rg.gain.setValueAtTime(0, t);
        rg.gain.linearRampToValueAtTime(0.05, t + 0.7);
        rg.gain.linearRampToValueAtTime(0, t + 2.8);
        rs.connect(rf2); rf2.connect(rg); rg.connect(audio.master);
        rs.start(t); rs.stop(t + 3);
      } catch(e){}
      audio.ambience.wxIv = setTimeout(rumble, 14000 + Math.random() * 18000);
    };
    a.wxIv = setTimeout(rumble, 5000 + Math.random() * 6000);
  }
}
function clearWeatherLayer(){
  const a = audio.ambience; if (!a) return;
  if (a.wxIv){ clearTimeout(a.wxIv); a.wxIv = null; }
  if (a.wx){ const wx = a.wx; a.wx = null;
    try { wx.gain.gain.linearRampToValueAtTime(0, audio.ctx.currentTime + 0.3); setTimeout(() => { try { wx.src.stop(); wx.gain.disconnect(); } catch(e){} }, 450); } catch(e){}
  }
}
function stopAmbience(){
  if (!audio.ambience) return;
  clearWeatherLayer();
  const a = audio.ambience; audio.ambience = null;
  if (a.iv) clearTimeout(a.iv);
  try {
    a.gain.gain.linearRampToValueAtTime(0, audio.ctx.currentTime + 0.4);
    setTimeout(() => { try { a.src.stop(); a.lfo.stop(); a.gain.disconnect(); } catch(e){} }, 650);
  } catch(e){}
}
function startMusic(){
  if (!audio.ctx || audio.music) return;
  const ctx = audio.ctx;
  const g = ctx.createGain(); g.gain.value = 0; g.connect(audio.master);
  g.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 2.5);
  const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [164.8, 196, 246.9]];
  let idx = 0;
  const playChord = () => {
    if (!audio.music) return;
    const t = ctx.currentTime;
    for (const f of chords[idx % chords.length]){
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0, t);
      og.gain.linearRampToValueAtTime(0.5, t + 1.3);
      og.gain.linearRampToValueAtTime(0, t + 4.4);
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 700;
      o.connect(og); og.connect(fl); fl.connect(g); o.start(t); o.stop(t + 4.6);
    }
    idx++;
  };
  audio.music = { gain: g, iv: null };
  playChord();
  audio.music.iv = setInterval(playChord, 4400);
  startAmbience();
}
function stopMusic(){
  stopAmbience();
  if (!audio.music) return;
  clearInterval(audio.music.iv);
  const m = audio.music; audio.music = null;
  try { m.gain.gain.linearRampToValueAtTime(0, audio.ctx.currentTime + 0.4); setTimeout(() => { try { m.gain.disconnect(); } catch(e){} }, 650); } catch(e){}
}
function toggleSound(){
  audio.on = !audio.on;
  try { localStorage.setItem('starlight_sound', audio.on ? 'on' : 'off'); } catch(e){}
  if (audio.on){ ensureAudio(); startMusic(); sfx('assign'); }
  else stopMusic();
  render();
}
document.addEventListener('pointerdown', () => { if (audio.on && !audio.music){ ensureAudio(); startMusic(); } });
/* Landscape chrome (Landfix 2): while the paper scrolls, the desk
   column's furniture gives its height back — the bar thins to the
   night and the till. Delegated on capture because scroll does not
   bubble and #panel is rebuilt every render. The class only has
   styles inside the landscape query; portrait never feels it. */
document.addEventListener('scroll', e => {
  if (!e.target || e.target.id !== 'panel') return;
  const desk = document.getElementById('desk');
  if (!desk) return;
  if (e.target.scrollTop > 48) desk.classList.add('chrome-shrunk');
  else if (e.target.scrollTop < 12) desk.classList.remove('chrome-shrunk');
}, true);

/* ---------- the coach: four cards across nights 1–2, then never again ---------- */
const COACH_KEY = 'starlight_coach_v1';
let coach = (() => { try { return JSON.parse(localStorage.getItem(COACH_KEY)) || { step: 0, done: false }; } catch(e){ return { step: 0, done: false }; } })();
function saveCoach(){ try { localStorage.setItem(COACH_KEY, JSON.stringify(coach)); } catch(e){} }
const COACH_STEPS = [
  { phase:'morning', night:1, title:'First — the rate', btn:'Next',
    text:'This card is what the highway sees. The forecast under it is a range, not a promise — the road has moods, and the forecast tells you which one is driving tonight. Price for the road you hear, not the one you hope for.' },
  { phase:'morning', night:1, title:'Then — the cleaning', btn:'Next',
    text:'You hold 240 minutes of housekeeping against every dirty room. A deep clean earns its reviews; a quick clean sells tonight and charges you tomorrow. When the morning is set, open the desk.' },
  { phase:'arrivals', night:1, title:'Working the desk', btn:'Next',
    text:'Tap a guest card, then tap the door that fits — the right door glows brass. Whoever is still standing when you close the desk drives on into the night.' },
  { phase:'morning', night:2, title:'The morning after', btn:'Got it',
    text:'The register tells you what the night earned and what it cost. The guest book remembers everyone, the corkboard keeps what they wrote, and the catalog is where a good week turns into a better hotel.' }
];
function coachCard(){
  if (coach.done || !G) return '';
  const s = COACH_STEPS[coach.step];
  if (!s){ coach.done = true; saveCoach(); return ''; }
  if (s.phase !== G.phase || s.night !== G.night) return '';
  return `<div class="paper coach"><div class="reg-title">Keeping the Starlight — ${coach.step + 1} of ${COACH_STEPS.length}</div>
    <div class="inc-head">${s.title}</div>
    <div class="inc-text" style="font-style:normal;opacity:.9">${s.text}</div>
    <div class="inq-stamps"><button class="stamp" id="coach-next">${s.btn}</button><button class="stamp skip" id="coach-skip">Skip the tour</button></div></div>`;
}
function wireCoach(){
  const nx = document.getElementById('coach-next');
  if (nx) nx.onclick = () => { coach.step++; if (coach.step >= COACH_STEPS.length) coach.done = true; saveCoach(); sfx('page'); render(); };
  const sk = document.getElementById('coach-skip');
  if (sk) sk.onclick = () => { coach.done = true; saveCoach(); sfx('page'); render(); };
}

/* ---------- small instruments ---------- */
function sparkSVG(values, w, h){
  if (!values || values.length < 2) return '';
  const min = Math.min.apply(null, values), max = Math.max.apply(null, values), span = (max - min) || 1;
  const pts = values.map((v, i) => (i / (values.length - 1) * (w - 4) + 2).toFixed(1) + ',' + (h - 3 - (v - min) / span * (h - 6)).toFixed(1)).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="#2F6F6A" stroke-width="1.6"/></svg>`;
}
function afterRender(){
  const sb = document.getElementById('btn-sound');
  if (sb) sb.onclick = () => toggleSound();
  // The till has ONE roll now (Pass G2's, in render()). The older
  // afterRender roll dueled it — two writers, and the figure could
  // visibly un-spend. Removed in Visual Pass 4.
  if (G && G.phase === 'arrivals' && G.incident && !G.incident.resolved){
    const key = G.night + ':' + G.incident.roomId;
    if (uiKnockKey !== key){ uiKnockKey = key; sfx('knock'); }
  }
}

function stars(r){ const f = Math.max(0, Math.min(5, Math.round(r))); return '★★★★★'.slice(0, f) + '☆☆☆☆☆'.slice(0, 5 - f); }
function money(n){ return (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'); }
const SUMMER_WORDS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
function summerWord(n){ return SUMMER_WORDS[n - 1] || ('' + n); }
const TIER_NAMES = { legend: 'Starlight Legend', saved: 'Season Saved', scraped: 'Scraped By', bank: 'The Bank Took the Sign' };
function ledgerRow(l){
  const label = l.kind === 'winter' ? 'The Winter' : `Summer ${summerWord(l.season)}`;
  return `<div class="led"><span>${label} — ${esc(TIER_NAMES[l.tier] || l.tier || 'A season kept')}</span><b>${money(l.cash)} · ${l.rating}★ · ${l.occ}% full</b></div>`;
}
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c])); }
const TONIGHT_BEST_KEY = 'starlight_tonight_best_v1';
let tonightMode = false;
/* Tonight Only keeps its word — "No saves. Just tonight." The mode used to
 * write its in-progress night to a key nothing ever read (the debug team's
 * catch: a save written on every action, resumable nowhere). Now the night
 * lives in memory only; the best card is the one thing Tonight leaves
 * behind, and it is written by its own hand at the card. */
function save(){ if (tonightMode) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); } catch(e){} }
/* the daily seed: the local calendar date, hashed — the same motel for
 * everyone who opens Tonight Only today, and the same shared-season seed */
function dailySeed(){
  const d = new Date();
  const s = 'starlight-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function todayLabel(){
  return new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}
function applyCarry(){
  try {
    const c = localStorage.getItem('starlight_carry_v1');
    if (!c || !G) return;
    const carry = JSON.parse(c);
    if (Array.isArray(carry.guestBook) && carry.guestBook.length) G.guestBook = carry.guestBook;
    if (Array.isArray(carry.reviewWall) && carry.reviewWall.length) G.reviewWall = carry.reviewWall;
    // Audit fix (2026-11-29): the carry always wrote the season count and
    // nothing ever read it back — a motel-era keeper on season 3 quietly
    // restarted at season 1 while their book and wall carried over.
    if (typeof carry.season === 'number' && carry.season > 1) G.season = carry.season;
    localStorage.removeItem('starlight_carry_v1');
  } catch(e){}
}
function loadSave(){
  try {
    const s = localStorage.getItem(SAVE_KEY);
    if (!s) return null;
    const g = JSON.parse(s);
    /* The save gate (the debug team's catch): a save is a plain object, of
     * this version or older, with a court of rooms and a till that reads
     * as a number. Anything else — an array in the slot, a save from a
     * future version, a mangled shape — is no save at all: the title opens
     * fresh rather than offering a Continue that breaks. Older well-formed
     * saves pass, and ensureSeason absorbs what they're missing. */
    if (!g || typeof g !== 'object' || Array.isArray(g)) return null;
    if (typeof g.version === 'number' && g.version > 3) return null;
    if (typeof g.version === 'number' && g.version <= 2){
      /* Hotel Pass 1: the motel became a hotel, and a motel season cannot
       * furnish it — but the book is the book. The guest book, the review
       * wall and the season count carry into the first hotel season; the
       * season itself starts fresh, as the keeper was told it would. */
      try { localStorage.setItem('starlight_carry_v1', JSON.stringify({
        guestBook: Array.isArray(g.guestBook) ? g.guestBook : [],
        reviewWall: Array.isArray(g.reviewWall) ? g.reviewWall : [],
        season: (typeof g.season === 'number' && g.season > 0) ? g.season : 1 })); } catch(e){}
      return null;
    }
    if (!Array.isArray(g.rooms) || !g.rooms.length) return null;
    if (!Number.isFinite(Number(g.cash))) return null;
    return g;
  } catch(e){ return null; }
}

/* ---------- the scene ---------- */
const STAR = '0,-36 8.5,-11.7 34.2,-11.1 13.7,4.5 21.2,29.1 0,14.4 -21.2,29.1 -13.7,4.5 -34.2,-11.1 -8.5,-11.7';
const SPIKE = '0,-36 8.5,-11.7 -8.5,-11.7';

function signSVG(phase){
  const occ = G ? G.rooms.filter(r => r.state === 'occupied').length : 0;
  const full = !!(G && occ >= G.rooms.length);
  const rating = G ? G.rating : 3.4;
  const weak = rating < 3.2 ? 'sign-weak2' : rating < 3.7 ? 'sign-weak1' : '';
  const inGame = phase && phase !== 'title' && G && Array.isArray(G.upgrades);
  const pro = inGame && G.upgrades.includes('sign');
  const bookBoard = inGame && G.upgrades.includes('website') ? '<div class="mark-bookdirect">Book<br>Direct</div>' : '';
  return `<div class="signwrap ${weak} ${pro ? 'sign-pro' : ''}">${bookBoard}
    <div class="sign-glow"></div>
    <svg viewBox="0 0 160 302" role="img" aria-label="Starlight Hotel sign">
      <rect x="77.5" y="198" width="5" height="104" fill="#2A1E15"/>
      <rect x="14" y="8" width="132" height="192" rx="14" fill="#1E4340" stroke="#C6A45E" stroke-width="2"/>
      <g transform="translate(80,58)">
        <polygon class="n-halo" points="${STAR}"/>
        <polygon class="n-tube" points="${STAR}"/>
        <polygon class="n-core" points="${STAR}" transform="scale(0.55)"/>
        <polygon class="n-tube tube-top" points="${SPIKE}" fill="none"/>
      </g>
      <text class="n-script" x="80" y="130" text-anchor="middle" font-size="31">St<tspan class="n-dead">a</tspan>rlight</text>
      <text class="n-motel" x="83" y="158" text-anchor="middle" font-size="16" letter-spacing="6">HOTEL</text>
      <rect x="36" y="166" width="88" height="1.5" fill="#C6A45E" opacity="0.6"/>
      <rect x="28" y="174" width="104" height="19" rx="9.5" fill="#141210" stroke="rgba(198,164,94,.5)"/>
      <text class="n-vac" x="80" y="187.5" text-anchor="middle" font-size="10.5" letter-spacing="2.5" fill="${full ? '#C63A2A' : '#79A96F'}">${full ? 'NO VACANCY' : 'VACANCY'}</text>
    </svg><span class="moth m1"></span><span class="moth m2"></span>
  </div>`;
}

function doorLabel(r){
  const parts = [];
  if (r.quirk && SIM.QUIRKS[r.quirk]) parts.push(SIM.QUIRKS[r.quirk].short);
  if (r.history && SIM.HISTORIES[r.history]) parts.push(SIM.HISTORIES[r.history].short); // Expansion Pass 1: the room's past, on its door
  else if ((r.glow || 0) >= 2) parts.push(SIM.HISTORIES.glow.short);
  if (r.stale) parts.push(SIM.HISTORIES.stale.short);
  for (const f of (r.fittings || [])) if (SIM.FITTINGS[f]) parts.push(SIM.FITTINGS[f].short);
  if (r.finish && SIM.FINISHES[r.finish]) parts.push(SIM.FINISHES[r.finish].short);
  if (r.tier === 'renovated' && G && G.ratePremium != null) parts.push('$' + G.ratePremium);
  else if (G && r.klass === 'deluxe') parts.push('$' + SIM.rateFor(G, r));
  else if (G && r.klass === 'suite') parts.push('$' + SIM.rateFor(G, r));
  return parts.join(' · ');
}
function unitHTML(r, phase, opts){
  let cls = 'unit';
  if (uiFlash === r.id) cls += ' just-in';
  if (r.finish) cls += ' fin-' + r.finish;
  // VISUAL PASS 2: the door wears its class and its past. The class is
  // the sim's own klass (roomKlass by door number); the plaque follows
  // doorLabel's precedence — a fixed past takes it, a name the road
  // gave the room shows only where no fixed past stands, and staleness
  // gets its own mark at the foot, which can stand beside either.
  if (r.klass === 'deluxe') cls += ' k-deluxe';
  else if (r.klass === 'suite') cls += ' k-suite';
  let pastMark = '';
  if (r.history && SIM.HISTORIES[r.history]) pastMark = '<span class="u-past past-fixed"></span>';
  else if ((r.glow || 0) >= 2) pastMark = '<span class="u-past past-named">★</span>';
  if (r.stale) pastMark += '<span class="u-past past-stale"></span>';
  if (opts && opts.want && (r.quirk === opts.want || (r.fittings || []).includes(opts.want)) && r.state === 'ready') cls += ' wantmatch';
  if (opts && opts.wantRoom && r.id === opts.wantRoom && r.state === 'ready') cls += ' wantmatch';
  if (r.state === 'occupied') cls += ' occ';
  if (r.state === 'occupied' && r.guest && r.guest.segment) cls += ' seg-' + r.guest.segment;
  else if (r.state === 'dirty') cls += (phase === 'arrivals' ? ' dark' : ' dirty');
  if (phase === 'arrivals' && draft && r.state === 'ready' && (draft.sel || draft.moving)) cls += ' pickable';
  // WINDOW RHYTHM (2026-12-16): each occupied window's duration and
  // phase, dealt here. FNV-1a over room + night + guest + segment —
  // pure presentation: no sim rng, no save field, and the same room
  // on the same night renders the same rhythm on every reload,
  // while a new night re-deals. Crew is left out deliberately (see
  // the WINDOW RHYTHM stratum in the style block).
  let rhythm = '';
  if (r.state === 'occupied' && r.guest && r.guest.segment){
    const range = { family:[2.4,5.2], longstay:[6,11], tourist:[7,12], trucker:[5,9] }[r.guest.segment];
    if (range){
      const night = (typeof G !== 'undefined' && G && G.night) || 0;
      const key = r.id + '|' + night + '|' + (r.guest.name || '') + '|' + r.guest.segment;
      let h = 2166136261 >>> 0;
      for (let i = 0; i < key.length; i++){ h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      const dur = range[0] + (h % 1000) / 1000 * (range[1] - range[0]);
      const delay = -(((h >>> 10) % 1000) / 1000) * dur;
      rhythm = ` style="--wxr-dur:${dur.toFixed(2)}s;--wxr-delay:${delay.toFixed(2)}s"`;
    }
  }
  return `<button class="${cls}"${rhythm} data-room="${r.id}" aria-label="Room ${r.id}">
    <span class="u-opening"></span>
    <span class="u-in"><span class="u-window"></span><span class="u-door"><span class="u-num">${r.id}</span><span class="u-knob"></span>${pastMark}</span></span>
    ${opts && opts.labels && doorLabel(r) ? `<span class="u-quirk">${doorLabel(r)}</span>` : ''}
  </button>`;
}

function sceneHTML(sky, rooms, phase, opts){
  // Layout pass: the slim scene is its own little postcard — dawn
  // sky, the roofline, one row of miniature doors at their states,
  // and the road. Purpose-built rather than the full building scaled
  // down: the chart scene's layered strata would not shrink honestly.
  if (opts && opts.slim){
    const mini = rooms.map(r => `<span class="minidoor ${r.state}${r.klass && r.klass !== 'standard' ? ' ' + r.klass : ''}">${r.id}</span>`).join('');
    return `<div id="scene" class="${sky} chart slim${typeof G !== 'undefined' && G && G.seasonKind === 'winter' ? ' winter' : ''}"><div class="slim-band"><div class="slim-roof">STARLIGHT</div><div class="slim-doors">${mini}</div><div class="slim-road"></div></div></div>`;
  }
  let units;
  {
    const floorLabel = fi => ['1', '2', '3 — DELUXE', '4 — SUITES'][fi] || String(fi + 1);
    const row = (rs, fi) => `<div class="units wing${fi > 0 ? ' upper' : ''}" data-floor="${floorLabel(fi)}">${rs.map(r => unitHTML(r, phase, opts)).join('')}</div>`;
    let rows = '';
    for (let i = 0; i < rooms.length; i += 8) rows += row(rooms.slice(i, i + 8), i / 8);
    units = rows;
  }
  // PASS V3: purchases show on the building. Every owned upgrade leaves a
  // trace on the motel itself — panels on the roof, lamps in the court, a
  // pie board under the awning — so the building becomes the record of
  // what the keeper spent. In a season only; the title postcard is clean.
  const up = id => phase !== 'title' && typeof G !== 'undefined' && G && Array.isArray(G.upgrades) && G.upgrades.includes(id);
  // PASS J14 (GFX-2): the forecourt businesses join the building's record,
  // and the plant tells on itself — a broken machine smokes at the vent.
  const fore = id => phase !== 'title' && typeof G !== 'undefined' && G && G.forecourt && G.forecourt[id];
  const hasIce = phase !== 'title' && typeof G !== 'undefined' && G && G.plant && G.plant.ice;
  const plantBroken = phase !== 'title' && typeof G !== 'undefined' && G && G.plant && Object.values(G.plant).some(p => p.broken);
  const roofLeft = up('billboard') ? '<div class="mark-billboard">Starlight<i>next right</i></div>' : '';
  const roofRight = `${up('solar') ? '<div class="mark-solar"></div>' : ''}${up('wifi') ? '<svg class="mark-dish" viewBox="0 0 24 24"><path d="M4 14a9 9 0 0 0 9 9L4 14z" fill="#D8CFB8"/><path d="M13 23L19 10" stroke="#D8CFB8" stroke-width="1.6"/><circle cx="19.5" cy="9" r="1.6" fill="#FFC46B"/></svg>' : ''}`;
  const trk = key => phase !== 'title' && typeof G !== 'undefined' && G && G.tracks ? (G.tracks[key] || 0) : 0;
  const bkBoard = trk('breakfast') >= 3 ? '· Full Breakfast ·' : trk('breakfast') === 2 ? '· Hot Breakfast ·' : (up('breakfast') || trk('breakfast') === 1) ? '· Breakfast ·' : null;
  const roomBoard = trk('rooms') >= 3 ? 'The Fine Rooms' : trk('rooms') === 2 ? 'Fine Rooms' : trk('rooms') === 1 ? 'Kept Rooms' : null;
  const boards = `${up('laundry') ? '<div class="mark-board left">Laundry</div>' : roomBoard ? `<div class="mark-board left">${roomBoard}</div>` : '<span></span>'}${bkBoard ? `<div class="mark-board mid">${bkBoard}</div>` : '<span></span>'}${up('piewindow') ? '<div class="mark-board right">Fresh Pie</div>' : '<span></span>'}`;
  const showBoards = up('laundry') || !!bkBoard || up('piewindow') || !!roomBoard;
  const walkwayProps = `${up('vending') ? '<div class="mark-vending"><i></i></div>' : ''}${up('deepclean') ? `<div class="mark-cart" style="left:${up('vending') ? 29 : 5}px"><i></i></div>` : ''}${up('pets') ? '<div class="mark-pets"><i></i></div>' : ''}${hasIce ? '<div class="mark-ice"><i></i></div>' : ''}${fore('shop') ? '<div class="mark-board mark-shopboard">Shop</div>' : ''}`;
  const courtMarks = `${up('truckpad') ? '<div class="mark-truckbays"></div>' : ''}${up('security') ? '<div class="mark-lamp" style="left:27%"></div><div class="mark-lamp" style="left:57%"></div>' : ''}${fore('pump') ? '<div class="mark-pump"><i></i><b></b></div>' : ''}${fore('wash') ? '<div class="mark-wash"><i></i></div>' : ''}${plantBroken ? '<div class="mark-smoke"><i></i><i></i><i></i></div>' : ''}`;
  // Weather Pass: the scene wears the night's sky — the sim's own
  // weatherFor, plus the dark-sign class when a storm has killed the
  // tube and the electrician hasn't been paid.
  const wxCls = (() => { if (phase === 'title' || typeof G === 'undefined' || !G || !G.night || typeof SIM === 'undefined') return '';
    try { const w = SIM.weatherFor(G, G.night); return ' wx-' + w.id + (SIM.signDarkActive(G) ? ' wx-signdark' : ''); } catch(e){ return ''; } })();
  return `<div id="scene" class="${sky} ${phase === 'title' ? 'attract' : 'chart'}${rooms.length > 24 ? ' tall' : ''}${opts && opts.slim ? ' slim' : ''}${typeof G !== 'undefined' && G && G.seasonKind === 'winter' ? ' winter' : ''} ${up('ac') ? 'has-ac' : ''} ${up('mattress') ? 'has-mattress' : ''} ${trk('lobby') ? 'lobby' + trk('lobby') : ''}${wxCls}">
    <div class="skyline"><svg viewBox="0 0 100 26" preserveAspectRatio="none"><path d="M0 26 L0 19 Q12 13 24 17 T48 15 Q58 11 66 14 L67.2 14 L67.2 8.5 L66.4 8.5 Q68 5.5 70 8.5 L69.2 8.5 L69.2 14 L74 15.5 Q86 12 100 17 L100 26 Z" fill="#241D3D"/><rect x="67.55" y="10.5" width="0.5" height="3.5" fill="#241D3D"/><circle cx="67.8" cy="9.2" r="0.55" fill="#FFC46B"/></svg></div>
    <div class="moon"${typeof G !== 'undefined' && G && G.night ? ` style="box-shadow:inset ${Math.round((0.5 - ((G.night % 30) / 30)) * 26)}px 1px 0 1px rgba(9,10,24,.88)"` : ''}></div>
    <div class="cloud c1"></div><div class="cloud c2"></div><div class="meteor"></div>
    ${phase === 'arrivals' ? '<div class="headlights"></div>' : ''}
    ${signSVG(phase)}
    <div class="building">
      ${roofLeft || roofRight ? `<div class="roofmarks"><span class="rm-left">${roofLeft}</span><span class="rm-right">${roofRight}</span></div>` : ''}
      <div class="roofline">STARLIGHT</div>
      <div class="awning"></div>
      ${showBoards ? `<div class="underawning">${boards}</div>` : ''}
      <div class="wall">${units}</div>
      <div class="walkway"></div>
      ${walkwayProps}
    </div>
    <div class="court"></div>
    ${courtCars(phase, rooms)}
    ${courtMarks}
    <div class="pool ${up('pool') ? 'pro' : ''}"><div class="shimmer"></div><div class="shimmer s2"></div>${up('pool') ? '<div class="pool-umb"></div><div class="pool-lounger" style="right:-15px"></div><div class="pool-lounger flip" style="right:-27px"></div>' : ''}</div>
    <div class="road"><div class="passcar"><i></i></div></div>
    <div class="cochere"></div>
    <div class="lobby"><b>LOBBY</b></div>
    ${wxCls ? '<div class="wxfx"></div>' : ''}
    <div class="vig"></div>
    <div class="grain"></div>
  </div>`;
}

// The court fills with the night's cars — a dusty row of them under the
// walkway, so the motel reads occupied before a single card is read.
// Morning shows last night's count (the register remembers who stayed).
const CAR_COLORS = ['#9C5A44', '#6E8296', '#D6C096', '#7E9068', '#8A6A50', '#5C6C7E'];
// VISUAL PASS 1: each car is also dealt a shape from the same night's
// rotation — sedan, wagon or pickup — a two-tone roof for some, and a
// facing (odd bays nose the other way). Pure paint: the count, the bays
// and the colours are exactly what they were.
const CAR_KINDS = ['sedan', 'wagon', 'sedan', 'pickup', 'wagon', 'sedan'];
function courtCars(phase, rooms){
  let n = rooms.filter(r => r.state === 'occupied').length;
  if (phase === 'morning' && typeof G !== 'undefined' && G && G.lastReport) n = G.lastReport.occupied;
  n = Math.min(n, 5);
  if (!n) return '';
  const night = (typeof G !== 'undefined' && G && G.night) || 1;
  // Bays clear the pool (30%–56%, plus its deck ring) in every geometry:
  // no car parks in the water, none noses into the deck.
  const spots = [1.5, 14.5, 58, 71, 84];
  let out = '';
  for (let i = 0; i < n; i++){
    const c = CAR_COLORS[(night * 3 + i * 2) % CAR_COLORS.length];
    const kind = CAR_KINDS[(night + i) % CAR_KINDS.length];
    const tone = kind !== 'pickup' && (night + i * 3) % 2 === 0 ? ' twotone' : '';
    const flip = i % 2 === 1 ? ' flip' : '';
    out += `<div class="car ${kind}${tone}${flip}" style="left:${spots[i]}%;--car:${c}"><i></i><b></b></div>`;
  }
  return out;
}

function deskbarHTML(){
  // Over the ending, the bar closes its book (Visual Pass 2): no live
  // night, no guests "in house" on the page that ends the season —
  // the summer, its close, and the final till.
  if (G.over) return `<div class="deskbar">
    <span class="db-sys">★ THE STARLIGHT</span>
    <span class="db-night">${G.over === 'season' ? `${G.seasonKind === 'winter' ? 'The Winter' : `Summer ${G.season}`} · Season's end` : `Closed · Night ${G.stats.nights}`}</span>
    <span class="db-cash ${G.cash < 0 ? 'neg' : ''}" id="db-cash">${money(G.cash)}</span>
    <button class="sndbtn" id="btn-sound">${audio.on ? 'Sound on' : 'Sound off'}</button>
  </div>`;
  const occ = G.rooms.filter(r => r.state === 'occupied').length;
  const dn = (G.lastReport && (G.over || G.tonight)) ? G.lastReport.night : G.night;
  return `<div class="deskbar">
    <span class="db-sys">★ THE STARLIGHT</span>
    <span class="db-night">Night ${dn} · ${WDS[SIM.dowOf(dn)]}</span>
    <span class="db-rate"><span class="db-stars">${stars(G.rating)}</span> <span class="db-rating">${G.rating.toFixed(1)}</span></span>
    <span class="db-house">${occ}/${G.rooms.length} in house</span>
    ${G.credit > 0 ? `<span class="db-credit${G.squeeze ? ' squeeze' : ''}">Credit ${money(G.credit)}</span>` : ''}
    <span class="db-cash ${G.cash < 0 ? 'neg' : ''}" id="db-cash">${money(G.cash)}</span>
    <button class="sndbtn" id="btn-sound">${audio.on ? 'Sound on' : 'Sound off'}</button>
  </div>`;
}
function deskOpen(panel){ return `<div id="desk">${G ? deskbarHTML() : ''}<div id="panel">${panel}</div></div>`; }

/* ---------- draft (morning decisions) ---------- */
function initDraft(){
  const cleans = {};
  let used = 0;
  const pool0 = SIM.housekeepingPool(G, false);
  for (const r of G.rooms) if (r.state === 'dirty') {
    let lvl = r.dirt >= 70 ? 'deep' : 'standard';
    if (used + SIM.cleanMinutes(G, lvl) > pool0) lvl = 'quick';
    if (used + SIM.cleanMinutes(G, lvl) > pool0) lvl = 'skip';
    cleans[r.id] = lvl; used += SIM.cleanMinutes(G, lvl);
  }
  draft = { rate: Math.round(55 + G.rating * 7), premiumRate: null, klassStep: { deluxe: SIM.klassStepOf(G, 'deluxe'), suite: SIM.klassStepOf(G, 'suite') }, cleans, services: [], extraCleaner: false, sel: null, inquiryDecision: null, moving: false, handyman: false, vouchers: false, book: 0 };
}
function draftMinutes(){
  let m = 0;
  for (const id in draft.cleans) m += SIM.cleanMinutes(G, draft.cleans[id]);
  m += (draft.services || []).length * 20;
  return m;
}
function applyDraftToPlan(){
  // The sim's contract is a map {roomId: level} — draft.cleans already is one.
  SIM.planDay(G, { rate: draft.rate, premiumRate: draft.premiumRate, klassStep: draft.klassStep, cleans: draft.cleans, services: draft.services || [], extraCleaner: draft.extraCleaner, inquiryDecision: draft.inquiryDecision, handyman: draft.handyman, vouchers: draft.vouchers, book: draft.book || 0 });
}

/* ---------- screens ---------- */
function renderTitle(){
  const sv = loadSave();
  const fakeSegs = ['trucker', 'family', 'longstay', 'tourist', 'crew', 'family', 'trucker', 'longstay', 'tourist', 'crew', 'family', 'trucker', 'longstay', 'tourist', 'family', 'crew'];
  const fake = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, state: 'occupied', guest: { segment: fakeSegs[i] } }));
  app.innerHTML = sceneHTML('sky-desk', fake, 'title') + deskOpen(`
    <div class="paper titlecard">
      <p class="pitch">Sixteen rooms, one neon star, and a highway that decides whether tonight you eat. Work the desk — every guest remembers, and some of them write it down.</p>
      ${sv ? `<button class="btn btn-primary" id="btn-continue">Continue — ${sv.seasonKind === 'winter' ? 'Winter · ' : sv.season > 1 ? `Summer ${summerWord(sv.season)} · ` : ''}Night ${sv.night}</button>` : ''}
      <div class="modecard"><div class="mc-main"><div class="mc-name">A new season</div><div class="mc-line">Eighty-four nights from an empty house — the whole summer is yours to make.</div></div><button class="btn ${sv ? 'btn-walnut' : 'btn-primary'}" id="btn-new">New season</button></div>
      <div class="modecard"><div class="mc-main"><div class="mc-name">The shared season</div><div class="mc-line">Everyone who opens one today starts the same summer — same road, same weather, same luck.</div></div><button class="btn btn-walnut" id="btn-shared">Shared season</button></div>
      <div class="modecard"><div class="mc-main"><div class="mc-name">Tonight only</div><div class="mc-line">One night at a standing hotel — night 43, the Suites just opened across the highway, the same house for the whole world today, ${todayLabel()}. One sitting; your season is never touched.${tonightBestLine()}</div></div><button class="btn btn-walnut" id="btn-tonight">Tonight only</button></div>
      ${sv && sv.ledger && sv.ledger.length ? `<div class="reg-title" style="margin-top:16px">The Keeper's Ledger</div>${sv.ledger.map(ledgerRow).join('')}` : ''}
      <div class="fine">A season is 84 nights · autosaves on this device</div>
    </div>`);
  const nb = document.getElementById('btn-new');
  if (nb) nb.onclick = () => {
    if (sv && !confirm('Start a new season? The current one is wiped.')) return;
    G = SIM.createGame((Date.now() % 900000) + 1000, typeof CONTENT !== 'undefined' ? CONTENT : null);
    applyCarry();
    draft = null; save(); render();
  };
  const cb = document.getElementById('btn-continue');
  if (cb) cb.onclick = () => { G = sv; draft = null; render(); };
  const shb = document.getElementById('btn-shared');
  if (shb) shb.onclick = () => {
    if (sv && !confirm('Start the shared season? The current season is wiped.')) return;
    tonightMode = false;
    G = SIM.createGame(dailySeed(), typeof CONTENT !== 'undefined' ? CONTENT : null);
    applyCarry();
    draft = null; save(); render();
  };
  const tnb = document.getElementById('btn-tonight');
  if (tnb) tnb.onclick = () => {
    tonightMode = true;
    G = SIM.buildTonight(dailySeed(), typeof CONTENT !== 'undefined' ? CONTENT : null);
    draft = null; save(); render();
  };
}
function tonightBestLine(){
  try {
    const b = JSON.parse(localStorage.getItem(TONIGHT_BEST_KEY) || 'null');
    if (!b) return '';
    return ` Best night on this device: ${money(b.profit)} (${b.date}).`;
  } catch(e){ return ''; }
}

function reportHTML(){
  const rep = G.lastReport;
  if (!rep) return '';
  const c = rep.costs;
  // The night desk leaves one line at the foot of the register
  // (Improvement Pass 2): the nightNotes were written for this page and
  // never shown. Rotation is by the night the register reports, so the
  // same night always closes with the same line. Fix Pass 5: the pool
  // is 36 now — the first 24 rotate through the season's first two
  // months, and the last 12 are reserved for the long month (nights
  // 57-84), so the register's voice ages with the season and no line
  // closes more than about two or three nights in a summer.
  const NN = CONTENT.nightNotes;
  const note = rep.night >= 57 ? NN[24 + (rep.night - 57) % 12] : NN[(rep.night - 1) % 24];
  const row = (label, v, cls) => `<div class="led ${cls || ''}"><span>${label}</span><b>${money(v)}</b></div>`;
  const FACTOR_SHORT = { clean: 'Clean', condition: 'Wear', wait: 'Wait', amenities: 'Amen.', noise: 'Noise', match: 'Fit' };
  const FACTOR_SENT = { clean: 'The cleaning', condition: 'The wear and tear', wait: 'The wait at the desk', amenities: 'The amenities', noise: 'The noise', match: 'The room fit' };
  const co = rep.checkouts.map(x => {
    const cls = x.score >= 80 ? 'hi' : x.score >= 60 ? 'mid' : 'lo';
    let bars = '';
    if (x.comp){
      const chips = Object.keys(FACTOR_SHORT).map(k => {
        const v = Math.max(0, Math.min(100, x.comp[k]));
        const kind = k === x.decider && x.stars <= 3 ? ' dec' : (k === x.best && x.stars >= 4 ? ' best' : '');
        return `<span class="cob${kind}"><span class="bar"><i style="width:${v}%"></i></span>${FACTOR_SHORT[k]} ${v}</span>`;
      }).join('');
      bars = `<div class="co-bars">${chips}</div>` +
        (x.stars <= 3 && x.decider ? `<div class="co-dec">${FACTOR_SENT[x.decider]} decided it.</div>` : '') +
        (x.stars >= 5 && x.best ? `<div class="co-dec good">${FACTOR_SENT[x.best]} carried it.</div>` : '');
    }
    return `<div class="cow"><div class="co"><b>${esc(x.name)}</b> <span class="segtag">${SIM.SEGMENTS[x.segment].label}</span> <span class="cst ${cls}">${stars(x.stars)}</span>${x.inspector ? ' <span class="chtag">★ The Guide’s inspector — that was him</span>' : ''}</div>${bars}</div>`;
  }).join('');
  const reviews = rep.checkouts.map((x, ci) => ({ x, ci })).filter(({ x }) => x.review);
  const myReply = G.reply && G.reply.night === G.night ? G.reply : null;
  const replyHint = !myReply && G.phase === 'morning' && !G.over
    ? '<div class="hk-note" style="margin:0 0 8px">The road reads your replies tonight. Gracious always lands kindly. Funny delights a happy guest and can curdle on a sour card. Firm earns respect when a card is unfair — and sounds cold on a kind one.</div>' : '';
  const rev = reviews.map(({ x, ci }) => `
    <div class="commentcard ${x.review.stars <= 2 ? 'bad' : ''}">
      <div class="cc-head"><span class="cc-stars cst ${x.review.stars >= 4 ? 'hi' : x.review.stars === 3 ? 'mid' : 'lo'}">${stars(x.review.stars)}</span> ${esc(x.name)}</div>
      <blockquote>“${esc(x.review.text)}”</blockquote>
      ${myReply && myReply.idx === ci ? `<div class="replyline">Your reply — “${esc(myReply.text)}” ${myReply.mult >= 1.08 ? 'That one will travel well.' : myReply.mult >= 1 ? 'That will travel fine.' : 'That may travel badly.'}</div>`
        : (!myReply && G.phase === 'morning' && !G.over) ? `<div class="replyrow"><span class="replylbl">Reply — one a morning:</span><button class="stamp sm" data-reply="${ci}:gracious">Gracious</button><button class="stamp sm" data-reply="${ci}:funny">Funny</button><button class="stamp sm" data-reply="${ci}:firm">Firm</button></div>` : ''}
    </div>`).join('');
  return `<div class="paper register${G.squeeze ? ' squeezed' : ''}">
    <div class="reg-tab">NIGHT AUDIT</div>
    <div class="reg-title">The Register</div>
    <div class="reg-head">Last night — ${esc(rep.dow)}</div>
    <div class="reg-sub">${rep.occupied}/${G.rooms.length} rooms filled · rating now ${rep.ratingAfter.toFixed(1)}★${rep.droveOn ? ` · ${rep.droveOn} drove on over the price` : ''}</div>
    ${rep.phoneLine ? `<div class="reg-sub">${esc(rep.phoneLine)}</div>` : ''}
    ${rep.walkLine ? `<div class="reg-sub">${esc(rep.walkLine)}</div>` : ''}
    ${rep.groupLine ? `<div class="reg-sub">${esc(rep.groupLine)}</div>` : ''}
    ${rep.blockLine ? `<div class="reg-sub">${esc(rep.blockLine)}</div>` : ''}
    ${rep.regularLine ? `<div class="reg-sub">${esc(rep.regularLine)}</div>` : ''}
    ${(rep.namedLines || []).map(l => `<div class="reg-sub">${esc(l)}</div>`).join('')}
    ${(rep.histLines || []).map(l => `<div class="reg-sub">${esc(l)}</div>`).join('')}
    ${(rep.crewLines || []).map(l => `<div class="reg-sub">${esc(l)}</div>`).join('')}
    ${(rep.momentLines || []).map(l => `<div class="reg-sub">${esc(l)}</div>`).join('')}
    ${rep.beatLine ? `<div class="reg-sub">${esc(rep.beatLine)}</div>` : ''}
    ${rep.weatherLine ? `<div class="reg-sub">${esc(rep.weatherLine)}</div>` : ''}
    ${rep.freezeLine ? `<div class="reg-sub">${esc(rep.freezeLine)}</div>` : ''}
    ${rep.snowLine ? `<div class="reg-sub">${esc(rep.snowLine)}</div>` : ''}
    ${rep.squeezeLine ? `<div class="reg-sub${G.squeeze ? ' squeeze-line' : ''}">${esc(rep.squeezeLine)}</div>` : ''}
    ${rep.plantLine ? `<div class="reg-sub">${esc(rep.plantLine)}</div>` : ''}
    ${rep.levelLine ? `<div class="reg-sub">${esc(rep.levelLine)}</div>` : ''}
    ${rep.serviceLine ? `<div class="reg-sub">${esc(rep.serviceLine)}</div>` : ''}
    ${rep.guideLine ? `<div class="reg-sub">${esc(rep.guideLine)}</div>` : ''}
    ${rep.segLine ? `<div class="reg-sub">${esc(rep.segLine)}</div>` : ''}
    ${rep.mktLine ? `<div class="reg-sub">${esc(rep.mktLine)}</div>` : ''}
    ${rep.ratingLine ? `<div class="reg-sub">${esc(rep.ratingLine)}</div>` : ''}
    ${rep.rivalLine ? `<div class="reg-sub">${esc(rep.rivalLine)}</div>` : ''}
    ${rep.foreLine ? `<div class="reg-sub">${esc(rep.foreLine)}</div>` : ''}
    ${rep.placardLine ? `<div class="reg-sub">${esc(rep.placardLine)}</div>` : ''}
    ${row('Room revenue', rep.revenue - (rep.phoneDeposit || 0) - (rep.momentMoney || 0))}
    ${rep.phoneDeposit ? row('Phone deposit — the location scout', rep.phoneDeposit) : ''}
    ${rep.momentMoney ? row('Moments at the desk', rep.momentMoney) : ''}
    ${row('Mortgage', -c.mortgage, 'out')}
    ${row('Utilities', -c.utilities, 'out')}
    ${c.heating ? row('Heating — the boiler ran', -c.heating, 'out') : ''}
    ${row('Housekeeping', -c.housekeeping, 'out')}
    ${c.insurance ? row('Insurance &amp; county tax', -c.insurance, 'out') : ''}
    ${c.billboard ? row('Billboard lease', -c.billboard, 'out') : ''}
    ${row('Laundry &amp; supplies', -(c.laundry + c.supplies), 'out')}
    ${c.breakfast ? row('Breakfast nook', -c.breakfast, 'out') : ''}
    ${c.handyman ? row('Handyman', -c.handyman, 'out') : ''}
    ${c.staff ? row('Staff wages', -c.staff, 'out') : ''}
    ${c.interest ? row('Credit interest', -c.interest, 'out') : ''}
    <div class="led total"><span>Night's result</span><b>${money(rep.profit)}</b></div>
    ${rep.creditDrawn ? `<div class="led"><span>Credit line drawn overnight</span><b>${money(rep.creditDrawn)}</b></div>` : ''}
    ${G.cashHistory && G.cashHistory.length > 1 ? `<div class="sparkrow"><span>The till, night by night</span>${sparkSVG(G.cashHistory, 210, 34)}</div>` : ''}
    ${rep.checkouts.length ? `<div class="reg-title" style="margin-top:14px">Checked out</div><div class="hk-note" style="margin:0 0 6px">How each guest judged the night — six marks out of 100, weighed the way their kind weighs them. On a poor card, the outlined mark is the one that decided the stars.</div>${co}` : ''}
    ${reviews.length ? `<div class="reg-title" style="margin-top:14px">Comment cards</div>${replyHint}${rev}` : ''}
    <div class="reg-note">${esc(note)}</div>
  </div>`;
}

function renderMorning(){
  SIM.ensureSeason(G); // the morning's controls write sim state (advertising above all): the state must exist before they render — a fresh or older save had no mkt until the first desk-open, and every advertising button silently refused
  if (!draft) initDraft();
  const premCount = G.rooms.filter(r => r.tier === 'renovated').length;
  const deluxeCount = G.rooms.filter(r => r.klass === 'deluxe').length;
  const suiteCount = G.rooms.filter(r => r.klass === 'suite').length;
  if (premCount && draft.premiumRate == null) draft.premiumRate = G.ratePremium != null ? G.ratePremium : Math.min(220, draft.rate + 25);
  const dirty = G.rooms.filter(r => r.state === 'dirty');
  const used = draftMinutes();
  const pool = SIM.housekeepingPool(G, draft.extraCleaner);
  const fc = SIM.forecast(G, draft.rate);
  const PLURALS = { trucker:'truckers', family:'families', crew:'work crews', longstay:'long-stays', tourist:'Route 66 tourists' };
  const segNames = Object.entries(fc.bySeg).sort((a, b) => b[1] - a[1])
    .filter(([, v]) => v >= 0.25).slice(0, 2).map(([k]) => PLURALS[k]).join(' and ');
  const fcLo = fc.lo, fcHi = fc.hi;
  const moodLine = fc.moodHint === 'busy' ? 'The highway sounds busy tonight.'
                 : fc.moodHint === 'quiet' ? 'The road sounds quiet tonight — thin traffic, thinner wallets.'
                 : 'An ordinary road tonight.';
  const evidence = G.lastReport
    ? ` Last night: ${G.lastReport.occupied} of ${G.rooms.length} doors filled, ${money(G.lastReport.roomRevenue)} in room rent.`
    : G.tonight
      ? ' One night only, at the house as it stands — the register is blank, and the Suites are lit across the highway.'
      : ' First night: the register is blank, and the road is the road.';
  const inHouse = G.rooms.filter(r => r.state === 'occupied').length;
  const ready = G.rooms.filter(r => r.state === 'ready').length;

  const inqCard = G.inquiry ? `<div class="paper inquiry decision">
      <div class="reg-title">A note by the phone — block inquiry</div>
      <div class="inq-text">${esc(G.inquiry.text)}</div>
      <div class="inq-terms">${G.inquiry.rooms} room${G.inquiry.rooms > 1 ? 's' : ''} · ${G.inquiry.nights} nights · $${G.inquiry.ratePer}/room/night · $${G.inquiry.rooms * G.inquiry.nights * G.inquiry.ratePer} all told if they stay</div>
      <div class="inq-stamps">
        <button class="stamp ${draft.inquiryDecision === 'accept' ? 'on' : ''}" data-inq="accept">Accept</button>
        <button class="stamp skip ${draft.inquiryDecision === 'decline' ? 'on' : ''}" data-inq="decline">Decline</button>
      </div>
      <div class="hk-note">No answer by desk time, and they book elsewhere.</div>
    </div>` : '';

  // Designer Pass 3: the naming card — offered from the morning of
  // night 20 until the keeper chooses. One door opens, one closes,
  // and the choice stands for the season.
  const posCard = (!G.position && !G.tonight && !G.over && G.night >= 20) ? `<div class="paper inquiry decision">
      <div class="reg-title">The road is naming the house</div>
      <div class="inq-text">Twenty nights in, the highway has started calling the Starlight something — and the name is yours to pick. It will bend who comes, and how at home they feel, for the rest of the season. One door opens. One door closes. There is no renaming it later.</div>
      ${Object.values(SIM.POSITIONS).map(P => `<div class="inq-terms" style="margin-top:10px"><b>${P.name}</b> — ${P.line}<br>${P.opens}<br>${P.closes}</div>
      <div class="inq-stamps"><button class="stamp" data-pos="${P.id}">Become ${P.name}</button></div>`).join('')}
    </div>` : '';

  // Designer Pass 5: the pressure-beat card — shown while a beat runs
  // and its stance is untaken. The cautious default applies meanwhile;
  // the card waits until the window closes.
  const beatDue = Object.values(SIM.BEATS).find(B => !G.tonight && !G.over && G.seasonKind !== 'winter' && G.night >= B.from && G.night <= B.to && !(G.beats && G.beats[B.id] && G.beats[B.id].stance));
  const beatCard = beatDue ? `<div class="paper inquiry decision">
      <div class="reg-title">${esc(beatDue.name)}</div>
      <div class="inq-text">${esc(beatDue.head)}</div>
      ${beatDue.options.map(o => `<div class="inq-terms" style="margin-top:10px"><b>${esc(o.name)}</b> — ${esc(o.line)}</div>
      <div class="inq-stamps"><button class="stamp" data-beat="${beatDue.id}:${o.id}">${esc(o.name)}</button></div>`).join('')}
      <div class="hk-note">Leave it unanswered and the cautious way applies itself — but the window won't wait past night ${beatDue.to}.</div>
    </div>` : '';

  // Weather Pass: the electrician's card — offered on a storm
  // morning while the sign is still unfixed. The forecast has named
  // the storm; whether the tube would actually have failed is the
  // night's own business, and the register says so either way.
  const signCard = (!G.over && SIM.weatherFor(G, G.night).id === 'storm' && G.signFix !== G.night) ? `<div class="paper inquiry decision">
      <div class="reg-title">The sign, before the storm</div>
      <div class="inq-text">A storm is coming in tonight, and the sign's oldest tube has been buzzing since Tuesday. The electrician will climb up this morning and make it fast — <b>$${SIM.SIGN_FIX_COST}</b> — or you can chance the tube and keep the money. A dark sign on a storm night is a house the road cannot read.</div>
      <div class="inq-stamps"><button class="stamp" data-signfix="1">Send the electrician up — $${SIM.SIGN_FIX_COST}</button></div>
      <div class="hk-note">Leave it, and the night decides.</div>
    </div>` : '';

  const cal = SIM.calendarEntry(G, G.night);
  const nxt = SIM.nextCalendar(G, G.night);
  const seasonCard = `<div class="paper seasoncard">
      <div class="reg-title">The Season${G.seasonKind === 'winter' ? ' — Winter' : G.season > 1 ? ` — Summer ${summerWord(G.season)}` : ''} · Night ${G.night} of ${SIM.seasonNights(G)}</div>
      <div class="meter seasonmeter"><i style="width:${Math.round(G.night / SIM.seasonNights(G) * 100)}%"></i></div>
      <div class="season-line">${cal ? `<b>${esc(cal.name)}</b> — ${esc(cal.note)}` : 'A clear stretch of highway. Nothing on the calendar but the weather.'}</div>
      ${(() => { const fcw = SIM.forecastWeather(G); return `<div class="season-next"><b>The sky</b> — tonight: <b>${esc(fcw[0].label)}</b> (${esc(fcw[0].blurb)}).${G.tonight ? '' : ` Tomorrow: <b>${esc(fcw[1].label)}</b>. The night after: <b>likely ${esc(fcw[2].label)}</b> — the third night is the forecast's word, not the sky's promise.`}</div>`; })()}
      ${G.seasonKind === 'winter' ? `<div class="season-next">${SIM.coldLevel(G, G.night) >= 2 ? `<b>The deep cold sits on the house tonight</b> — the boiler runs all night at $3.20 a room, and pipes are the nightly prayer: an empty room is a cold room, and cold rooms burst.` : SIM.coldLevel(G, G.night) === 1 ? `<b>A cold night</b> — the boiler earns its money at $1.60 a room, taken in the audit like any other bill.` : `<b>The thaw's mild air</b> — no heating bill tonight. The creek, mind, is up.`}</div>` : ''}
      ${!G.tonight ? `<div class="season-next">Prestige <b>${SIM.prestige(G)}</b> — the grounds as the road reads them; a kept house is forgiven more on the card.</div>` : ''}
      ${!G.tonight ? `<div class="season-next" style="margin-top:6px"><b>The roads</b> — ${Object.keys(SIM.SEGMENTS).map(k => { const lv = SIM.segLevel(G, k); return `${esc(SIM.SEGMENTS[k].label)} — ${lv > 0 ? `standing ${lv}, taken` : 'not yet'}`; }).join(' · ')}</div>` : ''}
      ${!G.tonight && G.placards ? `<div class="season-next" style="margin-top:6px"><b>The placards</b> — the highway association's goals for this house:<br>${G.placards.dealt.map(id => { const p = SIM.PLACARDS.find(x => x.id === id); const won = G.placards.won[id]; return `${won ? '✓' : '·'} ${esc(p.name)} — ${esc(p.line)} <i>$${p.bounty}${won ? ` · won night ${won}` : ''}</i>`; }).join('<br>')}</div>` : ''}
      ${nxt ? `<div class="season-next">Coming night ${nxt.from}${nxt.to > nxt.from ? '–' + nxt.to : ''}: ${esc(nxt.name)} — in ${nxt.from - G.night} night${nxt.from - G.night === 1 ? '' : 's'}.</div>` : ''}
      ${(G.blocks || []).map(b => `<div class="season-next">On the books: the film crew holds <b>${b.rooms} rooms on night ${b.night}</b> at $${b.rate} a door — filled from the ready rooms when the desk opens.${b.night === G.night ? ' That is tonight: clean for them first.' : ''}</div>`).join('')}
      ${G.position && SIM.POSITIONS[G.position.id] ? `<div class="season-next">The house's name — <b>${SIM.POSITIONS[G.position.id].name}</b>: ${SIM.POSITIONS[G.position.id].line} Chosen on night ${G.position.night}; it stands for the season.</div>` : ''}
      ${!G.tonight && !G.over && G.seasonKind !== 'winter' ? Object.values(SIM.BEATS).map(B => { const st = (G.beats || {})[B.id]; if (st && st.stance && G.night > B.to) return ''; if (G.night >= B.telegraph && G.night < B.from) return `<div class="season-next">Coming night ${B.from}: <b>${B.name}</b> — ${B.id === 'war' ? 'the Desert Inn is printing a billboard.' : B.id === 'closure' ? 'the county bridge crew is measuring the road.' : 'the forecast has been saying the same word for three days.'}</div>`; if (G.night >= B.from && G.night <= B.to) return `<div class="season-next"><b>${B.name}</b> — night ${G.night - B.from + 1} of ${B.to - B.from + 1}. Your stance: <b>${B.options.find(o => o.id === SIM.beatStance(G, B.id)).name}</b>${st && st.stance ? '' : ' (the cautious way, until you answer)'}.</div>`; return ''; }).join('') : ''}
      ${!G.tonight && G.seasonKind !== 'winter' && !G.regularGone && G.night >= 28 && (G.night - 1) % 7 === 6 ? `<div class="season-next">Tomorrow night is a Friday: <b>Earl Dobbins</b> drives his route and Room 4 is his. Keep it empty and cleaned, and he'll keep coming.</div>` : ''}
      ${!G.tonight && G.seasonKind !== 'winter' && !G.regularGone && G.night >= 29 && (G.night - 1) % 7 === 0 ? `<div class="season-next">Tonight: <b>Earl Dobbins</b>, his Friday room — <b>Room 4</b>. Leave it empty and ready at the desk and he takes it at the card, no fuss.${G.regular && G.regular.kept ? ` He has kept <b>${G.regular.kept} ${G.regular.kept === 1 ? 'Friday' : 'Fridays'}</b> so far.` : ''}${G.regular && G.regular.streakMiss === 1 ? ` <b>He drove on last Friday — one more dark Friday and he takes his route elsewhere.</b>` : ''}</div>` : ''}
      ${!G.tonight && !G.over ? (SIM.namedCast(G) || []).map(def => { const st = (G.named || {})[def.id]; if (st && st.gone) return ''; const dueT = def.due(G, G.night), dueTm = def.due(G, G.night + 1); if (!dueT && !dueTm) return ''; return `<div class="season-next">${dueT ? `Tonight: <b>${def.name}</b> — ${def.want}.` : `Tomorrow night: <b>${def.name}</b> — ${def.want}.`}${G.rating < 3.2 ? ` <b>But word travels — at ${G.rating.toFixed(1)} stars they won't come. Lift the rating and they will.</b>` : ''}${st && st.kept ? ` Kept <b>${st.kept}</b> so far.` : ''}${st && st.streakMiss === 1 ? ` <b>Missed last time — one more and they're gone.</b>` : ''}</div>`; }).join('') : ''}
      ${!G.tonight && (G.credit >= 6000 || G.cash < 0) ? `<div class="season-next"><b>The squeeze is on.</b> The line stands at $${G.credit.toLocaleString('en-US')} of $8,000${G.cash < 0 ? ', and the cash is under water' : ''}. The phone will ring more; the deals on the desk will run meaner. Claw the line back under $6,000 and it eases.</div>` : ''}
      ${!G.tonight ? `<div class="season-next" style="margin-top:6px"><b>The place, all told</b> — ${money(SIM.worthOf(G))}: ${money(G.cash)} in the drawer, ${money(SIM.buildValueOf(G))} standing in the walls${G.credit > 0 ? `, less ${money(G.credit)} still owed on the line` : ''}. The season is graded on all of it, not the drawer alone.</div>` : ''}
      <div class="season-goal">Starlight Legend asks <b>$30,000 all told and 4.2★</b> by Night ${SIM.seasonNights(G)}; Season Saved, <b>$20,000 and 3.5★</b>. ${G.credit > 0 ? `Credit line: <b>${money(G.credit)}</b> of $8,000 drawn.` : 'The $8,000 credit line sits untouched in its envelope.'}</div>
      <div class="deskrow" style="margin-top:10px"><button class="btn btn-ghost dk" id="btn-calendar">The season calendar</button><button class="btn btn-ghost dk" id="btn-catalog">Supply catalog &amp; bank</button></div>
    </div>`;

  // Winter Pass: the first winter morning carries the terms of the
  // carry in the open — what it cost to winterize, what came through,
  // and who isn't coming till spring.
  const winterCard = (G.seasonKind === 'winter' && G.night === 1 && G.winterFee) ? `<div class="paper inspection cert">
      <div class="reg-title">The House, Winterized</div>
      <div class="inq-text">The Starlight stays open this year. Winterizing took ${money(G.winterFee)} out of the till before the first night — the boiler serviced, the pipes lagged, salt and shovels by the door. Everything else came through as it stood: the rooms and their pasts, the crew (rested over the break, their levels and stories kept), the book, the roads' standing, and ${money(G.cash)} in the drawer${G.credit > 0 ? `, less ${money(G.credit)} still owed on the line` : ''}. The billboard lease lapsed with the summer. Earl Dobbins winters in Arizona, and Wanda Pepper with her sister in New Mexico — a postcard from each is pinned by the phone. The house's name is yours to choose again, twenty nights in. Seventy nights, keeper. Keep the boiler lit.</div>
    </div>` : '';

  const inspCard = (G.lastInspection && G.lastInspection.night === G.night) ? `<div class="paper inspection ${G.lastInspection.outcome}">
      <div class="reg-title">The Inspector — This Morning</div>
      <div class="inq-text">${esc(G.lastInspection.text)}</div>
    </div>` : '';

  const chNoteCard = (G.challengeNote && G.challengeNote.night === G.night) ? `<div class="paper inspection cert">
      <div class="reg-title">A Name Kept</div>
      <div class="inq-text">${esc(G.challengeNote.text)}</div>
    </div>` : '';

  const bankCard = (G.bankLetter && G.bankLetter.night === G.night) ? `<div class="paper inspection fine">
      <div class="reg-title">The Bank Writes</div>
      <div class="inq-text">Your line stood at ${money(G.bankLetter.credit)} at settlement — past the $4,000 mark where the rate steps up: 0.25% a night on the first $4,000, 0.5% to $6,000, and 0.75% on everything past that. And one term in plain ink: a night whose bills beat the cash and the line together is the night the Starlight is theirs. They were polite about it. Banks are, the first time.</div>
    </div>` : '';

  const standCard = (G.standing && G.standing.night === G.night) ? `<div class="paper inspection cert">
      <div class="reg-title">The Standing at Halfway</div>
      ${G.seasonKind === 'winter'
        ? `<div class="inq-text">Night 35 of 70 is behind you. Cash ${money(G.standing.cash)}, the sign at ${G.standing.rating}★, ${G.standing.occ}% of the doors filled so far. Hold this exact pace and the winter ends with the place worth near ${money(G.standing.proj)} — ${esc(G.standing.pace)}, if the stars hold. They never quite hold: the second half is the colder half, with the deep cold and the big snow still in it, and the thaw at the end of it.</div>`
        : `<div class="inq-text">Night 42 of 84 is behind you. Cash ${money(G.standing.cash)}, the sign at ${G.standing.rating}★, ${G.standing.occ}% of the doors filled so far. Hold this exact pace and the summer ends with the place worth near ${money(G.standing.proj)} — ${esc(G.standing.pace)}, if the stars hold. They never quite hold: the second half is the louder half, with the Starling Suites open across the highway and the fair at the end of it.</div>`}
    </div>` : '';

  const svcRows = G.rooms.filter(r => r.state === 'occupied' && r.guest && !r.guest.serviced).map(r => `
    <div class="fobrow">
      <div class="fob"><span>${r.id}</span></div>
      <div class="fobtag">Room ${r.id} · ${esc(r.guest.name)} — in house${r.size === 'large' ? ' · a big room' : ''}</div>
      <div class="stamps"><button class="stamp ${(draft.services || []).includes(r.id) ? 'on' : ''}" data-service="${r.id}">Service — 20m</button></div>
    </div>`).join('');

  const mkt = G.mkt || { focus: {}, ad: 0, pkg: { weekend: false, weekly: false } };
  const mktCard = `<div class="paper">
      <div class="reg-title">The word gets out — $${SIM.mktCost(G)} a night, as it stands</div>
      <div class="hk-note">A campaign talks to one road at a time — $9 a night while it runs, and that road runs a quarter thicker. An advert talks to all of them at once.</div>
      ${G.seasonKind !== 'winter' && G.night >= 57 && G.night <= 70 ? '<div class="hk-note">The long month: the walk-in road runs a tenth thin till night 70. An advert or a campaign holds it at full strength.</div>' : ''}
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
        ${Object.keys(SIM.SEGMENTS).map(k => `<button class="stamp sm" data-focus="${k}" ${mkt.focus[k] ? 'style="border-color:var(--brass);color:var(--brass)"' : ''}>${esc(SIM.SEGMENTS[k].label)}${mkt.focus[k] ? ' — running' : ''}</button>`).join('')}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
        ${SIM.AD_TIERS.map((t, i) => `<button class="stamp sm" data-ad="${i}" ${mkt.ad === i ? 'style="border-color:var(--brass);color:var(--brass)"' : ''}>${esc(t.name)}${t.cost ? ` — $${t.cost}/night` : ''}</button>`).join('')}
      </div>
      <div class="hk-note" style="margin-top:8px">Packages are standing offers the road can take you up on — a tenth off the rate for a guaranteed second night, or the trucker's week at 85%.</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
        <button class="stamp sm" data-pkg="weekend" ${mkt.pkg.weekend ? 'style="border-color:var(--brass);color:var(--brass)"' : ''}>The Weekend Two-Night${mkt.pkg.weekend ? ' — offered' : ''}</button>
        <button class="stamp sm" data-pkg="weekly" ${mkt.pkg.weekly ? 'style="border-color:var(--brass);color:var(--brass)"' : ''}>The Trucker Weekly${mkt.pkg.weekly ? ' — offered' : ''}</button>
      </div>
      ${Object.keys(SIM.SEGMENTS).filter(k => SIM.segLevel(G, k) > 0).map(k => `<div class="hk-note" style="margin-top:6px">${esc(SIM.SEGMENTS[k].label)} — taken with the place (standing ${SIM.segLevel(G, k)}): the road runs thicker, its people forgive the card and notice dirt deeper, and they send their own.</div>`).join('')}
      ${SIM.hasTown(G, 'piecase') ? `<label class="chk" id="btn-vouchers" style="margin-top:10px"><span class="box">${draft.vouchers ? '✓' : ''}</span> Sell diner vouchers tonight — $3.50 a room over the counter; the pie window stays dark</label>` : ''}
    </div>`;

  const guideCard = (G.guide && G.guide.night === G.night) ? `<div class="paper inspection cert">
      <div class="reg-title">From the Highway Guide — the rankings</div>
      ${G.guide.rows.map((r, i) => `<div class="inq-text" style="margin-top:6px;${r.you ? 'font-weight:700' : ''}">${i + 1}. ${esc(r.name)} — ${r.score}${r.move ? ` (${r.move > 0 ? '▲ ' + r.move : '▼ ' + (-r.move)})` : ''}<br><span style="opacity:.85;font-weight:400">${esc(r.line)}</span></div>`).join('')}
      ${G.guide.pos <= 2 ? '<div class="inq-text" style="margin-top:6px">Travellers are carrying the guide this week — the road runs thicker for it.</div>' : ''}
    </div>` : '';

  const ticketCard = (G.serviceTicket && G.serviceTicket.status === 'waiting') ? `<div class="paper inspection decision">
      <div class="reg-title">A Ticket at the Desk</div>
      <div class="inq-text">${esc(G.serviceTicket.name)} in Room ${G.serviceTicket.roomId} left a ticket: ${esc(G.serviceTicket.item)}, $${G.serviceTicket.price} on the bill. Send it up tonight and the kitchen is out $6 — and they will remember it kindly. Let it go, and the night is the night.</div>
      <div class="inc-stamps"><button class="stamp" data-ticket="send">Send it up — $${G.serviceTicket.price}</button><button class="stamp skip" data-ticket="let">Let it go</button></div>
    </div>` : (G.serviceTicket && G.serviceTicket.status === 'sent' ? `<div class="paper inspection">
      <div class="reg-title">A Ticket at the Desk</div>
      <div class="inq-text">Sent up: ${esc(G.serviceTicket.item)} for Room ${G.serviceTicket.roomId} — $${G.serviceTicket.price} on the bill tonight.</div>
    </div>` : '');

  // PERFECTIONIST PASS: the plant speaks before it breaks — a machine
  // running rough earns a morning word, not a register obituary.
  const roughPlant = G.plant ? Object.entries(G.plant).filter(([, p]) => !p.broken && p.c < 25) : [];
  const plantCard = roughPlant.length ? `<div class="paper inspection">
      <div class="reg-title">The Plant — Running Rough</div>
      <div class="inq-text">${roughPlant.map(([id, p]) => `${esc(SIM.PLANT[id].name)} is at ${Math.round(p.c)}%`).join(' · ')}. A service call in the catalog is cheaper than a repair — and much cheaper than the night it dies mid-stay, with the reviews listening.</div>
    </div>` : '';

  const fobRows = dirty.map(r => `
    <div class="fobrow" id="hk-room-${r.id}">
      <div class="fob"><span>${r.id}</span></div>
      <div class="fobtag">Room ${r.id} · dirt ${Math.round(r.dirt)}% · condition ${Math.round(r.condition)}${r.finish && SIM.FINISHES[r.finish] ? ' · ' + SIM.FINISHES[r.finish].name : ''}</div>
      <div class="stamps">
        ${['deep','standard','quick','skip'].map(lv => `<button class="stamp ${lv === 'skip' ? 'skip' : ''} ${draft.cleans[r.id] === lv ? 'on' : ''}" data-clean="${r.id}:${lv}">${lv === 'standard' ? 'Standard' : lv} ${SIM.CLEAN_LEVELS[lv].min ? SIM.CLEAN_LEVELS[lv].min + 'm' : ''}</button>`).join('')}
      </div>
    </div>`).join('');

  const rateCard = `<div class="paper ratecard">
      <div class="reg-title">Tonight's rate — the card in the window</div>
      <div class="rc-top">
        <button class="stepbtn" id="rate-down" aria-label="Lower rate">−</button>
        <div class="rate-big">$${draft.rate}</div>
        <button class="stepbtn" id="rate-up" aria-label="Raise rate">+</button>
      </div>
      <div class="forecast">Expect <b>~${fcLo}–${fcHi} parties</b> tonight${segNames ? ` — mostly ${esc(segNames)}` : ''}. ${moodLine}</div>
      <div class="rc-note">${inHouse} room${inHouse === 1 ? '' : 's'} already in house · ${ready} ready to sell.${evidence}</div>
      ${(() => { const want = SIM.bookRequests(G); if (!want) return '';
        if (draft.book == null) draft.book = 0;
        return `<div class="rc-book">
        <div class="rc-prem-label">The book — reservations for tonight</div>
        <div class="rc-top">
          <button class="stepbtn" id="book-down" aria-label="Take fewer reservations">−</button>
          <div class="rate-big sm">${draft.book} of ${want}</div>
          <button class="stepbtn" id="book-up" aria-label="Take more reservations">+</button>
        </div>
        <div class="rc-note">${want} part${want === 1 ? 'y' : 'ies'} asked to be on the book at tonight's card. A reservation is a promise: house them, or walk them — $110 a door to the Suites, and a one-star card for the wall. About one in six never shows.</div>
      </div>`; })()}
      ${premCount ? `<div class="rc-prem">
        <div class="rc-prem-label">Premium card — renovated rooms</div>
        <div class="rc-top">
          <button class="stepbtn" id="prate-down" aria-label="Lower premium rate">−</button>
          <div class="rate-big sm">$${draft.premiumRate}</div>
          <button class="stepbtn" id="prate-up" aria-label="Raise premium rate">+</button>
        </div>
        <div class="rc-note">${premCount} renovated room${premCount === 1 ? '' : 's'} let at this card instead — and their guests judge the room against what they paid for it.</div>
      </div>` : ''}
      ${deluxeCount ? `<div class="rc-prem">
        <div class="rc-prem-label">Deluxe rooms — the second floor</div>
        <div class="rc-top">
          <button class="stepbtn" id="drate-down" aria-label="Lower deluxe price">−</button>
          <div class="rate-big sm">$${draft.rate + draft.klassStep.deluxe}</div>
          <button class="stepbtn" id="drate-up" aria-label="Raise deluxe price">+</button>
        </div>
        <div class="rc-note">${deluxeCount} deluxe rooms let at this price — $${draft.klassStep.deluxe} over the card. Price them on their own: a trucker night needn't drag the second floor down with it.</div>
      </div>` : ''}
      ${suiteCount ? `<div class="rc-prem">
        <div class="rc-prem-label">Suites — the third floor</div>
        <div class="rc-top">
          <button class="stepbtn" id="srate-down" aria-label="Lower suite price">−</button>
          <div class="rate-big sm">$${draft.rate + draft.klassStep.suite}</div>
          <button class="stepbtn" id="srate-up" aria-label="Raise suite price">+</button>
        </div>
        <div class="rc-note">${suiteCount} suites let at this price — $${draft.klassStep.suite} over the card. Their guests judge the value hard; the road's best payers look for them.</div>
      </div>` : ''}
    </div>`;
  // Staff Pass: the crew stands on the plan card — who is fresh and
  // who is worn is part of the morning's arithmetic now.
  const crewStrip = ['hk', 'clerk', 'watch'].filter(r => G.staff && typeof G.staff[r] === 'string').map(r => {
    const who = G.staff[r], p = SIM.PEOPLE[who], rec = (G.people && G.people[who]) || {};
    const mood = SIM.moodOf(G, who), word = SIM.moodWord(mood);
    const roleName = r === 'hk' ? 'Housekeeper' : r === 'clerk' ? 'Night clerk' : 'Night watch';
    return `<div class="crewrow"><div class="fobtag"><b>${esc(p.name)}</b> · ${roleName} — ${esc(word.toLowerCase())}</div><div class="meter crewmeter"><i style="width:${mood}%"></i></div></div>
    ${rec.warned ? '<div class="hk-note warn">Has a word in: one more stretch run like this and the keys come back. Ease the load — lighter mornings, the second cleaner, a quieter house.</div>' : ''}
    ${r === 'hk' && mood <= 30 && !(G.shifts && G.shifts.hk === 'evening') ? '<div class="hk-note warn">Her cleans are leaving more behind than they should. The tiredness is in the work now.</div>' : ''}`;
  }).join('');
  const houseCard = `<div class="paper">
      <div class="reg-title">Housekeeping — ${used} of ${pool} minutes</div>
      <div class="meter ${used > pool ? 'over' : ''}"><i style="width:${Math.min(100, pool ? used / pool * 100 : 0)}%"></i></div>
      ${crewStrip ? `<div class="crewstrip">${crewStrip}</div>` : ''}
      ${dirty.length ? '<div class="hk-note" style="margin-top:2px">The doors above are live, too — tap any door for its own sheet: its state, its repair, its fittings. A dirty room’s sheet points back here for its clean.</div>' : ''}
      ${G.staff && G.staff.hk ? '<div class="hk-note" style="margin-top:2px">The housekeeper’s minutes are already in the pool.</div>' : ''}
      ${dirty.length ? fobRows : '<div class="fobtag" style="padding:8px 0">Every room is ready. A quiet morning.</div>'}
      ${svcRows ? `<div class="hk-note" style="margin-top:10px">In house — a service is a towel run and a tidy for a guest mid-stay: twenty minutes, once a stay, and the room they judge at checkout is the tidier one.</div>${svcRows}` : ''}
      <label class="chk" id="btn-extra"><span class="box">${draft.extraCleaner ? '✓' : ''}</span> Call in a second cleaner (+${SIM.EXTRA_MINUTES} min, $${SIM.EXTRA_COST})</label>
      <div class="hk-note">A room you skip stays dark tonight. A quick clean sells — and the guest can tell.</div>
    </div>`;
  const deskRowHTML = `<div class="deskrow"><button class="btn btn-ghost" id="btn-book">The guest book</button><button class="btn btn-ghost" id="btn-wall">The corkboard</button></div>`;
  const tabBarHTML = `<div class="mtabs">
      <button data-mtab="tonight" class="${uiTab === 'tonight' ? 'on' : ''}">Tonight</button>
      <button data-mtab="house" class="${uiTab === 'house' ? 'on' : ''}">The House</button>
      <button data-mtab="office" class="${uiTab === 'office' ? 'on' : ''}">The Office</button>
    </div>`;

  app.innerHTML = sceneHTML('sky-dawn', G.rooms, 'morning', (uiTab === 'house' || LAND()) ? undefined : { slim: true }) + deskOpen(`
    ${tabBarHTML}
    ${uiTab === 'tonight' ? coachCard() : ''}
    ${uiTab === 'office' ? reportHTML() : ''}
    ${uiTab === 'office' ? seasonCard : ''}
    ${uiTab === 'tonight' ? inqCard : ''}
    ${uiTab === 'tonight' ? beatCard : ''}
    ${uiTab === 'tonight' ? signCard : ''}
    ${uiTab === 'tonight' ? posCard : ''}
    ${uiTab === 'tonight' ? rateCard : ''}
    ${uiTab === 'tonight' ? winterCard + inspCard + bankCard + chNoteCard + standCard + ticketCard + plantCard + guideCard : ''}
    ${uiTab === 'office' ? mktCard : ''}
    ${uiTab === 'house' ? houseCard : ''}
    ${uiTab === 'office' ? deskRowHTML : ''}
    <div class="actionbar"><button class="btn btn-primary" id="btn-open">Open the desk →</button></div>
    <div class="center"><button class="btn btn-ghost" id="btn-quit">Save &amp; back to title</button></div>`);

  document.querySelectorAll('[data-focus]').forEach(b => b.onclick = () => { SIM.setFocus(G, b.dataset.focus, !(G.mkt && G.mkt.focus[b.dataset.focus])); sfx('stamp'); save(); render(); });
  document.querySelectorAll('[data-ad]').forEach(b => b.onclick = () => { SIM.setAdTier(G, +b.dataset.ad); sfx('stamp'); save(); render(); });
  document.querySelectorAll('[data-pkg]').forEach(b => b.onclick = () => { SIM.setPackage(G, b.dataset.pkg, !(G.mkt && G.mkt.pkg[b.dataset.pkg])); sfx('stamp'); save(); render(); });
  const rdEl = document.getElementById('rate-down'), ruEl = document.getElementById('rate-up');
  if (rdEl) rdEl.onclick = () => { draft.rate = Math.max(35, draft.rate - 5); sfx('tick'); render(); };
  if (ruEl) ruEl.onclick = () => { draft.rate = Math.min(180, draft.rate + 5); sfx('tick'); render(); };
  const ddEl = document.getElementById('drate-down'), duEl = document.getElementById('drate-up');
  if (ddEl) ddEl.onclick = () => { draft.klassStep.deluxe = Math.max(0, draft.klassStep.deluxe - 2); sfx('tick'); render(); };
  if (duEl) duEl.onclick = () => { draft.klassStep.deluxe = Math.min(90, draft.klassStep.deluxe + 2); sfx('tick'); render(); };
  const sdEl = document.getElementById('srate-down'), suEl = document.getElementById('srate-up');
  if (sdEl) sdEl.onclick = () => { draft.klassStep.suite = Math.max(0, draft.klassStep.suite - 2); sfx('tick'); render(); };
  if (suEl) suEl.onclick = () => { draft.klassStep.suite = Math.min(90, draft.klassStep.suite + 2); sfx('tick'); render(); };
  document.querySelectorAll('[data-mtab]').forEach(b => b.onclick = () => { uiTab = b.dataset.mtab; sfx('tick'); render(); });
  const prDown = document.getElementById('prate-down'), prUp = document.getElementById('prate-up');
  if (prDown) prDown.onclick = () => { draft.premiumRate = Math.max(35, draft.premiumRate - 5); sfx('tick'); render(); };
  if (prUp) prUp.onclick = () => { draft.premiumRate = Math.min(220, draft.premiumRate + 5); sfx('tick'); render(); };
  const bkDown = document.getElementById('book-down'), bkUp = document.getElementById('book-up');
  if (bkDown) bkDown.onclick = () => { draft.book = Math.max(0, (draft.book || 0) - 1); sfx('tick'); render(); };
  if (bkUp) bkUp.onclick = () => { draft.book = Math.min(SIM.bookRequests(G), (draft.book || 0) + 1); sfx('tick'); render(); };
  const beEl = document.getElementById('btn-extra');
  if (beEl) beEl.onclick = () => { draft.extraCleaner = !draft.extraCleaner; sfx('tick'); render(); };
  const bv = document.getElementById('btn-vouchers'); if (bv) bv.onclick = () => { draft.vouchers = !draft.vouchers; sfx('tick'); render(); };
  document.querySelectorAll('[data-service]').forEach(b => b.onclick = () => {
    const id = +b.dataset.service;
    if (!draft.services) draft.services = [];
    const i = draft.services.indexOf(id);
    if (i >= 0) draft.services.splice(i, 1); else draft.services.push(id);
    sfx('stamp'); render();
  });
  document.querySelectorAll('[data-ticket]').forEach(b => b.onclick = () => {
    const r = SIM.answerTicket(G, b.dataset.ticket === 'send');
    if (r.error) alert(r.error); else { sfx('stamp'); save(); render(); }
  });
  document.querySelectorAll('[data-clean]').forEach(b => b.onclick = () => {
    const [id, lv] = b.dataset.clean.split(':');
    draft.cleans[id] = lv; sfx('stamp'); render();
  });
  // The morning doors are live (review programme Pass 3), and since the
  // Room Sheet (2026-11-28) a door opens its own room: facts, repair,
  // renovate and fittings on one sheet, the way the player thinks of
  // it. A dirty room's sheet points at The House for its clean —
  // cleaning stays planned, never bought.
  const scM = document.getElementById('scene');
  if (scM) scM.classList.add('doors-live');
  document.querySelectorAll('#scene [data-room]').forEach(el => el.onclick = () => {
    const room = G.rooms.find(r => r.id === Number(el.dataset.room));
    if (!room) return;
    sfx('tick');
    roomPick = room.id; renovPick = null; uiView = 'room'; render();
  });
  document.getElementById('btn-open').onclick = () => {
    if (draftMinutes() > pool) { alert('Housekeeping is over the minutes you have. Deep-clean fewer rooms, or call in the second cleaner.'); return; }
    applyDraftToPlan(); draft.sel = null; uiTab = 'tonight'; queueRise = true; sfx('bell'); save(); render();
  };
  document.getElementById('btn-quit').onclick = () => { save(); G = null; draft = null; render(); };
  document.querySelectorAll('[data-inq]').forEach(b => b.onclick = () => { draft.inquiryDecision = b.dataset.inq; sfx('stamp'); render(); });
  document.querySelectorAll('[data-pos]').forEach(b => b.onclick = () => { const r = SIM.choosePosition(G, b.dataset.pos); if (r.ok) { sfx('stamp'); save(); } render(); });
  document.querySelectorAll('[data-beat]').forEach(b => b.onclick = () => { const [id, stance] = b.dataset.beat.split(':'); const r = SIM.chooseBeat(G, id, stance); if (r.ok){ sfx('stamp'); save(); } render(); });
  document.querySelectorAll('[data-signfix]').forEach(b => b.onclick = () => { const r = SIM.fixSign(G); if (r.ok){ sfx('coin'); save(); } render(); });
  document.querySelectorAll('[data-reply]').forEach(b => b.onclick = () => { const [idx, tone] = b.dataset.reply.split(':'); const r = SIM.replyToReview(G, Number(idx), tone); if (r.error) alert(r.error); else sfx('stamp'); save(); render(); });
  wireCoach();
  const bcEl = document.getElementById('btn-calendar'), btEl = document.getElementById('btn-catalog');
  if (bcEl) bcEl.onclick = () => { uiView = 'calendar'; sfx('page'); render(); };
  if (btEl) btEl.onclick = () => { uiView = 'catalog'; sfx('page'); render(); };
  wireDeskRow();
}

function renderCalendar(){
  // Pass J15: the guide's printings stand on the calendar too — the page
  // promises nothing coming ambushes you, and since J8 the printings come.
  const guideRows = G.tonight ? [] : [
    { from: Math.floor(SIM.seasonNights(G) / 2) + 1, to: Math.floor(SIM.seasonNights(G) / 2) + 1, name: 'The Highway Guide prints', note: 'The road’s rankings in ink — where the Starlight stands among the houses of the county.' },
    { from: SIM.seasonNights(G) - 6, to: SIM.seasonNights(G) - 6, name: 'The Highway Guide prints again', note: 'The second printing. Whatever the season made of the place, set down in ink.' }
  ];
  const rows = (G.calendar || SIM.CALENDAR).concat(guideRows).slice().sort((a, b) => a.from - b.from || a.to - b.to).map(e => {
    let status, cls = '';
    if (G.night > e.to){ status = 'Done'; cls = 'done'; }
    else if (G.night >= e.from){ status = e.from === e.to ? 'Today' : 'On now'; cls = 'now'; }
    else status = `In ${e.from - G.night} night${e.from - G.night === 1 ? '' : 's'}`;
    return `<div class="calrow ${cls}"><span class="cal-when">Night${e.to > e.from ? 's' : ''} ${e.from}${e.to > e.from ? '–' + e.to : ''}</span>
      <span class="cal-main"><b>${esc(e.name)}</b><span class="cal-note">${esc(e.note)}</span></span>
      <span class="cal-status">${status}</span></div>`;
  }).join('');
  app.innerHTML = sceneHTML(G.phase === 'arrivals' ? 'sky-desk' : 'sky-dawn', G.rooms, G.phase) + deskOpen(`
    <div class="paper register">
      <div class="reg-title">The Season Calendar${G.seasonKind === 'winter' ? ' — Winter' : G.season > 1 ? ` — Summer ${summerWord(G.season)}` : ''}</div>
      <div class="reg-head">Everything coming is written down.</div>
      <div class="reg-sub">Nothing on this page ambushes you. Set the rate, the cleaning, and the building around it.</div>
      ${rows}
    </div>
    <div class="center"><button class="btn btn-ghost" id="btn-back">${(G.phase === 'morning' && !G.tonight) ? 'Back to the register' : 'Back to the desk'}</button></div>`);
  document.getElementById('btn-back').onclick = () => { uiView = 'desk'; render(); };
}

// Pass B: the catalog does its own arithmetic in the open. Cash estimates use
// last night's register at the keeper's recent pace; where an item pays in
// something other than cash, the line says so instead of dressing it up.
function paybackNote(id, cost){
  const rep = G.lastReport;
  // Floored: after a dead night the register reads zero, and a zero pace would
  // leave the line blank under the item — the one thing it must never do.
  const occN = Math.max(3, rep ? rep.occupied : Math.round(G.rooms.length * 0.65));
  const rev = Math.max(occN * 60, rep ? rep.roomRevenue : occN * 82);
  const left = SIM.seasonNights(G) - G.night + 1;
  let gain = null, truth = '';
  if (id === 'website') gain = rev * 0.08;
  else if (id === 'sign') gain = rev * 0.12;
  else if (id === 'vending') gain = 1.6 * occN;
  else if (id === 'laundry') gain = 2.1 * occN * 0.6 + 4;
  else if (id === 'wifi') gain = rev * 0.02;
  else if (id === 'pool') gain = rev * 0.035;
  else if (id === 'truckpad') gain = rev * 0.05;
  else if (id === 'pets') gain = 12 * 0.18 * occN + rev * 0.02;
  else if (id === 'piewindow') gain = 3.4 * occN + rev * 0.015;
  else if (id === 'solar') gain = (16 + 6.5 * occN) * 0.55;
  else if (id === 'billboard') truth = 'Pays in guests, not cash — every pool a tenth bigger, against $13 a night of lease, come or stay away.';
  else if (id === 'expansion') gain = (occN / G.rooms.length) * 125;
  else if (id === 'security') truth = 'Pays in calm, not cash — about a third fewer knocks at the desk.';
  else if (id === 'mattress') truth = 'Pays in stars, not cash — one morning of work, and every bed judges newer all season.';
  else if (id === 'deepclean') truth = 'Pays in mornings, not cash — deep cleans take a third less time, so more care fits before the desk.';
  else if (id === 'ac') truth = 'Pays in July and in repairs — heat waves stop biting, and the rooms wear half as fast.';
  else if (id === 'breakfast') truth = 'Pays in families — they forgive $10 more of rate and write kinder cards, against $0.90 a room-night to run.';
  if (gain !== null && gain > 0){
    const nights = Math.max(1, Math.ceil(cost / gain));
    if (nights <= left) return `At your recent pace, pays for itself in about ${nights} nights.`;
    return `At your recent pace it would take about ${nights} nights — the season has ${left} left. Buy it for the stars, not the till.`;
  }
  return truth;
}
// PASS G3: every catalog item gets a face — a small drawn mark in a brass
// ring, the way a supply house stamps its crates. One shape per item, so
// the eye learns the catalog the way it learns the doors.
const SHOP_GLYPHS = {
  sign: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>',
  website: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.8 2.3 2.8 14.7 0 17-2.8-2.3-2.8-14.7 0-17z"/>',
  vending: '<rect x="5.5" y="3" width="13" height="18" rx="1.5"/><rect x="8.5" y="6.5" width="4.5" height="5"/><path d="M8.5 15.5h7M8.5 18.5h4"/>',
  laundry: '<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><circle cx="12" cy="13" r="4.3"/><path d="M7.5 7h3"/>',
  wifi: '<path d="M4 10a12 12 0 0 1 16 0M6.8 13.8a8 8 0 0 1 10.4 0M9.6 17.2a4 4 0 0 1 4.8 0"/><circle cx="12" cy="19.6" r="1.1" fill="currentColor" stroke="none"/>',
  pool: '<path d="M2.5 9.5c3-3 6-3 9 0s6 3 9 0M2.5 15.5c3-3 6-3 9 0s6 3 9 0"/>',
  truckpad: '<path d="M3 6.5h11V16H3zM14 9.5h3.8L21 13v3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/><path d="M2 18h2M10 18h4"/>',
  pets: '<ellipse cx="12" cy="15.5" rx="4.2" ry="3.4"/><circle cx="5.6" cy="10" r="1.6" fill="currentColor" stroke="none"/><circle cx="9.2" cy="7.6" r="1.6" fill="currentColor" stroke="none"/><circle cx="14.8" cy="7.6" r="1.6" fill="currentColor" stroke="none"/><circle cx="18.4" cy="10" r="1.6" fill="currentColor" stroke="none"/>',
  piewindow: '<circle cx="12" cy="12" r="8.5"/><path d="M12 12L5.2 7.8M12 12l6.8-4.2M12 12v8.5M12 12L5 16.5M12 12l7 4.5"/>',
  solar: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
  billboard: '<rect x="4" y="4" width="16" height="9"/><path d="M8 13v6M16 13v6M4.5 20.5h15M7.5 8.5h9"/>',
  security: '<path d="M12 3l7 2.5V11c0 5-3 8.2-7 10-4-1.8-7-5-7-10V5.5z"/><path d="M9 11.5l2.2 2.2 4.3-4.7"/>',
  mattress: '<path d="M3.5 18.5h17M3.5 18.5v-5h17v5M3.5 15.5h17"/><path d="M6 13.5v-2.8A1.7 1.7 0 0 1 7.7 9h2.6A1.7 1.7 0 0 1 12 10.7v2.8"/>',
  deepclean: '<path d="M11 4l1.7 5 5 1.7-5 1.7L11 17.5l-1.7-5.1-5-1.7 5-1.7z"/><path d="M18 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  ac: '<path d="M12 3.5v17M4.8 8l14.4 8M19.2 8L4.8 16"/><circle cx="12" cy="12" r="1.6"/>',
  breakfast: '<path d="M5 10.5h11V16a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 11.5h1.3a2.6 2.6 0 0 1 0 5.2H16M8.5 3.5c0 1.4 1 1.6 1 3M12.5 3.5c0 1.4 1 1.6 1 3"/>',
  expansion: '<path d="M4 20.5V9l6-4.5v16M10 20.5V11l6 2.8v6.7M4 20.5h16"/><path d="M18.5 3v5M16 5.5h5"/>',
  wrench: '<path d="M15.2 4.2a4.6 4.6 0 0 0-4.5 5.9L4 16.8V20h3.2l6.7-6.7a4.6 4.6 0 0 0 5.9-4.5l-2.9 2.9-2.5-.6-.6-2.5z"/>',
  sparkle: '<path d="M11 3.5l1.7 4.9 4.9 1.7-4.9 1.7L11 16.7l-1.7-4.9-4.9-1.7 4.9-1.7z"/><path d="M18.3 14.8l.8 2.3 2.3.8-2.3.8-.8 2.3-.8-2.3-2.3-.8 2.3-.8z"/>',
  key: '<circle cx="8" cy="15.5" r="4.6"/><path d="M11.3 12.2L20 3.5M16.8 6.7l2.8 2.8M14 9.5l2.2 2.2"/>',
  flame: '<path d="M12 3.5c.8 2.8-1.6 4.3-1.6 6.4a3.2 3.2 0 0 0 6.4 0c0-.9-.4-1.7-.9-2.4 1.8 1.1 2.9 2.8 2.9 4.6a6.8 6.8 0 1 1-13.6 0c0-4.2 4.2-6.1 6.8-10.6z"/>',
  ice: '<path d="M12 3.5l7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7z"/><path d="M4.5 7.7L12 11.9l7.5-4.2M12 11.9v8.6"/>',
  bolt: '<path d="M13 2.8L4.8 13.5h5.4L9.4 21l8.4-10.8h-5.5z"/>',
  moon: '<path d="M19 14.5A8 8 0 1 1 9.5 5a6.5 6.5 0 0 0 9.5 9.5z"/><path d="M17.5 4.5l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6z"/>'
};
function shopGlyph(id, owned){
  const inner = SHOP_GLYPHS[id] || SHOP_GLYPHS.sign;
  return `<div class="shop-glyph ${owned ? 'owned' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg></div>`;
}
let lastCombo = null;
function comboLine(u){
  const c = SIM.COMBOS.find(x => x.a === u.id || x.b === u.id);
  if (!c) return '';
  const partner = SIM.UPGRADES.find(x => x.id === (c.a === u.id ? c.b : c.a));
  if (!partner) return '';
  const mine = G.upgrades.includes(u.id), theirs = G.upgrades.includes(partner.id);
  if (mine && theirs) return `<div class="comboline lit">★ ${esc(c.name)} — lit. ${esc(c.line)}</div>`;
  if (theirs) return `<div class="comboline">Pairs with your ${esc(partner.name)} — together: <b>${esc(c.name)}</b>. ${esc(c.line)}</div>`;
  return `<div class="comboline">Pairs with ${esc(partner.name)} — together: <b>${esc(c.name)}</b>. ${esc(c.line)}</div>`;
}
function renderCatalog(){
  SIM.ensureSeason(G);
  const comboNote = lastCombo; lastCombo = null;
  const owned = id => G.upgrades.includes(id);
  const items = SIM.UPGRADES.map(u => `
    <div class="shoprow">
      ${shopGlyph(u.id, owned(u.id))}
      <div class="shop-main"><div class="shop-name">${esc(u.name)} ${owned(u.id) ? '<span class="ownedtag">Yours</span>' : ''}</div>
      <div class="shop-blurb">${esc(u.blurb)}</div>${owned(u.id) ? '' : `<div class="payback">${paybackNote(u.id, u.cost)}</div>`}${comboLine(u)}</div>
      ${owned(u.id) ? '' : `<button class="stamp" data-buy="${u.id}">Buy — $${u.cost.toLocaleString('en-US')}</button>`}
    </div>${comboNote && comboNote.id === u.id ? `<div class="combolit-note">★ The pair is lit — <b>${esc(comboNote.name)}</b>. ${esc(comboNote.line)}</div>` : ''}`).join('');
  const ex = SIM.EXPANSIONS[G.expansions];
  // Pass J2: the plant board — unowned plant stock as purchases, owned
  // machines as condition cards with a service stamp.
  const plantStateWord = p => p.broken ? 'Broken' : p.c >= 70 ? 'Sound' : p.c >= 40 ? 'Wearing' : p.c >= 15 ? 'Tired — half benefit' : 'Failing — no benefit';
  const TOWN_GLYPHS = { piecase: 'piewindow', garage: 'wrench', church: 'sparkle', drivein: 'moon' };
  const townRows = SIM.TOWN.map(t => SIM.hasTown(G, t.id)
    ? `<div class="shoprow owned">${shopGlyph(TOWN_GLYPHS[t.id], true)}<div class="shop-main"><div class="shop-name">${esc(t.name)} <span class="ownedtag">Standing</span></div><div class="shop-blurb">${esc(t.line)}</div><div class="plant-note">Standing — the town remembers.</div></div></div>`
    : `<div class="shoprow">${shopGlyph(TOWN_GLYPHS[t.id], false)}<div class="shop-main"><div class="shop-name">${esc(t.name)}</div><div class="shop-blurb">${esc(t.line)}</div><div class="cat-price">$${t.cost.toLocaleString('en-US')}</div></div><button class="stamp" data-town-buy="${t.id}" ${G.cash < t.cost ? 'disabled' : ''}>Put the money in</button></div>`).join('');
  const FORE_GLYPHS = { shop: 'vending', pump: 'bolt', wash: 'sparkle' };
  const foreRows = SIM.FORE.map(t => {
    const owned = G.forecourt && G.forecourt[t.id];
    if (!owned) return `<div class="shoprow">${shopGlyph(FORE_GLYPHS[t.id], false)}<div class="shop-main"><div class="shop-name">${esc(t.name)}</div><div class="shop-blurb">${esc(t.line)}</div><div class="cat-price">$${t.cost.toLocaleString('en-US')}</div></div><button class="stamp" data-fore-buy="${t.id}" ${G.cash < t.cost ? 'disabled' : ''}>Build it</button></div>`;
    let extra = '';
    if (t.id === 'shop') extra = `<div class="plant-note">On the shelf: ${G.shop.stock} units · the shelf price is $${G.shop.price}</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
        ${SIM.SHELF_PRICES.map(p => `<button class="stamp sm" data-shelf="${p}" ${G.shop.price === p ? 'style="border-color:var(--brass);color:var(--brass)"' : ''}>$${p}</button>`).join('')}
        <button class="stamp sm" data-stock="1">Buy a case — $24 (12 units)</button>
        <button class="stamp sm" data-stock="4">Buy 4 cases — $96</button>
      </div>`;
    if (t.id === 'pump') extra = `<div class="plant-note">The sign reads: ${SIM.PUMP_MODES[G.pump.mode].label}.</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
        ${Object.keys(SIM.PUMP_MODES).map(m => `<button class="stamp sm" data-pumpmode="${m}" ${G.pump.mode === m ? 'style="border-color:var(--brass);color:var(--brass)"' : ''}>${m === 'match' ? 'Match the highway' : m === 'under' ? 'A cent under' : 'Premium'}</button>`).join('')}
      </div>`;
    return `<div class="shoprow owned">${shopGlyph(FORE_GLYPHS[t.id], true)}<div class="shop-main"><div class="shop-name">${esc(t.name)} <span class="ownedtag">Yours</span></div><div class="shop-blurb">${esc(t.line)}</div>${extra}</div></div>`;
  }).join('');
  const plantRows = Object.entries(SIM.PLANT).map(([id, p]) => {
    const cur = G.plant && G.plant[id];
    if (!cur){
      if (!p.cost) return '';
      return `<div class="shoprow">${shopGlyph(p.glyph, false)}<div class="shop-main"><div class="shop-name">${p.name}</div>
        <div class="shop-blurb">${p.blurb}</div></div>
        <button class="stamp" data-plant-buy="${id}">Install — $${p.cost.toLocaleString('en-US')}</button></div>`;
    }
    const col = cur.broken ? '#C0452F' : cur.c >= 40 ? '#2F6F6A' : '#B07E2E';
    return `<div class="shoprow">${shopGlyph(p.glyph, !cur.broken && cur.c >= 40)}<div class="shop-main"><div class="shop-name">${p.name}</div>
      <div class="shop-blurb">${p.blurb}</div>
      <div class="condbar"><i style="width:${Math.max(0, Math.round(cur.c))}%;background:${col}"></i></div>
      <div class="condword" style="color:${col}">${cur.broken ? 'Broken — wants repair' : `${plantStateWord(cur)} · ${Math.round(cur.c)}% left`}</div></div>
      <button class="stamp" data-plant-svc="${id}" ${!cur.broken && cur.c >= 100 ? 'disabled' : ''}>${cur.broken ? `Repair — $${p.rep}` : `Service — $${p.svc}`}</button></div>`;
  }).join('');
  // Pass J3: the hiring book — a filled role shows its person; a vacant one
  // shows the candidates, gift in the open.
  const personCard = (role, glyph) => {
    const cur = G.staff && G.staff[role];
    if (cur){
      const p = SIM.PEOPLE[cur];
      const lvl = SIM.personLevel(G, cur);
      const xp = (G.people && G.people[cur] && G.people[cur].xp) || 0;
      const shift = (G.shifts && G.shifts[role]) || (role === 'hk' ? 'day' : 'night');
      const shiftStamps = role === 'watch' ? ''
        : role === 'hk'
        ? `<button class="stamp sm ${shift === 'day' ? 'on' : ''}" data-shift="hk:day">Days — minutes in the pool</button><button class="stamp sm ${shift === 'evening' ? 'on' : ''}" data-shift="hk:evening">Evening turn — rooms wear less dirt</button>`
        : `<button class="stamp sm ${shift === 'night' ? 'on' : ''}" data-shift="clerk:night">Night desk — knocks land softer</button><button class="stamp sm ${shift === 'morning' ? 'on' : ''}" data-shift="clerk:morning">Morning cover — +20 min, replies travel further</button>`;
      const mood = SIM.moodOf(G, cur), rec = (G.people && G.people[cur]) || {};
      return `<div class="staffcard"><div class="staff-top">${shopGlyph(glyph, true)}<div class="staff-main">
        <div class="staff-name">${p.name} — ${role === 'hk' ? 'housekeeper' : role === 'clerk' ? 'night clerk' : 'night watchman'}</div>
        <div class="staff-spec">${p.gift} · <b>Level ${lvl}</b> (${xp} night${xp === 1 ? '' : 's'} worked) · $${SIM.wageOf(G, role)} a night at this level, on the night's audit.</div>
        <div class="hk-note" style="margin-top:6px">${esc(p.goal)}</div>
        ${p.handLine ? `<div class="hk-note" style="margin-top:2px">${esc(p.handLine)}</div>` : ''}
        <div class="hk-note" style="margin-top:2px">${esc(SIM.moodWord(mood))} — heart ${mood} of 100.${rec.warned ? ' <b>Has a word in: ease the load, or the keys come back.</b>' : ''}</div>
        <div class="stamps" style="margin-top:8px">${shiftStamps}</div>
      </div></div>
      <button class="stamp on" data-fire="${role}">On the roster — let go</button></div>`;
    }
    return Object.entries(SIM.PEOPLE).filter(([id, p]) => p.role === role && !(G.people && G.people[id] && G.people[id].quit)).map(([id, p]) =>
      `<div class="staffcard"><div class="staff-top">${shopGlyph(glyph, false)}<div class="staff-main">
        <div class="staff-name">${p.name}</div>
        <div class="staff-spec">${p.gift} · $${p.wage} a night.</div>
        <div class="hk-note" style="margin-top:4px">${esc(p.goal)}</div>
        ${p.handLine ? `<div class="hk-note" style="margin-top:2px">${esc(p.handLine)}</div>` : ''}
      </div></div>
      <button class="stamp" data-hire="${id}" data-role="${role}">Hire — $${p.wage} a night</button></div>`).join('');
  };
  const pDet = SIM.prestigeDetail(G);
  const pTop = pDet.parts.slice(0, 3).map(p => p.label).join(', ');
  const prestigeBlock = `<div class="prestigecard">
      <div class="reg-title">The Grounds — Prestige ${pDet.score}</div>
      <div class="shop-blurb">${pDet.score > 2 ? `The road reads this place by ${pTop} — the fair price runs about ${Math.max(1, Math.round(Math.min(10, pDet.score * 0.15)))}% kinder tonight.` : 'Nothing built yet but the court itself and its stars.'} <button class="stamp sm" id="btn-prestige-more">${prestigeMore ? 'Less' : 'More'}</button></div>
      ${prestigeMore ? `<div class="shop-blurb" style="margin-top:4px">${pDet.score > 2 ? `A kept house is forgiven more on the card, and the rooms beside the pool and the breakfast nook judge their amenities gentler, too.` : 'The road reads a plain place plainly — build, renovate, keep the plant sound, and the same card starts buying more.'}</div>` : ''}
    </div>`;
  const hkBook = personCard('hk', 'sparkle');
  const clerkBook = personCard('clerk', 'key');
  const watchBook = personCard('watch', 'moon');
  const repairStamps = G.rooms.filter(r => r.condition < 100 && r.state !== 'occupied').map(r =>
    `<button class="stamp" data-repair="${r.id}">R${r.id} · ${Math.round(r.condition)}</button>`).join('');
  const renovateStamps = G.rooms.filter(r => r.tier !== 'renovated' && r.state !== 'occupied').map(r =>
    `<button class="stamp ${renovPick === r.id ? 'on' : ''}" data-renovate="${r.id}">R${r.id}</button>`).join('');
  const renovRoom = renovPick ? G.rooms.find(r => r.id === renovPick) : null;
  const finishPanel = renovRoom && renovRoom.tier !== 'renovated' ? `
      <div class="shop-blurb" style="margin-top:8px">Renovate <b>Room ${renovRoom.id}</b> — $950, condition back to 100, lets at the premium card you set — $7 over the card if you set none. The finish is the room's character from here on; pick the one this door wants:</div>
      <div class="stamps" style="margin-top:6px">${Object.entries(SIM.FINISHES).map(([k, f]) =>
        `<button class="stamp" data-finish="${k}">${f.name}</button>`).join('')}
        <button class="stamp" data-finish-cancel="1">Not yet</button></div>
      ${Object.values(SIM.FINISHES).map(f => `<div class="shop-blurb" style="margin-top:4px"><b>${f.name}</b> — ${f.blurb}</div>`).join('')}` : '';
  const fitStamps = G.rooms.map(r =>
    `<button class="stamp ${fitPick === r.id ? 'on' : ''}" data-fitroom="${r.id}">R${r.id}${(r.fittings || []).length ? ' · ' + r.fittings.map(f => SIM.FITTINGS[f].short).join(' · ') : ''}</button>`).join('');
  const fitRoom = fitPick ? G.rooms.find(r => r.id === fitPick) : null;
  const fitPanel = fitRoom ? `
      <div class="shop-blurb" style="margin-top:8px"><b>Room ${fitRoom.id}</b> — ${fitRoom.quirk && SIM.QUIRKS[fitRoom.quirk] ? SIM.QUIRKS[fitRoom.quirk].name : 'No particular character'}${fitRoom.tier === 'renovated' ? ' · renovated, ' + (SIM.FINISHES[fitRoom.finish] ? SIM.FINISHES[fitRoom.finish].name.toLowerCase() : 'quiet finish') : ''} · condition ${Math.round(fitRoom.condition)}.
      Fitted: ${(fitRoom.fittings || []).length ? fitRoom.fittings.map(f => SIM.FITTINGS[f].name).join(', ') : 'nothing yet'}. Two fittings to a room — the walls are only so big.</div>
      <div class="stamps" style="margin-top:6px">${(fitRoom.fittings || []).length >= 2 ? '<span class="fobtag">Fully fitted — two to a room.</span>' : Object.entries(SIM.FITTINGS).filter(([k]) => !(fitRoom.fittings || []).includes(k)).map(([k, f]) =>
        `<button class="stamp" data-fitting="${k}">${f.name} — $${f.cost}</button>`).join('') || '<span class="fobtag">Fully fitted.</span>'}</div>
      ${(fitRoom.fittings || []).length >= 2 ? '' : Object.entries(SIM.FITTINGS).filter(([k]) => !(fitRoom.fittings || []).includes(k)).map(([k, f]) =>
        `<div class="shop-blurb" style="margin-top:4px"><b>${f.name}</b> — ${f.ask ? 'Guests ask for it by name. ' : ''}${k === 'curtains' ? 'The room sleeps darker (+8 noise) and light sleepers take to it.' : k === 'desk' ? 'Crew and long-stay guests take to it (+10 match).' : k === 'fridge' ? 'Families (+8) and long-stay guests (+6) take to it.' : 'Tourists (+8), families (+6) and the road-worn (+8) take to it, and the room reads newer (+3 condition).'}</div>`).join('')}` : '';
  // The catalog, opened up (2026-11-28): no folds — every section stands
  // in one scroll under a head that summarizes itself, and the sticky
  // till bar keeps the money in front of every buy button. catOpen now
  // only names the section to land on (the morning doors send you to
  // Fittings); renderCatalog consumes it on the way in.
  const section = (id, title, sum, body) => `<div class="cat-sec" id="cat-${id}"><div class="sec-head"><span>${title}</span><span class="sec-note">${sum}</span></div>${body}</div>`;
  const upOwnedN = SIM.UPGRADES.filter(u => owned(u.id)).length;
  const upNext = SIM.UPGRADES.filter(u => !owned(u.id)).map(u => u.cost);
  const sumShop = `${upOwnedN} of ${SIM.UPGRADES.length} yours` + (upNext.length ? ` · from $${Math.min(...upNext).toLocaleString('en-US')}` : ' · the set is complete');
  const sumBuild = ex ? (G.night < ex.unlock ? `The next floor opens night ${ex.unlock}` : `The next floor — $${ex.cost.toLocaleString('en-US')}`) : 'Thirty-two rooms — the whole house is built';
  const plantStates = Object.keys(SIM.PLANT).filter(id => G.plant && G.plant[id]).map(id => G.plant[id]);
  const sumPlant = plantStates.length
    ? `${plantStates.length} machine${plantStates.length === 1 ? '' : 's'} in the ground` + (plantStates.some(p => p.broken) ? ' · one broken' : plantStates.some(p => p.c < 40) ? ' · one wearing thin' : ' · all sound')
    : 'Nothing planted yet';
  const sumTown = `${SIM.TOWN.filter(t => SIM.hasTown(G, t.id)).length} of ${SIM.TOWN.length} standing`;
  const foreBuiltN = SIM.FORE.filter(t => G.forecourt && G.forecourt[t.id]).length;
  const sumFore = `${foreBuiltN} of ${SIM.FORE.length} built` + (G.forecourt && G.forecourt.shop ? ` · the shelf holds ${G.shop.stock}` : '');
  const sumRoom = `${G.rooms.filter(r => r.condition < 100 && r.state !== 'occupied').length} to repair · ${G.rooms.filter(r => r.tier !== 'renovated' && r.state !== 'occupied').length} unrenovated`;
  const fitCount = G.rooms.reduce((a, r) => a + (r.fittings || []).length, 0);
  const sumFit = fitCount ? `${fitCount} fitted so far` : 'Nothing fitted yet';
  const sumHire = `${['hk', 'clerk', 'watch'].filter(r => G.staff && G.staff[r]).length} of 3 chairs filled`;
  const sumBank = `Drawn ${money(G.credit)} of $8,000`;
  // Honest Numbers (2026-11-28): the Build card states the whole price —
  // the build cost and the mortgage it commits to, on the button's face —
  // and a locked wing says exactly what it wants and how far off it is.
  // The mortgage figures mirror the sim's settlement line (base $110 +
  // $8 per room past eight), so the card and the register never disagree.
  const mortgageNow = SIM.mortgageOf(G);
  const buildBody = ex ? (() => {
      const locked = G.night < ex.unlock;
      const gateFrom = G.expansions ? SIM.EXPANSIONS[G.expansions - 1].unlock : 1;
      const toGo = ex.unlock - G.night;
      const pct = Math.max(0, Math.min(100, Math.round(100 * (G.night - gateFrom) / Math.max(1, ex.unlock - gateFrom))));
      // Audit fix (2026-11-29): this card once sold motel wings — two doors,
      // +$8, +40 minutes, a +$16 mortgage step — because its figures were
      // written into the copy. Every figure now comes from the sim: the
      // class step from KLASS_STEP, the pool gain from housekeepingPool
      // itself at the two house sizes, and the mortgage after from the
      // settlement formula at the new room count, so the card and the
      // register cannot disagree again.
      const klassName = (G.expansions || 0) === 0 ? 'deluxe' : 'suite';
      const klassStep = SIM.klassStepOf(G, klassName);
      const mortgageAfter = SIM.mortgageOf(Object.assign({}, G, { rooms: G.rooms.concat(Array.from({ length: ex.rooms }, () => ({}))) }));
      const poolGain = SIM.housekeepingPool({ ...G, rooms: G.rooms.concat(Array(ex.rooms).fill(G.rooms[0])) }) - SIM.housekeepingPool(G);
      return `<div class="shoprow${locked ? ' locked' : ''}">${shopGlyph('expansion', false)}<div class="shop-main"><div class="shop-name">${esc(ex.name)}</div>
        <div class="shop-blurb">Eight more doors, condition 90, ready tonight. ${klassName === 'deluxe' ? 'Deluxe rooms' : 'Suites'} — they let for $${klassStep} over the card rate, and housekeeping gains ${poolGain} minutes a day.</div>
        <div class="shop-blurb" style="margin-top:8px">The mortgage stands at $${mortgageNow.toLocaleString('en-US')} a night — this floor takes it to $${mortgageAfter.toLocaleString('en-US')}.</div>
        <div class="payback">${paybackNote('expansion', ex.cost)}</div>
        ${locked ? `<div class="lockbar"><i style="width:${pct}%"></i></div>` : ''}</div>
        ${locked ? `<span class="locktag">Night ${ex.unlock} · ${toGo} night${toGo === 1 ? '' : 's'} to go</span>` : `<button class="stamp" data-expand="1">Build — $${ex.cost.toLocaleString('en-US')} · +$${mortgageAfter - mortgageNow} a night</button>`}</div>`;
    })()
      : '<div class="emptycard">Thirty-two rooms — the whole house is built.</div>';
  // Hotel Ideas 4: the three ways, first in the catalog — a stance before a shopping list.
  const trackRows = Object.keys(SIM.TRACKS).map(key => {
    const T = SIM.TRACKS[key], lvl = SIM.trackLvl(G, key), done = lvl >= 3, step = done ? null : T.levels[lvl];
    const pips = '●'.repeat(lvl) + '○'.repeat(3 - lvl);
    return `<div class="shoprow"><div class="shop-main"><div class="shop-name">${esc(T.name)} <span class="trackpips">${pips}</span>${done ? ' <span class="ownedtag">Walked to its end</span>' : ''}</div>
      <div class="shop-blurb">${done ? esc(T.levels[2].blurb) : `<b>${esc(step.name)}</b> — ${esc(step.blurb)}`}</div></div>
      ${done ? '' : `<button class="stamp" data-track="${key}">Buy — $${step.cost.toLocaleString('en-US')}</button>`}</div>`;
  }).join('');
  const waysBody = `<div class="cat-gist">Money walks three ways here, and a season rarely affords all three to the end. The Rooms make the judging kinder about the house itself. The Lobby forgives the wait and brings the road in. The Breakfast feeds the guests who eat. Every step shows on the building.</div>
      ${trackRows}`;
  const sumWays = 'Walked ' + ['rooms', 'lobby', 'breakfast'].map(k => SIM.trackLvl(G, k) + '/3').join(' · ');
  const tonightBody = `<div class="shoprow">${shopGlyph('wrench', false)}<div class="shop-main"><div class="shop-name">Handyman on rounds</div>
      <div class="shop-blurb">$${SIM.handymanCost(G)} tonight. He walks the house and tightens what rattles (+1 condition everywhere), and knocks at the desk get rarer.</div></div>
      <button class="stamp ${draft && draft.handyman ? 'on' : ''}" data-handyman="1">${draft && draft.handyman ? 'Booked' : 'Book him'}</button></div>`;
  const plantBody = `<div class="cat-gist">Sound works in full, tired at half, failing not at all — a morning service puts a machine back to 100.</div>
      ${plantRows}
      <div class="cat-foot">Machines wear out a few points a night. Sound (40 and up) works in full; tired (15–39) works at half; failing or broken, not at all — and under 20 a machine can give out entirely, in the night, in front of everybody. A morning service puts a machine back to 100; a repair costs more and teaches the same lesson louder.</div>`;
  const townBody = `<div class="shop-blurb">Beyond the fence is a town that can thrive or fade with you. Money put into it comes back as traffic — for good.</div>
      ${townRows}`;
  const foreBody = `<div class="shop-blurb">A second business on the same concrete — it trades on its own account, and the register keeps its little P&amp;L.</div>
      ${foreRows}`;
  const roomworkBody = `<div class="shop-blurb">Repair — $55 a room, condition +25. Renovate — $950 a room, condition back to 100, lets at the premium card you set, and the room reads renovated (+8 when guests judge it).</div>
      <div class="shop-blurb" style="margin-top:8px">A renovation takes a finish — quiet, plush or bright — and the finish stays with the room.</div>
      <div class="shop-blurb" style="margin-top:10px"><b>Repair</b> — $55 a room, done on the tap.</div>
      <div class="stamps" style="margin-top:6px">${repairStamps || '<div class="emptycard">Every room is sound — nothing to repair.</div>'}</div>
      <div class="shop-blurb" style="margin-top:12px"><b>Renovate</b> — $950, then pick its finish.</div>
      <div class="stamps" style="margin-top:6px">${renovateStamps || '<div class="emptycard">Every room renovated — the whole house gleams.</div>'}</div>
      ${finishPanel}`;
  const fittingsBody = `<div class="shop-blurb">Bought for one room and fitted by the desk, in the morning. A fitting is that room's answer to a kind of guest — pick the room, then the fitting.</div>
      <div class="stamps" style="margin-top:8px">${fitStamps}</div>
      ${fitPanel}`;
  const hiringBody = `<div class="cat-gist">You hire a person, not a role — each with their own gift, wages nightly, and levels as they learn the place. Shifts sit on each roster card.</div>
      <div class="hk-note">${G.rooms.length <= 8
        ? 'Honest word on the housekeeping job itself: at eight doors the minutes are comfort, not need — the morning pool covers the work.'
        : G.rooms.length <= 12
        ? 'Honest word on the housekeeping job itself: the wings are growing into the minutes — the job earns its keep on the heavy mornings now.'
        : 'Honest word on the housekeeping job itself: at this size, the minutes earn their keep most nights.'}</div>
      ${G.rooms.length <= 8 ? '<div class="hk-note" style="margin-top:8px">Buy any of them with profit, not hope; the job earns its keep once the wings grow.</div>' : ''}
      ${hkBook}
      <div class="hk-note" style="margin-top:12px">Honest word on the clerk's job itself: it earns its keep on full, rowdy nights, when the knocks come.</div>
      <div class="hk-note" style="margin-top:8px">On quiet ones a clerk is a lamp left burning — company, at a nightly wage.</div>
      ${clerkBook}
      <div class="hk-note" style="margin-top:12px">Honest word on the watchman's job itself: he earns his keep on the nights trouble would have knocked — most nights you will never know what he prevented, which is the job.</div>
      <div class="hk-note" style="margin-top:8px">His one loud tool is the eject: on a noise knock, a watchman who will lay a hand can walk the loud room out. The desk keeps the guest who knocked, loses the loud room for the night, and cleans it in the morning.</div>
      ${watchBook}
      <div class="cat-foot">You don't hire a role any more — you hire a person, and what they bring is what they bring. Wages are nightly, hiring happens in the morning, and if you let someone go in the morning, tonight's wage is never charged. People learn the place, too: levels at 8, 20, 38 and 60 nights worked bring more minutes, cleaner cleans and softer knocks — and wages rise 6% a level. Shifts sit on each roster card: an evening housekeeper trades the morning pool for rooms that wear less dirt; a clerk on morning cover turns rooms early and writes the replies, but is home by noon when the knocks come.</div>`;
  const bankBody = `<div class="shop-blurb">Credit drawn: <b>${money(G.credit)}</b> of $8,000, at 0.25% a night on the first $4,000 and 0.5% past it. Anything cash cannot cover draws on the line by itself.</div>
      <div class="stamps" style="margin-top:8px">
        <button class="stamp" data-credit="500" ${G.credit >= 8000 ? 'disabled' : ''}>Draw $500</button>
        <button class="stamp" data-credit="1000" ${G.credit >= 8000 ? 'disabled' : ''}>Draw $1,000</button>
        <button class="stamp" data-credit="-500" ${G.credit <= 0 ? 'disabled' : ''}>Repay $500</button>
        <button class="stamp" data-credit="repayAll" ${G.credit <= 0 ? 'disabled' : ''}>Repay all</button>
      </div>`;
  const keepScroll = window.scrollY;
  app.innerHTML = sceneHTML('sky-dawn', G.rooms, 'morning') + deskOpen(`
    <div class="paper register">
      <div class="reg-title">The Supply Catalog — &amp; the Bank Envelope</div>
      <div class="reg-head">Order in the morning; it is yours by the desk.</div>
      <div class="catbar"><span>In the till <b>${money(G.cash)}</b></span><span>Credit <b>${money(G.credit)}</b> of $8,000</span><button class="stamp sm" id="btn-bankjump">The bank envelope ↓</button></div>
      ${prestigeBlock}
      ${section('ways', 'The three ways', sumWays, waysBody)}
      ${section('shop', 'Upgrades', sumShop, items)}
      ${section('build', 'Build', sumBuild, buildBody)}
      ${section('tonight', 'Tonight', 'Handyman on rounds — $' + SIM.handymanCost(G), tonightBody)}
      ${section('plant', 'The plant', sumPlant, plantBody)}
      ${section('town', 'The town', sumTown, townBody)}
      ${section('forecourt', 'The forecourt', sumFore, foreBody)}
      ${section('roomwork', 'Room work', sumRoom, roomworkBody)}
      ${section('fittings', 'Fittings — room by room', sumFit, fittingsBody)}
      ${section('hiring', 'The hiring book', sumHire, hiringBody)}
      ${section('bank', 'The bank envelope', sumBank, bankBody)}
    </div>
    <div class="center"><button class="btn btn-ghost" id="btn-back">${(G.phase === 'morning' && !G.tonight) ? 'Back to the register' : 'Back to the desk'}</button></div>`);
  if (keepScroll) window.scrollTo(0, keepScroll);
  if (catOpen){ const target = document.getElementById('cat-' + catOpen); catOpen = ''; if (target) setTimeout(() => target.scrollIntoView({ block: 'start' }), 40); }
  document.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { const r = SIM.purchase(G, b.dataset.buy); if (r.error) alert(r.error); else { sfx('coin'); if (r.comboLit) lastCombo = { name: r.comboLit, line: r.comboLine, id: r.item ? r.item.id : null }; save(); render(); } });
  document.querySelectorAll('[data-track]').forEach(b => b.onclick = () => { const r = SIM.buyTrack(G, b.dataset.track); if (r.error) alert(r.error); else { sfx('coin'); save(); render(); } });
  const bj = document.getElementById('btn-bankjump');
  if (bj) bj.onclick = () => { const t = document.getElementById('cat-bank'); if (t) t.scrollIntoView({ block: 'start' }); };
  const pm = document.getElementById('btn-prestige-more');
  if (pm) pm.onclick = () => { prestigeMore = !prestigeMore; sfx('tick'); render(); };
  const eb = document.querySelector('[data-expand]');
  if (eb) eb.onclick = () => { const r = SIM.purchaseExpansion(G); if (r.error) alert(r.error); else sfx('coin'); save(); render(); };
  document.querySelectorAll('[data-repair]').forEach(b => b.onclick = () => { const r = SIM.roomWork(G, 'repair', Number(b.dataset.repair)); if (r.error) alert(r.error); else sfx('coin'); save(); render(); });
  document.querySelectorAll('[data-renovate]').forEach(b => b.onclick = () => { renovPick = renovPick === Number(b.dataset.renovate) ? null : Number(b.dataset.renovate); render(); });
  document.querySelectorAll('[data-finish]').forEach(b => b.onclick = () => { const r = SIM.roomWork(G, 'renovate', renovPick, b.dataset.finish); if (r.error) alert(r.error); else { sfx('coin'); renovPick = null; } save(); render(); });
  const fcb = document.querySelector('[data-finish-cancel]');
  if (fcb) fcb.onclick = () => { renovPick = null; render(); };
  document.querySelectorAll('[data-fitroom]').forEach(b => b.onclick = () => { fitPick = fitPick === Number(b.dataset.fitroom) ? null : Number(b.dataset.fitroom); render(); });
  document.querySelectorAll('[data-fitting]').forEach(b => b.onclick = () => { const r = SIM.roomWork(G, 'fitting', fitPick, b.dataset.fitting); if (r.error) alert(r.error); else sfx('coin'); save(); render(); });
  document.querySelectorAll('[data-hire]').forEach(b => b.onclick = () => { const r = SIM.hireStaff(G, b.dataset.role, b.dataset.hire); if (r.error) alert(r.error); else { sfx('stamp'); save(); render(); } });
  document.querySelectorAll('[data-fire]').forEach(b => b.onclick = () => { const r = SIM.fireStaff(G, b.dataset.fire); if (r.error) alert(r.error); else { sfx('stamp'); save(); render(); } });
  document.querySelectorAll('[data-shift]').forEach(b => b.onclick = () => { const [role, shift] = b.dataset.shift.split(':'); const r = SIM.setShift(G, role, shift); if (r.error) alert(r.error); else { sfx('stamp'); save(); render(); } });
  document.querySelectorAll('[data-credit]').forEach(b => b.onclick = () => { const v = b.dataset.credit; const r = SIM.adjustCredit(G, v === 'repayAll' ? 'repayAll' : Number(v)); if (r.error) alert(r.error); else sfx('coin'); save(); render(); });
  const hb = document.querySelector('[data-handyman]');
  if (hb) hb.onclick = () => { if (draft){ draft.handyman = !draft.handyman; } render(); };
  document.querySelectorAll('[data-plant-buy]').forEach(b => b.onclick = () => { const r = SIM.buyPlant(G, b.dataset.plantBuy); if (r.error) alert(r.error); else { sfx('coin'); save(); render(); } });
  document.querySelectorAll('[data-town-buy]').forEach(b => b.onclick = () => { const r = SIM.buyTown(G, b.dataset.townBuy); if (r.error) alert(r.error); else { sfx('coin'); save(); render(); } });
  document.querySelectorAll('[data-fore-buy]').forEach(b => b.onclick = () => { const r = SIM.buyForecourt(G, b.dataset.foreBuy); if (r.error) alert(r.error); else { sfx('coin'); save(); render(); } });
  document.querySelectorAll('[data-stock]').forEach(b => b.onclick = () => { const r = SIM.buyStock(G, +b.dataset.stock); if (r.error) alert(r.error); else { sfx('coin'); save(); render(); } });
  document.querySelectorAll('[data-shelf]').forEach(b => b.onclick = () => { SIM.setShelfPrice(G, +b.dataset.shelf); sfx('stamp'); save(); render(); });
  document.querySelectorAll('[data-pumpmode]').forEach(b => b.onclick = () => { SIM.setPumpMode(G, b.dataset.pumpmode); sfx('stamp'); save(); render(); });
  document.querySelectorAll('[data-plant-svc]').forEach(b => b.onclick = () => { const r = SIM.servicePlant(G, b.dataset.plantSvc); if (r.error) alert(r.error); else { sfx('coin'); save(); render(); } });
  document.getElementById('btn-back').onclick = () => { uiView = 'desk'; render(); };
}

// The Room Sheet (2026-11-28): one room on one sheet — its facts, its
// repair, its renovation and its fittings, reached by tapping its door
// in the morning scene. The catalog keeps the whole store; this is the
// room's own page in it. Every action calls the same sim verbs the
// catalog's sections call.
function renderRoom(){
  SIM.ensureSeason(G);
  const room = G.rooms.find(r => r.id === roomPick);
  if (!room){ uiView = 'desk'; renderMorning(); return; }
  const occ = room.state === 'occupied';
  const stateLine = room.state === 'dirty'
    ? 'Standing dirty — it cannot sell tonight until it is cleaned.'
    : occ
    ? `${esc(room.guest.name)} is in — ${SIM.SEGMENTS[room.guest.segment].label.toLowerCase()}, ${room.guest.nightsLeft} night${room.guest.nightsLeft === 1 ? '' : 's'} to run.`
    : 'Ready — made up for tonight.';
  const quirkLine = room.quirk && SIM.QUIRKS[room.quirk] ? SIM.QUIRKS[room.quirk].name : 'No particular character';
  const klassName = room.klass === 'suite' ? 'Suite' : room.klass === 'deluxe' ? 'Deluxe' : 'Standard';
  const tierLine = room.tier === 'renovated'
    ? `${klassName} — renovated, ${SIM.FINISHES[room.finish] ? SIM.FINISHES[room.finish].name : 'quiet finish'} finish, lets at the premium card.`
    : room.klass === 'deluxe' ? `Deluxe — lets at the card + $14. Not yet renovated.`
    : room.klass === 'suite' ? `Suite — lets at the card + $32. Not yet renovated.`
    : 'Standard — not yet renovated.';
  const fitted = room.fittings || [];
  const condCol = room.condition >= 70 ? '#2F6F6A' : room.condition >= 45 ? '#B07E2E' : '#C0452F';
  const dirtyBlock = room.state === 'dirty' ? `
      <div class="hk-note" style="margin-top:10px">Cleaning is planned in The House, never bought — this room's clean is a morning decision, like the rest.</div>
      <div class="stamps" style="margin-top:8px"><button class="stamp" id="btn-room-house">Plan its clean — The House</button></div>` : '';
  const repairRow = (!occ && room.condition < 100) ? `
    <div class="shoprow">${shopGlyph('wrench', false)}<div class="shop-main"><div class="shop-name">Repair</div>
      <div class="shop-blurb">Done on the tap — condition +25.</div></div>
      <button class="stamp" data-repair="${room.id}">Repair — $55</button></div>` : '';
  const finishPanel = renovPick === room.id ? `
      <div class="shop-blurb" style="margin-top:8px">Renovate <b>Room ${room.id}</b> — $950, condition back to 100, lets at the premium card you set — $7 over the card if you set none. The finish is the room's character from here on; pick the one this door wants:</div>
      <div class="stamps" style="margin-top:6px">${Object.entries(SIM.FINISHES).map(([k, f]) =>
        `<button class="stamp" data-finish="${k}">${f.name}</button>`).join('')}
        <button class="stamp" data-finish-cancel="1">Not yet</button></div>
      ${Object.values(SIM.FINISHES).map(f => `<div class="shop-blurb" style="margin-top:4px"><b>${f.name}</b> — ${f.blurb}</div>`).join('')}` : '';
  const renovRow = (!occ && room.tier !== 'renovated' && renovPick !== room.id) ? `
    <div class="shoprow">${shopGlyph('sparkle', false)}<div class="shop-main"><div class="shop-name">Renovate</div>
      <div class="shop-blurb">Condition back to 100, and the room reads renovated (+8 when guests judge it). A renovation takes a finish — quiet, plush or bright — and the finish stays with the room.</div></div>
      <button class="stamp" data-renovate="${room.id}">Renovate — $950</button></div>` : '';
  const fitBlock = `
      <div class="shop-blurb" style="margin-top:12px"><b>Fittings</b> — bought for this room and fitted by the desk, in the morning. A fitting is the room's answer to a kind of guest. Two fittings to a room — the walls are only so big.</div>
      <div class="stamps" style="margin-top:6px">${fitted.length >= 2 ? '<span class="fobtag">Fully fitted — two to a room.</span>' : Object.entries(SIM.FITTINGS).filter(([k]) => !fitted.includes(k)).map(([k, f]) =>
        `<button class="stamp" data-fitting="${k}">${f.name} — $${f.cost}</button>`).join('')}</div>
      ${fitted.length >= 2 ? '' : Object.entries(SIM.FITTINGS).filter(([k]) => !fitted.includes(k)).map(([k, f]) =>
        `<div class="shop-blurb" style="margin-top:4px"><b>${f.name}</b> — ${f.ask ? 'Guests ask for it by name. ' : ''}${k === 'curtains' ? 'The room sleeps darker (+8 noise) and light sleepers take to it.' : k === 'desk' ? 'Crew and long-stay guests take to it (+10 match).' : k === 'fridge' ? 'Families (+8) and long-stay guests (+6) take to it.' : 'Tourists (+8), families (+6) and the road-worn (+8) take to it, and the room reads newer (+3 condition).'}</div>`).join('')}`;
  app.innerHTML = sceneHTML('sky-dawn', G.rooms, 'morning') + deskOpen(`
    <div class="paper register roomsheet">
      <div class="reg-title">Room ${room.id}</div>
      <div class="reg-head">${stateLine}</div>
      <div class="shop-blurb" style="margin-top:8px"><b>Condition ${Math.round(room.condition)}</b> — ${tierLine}</div>
      <div class="condbar"><i style="width:${Math.max(0, Math.round(room.condition))}%;background:${condCol}"></i></div>
      <div class="shop-blurb" style="margin-top:6px">${esc(quirkLine)}.</div>
      ${room.history && SIM.HISTORIES[room.history] ? `<div class="shop-blurb" style="margin-top:6px"><b>${esc(SIM.HISTORIES[room.history].name)}</b> — ${esc(SIM.HISTORIES[room.history].story)}</div>` : ''}
      ${(room.glow || 0) >= 2 ? `<div class="shop-blurb" style="margin-top:6px"><b>${esc(SIM.HISTORIES.glow.name)}</b> — ${esc(SIM.HISTORIES.glow.story)}</div>`
        : !room.history ? `<div class="shop-blurb" style="margin-top:6px">No past yet — nothing has happened in this room that the road remembers. That is its own kind of clean slate.</div>` : ''}
      ${room.stale ? `<div class="shop-blurb" style="margin-top:6px"><b>${esc(SIM.HISTORIES.stale.name)}</b> — ${esc(SIM.HISTORIES.stale.story)}</div>` : ''}
      <div class="shop-blurb" style="margin-top:6px">Fitted: ${fitted.length ? fitted.map(f => SIM.FITTINGS[f].name).join(', ') : 'nothing yet'}.</div>
      ${dirtyBlock}
      ${repairRow}
      ${renovRow}
      ${finishPanel}
      ${fitBlock}
    </div>
    <div class="center"><button class="btn btn-ghost" id="btn-back">Back to the morning</button></div>`);
  document.querySelectorAll('[data-repair]').forEach(b => b.onclick = () => { const r = SIM.roomWork(G, 'repair', Number(b.dataset.repair)); if (r.error) alert(r.error); else { sfx('coin'); save(); render(); } });
  document.querySelectorAll('[data-renovate]').forEach(b => b.onclick = () => { renovPick = Number(b.dataset.renovate); render(); });
  document.querySelectorAll('[data-finish]').forEach(b => b.onclick = () => { const r = SIM.roomWork(G, 'renovate', roomPick, b.dataset.finish); if (r.error) alert(r.error); else { sfx('coin'); renovPick = null; } save(); render(); });
  const fcb = document.querySelector('[data-finish-cancel]');
  if (fcb) fcb.onclick = () => { renovPick = null; render(); };
  document.querySelectorAll('[data-fitting]').forEach(b => b.onclick = () => { const r = SIM.roomWork(G, 'fitting', roomPick, b.dataset.fitting); if (r.error) alert(r.error); else { sfx('coin'); save(); render(); } });
  const bh = document.getElementById('btn-room-house');
  if (bh) bh.onclick = () => { uiView = 'desk'; uiTab = 'house'; sfx('page'); render();
    setTimeout(() => { const t = document.getElementById('hk-room-' + room.id); if (t) t.scrollIntoView({ block: 'center' }); }, 60); };
  document.getElementById('btn-back').onclick = () => { uiView = 'desk'; render(); };
}

function wireDeskRow(){
  const bb = document.getElementById('btn-book');
  if (bb) bb.onclick = () => { uiView = 'book'; sfx('page'); render(); };
  const bw = document.getElementById('btn-wall');
  if (bw) bw.onclick = () => { uiView = 'wall'; sfx('page'); render(); };
}

function renderBook(){
  SIM.ensureSeason(G);
  const chCards = Object.values(SIM.CHALLENGES).filter(c => G.challenges && G.challenges[c.id] && G.challenges[c.id].met).map(c => {
    const st = G.challenges[c.id];
    const dots = '★'.repeat(Math.min(st.happy, c.goal)) + '☆'.repeat(Math.max(0, c.goal - st.happy));
    return `<div class="chcard"><div class="g-name">${esc(c.name)} <span class="segtag">${SIM.SEGMENTS[c.segment].label}</span></div>
      <div class="ch-title">${esc(c.title)}</div>
      <div class="ch-want">${esc(c.wantLine)}</div>
      ${st.done ? `<div class="ch-done">★ ${esc(c.unlockLine)}</div>` : `<div class="ch-prog">Happy stays <span class="ch-dots">${dots}</span> ${st.happy} of ${c.goal}</div>`}
    </div>`;
  }).join('');
  const chSection = chCards ? `<div class="reg-title" style="margin-top:14px">Names to keep</div>
      <div class="reg-sub">Some guests are worth more than a night's rate. Keep one happy — four stars or better — the counted times, and they will put the Starlight somewhere it cannot buy its way into.</div>${chCards}` : '';
  // PASS G3: the book reads like a book. Regulars get a brass rule and
  // their own page; a name the house left sore carries the note in red
  // ink; a name that won't be back is struck, the way a keeper strikes it.
  const keeperNames = new Set(Object.values(SIM.CHALLENGES).map(c => c.name));
  const bookRow = e => {
    const grudge = G.grudges && G.grudges[e.name];
    const struck = e.lastStars <= 2;
    return `<div class="bookrow ${e.visits >= 3 ? 'regular' : ''} ${struck ? 'struck' : ''}"><span class="b-name">${keeperNames.has(e.name) ? '★ ' : ''}${esc(e.name)}</span> <span class="segtag">${SIM.SEGMENTS[e.segment].label}</span>${e.trait ? ` <span class="traittag">${SIM.TRAITS[e.trait].label}</span>` : ''}
    <span class="b-meta">${e.visits} stay${e.visits > 1 ? 's' : ''} · last night ${e.lastNight} · ${stars(e.lastStars)}</span>
    ${grudge ? `<span class="b-grudge">A score unsettled — the ${esc(SIM.INCIDENTS[grudge] ? SIM.INCIDENTS[grudge].label.toLowerCase() : 'trouble')} was left to ride, and it kept. It will knock again.</span>` : ''}
    ${struck ? `<span class="b-gone">The last night saw to it — this name won't be back.</span>` : ''}</div>`;
  };
  const entries = (G.guestBook || []).slice().sort((a, b) => b.lastNight - a.lastNight);
  const regulars = entries.filter(e => e.visits >= 3);
  const rest = entries.filter(e => e.visits < 3);
  const rows = (regulars.length ? `<div class="book-sec">The regulars</div>` + regulars.map(bookRow).join('') : '')
    + (rest.length ? (regulars.length ? `<div class="book-sec">In the book</div>` : '') + rest.map(bookRow).join('') : '');
  app.innerHTML = sceneHTML(G.phase === 'arrivals' ? 'sky-desk' : 'sky-dawn', G.rooms, G.phase) + deskOpen(`
    <div class="paper register">
      <div class="reg-title">The Guest Book</div>
      <div class="reg-head">Every name that ever signed in.</div>
      <div class="reg-sub">Regulars come back on their own — if their last stay earned it. One bad night strikes a name out.</div>
      ${entries.length ? `<div class="reg-sub" style="margin-top:2px">${entries.length} name${entries.length === 1 ? '' : 's'} in the book · ${regulars.length} regular${regulars.length === 1 ? '' : 's'} · ${entries.filter(e => e.lastStars <= 2).length} struck</div>` : ''}
      ${chSection}
      ${rows || '<div class="fobtag" style="padding:8px 0">No one has stayed yet. The book is all blank pages and good intentions.</div>'}
    </div>
    <div class="center"><button class="btn btn-ghost" id="btn-back">${(G.phase === 'morning' && !G.tonight) ? 'Back to the register' : 'Back to the desk'}</button></div>`);
  document.getElementById('btn-back').onclick = () => { uiView = 'desk'; render(); };
}

function renderWall(){
  const wall = (G.reviewWall || []).slice().reverse();
  const cards = wall.map(r => `
    <div class="commentcard ${r.stars <= 2 ? 'bad' : ''}">
      <div class="cc-head"><span class="cc-stars cst ${r.stars >= 4 ? 'hi' : r.stars === 3 ? 'mid' : 'lo'}">${stars(r.stars)}</span> ${esc(r.name)} <span style="font-family:'IBM Plex Mono',monospace;font-size:11px;opacity:.6">night ${r.night}</span></div>
      <blockquote>“${esc(r.text)}”</blockquote>
      ${r.reply ? `<div class="replyline">Your reply — “${esc(r.reply.text)}”</div>` : ''}
    </div>`).join('');
  app.innerHTML = sceneHTML(G.phase === 'arrivals' ? 'sky-desk' : 'sky-dawn', G.rooms, G.phase) + deskOpen(`
    <div class="corkboard">
      <div class="cb-head">The corkboard — ${wall.length} card${wall.length === 1 ? '' : 's'} · ${G.rating.toFixed(1)}★ overall</div>
      ${cards || '<div class="cb-empty">No cards yet. The board by the office door is bare cork, waiting.</div>'}
    </div>
    <div class="center"><button class="btn btn-ghost" id="btn-back">${(G.phase === 'morning' && !G.tonight) ? 'Back to the register' : 'Back to the desk'}</button></div>`);
  document.getElementById('btn-back').onclick = () => { uiView = 'desk'; render(); };
}

function incidentHTML(){
  const inc = G.incident;
  if (!inc) return '';
  const room = G.rooms.find(r => r.id === inc.roomId);
  if (!room || !room.guest) return '';
  const k = SIM.INCIDENTS[inc.kind];
  const guest = room.guest;
  if (inc.resolved){
    const said = { fix: 'You sent the tools up. It hums like it should now.', comp: 'You took the night off their bill.', ride: 'You let it ride. They will remember that it rode.', move: 'You moved them to a fresh room.', eject: 'The watchman walked the loud room out. The house is quiet, the room is yours to clean, and the night it would have paid for is gone with them.' }[inc.resolved];
    return `<div class="paper incident resolved"><div class="reg-title">A knock at the desk — seen to</div>
      <div class="inc-head">${esc(guest.name)} — Room ${inc.roomId}: ${esc(k.label)}</div>
      <div class="inc-done">${said}</div></div>`;
  }
  return `<div class="paper incident">
    <div class="reg-title">A knock at the desk</div>
    <div class="inc-head">${esc(guest.name)} — Room ${inc.roomId}: ${esc(k.label)}</div>
    <div class="inc-text">${esc(inc.variant && k.text2 ? k.text2 : k.text)}</div>
    ${inc.cause ? `<div class="inc-note" style="color:#FFC46B">${esc(inc.cause)}</div>` : ''}
    <div class="inc-note">A fresh room is the best apology there is. A comped guest won't post the savage review. Fixing costs $45 and a shrug from the toolbox.${G.staff && G.staff.clerk ? ' Your clerk has half-answered this one — a fix, a move or a comp lands softer.' : ''}</div>
    ${draft && draft.moving ? '<div class="inc-done"><b>Tap a ready door</b> — the brass-outlined ones — to move them there.</div>' : ''}
    ${inc.kind === 'noise' && G.staff && G.staff.watch && !SIM.PEOPLE[G.staff.watch].eject ? '<div class="inc-note">Petra won’t lay a hand — this one is yours to handle.</div>' : ''}
    <div class="inc-stamps">
      <button class="stamp" data-inc="fix">Fix it tonight — $45</button>
      <button class="stamp ${draft && draft.moving ? 'on' : ''}" data-inc="move">Move them</button>
      <button class="stamp" data-inc="comp">Comp the night — $${guest.ratePaid}</button>
      ${inc.kind === 'noise' && G.staff && G.staff.watch && SIM.PEOPLE[G.staff.watch].eject ? `<button class="stamp" data-inc="eject">Eject the loud room — ${esc(SIM.PEOPLE[G.staff.watch].name.split(' ')[0])} walks them out</button>` : ''}
      <button class="stamp skip" data-inc="ride">Let it ride</button>
    </div></div>`;
}

// Pass P1: the phone card. While it rings it asks; once answered it
// shrinks to the record of what the desk decided, and stays till nightfall.
function phoneCardHTML(){
  const ev = G.phone;
  if (!ev) return '';
  if (ev.status === 'let') return `<div class="phonecard done"><div class="ph-line">You let it ring. The night is the night it was.</div></div>`;
  if (ev.status === 'taken'){
    const said = ev.kind === 'wedding' ? `You took the ${esc(ev.party)} wedding — ${ev.filled} room${ev.filled === 1 ? '' : 's'} at $${ev.rate} a door.`
      : ev.kind === 'bus' ? `You took the bus — ${ev.added} more parties in the line, and glad of the roof.`
      : `You took the scout's word — ${ev.rooms} rooms stand booked for night ${ev.night}, at $${ev.rate} a door, the deposit in tonight's audit.`;
    return `<div class="phonecard done"><div class="ph-line">${said}</div></div>`;
  }
  let line, terms;
  if (ev.kind === 'wedding'){
    line = `“Evening, Starlight. We're the ${esc(ev.party)} wedding — the other place in town is full, and your sign is the one we can see from the church. Have you got rooms for the family?”`;
    terms = `<b>${ev.rooms} rooms tonight at $${ev.rate} a door</b> — under your card, and they fill what the highway didn't. Dancing in the lot, quiet by eleven. Mostly.`;
  } else if (ev.kind === 'bus'){
    line = `“Starlight? Our tour bus just gave up at the mile marker, and I've got a driver and a coachload of tired people standing in the dark.”`;
    terms = `<b>${ev.count} more parties</b> join your line at the full card — road-worn, patient about everything except a bed. If you've got the doors.`;
  } else {
    line = `“I'm scouting for a picture that's shooting up the highway. Your house is the one we want in the background of everything.”`;
    terms = `<b>$${ev.deposit} down in tonight's audit</b>, and <b>${ev.rooms} rooms on night ${ev.night}</b> at <b>$${ev.rate} a door</b> — the crew fills them before your line forms, whatever the road sends.`;
  }
  return `<div class="phonecard">
    <div class="ph-head">☎ The phone is ringing</div>
    <div class="ph-line">${line}</div>
    <div class="ph-terms">${terms}</div>
    <div class="inc-stamps"><button class="stamp" data-phone="take">Take it</button><button class="stamp skip" data-phone="let">Let it ring</button></div>
  </div>`;
}

// Moments Pass: the moment card. While it waits it asks — a scene in
// two breaths, each answer's terms in the open, and the desk's stamps
// below. Once answered it shrinks to the record of what the desk did,
// and stays on the desk till nightfall, like the phone's record does.
function momentCardHTML(){
  const m = G.moment;
  if (!m) return '';
  const def = (SIM.MOMENTS || []).find(x => x.id === m.id);
  if (!def) return '';
  if (m.answered){
    const ch = def.choices.find(c => c.key === m.answered);
    return `<div class="phonecard momentcard done"><div class="ph-line">${esc(ch ? ch.done : 'The desk decided, and the night moved on.')}</div></div>`;
  }
  return `<div class="phonecard momentcard">
    <div class="ph-head">✦ A moment at the desk</div>
    ${def.scene.map(l => `<div class="ph-line">${esc(l)}</div>`).join('')}
    ${def.choices.map(c => `<div class="ph-terms"><b>${esc(c.label)}.</b> ${esc(c.terms)}</div>`).join('')}
    <div class="inc-stamps">${def.choices.map(c => `<button class="stamp" data-moment="${c.key}">${esc(c.label)}</button>`).join('')}</div>
  </div>`;
}

function renderArrivals(){
  if (!draft) draft = { rate: G.rate, premiumRate: null, cleans: {}, services: [], extraCleaner: false, sel: null, inquiryDecision: null, moving: false, handyman: false, vouchers: false, book: 0 };
  const q = G.queue;
  const riseNow = queueRise; queueRise = false;
  // A thin night gets a line of weather (Singles Pass D): one or two
  // parties can read as a loading failure; the keeper names it instead,
  // in the forecast's own mood — quiet, busy, or ordinary.
  let thinLine = '';
  if (q.length >= 1 && q.length <= 2){
    const hint = SIM.forecast(G, G.rate).moodHint;
    const dow = WD[SIM.dowOf(G.night)], next = WD[SIM.dowOf(G.night + 1)];
    thinLine = hint === 'quiet' ? `<div class="desk-note thin">A slow ${dow} — the road owes you a busier ${next}.</div>`
      : hint === 'busy' ? `<div class="desk-note thin">A thin ${dow} at the desk — the road is busy, but tonight they're passing the sign by.</div>`
      : `<div class="desk-note thin">A thin ${dow} — ${q.length === 1 ? 'one party' : 'two parties'}, and the lot mostly yours by midnight.</div>`;
  }
  // Layout pass: the door strip — inside the selected guest's card,
  // every ready door as a chip at its real price, so the guest and
  // their doors are on the same screen. A chip forwards its tap to
  // the scene's own door, so there is one assignment path, not two.
  const doorStripHTML = a => {
    const ready = G.rooms.filter(r => r.state === 'ready');
    if (!ready.length) return '<div class="doorstrip"><span class="ds-none">No doors stand ready — the house is full, or waiting on housekeeping.</span></div>';
    const sorted = ready.slice().sort((x, y) => ((y.id === a.wantRoom) - (x.id === a.wantRoom)) || x.id - y.id);
    const pastOf = r => { const p = [];
      if (r.history && SIM.HISTORIES[r.history]) p.push(SIM.HISTORIES[r.history].short);
      else if ((r.glow || 0) >= 2) p.push(SIM.HISTORIES.glow.short);
      if (r.stale) p.push(SIM.HISTORIES.stale.short);
      return p.length ? ' · ' + p.join(' · ') : ''; };
    return `<div class="doorstrip"><div class="ds-label">Put ${esc(a.name.split(' ')[0])} in —</div><div class="ds-row">${sorted.map(r => `<button class="dchip${r.id === a.wantRoom ? ' want' : ''}" data-door="${r.id}">${r.id} · ${r.klass === 'deluxe' ? 'Deluxe' : r.klass === 'suite' ? 'Suite' : 'Standard'} · $${SIM.rateFor(G, r)}${pastOf(r)}${r.id === a.wantRoom ? ' · their room' : ''}</button>`).join('')}</div></div>`;
  };
  const cards = q.map((a, i) => `
    <div class="guest ${draft && draft.sel === a.id ? 'sel' : ''}" data-guest="${a.id}">
      <div class="g-name">${esc(a.name)} <span class="segtag">${SIM.SEGMENTS[a.segment].label}</span>${a.trait ? ` <span class="traittag">${SIM.TRAITS[a.trait].label}</span>` : ''}${a.returning ? ` <span class="rettag">Back again · stay #${a.visits}</span>` : ''}${a.inquiry ? ` <span class="blocktag">Block booking</span>` : ''}${a.reserved ? ` <span class="blocktag">On the book</span>` : ''}${a.group ? ` <span class="blocktag">The ${esc(a.group)} party</span>` : ''}${a.phone ? ` <span class="blocktag">Off the bus</span>` : ''}${a.challenge ? ` <span class="chtag">★ A name to keep</span>` : ''}</div>
      <div class="g-sub">${a.dealTaken && a.deal ? `${a.deal.nights} nights · $${a.deal.ratePer}/night — the deal` : `${a.nights} night${a.nights > 1 ? 's' : ''} · $${a.ratePaid}/night${a.pkg ? ` · ${esc(a.pkg)}` : ''}${a.referred ? ` · sent by ${esc(a.referred)}` : ''}${a.viaMkt ? ` · ${a.viaMkt === 'radio' ? 'off the radio spot' : a.viaMkt === 'paper' ? 'read it in the paper' : 'the campaign brought them'}` : ''}`}</div>
      ${a.line ? `<div class="g-line">“${esc(a.line)}”</div>` : ''}
      ${a.tell ? `<div class="g-hint">${esc(a.tell)}</div>` : ''}${a.memory ? `<div class="g-hint">${a.wary ? `Stayed night ${a.memory.night} — left at ${a.memory.stars}★${a.memory.worst ? ` over ${{ clean: 'the dirt', condition: 'the tired room', wait: 'the wait at the desk', amenities: 'what wasn’t there', noise: 'the noise', match: 'the wrong room' }[a.memory.worst] || 'the stay'}` : ''}. Watching it this time.` : `Stayed night ${a.memory.night} — left at ${a.memory.stars}★. Visit ${a.visits || 2} — the book remembers them kindly.`}</div>` : ''}${a.friendOf ? `<div class="g-hint">Came up on ${esc(a.friendOf)}’s word — their friend brought them.</div>` : ''}
      ${a.trait ? `<div class="g-hint">${SIM.TRAITS[a.trait].hint}</div>` : ''}
      ${a.want && ((SIM.QUIRKS[a.want] || {}).ask || (SIM.FITTINGS[a.want] || {}).ask) ? `<div class="wanttag">Hoping for ${(SIM.QUIRKS[a.want] || SIM.FITTINGS[a.want]).ask}.</div>` : ''}
      ${a.wantRoom ? `<div class="wanttag roomtag">Phoned ahead — asked for Room ${a.wantRoom}, theirs from last time.</div>` : ''}
      ${a.big ? `<div class="wanttag">Wants a big room — doors ${G.rooms.filter(r => r.size === 'large').map(r => r.id).join(', ')} are the big ones.</div>` : ''}
      ${a.deal && !a.dealTaken && !a.dealDeclined ? `<div class="wanttag">Offers a deal — ${a.deal.nights} nights at $${a.deal.ratePer} ($${a.deal.nights * a.deal.ratePer} all told). The room is theirs for the run. <button class="stamp sm" data-deal-accept="${a.id}">Take it</button> <button class="stamp sm" data-deal-decline="${a.id}">Pass</button></div>` : ''}
      ${a.haggle ? `<div class="wanttag haggle">Names <b>$${a.haggle.ask}</b> — “Best I can do.” <button class="stamp sm" data-haggle-take="${a.id}">Take $${a.haggle.ask}</button> <button class="stamp sm" data-haggle-counter="${a.id}">Counter $${Math.round((a.haggle.ask + a.ratePaid) / 2 / 5) * 5}</button> <button class="stamp sm" data-haggle-pass="${a.id}">Let them drive on</button></div>` : ''}
      ${a.settled ? `<div class="wanttag settled">Settled at $${a.settled} — the price is agreed.</div>` : ''}
      ${draft && draft.sel === a.id ? `<span class="turnaway" data-turn="${a.id}">turn away</span>` : ''}
      ${draft && draft.sel === a.id ? doorStripHTML(a) : ''}
    </div>`).join('');
  const selArrival = draft && draft.sel ? G.queue.find(a => a.id === draft.sel) : null;
  app.innerHTML = sceneHTML('sky-desk', G.rooms, 'arrivals', { labels: !!selArrival, want: selArrival ? selArrival.want : null, wantRoom: selArrival ? selArrival.wantRoom : null }) + deskOpen(`
    <div class="desk-h">Evening — the desk</div>
    ${coachCard()}
    <div class="desk-note">Rate tonight: <b>$${G.rate}</b>${G.ratePremium != null ? ` · Premium <b>$${G.ratePremium}</b>` : ''}. ${q.length} part${q.length === 1 ? 'y' : 'ies'} waiting.</div>
    ${thinLine}
    ${coach.done
      ? '<div class="desk-howto">The doors up top are live — a guest first, then a door. Tap a door on its own for its sheet.</div>'
      : '<div class="desk-howto">Tap a guest card, then tap a door with an amber outline. End doors — 1 and 8 — are the quiet ones. Whoever is still waiting when the desk closes drives on.</div>'}
    ${selArrival ? `<div class="placing">Placing <b>${esc(selArrival.name)}</b> — tap a lit door. <span class="placing-x" id="placing-x">put back</span></div>` : ''}
    ${deskSay ? `<div class="desk-say">${deskSay}</div>` : ''}
    ${phoneCardHTML()}
    ${momentCardHTML()}
    ${incidentHTML()}
    ${cards ? `<div class="guestlist${riseNow ? ' rise' : ''}">${cards}</div>` : '<div class="desk-note">The lot is quiet. Everyone who is coming is here.</div>'}
    <div class="deskrow"><button class="btn btn-ghost" id="btn-book">The guest book</button><button class="btn btn-ghost" id="btn-wall">The corkboard</button></div>
    <div class="actionbar"><div class="desk-status">Night ${G.night} · ${money(G.cash)} in the till · ${G.rating.toFixed(1)}★${G.credit > 0 ? ` · credit ${money(G.credit)}` : ''}${G.seasonKind === 'winter' ? ' · Winter' : ''}</div><button class="btn btn-walnut" id="btn-close">Close the desk — nightfall</button></div>`);

  const sc = document.getElementById('scene');
  if (sc) sc.classList.add('desk-sticky');
  document.querySelectorAll('[data-haggle-take]').forEach(el => el.onclick = e => { e.stopPropagation(); if (exitBusy) return; const r = SIM.answerHaggle(G, Number(el.dataset.haggleTake), 'take'); if (r.error) alert(r.error); else sfx('coin'); save(); render(); });
  document.querySelectorAll('[data-haggle-counter]').forEach(el => el.onclick = e => { e.stopPropagation(); if (exitBusy) return; const id = Number(el.dataset.haggleCounter); const r = SIM.answerHaggle(G, id, 'counter'); if (r.error) alert(r.error); else { sfx(r.outcome === 'settled' ? 'coin' : 'deny'); save(); if (r.outcome === 'droveon'){ const card = document.querySelector(`[data-guest="${id}"]`); if (card){ exitBusy = true; card.classList.add('leaving'); setTimeout(() => { exitBusy = false; render(); }, 330); } else render(); } else render(); } });
  document.querySelectorAll('[data-haggle-pass]').forEach(el => el.onclick = e => { e.stopPropagation(); if (exitBusy) return; const id = Number(el.dataset.hagglePass); sfx('deny'); exitCard(id, () => { const r = SIM.answerHaggle(G, id, 'pass'); if (r.error) alert(r.error); else { save(); render(); } }); });
  document.querySelectorAll('[data-phone]').forEach(el => el.onclick = () => { if (exitBusy) return; const r = SIM.answerPhone(G, el.dataset.phone === 'take'); if (r.error) alert(r.error); else { sfx(el.dataset.phone === 'take' ? 'coin' : 'deny'); save(); render(); } });
  document.querySelectorAll('[data-moment]').forEach(el => el.onclick = () => { if (exitBusy) return; const r = SIM.answerMoment(G, el.dataset.moment); if (r.error) alert(r.error); else { sfx('stamp'); save(); render(); } });
  document.querySelectorAll('[data-deal-accept]').forEach(el => el.onclick = e => { e.stopPropagation(); if (exitBusy) return; const r = SIM.answerDeal(G, Number(el.dataset.dealAccept), true); if (r.error) alert(r.error); else sfx('stamp'); save(); render(); });
  document.querySelectorAll('[data-deal-decline]').forEach(el => el.onclick = e => { e.stopPropagation(); if (exitBusy) return; const r = SIM.answerDeal(G, Number(el.dataset.dealDecline), false); if (r.error) alert(r.error); else sfx('stamp'); save(); render(); });
  document.querySelectorAll('[data-guest]').forEach(el => el.onclick = e => {
    if (exitBusy) return;
    if (e.target.dataset.turn) return;
    draft.sel = draft.sel === Number(el.dataset.guest) ? null : Number(el.dataset.guest);
    deskSay = null;
    sfx('tick'); render();
  });
  // Layout pass: a door-strip chip forwards its tap to the scene's
  // own door — one assignment path, and no bubble into the card's
  // select toggle.
  document.querySelectorAll('[data-door]').forEach(el => el.onclick = e => {
    e.stopPropagation();
    if (exitBusy) return;
    const door = document.querySelector(`#scene [data-room="${el.dataset.door}"]`);
    if (door) door.click();
  });
  document.querySelectorAll('[data-turn]').forEach(el => el.onclick = e => {
    e.stopPropagation();
    if (exitBusy) return;
    const id = Number(el.dataset.turn);
    sfx('deny');
    exitCard(id, () => { SIM.turnAway(G, id); draft.sel = null; save(); render(); });
  });
  document.querySelectorAll('[data-inc]').forEach(el => el.onclick = () => {
    const act = el.dataset.inc;
    if (act === 'move'){ draft.moving = !draft.moving; deskSay = null; sfx('tick'); render(); return; }
    // The stamp lands before the telling changes (Projectionist P7):
    // the chosen stamp holds its .on beat, then the resolved card
    // arrives without a fresh knock's rise.
    if (el.classList.contains('on')) return;
    el.classList.add('on');
    sfx(act === 'comp' ? 'coin' : act === 'ride' ? 'deny' : 'stamp');
    setTimeout(() => { SIM.resolveIncident(G, act); draft.moving = false; save(); render(); }, 250);
  });
  document.querySelectorAll('[data-room]').forEach(el => el.onclick = () => {
    const room = G.rooms.find(r => r.id === Number(el.dataset.room));
    if (!room) return;
    const whyNot = room.state === 'dirty' ? `Room ${room.id} is still dirty — it needs a clean before anyone can stay in it.`
      : room.state === 'occupied' ? `Room ${room.id} already has a guest in it.`
      : `Room ${room.id} isn't ready yet.`;
    if (draft.moving){
      if (room.state !== 'ready'){ deskSay = `They can't move there — ${whyNot.charAt(0).toLowerCase()}${whyNot.slice(1)}`; sfx('deny'); render(); return; }
      const res = SIM.resolveIncident(G, 'move', room.id);
      if (!res.error){ draft.moving = false; deskSay = null; sfx('assign'); }
      save(); render(); return;
    }
    if (!draft.sel){ deskSay = 'Pick a guest first — tap their card, then tap the door you want for them.'; sfx('deny'); render(); return; }
    const selA = G.queue.find(q => q.id === draft.sel);
    if (selA && selA.haggle){ deskSay = `Settle with ${selA.name.split(' ')[0]} first — they named a price, and the desk doesn't wave a price through. Take it, counter it, or let them drive on.`; sfx('deny'); render(); return; }
    if (room.state !== 'ready'){ deskSay = whyNot; sfx('deny'); render(); return; }
    const placed = SIM.assignRoom(G, draft.sel, room.id);
    if (placed.error){ deskSay = placed.error; sfx('deny'); render(); return; }
    draft.sel = null; deskSay = null;
    uiFlash = room.id; setTimeout(() => { uiFlash = null; }, 950);
    sfx('assign'); save(); render();
  });
  const px = document.getElementById('placing-x');
  if (px) px.onclick = () => { draft.sel = null; deskSay = null; sfx('tick'); render(); };
  wireDeskRow();
  wireCoach();
  document.getElementById('btn-close').onclick = (ev) => {
    // The lights-out moment defers the settle; the button must not take a
    // second press while it plays (the debug team's catch — a double-tap
    // settled the night twice). Disable on first press, and let finish
    // itself refuse a second run.
    const btn = ev.currentTarget;
    if (btn.disabled) return;
    btn.disabled = true;
    sfx('night');
    let finished = false;
    const finish = () => { if (finished) return; finished = true; SIM.closeDesk(G); draft = null; save(); render();
      // The season's last page gets the same two voices (Improvement
      // Pass 2): the till for an ending, the ledger's low thump for the
      // bank's — and no register-reveal sound that night, because there
      // is no morning register after it; the ending screen is the page.
      if (G.over === 'season') sfx('till');
      else if (G.over === 'bankrupt') sfx('ledger');
      else if (G.phase === 'morning' && G.lastReport) sfx(G.lastReport.profit >= 0 ? 'till' : 'ledger'); };
    const scene = document.getElementById('scene');
    const lit = Array.from(document.querySelectorAll('.unit.occ'));
    if (scene && lit.length){
      scene.classList.remove('sky-desk'); scene.classList.add('sky-night');
      lit.forEach((u, i) => { const w = u.querySelector('.u-window'); if (w) w.style.animationDelay = (i * 150) + 'ms'; u.classList.add('lights-out'); });
      setTimeout(finish, 480 + lit.length * 150);
    } else finish();
  };
}

let endRollKey = '';
function rollEndingFigures(){
  const els = [...document.querySelectorAll('.end-roll')];
  if (!els.length) return;
  const key = G.season + ':' + (G.stats ? G.stats.nights : 0) + ':' + els.map(el => el.dataset.v).join(',');
  if (endRollKey === key){ els.forEach(el => el.textContent = money(+el.dataset.v)); return; }
  endRollKey = key;
  els.forEach(el => el.textContent = money(0)); // the roll starts from zero in the same frame — the final figure never flashes first
  const t0 = performance.now(), dur = 900;
  const step = t => { const k = Math.min(1, (t - t0) / dur), e2 = 1 - Math.pow(1 - k, 3);
    els.forEach(el => el.textContent = money(Math.round(+el.dataset.v * e2)));
    if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

function renderOver(){
  if (G.over === 'season' && G.ending){
    const e = G.ending;
    const wallsV = e.walls != null ? e.walls : SIM.buildValueOf(G);
    const worthV = e.worth != null ? e.worth : SIM.worthOf(G);
    const occPct = G.stats.possibleRoomNights ? Math.round((G.stats.roomNights || 0) / G.stats.possibleRoomNights * 100) : 0;
    const ledRow = (label, v, cls) => `<div class="led ${cls || ''}"><span>${label}</span><b>${v}</b></div>`;
    const rollFig = v => `<span class="end-roll" data-v="${v}">${money(v)}</span>`;
    const best = (G.reviewWall || []).filter(r => r.stars === 5).slice(-1)[0];
    const worst = (G.reviewWall || []).filter(r => r.stars === 1).slice(-1)[0];
    const fav = (G.guestBook || []).slice().sort((a, b) => b.visits - a.visits)[0];
    const trophies = (e.trophies || []).map(t => `<div class="trophy"><span class="trophy-star">★</span><span><b>${esc(t.name)}</b> — ${esc(t.text)}</span></div>`).join('');
    const cardFor = r => `<div class="commentcard ${r.stars <= 2 ? 'bad' : ''}">
      <div class="cc-head"><span class="cc-stars cst ${r.stars >= 4 ? 'hi' : 'lo'}">${stars(r.stars)}</span> ${esc(r.name)}</div>
      <blockquote>“${esc(r.text)}”</blockquote></div>`;
    app.innerHTML = sceneHTML('sky-night', G.rooms, 'over') + deskOpen(`
    <div class="paper register">
      <div class="reg-tab">SEASON'S END</div>
      <div class="reg-title">The Register — Final Page</div>
      <div class="postcard endrise"><div class="pc-stripe"></div><div class="pc-body">
        <div class="pc-title">Greetings from<br>The Starlight</div>
        <div class="pc-figs">${G.seasonKind === 'winter' ? 'THE WINTER' : `SUMMER ${G.season}`} · ${money(G.cash)} IN THE TILL · ${G.rating.toFixed(1)}★ ON THE BOARD</div>
        <div class="pc-line">${esc(e.title)} — ${G.stats.roomNights || 0} room-nights, ${G.stats.guests || 0} guests, one highway.</div>
      </div><div class="pc-mark">Starlight<br>${G.seasonKind === 'winter' ? 'Winter' : `Summer ${G.season}`}<br>Night ${SIM.seasonNights(G)}</div></div>
      <p style="font-family:'Source Serif 4',serif;font-size:15.5px;line-height:1.55">${esc(e.text)}</p>
      ${ledRow('Final cash', rollFig(G.cash))}
      ${ledRow('Standing in the walls', rollFig(wallsV))}
      ${ledRow('The place, all told', rollFig(worthV), 'total')}
      ${ledRow('Final rating', G.rating.toFixed(1) + '★')}
      ${G.credit > 0 ? `<div class="reg-sub" style="margin-top:8px">Credit still out: ${money(G.credit)} — the all-told is after it's owed.</div>` : ''}
      <p class="end-prose">${G.stats.nights || 84} nights, ${G.stats.roomNights || 0} room-nights sold — ${occPct}% of the season's doors — and ${G.stats.fullHouses || 0} full houses. ${G.stats.guests || 0} guests hosted, ${G.stats.reviews || 0} reviews left.</p>
      <p class="end-prose">By the season's end the house stood at ${G.rooms.length} rooms, with ${(G.upgrades || []).length} of ${SIM.UPGRADES.length} catalog pieces bought, ${G.forecourt ? Object.keys(G.forecourt).length : 0} standing on the forecourt, ${(G.town || []).length} kept in town and ${Object.keys(G.plant || {}).length} machines in the plant. The roads, by standing: ${Object.keys(SIM.SEGMENTS).map(s => `${SIM.SEGMENTS[s].label} ${SIM.segLevel(G, s)}`).join(' · ')}.</p>
      ${G.seasonKind === 'winter' && (G.ledger || []).length ? (() => { const s = G.ledger[G.ledger.length - 1]; return `<p class="end-prose">Two seasons under one sign: the summer closed as <b>${esc(s.title || 'a season kept')}</b> with ${money(s.cash)} in the till at ${s.rating}★ — and the winter, the same house carried into the cold, closes as <b>${esc(e.title)}</b> at ${money(G.cash)} and ${G.rating.toFixed(1)}★. The road that only ever saw the Starlight in the heat now knows what it is in the snow.</p>`; })() : ''}
      ${G.cashHistory && G.cashHistory.length > 1 ? `<div class="sparkrow"><span>The till, night by night</span>${sparkSVG(G.cashHistory, 260, 40)}</div>` : ''}
      ${e.inspVerdict ? `<p class="end-prose">${esc(e.inspVerdict.text)}</p>` : ''}
      ${trophies ? `<div class="reg-title" style="margin-top:14px">Trophies</div>${trophies}` : ''}
      ${G.placards && Object.keys(G.placards.won).length ? `<div class="reg-title" style="margin-top:14px">Placards won</div>${Object.entries(G.placards.won).map(([id, n]) => { const p = SIM.PLACARDS.find(x => x.id === id); return p ? `<div class="trophy"><span class="trophy-star">✓</span><span><b>${esc(p.name)}</b> — came down on night ${n}, $${p.bounty} in the envelope.</span></div>` : ''; }).join('')}` : ''}
      ${best ? `<div class="reg-title" style="margin-top:14px">The kindest card</div>${cardFor(best)}` : ''}
      ${worst ? `<div class="reg-title" style="margin-top:14px">The one that stung</div>${cardFor(worst)}` : ''}
      ${fav ? `<div class="reg-sub" style="margin-top:12px">The book's most faithful name: ${esc(fav.name)} — ${fav.visits} stay${fav.visits === 1 ? '' : 's'}.</div>` : ''}
      ${(G.ledger && G.ledger.length) ? `<div class="reg-title" style="margin-top:14px">From the Keeper's Ledger</div>${G.ledger.map(ledgerRow).join('')}` : ''}
    </div>
    ${G.seasonKind !== 'winter' ? `<div class="paper decision" style="margin-top:12px">
      <div class="reg-title">Or — the house stays open</div>
      <p class="end-prose">The book can close for the winter, the way it always has. Or the Starlight can do the thing it has never done: stay open into the cold. <b>Seventy nights of winter</b>, in this same house — the rooms and their pasts, the crew with their levels and their stories, the book, the roads' standing, and the till exactly as it stands, less ${money(SIM.winterizeFee(G.rooms.length))} to winterize. The cold brings its own road: fewer tourists, more truckers, crews and long-stays, snow that strands travellers at your desk — and a boiler bill, burst pipes in the deep cold, and the Suites dark across the highway till spring. Earl winters in Arizona; the winter keeps its own book of names. The house's name is yours to choose again. Two seasons under one sign, if you want them.</p>
    </div>
    <button class="btn btn-primary" id="btn-winter">Take the house into winter — 70 nights</button>` : ''}
    <button class="btn ${G.seasonKind !== 'winter' ? 'btn-walnut' : 'btn-primary'}" id="btn-next-season">Open the next summer</button>
    <button class="btn btn-walnut" id="btn-new2">Close the book — start fresh</button>`);
    if (G.seasonKind !== 'winter'){ const bw = document.getElementById('btn-winter'); if (bw) bw.onclick = () => { G = SIM.startWinter(G, typeof CONTENT !== 'undefined' ? CONTENT : null); draft = null; save(); render(); }; }
    document.getElementById('btn-next-season').onclick = () => { G = SIM.startNextSeason(G, typeof CONTENT !== 'undefined' ? CONTENT : null); draft = null; save(); render(); };
    document.getElementById('btn-new2').onclick = () => { localStorage.removeItem(SAVE_KEY); G = null; draft = null; render(); };
    rollEndingFigures();
    return;
  }
  app.innerHTML = sceneHTML('sky-night', G.rooms, 'over') + deskOpen(`
    <div class="paper register">
      <div class="reg-title">The Register — Final Page</div>
      <div class="postcard faded endrise"><div class="pc-stripe"></div><div class="pc-body">
        <div class="pc-title">Greetings from<br>The Starlight</div>
        <div class="pc-figs">${G.stats.nights} NIGHTS · ${G.stats.guests} GUESTS · ${G.rating.toFixed(1)}★ ON THE BOARD</div>
        <div class="pc-line">The sign still buzzes for a night or two after.</div>
      </div><div class="pc-mark">Starlight<br>Closed<br>Night ${G.stats.nights}</div></div>
      <div class="reg-head">The bank took the Starlight.</div>
      <p style="font-family:'Source Serif 4',serif;font-size:15.5px;line-height:1.55">The sign still buzzes for a night or two after. Somebody else will stand in this forecourt at dusk and see what you saw. What you built — and what the reviews said — stays in the book.</p>
      <div class="stats-mono">
        Nights run&nbsp;&nbsp;${G.stats.nights}<br>
        Guests hosted&nbsp;&nbsp;${G.stats.guests}<br>
        Room revenue taken&nbsp;&nbsp;${money(G.stats.revenue)}<br>
        Reviews left&nbsp;&nbsp;${G.stats.reviews}<br>
        Final rating&nbsp;&nbsp;${G.rating.toFixed(1)}★
      </div>
    </div>
    <button class="btn btn-primary" id="btn-new2">Start over</button>`);
  document.getElementById('btn-new2').onclick = () => { localStorage.removeItem(SAVE_KEY); G = null; draft = null; render(); };
}

function renderTonightCard(){
  const rep = G.lastReport;
  const profit = rep.profit; // the report carries profit; costs have no .total field
  const fives = rep.checkouts.filter(x => x.stars === 5).length;
  const dateStr = todayLabel();
  let bestLine = '';
  try {
    let best = JSON.parse(localStorage.getItem(TONIGHT_BEST_KEY) || 'null');
    if (!best || best.date !== dateStr || profit > best.profit){
      best = { date: dateStr, profit };
      localStorage.setItem(TONIGHT_BEST_KEY, JSON.stringify(best));
    }
    bestLine = best.profit === profit && best.date === dateStr
      ? `That is the best tonight this device has kept.` : `Best tonight on this device: ${money(best.profit)}.`;
  } catch(e){}
  const co = rep.checkouts.map(x => {
    const cls = x.score >= 80 ? 'hi' : x.score >= 60 ? 'mid' : 'lo';
    return `<div class="co"><b>${esc(x.name)}</b> <span class="segtag">${SIM.SEGMENTS[x.segment].label}</span> <span class="cst ${cls}">${stars(x.stars)}</span></div>`;
  }).join('');
  app.innerHTML = sceneHTML('sky-morning', G.rooms, 'morning') + deskOpen(`
    <div class="paper">
      <div class="reg-title">Tonight at the Starlight · ${dateStr}</div>
      <h2 class="reg-h">The night, graded</h2>
      <p class="note">Night 43 — ten rooms, the Starling Suites open across the highway, and the same house the whole world got today. One night is all it ever was.</p>
      <div class="led"><span>Rooms filled</span><b>${rep.occupied} of ${G.rooms.length}</b></div>
      <div class="led"><span>Room revenue</span><b>${money(rep.revenue)}</b></div>
      <div class="led"><span>The night's costs</span><b>${money(rep.profit - rep.revenue)}</b></div>
      <div class="led total"><span>The night's result</span><b>${money(profit)}</b></div>
      <div class="led"><span>The star</span><b>${G.tonight.ratingBefore.toFixed(1)}★ → ${G.rating.toFixed(1)}★</b></div>
      ${fives ? `<div class="led"><span>Five-star goodbyes</span><b>${fives}</b></div>` : ''}
      ${co ? `<div class="reg-title" style="margin-top:12px">Who slept, and what they said with their stars</div>${co}` : '<p class="note">Nobody checked out this morning.</p>'}
      <p class="note">${bestLine} Come back tomorrow — the road deals a different house.</p>
    </div>
    <button class="btn btn-primary" id="btn-again">Run it back — same house, same night</button>
    <button class="btn btn-walnut" id="btn-ttitle">Back to the title</button>`);
  document.getElementById('btn-again').onclick = () => {
    G = SIM.buildTonight(dailySeed(), typeof CONTENT !== 'undefined' ? CONTENT : null);
    draft = null; save(); render();
  };
  document.getElementById('btn-ttitle').onclick = () => { tonightMode = false; G = null; draft = null; render(); };
}

function render(){
  const y = window.scrollY;
  // No-Scroll Pass 1 (2026-11-28): during arrivals the game stops being
  // a page and becomes a frame — the court pins at the top with its
  // doors live, the desk bar under it, and only the guest panel
  // scrolls. Pick a guest, tap a door, next guest: no travelling.
  document.body.classList.toggle('frame-arrivals', !!(G && !tonightMode && !G.over && G.phase === 'arrivals' && uiView === 'desk'));
  if (!G) renderTitle();
  else if (tonightMode && G.lastReport && G.tonight && G.lastReport.night === G.tonight.night) renderTonightCard();
  else if (G.over) renderOver();
  else {
    if (uiPhase !== G.phase){ uiView = 'desk'; uiPhase = G.phase; }
    if (uiView === 'book') renderBook();
    else if (uiView === 'wall') renderWall();
    else if (uiView === 'calendar') renderCalendar();
    else if (uiView === 'catalog') renderCatalog();
    else if (uiView === 'room') renderRoom();
    else if (G.phase === 'arrivals') renderArrivals();
    else renderMorning();
  }
  afterRender();
  if (audio.ambience) buildWeatherLayer(); // Weather Pass: the sky follows the night as it turns
  // PASS G2: the till counts. When the cash on the bar changes, it rolls
  // to the new figure instead of blinking — money landing is a moment.
  const cashEl = document.getElementById('db-cash');
  if (cashEl && G && window._smCash != null && window._smCash !== Math.round(G.cash)){
    const from = window._smCash, to = Math.round(G.cash), t0 = performance.now();
    const step = t => { if (!cashEl.isConnected) return; const k = Math.min(1, (t - t0) / 650);
      cashEl.textContent = money(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  if (G) window._smCash = Math.round(G.cash);
  // PASS G4: when the sky changes its hour, the scene dips through dusk
  // rather than snapping — the stars and moon already fade on their own
  // clocks; this gives the light itself the same courtesy.
  const sceneEl = document.getElementById('scene');
  if (sceneEl){
    const sky = (sceneEl.className.match(/sky-\w+/) || [''])[0];
    if (window._smSky && sky && sky !== window._smSky) sceneEl.classList.add('phasefade');
    if (sky) window._smSky = sky;
  }
  const viewKey = !G ? 'title' : G.over ? 'over' : uiView + '|' + G.phase + '|' + (tonightMode ? 't' : 's');
  if (viewKey === lastViewKey && y) window.scrollTo(0, y);
  else if (lastViewKey) window.scrollTo(0, 0);
  lastViewKey = viewKey;
}
render();
/*UI-END*/
