/*SIM-BEGIN*/
const SIM = (() => {
  'use strict';

  // ---------- seeded RNG (mulberry32, state carried on the game object) ----------
  function rnd(g){
    g.rng = (g.rng + 0x6D2B79F5) >>> 0;
    let t = g.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const ri = (g, lo, hi) => lo + Math.floor(rnd(g) * (hi - lo + 1));       // inclusive int
  const rf = (g, lo, hi) => lo + rnd(g) * (hi - lo);
  const pick = (g, arr) => arr[Math.floor(rnd(g) * arr.length)];
  const clamp = (v, lo, hi) => v < lo ? lo : (v > hi ? hi : v);

  // ---------- content (defaults; the UI may pass a richer pack) ----------
  const DEF_FIRST = ['James','Mary','Robert','Patricia','John','Jennifer','Michael','Linda','David','Elizabeth','William','Barbara','Richard','Susan','Joseph','Jessica','Thomas','Sarah','Charles','Karen','Daniel','Nancy','Matthew','Lisa','Anthony','Betty','Mark','Margaret','Donald','Sandra','Steven','Ashley','Paul','Kimberly','Andrew','Emily','Kenneth','Michelle','Kevin','Dorothy','Brian','Amanda','Timothy','Melissa','Gary','Deborah','Larry','Rebecca','Jeffrey','Sharon','Eric','Laura','Raymond','Cynthia','Gregory','Kathleen','Jose','Maria','Miguel','Rosa','Juan','Carmen','Carlos','Elena','Dale','Wanda','Earl','Gladys','Vernon','Lorene','Cody','Cheyenne','Dakota','Sierra'];
  const DEF_LAST = ['Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Rodriguez','Martinez','Hernandez','Lopez','Gonzalez','Wilson','Anderson','Thomas','Taylor','Moore','Jackson','Martin','Lee','Perez','Thompson','White','Harris','Sanchez','Clark','Ramirez','Lewis','Robinson','Walker','Young','Allen','King','Wright','Scott','Torres','Nguyen','Hill','Flores','Green','Adams','Nelson','Baker','Hall','Rivera','Campbell','Mitchell','Carter','Roberts','Standing Bear','Proctor','Tsoodle','Harjo','Tiger','Fixico','Butler','Freeman','Holt','Boone','Crain','Pruitt','Sells','Wann','Karty','Redbird'];
  const DEF_FRAGMENTS = {
    clean:     { bad:["Bathroom had seen things.","Hair in the tub. Enough said.","Floor crunched under my shoes."],
                 good:["Spotless. I mean it — spotless.","Cleaner than my own house, and I live alone."] },
    condition: { bad:["The AC rattled like a shopping cart.","Shower ran brown for a second. A second too long."],
                 good:["Bed was better than the one at home.","Everything worked. When does everything work?"] },
    wait:      { bad:["Stood at the desk forever.","Rang the bell three times."],
                 good:["Checked in before I'd shut the car door.","Key in my hand in under a minute."] },
    amenities: { bad:["Ice machine empty. Vending machine emptier."],
                 good:["Coffee at dawn saved my drive.","Hot water that stays hot. Rare and appreciated."] },
    noise:     { bad:["Walls are paper. Heard every word next door."],
                 good:["Quiet as a library at 2 AM."] },
    match:     { bad:["Asked for one thing at the desk. Got the opposite.","Told them what I needed. Watched them nod. Didn't happen."],
                 good:["They gave me exactly the room I asked for. Exactly.","Somebody at that desk pays attention."] },
    mid:       ["Fine for a night off the highway.","Does what it says on the sign.","Nothing fancy. Nothing broken, either."]
  };

  // ---------- segments ----------
  // dow index: 0=Mon .. 6=Sun
  const SEGMENTS = {
    trucker:  { label:'Trucker',       base:0.95, ref:69,  elast:1.50, dow:[1.1,1.1,1.1,1.1,1.0,0.8,0.85], post:0.45, loud:0.8, tol:0.8,
                w:{clean:.26,condition:.17,wait:.22,amenities:.09,noise:.14,match:.12}, dirtMod:2,  stay:g=>1 },
    family:   { label:'Family',        base:0.85, ref:95,  elast:1.10, dow:[0.55,0.55,0.55,0.55,1.5,1.8,0.9], post:0.80, loud:1.3, tol:1.0,
                w:{clean:.26,condition:.14,wait:.07,amenities:.15,noise:.14,match:.24}, dirtMod:8,  stay:g=> 1 + (rnd(g)<0.4?1:0) },
    crew:     { label:'Work crew',     base:0.45, ref:62,  elast:1.60, dow:[1.3,1.1,1.1,1.1,0.5,0.3,0.6], post:0.35, loud:1.1, tol:0.9,
                w:{clean:.20,condition:.13,wait:.17,amenities:.13,noise:.23,match:.14}, dirtMod:12, stay:g=> 3 + Math.floor(rnd(g)*2) },
    longstay: { label:'Long-stay',     base:0.12, ref:45,  elast:1.80, dow:[1,1,1,1,1,1,1], post:0.30, loud:0.7, tol:1.1,
                w:{clean:.24,condition:.19,wait:.04,amenities:.16,noise:.17,match:.20}, dirtMod:15, stay:g=> 5 + Math.floor(rnd(g)*3) },
    tourist:  { label:'Route 66 tourist', base:0.42, ref:110, elast:0.90, dow:[0.8,0.8,0.8,0.8,1.2,1.4,1.0], post:0.65, loud:1.0, tol:1.15,
                w:{clean:.23,condition:.19,wait:.07,amenities:.12,noise:.17,match:.22}, dirtMod:0,  stay:g=> 1 + (rnd(g)<0.3?1:0) }
  };
  const SEG_KEYS = Object.keys(SEGMENTS);
  // Pass J6: the court's big rooms — the two ends and every fourth door,
  // the way a motor court was actually built.
  function roomSize(id){ return (id === 1 || id % 4 === 0) ? 'large' : 'standard'; }
  // Hotel Pass 2: a room's class is its floor — the house was built in
  // storeys of intent. Floors one and two are standard rooms, the third
  // floor is deluxe, the fourth is suites. Class is a property of the
  // room (stored, migratable), priced as a step over the card, lived in
  // harder, and sought by the guests who can tell the difference.
  function roomKlass(id){ return id >= 25 ? 'suite' : id >= 17 ? 'deluxe' : 'standard'; }
  const KLASS_STEP = { standard: 0, deluxe: 14, suite: 32 };
  // Designer Pass 4: the steps are the keeper's now — a deluxe room and
  // a suite each carry their own price over the card, set on the rate
  // card in the morning. KLASS_STEP remains only as the default a new
  // (or migrated) house starts from; klassStepOf is the single source
  // every charge, label and shop card reads.
  function klassStepOf(g, klass){ if (!klass || klass === 'standard') return 0; const ks = (g && g.klassStep) || KLASS_STEP; const v = ks[klass]; return Number.isFinite(v) ? v : (KLASS_STEP[klass] || 0); }
  function rateFor(g, room){ return g.rate + klassStepOf(g, (room && room.klass) || 'standard'); }
  const KLASS_DIRT = { standard: 1, deluxe: 1.15, suite: 1.3 };
  const DOW_NAMES = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const CLEAN_LEVELS = {
    deep:     { label:'Deep',     min:45, dirt:2 },
    standard: { label:'Standard', min:25, dirt:10 },
    quick:    { label:'Quick',    min:10, dirt:32 },
    skip:     { label:'Skip',     min:0,  dirt:null }
  };
  const BASE_MINUTES = 240, EXTRA_MINUTES = 150, EXTRA_COST = 95, HK_WAGE = 0.30; // Fix Pass 4: the staff book — a scarcer morning (300→240) and a dearer spot cleaner ($55→$95) are what make hired minutes worth wages
  const MORTGAGE = 110, BANKRUPT_AT = -1500;
  const SEASON_NIGHTS = 84, CREDIT_LIMIT = 8000;
  const roundMoney = n => Math.round(n * 100) / 100;

  // ---------- Pass 4: the season ----------
  const UPGRADES = [
    { id:'website',   name:'Booking website',        cost:400,  amenity:0,  blurb:'Your own page on the internet, taking reservations direct. Every pool +8%.' },
    { id:'sign',      name:'Neon sign repair',       cost:500,  amenity:0,  blurb:'Every tube lit, every letter honest. The highway can read you again — every pool +12%.' },
    { id:'vending',   name:'Vending & ice machines', cost:600,  amenity:5,  blurb:'Cold drinks and ice that is actually there. Amenities +5, and about $1.60 a room a night.' },
    { id:'security',  name:'Security lights & cameras', cost:800, amenity:0, blurb:'A lit forecourt and a camera over the door. Trouble at the desk gets about a third rarer.' },
    { id:'wifi',      name:'Wi-Fi throughout',       cost:750,  amenity:12, blurb:'A signal in every room, not just near the office. Amenities +12.' },
    { id:'laundry',   name:'In-house laundry',       cost:800,  amenity:0,  blurb:'Sheets washed on site. Laundry costs −60%, and housekeeping runs about 10% faster.' },
    { id:'mattress',  name:'Mattress refresh',       cost:1250, amenity:0,  blurb:'Every bed in the house replaced, once. Every room’s condition +20.' },
    { id:'deepclean', name:'Deep-clean equipment',   cost:1100, amenity:0,  blurb:'A real extractor and a cart that fits the walkway. Cleaning minutes cost about a third less.' },
    { id:'ac',        name:'AC overhaul',            cost:1400, amenity:10, blurb:'Every unit serviced and sealed. Amenities +10, heat waves stop hurting, rooms wear slower.' },
    { id:'breakfast', name:'Breakfast nook',         cost:1100, amenity:12, blurb:'Coffee, toast and a place to sit. Amenities +12; families forgive $10 more on the rate. Costs $0.90 a room a night to run.' },
    { id:'pool',      name:'Pool resurface',         cost:2100, amenity:12, blurb:'New plaster, honest blue. Amenities +12, and families look for you first in the high weeks.' },
    { id:'truckpad',  name:'Truck pad & EV chargers', cost:900,  amenity:0,  blurb:'A gravel pad out back and two chargers on the wall. Truckers find you first (+15%), and road-trippers in EVs too (+6%).' },
    { id:'pets',      name:'Pet-friendly & dog run', cost:700,  amenity:4,  blurb:'A fenced run by the far stair and a welcome for dogs. Amenities +4, families travelling with dogs look for you (+8%) — and about one room in five pays the $12 pet fee. Dogs do knock, though.' },
    { id:'piewindow', name:'Pie & coffee window',   cost:1100, amenity:6,  blurb:'A hatch in the office wall: coffee at dawn, pie till late. Amenities +6, about $3.40 a room a night over the counter, and families forgive $5 more on the rate.' },
    { id:'solar',     name:'Solar panels',          cost:2600, amenity:0,  blurb:'Panels over the office and the east roof. The meter runs backward — utilities fall by more than half, every night, sold or empty.' },
    { id:'billboard', name:'Highway billboard (leased)', cost:250, amenity:0, blurb:'Your star, forty feet tall, two miles out. Every pool +10% — but the lease is $13 a night, every night, whether they come or not. It runs to the end of the season.' }
  ];
  const EXPANSIONS = [
    { rooms:8, cost:8400, unlock:22, name:'The third floor — Rooms 17–24' },
    { rooms:8, cost:10800, unlock:48, name:'The fourth floor — Rooms 25–32' }
  ];
  // Combos (after Hot Springs Story): two things that belong together draw
  // a named crowd. A combo is not a third purchase — it is what a pair you
  // already own starts doing on its own, so it is derived from the upgrade
  // list and never stored.
  const COMBOS = [
    { id:'pieplunge',     name:'Pie & a Plunge',       a:'piewindow', b:'pool',      seg:{ family:1.15 },
      line:'Families hear about the pair of them — the word travels fast.' },
    { id:'trucksupper',   name:'The Trucker’s Supper', a:'truckpad',  b:'vending',   seg:{ trucker:1.12 },
      line:'A place to park and a hot bite off the wall — the pad fills first.' },
    { id:'seenhighway',   name:'Seen From the Highway', a:'sign',     b:'billboard', seg:{ tourist:1.15 },
      line:'The star twice — once on the board, once over the forecourt. Road-trippers turn in.' },
    { id:'workingweek',   name:'The Working Week',     a:'wifi',      b:'breakfast', seg:{ crew:1.12 },
      line:'Signal and a hot breakfast: crews book the week, not the night.' },
    { id:'backroom',      name:'The Back Room',        a:'laundry',   b:'deepclean', minutes:0.85,
      line:'Washed on site, cleaned with real kit — the morning’s minutes stretch further.' }
  ];
  function activeCombos(g){ return COMBOS.filter(c => hasUpgrade(g, c.a) && hasUpgrade(g, c.b)); }
  // Demand events carry their effects with them; calendar notices (inspections,
  // the competitor) are listed alongside so the whole season reads on one page.
  const CALENDAR = [
    { id:'festival',  from:5,  to:7,  name:'Founders’ Day Festival', kind:'event', all:1.08, seg:{ family:1.35, tourist:1.30 }, note:'The town fills up. Families and Route 66 tourists everywhere.' },
    { id:'fishing',   from:12, to:14, name:'Fishing Tournament',     kind:'event', seg:{ trucker:0.75, family:1.25, tourist:1.20 }, note:'Boats on trailers at dawn. Truckers give the lake roads a miss.' },
    { id:'heat',      from:19, to:21, name:'Heat Wave',              kind:'event', utilities:1.5, amenityPenalty:12, note:'Over 100° for three days. Utilities ×1.5 — and guests judge a weak AC hard.' },
    { id:'roadwork',  from:26, to:29, name:'Highway Roadwork',       kind:'event', seg:{ trucker:0.85 }, noiseRoad:12, note:'One lane, flaggers, dust. Truckers thin out; the road-side rooms hear it.' },
    { id:'inspection1', from:30, to:30, name:'Health Inspection',    kind:'notice', note:'The inspector comes this morning. Last week’s cleanliness decides it — every room, slept in or standing dirty: under 45 earns a $400 fine, 80 or better earns a framed certificate.' },
    { id:'storm',     from:36, to:37, name:'Storm Front',            kind:'event', all:0.68, price:1.25, note:'The highway empties — but the stranded who do stop will pay. Knocks at the desk get likelier.' },
    { id:'competitor', from:43, to:84, name:'The Starling Suites Opens', kind:'notice', note:'A chain hotel opens across the highway. It takes almost nothing from a 4★ house, about an eighth from a middling one — and a tired house under 3.4 stars bleeds a fifth of the road, then more.' },
    { id:'suites-soft', from:36, to:36, name:'The Suites Hang Their Sign', kind:'notice', note:'Across the highway the chain takes its first bookings, quiet-like, a week before the grand opening. Half the pull the opening will have — and a tired house feels it first.' },
    { id:'crew',      from:50, to:52, name:'Tinker Crew Contract',   kind:'event', seg:{ crew:1.60 }, note:'A big contract out at the base. Work crews are looking for rooms all week.' },
    { id:'inspection2', from:60, to:60, name:'Health Inspection',    kind:'notice', note:'The inspector returns this morning. Same rules as night 30.' },
    { id:'homegame',  from:64, to:66, name:'Home-Game Weekend',      kind:'event', all:1.08, seg:{ family:1.45, tourist:1.35 }, note:'The game fills the county. Families and tourists pay weekend prices gladly.' },
    { id:'fair',      from:82, to:84, name:'State Fair Finale',      kind:'event', all:1.12, seg:{ family:1.60, tourist:1.45 }, noiseAll:6, note:'The last big window of the summer. Full, loud, and worth money.' }
  ];
  // Pass C: the summer is dealt, not printed. Summer One is the authored
  // calendar above, word for word. Every summer after, the seven event windows
  // are dealt from a pool of eleven and shifted a night or two either way —
  // the inspections, the Starling Suites and the State Fair keep their dates,
  // because some things a keeper can set a watch by.
  const ROTATING_EVENTS = [
    { id:'festival',  name:'Founders’ Day Festival', kind:'event', all:1.08, seg:{ family:1.35, tourist:1.30 }, note:'The town fills up. Families and Route 66 tourists everywhere.' },
    { id:'fishing',   name:'Fishing Tournament',     kind:'event', seg:{ trucker:0.75, family:1.25, tourist:1.20 }, note:'Boats on trailers at dawn. Truckers give the lake roads a miss.' },
    { id:'heat',      name:'Heat Wave',              kind:'event', utilities:1.5, amenityPenalty:12, note:'Over 100° for three days. Utilities ×1.5 — and guests judge a weak AC hard.' },
    { id:'roadwork',  name:'Highway Roadwork',       kind:'event', seg:{ trucker:0.85 }, noiseRoad:12, note:'One lane, flaggers, dust. Truckers thin out; the road-side rooms hear it.' },
    { id:'storm',     name:'Storm Front',            kind:'event', all:0.68, price:1.25, note:'The highway empties — but the stranded who do stop will pay. Knocks at the desk get likelier.' },
    { id:'crew',      name:'Tinker Crew Contract',   kind:'event', seg:{ crew:1.60 }, note:'A big contract out at the base. Work crews are looking for rooms all week.' },
    { id:'homegame',  name:'Home-Game Weekend',      kind:'event', all:1.08, seg:{ family:1.45, tourist:1.35 }, note:'The game fills the county. Families and tourists pay weekend prices gladly.' },
    { id:'rodeo',     name:'County Rodeo',           kind:'event', seg:{ family:1.30, tourist:1.25, trucker:0.85 }, note:'Boots, hats, and horse trailers in every lot in the county. The town smells of dust and fry oil.' },
    { id:'film',      name:'A Film Crew in Town',    kind:'event', seg:{ crew:1.70, tourist:1.10 }, noiseRoad:8, note:'They are shooting a picture two blocks over and have rented half the town. Generators hum past midnight.' },
    { id:'reunion',   name:'The Alvarez Reunion',    kind:'event', seg:{ family:1.45, longstay:1.15 }, note:'Ninety Alvarezes, three generations, one famous potato salad. They book in clusters and stay up late.' },
    { id:'revival',   name:'Tent Revival Week',      kind:'event', seg:{ tourist:1.15, family:1.15 }, noiseRoad:-6, note:'A tent, a choir, and the quietest week of the summer. The highway itself seems to lower its voice.' }
  ];
  const EVENT_SLOTS = [[5, 7], [12, 14], [19, 21], [26, 29], [36, 37], [50, 52], [64, 66]];
  function buildCalendar(season, seed){
    if (!season || season <= 1) return CALENDAR;
    let state = (((seed >>> 0) * 31) + season * 1013) >>> 0;
    const r = () => { state = (state + 0x6D2B79F5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pool = ROTATING_EVENTS.slice();
    for (let i = pool.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    const dealt = EVENT_SLOTS.map((slot, i) => {
      const shift = Math.floor(r() * 5) - 2;
      let from = slot[0] + shift, to = slot[1] + shift;
      if (from < 3){ to += 3 - from; from = 3; }
      if (to > 80){ from -= to - 80; to = 80; }
      if (from <= 30 && to >= 30) to = 29; // the inspector keeps his morning
      return Object.assign({}, pool[i], { from, to });
    });
    const fixed = CALENDAR.filter(e => e.kind === 'notice' || e.id === 'fair');
    return dealt.concat(fixed).sort((a, b) => a.from - b.from);
  }
  function calOf(g){ return (g && g.calendar) || CALENDAR; }
  function activeEvent(g, night){ const cal = calOf(g); return cal.find(e => e.kind === 'event' && night >= e.from && night <= e.to) || null; }
  function calendarEntry(g, night){
    const cal = calOf(g);
    const exact = cal.find(e => night >= e.from && night <= e.to && e.kind === 'notice' && e.from === night);
    return exact || activeEvent(g, night) || (night >= 43 ? cal.find(e => e.id === 'competitor') : null);
  }
  function nextCalendar(g, night){ return calOf(g).find(e => e.from > night) || null; }
  function seasonArc(night){
    if (night <= 14) return 0.94;
    if (night <= 28) return 1.00;
    if (night <= 56) return 1.10;
    if (night <= 70) return 1.00;
    if (night <= 77) return 0.93;
    return 0.88;
  }
  // ---------- Winter Pass: the second act ----------
  // A summer ends and the keeper may take the same house into winter:
  // seventy nights, a different road, the name and the regulars carried
  // into the cold. Winter is a seasonKind, not a new game — every system
  // the summer built (histories, the crew's hearts, the named book, the
  // desk's moments) reads the kind and answers in its own weather.
  const WINTER_NIGHTS = 70;
  function isWinter(g){ return !!g && g.seasonKind === 'winter'; }
  function seasonNights(g){ return (g && g.nightsTotal) || SEASON_NIGHTS; }
  function winterArc(night){
    if (night <= 7) return 0.92;
    if (night <= 17) return 0.97;
    if (night <= 24) return 1.10; // the holiday road
    if (night <= 32) return 0.86; // the new year lull
    if (night <= 47) return 0.94; // the deep cold
    if (night <= 54) return 1.00;
    if (night <= 63) return 0.96;
    return 1.03; // the light coming back
  }
  function arcOf(g, night){ return isWinter(g) ? winterArc(night) : seasonArc(night); }
  const WINTER_CALENDAR = [
    { id:'suitesdark', from:1, to:1, name:'Across the Highway', kind:'notice', note:'The Starling Suites is dark for the winter — the chains don’t winter on this road. Whatever the cold sends down the highway this season, it sends to you.' },
    { id:'firstcold', from:1, to:3, name:'The First Cold Snap', kind:'event', note:'The cold arrives all at once, the way it does out here. The boiler starts its winter’s work, and the heating bill starts with it.' },
    { id:'firstsnow', from:8, to:10, name:'The First Snow', kind:'event', all:0.78, seg:{ tourist:0.40, family:0.55, trucker:1.20, longstay:1.25 }, price:1.20, note:'Snow on the highway. The road thins to the ones who must travel — and the ones caught out in it pay gladly for a roof. Some of tonight’s leavers won’t be able to leave.' },
    { id:'holidayroad', from:18, to:24, name:'The Holiday Road', kind:'event', all:1.06, seg:{ family:1.35, tourist:1.25, longstay:1.10 }, note:'The holiday week. Families crossing the county to other people’s tables, and every one of them watching the light go by four.' },
    { id:'newyearlull', from:25, to:31, name:'The New Year Lull', kind:'event', all:0.82, note:'The quietest week of the year. The road empties, the till slows, and the house ticks over on whoever the cold sends.' },
    { id:'inspectionW', from:38, to:38, name:'Health Inspection', kind:'notice', note:'The inspector braves the cold this morning. Last week’s cleanliness decides it — every room, slept in or standing dirty: under 45 earns a $400 fine, 80 or better earns a framed certificate.' },
    { id:'bigsnow', from:40, to:42, name:'The Big Snow', kind:'event', all:0.72, seg:{ tourist:0.35, family:0.50, trucker:1.25, longstay:1.30 }, price:1.25, note:'The big one. The highway closes in everything but name — the stranded come in on foot from their cars, and a warm room is worth what you ask for it.' },
    { id:'deepcold', from:33, to:47, name:'The Deep Cold', kind:'event', utilities:1.25, note:'Two weeks the thermometer gives up. The boiler runs day and night, the heating bill doubles down — and pipes are the house’s nightly prayer. An empty room is a cold room, and cold rooms burst.' },
    { id:'pipeline', from:50, to:54, name:'Pipeline Crew Contract', kind:'event', seg:{ crew:1.60 }, note:'A pipeline crew works the winter line out past the base. Mud, frost, and money — they want beds all week.' },
    { id:'thaw', from:55, to:58, name:'The Thaw', kind:'event', all:0.88, seg:{ tourist:1.15 }, note:'The melt comes all at once. Water runs off every roof in the county, the creek rises — and the low room remembers what it is. The heating, at least, gets a rest.' }
  ];
  // The cold, as a number the whole house can read: 0 a mild night,
  // 1 a cold one (the boiler earns its money), 2 the deep cold (the
  // boiler runs all night and the pipes are at risk). Snow windows
  // bite to 2 whatever the week; the thaw rests at 0; and some plain
  // nights bite a level deeper than the calendar says, hash-dealt so
  // the desk can be told in the morning and not after.
  function coldLevel(g, night){
    if (!isWinter(g)) return 0;
    const ev = activeEvent(g, night);
    if (ev && ev.id === 'thaw') return 0;
    if (ev && (ev.id === 'firstsnow' || ev.id === 'bigsnow')) return 2;
    let lvl = (night >= 33 && night <= 47) ? 2 : 1;
    if (lvl === 1 && ticketHash(g, 'coldbite' + night) < 0.18) lvl = 2;
    return lvl;
  }
  function heatPerRoom(level){ return level >= 2 ? 3.2 : level === 1 ? 1.6 : 0; }
  function snowNight(g){ const ev = activeEvent(g, g.night); return isWinter(g) && ((!!ev && (ev.id === 'firstsnow' || ev.id === 'bigsnow')) || weatherFor(g, g.night).id === 'snow'); }
  function winterizeFee(rooms){ return 250 + 10 * (rooms || 16); }

  // ---------- Weather Pass: one sky per night ----------
  // Every night has exactly one weather, DERIVED from the season seed
  // and the night number — never stored, never rolled on the stream —
  // so an old save loads with no migration and deals its weather
  // cleanly, and Tonight Only (dealt off the date seed) gives every
  // keeper the same sky. Five weathers: Clear, Rain, Heat, Storm,
  // Cold Snap; in winter the Cold Snap and the dealt snow both stand
  // in the cold's family, and Snow is its own dealt sky. The calendar's
  // old weather events are ABSORBED, not stacked: a Heat Wave night
  // reads Heat, a Storm Front opens Storm and breaks into Rain, the
  // snow events read Snow, the Deep Cold reads Cold — and the weather
  // owns the effects those events used to carry (their all/seg/price
  // in the pools, the utilities multiplier, the heat's amenity bite),
  // so nothing is ever counted twice. One weather truth per night,
  // read by arrivals, pricing, scoring and settlement alike.
  const WX_POOL = {
    clear: { all:1 },
    rain:  { all:1.08, seg:{ trucker:1.20, longstay:1.12, tourist:0.88, family:0.92 } },
    heat:  { all:1.02, seg:{ tourist:1.14, family:1.10 } },
    storm: { all:0.78, seg:{ trucker:1.12, longstay:1.08, tourist:0.65, family:0.74 } }, // all tuned in-pass from the calendar front's 0.68: dealt storms come oftener than two nights a season, and the halfway standing must stay an honest pace — the suite's builder-pace gate is the measure
    cold:  { all:0.97, seg:{ trucker:1.16, longstay:1.20, tourist:0.65, family:0.78 } },
    snow:  { all:0.78, seg:{ trucker:1.18, longstay:1.24, tourist:0.42, family:0.56 } }
  };
  const WX_PRICE = { clear:1, rain:1.05, heat:0.94, storm:1.25, cold:1.10, snow:1.22 };
  const WX_UTIL  = { clear:1, rain:1, heat:1.35, storm:1, cold:1.2, snow:1.2 }; // tuned in-pass: the old events' 1.5/1.25 were priced for three nights a season; dealt weather comes oftener, so each night bites a little less and the season's total stays honest (the suite's pace gates are the measure)
  const WX_EVENT_WEATHER = { heat:'heat', storm:'storm', firstsnow:'snow', bigsnow:'snow', deepcold:'cold', firstcold:'cold', thaw:'clear' };
  function isWeatherEvent(ev){ return !!ev && Object.prototype.hasOwnProperty.call(WX_EVENT_WEATHER, ev.id); }
  function wxHash(g, night, salt){
    let h = ((g.seed >>> 0) ^ Math.imul(night >>> 0, 7919) ^ Math.imul((g.season || 1) >>> 0, 104729)) >>> 0;
    const s = 'wx:' + salt;
    for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  function wxLabel(g, id){
    if (id === 'snow') return 'Snow';
    if (id === 'cold') return isWinter(g) ? 'Deep Cold' : 'Cold Snap';
    return { clear:'Clear', rain:'Rain', heat:'Heat', storm:'Storm' }[id] || 'Clear';
  }
  function wxDealtOne(g, night, prev){
    // A front that arrived yesterday often stays another night — the
    // stickiness is what makes a forecast worth reading three out.
    if (prev && prev !== 'clear' && wxHash(g, night, 'stick') < 0.30) return prev;
    const r = wxHash(g, night, 'deal');
    if (isWinter(g)){
      if (r < 0.34) return 'clear';
      if (r < 0.62) return 'snow';
      if (r < 0.76) return 'cold';
      if (r < 0.84) return 'rain';
      if (r < 0.94) return 'storm';
      return 'clear';
    }
    if (r < 0.46) return 'clear';
    if (r < 0.66) return 'rain';
    if (r < 0.82) return 'heat';
    if (r < 0.90) return 'storm';
    return 'cold';
  }
  function wxDealt(g, night){
    let prev = null, cur = 'clear';
    for (let n = 1; n <= night; n++){ cur = wxDealtOne(g, n, prev); prev = cur; }
    return cur;
  }
  function weatherFor(g, night){
    night = night || (g && g.night) || 1;
    const ev = activeEvent(g, night);
    let id, eventDriven = false;
    if (ev && WX_EVENT_WEATHER[ev.id]){
      id = WX_EVENT_WEATHER[ev.id]; eventDriven = true;
      if (ev.id === 'storm' && night > ev.from) id = 'rain'; // the front opens as a storm and breaks into rain
    } else id = wxDealt(g, night);
    if (!isWinter(g) && id === 'snow') id = 'cold';
    return { id, label: wxLabel(g, id), night, eventDriven };
  }
  const WX_BLURB = { clear:'the road runs as it runs', rain:'walk-ins likely, pool quiet', heat:'the pool earns its keep, the meter runs hot', storm:'the highway empties — the stranded pay', cold:'the can’t-drive-on crowd, and the boiler’s bill', snow:'the road thins to the ones who must travel' };
  function forecastWeather(g){
    // Tonight and tomorrow are read off the sky itself — certain.
    // The third night is the forecast's honest guess: dealt with a
    // seeded possible error, and the night itself is the truth.
    const out = [];
    for (let d = 0; d < 3; d++){
      const night = g.night + d;
      const actual = weatherFor(g, night);
      if (d < 2){ out.push({ night, id: actual.id, label: actual.label, blurb: WX_BLURB[actual.id], certain: true }); continue; }
      let shown = actual;
      if (wxHash(g, night, 'fcasterr') < 0.25){
        const alts = ['clear', 'rain', 'heat', 'storm', 'cold', 'snow'].filter(x => x !== actual.id && (isWinter(g) || x !== 'snow'));
        const alt = alts[Math.floor(wxHash(g, night, 'fcastalt') * alts.length)];
        shown = { id: alt, label: wxLabel(g, alt) };
      }
      out.push({ night, id: shown.id, label: shown.label, blurb: WX_BLURB[shown.id], certain: false, actualId: actual.id });
    }
    return out;
  }
  // The sign in a storm: on some storm nights the oldest tube gives
  // out and the house stands dark to the road until it is seen to.
  // Hash-dealt, like everything the stream must not know. The keeper
  // can pay the electrician in the morning — $60, daylight work —
  // against a storm the forecast has already named.
  const SIGN_FIX_COST = 60;
  function signDarkTonight(g, night){ night = night || g.night; return weatherFor(g, night).id === 'storm' && wxHash(g, night, 'signdark') < 0.20; }
  function signDarkActive(g){ return signDarkTonight(g, g.night) && g.signFix !== g.night; }
  function fixSign(g){
    if (g.phase !== 'morning') return { error: 'The sign is a morning decision — the electrician works by daylight.' };
    if (weatherFor(g, g.night).id !== 'storm') return { error: 'No storm over tonight — the sign can wait.' };
    if (g.signFix === g.night) return { error: 'The electrician has already been and gone.' };
    if (g.cash < SIGN_FIX_COST) return { error: 'Not enough in the till for the electrician.' };
    g.cash = roundMoney(g.cash - SIGN_FIX_COST);
    g.signFix = g.night;
    return { ok: true, cost: SIGN_FIX_COST };
  }
  function ensureSeason(g){
    // The book itself, before anything inside it (the debug team's catch:
    // a save with no stats object soft-locked the desk, because every
    // backfill assumed the book existed). A numeric string in the till or
    // the night count is coerced here too, before any arithmetic can
    // concatenate it into NaN.
    const cashN = Number(g.cash); if (Number.isFinite(cashN)) g.cash = cashN;
    const nightN = Number(g.night); if (Number.isFinite(nightN)) g.night = Math.max(1, Math.floor(nightN));
    if (!g.stats || typeof g.stats !== 'object') g.stats = { nights:0, revenue:0, guests:0, turnedAway:0, droveOn:0, reviews:0, checkouts:0,
      roomNights:0, possibleRoomNights:0, fullHouses:0, fiveStarReviews:0, oneStarReviews:0, returners:0,
      incidents:0, incidentsHandled:0, certificates:0, bestNightProfit:null, lowestRatingAfter20:null, maxCredit:0, peakCash: Number.isFinite(cashN) ? cashN : 0 };
    if (!Array.isArray(g.upgrades)) g.upgrades = [];
    if (typeof g.credit !== 'number') g.credit = 0;
    if (typeof g.expansions !== 'number') g.expansions = Math.max(0, Math.floor(((Array.isArray(g.rooms) ? g.rooms.length : 8) - 8) / 2));
    if (!Array.isArray(g.cleanLog)) g.cleanLog = [];
    if (g.lastInspection === undefined) g.lastInspection = null;
    if (g.bankLetter === undefined) g.bankLetter = null;
    if (!g.challenges || typeof g.challenges !== 'object') g.challenges = freshChallenges();
    for (const cid of Object.keys(CHALLENGES)) if (!g.challenges[cid]) g.challenges[cid] = { met:false, stays:0, happy:0, done:false };
    if (g.challengeNote === undefined) g.challengeNote = null;
    if (!g.grudges || typeof g.grudges !== 'object') g.grudges = {};
    if (g.ratePremium === undefined) g.ratePremium = null;
    if (g.phone === undefined) g.phone = null;
    if (!Array.isArray(g.blocks)) g.blocks = [];
    if (g.regular === undefined) g.regular = null;
    if (g.regularGone === undefined) g.regularGone = false;
    if (g.regularLine === undefined) g.regularLine = null;
    if (g.position === undefined) g.position = null;
    if (!g.klassStep || typeof g.klassStep !== 'object') g.klassStep = { deluxe: KLASS_STEP.deluxe, suite: KLASS_STEP.suite };
    if (!g.beats || typeof g.beats !== 'object') g.beats = {};
    if (!g.named || typeof g.named !== 'object') g.named = {};
    if (g.namedLines === undefined) g.namedLines = null;
    if (g.histLines === undefined) g.histLines = null;
    for (const r of g.rooms){ // Expansion Pass 1: a room's past — old saves are dealt the fixed pasts by door number, and no earned ones
      if (r.history === undefined) r.history = bornHistory(r.id);
      if (typeof r.glow !== 'number') r.glow = 0;
      if (typeof r.skipStreak !== 'number') r.skipStreak = 0;
      if (typeof r.stale !== 'boolean') r.stale = false;
    }
    if (g.wandaWord === undefined) g.wandaWord = 0;
    if (g.squeeze === undefined) g.squeeze = false;
    if (!g.staff || typeof g.staff !== 'object') g.staff = { hk: null, clerk: null };
    if (g.staff.watch === undefined) g.staff.watch = null;
    if (g.serviceTicket === undefined) g.serviceTicket = null;
    if (g.guide === undefined) g.guide = null;
    if (g.rivalAnswer === undefined) g.rivalAnswer = null;
    if (g.guidePrev === undefined) g.guidePrev = null;
    if (g.guideWord === undefined) g.guideWord = null;
    if (!g.mkt) g.mkt = { focus: {}, ad: 0, pkg: { weekend: false, weekly: false } };
    if (!Array.isArray(g.town)) g.town = [];
    if (!g.segXp) g.segXp = { trucker: { xp: 0 }, family: { xp: 0 }, crew: { xp: 0 }, longstay: { xp: 0 }, tourist: { xp: 0 } };
    if (!g.referrers) g.referrers = {};
    if (!g.forecourt) g.forecourt = {};
    if (!g.shop) g.shop = { stock: 0, price: 6 };
    if (!g.pump) g.pump = { mode: 'match' };
    if (!g.placards && !g.tonight) g.placards = dealPlacards(g);
    if (typeof g.foreEarned !== 'number') g.foreEarned = 0;
    if (typeof g.drewOnce !== 'boolean') g.drewOnce = false;
    if (typeof g.vouchersTonight !== 'boolean') g.vouchersTonight = false;
    for (const r of g.rooms) if (!r.size) r.size = roomSize(r.id);
    if (!g.people || typeof g.people !== 'object') g.people = {};
    for (const who of Object.keys(g.people)) personRec(g, who); // Staff Pass: old saves gain hearts at the settled mark — no history invented, nobody arrives tired or warned
    if (g.crewLines === undefined) g.crewLines = null;
    if (g.moment === undefined) g.moment = null;
    if (!g.momentSeen || typeof g.momentSeen !== 'object') g.momentSeen = {};
    if (!Array.isArray(g.momentFx)) g.momentFx = [];
    if (g.momentLines === undefined) g.momentLines = null;
    if (g.momentWord === undefined) g.momentWord = null;
    if (!g.shifts || typeof g.shifts !== 'object') g.shifts = { hk: 'day', clerk: 'night' };
    if (g.staff.hk === true) g.staff.hk = 'mabel'; else if (g.staff.hk === false) g.staff.hk = null;
    if (g.staff.clerk === true) g.staff.clerk = 'eddie'; else if (g.staff.clerk === false) g.staff.clerk = null;
    if (!g.plant || typeof g.plant !== 'object') g.plant = {};
    for (const pid of ['pool', 'laundry', 'vending'])
      if (Array.isArray(g.upgrades) && g.upgrades.includes(pid) && !g.plant[pid]) g.plant[pid] = { c: 80, broken: false };
    if (typeof g.season !== 'number' || g.season < 1) g.season = 1;
    if (g.seasonKind === undefined) g.seasonKind = 'summer'; // Winter Pass: every save before the cold is a summer save
    if (g.seasonKind === 'winter' && !g.nightsTotal) g.nightsTotal = WINTER_NIGHTS;
    if (g.winterFee === undefined) g.winterFee = null;
    if (typeof g.startCash !== 'number') g.startCash = 4250;
    if (!Array.isArray(g.calendar) || !g.calendar.length) g.calendar = g.seasonKind === 'winter' ? WINTER_CALENDAR.slice() : buildCalendar(g.season, g.seed);
    if (!Array.isArray(g.ledger)) g.ledger = [];
    if (g.standing === undefined) g.standing = null;
    if (typeof g.roadMood !== 'number') g.roadMood = 1;
    if (g.ending === undefined) g.ending = null;
    if (typeof g.handymanTonight !== 'boolean') g.handymanTonight = false;
    const s = g.stats;
    const defs = { guests:0, reviews:0, checkouts:0, roomNights:0, possibleRoomNights:0, fullHouses:0, fiveStarReviews:0, oneStarReviews:0, returners:0,
                   incidents:0, incidentsHandled:0, certificates:0, bestNightProfit:null,
                   lowestRatingAfter20:null, maxCredit:g.credit || 0 };
    for (const k of Object.keys(defs)) if (s[k] === undefined) s[k] = defs[k];
    if (!Array.isArray(g.cashHistory)) g.cashHistory = [g.cash];
    if (!Array.isArray(g.quirkDeck)) g.quirkDeck = [];
    for (const r of g.rooms) if (!r.quirk) r.quirk = drawQuirk(g);
    if (typeof s.peakCash !== 'number') s.peakCash = g.cash;
    for (const r of g.rooms) if (!r.tier) r.tier = 'standard';
    for (const r of g.rooms) if (!r.klass) r.klass = roomKlass(r.id);
    for (const r of g.rooms){ if (!Array.isArray(r.fittings)) r.fittings = []; if (r.finish === undefined) r.finish = null; if (r.tier === 'renovated' && !r.finish) r.finish = 'quiet'; }
    if (!g.staff) g.staff = { hk: false, clerk: false };
    return g;
  }
  function hasUpgrade(g, id){ return Array.isArray(g.upgrades) && g.upgrades.includes(id); }
  function competitorFactor(g, night){
    if (isWinter(g)) return 1; // Winter Pass: the Suites are dark till spring — no drag, no soft opening, no rival
    if (night < 36) return 1;
    // The Suites take almost nothing from a 4★ house, an eighth from a middling
    // one — and a tired house bleeds: below 3.4 the shiny place takes a fifth,
    // below 3.0 a quarter and more. That gradient is the season's real cliff.
    // Pass F6: the drag starts at the soft opening (night 30) at half
    // strength — success gets expensive before the grand opening lands.
    const full = g.rating >= 4 ? 0.96 : g.rating >= 3.4 ? 0.88 : g.rating >= 3.0 ? 0.80 : 0.72;
    if (night < 43) return 1 - (1 - full) * 0.5;
    // Review pass: while the Suites are dark for their renovation
    // (nights 61–70 after the rival answers), there is no drag at all.
    if (g.rivalAnswer && g.rivalAnswer.fired && night >= 61 && night <= 70) return 1;
    return full;
  }
  // ---------- Pass J3: THE HIRING BOOK (Travellers Rest's staff) ----------
  // You don't hire a role any more; you hire a person — a gift, a wage
  // and a pair of hands. (The catches were struck 2026-11-28, at the
  // owner's word: nobody on this book works against the house.)
  // g.staff holds person ids ('mabel'), with
  // the E3 boolean shape migrated by ensureSeason (true = the steady hand).
  const PEOPLE = {
    darlene: { role:'hk', name:'Darlene Voss', wage:24, minutes:190, pron:'she',
      gift:'Thorough — +190 housekeeping minutes a day, the deepest pool on the book.',
      hand:{ deep:-3, standard:-3, quick:-3 },
      handLine:'Her hand: every clean she works reads three points cleaner. Thorough is not a slogan with Darlene.',
      goal:'Saving for a deposit on her sister’s old place out by the lake — a door of her own, eventually.',
      arc1:'Darlene has started leaving the radio off while she works — she is pricing lake houses in her head, and the deposit jar on her dresser is past halfway.',
      arc2:'Darlene made the deposit. The lake place is hers come autumn — she is not leaving, she says; a woman still needs a wage. But she works like someone with a door of her own now.', },
    mabel:   { role:'hk', name:'Mabel Okafor', wage:20, minutes:160, pron:'she',
      gift:'Steady — +160 minutes at the lowest wage on the book, no surprises either way.',
      handLine:'Her hand: none — steady is the whole of it. What lifts her lifts her half as much; what wears her down wears her half as much, too.',
      goal:'Putting a little by for her grandson’s first truck — nothing fancy, just something that starts.',
      arc1:'Mabel showed the desk a photograph of a truck in a yard two counties over. “He doesn’t know,” she said. “That’s the point of a surprise.”',
      arc2:'The truck is bought — a grandson in the next county is driving Mabel’s savings around and waving at every motel he passes. She permits herself one smile about it a day.', },
    rosa:    { role:'hk', name:'Rosa Delgado', wage:22, minutes:175, pron:'she',
      gift:'Fast — +175 minutes a day, a nose behind Darlene for two dollars less a night.',
      hand:{ deep:0, standard:3, quick:3 },
      handLine:'Her hand: a standard or a quick under Rosa reads three points dirtier — she hurries. A deep clean gets her whole attention. And the rush barely tires her: strain builds at half pace on Rosa.',
      goal:'Saving seed money for a tamale cart of her own, come winter — her mother’s recipes, her name painted on the side.',
      arc1:'Rosa has begun timing herself against the clock-tower bell, and winning. The cart money sits in an envelope marked in two languages: NOT FOR ANYTHING ELSE.',
      arc2:'Rosa’s envelope is full. Come winter there will be a cart with her name painted on it — and she has promised the Starlight first taste of everything, forever.', },
    eddie:   { role:'clerk', name:'Eddie Kowalski', wage:16, soften:7, pron:'he',
      gift:'A night owl — a knock he has half-answered lands seven points softer.',
      goal:'Working nights to pay for a correspondence course in bookkeeping — days are for sleeping, and for sums.',
      arc1:'Eddie’s course books have started appearing under the desk, weighted down with the key for Room 12. He is, by his own report, “dangerous with a ledger now.”',
      arc2:'Eddie passed his bookkeeping certificate with marks he read out at the desk twice. He still works the nights — “the course was for the knowing, not the leaving.”', },
    frankie: { role:'clerk', name:'Frankie Boone', wage:19, soften:11, pron:'he',
      gift:'A silver tongue — a knock he has half-answered lands eleven points softer still.',
      goal:'Saving for a ring — there is a girl in the next town, and a plan, and a jeweller who knows him by name.',
      arc1:'Frankie has taken to asking couples at the desk how long, and writing nothing down, and smiling at nothing. The jeweller’s layaway receipt lives in his wallet like a ticket.',
      arc2:'The ring is bought, the question asked, and the answer — the desk is told in confidence — was yes before he had finished asking it. Frankie Boone is to be married in the spring.', },
    wanda:   { role:'clerk', name:'Wanda Pierce', wage:15, soften:5, pron:'she',
      gift:'By the book — a knock she has half-answered lands five points softer, at the lowest wage on the book.',
      goal:'Keeping a promise to her late husband: the mortgage on the little house paid clean before she is sixty.',
      arc1:'Wanda brought in the mortgage statement to show the desk — the figure circled, the date underlined. “He always said we’d burn it in the yard,” she said. “I’m keeping the burning part too.”',
      arc2:'The mortgage is paid. There was a small fire in Wanda’s yard, attended by neighbours, and a statement went up in smoke exactly as promised. She works the desk, she says, because she likes the desk.', },
    hollis:  { role:'watch', name:'Hollis Brandt', wage:17, deter:0.38, eject:true, pron:'he',
      gift:'A presence — trouble at the desk runs 38% rarer, and he can walk a loud party out.',
      goal:'Saving for a used camper — winters in the desert, he says, where the nights are quieter than this one.',
      arc1:'Hollis has a camper brochure folded to one page in his coat. On his rounds he walks past the space behind the office where it would park, measuring it with his eyes.',
      arc2:'The camper stands behind the office now, levelled and hooked up. Hollis sleeps in it between shifts some nights. “Research,” he says.', },
    petra:   { role:'watch', name:'Petra Lindqvist', wage:16, deter:0.20, eject:true, pron:'she',
      gift:'Quiet rounds — the house stays hushed under her: every stay judges the noise four points kinder.',
      goal:'Sending money home to her sister in Gothenburg, and studying for a security licence of her own — properly papered.',
      arc1:'Petra’s phrasebook has been joined by a licence manual, which she reads on the quiet rounds in the light of the ice machine.',
      arc2:'The licence came through — Petra Lindqvist, properly papered, with a stamp she showed the desk exactly once and then put away like money.', },
    doyle:   { role:'watch', name:'Doyle Riggs', wage:21, deter:0.58, eject:true, pron:'he',
      gift:'Ex-cop — trouble at the desk runs 58% rarer, and his ejects are final.',
      goal:'Topping up his boy’s academy fund — a pensioner’s contribution, one night at a time.',
      arc1:'Doyle’s boy sent a photograph from the academy — boots, grin, his father’s jaw. It stands by the register now, where Doyle can see it on the slow hours.',
      arc2:'The boy graduated near the top of his class, and Doyle took the night off to stand at the back and not cry, which he did anyway. The photograph by the register has a second one beside it now.',
      }
  };
  function staffPerson(g, role){
    const v = g.staff && g.staff[role];
    if (!v) return null;
    if (v === true) return PEOPLE[role === 'hk' ? 'mabel' : 'eddie'];
    return PEOPLE[v] || null;
  }
  function hireStaff(g, role, who){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'Hiring happens in the morning.' };
    const p = PEOPLE[who];
    if (!p || p.role !== role) return { error: 'No such person for that job.' };
    if (g.people && g.people[who] && g.people[who].quit) return { error: `${p.name} is done with the Starlight — the book won't offer that name again this summer.` };
    if (!g.staff) g.staff = { hk: null, clerk: null };
    if (g.staff[role]) return { error: `${staffPerson(g, role).name} holds that job — let them go first.` };
    g.staff[role] = who;
    personRec(g, who);
    pushCrewLine(g, `${p.name} has taken the ${role === 'hk' ? 'housekeeping' : role === 'clerk' ? 'night desk' : 'night watch'} job.`);
    return { ok: true, staff: g.staff };
  }
  // ---------- Pass J4: THE ROSTER ----------
  // People learn the place. XP is nights worked (a busy night, six rooms or
  // more in house, teaches double); levels land at 8, 20, 38 and 60 nights.
  // A level is worth +8 minutes and a cleaner clean to a housekeeper, +1
  // softening every other level to a clerk, and +6% wages to either.
  // Shifts: a housekeeper on the evening turn leaves the morning pool and
  // keeps the rooms' dirt down instead; a clerk on morning cover turns
  // rooms early (+20 minutes) and writes the replies (+0.03 of travel) but
  // is home by noon — no softening when the knocks come.
  const LEVEL_XP = [8, 20, 38, 60];
  function personLevel(g, who){
    const xp = (g.people && g.people[who] && g.people[who].xp) || 0;
    let lvl = 1; for (const t of LEVEL_XP) if (xp >= t) lvl++;
    return lvl;
  }
  function wageOf(g, role){
    const p = staffPerson(g, role);
    if (!p) return 0;
    return Math.round(p.wage * (1 + 0.06 * (personLevel(g, g.staff[role]) - 1)));
  }
  // ---------- Staff Pass (designer programme 2): THE CREW AS PEOPLE ----------
  // The book's names were always people; now they keep a heart as well
  // as a level. Mood runs 0–100 and starts settled (72) — the neutral
  // band where the work reads exactly as it always has, so a fresh
  // hire changes nothing until the season works on them. Heavy nights
  // (the housekeeper's minutes near the pool's edge; a near-full house
  // for the night staff) build strain and wear mood down; light nights
  // restore it and clear the strain. At 80 the work gains a little care
  // (−2 dirt on a housekeeper's cleans); at 30 it starts to show (+5
  // dirt, a clerk's softening thins by 2, a watchman's deterrence
  // fades a fifth). At 15 a person asks for a word — the warning is
  // always spoken before the keys ever come back — and one more
  // unrelieved night at the bottom is the last one. A person who quits
  // leaves the book for the summer. Each person also carries a goal;
  // the register tells it in two beats, at twenty nights worked and
  // at sixty, the way it tells a level.
  const MOOD_FRESH = 72, MOOD_GOOD = 80, MOOD_WORN = 30, MOOD_QUIT = 15;
  function personRec(g, who){
    if (!g.people) g.people = {};
    if (!g.people[who]) g.people[who] = { xp: 0 };
    const rec = g.people[who];
    if (typeof rec.mood !== 'number') rec.mood = MOOD_FRESH;
    if (typeof rec.strain !== 'number') rec.strain = 0;
    if (typeof rec.warned !== 'boolean') rec.warned = false;
    if (typeof rec.arc !== 'number') rec.arc = 0;
    return rec;
  }
  function moodOf(g, who){
    const rec = g.people && g.people[who];
    return rec && typeof rec.mood === 'number' ? rec.mood : MOOD_FRESH;
  }
  function moodWord(m){ return m >= MOOD_GOOD ? 'In good heart' : m >= 55 ? 'Steady' : m > MOOD_WORN ? 'Tired' : 'Worn thin'; }
  // The housekeeper's hand in the dirt: her trait and her heart, in one
  // figure, read by the morning's cleans. Evening turn works no cleans.
  function hkDirtAdjust(g, lvlKey){
    const who = g.staff && g.staff.hk;
    if (!who || typeof who !== 'string' || (g.shifts && g.shifts.hk === 'evening')) return 0;
    const p = PEOPLE[who];
    let adj = 0;
    if (p && p.hand) adj += p.hand[lvlKey] || 0;
    const m = moodOf(g, who);
    if (m >= MOOD_GOOD) adj -= 2; else if (m <= MOOD_WORN) adj += 5;
    return adj;
  }
  function settleCrew(g, occ){
    if (!g.staff || !g.people) return;
    const plan = g.lastPlan || { minutesUsed: 0, extraCleaner: false };
    const poolTonight = housekeepingPool(g, !!plan.extraCleaner);
    for (const role of ['hk', 'clerk', 'watch']){
      const who = g.staff[role];
      if (!who || typeof who !== 'string') continue;
      const p = PEOPLE[who]; if (!p) continue;
      const rec = personRec(g, who);
      let heavy = false, light = false;
      if (role === 'hk' && !(g.shifts && g.shifts.hk === 'evening')){
        const share = poolTonight ? plan.minutesUsed / poolTonight : 0;
        heavy = share >= 0.85; light = share <= 0.45;
      } else {
        const occShare = g.rooms.length ? occ / g.rooms.length : 0;
        heavy = occShare >= 0.75; light = occShare <= 0.35;
      }
      const before = rec.mood;
      let delta;
      if (heavy){ delta = -(6 + 2 * Math.floor(rec.strain)); rec.strain = Math.round((rec.strain + (who === 'rosa' ? 0.5 : 1)) * 10) / 10; }
      else if (light){ delta = 7; rec.strain = 0; }
      else delta = 1;
      if (who === 'mabel') delta = Math.round(delta / 2); // steady: the swings land at half strength, both ways
      rec.mood = Math.max(0, Math.min(100, rec.mood + delta));
      if (rec.arc === 0 && rec.xp >= 20){ rec.arc = 1; if (p.arc1) pushCrewLine(g, p.arc1); }
      else if (rec.arc === 1 && rec.xp >= 60){ rec.arc = 2; if (p.arc2) pushCrewLine(g, p.arc2); }
      if (before > MOOD_WORN && rec.mood <= MOOD_WORN)
        pushCrewLine(g, `${p.name} is running on fumes — the tiredness is starting to show in the work.`);
      if (rec.mood <= MOOD_QUIT){
        if (!rec.warned){
          rec.warned = true;
          pushCrewLine(g, `${p.name} has asked for a word, and had it: one more stretch run like this and ${p.pron === 'she' ? 'she’ll' : 'he’ll'} hand in ${p.pron === 'she' ? 'her' : 'his'} keys. Ease the load — lighter mornings, the second cleaner, a quieter house — or start reading the book again.`);
        } else if (!light){
          g.staff[role] = null;
          rec.quit = g.night;
          pushCrewLine(g, `${p.name} has handed in ${p.pron === 'she' ? 'her' : 'his'} keys. ${p.name.split(' ')[0]} is done with the Starlight, and the book will not offer that name again this summer.`);
        }
      } else if (rec.warned && rec.mood > 25){
        rec.warned = false;
        pushCrewLine(g, `${p.name} has taken the word back — the colour has come back into the work, and the keys stay where they are.`);
      }
    }
  }
  function setShift(g, role, shift){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'The roster is set in the morning.' };
    if (role !== 'hk' && role !== 'clerk') return { error: 'No such job.' };
    const ok = role === 'hk' ? ['day', 'evening'] : ['night', 'morning'];
    if (!ok.includes(shift)) return { error: 'No such shift for that job.' };
    if (!g.staff || !g.staff[role]) return { error: 'Nobody holds that job.' };
    if (!g.shifts) g.shifts = { hk: 'day', clerk: 'night' };
    g.shifts[role] = shift;
    return { ok: true, shifts: g.shifts };
  }
  function fireStaff(g, role){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'Letting go happens in the morning.' };
    if (role !== 'hk' && role !== 'clerk' && role !== 'watch') return { error: 'No such job.' };
    if (!g.staff) g.staff = { hk: null, clerk: null, watch: null };
    const gone = staffPerson(g, role);
    g.staff[role] = null;
    if (gone) pushCrewLine(g, `${gone.name} was let go this morning.`);
    return { ok: true, staff: g.staff };
  }
  function housekeepingPool(g, extra){
    const hk = staffPerson(g, 'hk');
    let mins = 0;
    if (hk && !(g.shifts && g.shifts.hk === 'evening')) mins = hk.minutes + (personLevel(g, g.staff.hk) - 1) * 8;
    const clerkCover = g.shifts && g.shifts.clerk === 'morning' && staffPerson(g, 'clerk') ? 20 : 0;
    // Hotel Pass 3: the minutes stop keeping pace with the dirt. The
    // third floor brings fourteen minutes a door, the fourth only
    // seven — a bigger house is more house to keep, and the morning's
    // triage (who gets the deep clean, who gets the quick pass) is the
    // game the top floors add. Measured before it moved: across 64
    // paired seeds the tighter pool changed no ending — the downgrade
    // ladder and the extra-cleaner call absorb it in the bots' hands,
    // which is exactly why the figure is a feel figure, set where a
    // human keeper starts choosing, not where a bot starts failing.
    return BASE_MINUTES + Math.min(8, Math.max(0, g.rooms.length - 16)) * 14 + Math.max(0, g.rooms.length - 24) * 7 + (extra ? EXTRA_MINUTES : 0) + mins + clerkCover;
  }
  // ---------- Pass E3: staff, review replies, weekly-rate deals ----------
  // Kept as the steady hands' shorthand: on = hire the baseline person.
  function setStaff(g, role, on){
    if (role !== 'hk' && role !== 'clerk' && role !== 'watch') return { error: 'No such job.' };
    return on ? hireStaff(g, role, role === 'hk' ? 'mabel' : role === 'clerk' ? 'eddie' : 'hollis') : fireStaff(g, role);
  }
  const REPLIES = {
    gracious: { good: 'Thank you for saying so — and for staying with us. The star will be lit when you pass this way again.',
                mid: 'Thank you for the honest word. We read every one, and the morning crew hears about it.',
                bad: 'You are right to say it plainly, and we are sorry. It has been seen to, and the coffee is on us if you pass again.' },
    funny:    { good: 'Careful — praise like that and the neon will get a swelled head.',
                mid: 'Fair. We are a work in progress with excellent parking.',
                bad: 'We would like to blame the bedspread, but the bedspread has retained a lawyer. Sorry — truly.' },
    firm:     { good: 'Glad the room suited. It was ready because the crew takes pride in it.',
                mid: 'Noted. We keep the place honest and the rate fair, and we will keep at it.',
                bad: 'We have read this twice. The room has been seen to. That is all we will say, and it is true.' }
  };
  function replyMult(tone, stars){
    // Pass H1: the numbers now honour what the morning hint teaches — the
    // right tone moves the road by a tenth, the wrong one costs as much,
    // and the effect rides two nights (full, then half-strength).
    if (stars >= 4) return tone === 'funny' ? 1.12 : tone === 'gracious' ? 1.06 : 0.90;
    if (stars === 3) return tone === 'gracious' ? 1.10 : tone === 'funny' ? 1.04 : 0.95;
    return tone === 'firm' ? 1.12 : tone === 'gracious' ? 1.05 : 0.88;
  }
  function replyToReview(g, idx, tone){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'Replies are written in the morning.' };
    if (!REPLIES[tone]) return { error: 'No such tone.' };
    if (g.reply && g.reply.night === g.night) return { error: 'One reply a morning — the road has read it.' };
    const rep = g.lastReport;
    if (!rep || rep.night !== g.night - 1) return { error: 'No fresh cards to answer.' };
    const co = rep.checkouts[idx];
    if (!co || !co.review) return { error: 'That card has no review on it.' };
    const stars = co.review.stars;
    const bucket = stars >= 4 ? 'good' : stars === 3 ? 'mid' : 'bad';
    let rMult = replyMult(tone, stars);
    if (g.staff && g.staff.clerk && g.shifts && g.shifts.clerk === 'morning') rMult += 0.03; // morning cover writes the replies fresh
    g.reply = { night: g.night, idx, tone, stars, mult: rMult, text: REPLIES[tone][bucket] };
    if (Array.isArray(g.reviewWall)){
      const w = g.reviewWall.find(e => e.night === rep.night && e.name === co.name);
      if (w) w.reply = { tone, text: g.reply.text };
    }
    return { ok: true, reply: g.reply };
  }
  function dealFor(g, segKey, nights, rate, salt){
    if (segKey !== 'crew' && segKey !== 'longstay') return null;
    // The deal roll runs on its own hash stream, never the season's rng —
    // an unanswered offer shouldn't reshuffle the whole summer's luck.
    let h = ((g.seed >>> 0) * 2654435761 + g.night * 40503 + (salt || 0) * 977 + 17) >>> 0;
    const draw = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
    if (draw() < 0.45) return null;
    // Pass H1: deals used to all price at the same flat 80% of the card, so
    // the answer was always the same. Now the spread is honest — a third of
    // offers are fair (88–95%), the middle are standard (78–87%), and the
    // rest are poor (60–74%) with a longer lock-in: a big lump that reads
    // generous until you divide it by the nights. The desk shows tonight's
    // card; judging the offer against it is the player's job again.
    const kind = draw();
    // Pass H5: in the squeeze, the desk's deals run meaner — the fair band
    // thins and the poor band fattens. Word travels among crews, too.
    const squeezed = g.credit >= 6000 || g.cash < 0;
    const fairCut = squeezed ? 0.15 : 0.35, stdCut = squeezed ? 0.55 : 0.75;
    let f, extra = 0;
    if (kind < fairCut) f = 0.88 + draw() * 0.07;
    else if (kind < stdCut) f = 0.78 + draw() * 0.09;
    else { f = 0.60 + draw() * 0.14; extra = 1 + Math.floor(draw() * 2); }
    const ratePer = clamp(Math.round(rate * f / 5) * 5, 30, 200);
    if (ratePer >= rate) return null;
    return { nights: nights + 2 + Math.floor(draw() * 3) + extra, ratePer };
  }
  function answerDeal(g, arrivalId, accept){
    const a = g.queue.find(q => q.id === arrivalId);
    if (!a || !a.deal) return { error: 'No deal on the table.' };
    if (a.dealTaken || a.dealDeclined) return { error: 'That deal is settled.' };
    if (accept) a.dealTaken = true; else a.dealDeclined = true;
    return { ok: true };
  }
  function cleanMinutes(g, levelKey){
    let m = (CLEAN_LEVELS[levelKey] || CLEAN_LEVELS.skip).min;
    if (hasUpgrade(g, 'laundry')) m *= 0.90;
    if (hasUpgrade(g, 'deepclean')) m *= 0.62;
    if (hasUpgrade(g, 'laundry') && hasUpgrade(g, 'deepclean')) m *= 0.85; // The Back Room combo
    return Math.ceil(m);
  }
  function queueCap(g){ return Math.max(12, g.rooms.length + 4); }
  // Pay for something, drawing on the credit line only for what cash can't cover.
  function payWithCredit(g, cost){
    ensureSeason(g);
    if (g.cash >= cost){ g.cash = roundMoney(g.cash - cost); return true; }
    const need = roundMoney(cost - g.cash);
    if (g.credit + need > CREDIT_LIMIT) return false;
    g.credit = roundMoney(g.credit + need);
    g.stats.maxCredit = Math.max(g.stats.maxCredit || 0, g.credit);
    g.cash = 0;
    return true;
  }
  function applyCreditDraw(g){
    ensureSeason(g);
    if (g.cash >= 0) return 0;
    const drawn = Math.min(CREDIT_LIMIT - g.credit, -g.cash);
    if (drawn <= 0) return 0;
    g.credit = roundMoney(g.credit + drawn);
    g.cash = roundMoney(g.cash + drawn);
    g.stats.maxCredit = Math.max(g.stats.maxCredit || 0, g.credit);
    return drawn;
  }
  // Pass J2 — THE PLANT (Hotel Magnate's utilities & maintenance). Machines
  // wear out: every plant item and the three machine upgrades (pool, laundry,
  // vending) carry a condition that decays nightly and can fail outright
  // under 20. A machine's benefit scales with its health — sound 1, tired
  // (15–39) a half, failing or broken nothing. Decay and breakdowns run on
  // their own hash stream, like the deal roll, so the season's rng — and
  // every balance gate measured on it — never moves.
  const PLANT = {
    heater:      { name:'Water heater',     cost:650, svc:70, rep:175, glyph:'flame',
                   blurb:'Hot water in every room, on demand. Amenities +3 while it holds — and a dead heater on a full night is cold showers and long memories.' },
    ice:         { name:'Ice machine',      cost:420, svc:45, rep:110, glyph:'ice',
                   blurb:'A bin by the office that never runs empty. Amenities +2 while it holds.' },
    transformer: { name:'Sign transformer', cost:380, svc:40, rep:95,  glyph:'bolt',
                   blurb:'Clean power for the neon. The star burns steadier and reads further — every pool +4% while it holds.' },
    pool:        { name:'Pool plant',       svc:80, rep:200, glyph:'pool', via:'pool',
                   blurb:'The pump and filter behind the blue. Families look for the pool first in the high weeks — while it runs.' },
    laundry:     { name:'Laundry machines', svc:60, rep:150, glyph:'laundry', via:'laundry',
                   blurb:'The washers and dryers out back. Sheets on site cost 60% less — scaled by how well the machines run.' },
    vending:     { name:'Vending machines', svc:35, rep:85,  glyph:'vending', via:'vending',
                   blurb:'Cold drinks at midnight prices — about $1.60 a room a night, scaled by whether the machine gives or eats.' }
  };
  const PLANT_BROKEN_LINES = {
    heater: 'The water heater gave out in the night — cold showers all round. Repair it in the catalog before it costs you stars.',
    ice: 'The ice machine died in the night — warm drinks and thin patience until it is repaired.',
    transformer: 'The sign transformer blew in the night — the star buzzed, dimmed, and held. It wants repair in the catalog.',
    pool: 'The pool pump seized in the night — the water will turn by the weekend if it is not repaired.',
    laundry: 'A laundry machine threw its belt in the night — sheets by hand until it is repaired.',
    vending: 'The vending machine ate a dollar and gave nothing back, all night. It wants repair.'
  };
  function plantHash(g, id, salt){
    let h = ((g.seed >>> 0) * 2654435761 + g.night * 40503 + salt * 977 + 31) >>> 0;
    for (let i = 0; i < id.length; i++) h = ((h * 1664525 + id.charCodeAt(i) * 1013904223) >>> 0);
    h = (h * 1664525 + 1013904223) >>> 0;
    return h / 4294967296;
  }
  function plantFactor(g, id){
    const p = g.plant && g.plant[id];
    if (!p) return 1;
    if (p.broken) return 0;
    return p.c >= 40 ? 1 : p.c >= 15 ? 0.5 : 0;
  }
  function plantBroken(g, id){ return !!(g.plant && g.plant[id] && g.plant[id].broken); }
  function plantAmenity(g){
    let a = 0;
    if (g.plant && g.plant.heater) a += 3 * plantFactor(g, 'heater');
    if (g.plant && g.plant.ice) a += 2 * plantFactor(g, 'ice');
    return a;
  }
  function buyPlant(g, id){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'The catalog only opens in the morning.' };
    const p = PLANT[id];
    if (!p || !p.cost) return { error: 'Not plant stock.' };
    if (g.plant && g.plant[id]) return { error: 'Already installed.' };
    if (!payWithCredit(g, p.cost)) return { error: 'Not enough cash or credit for that.' };
    if (!g.plant) g.plant = {};
    g.plant[id] = { c: 100, broken: false };
    return { ok: true, item: p };
  }
  function servicePlant(g, id){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'The plant is serviced in the morning.' };
    const p = PLANT[id], cur = g.plant && g.plant[id];
    if (!p || !cur) return { error: 'No such machine.' };
    if (!cur.broken && cur.c >= 100) return { error: 'Sound — nothing to do.' };
    const cost = cur.broken ? p.rep : p.svc;
    if (!payWithCredit(g, cost)) return { error: 'Not enough cash or credit for that.' };
    cur.c = 100; cur.broken = false;
    return { ok: true, cost };
  }
  function settlePlant(g){
    // Nightly wear, settled in resolveNight. Returns the ids that broke.
    const broke = [];
    if (!g.plant) return broke;
    for (const id of Object.keys(g.plant)){
      const p = g.plant[id];
      if (p.broken) continue;
      p.c = clamp(p.c - (2 + Math.floor(plantHash(g, id, 3) * 4)), 0, 100);
      if (p.c < 20 && plantHash(g, id, 7) * 100 < (20 - p.c) * 2){ p.broken = true; p.c = 0; broke.push(id); }
    }
    return broke;
  }
  // Hotel Ideas 4 — THE THREE WAYS TO SPEND: capital as a stance, not a
  // shopping list. Three tracks, three levels each. The Rooms make every
  // judging kinder about the house itself; the Lobby forgives the wait
  // and brings the road in; the Breakfast feeds the segments that eat.
  // A season's money walks one way far, or three ways shallow — not all
  // three to the end. Every level shows on the building.
  const TRACKS = {
    rooms: { name: 'The Rooms', levels: [
      { name: 'Good mattresses, honest lamps', cost: 1400, blurb: 'The rooms feel kept. Condition counts +4 in every judging.' },
      { name: 'Quiet doors, sealed windows', cost: 2200, blurb: 'Kept, and quieter about it. Condition counts +8 in every judging.' },
      { name: 'The deep refresh', cost: 3600, blurb: 'Floors, paint, porcelain. Condition counts +12 — the house feels new in its bones.' } ] },
    lobby: { name: 'The Lobby', levels: [
      { name: 'Lit and swept', cost: 900, blurb: 'A lobby that looks awake. The wait is forgiven +5, and the road sends 4% more parties.' },
      { name: 'Coffee, papers, a chair that invites', cost: 1600, blurb: 'The wait is forgiven +10. The road sends 8% more parties.' },
      { name: 'The porte-cochère glow', cost: 2800, blurb: 'The wait is forgiven +15. The road sends 12% more parties — drive-by trade can see the place is kept.' } ] },
    breakfast: { name: 'The Breakfast', levels: [
      { name: 'The honest urn', cost: 700, blurb: 'Real coffee, early. Amenities +4 for families, tourists and long-stays (+2 for the rest). Runs $0.45 a room a night.' },
      { name: 'Toast and eggs', cost: 1500, blurb: 'A hot counter. Amenities +8 (+4 for the rest). Runs $0.90 a room a night.' },
      { name: 'The full counter', cost: 2600, blurb: 'The breakfast other houses get reviewed about. Amenities +12 (+6 for the rest). Runs $1.35 a room a night.' } ] }
  };
  function trackLvl(g, key){ return (g.tracks && g.tracks[key]) || 0; }
  function buyTrack(g, key){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'The catalog only opens in the morning.' };
    const T = TRACKS[key]; if (!T) return { error: 'No such way.' };
    if (!g.tracks) g.tracks = { rooms: 0, lobby: 0, breakfast: 0 };
    const lvl = g.tracks[key] || 0;
    if (lvl >= 3) return { error: 'That way is walked to its end.' };
    const step = T.levels[lvl];
    if (!payWithCredit(g, step.cost)) return { error: 'Not enough cash or credit for that.' };
    g.tracks[key] = lvl + 1;
    return { ok: true, track: key, level: lvl + 1, step };
  }
  /* ---------- Designer Pass 3: the house's name ----------
   * Around night 20 the road starts calling the house something, and
   * the keeper chooses what. One door opens — that kind comes more
   * often and feels the fit of the place; one door closes — the
   * opposite kind thins and never quite settles. Once a season, and
   * it cannot be unchosen. Distinct from the Three Ways: those are
   * how you spend; this is who you are. */
  const POSITIONS = {
    truckers: { id:'truckers', name:'The Truckers’ Stop', seg:'trucker', closed:'tourist',
      line:'Big rigs at the fence, coffee before dawn, no questions at the desk.',
      opens:'Truckers come about a seventh more often, and judge the fit kindly — this is their house.',
      closes:'Route 66 tourists thin out, and never quite settle.' },
    family: { id:'family', name:'The Family Court', seg:'family', closed:'trucker',
      line:'Doors that open on cousins, the court full by ten, quiet after nine.',
      opens:'Families come about a seventh more often, and judge the fit kindly — this is their house.',
      closes:'Truckers thin out, and never quite settle — too many trikes by the rigs.' },
    icon: { id:'icon', name:'The Route 66 Icon', seg:'tourist', closed:'family',
      line:'The sign in every third photograph, the court kept like a postcard.',
      opens:'Tourists come about a seventh more often, and judge the fit kindly — this is their house.',
      closes:'Families thin out, and never quite settle — too much fuss, too many cameras.' },
  };
  function choosePosition(g, id){
    ensureSeason(g);
    if (g.tonight || g.over) return { error: 'Not in a season.' };
    if (g.phase !== 'morning') return { error: 'The name is chosen in the morning.' };
    if (g.night < 20) return { error: 'The road hasn’t made up its mind yet.' };
    if (g.position) return { error: 'The house has its name.' };
    const P = POSITIONS[id]; if (!P) return { error: 'No such name.' };
    g.position = { id, night: g.night };
    return { ok: true, position: P };
  }
  /* ---------- Designer Pass 5: the pressure beats ----------
   * Three times a season the summer stops asking politely. Each beat
   * is telegraphed three nights out, arrives as a morning decision,
   * and runs a bounded window with the keeper's stance written into
   * the pools, the prices and the judging. Unanswered, the cautious
   * stance applies — the season never waits on an unmade decision. */
  const BEATS = {
    war: { id:'war', name:'The Price War', from:15, to:21, telegraph:12, dflt:'hold',
      head:'The Desert Inn has cut its rate to $49 and put it on a billboard two miles out. For seven nights, the whole road is watching what you do.',
      options:[
        { id:'match', name:'Match them', line:'Cap every room at $55, plus its class step — and take the traffic the billboards stir up. The road sends 6% more.' },
        { id:'hold', name:'Hold your nerve', line:'Price as you please. At $75 or under, the road mostly shrugs (5% thinner). Above it, the Inn eats your lunch (18% thinner).' },
        { id:'rise', name:'Rise above it', line:'Fewer come (10% thinner) — but everyone who does respects the house that wouldn’t blink, and judges it 3 points kinder.' } ] },
    closure: { id:'closure', name:'The Road Closure', from:44, to:48, telegraph:41, dflt:'quiet',
      head:'The county closes the highway at the bridge for five nights, starting tonight. Through traffic dies at the barricade — but the bridge crew needs beds, all five nights.',
      options:[
        { id:'crew', name:'Take the crew contract', line:'Six rooms a night at $52, guaranteed, every night of the closure. Boots at 5 a.m. — every other guest hears them (noise judged 5 points harder).' },
        { id:'quiet', name:'Keep the house quiet', line:'No contract. The road goes silent and the road’s traffic thins to a trickle (45% thinner) — a rested house, an empty till.' } ] },
    storm: { id:'storm', name:'The Long Storm', from:68, to:70, telegraph:65, dflt:'ride',
      head:'A storm parks over the county for three nights. The highway empties — except for the stranded, who need exactly what you have.',
      options:[
        { id:'shelter', name:'Open the doors — a shelter', line:'Take the stranded at 40% off. They come in numbers (the road thins only 15% instead of half) and every one remembers it: stays judged 5 points kinder.' },
        { id:'ride', name:'Ride it out', line:'The road empties (traffic halved), but the stranded who do stop pay 30% over the card. They have nowhere else to go.' } ] },
  };
  function beatState(g, id){ if (!g.beats || typeof g.beats !== 'object') g.beats = {}; if (!g.beats[id]) g.beats[id] = { stance: null }; return g.beats[id]; }
  function beatStance(g, id){ const B = BEATS[id]; if (!B) return null; const st = g.beats && g.beats[id] && g.beats[id].stance; return st || B.dflt; }
  function beatActive(g, id){ const B = BEATS[id]; return !!B && !isWinter(g) && !g.tonight && g.night >= B.from && g.night <= B.to; } // Winter Pass: the beats are summer weather; the winter has its own
  function chooseBeat(g, id, stance){
    ensureSeason(g);
    if (isWinter(g)) return { error: 'The winter has its own weather.' };
    if (g.tonight || g.over) return { error: 'Not in a season.' };
    if (g.phase !== 'morning') return { error: 'A stance is taken in the morning.' };
    const B = BEATS[id]; if (!B) return { error: 'No such storm.' };
    if (g.night < B.from) return { error: 'It hasn’t broken yet.' };
    if (g.night > B.to) return { error: 'It has passed.' };
    const st = beatState(g, id);
    if (st.stance) return { error: 'Already answered.' };
    if (!B.options.some(o => o.id === stance)) return { error: 'No such answer.' };
    st.stance = stance;
    if (id === 'closure' && stance === 'crew'){
      if (!Array.isArray(g.blocks)) g.blocks = [];
      for (let n = Math.max(B.from, g.night); n <= B.to; n++) g.blocks.push({ night: n, rooms: 6, rate: 52 });
    }
    return { ok: true, beat: B, stance };
  }
  function purchase(g, id){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'The catalog only opens in the morning.' };
    const u = UPGRADES.find(x => x.id === id);
    if (!u) return { error: 'Not in the catalog.' };
    if (g.upgrades.includes(id)) return { error: 'Already yours.' };
    if (!payWithCredit(g, u.cost)) return { error: 'Not enough cash or credit for that.' };
    g.upgrades.push(id);
    if (PLANT[id] && PLANT[id].via){ if (!g.plant) g.plant = {}; g.plant[id] = { c: 100, broken: false }; }
    if (u.amenity) g.amenities = clamp(g.amenities + u.amenity, 0, 110);
    if (id === 'mattress') for (const r of g.rooms) r.condition = clamp(r.condition + 20, 0, 100);
    const lit = COMBOS.find(c => (c.a === id || c.b === id) && hasUpgrade(g, c.a) && hasUpgrade(g, c.b));
    return { ok: true, item: u, comboLit: lit ? lit.name : null, comboLine: lit ? lit.line : null };
  }
  function purchaseExpansion(g){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'Building only happens in the morning.' };
    const ex = EXPANSIONS[g.expansions];
    if (!ex) return { error: 'The hotel is complete — thirty-two rooms.' };
    if (g.night < ex.unlock) return { error: `The crew can start on night ${ex.unlock}.` };
    if (!payWithCredit(g, ex.cost)) return { error: 'Not enough cash or credit to build.' };
    for (let i = 0; i < ex.rooms; i++){
      g.rooms.push({ id: g.rooms.length + 1, state: 'ready', dirt: ri(g, 0, 6), condition: 90, tier: 'standard', klass: roomKlass(g.rooms.length + 1), finish: null, fittings: [], quirk: drawQuirk(g), guest: null, size: roomSize(g.rooms.length + 1), history: bornHistory(g.rooms.length + 1), glow: 0, skipStreak: 0, stale: false });
    }
    g.expansions++;
    return { ok: true, expansion: ex };
  }
  function roomWork(g, kind, roomId, extra){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'Room work happens in the morning.' };
    const room = g.rooms.find(r => r.id === roomId);
    if (!room) return { error: 'No such room.' };
    if (room.state === 'occupied') return { error: 'There is a guest in that room — work waits for checkout.' };
    if (kind === 'repair'){
      if (room.condition >= 100) return { error: 'That room needs nothing.' };
      if (!payWithCredit(g, 55)) return { error: 'Not enough cash or credit.' };
      room.condition = clamp(room.condition + 25, 0, 100);
      return { ok: true };
    }
    if (kind === 'renovate'){
      if (room.tier === 'renovated') return { error: 'Already renovated.' };
      const finish = FINISHES[extra] ? extra : 'quiet';
      if (!payWithCredit(g, 950)) return { error: 'Not enough cash or credit.' };
      room.condition = 100; room.tier = 'renovated'; room.finish = finish;
      return { ok: true, finish };
    }
    if (kind === 'fitting'){
      const f = FITTINGS[extra];
      if (!f) return { error: 'No such fitting.' };
      if (!Array.isArray(room.fittings)) room.fittings = [];
      if (room.fittings.includes(extra)) return { error: 'Already fitted.' };
      if (room.fittings.length >= 2) return { error: 'Two fittings to a room — the walls are only so big.' };
      if (!payWithCredit(g, f.cost)) return { error: 'Not enough cash or credit.' };
      room.fittings.push(extra);
      return { ok: true };
    }
    return { error: 'Unknown work.' };
  }
  function adjustCredit(g, amount){
    ensureSeason(g);
    if (g.phase !== 'morning' || g.over) return { error: 'The bank envelope only opens in the morning.' };
    if (amount === 'repayAll') amount = -g.credit;
    amount = Math.round(amount);
    if (amount > 0){
      if (g.credit + amount > CREDIT_LIMIT) return { error: 'That is past the $8,000 line.' };
      g.credit = roundMoney(g.credit + amount); g.cash = roundMoney(g.cash + amount);
      g.stats.maxCredit = Math.max(g.stats.maxCredit || 0, g.credit);
    } else if (amount < 0){
      const repay = Math.min(-amount, g.credit);
      if (g.cash < repay) return { error: 'Not enough cash in the till to repay that.' };
      g.credit = roundMoney(g.credit - repay); g.cash = roundMoney(g.cash - repay);
    }
    return { ok: true, credit: g.credit, cash: g.cash };
  }

  function repMult(rating){
    // Below 3 stars the market stops forgiving: conversion falls off a shelf,
    // and the shelf steepens the further you slide (tuned Pass 3, seed 11).
    return rating < 3 ? clamp(0.30 + rating * 0.17, 0.55, 0.81)
                      : clamp(0.84 + (rating - 3) * 0.27, 0.84, 1.38);
  }
  function dowOf(night){ return (4 + night - 1) % 7; } // night 1 = Friday: the season opens on a weekend

  function segmentPool(g, segKey, night){
    const s = SEGMENTS[segKey];
    let f = arcOf(g, night) * competitorFactor(g, night);
    const ev = activeEvent(g, night);
    if (ev && !isWeatherEvent(ev)){
      if (ev.all) f *= ev.all;
      if (ev.seg && ev.seg[segKey]) f *= ev.seg[segKey];
    }
    // Weather Pass: the night's sky bends the road — and a weather
    // event's all/seg is NOT applied above, because the weather owns
    // it now (the Heat Wave's road is the heat's road, counted once).
    { const wxp = WX_POOL[weatherFor(g, night).id];
      if (wxp){ if (wxp.all) f *= wxp.all; if (wxp.seg && wxp.seg[segKey]) f *= wxp.seg[segKey]; } }
    if (hasUpgrade(g, 'website')) f *= 1.08;
    f *= 1 + 0.04 * trackLvl(g, 'lobby'); // Hotel Ideas 4: a lit, kept lobby brings the drive-by trade in
    if (hasUpgrade(g, 'sign')) f *= 1.12;
    if (segKey === 'family' && hasUpgrade(g, 'pool') && arcOf(g, night) >= 1) f *= 1 + 0.22 * plantFactor(g, 'pool');
    if (segKey === 'trucker' && hasUpgrade(g, 'truckpad')) f *= 1.15;
    if (segKey === 'tourist' && hasUpgrade(g, 'truckpad')) f *= 1.06;
    if (segKey === 'family' && hasUpgrade(g, 'pets')) f *= 1.08;
    if (hasUpgrade(g, 'billboard')) f *= 1.10;
    if (g.plant && g.plant.transformer) f *= 1 + 0.04 * plantFactor(g, 'transformer');
    for (const c of activeCombos(g)) if (c.seg && c.seg[segKey]) f *= c.seg[segKey];
    if (g.challenges){
      if (g.challenges.marla && g.challenges.marla.done && (segKey === 'family' || segKey === 'tourist')) f *= 1.06;
      if (g.challenges.june && g.challenges.june.done && segKey === 'tourist') f *= 1.10;
    }
    if (g.reply && g.reply.night === night) f *= g.reply.mult;
    else if (g.reply && g.reply.night === night - 1) f *= Math.sqrt(g.reply.mult); // the word is still travelling, fainter
    if (g.guideWord && night >= g.guideWord.from && night <= g.guideWord.until) f *= g.guideWord.mult; // Pass J8: the guide is being carried this week
    if (g.momentWord && g.momentWord.seg === segKey && night >= g.momentWord.from && night <= g.momentWord.until) f *= g.momentWord.mult; // Moments Pass: a story told at the desk, still travelling that road
    if (g.mkt){
      if (g.mkt.focus[segKey]) f *= 1.25; // Pass J9: a campaign talks to one road at a time
      f *= AD_TIERS[g.mkt.ad || 0].mult;  // Pass J9: the paper, the radio
    }
    // Fix Pass 6 — the long-month sag (the Economist's P5, measured into
    // place after the repricing passes): on nights 57-70 the walk-in
    // road runs a tenth thinner, unless the word is out — an ad tier or
    // any running campaign holds every pool at full strength. The
    // forecast reads segmentPool, so the desk sees the thinner road in
    // its expected arrivals; the marketing card says why, and what
    // counters it. A season decided by night 56 now has to keep
    // earning its ending for two more weeks.
    if (!isWinter(g) && night >= 57 && night <= 70 && !(g.mkt && ((g.mkt.ad || 0) > 0 || Object.values(g.mkt.focus || {}).some(Boolean)))) f *= 0.90;
    if (g.town && g.town.length){ // Pass J10: what you put into the town comes back as traffic
      if (hasTown(g, 'piecase') && (segKey === 'family' || segKey === 'tourist')) f *= 1.06;
      if (hasTown(g, 'garage') && segKey === 'trucker') f *= 1.08;
      if (hasTown(g, 'church') && segKey === 'longstay') f *= 1.10;
      if (hasTown(g, 'drivein') && segKey === 'tourist') f *= 1.12;
    }
    const sl = segLevel(g, segKey); if (sl) f *= 1 + 0.03 * sl; // Pass J11: a road that loves you sends more of its own (3% a level, balanced against the value forgiveness in bookProb/scoreStay — see the J11 tuning note in the suite)
    if (g.position && POSITIONS[g.position.id]){ const P = POSITIONS[g.position.id]; if (segKey === P.seg) f *= 1.15; else if (segKey === P.closed) f *= 0.88; } // Designer Pass 3: the house's name — one door opens, one closes
    if (isWinter(g)){ // Winter Pass: the winter road is a different road — the pleasure traffic stays home, the working road and the long-stays carry the season
      const WF = { tourist: 0.55, family: 0.72, trucker: 1.15, crew: 1.10, longstay: 1.35 };
      if (WF[segKey]) f *= WF[segKey];
    }
    if (!g.tonight){ // Designer Pass 5: the pressure beats bend the road itself
      if (night >= BEATS.war.from && night <= BEATS.war.to){ const st = beatStance(g, 'war'); f *= st === 'match' ? 1.06 : st === 'rise' ? 0.90 : (g.rate <= 75 ? 0.95 : 0.82); }
      if (night >= BEATS.closure.from && night <= BEATS.closure.to){ f *= beatStance(g, 'closure') === 'crew' ? 0.70 : 0.55; }
      if (night >= BEATS.storm.from && night <= BEATS.storm.to){ f *= beatStance(g, 'storm') === 'shelter' ? 0.85 : 0.50; }
    }
    if (segKey === 'tourist' && g.forecourt && g.forecourt.pump && g.pump && g.pump.mode === 'premium') f *= 0.98; // Pass J12: the premium sign is highway talk
    if (segKey === 'trucker' && g.regular && g.regular.kept >= 3) f *= 1.04; // Earl's word at the truck stops
    if (segKey === 'tourist' && g.wandaWord && night >= g.wandaWord && night - g.wandaWord <= 10) f *= 1.05; // Designer Pass 2: Wanda's photographs, still travelling the road
    // The road has moods: some nights the highway is generous, some nights it
    // is not, and no rate card changes that. Rolled once per night (createGame,
    // resolveNight); the forecast reports a hint, never the number.
    if (night === g.night && typeof g.roadMood === 'number') f *= g.roadMood;
    // Weather Pass: a dark sign on a storm night — the road drives
    // past a house it cannot read, unless the electrician was paid.
    if (night === g.night && signDarkActive(g)) f *= 0.82;
    return s.base * s.dow[dowOf(night)] * f;
  }
  function rollRoadMood(g){ return Math.round((0.85 + rnd(g) * 0.35) * 100) / 100; }
  // ---------- Pass J7: THE GROUNDS ----------
  // Prestige is the property as the road reads it: what has been built,
  // how the rooms are kept, whether the plant is sound, and what the
  // stars say. It buys a little pricing room everywhere — the fair price
  // runs up to a tenth kinder — and it is placed, not just totalled: the
  // rooms beside the pool and the breakfast nook judge their amenities
  // gentler, because that is what the guest is actually looking at.
  const PRESTIGE = { pool:6, sign:5, breakfast:4, piewindow:4, solar:4, ac:3, wifi:3, billboard:3,
                     website:2, vending:2, pets:2, truckpad:2, mattress:2, security:2, laundry:1, deepclean:1 };
  function prestigeDetail(g){
    const parts = [];
    let score = 0;
    for (const u of UPGRADES){ if (hasUpgrade(g, u.id) && PRESTIGE[u.id]){ parts.push({ label: u.name.toLowerCase(), pts: PRESTIGE[u.id] }); score += PRESTIGE[u.id]; } }
    const ren = g.rooms.filter(r => r.tier === 'renovated').length;
    if (ren){ const pts = Math.min(16, ren * 2); parts.push({ label: ren === 1 ? 'a renovated room' : `${ren} renovated rooms`, pts }); score += pts; }
    const plush = g.rooms.filter(r => r.finish === 'plush').length;
    if (plush){ const pts = Math.min(8, plush); parts.push({ label: 'plush finishes', pts }); score += pts; }
    const fits = g.rooms.reduce((a, r) => a + (r.fittings || []).length, 0);
    if (fits >= 3){ const pts = Math.min(6, Math.floor(fits / 3)); parts.push({ label: 'the fittings', pts }); score += pts; }
    const plantIds = Object.keys(g.plant || {});
    if (plantIds.length){
      const avg = plantIds.reduce((a, id) => a + (g.plant[id].broken ? 0 : g.plant[id].c), 0) / plantIds.length;
      const pts = Math.round(avg / 25);
      if (pts > 0){ parts.push({ label: 'a sound plant', pts }); score += pts; }
    }
    const starPts = Math.round((g.rating - 3) * 4);
    if (starPts > 0){ parts.push({ label: 'the stars themselves', pts: starPts }); score += starPts; }
    parts.sort((a, b) => b.pts - a.pts);
    return { score: Math.max(0, score), parts };
  }
  function prestige(g){ return prestigeDetail(g).score; }
  function prestigeRefMult(g){ return 1 + Math.min(0.10, prestige(g) * 0.0015); }
  function poolRooms(g){ return [4, 5]; } // Hotel Pass 1: the pool sits before the ground floor's middle doors, however tall the house grows
  // ---------- Pass J8: THE HIGHWAY GUIDE ----------
  // Twice a summer the guide prints its rankings for this stretch of
  // highway: the Starlight against the Starling Suites across the road,
  // the Desert Inn at the county line, and the Palm Court Lodge, fading
  // politely. The player's mark is real — stars, prestige, and how full
  // the court has run. Print high and travellers carry the guide for a
  // week: the road runs thicker.
  function guideHash(g, salt){
    let h = (g.seed >>> 0) ^ 0x9e3779b9;
    const s = String(salt);
    for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i) + (h << 5); h = Math.imul(h, 16777619) >>> 0; }
    return ((h >>> 0) % 1000) / 1000;
  }
  const GUIDE_RIVALS = [
    { name: 'The Starling Suites', line: 'The chain across the highway. Everything new, nothing remembered.' },
    { name: 'The Desert Inn', line: 'At the county line. A fair court, a famous pie case, no hurry in it.' },
    { name: 'The Palm Court Lodge', line: 'Fading politely since the interstate. The regulars are loyal; the paint is not.' }
  ];
  function guideRows(g){
    const occPct = g.stats.possibleRoomNights ? 100 * g.stats.roomNights / g.stats.possibleRoomNights : 0;
    const you = Math.round(g.rating * 18 + prestige(g) * 0.6 + occPct * 0.25);
    const n = g.night;
    const scores = {
      'The Starling Suites': Math.round(84 + Math.max(0, n - 43) * 0.35 + guideHash(g, 'starling') * 4) + ((g.rivalAnswer && g.rivalAnswer.fired) ? 7 : 0),
      'The Desert Inn': Math.round(76 + (guideHash(g, 'desert') - 0.5) * 6),
      'The Palm Court Lodge': Math.round(74 - n * 0.08 + (guideHash(g, 'palm') - 0.5) * 4)
    };
    const rows = [{ name: 'The Starlight Hotel', score: you, you: true,
                    line: you >= 95 ? 'The house everybody talks about at the diner.' : you >= 85 ? 'A kept house with a lit sign — the pick of the independents.' : you >= 75 ? 'Honest rooms, honestly kept. The guide has its eye on it.' : 'A plain house on a loud highway. The guide is waiting to be impressed.' },
                  ...GUIDE_RIVALS.map(r => ({ name: r.name, score: scores[r.name], line: (r.name === 'The Starling Suites' && g.rivalAnswer && g.rivalAnswer.fired) ? 'Reopened brighter — new sign, new carpets. A chain that spent real money answering the Starlight.' : r.line }))];
    rows.sort((a, b) => b.score - a.score);
    const prev = g.guidePrev || [];
    for (const r of rows){
      const was = prev.indexOf(r.name);
      r.move = was >= 0 ? was - rows.indexOf(r) : null;
    }
    return rows;
  }
  // ---------- Pass J9: THE WORD GETS OUT ----------
  // Marketing is a running spend, not a purchase: a campaign per road
  // ($9 a night, that segment's pool ×1.25 while it runs), one standing
  // advert (the county paper, the radio spot), and two packages that
  // reshape the drive-up trade in genQueue. All of it settles nightly.
  const AD_TIERS = [
    { name: 'No advert running', cost: 0, mult: 1 },
    { name: 'The county paper', cost: 9, mult: 1.10 },
    { name: 'The radio spot', cost: 22, mult: 1.20 }
  ];
  function mktCost(g){
    if (!g.mkt) return 0;
    let c = AD_TIERS[g.mkt.ad || 0].cost;
    for (const k in g.mkt.focus) if (g.mkt.focus[k]) c += 9; // Fix Pass 3: $25 → $9 — at $12 the tourist campaign still missed the builder bar (-$456 vs -$300); $9 clears every builder arm
    return c;
  }
  function setFocus(g, seg, on){ if (!g.mkt || !SEGMENTS[seg]) return { error: 'No such road.' }; g.mkt.focus[seg] = !!on; return { ok: true }; }
  function setAdTier(g, i){ if (!g.mkt || !AD_TIERS[i]) return { error: 'No such advert.' }; g.mkt.ad = i; return { ok: true }; }
  function setPackage(g, key, on){ if (!g.mkt || !(key in g.mkt.pkg)) return { error: 'No such package.' }; g.mkt.pkg[key] = !!on; return { ok: true }; }

  // ---------- Pass J10: THE TOWN ----------
  // The motel is not the whole world. Money put into the town — the
  // diner's pie case, the garage's tow rig, the church hall's roof, the
  // drive-in's second screen — comes back as traffic on specific roads,
  // for good. The pie case also unlocks a sellable extra: diner vouchers
  // at the desk, $5 a room over the counter, on nights you choose (the
  // pie window stays dark those nights — your guests are eating out).
  const TOWN = [
    { id:'piecase', name:'The diner — a new pie case', cost:900,  line:'Families and tourists run 6% thicker — folks stop for pie and stay the night. Unlocks diner vouchers at the desk.' },
    { id:'garage',  name:'The garage — a tow rig',     cost:1200, line:'Truckers run 8% thicker, and the garage owes you: a handyman callout is $50, not $80.' },
    { id:'church',  name:'The church hall — a new roof', cost:750, line:'Long-stay traffic runs 10% thicker — retreats, visiting preachers, cousins in for the reunion.' },
    { id:'drivein', name:'The drive-in — a second screen', cost:1500, line:'Tourists run 12% thicker, and families and tourists judge the house 2 kinder — a night at the pictures counts.' }
  ];
  function hasTown(g, id){ return !!g.town && g.town.includes(id); }
  // Reconciliation fix (2026-11-29): the money figures the desk quotes are
  // computed HERE, once — the catalog used to re-type them ($80 on the
  // handyman card while the garage made the charge $50; the mortgage
  // re-typed as literals) and the copies drifted from the charges.
  function handymanCost(g){ return hasTown(g, 'garage') ? 50 : 80; }
  function mortgageOf(g){ return MORTGAGE + Math.max(0, g.rooms.length - 8) * 8; }
  function buyTown(g, id){
    const t = TOWN.find(x => x.id === id);
    if (!t) return { error: 'No such place in town.' };
    if (hasTown(g, id)) return { error: 'Already done — the town remembers.' };
    if (g.cash < t.cost) return { error: 'Not enough in the till.' };
    g.cash = Math.round((g.cash - t.cost) * 100) / 100;
    (g.town = g.town || []).push(id);
    return { ok: true };
  }

  // ---------- Pass J11: WORD OF MOUTH ----------
  // Every road forms its own opinion. Serve a segment well and its
  // standing climbs (12 / 30 / 55 / 90 good turns): the road runs
  // thicker — loyal — and its people notice more — demanding, dirt
  // reads deeper against them. From the first level they also send
  // their own: a referred arrival names the guest who sent them and
  // arrives half-sold (+8 match, carried into the stay).
  const SEG_XP_AT = [12, 30, 55, 90];
  function segLevel(g, seg){
    const x = g.segXp && g.segXp[seg];
    if (!x) return 0;
    let l = 0; for (const at of SEG_XP_AT) if (x.xp >= at) l++;
    return l;
  }

  // ---------- Pass J12: THE FORECOURT ----------
  // A second business on the same concrete. The shop trades on stock
  // and a shelf price you set; the pump trades on a price sign you
  // choose (a cent under brings the road in, premium takes more and
  // the tourists hear about it); the wash is a coin box that earns
  // against a full court. Each keeps its own little P&L in the register.
  const FORE = [
    { id:'shop', name:'The forecourt shop', cost:800,  line:'A counter, a fridge, a shelf of road food. You stock it by the case and set the shelf price; it sells against the night\u2019s occupancy.' },
    { id:'pump', name:'The fuel pump',      cost:1400, line:'One pump on the forecourt. Set the sign: match the highway, a cent under it, or premium — the take follows, and so does the talk.' },
    { id:'wash', name:'The car wash',       cost:950,  line:'A coin-box wash at the forecourt\u2019s edge. Six dollars a car, and a full house washes more cars.' }
  ];
  const SHELF_PRICES = [4, 6, 8, 10];
  const SHELF_TAKE = { 4: 0.9, 6: 0.7, 8: 0.5, 10: 0.32 };
  const PUMP_MODES = { match: { mult: 1, label: 'at the highway price' }, under: { mult: 1.15, label: 'a cent under the highway' }, premium: { mult: 1.30, label: 'at the premium price' } };
  function buyForecourt(g, id){
    ensureSeason(g);
    const t = FORE.find(x => x.id === id);
    if (!t) return { error: 'No such fixture.' };
    if (g.forecourt && g.forecourt[id]) return { error: 'Already standing.' };
    if (g.cash < t.cost) return { error: 'Not enough in the till.' };
    g.cash = Math.round((g.cash - t.cost) * 100) / 100;
    (g.forecourt = g.forecourt || {})[id] = true;
    return { ok: true };
  }
  function buyStock(g, cases){
    ensureSeason(g);
    if (!g.forecourt || !g.forecourt.shop) return { error: 'No shop to stock.' };
    // The order is a whole number of cases or it is nothing (the debug
    // team's catch: a negative order paid the house, and NaN poisoned the
    // till for good).
    const n = Math.floor(Number(cases));
    if (!Number.isFinite(n) || n <= 0) return { error: 'No such order.' };
    const cost = 24 * n;
    if (g.cash < cost) return { error: 'Not enough in the till.' };
    g.cash = Math.round((g.cash - cost) * 100) / 100;
    g.shop.stock += 12 * n;
    return { ok: true };
  }
  function setShelfPrice(g, p){ ensureSeason(g); if (!SHELF_PRICES.includes(p)) return { error: 'No such shelf price.' }; g.shop.price = p; return { ok: true }; }
  function setPumpMode(g, m){ ensureSeason(g); if (!PUMP_MODES[m]) return { error: 'No such sign.' }; g.pump.mode = m; return { ok: true }; }

  // ---------- Pass J13: THE PLACARDS ----------
  // The highway association pins three placards in the office each
  // season — one for the money, one for the house, one for the road —
  // dealt by hash from authored sets. Meet one and it comes down with
  // a bounty in an envelope; they are the genre's level goals, hung
  // on a corkboard by the desk.
  const PLACARDS = [
    { id:'cash8',     fam:'money', name:'Eight Thousand Clear', line:'Hold $8,000 in the till at a night\u2019s settlement.', bounty:300, test:(g) => g.cash >= 8000 },
    { id:'offline',   fam:'money', name:'Off the Line', line:'Draw on the credit line, then pay it back to nothing.', bounty:250, test:(g) => !!g.drewOnce && g.credit === 0 },
    { id:'forepay',   fam:'money', name:'The Forecourt Pays', line:'Take $400 across the forecourt in a season.', bounty:200, test:(g) => (g.foreEarned || 0) >= 400 },
    { id:'bignight',  fam:'money', name:'A Nine-Hundred Night', line:'Settle a single night at $900 or better, all told.', bounty:200, test:(g, ctx) => ctx.revenue >= 900 },
    { id:'stars4',    fam:'house', name:'Four Stars Standing', line:'Hold four stars at a night\u2019s settlement.', bounty:250, test:(g) => g.rating >= 4.0 },
    { id:'gloves',    fam:'house', name:'White Gloves', line:'Five or more checkouts in one night, every one scoring 80 or better.', bounty:300, test:(g, ctx) => ctx.checkouts.length >= 5 && ctx.checkouts.every(c => c.score >= 80) },
    { id:'plantsound',fam:'house', name:'The Plant, Sound', line:'Three or more machines standing, every one at 70 or better.', bounty:200, test:(g) => { const ps = Object.values(g.plant || {}); return ps.length >= 3 && ps.every(p => p.c >= 70); } },
    { id:'doors16',   fam:'house', name:'Thirty-Two Doors', line:'Grow the house to thirty-two doors.', bounty:400, test:(g) => g.rooms.length >= 32 },
    { id:'roadtaken', fam:'road',  name:'A Road Taken', line:'Bring any one road to standing 2.', bounty:250, test:(g) => Object.keys(SEGMENTS).some(s => segLevel(g, s) >= 2) },
    { id:'inguide',   fam:'road',  name:'In the Guide', line:'Stand first or second when the Highway Guide prints.', bounty:300, test:(g) => !!g.guide && g.guide.pos <= 2 },
    { id:'town3',     fam:'road',  name:'The Town Stands With You', line:'Put money into three places in town.', bounty:300, test:(g) => (g.town || []).length >= 3 },
    { id:'fullfri',   fam:'road',  name:'Full Court Friday', line:'Fill every door on a Friday night.', bounty:350, test:(g, ctx) => (g.night - 1) % 7 === 0 && ctx.occ > 0 && ctx.occ === g.rooms.length }
  ];
  function dealPlacards(g){
    const dealt = [];
    for (const fam of ['money', 'house', 'road']){
      const set = PLACARDS.filter(p => p.fam === fam);
      dealt.push(set[Math.floor(ticketHash(g, 'placard-' + fam) * set.length)].id);
    }
    return { dealt, won: {} };
  }

  function bookProb(g, segKey, rate){
    const s = SEGMENTS[segKey];
    let ref = s.ref;
    if (segKey === 'family' && hasUpgrade(g, 'breakfast')) ref += 10;
    if (segKey === 'family' && hasUpgrade(g, 'piewindow')) ref += 5;
    ref *= prestigeRefMult(g); // Pass J7: a kept house is forgiven a little more on the card
    ref *= 1 + 0.03 * segLevel(g, segKey); // Pass J11: a road that loves you forgives the card, too
    // Weather Pass: the fair price reads the sky, not the calendar —
    // the storm's old 1.25 and the snows' premiums live in WX_PRICE
    // now, so a weather event's price is never counted twice. Heat
    // runs the other way: hot guests haggle harder.
    const fair = ref * repMult(g.rating) * (WX_PRICE[weatherFor(g, g.night).id] || 1);
    // Asymmetric: demand falls off much faster above the fair price than it
    // rises below it — guests comparison-shop the premium away instantly.
    const e = rate > fair ? s.elast * 1.7 : s.elast;
    return clamp(Math.pow(fair / rate, e), 0.02, 1);
  }

  function createGame(seed, content, season){
    const seasonNum = (typeof season === 'number' && season > 0) ? Math.floor(season) : 1;
    const g = {
      version: 3, seed: seed >>> 0, rng: seed >>> 0,
      season: seasonNum, seasonKind: 'summer', startCash: 4250, calendar: buildCalendar(seasonNum, seed >>> 0), ledger: [], standing: null,
      night: 1, phase: 'morning', cash: 4250, rating: 3.4,
      rate: 79, ratePremium: null, klassStep: { deluxe: KLASS_STEP.deluxe, suite: KLASS_STEP.suite }, seasonFactor: seasonArc(1), amenities: 60,
      rooms: [], queue: [], processed: 0,
      lastReport: null, lastPlan: null, over: null,
      guestBook: [], reviewWall: [], inquiry: null, incident: null, position: null, beats: {},
      challenges: freshChallenges(), challengeNote: null, grudges: {},
      phone: null, blocks: [],
      credit: 0, upgrades: [], expansions: 0, cleanLog: [],
      lastInspection: null, bankLetter: null, ending: null, handymanTonight: false,
      cashHistory: [4250], quirkDeck: [],
      content: content || null,
      stats: { nights:0, revenue:0, guests:0, turnedAway:0, droveOn:0, reviews:0, checkouts:0,
               roomNights:0, possibleRoomNights:0, fullHouses:0, fiveStarReviews:0, oneStarReviews:0, returners:0,
               incidents:0, incidentsHandled:0, certificates:0, bestNightProfit:null,
               lowestRatingAfter20:null, maxCredit:0, peakCash:4250 }
    };
    const conds = [88, 82, 79, 76, 74, 71, 68, 65, 90, 86, 83, 80, 77, 75, 72, 69];
    for (let i = 0; i < 16; i++){
      g.rooms.push({ id: i + 1, state: 'ready', dirt: ri(g, 0, 6), condition: conds[i], tier: 'standard', klass: roomKlass(i + 1), finish: null, fittings: [], quirk: drawQuirk(g), guest: null, size: roomSize(i + 1), history: bornHistory(i + 1), glow: 0, skipStreak: 0, stale: false });
    }
    g.roadMood = rollRoadMood(g);
    ensureSeason(g); // born complete: every backfilled field (mkt, town, shop…) exists from night 1, not from the first desk-open
    return g;
  }

  function names(g){
    const c = g.content || {};
    return { first: c.firstNames || DEF_FIRST, last: c.lastNames || DEF_LAST };
  }
  function guestName(g){
    const n = names(g);
    return pick(g, n.first) + ' ' + pick(g, n.last);
  }

  // ---------- traits, incidents, inquiries (Pass 3) ----------
  const TRAITS = {
    'light-sleeper': { label: 'Light sleeper', hint: 'Hears everything — end rooms are the quiet ones.' },
    'neat':          { label: 'Neat', hint: 'Will notice the cleaning — or the lack of it.' },
    'road-worn':     { label: 'Road-worn', hint: 'Wants the ice, the coffee, the little things working.' },
    'chatty':        { label: 'Chatty', hint: 'Tells people how it went — likely to leave a review.' },
    'easygoing':     { label: 'Easygoing', hint: 'Hard to ruffle. Forgives a lot.' }
  };
  function rollTrait(g){
    const r = rnd(g);
    if (r < 0.40) return null;
    if (r < 0.52) return 'light-sleeper';
    if (r < 0.64) return 'neat';
    if (r < 0.75) return 'road-worn';
    if (r < 0.85) return 'chatty';
    return 'easygoing';
  }

  // ---------- Pass A: every room has a character, every guest a want ----------
  const QUIRKS = {
    'icebox':       { name:'Icebox AC',         short:'Icebox AC',  ask:'an ice-cold room',              seg:{ family:6 },            trait:{ 'road-worn':14 } },
    'thin-walls':   { name:'Thin walls',        short:'Thin walls', ask:'',                              noise:-12,                   trait:{ 'light-sleeper':-18 } },
    'big-tub':      { name:'The big tub',       short:'Big tub',    ask:'the big tub',                   seg:{ family:14, tourist:8 }, trait:{ 'road-worn':6 } },
    'sagging-bed':  { name:'Sagging bed',       short:'Sagging bed', ask:'',                             seg:{ family:-12, longstay:-12, tourist:-6, trucker:-2 }, trait:{ 'road-worn':-14 } },
    'fresh-paint':  { name:'Fresh paint',       short:'Fresh paint', ask:'',                            seg:{ tourist:-3, family:-3 }, trait:{ neat:-16 } },
    'quiet-back':   { name:'The quiet end', short:'Quiet end', ask:'the quiet room at the end of the hall', noise:10, seg:{ longstay:6 }, trait:{ 'light-sleeper':14 } },
    'highway-view': { name:'Highway view',      short:'Hwy view',   ask:'a view of the highway',         seg:{ tourist:10, trucker:6 }, trait:{ 'light-sleeper':-8 } },
    'cloud-bed':    { name:'Cloud-soft bed',    short:'Soft bed',   ask:'the soft bed',                  seg:{ family:6, longstay:8 }, trait:{ 'road-worn':12 } },
    'big-tv':       { name:'The big TV',        short:'Big TV',     ask:'the big TV',                    seg:{ family:8, tourist:6, crew:6 } },
    'drafty':       { name:'Drafty window',     short:'Drafty',     ask:'',                                                            trait:{ neat:-6, 'road-worn':-4 } }
  };
  const QUIRK_KEYS = Object.keys(QUIRKS);
  function drawQuirk(g){
    if (!Array.isArray(g.quirkDeck) || !g.quirkDeck.length){
      g.quirkDeck = QUIRK_KEYS.slice();
      for (let i = g.quirkDeck.length - 1; i > 0; i--){
        const j = Math.floor(rnd(g) * (i + 1));
        const t = g.quirkDeck[i]; g.quirkDeck[i] = g.quirkDeck[j]; g.quirkDeck[j] = t;
      }
    }
    return g.quirkDeck.pop();
  }
  // ---------- Expansion Pass 1: rooms with histories ----------
  // A quirk is what a room IS; a history is what a room has LIVED. Five
  // doors carry a fixed past, dealt by door number so the house is the
  // same house every season — the low room by the creek, the writer's
  // quiet end, the singer's room, the shower that will not behave, the
  // honeymoon room. The new floors are born with no past at all: a room
  // up there earns one or stays a number. Two pasts are earned in play —
  // a room with a name (two five-star nights out of the same door) and
  // a room gone stale (left standing dirty two mornings running) — and
  // every past is in the judging, where the bars can show it.
  const HISTORIES = {
    'singer':    { name:'The Singer’s Room',         short:'Singer’s',  seg:{ tourist:10, family:6 },
                   story:'A country singer slept here in ’74 and wrote the room into the second verse. The road asks for it by number — tourists most, families too.' },
    'honeymoon': { name:'The Honeymoon Room',        short:'Honeymoon', seg:{ family:10, tourist:6 },
                   story:'Forty years of first nights under the same sign. Couples coming through with the family — and road-trippers with romance in mind — take to it.' },
    'writer':    { name:'The Writer’s Room',         short:'Writer’s',  seg:{ longstay:10 }, noise:5,
                   story:'A novelist wintered here once and asked for the far end of the court, and quiet. It keeps its quiet still — long-stays settle into it.' },
    'flood':     { name:'The Low Room',              short:'Low room',
                   story:'The low door on the court, nearest the creek. In fair weather it is only a room. When the sky turns and the water rises, this is the door it comes under.' },
    'shower':    { name:'The Temperamental Shower',  short:'Temperamental shower',
                   story:'The shower runs scalding, then cold, then scalding, and has outlasted three plumbers. Guests judge the room by it — unless a rainfall shower is fitted, which settles it for good.' },
    'glow':      { name:'A Room With a Name',        short:'Named room',
                   story:'Two five-star nights out of this door. The road talks about it now, and guests judge the fit kinder for the asking.' },
    'stale':     { name:'Gone Stale',                short:'Stale',
                   story:'Left standing dirty too long. The air in it has turned, and a wipedown will not fix it — it wants a real clean, standard or deep.' }
  };
  const HISTORY_BY_ID = { 2:'flood', 3:'writer', 7:'singer', 9:'shower', 12:'honeymoon' };
  function bornHistory(id){ return HISTORY_BY_ID[id] || null; }
  function stormNight(g){ const ev = activeEvent(g, g.night); return (ev && ev.id === 'storm') || (ev && ev.id === 'thaw') || beatActive(g, 'storm') || weatherFor(g, g.night).id === 'storm'; } // Winter Pass: the thaw is the low room's other weather — meltwater comes under the same door. Weather Pass: any storm sky counts, not just the calendar's front
  function pushHistLine(g, line){ if (!Array.isArray(g.histLines)) g.histLines = []; if (g.histLines.length < 4) g.histLines.push(line); }
  function pushCrewLine(g, line){ if (!Array.isArray(g.crewLines)) g.crewLines = []; if (g.crewLines.length < 3) g.crewLines.push(line); }
  // The register speaks when a past decided a card: a penalised factor
  // named the decider on a poor night, or a lifted one carried a great
  // one. Anything less is weather, and the register does not report weather.
  function historyNote(g, room, sc, decider){
    const H = HISTORIES[room.history];
    if (sc.stars <= 2 && decider === 'condition'){
      if (room.history === 'shower' && !(room.fittings || []).includes('shower')) return `Room ${room.id}’s temperamental shower told against it — the card said so, in so many words.`;
      if (room.history === 'flood' && stormNight(g)) return `The low room in a storm — Room ${room.id} judged like a boat. The water decided that card.`;
      if (room.stale) return `Room ${room.id} has gone stale, and the guest could smell it standing in the doorway.`;
    }
    if (sc.stars >= 5 && sc.best === 'match'){
      if (H && H.seg) return `${H.name} carried the night — Room ${room.id}’s past was the best of the stay.`;
      if ((room.glow || 0) >= 2) return `Room ${room.id}’s name carried the night — they got the room the road talks about, and it was.`;
    }
    if (sc.stars >= 5 && sc.best === 'noise' && room.history === 'writer') return `The writer’s room kept its quiet — Room ${room.id}’s past was the best of the stay.`;
    return null;
  }

  // ---------- Pass F2: challenge guests (after Hot Springs Story) ----------
  // Three named guests keep their own appointments with the desk. Each must
  // leave happy — four stars or better — twice; then they put the Starlight
  // somewhere it cannot buy its way into. Their visits are scheduled by the
  // calendar, never by dice, so the road's stream is undisturbed.
  const CHALLENGES = {
    marla: { id:'marla', name:'Marla Quinn', segment:'tourist', trait:'chatty', want:'quiet-back', nights:2, first:9, every:12, goal:2,
      title:'Judges the county rodeo — the circuit trusts her word.',
      wantLine:'Sleeps before dawn rides: the quiet room at the end of the hall, and a clean one.',
      line:'In for the rodeo — she judges at dawn and sleeps like it matters.',
      unlockLine:'In the programme — the Starlight is printed in the rodeo programme.',
      note:'Marla Quinn put the Starlight in the rodeo programme before she left — a line of print, and the road reads it. Families and road-trippers will find you a little easier from here on.' },
    ray: { id:'ray', name:'Ray Delgado', segment:'crew', trait:'road-worn', want:'icebox', nights:3, first:14, every:12, goal:2,
      title:'Runs the Delgado crew — one long job out at the base.',
      wantLine:'His men want the cold rooms and an early night; he judges the place by how they sleep.',
      line:'The crew boss himself, checking the place his men will sleep.',
      unlockLine:'The standing contract — Ray phones on his rhythm: three rooms, three nights, at the contract rate.',
      note:'Ray Delgado shook on it at the desk: his crew books with you first — three rooms, three nights at the contract rate, on a fortnight’s rhythm. The phone will ring on his weeks now.' },
    june: { id:'june', name:'June Calloway', segment:'tourist', trait:'neat', want:'highway-view', nights:2, first:19, every:12, goal:2,
      title:'Writing the new Route 66 guide — the one the gift shops stock.',
      wantLine:'She writes what she sees: a view of the highway, and a room kept honest.',
      line:'A notebook, a camera, and all the time in the world.',
      unlockLine:'In the guidebook — the Starlight gets its paragraph.',
      note:'June Calloway left with her notebook full. The new Route 66 guide will carry the Starlight in print — road-trippers will plan their stop around you from here on.' }
  };
  const CHALLENGE_NAMES = {}; for (const c of Object.values(CHALLENGES)) CHALLENGE_NAMES[c.name] = c.id;
  function freshChallenges(){ const o = {}; for (const id of Object.keys(CHALLENGES)) o[id] = { met:false, stays:0, happy:0, done:false }; return o; }

  // ---------- Pass E1: finishes chosen at renovate, fittings bought per room ----------
  const FINISHES = {
    quiet:  { name:'Quiet finish', short:'Quiet', blurb:'Thick doors, sealed frames. The room runs quiet (+10 noise), and a quiet room troubles its neighbours half as much.' },
    plush:  { name:'Plush finish', short:'Plush', blurb:'Deep carpet, heavy curtains, the good mattress. Guests judge the room 8 kinder, and it wears at half the usual rate.' },
    bright: { name:'Bright finish', short:'Bright', blurb:'Big windows washed, warm lamps, colour on the wall. Families and tourists take to it (+8 match).' }
  };
  const FITTINGS = {
    curtains: { name:'Blackout curtains', short:'Curtains', cost:120, ask:'the blackout curtains', noise:8, trait:{ 'light-sleeper':10 } },
    desk:     { name:'Work desk & lamp', short:'Desk', cost:140, ask:'a room with a desk', seg:{ crew:10, longstay:10 } },
    fridge:   { name:'Mini-fridge', short:'Fridge', cost:160, ask:'a fridge in the room', seg:{ family:8, longstay:6 } },
    shower:   { name:'Rainfall shower', short:'Shower', cost:220, ask:'the rainfall shower', seg:{ tourist:8, family:6 }, trait:{ 'road-worn':8 }, cond:3 }
  };
  const WANT_BY_SEG = {
    family: ['big-tub', 'cloud-bed', 'big-tv'],
    tourist: ['highway-view', 'big-tv', 'big-tub'],
    trucker: ['icebox', 'highway-view'],
    crew: ['big-tv', 'icebox', 'desk'],
    longstay: ['cloud-bed', 'quiet-back']
  };
  function rollWant(g, segKey, trait){
    if (trait === 'light-sleeper'){ const lw = rnd(g); return lw < 0.55 ? 'quiet-back' : (lw < 0.8 ? 'curtains' : null); }
    if (trait === 'road-worn') return rnd(g) < 0.60 ? pick(g, ['cloud-bed', 'icebox', 'shower']) : null;
    if (trait === 'neat' || trait === 'easygoing') return rnd(g) < 0.25 ? pick(g, WANT_BY_SEG[segKey]) : null;
    return rnd(g) < 0.55 ? pick(g, WANT_BY_SEG[segKey]) : null;
  }
  function matchScore(g, room, guest){
    let m = 72;
    const q = QUIRKS[room.quirk];
    if (q){
      if (q.seg && q.seg[guest.segment]) m += q.seg[guest.segment];
      if (q.trait && guest.trait && q.trait[guest.trait]) m += q.trait[guest.trait];
      const ev = activeEvent(g, g.night);
      if (ev && ev.id === 'heat' && room.quirk === 'icebox') m += 8;
    }
    const H = HISTORIES[room.history];
    if (H && H.seg && H.seg[guest.segment]) m += H.seg[guest.segment]; // Expansion Pass 1: the room's past is part of the fit
    if ((room.glow || 0) >= 2) m += 6; // a room with a name — the road asks for it by number
    const fits = room.fittings || [];
    for (const fid of fits){
      const f = FITTINGS[fid];
      if (!f) continue;
      if (f.seg && f.seg[guest.segment]) m += f.seg[guest.segment];
      if (f.trait && guest.trait && f.trait[guest.trait]) m += f.trait[guest.trait];
    }
    if (room.finish === 'bright' && (guest.segment === 'family' || guest.segment === 'tourist')) m += 8;
    if (guest.want && (room.quirk === guest.want || fits.includes(guest.want))) m += 24;
    if (guest.big) m += room.size === 'large' ? 14 : -10; // Pass J6: the size want, honoured or not
    // Hotel Pass 2: the class of the room is part of the match — the
    // road's finer guests seek the upper floors, and the working road
    // would rather have a plain door than a suite to tiptoe in.
    const klass = room.klass || 'standard';
    if (klass === 'deluxe'){ if (guest.segment === 'tourist') m += 6; else if (guest.segment === 'longstay') m += 5; else if (guest.segment === 'family') m += 4; }
    if (klass === 'suite'){ if (guest.segment === 'tourist') m += 10; else if (guest.segment === 'longstay') m += 8; else if (guest.segment === 'family') m += 2; else if (guest.segment === 'trucker') m -= 6; else if (guest.segment === 'crew') m -= 4; }
    if (guest.referred) m += 8; // Pass J11: they arrived half-sold
    return clamp(m, 5, 100);
  }
  function segLine(g, segKey){
    const c = g.content && g.content.segmentLines;
    if (c && c[segKey] && c[segKey].length) return pick(g, c[segKey]);
    return null;
  }
  const INCIDENTS = {
    rattle:   { label: 'The AC is rattling', text: 'Knocked twice already. Says it sounds like a spoon in a garbage disposal.', text2: 'The unit kicks on every twenty minutes like it is clearing its throat.' },
    plumbing: { label: 'The tap won\'t stop dripping', text: 'Counted it instead of sleeping. Got to four hundred.', text2: 'There is a towel in the sink and a rhythm section in the bathroom.' },
    tv:       { label: 'The TV gave up', text: 'Screen went grey right at the good part. He is taking it personally.', text2: 'Remote works. Picture does not. He has tried both, twice, and is done being reasonable.' },
    noise:    { label: 'Noise through the wall', text: 'The room next door is having a better night than she is.', text2: 'A television, a laugh track, and somebody learning the guitar. Through her wall.' },
    petmess:  { label: 'A dog got at the bedspread', text: 'The little dog was lovely. The bedspread was not up to him.', text2: 'Muddy paws, one chewed corner, and a guest who is very sorry in two languages.' }
  };
  const INQUIRY_TEXT = {
    crew: [
      '{name} called from the job site — needs {rooms} rooms for {nights} nights for the crew, if you will do ${rate} a room.',
      '{name} is foreman on the county job. Wants {rooms} rooms, {nights} nights, at ${rate} a room. Cash on Friday, no trouble.'
    ],
    family: [
      '{name} is bringing the family through — {rooms} rooms for {nights} nights at ${rate} a room, if the dates hold.',
      'Reunion weekend for {name}\'s people: {rooms} rooms, {nights} nights, ${rate} a room. Kids, a dog, one guitar.'
    ],
    longstay: [
      '{name} is working the season nearby and wants the one room for {nights} nights straight, at ${rate} a night.',
      '{name} asked about a weekly arrangement — {nights} nights in the same room, ${rate} a night, pays up front.'
    ]
  };
  function buildInquiry(g, seg){
    const s = SEGMENTS[seg];
    let rooms, nights, disc;
    if (seg === 'crew'){ rooms = ri(g, 2, 4); nights = ri(g, 3, 4); disc = 0.82; }
    else if (seg === 'family'){ rooms = Math.min(ri(g, 4, 8), Math.max(4, g.rooms.length - 2)); nights = ri(g, 2, 3); disc = 0.88; } // Hotel Ideas 3: a reunion is a block, not a couple of rooms
    else { rooms = 1; nights = ri(g, 5, 7); disc = 0.78; }
    const ratePer = clamp(Math.round(s.ref * repMult(g.rating) * disc / 5) * 5, 35, 180);
    const name = guestName(g);
    const text = pick(g, INQUIRY_TEXT[seg])
      .replace('{name}', name).replace('{rooms}', rooms).replace('{nights}', nights).replace('{rate}', ratePer);
    return { seg, rooms, nights, ratePer, name, text };
  }
  function genInquiry(g){
    g.inquiry = null;
    // Ray Delgado's standing contract (Pass F2): once the crew boss is won,
    // his call comes on a fortnight's rhythm — three rooms, three nights at
    // the contract rate. It is the one call that never misses its week.
    if (g.challenges && g.challenges.ray && g.challenges.ray.done && g.night >= 33 && (g.night - 33) % 14 === 0){
      const ratePer = clamp(Math.round(g.rate * 0.85 / 5) * 5, 35, 180);
      g.inquiry = { seg: 'crew', rooms: 3, nights: 3, ratePer, name: 'Ray Delgado', contract: true,
        text: `Ray Delgado on the phone — the standing contract. Three rooms, three nights for the crew at $${ratePer} a night, the way you shook on it.` };
      return;
    }
    // During the Tinker contract, the phone mostly rings with crews.
    const ev = activeEvent(g, g.night);
    if (ev && ev.id === 'crew' && rnd(g) < 0.62){ g.inquiry = buildInquiry(g, 'crew'); return; }
    if (rnd(g) >= 0.38) return;
    // Pass D: from night 20, sometimes the phone is a regular — somebody in
    // the guest book, asking for the room they had last time. The book stops
    // being a list and starts being a business: give them their room and the
    // stay starts warm; hand them another and it starts slightly owed.
    if (g.night >= 20 && Array.isArray(g.guestBook) && rnd(g) < 0.30){
      const known = g.guestBook.filter(e => e.lastRoom && e.lastStars >= 3);
      if (known.length){
        const e = pick(g, known);
        const s = SEGMENTS[e.segment];
        const nights = ri(g, 1, 2);
        const ratePer = clamp(Math.round(s.ref * repMult(g.rating) * 0.95 / 5) * 5, 35, 180);
        g.inquiry = { seg: e.segment, rooms: 1, nights, ratePer, name: e.name, regular: true,
          roomWanted: e.lastRoom,
          text: `${e.name} on the phone — stayed with you before, night ${e.lastNight}. Asks for Room ${e.lastRoom} again, ${nights} night${nights > 1 ? 's' : ''}, at $${ratePer} a night. Some guests you take care of.` };
        return;
      }
    }
    const roll = rnd(g);
    const seg = roll < 0.40 ? 'crew' : roll < 0.70 ? 'family' : 'longstay';
    g.inquiry = buildInquiry(g, seg);
  }
  function genIncident(g){
    g.incident = null;
    ensureSeason(g);
    const occRooms = g.rooms.filter(r => r.state === 'occupied');
    // Pass F5: trouble remembers. A knock the desk earned comes before the
    // road's ordinary luck — a trouble ridden out on a guest who has come
    // back, still unfixed, knocks again and says so.
    for (const room of occRooms){
      const guest = room.guest;
      if (guest.returning && g.grudges[guest.name]){
        const kind = g.grudges[guest.name];
        delete g.grudges[guest.name];
        g.incident = { roomId: room.id, kind, resolved: null, variant: 1,
          cause: 'The same trouble as last time — ridden out at this desk, and never fixed. It kept.' };
        g.stats.incidents++;
        return;
      }
    }
    // And a deal stay, into its run, can turn rowdy: the knock lands on the
    // room next door, once a stay, and only if there is a next door to hear it.
    for (const room of occRooms){
      const guest = room.guest;
      if (!guest.dealStay || guest.rowdyDone || guest.nightsLeft >= guest.dealNights) continue;
      const neighbour = occRooms.find(r => Math.abs(r.id - room.id) === 1 && r.guest !== guest);
      if (!neighbour) continue;
      guest.rowdyDone = true;
      if (rnd(g) < 0.5){
        g.incident = { roomId: neighbour.id, kind: 'noise', resolved: null, variant: 1,
          cause: 'Your deal guests, into their stay — this is the room next door, at the desk about it.' };
        g.stats.incidents++;
        return;
      }
    }
    const occ = occRooms.length;
    const ev = activeEvent(g, g.night);
    for (const room of occRooms){
      const guest = room.guest;
      const p = troubleP(g, room, guest, occ, ev);
      if (rnd(g) < p){
        let kind;
        if (guest.trait === 'light-sleeper' && occ >= 5 && rnd(g) < 0.5) kind = 'noise';
        else kind = pick(g, room.condition < 72 ? ['rattle', 'plumbing', 'tv'] : ['rattle', 'plumbing', 'tv', 'noise']);
        if (hasUpgrade(g, 'pets') && rnd(g) < 0.25) kind = 'petmess';
        g.incident = { roomId: room.id, kind, resolved: null, variant: rnd(g) < 0.5 ? 0 : 1 };
        g.stats.incidents++;
        return;
      }
    }
  }
  // One room's chance of a knock tonight. The watchman's presence scales
  // the same roll — deterrence changes the threshold, never the draw count.
  function troubleP(g, room, guest, occ, ev){
    // Cadence pass: the base rate is the house's ordinary luck — at 0.09 a
    // sound, full house knocked every other night, and trouble stopped
    // reading as trouble. 0.05 puts a kept house near one night in three;
    // the worn-room bonuses below still make neglect knock loud.
    let p = 0.05;
    if (room.condition < 72) p += 0.13;
    if (room.condition < 55) p += 0.15;
    if (room.condition < 40) p += 0.15;
    if (guest.trait === 'light-sleeper' && occ >= 5) p += 0.10;
    if (weatherFor(g, g.night).id === 'storm') p *= 1.35; // Weather Pass: any storm night, not just the calendar's front — and counted once, here. 1.35, not the old front's 1.6: dealt storms come oftener than the calendar's two nights, and the cadence is the house's ordinary luck (tuned in-pass against the CAD knock rate)
    if (hasUpgrade(g, 'security')) p *= 0.7;
    if (g.handymanTonight) p *= 0.8;
    const watchP = staffPerson(g, 'watch');
    if (watchP) p *= 1 - Math.min(0.6, ((watchP.deter || 0) + 0.02 * (personLevel(g, g.staff.watch) - 1)) * (moodOf(g, g.staff.watch) <= MOOD_WORN ? 0.8 : 1)); // Staff Pass: a worn-thin watchman's presence fades a fifth
    return p;
  }
  function resolveIncident(g, action, targetRoomId){
    const inc = g.incident;
    if (!inc || inc.resolved) return { error: 'Nothing to see to.' };
    const room = g.rooms.find(r => r.id === inc.roomId);
    if (!room || !room.guest) { g.incident = null; return { error: 'They already left.' }; }
    const guest = room.guest;
    // Pass D: the knock is a decision again. Fixing is the tradesman's answer —
    // real money, a solid but not magical recovery. Moving is the best night
    // you can hand a guest (a fresh room undoes the complaint) but it spends
    // a room you could have sold, so on a full night it does not exist.
    // Comping costs the whole rate and buys something money otherwise can't:
    // a comped guest does not savage you in public (scoreStay floors their
    // stars at 3), which also keeps a regular from striking out in the book.
    // Riding it out stays free, and stays a gamble.
    if (action === 'eject'){
      // Pass J5: the watchman walks the LOUD room out — the knock is a
      // neighbour complaint, so the party next door is the one who leaves.
      // The desk keeps the complainant (recovery 10, the quiet itself) and
      // loses the ejected room for the night: no rate, no review, a dirty
      // room at 55. Under Doyle the road talks — tomorrow's pools run thin.
      if (inc.kind !== 'noise') return { error: 'The watchman handles people, not plumbing.' };
      const watchP = staffPerson(g, 'watch');
      if (!watchP) return { error: 'Nobody on watch to walk them out.' };
      if (!watchP.eject) return { error: `${watchP.name} won’t lay a hand — you’ll have to handle this one yourself.` };
      const loud = g.rooms.filter(r => Math.abs(r.id - room.id) === 1 && r.state === 'occupied' && r.guest)
        .sort((a, b) => (b.guest.dealStay ? 1 : 0) - (a.guest.dealStay ? 1 : 0))[0];
      if (!loud) return { error: 'Nobody next door to walk out — that noise is a television, not a party.' };
      loud.guest = null; loud.state = 'dirty'; loud.dirt = 55;
      guest.recovery = 10;
    }
    else if (action === 'fix'){ g.cash = Math.round((g.cash - 45) * 100) / 100; guest.recovery = 12; } // Fix Pass 4: $28 → $45 — a dearer fix is what a watchman's deterrence is worth
    else if (action === 'comp'){ g.cash = Math.round((g.cash - guest.ratePaid) * 100) / 100; guest.recovery = 12; guest.compProtected = true; }
    else if (action === 'ride'){ guest.recovery = -14; }
    else if (action === 'move'){
      const target = g.rooms.find(r => r.id === targetRoomId);
      if (!target || target.state !== 'ready') return { error: 'No ready room to move them to.' };
      guest.recovery = 18; guest.dirtAtCheckIn = target.dirt;
      target.state = 'occupied'; target.guest = guest;
      room.state = 'dirty'; room.dirt = Math.max(room.dirt, 30); room.guest = null;
    }
    else return { error: 'Unknown response.' };
    const clerkP = staffPerson(g, 'clerk');
    if (clerkP && guest.recovery > 0 && !(g.shifts && g.shifts.clerk === 'morning'))
      guest.recovery += (clerkP.soften || 4) + Math.floor((personLevel(g, g.staff.clerk) - 1) / 2)
        - (moodOf(g, g.staff.clerk) <= MOOD_WORN ? 2 : 0); // Staff Pass: a worn-thin clerk's softening thins with them
    inc.resolved = action;
    ensureSeason(g); g.stats.incidentsHandled++;
    // Pass F5: a trouble ridden out is remembered by name; a trouble seen
    // to — by any road — is forgiven.
    if (action === 'ride') g.grudges[guest.name] = inc.kind;
    else if (g.grudges[guest.name] === inc.kind) delete g.grudges[guest.name];
    return { ok: true };
  }

  // The morning forecast. The keeper hears the road, not the spreadsheet:
  // segmentPool tonight carries the night's road mood, so the honest forecast
  // divides the mood back out and quotes a RANGE around the ordinary road,
  // with a hint about tonight's mood — busy, quiet, or nothing to write home
  // about. Pricing into that uncertainty is the rate decision now.
  function forecast(g, rate){
    const mood = (typeof g.roadMood === 'number' && g.roadMood > 0) ? g.roadMood : 1;
    const bySeg = {}; let total = 0;
    for (const k of SEG_KEYS){
      const e = segmentPool(g, k, g.night) * bookProb(g, k, rate) / mood;
      bySeg[k] = e; total += e;
    }
    const free = g.rooms.filter(r => r.state === 'ready').length;
    const occupied = g.rooms.filter(r => r.state === 'occupied').length;
    const moodHint = mood >= 1.08 ? 'busy' : mood <= 0.93 ? 'quiet' : 'ordinary';
    return { total, bySeg, free, occupied, arc: arcOf(g, g.night),
             lo: Math.max(0, Math.floor(total * 0.72)), hi: Math.ceil(total * 1.38),
             moodHint, mood,
             event: activeEvent(g, g.night), competitor: competitorFactor(g, g.night) };
  }

  // Apply the morning plan: rate + cleaning choices + optional extra cleaner.
  // Returns {ok} or {error}.
  function planDay(g, plan){
    ensureSeason(g);
    // The day is planned once, in the morning (the debug team's catch: a
    // second planning quietly re-dealt the queue and threw the desk's work
    // away, and a finished season could be planned into a night 85).
    if (g.over) return { error: 'The season is over.' };
    if (g.phase !== 'morning') return { error: 'The day is already planned.' };
    g.mktTonight = [];
    g.bookAccepted = Math.max(0, Math.min(bookRequests(g), (plan && plan.book) | 0)); // the book: promises made this morning
    const pool = housekeepingPool(g, !!plan.extraCleaner);
    let used = 0;
    for (const room of g.rooms){
      if (room.state !== 'dirty') continue;
      used += cleanMinutes(g, plan.cleans[room.id] || 'skip');
    }
    // Pass J6: mid-stay services spend the same minutes — a towel run and a
    // tidy for a guest in house, 20 minutes a room, once a stay.
    const services = Array.isArray(plan.services) ? plan.services : [];
    for (const rid of services){
      const r = g.rooms.find(x => x.id === rid);
      if (r && r.state === 'occupied' && r.guest && !r.guest.serviced) used += 20;
    }
    if (used > pool) return { error: 'Not enough housekeeping minutes for that plan.' };
    for (const room of g.rooms){
      if (room.state !== 'dirty') continue;
      const lvlKey = plan.cleans[room.id] || 'skip';
      const lvl = CLEAN_LEVELS[lvlKey] || CLEAN_LEVELS.skip;
      if (lvl.dirt !== null){ room.dirt = lvl.dirt; room.state = 'ready';
        if (staffPerson(g, 'hk') && !(g.shifts && g.shifts.hk === 'evening')){ const hkLvl = personLevel(g, g.staff.hk); if (hkLvl > 1) room.dirt = Math.max(0, room.dirt - (hkLvl - 1) * 2); }
        // Staff Pass: the hand that worked the room is in the dirt it
        // leaves — Darlene's thoroughness, Rosa's hurry, and whatever
        // heart the season has left in whoever holds the job.
        if (staffPerson(g, 'hk')){ const adj = hkDirtAdjust(g, lvlKey); if (adj) room.dirt = Math.max(0, room.dirt + adj); }
        // Expansion Pass 1: a cleaned room's neglect is forgiven — but
        // a stale room is only scoured by a real clean. A quick wipe
        // leaves the air turned, the way it leaves everything else.
        room.skipStreak = 0;
        if (room.stale && lvlKey !== 'quick'){ room.stale = false; pushHistLine(g, `Room ${room.id} got a proper clean this morning — the staleness is scoured out of it.`); }
      } else {
        // Expansion Pass 1: left standing again. Two mornings of it
        // and the room has a past it did not ask for.
        room.skipStreak = (room.skipStreak || 0) + 1;
        if (room.skipStreak >= 2 && !room.stale){ room.stale = true; pushHistLine(g, `Room ${room.id} has stood uncleaned two mornings running — it has gone stale, and guests will judge it until it gets a real clean.`); }
      }
    }
    // Fix Pass 4: a room left standing dirty is part of the week's
    // cleanliness too. Check-ins alone could never average under 68 — the
    // quick clean is the worst a sold room can carry — so the inspector's
    // fine was dead code in real play. A house that lets rooms stand
    // dirty now hears about it, at the dirt those rooms actually carry.
    for (const room of g.rooms)
      if (room.state === 'dirty') g.cleanLog.push({ night: g.night, clean: 100 - room.dirt });
    // An unreadable rate keeps the card already standing (the debug team's
    // catch: a NaN rate was accepted and dealt an empty night).
    if (Number.isFinite(plan.rate)) g.rate = clamp(Math.round(plan.rate), 35, 180);
    // Designer Pass 4: the morning can also move the class steps —
    // each class priced on its own, from the card to $90 over it.
    if (plan.klassStep && typeof plan.klassStep === 'object'){
      if (!g.klassStep || typeof g.klassStep !== 'object') g.klassStep = { deluxe: KLASS_STEP.deluxe, suite: KLASS_STEP.suite };
      for (const k of ['deluxe', 'suite']) if (Number.isFinite(plan.klassStep[k])) g.klassStep[k] = clamp(Math.round(plan.klassStep[k]), 0, 90);
    }
    // Pass F3: the premium card. It exists only while a renovated room does;
    // the first morning it can be set, it opens at the standard card + $25.
    if (g.rooms.some(r => r.tier === 'renovated')){
      if (plan.premiumRate != null && Number.isFinite(plan.premiumRate)) g.ratePremium = clamp(Math.round(plan.premiumRate), 35, 220);
      else if (g.ratePremium == null) g.ratePremium = clamp(g.rate + 25, 35, 220);
    } else g.ratePremium = null;
    // A promise made at the desk comes due (Pass P1): a block booked by
    // phone fills its rooms out of the morning's ready stock, before the
    // evening's line forms. The keeper cleans for them like anyone.
    if (Array.isArray(g.blocks) && g.blocks.length){
      const due = g.blocks.filter(b => b.night === g.night);
      if (due.length){
        g.blocks = g.blocks.filter(b => b.night !== g.night);
        for (const b of due){
          let left = b.rooms, filled = 0;
          for (const room of g.rooms){
            if (!left) break;
            if (room.state !== 'ready') continue;
            room.state = 'occupied';
            room.guest = { name: guestName(g), segment: 'crew', nightsLeft: 1, ratePaid: b.rate,
              dirtAtCheckIn: room.dirt, waitScore: 95, trait: null, returning: false, visits: 1,
              recovery: 0, challenge: null, dealStay: false, dealNights: 0, rowdyDone: false, phoneBlock: true };
            left--; filled++; g.stats.guests++;
          }
          if (filled) g.blockFilled = { rooms: filled, rate: b.rate };
        }
      }
    }
    g.droveOn = 0;
    g.handymanTonight = !!plan.handyman;
    g.vouchersTonight = !!plan.vouchers; // Pass J10: diner vouchers at the desk tonight
    for (const rid of services){
      const r = g.rooms.find(x => x.id === rid);
      if (r && r.state === 'occupied' && r.guest && !r.guest.serviced) r.guest.serviced = true;
    }
    g.lastPlan = { minutesUsed: used, extraCleaner: !!plan.extraCleaner, handyman: !!plan.handyman };
    g.phase = 'arrivals';
    genQueue(g);
    // A block inquiry accepted this morning joins the line as guaranteed guests.
    if (plan.inquiryDecision === 'accept' && g.inquiry){
      const inq = g.inquiry;
      // Hotel Ideas 3 — A PARTY IS ONE GUEST WITH MANY DOORS: a block of
      // three or more rooms travels as a party. It carries a disposition
      // (hash-dealt: some parties are sweet, some are prickly, ±8 on every
      // member's score), its members' scores lean toward the party's own
      // average, and it reviews ONCE — the organizer's verdict, weighted
      // like the whole party in a single pull of the rating.
      if (inq.rooms >= 3){ if (!g.parties) g.parties = {};
        g.parties[inq.name] = { name: inq.name, seg: inq.seg, total: inq.rooms, expected: inq.rooms,
          nights: inq.nights, scores: [], posted: false, disp: Math.round((ticketHash(g, 'groupdisp') - 0.5) * 16) }; }
      for (let i = 0; i < inq.rooms; i++){
        const tr = rollTrait(g);
        g.queue.push({ id: 100 + i, segment: inq.seg, name: i === 0 ? inq.name : guestName(g),
          nights: inq.nights, ratePaid: inq.ratePer, inquiry: true, group: inq.rooms >= 3 ? inq.name : null,
          wantRoom: (i === 0 && inq.regular) ? inq.roomWanted : null,
          trait: tr, want: rollWant(g, inq.seg, tr), line: segLine(g, inq.seg) });
      }
      while (g.queue.length > queueCap(g)){
        const idx = g.queue.map((q, i) => q.inquiry ? -1 : i).filter(i => i >= 0).pop();
        if (idx === undefined) break;
        g.queue.splice(idx, 1);
      }
    }
    g.inquiry = null;
    genIncident(g);
    return { ok: true, minutesUsed: used, pool };
  }

  function bookRequests(g){ // Hotel Ideas 2: how many parties ask the
    // book for tonight — hash-dealt, so the morning can print the number
    // before the desk commits to any of them.
    if (g.tonight) return 0;
    const base = g.rooms.length * (0.25 + ticketHash(g, 'bookwant') * 0.45);
    const mood = g.rating >= 4 ? 1.15 : g.rating < 2.8 ? 0.7 : 1;
    return Math.max(0, Math.min(g.rooms.length, Math.round(base * mood)));
  }
  function genQueue(g){
    g.queue = []; g.processed = 0;
    if (!g.guestBook) g.guestBook = [];
    let id = 1;
    for (const k of SEG_KEYS){
      const expected = segmentPool(g, k, g.night) * bookProb(g, k, g.rate);
      let n = Math.floor(expected) + (rnd(g) < (expected % 1) ? 1 : 0);
      if (rnd(g) < 0.10) n += 1; // a little weather on the highway
      for (let i = 0; i < n; i++){
        const tr = rollTrait(g);
        const nm = guestName(g);
        const stayNights = SEGMENTS[k].stay(g);
        g.queue.push({ id: id++, segment: k, name: nm, nights: stayNights,
          ratePaid: g.rate, trait: tr, want: rollWant(g, k, tr), line: segLine(g, k),
          deal: dealFor(g, k, stayNights, g.rate, id) });
      }
    }
    // Regulars come back: a happy name from the guest book may take a slot.
    const usedNames = new Set();
    for (const a of g.queue){
      if (rnd(g) >= 0.16) continue;
      const pool = g.guestBook.filter(e => e.segment === a.segment && e.lastStars >= 3 && !usedNames.has(e.name) && !CHALLENGE_NAMES[e.name]);
      if (!pool.length) continue;
      const entry = pick(g, pool);
      usedNames.add(entry.name);
      a.name = entry.name; a.returning = true; a.visits = entry.visits + 1;
      if (entry.trait) a.trait = entry.trait;
      // Hotel Ideas 5 — GUESTS WHO REMEMBER: the returner carries the last
      // stay with them — its stars, its night, the room, and what went
      // wrong. The desk card says it plain; the judging remembers it too.
      a.memory = { stars: entry.lastStars, night: entry.lastNight, worst: entry.lastWorst || null, room: entry.lastRoom || null };
      a.lastRoom = entry.lastRoom || null;
    }
    // The unhappy ones come back too — warily, once. A bad stay forgiven
    // is a story; a second one is the end of it (the book marks them
    // burned at checkout and they never take a slot again).
    for (const a of g.queue){
      if (a.returning || a.challenge || a.phone || a.inquiry || a.reserved) continue;
      if (rnd(g) >= 0.10) continue;
      const pool = g.guestBook.filter(e => e.segment === a.segment && e.lastStars <= 2 && !usedNames.has(e.name) && !CHALLENGE_NAMES[e.name]);
      if (!pool.length) continue;
      const entry = pick(g, pool);
      usedNames.add(entry.name);
      a.name = entry.name; a.returning = true; a.wary = true; a.visits = entry.visits + 1;
      if (entry.trait) a.trait = entry.trait;
      a.memory = { stars: entry.lastStars, night: entry.lastNight, worst: entry.lastWorst || null, room: entry.lastRoom || null };
      a.lastRoom = entry.lastRoom || null;
    }
    // And delight travels: a guest on their third visit or later, who
    // left happy, sometimes brings a friend — a second party in the
    // queue tonight, there on their word alone.
    const bringers = g.queue.filter(a => a.returning && !a.wary && (a.visits || 0) >= 3);
    for (const a of bringers){
      if (rnd(g) >= 0.5) continue; // delight travels about half the times it walks in
      if (g.queue.length >= queueCap(g)) break;
      const tr = rollTrait(g);
      g.queue.push({ id: 800 + g.queue.length, segment: a.segment, name: guestName(g), nights: a.nights,
        ratePaid: a.ratePaid, friendOf: a.name, trait: tr, want: rollWant(g, a.segment, tr), line: segLine(g, a.segment) });
    }
    // Some walk-ins name a price (Pass F4): they will take a room at their
    // ask, or meet the desk's one counter — or they drive on. The floor
    // under their ask is theirs to know and the desk's to guess.
    if (g.rate >= 60){
      for (const a of g.queue){
        if (a.deal) continue;
        if (rnd(g) >= 0.22) continue;
        const ask = Math.round(g.rate * (0.62 + rnd(g) * 0.13) / 5) * 5;
        const floor = Math.round(g.rate * (0.78 + rnd(g) * 0.10) / 5) * 5;
        a.haggle = { ask, floor: Math.max(floor, ask + 5) };
      }
    }
    // shuffle the queue so segments interleave
    for (let i = g.queue.length - 1; i > 0; i--){
      const j = Math.floor(rnd(g) * (i + 1));
      const t = g.queue[i]; g.queue[i] = g.queue[j]; g.queue[j] = t;
    }
    if (g.queue.length > queueCap(g)) g.queue.length = queueCap(g);
    // Hotel Ideas 2 — THE BOOK: this morning's accepted reservations are
    // tonight's first obligations, dealt onto the stream like any other
    // arrival — but whether each one SHOWS is hash-dealt: about one in
    // six simply never arrives, and their room goes back to the night.
    // A reservation housed is a guest. A reservation turned away, or
    // still standing when the desk closes, is WALKED — settled tonight
    // at the Suites' price, with a one-star card for the wall.
    g.bookResult = null;
    if (!g.tonight && g.bookAccepted > 0){
      const made = [];
      for (let i = 0; i < g.bookAccepted; i++){
        if (ticketHash(g, 'bookshow' + i) < 0.17) continue; // the no-show
        let tot = 0; for (const k of SEG_KEYS) tot += segmentPool(g, k, g.night);
        let roll = rnd(g) * tot, seg = SEG_KEYS[0];
        for (const k of SEG_KEYS){ roll -= segmentPool(g, k, g.night); if (roll <= 0){ seg = k; break; } }
        const tr = rollTrait(g);
        made.push({ id: 700 + i, segment: seg, name: guestName(g), nights: SEGMENTS[seg].stay(g),
          ratePaid: g.rate, trait: tr, want: rollWant(g, seg, tr), line: segLine(g, seg), deal: null, reserved: true });
      }
      for (let i = made.length - 1; i >= 0; i--) g.queue.unshift(made[i]);
      g.bookResult = { booked: g.bookAccepted, showed: made.length, noShow: g.bookAccepted - made.length };
    }
    // Challenge guests keep their own appointments (Pass F2): they are dealt
    // by the calendar after the shuffle, with no dice rolled, and they stand
    // at the front of the line — they phoned ahead, in their way.
    ensureSeason(g);
    for (const c of Object.values(CHALLENGES)){
      const st = g.challenges[c.id];
      if (!st || st.done) continue;
      if (g.night < c.first || (g.night - c.first) % c.every !== 0) continue;
      st.met = true;
      // They pay the going rate for their kind, not the card: a named guest
      // who phones ahead is not a walk-in to be skimmed, and a rate-gouger
      // earns nothing extra from their loyalty.
      const fairRate = clamp(Math.round(SEGMENTS[c.segment].ref * repMult(g.rating) / 5) * 5, 35, 180);
      g.queue.unshift({ id: 900 + c.first, segment: c.segment, name: c.name, nights: c.nights,
        ratePaid: fairRate, trait: c.trait, want: c.want, line: c.line, deal: null,
        challenge: c.id, returning: st.stays > 0, visits: st.stays + 1 });
    }
    // Hotel Ideas 1 — THE GUIDE INSPECTOR: twice a season the Starlight
    // Guide sends a man to sleep in the house and write it down. He is
    // dealt hash-side, like the ticket, so the stream never knows: an
    // ordinary name, an ordinary segment, one quiet tell on his card.
    // Turn him away and he rebooks the next night, twice — the Guide is
    // patient, not endless. His review pulls the rating with triple
    // weight, and at checkout the morning register names him.
    if (!g.tonight && g.queue.length){
      if (!g.insp){ const hA = ticketHash(g, 'inspA'), hB = ticketHash(g, 'inspB');
        g.insp = { a: { night: 16 + Math.floor(hA * 14), tries: 0, placed: false, done: false, stars: 0 },
                   b: { night: 50 + Math.floor(hB * 16), tries: 0, placed: false, done: false, stars: 0 } }; }
      for (const slot of [g.insp.a, g.insp.b]){
        if (slot.done || slot.placed || g.night < slot.night || slot.tries >= 3) continue;
        const cand = g.queue.filter(a => !a.challenge && !a.inspector);
        if (!cand.length) break;
        const a = cand[Math.floor(ticketHash(g, 'insppick' + slot.night + 'x' + slot.tries) * cand.length)];
        a.inspector = true; slot.tries++;
        a.tell = ['Asked what time breakfast starts, and wrote it down.',
                  'Took a photograph of the lobby. For the album, he said.',
                  'Asked whether the star on the sign means anything.',
                  'Counted the doors along the front, quiet, like a man checking a fence.'][Math.floor(ticketHash(g, 'insptell') * 4)];
        break;
      }
    }
    // Pass P1: some nights, the phone rings at the desk. Dealt here, at
    // the end of the queue's making, so the night's line is already what
    // it is — the call is an offer laid over the evening, never a
    // replacement for it. One call a night, none in the season's first
    // days, and never in Tonight Only, where the night is the whole game.
    g.phone = null;
    if (g.night >= 4 && !g.tonight){
      // Pass H5: in the squeeze the phone rings far more — a motel clawing
      // back from the bank's dearest money takes every call it can get.
      if (rnd(g) < ((g.credit >= 6000 || g.cash < 0) ? 0.8 : 0.34)){
        let kind = pick(g, ['wedding', 'bus', 'scout']);
        if (kind === 'scout' && g.night + 3 > seasonNights(g)) kind = 'wedding';
        if (kind === 'wedding'){
          g.phone = { kind, status: 'ringing', rooms: 3 + Math.floor(rnd(g) * 3),
            rate: Math.round(g.rate * 0.85 / 5) * 5,
            party: pick(g, ['Alvarez', 'Okafor', 'Lindqvist', 'Marsh', 'Petrov', 'Whitfield']) };
        } else if (kind === 'bus'){
          g.phone = { kind, status: 'ringing', count: 4 + Math.floor(rnd(g) * 3) };
        } else {
          g.phone = { kind, status: 'ringing', deposit: 200, night: g.night + 3, rooms: 4,
            rate: Math.round(g.rate * 1.15 / 5) * 5 };
        }
      }
    }
    // Pass J6: size wants ride the hash, not the stream.
    for (const a of g.queue){
      const p = a.segment === 'family' ? 0.35 : a.segment === 'longstay' ? 0.30 : a.segment === 'tourist' ? 0.15 : 0;
      if (p && ticketHash(g, 'big' + a.id) < p) a.big = true;
    }
    // Pass J9: packages reshape the drive-up trade, hash-dealt like the
    // size wants. The Weekend Two-Night (family/tourist, Fri–Sat) trades
    // a tenth off the rate for a guaranteed second night; the Trucker
    // Weekly locks five to seven nights at 85%. Regulars and challenge
    // guests keep their own arrangements.
    if (g.mkt){
      const dow = (g.night - 1) % 7; // night 1 is a Friday: 0 Fri, 1 Sat
      for (const a of g.queue){
        if (a.regular || a.challenge || a.pkg) continue;
        if (g.mkt.pkg.weekend && dow <= 1 && (a.segment === 'family' || a.segment === 'tourist') && ticketHash(g, 'pkgw' + a.id) < 0.6){
          a.nights = Math.max(a.nights, 2);
          a.ratePaid = Math.max(35, Math.round(a.ratePaid * 0.9));
          a.pkg = 'The Weekend Two-Night';
        } else if (g.mkt.pkg.weekly && a.segment === 'trucker' && ticketHash(g, 'pkgt' + a.id) < 0.5){
          a.nights = 5 + Math.floor(ticketHash(g, 'pkgn' + a.id) * 3);
          a.ratePaid = Math.max(35, Math.round(a.ratePaid * 0.85));
          a.pkg = 'The Trucker Weekly';
        }
      }
    }
    // Pass J11: referrals — a road that has taken to the place sends its
    // own. The sender is a real past guest of that road, remembered at
    // settlement for a stay that scored 80 or better.
    if (g.segXp){
      for (const a of g.queue){
        if (a.regular || a.challenge || a.referred) continue;
        const lvl = segLevel(g, a.segment);
        const senders = (g.referrers && g.referrers[a.segment]) || [];
        if (lvl >= 1 && senders.length && ticketHash(g, 'ref' + a.id) < 0.10 + 0.03 * lvl){
          a.referred = senders[Math.floor(ticketHash(g, 'refn' + a.id) * senders.length)];
        }
      }
    }
    // Review pass: marketing attribution. The share of a road's pool the
    // adverts bought is 1 − 1/mult; that share of its arrivals is dealt
    // the channel by hash, the way referrals are dealt — so when the
    // spend brings someone in, the desk and the register can say so.
    if (g.mkt){
      const ad = AD_TIERS[g.mkt.ad || 0];
      for (const a of g.queue){
        if (a.regular || a.challenge || a.phone || a.inquiry) continue;
        const focusOn = !!g.mkt.focus[a.segment];
        const mult = (focusOn ? 1.25 : 1) * (ad ? ad.mult : 1);
        if (mult <= 1) continue;
        if (ticketHash(g, 'mkt' + a.id) < 1 - 1 / mult)
          a.viaMkt = focusOn ? 'campaign:' + a.segment : (g.mkt.ad === 2 ? 'radio' : 'paper');
      }
    }
    // Moments Pass: the returns walk in like anyone — a name the desk
    // made a promise to, dealt onto the line at its making. (Dealt
    // here and not at settlement: a guest has to arrive before the
    // desk can house them. The arrival carries its memory with it —
    // assignRoom folds it into the stay's recovery, and the judging
    // does the rest.)
    if (Array.isArray(g.momentFx) && g.momentFx.length){
      const due = g.momentFx.filter(f => f.kind === 'return' && f.night <= g.night);
      if (due.length){
        g.momentFx = g.momentFx.filter(f => !(f.kind === 'return' && f.night <= g.night));
        due.forEach((f, i) => {
          g.queue.unshift({ id: 960 + i, segment: f.segment, name: f.name, nights: f.nights || 1,
            ratePaid: g.rate, trait: null, want: rollWant(g, f.segment, null), line: f.line || segLine(g, f.segment),
            deal: null, momentReturn: true, returning: true, visits: 2, momentRecovery: f.recovery || 0 });
          if (f.arriveLine) pushMomentLine(g, f.arriveLine);
        });
      }
    }
    // Moments Pass: some evenings, somebody stands at the desk with a
    // story in it. Hash-dealt, like the ticket and the inspector, so
    // the stream never knows; never in the season's first days, never
    // on a pressure beat's nights, never the same story twice in a
    // summer, and never twice close together — a moment every few
    // nights, and no more than that.
    g.moment = null;
    if (!g.tonight && !g.over && g.night >= 6){
      ensureSeason(g);
      const fired = Object.values(g.momentSeen || {});
      const lastFired = fired.length ? Math.max.apply(null, fired) : 0;
      const beatNight = beatActive(g, 'war') || beatActive(g, 'closure') || beatActive(g, 'storm');
      if (!beatNight && g.night - lastFired >= 3 && ticketHash(g, 'moment') < 0.26){
        const fresh = ALL_MOMENTS.filter(m => !(g.momentSeen || {})[m.id] && !!m.winter === isWinter(g)); // Winter Pass: each season is dealt its own deck
        if (fresh.length){
          const def = fresh[Math.floor(ticketHash(g, 'momentpick') * fresh.length)];
          g.moment = { id: def.id, answered: null };
          g.momentSeen[def.id] = g.night;
        }
      }
    }
  }

  // ---------- Pass J6: the room-service ticket ----------
  // A guest in house leaves a supper ticket at the desk some mornings —
  // hash-dealt like everything else that must not touch the stream. Send
  // it up and the night carries the price, the kitchen carries the cost,
  // and the guest remembers it kindly (+8). Let it go and nothing happens,
  // which is also a kind of answer.
  function ticketHash(g, salt){
    let h = (g.seed >>> 0) ^ (g.night * 7919) >>> 0;
    const s = String(salt);
    for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  function genTicket(g){
    g.serviceTicket = null;
    if (g.tonight) return;
    const staying = g.rooms.filter(r => r.state === 'occupied' && r.guest && r.guest.nightsLeft >= 1);
    if (!staying.length) return;
    if (ticketHash(g, 'ticket') > 0.45) return;
    const room = staying[Math.floor(ticketHash(g, 'ticketroom') * staying.length)];
    g.serviceTicket = { roomId: room.id, name: room.guest.name,
      item: ticketHash(g, 'ticketitem') < 0.5 ? 'a supper tray' : 'pie and coffee',
      price: 12 + Math.floor(ticketHash(g, 'ticketprice') * 4) * 2, cost: 6, status: 'waiting' };
  }
  function answerTicket(g, send){
    const t = g.serviceTicket;
    if (!t || t.status !== 'waiting') return { error: 'No ticket waiting.' };
    if (g.phase !== 'morning') return { error: 'The ticket is a morning decision.' };
    t.status = send ? 'sent' : 'let';
    return { ok: true, ticket: t };
  }
  function assignRoom(g, arrivalId, roomId){
    const a = g.queue.find(q => q.id === arrivalId);
    const room = g.rooms.find(r => r.id === roomId);
    if (!a || !room || room.state !== 'ready') return { error: 'That will not work.' };
    // Settle first (Improvement Pass 1): a guest who named a price is mid-
    // negotiation — the desk answers the price (take, counter, or let them
    // drive on) before a door is offered. Placing them undecided used to
    // charge the full card in silence, which made engaging with the haggle
    // strictly worse than ignoring it.
    if (a.haggle) return { error: 'They named a price — settle it first.' };
    room.state = 'occupied';
    // New-wing and renovated rooms let over the card rate — the guest agreed to
    // the card, and the room itself earns the difference. Phone bookings keep
    // the rate they were promised.
    // Pass F3: a renovated room lets over the premium card — its own price,
    // set at the desk in the morning, replacing the old flat $7 (and the
    // new-wing $8: the premium card is the whole price for such a room).
    // Phone bookings and named guests keep the rate they were promised.
    const premium = (a.inquiry || a.challenge || a.settled != null) ? 0
      : (room.tier === 'renovated' ? (g.ratePremium != null ? g.ratePremium - g.rate : 7) : 0)
      + (room.tier !== 'renovated' ? klassStepOf(g, room.klass || 'standard') : 0);
    // Hotel Pass 2: the class step (deluxe +$14, suite +$32) replaces the
    // old new-wing $8 — the second floor is not new any more, and the
    // upper floors are finer rooms, priced as what they are. A renovated
    // room still lets at the premium card whole, class included.
    const deal = a.dealTaken && a.deal ? a.deal : null;
    // A haggled price is a promise, like a phone booking: the premium never
    // stacks on a settled negotiation (the debug team's catch — with the
    // premium card set under the rate, the stack could drive the price
    // negative and the checkout score to NaN). The max() is the belt: a
    // price is never below zero, whatever a card says.
    room.guest = { name: a.name, segment: a.segment, nightsLeft: deal ? deal.nights : a.nights, ratePaid: deal ? deal.ratePer : Math.max(0, a.ratePaid + premium), inspector: !!a.inspector, group: a.group || null, memory: a.memory || null, wary: !!a.wary, lastRoom: a.lastRoom || null,
                   dirtAtCheckIn: room.dirt, waitScore: clamp(100 - g.processed * 11, 35, 100),
                   trait: a.trait || null, returning: !!a.returning, visits: a.visits || 0,
                   // A regular who phoned for their room: getting it starts the
                   // stay warm (+8); any other door starts it slightly owed (−4).
                   recovery: (a.wantRoom ? (a.wantRoom === room.id ? 8 : -4) : 0) + (a.momentRecovery || 0), // Moments Pass: a promised return arrives already remembering how the desk treated them
                   challenge: a.challenge || null, big: !!a.big, referred: a.referred || null,
                   dealStay: !!deal, dealNights: deal ? deal.nights : 0, rowdyDone: false };
    // Designer Pass 5: the beats in the price — a matched price war
    // caps the room, a shelter discounts it, a ridden-out storm lets
    // the stranded pay for the roof. Promised prices (deals, phone
    // bookings, challenge appointments) are promises: untouched.
    if (!deal && !(a.inquiry || a.challenge || a.settled != null)){
      if (beatActive(g, 'war') && beatStance(g, 'war') === 'match')
        room.guest.ratePaid = Math.min(room.guest.ratePaid, 55 + klassStepOf(g, room.klass || 'standard'));
      if (beatActive(g, 'storm'))
        room.guest.ratePaid = Math.max(0, Math.round(room.guest.ratePaid * (beatStance(g, 'storm') === 'shelter' ? 0.6 : 1.3)));
    }
    if (a.inspector && g.insp) for (const slot of [g.insp.a, g.insp.b]) // the Guide's man is in the house
      if (!slot.done && !slot.placed){ slot.placed = true; break; }
    g.queue = g.queue.filter(q => q.id !== arrivalId);
    g.processed++; g.stats.guests++;
    if (a.viaMkt) (g.mktTonight = g.mktTonight || []).push(a.viaMkt);
    if (a.returning){ ensureSeason(g); g.stats.returners++; }
    return { ok: true };
  }

  // Pass F4: the desk answers a named price. Take it, counter once at the
  // midpoint, or let them drive on — and the register remembers the ones
  // who drove.
  function answerHaggle(g, arrivalId, action){
    const a = g.queue.find(q => q.id === arrivalId);
    if (!a || !a.haggle) return { error: 'Nobody there.' };
    if (action === 'take'){
      a.ratePaid = a.haggle.ask;
      a.settled = a.haggle.ask;
      a.haggle = null;
      return { ok: true, outcome: 'settled', price: a.settled };
    }
    if (action === 'counter'){
      const price = Math.round((a.haggle.ask + a.ratePaid) / 2 / 5) * 5;
      if (price <= a.haggle.floor){
        a.ratePaid = price;
        a.settled = price;
        a.haggle = null;
        return { ok: true, outcome: 'settled', price };
      }
    }
    // A refused counter, or the desk passing outright: they drive on.
    g.queue = g.queue.filter(q => q.id !== arrivalId);
    g.processed++;
    g.stats.droveOn = (g.stats.droveOn || 0) + 1;
    g.droveOn = (g.droveOn || 0) + 1;
    return { ok: true, outcome: 'droveon' };
  }

  // Pass P1: the desk answers the phone. Take it, and the caller's terms
  // happen now; let it ring, and the night is simply the night it was.
  // Neither answer is punished — the judgment is the game.
  function answerPhone(g, take){
    const ev = g.phone;
    if (!ev || ev.status !== 'ringing') return { error: 'The phone is not ringing.' };
    if (!take){ ev.status = 'let'; return { ok: true, outcome: 'let' }; }
    ev.status = 'taken';
    if (ev.kind === 'wedding'){
      let filled = 0;
      for (const room of g.rooms){
        if (filled >= ev.rooms) break;
        if (room.state !== 'ready') continue;
        room.state = 'occupied';
        room.guest = { name: guestName(g), segment: 'family', nightsLeft: filled === 0 ? 2 : 1, ratePaid: ev.rate,
          dirtAtCheckIn: room.dirt, waitScore: 92, trait: null, returning: false, visits: 1,
          recovery: 0, challenge: null, dealStay: false, dealNights: 0, rowdyDone: false, phoneWedding: true };
        filled++; g.stats.guests++;
      }
      ev.filled = filled;
      return { ok: true, outcome: 'wedding', filled };
    }
    if (ev.kind === 'bus'){
      const segs = ['tourist', 'family', 'trucker', 'tourist', 'family', 'crew'];
      let added = 0;
      for (let i = 0; i < ev.count; i++){
        const k = segs[i % segs.length];
        const tr = rollTrait(g);
        g.queue.unshift({ id: 700 + i, segment: k, name: guestName(g), nights: SEGMENTS[k].stay(g),
          ratePaid: g.rate, trait: tr, want: rollWant(g, k, tr), line: segLine(g, k), deal: null, phone: true });
        added++;
      }
      ev.added = added;
      return { ok: true, outcome: 'bus', added };
    }
    // The scout: a deposit the audit will show, and a promise on the books.
    if (!Array.isArray(g.blocks)) g.blocks = [];
    g.blocks.push({ night: ev.night, rooms: ev.rooms, rate: ev.rate });
    return { ok: true, outcome: 'scout' };
  }

  function turnAway(g, arrivalId){
    const a = g.queue.find(q => q.id === arrivalId);
    if (!a) return { error: 'Nobody there.' }
    if (a.group && g.parties && g.parties[a.group]) g.parties[a.group].expected--;
    if (a.reserved){ if (!g.walkedTonight) g.walkedTonight = []; // a promise refused at the desk is a walk like any other
      g.walkedTonight.push({ name: a.name, segment: a.segment }); g.stats.walked = (g.stats.walked || 0) + 1; };
    g.queue = g.queue.filter(q => q.id !== arrivalId);
    g.processed++; g.stats.turnedAway++;
    return { ok: true };
  }

  // Pass H3: the Friday regular. From night 29, Earl Dobbins drives the
  // same route every Friday (nights 29, 36, 43, …) and Room 4 is his. If
  // the room stands empty and ready when the desk closes, he takes it at
  // the card — no line, no haggling — and keeping him compounds: every
  // three kept Fridays he pays $5 more, and the truckers hear his word.
  // Leave the room dark or let it twice running and he takes his route
  // to the Desert Inn for the rest of the season.
  function regularDue(g){ return !isWinter(g) && !g.tonight && !g.over && g.night >= 29 && (g.night - 1) % 7 === 0; } // Winter Pass: Earl winters in Arizona — Room 4 stands empty of him till spring, and no miss is charged for a season he never promised
  function settleRegular(g){
    if (!regularDue(g) || g.regularGone) return;
    ensureSeason(g);
    if (!g.regular) g.regular = { name: 'Earl Dobbins', roomId: 4, kept: 0, missed: 0, streakMiss: 0 };
    const reg = g.regular;
    const room = g.rooms.find(r => r.id === reg.roomId);
    const premium = Math.min(g.position && POSITIONS[g.position.id] && POSITIONS[g.position.id].seg === 'trucker' ? 20 : 15, Math.floor(reg.kept / 3) * 5); // Designer Pass 3: in a truckers' house, Earl's loyalty runs deeper
    if (room && room.state === 'ready'){
      room.state = 'occupied';
      room.guest = { name: reg.name, segment: 'trucker', nightsLeft: 1, ratePaid: g.rate + premium,
        dirtAtCheckIn: room.dirt, waitScore: 96, trait: null, returning: true, visits: reg.kept,
        recovery: 6, challenge: null, dealStay: false, dealNights: 0, rowdyDone: false, regularStay: true };
      g.stats.guests++;
      reg.kept++; reg.streakMiss = 0;
      g.regularLine = `${reg.name} kept his Friday — Room ${reg.roomId}, $${g.rate + premium}, no fuss.${premium ? ` The extra $${premium} is loyalty, and he pays it gladly.` : ''}`;
    } else {
      reg.missed++; reg.streakMiss++;
      if (reg.streakMiss >= 2){
        g.regularGone = true; g.regular = null;
        g.regularLine = `${reg.name} found Room ${reg.roomId} dark two Fridays running. He has taken his route to the Desert Inn.`;
      } else {
        g.regularLine = `Room ${reg.roomId} wasn't ready. ${reg.name} drove on — he won't wait in a lot.`;
      }
    }
  }

  /* ---------- Designer Pass 2: the named regulars ----------
   * Earl proved a face can hold a Friday. These four hold the rest of
   * the week: each has a night, a want with teeth, a standing rate, and
   * Earl's own rule — fail them twice running and they are gone. */
  const NAMED = [
    { id:'marla', name:'Marla Voss', segment:'longstay', stay:3, maxDirt:15,
      due:(g,n)=> n >= 31 && (n - 1) % 7 === 2,
      want:'a quiet room at the far end of the court, properly cleaned',
      pick:(rooms)=>{ if (!rooms.length) return null;
        const quiet = rooms.filter(r => r.finish === 'quiet'); const pool = quiet.length ? quiet : rooms;
        return pool.slice().sort((a,b)=> b.id - a.id)[0]; },
      pay:(g,p)=> 58 + p,
      kept:(g,r,p)=> `Marla Voss took Room ${r.id} for her three nights — $${58 + p} a night, the hospital rate, and not a sound asked for.`,
      missed:()=> `No quiet corner stood ready. Marla Voss booked by the hospital instead — she sleeps when she can.`,
      wiped:()=> `Marla Voss looked in the door and booked by the hospital instead — a nurse knows a wiped room from a cleaned one.`,
      gone:()=> `Twice the Starlight had no quiet corner for her. Marla Voss has taken a room by the hospital for the season.` },
    { id:'hank', name:'Hank Pruitt', segment:'crew', stay:2, hand:true, maxDirt:30,
      due:(g,n)=> n >= 32 && (n - 1) % 7 === 3,
      want:'the first room going, properly cleaned — and a second for his hand, if one stands ready',
      pick:(rooms)=> rooms.slice().sort((a,b)=> a.id - b.id)[0] || null,
      pay:(g,p)=> 72 + p,
      kept:(g,r,p,hand)=> hand ? `Hank Pruitt took Room ${r.id} at the crew rate — and his hand took Room ${hand.id} beside him.` : `Hank Pruitt took Room ${r.id} at the crew rate. No second room stood ready for his hand.`,
      missed:()=> `No room stood ready at all. Hank Pruitt put his crew up at the Suites — a foreman remembers that.`,
      wiped:()=> `Hank Pruitt took one look at the room and put his crew up at the Suites — a wiped room isn't a cleaned one.`,
      gone:()=> `Two Mondays running the Starlight had nothing for him. Hank Pruitt's crew works out of the Suites now.` },
    { id:'wanda', name:'Wanda Pepper', segment:'tourist', stay:2, maxDirt:25,
      due:(g,n)=> n >= 5 && calOf(g).some(e => e.kind === 'event' && e.from === n),
      want:'a big room, properly cleaned — she shoots the court at dawn and needs the space',
      pick:(rooms)=> rooms.filter(r => roomSize(r.id) === 'large').sort((a,b)=> a.id - b.id)[0] || null,
      pay:(g,p)=> 95 + p,
      kept:(g,r,p)=> `Wanda Pepper got her big room — camera bag down before the rate was quoted. Her photographs will do the road some good.`,
      missed:()=> `No big room stood ready. Wanda Pepper drove on to shoot the Desert Inn's sign instead.`,
      wiped:()=> `Wanda Pepper looked in the door and drove on — she photographs rooms for a living; she knows a wiped one.`,
      gone:()=> `Twice her big room wasn't there. Wanda Pepper's camera has a new favourite, and it isn't you.` },
    { id:'okafor', name:'The Okafor family', segment:'family', stay:2, pair:true, maxDirt:25,
      due:(g,n)=> n >= 30 && (n - 1) % 7 === 1,
      want:'two doors side by side, both properly cleaned — they will not split the children across a court',
      pick:(rooms)=>{ const ok = new Set(rooms.map(r => r.id));
        for (const id of [...ok].sort((a,b)=> a - b)) if (ok.has(id + 1)) return rooms.find(r => r.id === id); return null; },
      pay:(g,p)=> 78 + p,
      kept:(g,r,p)=> `The Okafor family took Rooms ${r.id} and ${r.id + 1}, side by side as always — the bags were down before the doors were shut.`,
      missed:()=> `No two doors side by side stood ready. The Okafor family drove on — they will not split the children across a court.`,
      wiped:()=> `The Okafor family looked in the doors and drove on — two wiped rooms are not two clean ones.`,
      gone:()=> `Two Saturdays without a pair of doors. The Okafor family summers at the lake motel now.` },
  ];
  /* ---------- Winter Pass: the winter book ----------
   * The named cast keeps winter hours. Marla's hospital runs a winter
   * rota and she comes from the second week; Hank's crew winters on
   * the pipeline run-up; the Okafor family come for the holidays and
   * only the holidays; and Silas Brandt is new — a trucker with a
   * standing Friday run all winter, Earl's shape in a colder coat.
   * Earl himself winters in Arizona and Wanda Pepper with her sister
   * in New Mexico: neither is in this book, and no miss is charged
   * for an absence that was announced. The kept/missed/gone machinery
   * is Earl's own, unchanged — and a name lost in the summer stays
   * lost: the state is keyed by name, and winter reads the same book. */
  const WINTER_NAMED = [
    { id:'marla', name:'Marla Voss', segment:'longstay', stay:3, maxDirt:15,
      due:(g,n)=> n >= 10 && (n - 1) % 7 === 2,
      want:'a quiet room at the far end of the court, properly cleaned — the hospital’s winter rota has her on nights',
      pick:(rooms)=>{ if (!rooms.length) return null;
        const quiet = rooms.filter(r => r.finish === 'quiet'); const pool = quiet.length ? quiet : rooms;
        return pool.slice().sort((a,b)=> b.id - a.id)[0]; },
      pay:(g,p)=> 58 + p,
      kept:(g,r,p)=> `Marla Voss took Room ${r.id} for her three nights — $${58 + p} a night, the hospital rate. The winter rota is crueller than the summer one, she says, and the quiet end is the only sleep she trusts.`,
      missed:()=> `No quiet corner stood ready. Marla Voss booked by the hospital instead — winter nights are long, and she sleeps when she can.`,
      wiped:()=> `Marla Voss looked in the door and booked by the hospital instead — a nurse knows a wiped room from a cleaned one, in any season.`,
      gone:()=> `Twice the Starlight had no quiet corner for her. Marla Voss has taken a room by the hospital for the winter.` },
    { id:'silas', name:'Silas Brandt', segment:'trucker', stay:1, maxDirt:20,
      due:(g,n)=> n >= 8 && (n - 1) % 7 === 0,
      want:'the first room going, properly cleaned — his Friday run ends here all winter, whatever the sky is doing',
      pick:(rooms)=> rooms.slice().sort((a,b)=> a.id - b.id)[0] || null,
      pay:(g,p)=> 64 + p,
      kept:(g,r,p)=> `Silas Brandt kept his Friday — Room ${r.id}, $${64 + p}, chains off and coffee on. He runs this road all winter, and the Starlight is where the run ends.`,
      missed:()=> `No room stood ready. Silas Brandt chained up and drove on into the dark — a man with a schedule keeps it.`,
      wiped:()=> `Silas Brandt took one look at the room and drove on — twenty winters of roadhouses have taught him a wiped room at a glance.`,
      gone:()=> `Two Fridays running the Starlight had nothing for him. Silas Brandt has moved his Friday to the Desert Inn for the winter.` },
    { id:'okafor', name:'The Okafor family', segment:'family', stay:2, pair:true, maxDirt:25,
      due:(g,n)=> n >= 16 && n <= 23 && (n - 1) % 7 === 1,
      want:'two doors side by side, both properly cleaned — they are in for the holidays, and they will not split the children across a court',
      pick:(rooms)=>{ const ok = new Set(rooms.map(r => r.id));
        for (const id of [...ok].sort((a,b)=> a - b)) if (ok.has(id + 1)) return rooms.find(r => r.id === id); return null; },
      pay:(g,p)=> 78 + p,
      kept:(g,r,p)=> `The Okafor family took Rooms ${r.id} and ${r.id + 1}, side by side as always — in for the holidays, with a tree in the back of the car and the bags down before the doors were shut.`,
      missed:()=> `No two doors side by side stood ready. The Okafor family drove on to the aunt’s — they will not split the children across a court, not even for Christmas.`,
      wiped:()=> `The Okafor family looked in the doors and drove on — two wiped rooms are not two clean ones, whatever the season.`,
      gone:()=> `The holidays came and the Starlight had no pair of doors for them. The Okafor family is spending Christmas at the aunt’s, and a family remembers where it wasn’t wanted.` },
    { id:'hank', name:'Hank Pruitt', segment:'crew', stay:2, hand:true, maxDirt:30,
      due:(g,n)=> n >= 45 && (n - 1) % 7 === 3,
      want:'the first room going, properly cleaned — and a second for his hand, if one stands ready. The pipeline crew winters out past the base and he is scouting beds ahead of it',
      pick:(rooms)=> rooms.slice().sort((a,b)=> a.id - b.id)[0] || null,
      pay:(g,p)=> 72 + p,
      kept:(g,r,p,hand)=> hand ? `Hank Pruitt took Room ${r.id} at the crew rate — and his hand took Room ${hand.id} beside him. The pipeline winters here, if the beds hold.` : `Hank Pruitt took Room ${r.id} at the crew rate. No second room stood ready for his hand.`,
      missed:()=> `No room stood ready at all. Hank Pruitt put his crew up at the Suites’ winter annex — a foreman remembers that, in any weather.`,
      wiped:()=> `Hank Pruitt took one look at the room and put his crew up elsewhere — a wiped room isn't a cleaned one, and frost doesn't hide it.`,
      gone:()=> `Two Mondays running the Starlight had nothing for him. Hank Pruitt's crew works the pipeline out of another house now.` },
  ];
  function namedCast(g){ return isWinter(g) ? WINTER_NAMED : NAMED; }
  function namedState(g, id){
    if (!g.named || typeof g.named !== 'object') g.named = {};
    if (!g.named[id]) g.named[id] = { kept:0, missed:0, streakMiss:0, gone:false };
    return g.named[id];
  }
  function settleNamed(g){
    if (g.tonight || g.over) return;
    ensureSeason(g);
    for (const def of namedCast(g)){
      const st = namedState(g, def.id);
      if (st.gone || !def.due(g, g.night)) continue;
      // Word travels before they do: a named regular comes only to a
      // house the road speaks decently of. Under 3.2 they simply don't
      // come — no miss charged, no line; loyalty can't be farmed by a
      // failing house with clean spare rooms. (Balance adjudication,
      // Designer Pass 2: without the gate, a $150-and-filthy house was
      // rescued by regulars filling its unsold rooms and laundering
      // its rating with their good cards.)
      if (g.rating < 3.2) continue;
      const premium = Math.min(g.position && POSITIONS[g.position.id] && POSITIONS[g.position.id].seg === def.segment ? 20 : 15, Math.floor(st.kept / 3) * 5); // Designer Pass 3: an aligned house deepens a regular's loyalty
      // A named regular is kept by care, not by vacancy: the room must be
      // ready AND properly cleaned (dirt at or under their standard). A
      // wiped room — quick-cleaned and standing — turns them away with a
      // different sentence, and it counts the same as a dark one.
      const ready = g.rooms.filter(r => r.state === 'ready');
      const eligible = ready.filter(r => r.dirt <= def.maxDirt);
      const room = def.pick(eligible);
      if (!Array.isArray(g.namedLines)) g.namedLines = [];
      if (room){
        const mk = (rm, who) => { rm.state = 'occupied';
          rm.guest = { name: who, segment: def.segment, nightsLeft: def.stay, ratePaid: def.pay(g, premium),
            dirtAtCheckIn: rm.dirt, waitScore: 96, trait: null, returning: true, visits: st.kept,
            recovery: 6, challenge: null, dealStay: false, dealNights: 0, rowdyDone: false, regularStay: true, named: def.id };
          g.stats.guests++; };
        mk(room, def.name);
        let hand = null;
        if (def.hand){ hand = g.rooms.filter(r => r.state === 'ready' && r.dirt <= def.maxDirt).sort((a,b)=> a.id - b.id)[0] || null; if (hand) mk(hand, guestName(g)); }
        if (def.pair){ const second = g.rooms.find(r => r.id === room.id + 1); if (second && second.state === 'ready') mk(second, def.name); }
        if (def.id === 'wanda') g.wandaWord = g.night;
        st.kept++; st.streakMiss = 0;
        g.namedLines.push(def.kept(g, room, premium, hand));
      } else {
        st.missed++; st.streakMiss++;
        if (st.streakMiss >= 2){ st.gone = true; g.namedLines.push(def.gone(g)); }
        else g.namedLines.push(def.pick(ready) ? def.wiped(g) : def.missed(g)); // a room of their shape stood there — but wiped, not cleaned
      }
    }
  }

  /* ---------- Moments Pass: a moment at the desk ----------
   * Earl and the named regulars proved a face can hold a night of the
   * week. These are the faces that hold one night of the summer: a
   * couple on their last trip, a girl paying cash, a man who collects
   * neon. Each stands at the desk once, asks one thing, and takes one
   * answer — and the answer is scheduled the moment it is given
   * (g.momentFx: { night, kind, ... }) and lands nights later, in the
   * open: a card on the wall, an envelope in the audit, a word
   * travelling a road, a knock that comes back as a guest. Nothing
   * lands the night it is chosen, except the room itself and the
   * register's word that the desk chose. A moment guest is its own
   * arrival — no deal, no appointment, no promised price but the one
   * the moment itself names — and a moment unanswered simply drives
   * on with the rest of the line. */
  function pushMomentLine(g, line){ if (!Array.isArray(g.momentLines)) g.momentLines = []; if (g.momentLines.length < 4) g.momentLines.push(line); }
  function scheduleMoment(g, delay, fx){ ensureSeason(g); g.momentFx.push(Object.assign({ night: g.night + delay }, fx)); }
  // A moment's guest is housed by the answer itself, the way the phone
  // houses its wedding: the first door going, or the far end of the
  // court when the moment asks for quiet. The stay is an ordinary stay
  // from there — the judging scores it, the book remembers it.
  function houseMomentGuest(g, who){
    const ready = g.rooms.filter(r => r.state === 'ready');
    if (!ready.length) return null;
    const room = who.end ? ready.slice().sort((a, b) => b.id - a.id)[0] : ready.slice().sort((a, b) => a.id - b.id)[0];
    room.state = 'occupied';
    room.guest = { name: who.name, segment: who.segment, nightsLeft: who.nights || 1,
      ratePaid: who.rate != null ? who.rate : rateFor(g, room),
      dirtAtCheckIn: room.dirt, waitScore: 94, trait: null, returning: false, visits: 1,
      recovery: who.recovery || 0, challenge: null, dealStay: false, dealNights: 0, rowdyDone: false, momentStay: true };
    g.stats.guests++;
    return room;
  }
  const MOMENTS = [
    { id:'lasttrip', name:'Walter and Rose Hartley',
      scene:[ 'Walter and Rose Hartley — fifty-one years married, driving the highway one last time.',
              '“We like the road — not the ice machine,” Rose says. “Is the end room free?”' ],
      choices:[
        { key:'end', label:'The quiet end, and pie on the house',
          terms:'The room at the card, pie on the house — the room your light sleepers want, given away tonight.',
          done:'You gave the Hartleys the quiet end, and sent up pie. Walter carried both bags in like a man half his age.' },
        { key:'first', label:'The first room going, at the card',
          terms:'A fair room at a fair price, no fuss — and the room stays free for whoever needs it more.',
          done:'You gave the Hartleys the first room going, at the card. Rose thanked you like it was the end one anyway.' } ],
      answer(g, key){
        if (key === 'end'){
          const room = houseMomentGuest(g, { name:'Walter and Rose Hartley', segment:'tourist', end:true, recovery:12 });
          if (!room) return { error:'No door stands ready for them.' };
          g.cash = roundMoney(g.cash - 6);
          scheduleMoment(g, 6, { kind:'review', id:'lasttrip-post', stars:5, name:'Rose Hartley',
            text:'Fifty-one years married, and they gave us the quiet end and pie we never ordered. Some houses still know what a road is for.',
            line:'A card came for the wall, written at a kitchen table somewhere down the road, in Rose Hartley’s hand. It reads the way a house hopes to be read.' });
          return { ok:true, line:`The Hartleys took Room ${room.id}, the quiet end — and the pie went up on the house.` };
        }
        const room = houseMomentGuest(g, { name:'Walter and Rose Hartley', segment:'tourist', recovery:2 });
        if (!room) return { error:'No door stands ready for them.' };
        scheduleMoment(g, 6, { kind:'review', id:'lasttrip-post', stars:3, name:'Rose Hartley',
          text:'A fair room and a fair price. The ice machine kept Walter up a while, but the desk was kind, and kindness is most of a night.',
          line:'A card came for the wall — Rose Hartley’s hand, honest as her husband. Three stars, and every one of them earned.' });
        return { ok:true, line:`The Hartleys took Room ${room.id} at the card, and settled like people who have slept everywhere.` };
      } },
    { id:'runaway', name:'Billie Rae Tiller',
      scene:[ 'Billie Rae Tiller — nineteen if she’s a day, a backpack, and a speech rehearsed at the door.',
              '“One night. Cash.” “I’d rather my name wasn’t in any book.”' ],
      choices:[
        { key:'noname', label:'Take the cash — no name in the book',
          terms:'She sleeps safe and the book stays blank. What walks in unnamed can knock later — that’s the trade.',
          done:'You took Billie Rae’s cash and left the book blank. She slept with the backpack by the door, and was gone before the coffee.' },
        { key:'book', label:'Her name in the book — and you’ll make a call',
          terms:'Her name down, and one call to the number on the shelter card. She won’t stay to hear it ring.',
          done:'You wrote her name down and made the call. Billie Rae was out the door before it rang twice — but the call was made.' } ],
      answer(g, key){
        if (key === 'noname'){
          const room = houseMomentGuest(g, { name:'Billie Rae Tiller', segment:'tourist', recovery:0 });
          if (!room) return { error:'No door stands ready for her.' };
          scheduleMoment(g, 2, { kind:'review', id:'runaway-knock', chance:0.4, stars:2, name:'A guest',
            text:'Woken before dawn by a knock at the office door — a sheriff, polite as you like, asking after somebody’s daughter. Not a restful house that week.',
            line:'The sheriff came by at dawn, asking after a runaway. There was no name in the book to give him, and he left civil — but the court heard the knocking.',
            altLine:'The night Billie Rae slept unnamed stayed quiet — no knock came, and the book’s blank page stayed blank.' });
          scheduleMoment(g, 5, { kind:'return', id:'runaway-back', name:'Billie Rae Tiller', segment:'tourist', nights:1, recovery:8,
            line:'“Working two towns over now. Figured I owed the place a night with my name said out loud.”',
            arriveLine:'Billie Rae came back — a job, a friend riding along in the story she told of it, and her name said out loud at the desk this time.' });
          return { ok:true, line:`Billie Rae took Room ${room.id} for cash, no name written anywhere.` };
        }
        scheduleMoment(g, 4, { kind:'money', id:'runaway-letter', amount:25,
          line:'An envelope came from Billie Rae’s aunt — $25, and a note: “For the desk at the Starlight, who treated her like a person. She’s home.”' });
        return { ok:true, line:'Billie Rae’s name is in the book, and the call was made. Where she slept that night, the book doesn’t say.' };
      } },
    { id:'cashname', name:'Aldo Ferro',
      scene:[ 'A man in a suit too good for the hour lays double cash on the desk.',
              '“Aldo Ferro, if my wallet’s card is mine. The book can say John Smith.”' ],
      choices:[
        { key:'take', label:'Take the double cash — write John Smith',
          terms:'Double cash tonight. What a man is hiding from, his room may find out — the court has long memories.',
          done:'You took the double cash and wrote John Smith in the book, in your best hand.' },
        { key:'real', label:'His real name, or the highway',
          terms:'The book is the book; he drives on. A man refused honestly sometimes comes back honest.',
          done:'You slid the cash back across the desk. “The book’s the book.” He looked at you a long moment, and nodded, like it cost him something.' } ],
      answer(g, key){
        if (key === 'take'){
          const room = houseMomentGuest(g, { name:'Aldo Ferro', segment:'tourist', recovery:0 });
          if (!room) return { error:'No door stands ready for him.' };
          room.guest.ratePaid = 2 * rateFor(g, room);
          scheduleMoment(g, 3, { kind:'review', id:'cashname-noise', chance:0.55, stars:2, name:'A guest',
            text:'Comings and goings at all hours from the room down the court. Whatever the Starlight rents by the night, some of it isn’t sleep.',
            line:'The room John Smith slept in kept the court awake half of three nights — and one of the woken wrote it on the wall.',
            altLine:'John Smith’s room stayed quiet his whole stay. Whatever he was travelling quiet about, he kept it out of the court.' });
          return { ok:true, line:`John Smith — so the book says — took Room ${room.id} at twice the card, cash.` };
        }
        scheduleMoment(g, 4, { kind:'return', id:'cashname-back', name:'Aldo Ferro', segment:'tourist', nights:2, recovery:6,
          line:'“Ferro. Aldo. Put it in the book — all of it.”',
          arriveLine:'Aldo Ferro came back — and gave his real name at the desk, and a nod with it, like a debt being paid.' });
        return { ok:true, line:'Aldo Ferro drove on into the dark, in a suit too good for it.' };
      } },
    { id:'singer', name:'Della March',
      scene:[ 'Della March, guitar case in hand, voice worn to a whisper — Saturday she sings at the drive-in.',
              '“Your quietest room, honey — and tea. The voice is the living.”' ],
      choices:[
        { key:'quiet', label:'The quiet end, and honey for the tea',
          terms:'Your quietest room and a little care. A singer remembers a house — and the road listens to singers.',
          done:'You gave Della March the quiet end and sent up tea with honey. She was asleep before the ice settled.' },
        { key:'suites', label:'Send her to the Suites — quieter for a voice',
          terms:'No room sold, a rival thanked. But honesty travels too — and singers travel farthest.',
          done:'You told her true — the Suites would be quieter for the voice. She thanked you like you’d given her the room anyway.' } ],
      answer(g, key){
        if (key === 'quiet'){
          const room = houseMomentGuest(g, { name:'Della March', segment:'tourist', end:true, recovery:10 });
          if (!room) return { error:'No door stands ready for her.' };
          scheduleMoment(g, 3, { kind:'word', id:'singer-word', seg:'tourist', mult:1.06, nights:5,
            line:'Della March told the drive-in crowd where she’d been sleeping — “the quiet end of the Starlight, where they bring you tea.” Tourists have been asking for the quiet end since.' });
          return { ok:true, line:`Della March took Room ${room.id}, the quiet end — tea and honey went up after her.` };
        }
        scheduleMoment(g, 5, { kind:'return', id:'singer-fan', name:'Ruth Ann Sells', segment:'tourist', nights:1, recovery:6,
          line:'“Della March said the Starlight sent her somewhere kind. I came to see the place that did that.”',
          arriveLine:'A woman came in carrying a Della March record under her arm — sent down the highway on the singer’s word alone.' });
        return { ok:true, line:'Della March drove on to the Suites, with directions and your good wishes.' };
      } },
    { id:'quilt', name:'Opal Dunning',
      scene:[ 'Opal Dunning, fair-bound, carries a quilt — nine months of evenings in its stitching.',
              '“Hang it in the lobby tonight? Things sell where they’ve been admired.”' ],
      choices:[
        { key:'hang', label:'Hang it in the lobby',
          terms:'Her evenings hang on your wall. It may sell — the road buys what’s been admired — or hang unsold.',
          done:'You hung Opal Dunning’s quilt in the lobby. The evening light through the door did half her selling for her.' },
        { key:'rules', label:'The lobby is the lobby — house rules',
          terms:'A kept lobby, a clear rule. She’ll sleep fine — and remember the wall that stayed bare.',
          done:'You kept the lobby bare, kindly as you could. Opal folded the quilt over her arm again, and it looked smaller than before.' } ],
      answer(g, key){
        if (key === 'hang'){
          const room = houseMomentGuest(g, { name:'Opal Dunning', segment:'tourist', recovery:6 });
          if (!room) return { error:'No door stands ready for her.' };
          scheduleMoment(g, 2, { kind:'money', id:'quilt-sold', chance:0.6, amount:35,
            line:'Opal Dunning’s quilt sold off your lobby wall, to a couple bound for the fair — she pressed $35 into the till. “For the wall, and the looking.”',
            altLine:'The quilt hung in the lobby two days and came down unsold. Opal thanked the wall anyway, and meant it.' });
          return { ok:true, line:`Opal Dunning took Room ${room.id}, and her quilt hangs in the lobby where the road can see it.` };
        }
        const room = houseMomentGuest(g, { name:'Opal Dunning', segment:'tourist', recovery:-5 });
        if (!room) return { error:'No door stands ready for her.' };
        scheduleMoment(g, 3, { kind:'review', id:'quilt-card', stars:3, name:'Opal Dunning',
          text:'A clean room and a fair price, in a house that wouldn’t hang a quilt. Nine months of evenings, and the wall stayed bare.',
          line:'Opal Dunning’s card is on the wall. It is fair about the room, and exact about the quilt.' });
        return { ok:true, line:`Opal Dunning took Room ${room.id}. The lobby stayed the lobby.` };
      } },
    { id:'dog', name:'Ray Dobbs',
      scene:[ 'Ray Dobbs, forty years of highway in his face; an old dog asleep in his cab.',
              '“Biscuit sleeps in the cab, mostly. There’s weather coming, he’s thirteen, and he shakes.”' ],
      choices:[
        { key:'room', label:'Biscuit sleeps in the room — look the other way',
          terms:'A rule bent for an old dog — the truck stops hear of kindnesses. The court hears of the rest.',
          done:'You looked the other way. Where Biscuit slept that night, the book does not say — that’s the point of looking the other way.' },
        { key:'cab', label:'The cab’s the rule — but a blanket for it, and coffee at dawn',
          terms:'The rule kept, and kept kindly. Some nights a trucker remembers a blanket longer than he’d remember a bed.',
          done:'You kept the rule and fetched the blanket anyway. Ray tucked it around Biscuit like a man tucking in the whole road.' } ],
      answer(g, key){
        if (key === 'room'){
          const room = houseMomentGuest(g, { name:'Ray Dobbs', segment:'trucker', recovery:2 });
          if (!room) return { error:'No door stands ready for him.' };
          if (hasUpgrade(g, 'pets'))
            scheduleMoment(g, 2, { kind:'word', id:'dog-word', seg:'trucker', mult:1.05, nights:4,
              line:'Ray Dobbs talks at the truck stops — the Starlight let an old dog sleep inside, out of the weather. The trucker road has been running thicker since.' });
          else
            scheduleMoment(g, 2, { kind:'review', id:'dog-bark', chance:0.5, stars:2, name:'A guest',
              text:'A dog barked half the night somewhere down the court. Love dogs. Didn’t love that.',
              line:'Biscuit barked at the weather half the night, and one of the court wrote it down for the wall.',
              altLine:'Biscuit slept like the dead through the whole of the weather, and Ray Dobbs left at dawn whistling. Some gambles a house wins.' });
          return { ok:true, line:`Ray Dobbs took Room ${room.id}. Of Biscuit, the book says nothing at all.` };
        }
        const room = houseMomentGuest(g, { name:'Ray Dobbs', segment:'trucker', recovery:5 });
        if (!room) return { error:'No door stands ready for him.' };
        scheduleMoment(g, 4, { kind:'return', id:'dog-back', name:'Ray Dobbs', segment:'trucker', nights:1, recovery:6,
          line:'“Told the yard about the blanket. Figured I’d better come back and be a customer.”',
          arriveLine:'Ray Dobbs pulled in again — Biscuit riding shotgun, and the Starlight his first stop now, not his last.' });
        return { ok:true, line:`Ray Dobbs took Room ${room.id}, and the spare blanket went out to the cab.` };
      } },
    { id:'newlyweds', name:'Cody and Ana Reyes',
      scene:[ 'Cody and Ana Reyes — married Saturday, their car dead till morning.',
              'Between them, forty dollars. “We know what the sign says,” Ana says. “We’re asking anyway.”' ],
      choices:[
        { key:'forty', label:'Take the forty — the room is theirs',
          terms:'Their forty against the card, on their honeymoon. The till feels it tonight; what comes back isn’t always money.',
          done:'You took the forty and gave them the room. Ana carried the cake topper in like it was luggage.' },
        { key:'card', label:'The card is the card',
          terms:'The rate holds — and they’ll sleep in their car, in your lot, under your lit sign, all night.',
          done:'You held the card. The Reyeses thanked you — actually thanked you — and went out to their car.' } ],
      answer(g, key){
        if (key === 'forty'){
          const room = houseMomentGuest(g, { name:'Cody and Ana Reyes', segment:'family', rate:40, recovery:10 });
          if (!room) return { error:'No door stands ready for them.' };
          scheduleMoment(g, 7, { kind:'money', id:'newlyweds-envelope', amount:50,
            line:'An envelope came from Cody and Ana Reyes — $50 and a wedding photograph: “The rest of the rate, and the difference. First night married, and we slept like people who’d been looked after.”' });
          return { ok:true, line:`The Reyeses took Room ${room.id} at their forty dollars, and the night was theirs.` };
        }
        scheduleMoment(g, 2, { kind:'review', id:'newlyweds-card', stars:2, name:'Ana Reyes',
          text:'We slept in their car park on our honeymoon, forty dollars short of a bed. The sign is pretty, lit up. We had all night to look at it.',
          line:'The Reyes card is on the wall. It reads the way it reads, and the desk has read it twice.' });
        return { ok:true, line:'The Reyeses slept in their car under the sign. The lot was quiet, and the night was long.' };
      } },
    { id:'collector', name:'Silas Venn',
      scene:[ 'Silas Venn collects neon, and he’s seen the spare star panel out back.',
              '“A hundred and twenty. It’ll hang in a proper collection — wasted where nobody sees it.”' ],
      choices:[
        { key:'sell', label:'Sell him the panel — $120',
          terms:'Cash tonight for a panel nobody sees. Where it hangs next, and whose name travels with it, leaves with him.',
          done:'You sold the spare star. Venn wrapped it in blankets like a sleeping child, and was gone before dark.' },
        { key:'keep', label:'Not for sale — it’s the house’s',
          terms:'The panel stays, worth nothing and yours. Collectors don’t forget a refusal — or a house that knows itself.',
          done:'You told him the star wasn’t for sale at any number he’d brought. He looked at the sign a while, the way men look at weather.' } ],
      answer(g, key){
        if (key === 'sell'){
          scheduleMoment(g, 0, { kind:'money', id:'collector-cash', amount:120,
            line:'Silas Venn took the spare star panel away in blankets — $120 cash, in tonight’s audit.' });
          scheduleMoment(g, 5, { kind:'word', id:'collector-word', seg:'tourist', mult:1.04, nights:5,
            line:'The spare star turned up in a magazine spread of Venn’s collection — captioned with the Starlight’s name and highway. Cars have been slowing down for the real one since.' });
          return { ok:true, line:'The spare star panel is Venn’s now, and the cash is in the drawer.' };
        }
        scheduleMoment(g, 3, { kind:'return', id:'collector-back', name:'Silas Venn', segment:'tourist', nights:1, recovery:6,
          line:'“Still not selling? …Didn’t think so. A room, then — I’ll rent the shadow of it.”',
          arriveLine:'Silas Venn came back — to sleep under the sign this time, the panel unsold and leaning where it always leans.' });
        return { ok:true, line:'The star panel leans out back still, unsold, in the weather it was made for.' };
      } },
  ];
  /* ---------- Winter Pass: the winter deck ----------
   * The summer's stories are spent with the summer — the deck is
   * dealt per season, and winter stands its own four at the desk:
   * a choir, a plow driver, a tree lot, and a widow who comes back
   * to the honeymoon room every year whether the house is ready
   * for her or not. Same machinery, same kinds of consequence —
   * the cold only changes what people ask for. */
  const WINTER_MOMENTS = [
    { id:'thechoir', name:'The Bethel Choir', winter:true,
      scene:[ 'The Bethel choir is in town — twenty voices, one bus, Miss Fenn directing.',
              '“Our hall fell through, honey. One hour in your lobby, and we’ll keep it church-quiet. Mostly.”' ],
      choices:[
        { key:'lobby', label:'Give them the lobby for an hour',
          terms:'Twenty voices where your guests take coffee. Not quiet — beautiful. And beauty travels the family road like nothing else.',
          done:'You cleared the lobby chairs back. The Bethel choir sang the Starlight’s ceiling an inch higher, and two guests came down in their coats just to stand in it.' },
        { key:'quiet', label:'The lobby is for guests — house rules',
          terms:'A kept house, a clear rule. The choir finds a hall — and remembers the door shut in the cold.',
          done:'You kept the lobby for the guests, kindly as you could. Miss Fenn nodded like a woman who has been refused by experts.' } ],
      answer(g, key){
        if (key === 'lobby'){
          const room = houseMomentGuest(g, { name:'Coralee Fenn', segment:'family', recovery:8 });
          if (!room) return { error:'No door stands ready for her.' };
          scheduleMoment(g, 3, { kind:'word', id:'choir-word', seg:'family', mult:1.06, nights:5,
            line:'Word travels the family road: the Starlight gave the Bethel choir its lobby in the cold. Families have been asking after the place that did that.' });
          return { ok:true, line:`Miss Fenn took Room ${room.id}, and the choir sang in the lobby till the windows fogged.` };
        }
        const room = houseMomentGuest(g, { name:'Coralee Fenn', segment:'family', recovery:-4 });
        if (!room) return { error:'No door stands ready for her.' };
        scheduleMoment(g, 3, { kind:'review', id:'choir-card', stars:3, name:'Coralee Fenn',
          text:'A clean room and a fair price, in a house that wouldn’t lend its lobby to a choir in December. The singing went elsewhere. So did we, in spirit.',
          line:'Miss Fenn’s card is on the wall. It is fair about the room, and exact about the lobby.' });
        return { ok:true, line:`Miss Fenn took Room ${room.id}. The lobby stayed the lobby.` };
      } },
    { id:'theplow', name:'Dale Rennick', winter:true,
      scene:[ 'Dale Rennick drives the county plow, fourteen hours into the snow.',
              '“Four hours’ sleep, friend — a room going cheap, before I put this rig in a ditch.”' ],
      choices:[
        { key:'dawn', label:'A room at $40 — and coffee when he wakes',
          terms:'A plowman’s rate for the man who keeps the highway open. What the county yard hears travels the trucker road.',
          done:'You gave Dale the dawn rate and wrote COFFEE on the desk pad in letters an inch high. He was asleep before the door had finished closing.' },
        { key:'card', label:'The card is the card',
          terms:'The rate holds; he’ll pay it. And he’ll remember the house exactly as fondly as it deserves.',
          done:'Dale Rennick paid the card without a word of argument, and looked at the bed the way a man looks at weather clearing.' } ],
      answer(g, key){
        if (key === 'dawn'){
          const room = houseMomentGuest(g, { name:'Dale Rennick', segment:'trucker', rate:40, recovery:8 });
          if (!room) return { error:'No door stands ready for him.' };
          scheduleMoment(g, 2, { kind:'word', id:'plow-word', seg:'trucker', mult:1.05, nights:5,
            line:'Dale Rennick talks at the county yard — the Starlight keeps a dawn rate for the men who keep the road. The trucker road has been running thicker since.' });
          scheduleMoment(g, 6, { kind:'return', id:'plow-back', name:'Dale Rennick', segment:'trucker', nights:1, recovery:6,
            line:'“Road’s clear and I’m off shift. Figured I’d sleep one night I’m paying full for, in the place that didn’t let me ditch.”',
            arriveLine:'Dale Rennick pulled in off shift — to sleep at the Starlight on his own dollar this time, and say so at the yard.' });
          return { ok:true, line:`Dale Rennick took Room ${room.id} at the dawn rate, and the coffee note is on the pad.` };
        }
        const room = houseMomentGuest(g, { name:'Dale Rennick', segment:'trucker', recovery:2 });
        if (!room) return { error:'No door stands ready for him.' };
        return { ok:true, line:`Dale Rennick took Room ${room.id} at the card, and slept the sleep of the essential.` };
      } },
    { id:'thetree', name:'The Krol Family', winter:true,
      scene:[ 'The Krols sell trees next door — three kids, lights with nowhere to plug in.',
              '“Run our lights off your wall? We’ll pay the juice. A lit tree sells.”' ],
      choices:[
        { key:'plug', label:'Run the cord — their lights off your wall',
          terms:'Your power, their season — every car slowing for the trees sees your sign beside them. They pay the juice.',
          done:'You ran the cord out the office door and wedged it with a brick. By dark the lot next door glowed like a rumour, and your sign glowed with it.' },
        { key:'dark', label:'Not the house’s power — house rules',
          terms:'A kept meter, a clear rule. Their trees sell in the dark, under your lit sign, all season.',
          done:'You kept the meter yours, kindly as you could. The eldest Krol boy nodded like a small businessman absorbing a cost.' } ],
      answer(g, key){
        if (key === 'plug'){
          const room = houseMomentGuest(g, { name:'The Krol Family', segment:'family', recovery:6 });
          if (!room) return { error:'No door stands ready for them.' };
          scheduleMoment(g, 1, { kind:'money', id:'tree-juice', amount:20,
            line:'The Krols settled for the juice — $20, and a wreath for the office door that nobody charged anybody for.' });
          scheduleMoment(g, 3, { kind:'word', id:'tree-word', seg:'family', mult:1.05, nights:4,
            line:'Every car that slows for the Krols’ trees sees the Starlight’s sign lit beside them. The family road has been finding the turn-in since.' });
          return { ok:true, line:`The Krols took Room ${room.id}, and their lights are running off your wall.` };
        }
        scheduleMoment(g, 4, { kind:'review', id:'tree-card', stars:3, name:'A guest',
          text:'Pretty sign. Shame about the dark lot next door — forty trees standing in the black, and the motel wouldn’t spare a plug. We drove on thinking about it.',
          line:'A card came for the wall — a guest who bought no tree and forgot neither the dark lot nor the lit sign beside it.' });
        return { ok:true, line:'The Krols’ trees stand dark next door. Your sign, at least, is lit.' };
      } },
    { id:'thewidow', name:'Mrs. Abernathy', winter:true,
      scene:[ 'Mrs. Abernathy, eighty if she’s a day, keeps her December appointment.',
              '“Room 12, dear — Harold and I took it every December for forty years. The 1989 rate?”' ],
      choices:[
        { key:'old', label:'Room 12 at the 1989 rate — $40',
          terms:'The honeymoon room at a dead decade’s price. Some appointments a house keeps because keeping them is what it’s for.',
          done:'You gave Mrs. Abernathy Room 12 at the 1989 rate. She touched the door frame on her way in, the way other people touch a headstone, or a dance floor.' },
        { key:'card', label:'Room 12 at the card — times have changed',
          terms:'The room at today’s price. She’ll pay it fair — and carry home a different thing than she brought.',
          done:'Mrs. Abernathy paid the card for Room 12 without a murmur, and counted it out in bills folded since before you were born.' } ],
      answer(g, key){
        const r12 = g.rooms.find(r => r.id === 12);
        if (!r12 || r12.state !== 'ready') return { error:'Room 12 doesn’t stand ready tonight.' };
        r12.state = 'occupied';
        r12.guest = { name:'Mrs. Abernathy', segment:'tourist', nightsLeft:1,
          ratePaid: key === 'old' ? 40 : rateFor(g, r12),
          dirtAtCheckIn: r12.dirt, waitScore: 94, trait: null, returning: true, visits: 40,
          recovery: key === 'old' ? 12 : 0, challenge: null, dealStay: false, dealNights: 0, rowdyDone: false, momentStay: true };
        g.stats.guests++;
        if (key === 'old'){
          scheduleMoment(g, 5, { kind:'review', id:'widow-post', stars:5, name:'Mrs. Abernathy',
            text:'Forty-one Decembers, and the Starlight kept my rate and my room. Harold is gone and the price of everything else has doubled. Some houses remember what they’re for.',
            line:'A card came for the wall in a hand like pressed flowers. Five stars, and every one of them forty years deep.' });
          return { ok:true, line:'Mrs. Abernathy took Room 12 at the 1989 rate, and the house kept its appointment.' };
        }
        scheduleMoment(g, 5, { kind:'review', id:'widow-card', stars:3, name:'Mrs. Abernathy',
          text:'Room 12 is Room 12 still, and the bed is good. The rate is the rate now, and I paid it. A house is a business, I suppose. It didn’t used to feel like only that.',
          line:'Mrs. Abernathy’s card is on the wall. It is fair about the room, and it reads like the end of something.' });
        return { ok:true, line:'Mrs. Abernathy took Room 12 at the card, and was gone before the coffee, as promised.' };
      } },
  ];
  const ALL_MOMENTS = MOMENTS.concat(WINTER_MOMENTS);
  function answerMoment(g, key){
    ensureSeason(g);
    const m = g.moment;
    if (!m || m.answered) return { error: 'No moment is waiting at the desk.' };
    const def = ALL_MOMENTS.find(x => x.id === m.id);
    if (!def || !def.choices.some(c => c.key === key)) return { error: 'That is not an answer the desk can give.' };
    const res = def.answer(g, key);
    if (!res || res.error) return res || { error: 'That will not work.' };
    m.answered = key;
    if (res.line) pushMomentLine(g, res.line);
    return { ok: true, outcome: key };
  }
  // The scheduled consequences come due at settlement: money folds
  // into the night's taking (the register names it, and the audit
  // carries its own row), a card goes up on the wall with an ordinary
  // review's pull on the stars, and a word set travelling starts with
  // tomorrow's road. Returns are not settled here — they walk in at
  // the queue's making, like anyone. A chance consequence is rolled
  // by hash at its landing, the way the ticket is dealt: the desk
  // chose the gamble, not the outcome.
  function settleMomentFx(g){
    if (!Array.isArray(g.momentFx) || !g.momentFx.length) return 0;
    let money = 0;
    const keep = [];
    for (const f of g.momentFx){
      if (f.night !== g.night || f.kind === 'return'){ keep.push(f); continue; }
      if (f.chance != null && ticketHash(g, 'momentfx' + f.id) >= f.chance){ if (f.altLine) pushMomentLine(g, f.altLine); continue; }
      if (f.kind === 'money') money += f.amount || 0;
      else if (f.kind === 'review'){
        g.rating = clamp(g.rating + 0.12 * ((f.stars || 3) - g.rating), 1.5, 5);
        if (!g.reviewWall) g.reviewWall = [];
        g.reviewWall.push({ night: g.night, name: f.name, stars: f.stars, text: f.text, worst: 'match', moment: true });
        while (g.reviewWall.length > 60){ const ix = g.reviewWall.findIndex(e => !e.inspector); if (ix < 0) break; g.reviewWall.splice(ix, 1); }
        g.stats.reviews++; if (f.stars === 5) g.stats.fiveStarReviews++; if (f.stars === 1) g.stats.oneStarReviews++;
      }
      else if (f.kind === 'word') g.momentWord = { seg: f.seg, mult: f.mult, from: g.night + 1, until: g.night + (f.nights || 4) };
      if (f.line) pushMomentLine(g, f.line);
    }
    g.momentFx = keep;
    return roundMoney(money);
  }

  function closeDesk(g){
    // The desk closes once, from the desk (the debug team's catch: a
    // morning call settled a phantom night out of an empty queue).
    if (g.over) return { error: 'The season is over.' };
    if (g.phase !== 'arrivals') return { error: 'The desk is not open.' };
    settleRegular(g);
    settleNamed(g);
    g.moment = null; // Moments Pass: a moment unanswered drives on with the rest of the line — the story was offered, not owed
    // A knock nobody answered answers itself, and not in your favour.
    if (g.incident && !g.incident.resolved){
      const room = g.rooms.find(r => r.id === g.incident.roomId);
      if (room && room.guest) room.guest.recovery = -14;
    }
    g.incident = null;
    for (const a of g.queue) if (a.group && g.parties && g.parties[a.group]) g.parties[a.group].expected--;
    const walked = g.queue.filter(a => a.reserved);
    if (walked.length){ if (!g.walkedTonight) g.walkedTonight = [];
      for (const a of walked) g.walkedTonight.push({ name: a.name, segment: a.segment });
      g.stats.walked = (g.stats.walked || 0) + walked.length; }
    g.stats.turnedAway += g.queue.length - walked.length;
    g.queue = [];
    return resolveNight(g);
  }

  function scoreStay(g, room, occCount, occIds){
    const guest = room.guest, s = SEGMENTS[guest.segment];
    let neighbourBurden = 0;
    if (occIds){
      for (const nid of [room.id - 1, room.id + 1]){
        if (!occIds.has(nid)) continue;
        const nb = g.rooms.find(r => r.id === nid);
        let nbBase = (nb && nb.finish === 'quiet') ? 0.5 : 1;
        if (nb && nb.guest) nbBase *= (SEGMENTS[nb.guest.segment].loud || 1); // Pass J5: noise is per-type now
        neighbourBurden += nbBase;
      }
    }
    const ev = activeEvent(g, g.night);
    let noise = 88 - Math.max(0, occCount - 4) * 5 - neighbourBurden * 6 + rf(g, -5, 5);
    if (ev && ev.noiseAll) noise -= ev.noiseAll;
    if (ev && ev.noiseRoad && room.id <= 4) noise -= ev.noiseRoad;
    const qk = QUIRKS[room.quirk];
    if (qk && qk.noise) noise += qk.noise;
    if (room.finish === 'quiet') noise += 10;
    if (room.history === 'writer') noise += 5; // Expansion Pass 1: the writer's room keeps its quiet
    if ((room.fittings || []).includes('curtains')) noise += 8;
    noise = 100 - (100 - noise) * (s.tol || 1); // Pass J5: tolerance is per-type — a trucker shrugs off what ends a tourist's night
    if (g.staff && g.staff.watch === 'petra') noise += 4 + (personLevel(g, 'petra') - 1); // her quiet rounds
    if (beatActive(g, 'closure') && beatStance(g, 'closure') === 'crew' && guest.segment !== 'crew') noise -= 5; // Designer Pass 5: the bridge crew's boots at 5 a.m.
    let amen = g.amenities + plantAmenity(g) + rf(g, -4, 4);
    if (plantBroken(g, 'heater')) amen -= 6;
    if (plantBroken(g, 'ice')) amen -= 2;
    const wxId = weatherFor(g, g.night).id; // Weather Pass: the night's sky, read once for the judging
    if (hasUpgrade(g, 'pool') && plantFactor(g, 'pool') > 0 && poolRooms(g).includes(room.id)) amen += wxId === 'storm' ? 0 : wxId === 'heat' ? 9 : 5; // Pass J7: beside the pool — Weather Pass: shut in a storm, the making of the stay in heat
    if (hasUpgrade(g, 'breakfast') && room.id <= 2) amen += 4; // Pass J7: beside the breakfast nook
    if (hasTown(g, 'drivein') && (guest.segment === 'family' || guest.segment === 'tourist')) amen += 2; // Pass J10: a night at the pictures counts
    amen += trackLvl(g, 'breakfast') * (['family', 'tourist', 'longstay'].includes(guest.segment) ? 4 : 2); // Hotel Ideas 4: the segments that eat, fed
    if (wxId === 'heat' && !hasUpgrade(g, 'ac')) amen -= 12; // Weather Pass: the Heat Wave's old amenity bite, owned by the weather now — a weak AC judged hard on any heat night
    if (hasUpgrade(g, 'pool') && plantFactor(g, 'pool') > 0){
      if (wxId === 'storm') amen -= 9; // the pool stands shut in a storm — its plaster earns little tonight (9, not the full 12: the deck and the blue are still there to look at, and the suite's desk-rating gate prices the difference)
      else if (wxId === 'heat') amen += 4; // and on a heat night it is half the reason they stopped
    }
    const dirtIn = guest.serviced ? Math.max(0, guest.dirtAtCheckIn - 25) : guest.dirtAtCheckIn; // Pass J6: the towel run shows at checkout
    const dirtJudged = dirtIn * (1 + 0.03 * segLevel(g, guest.segment)); // Pass J11: a loyal road notices dirt deeper (3% a level — tuned in-pass: 6% taxed the best houses out of Legend range)
    // Expansion Pass 1: the room's past, in the judging — the low room
    // in a storm, the shower that will not behave (settled for good by
    // the rainfall fitting), a room left standing until it went stale.
    let histCond = 0;
    if (room.history === 'shower') histCond += (room.fittings || []).includes('shower') ? 3 : -8;
    if (room.history === 'flood' && stormNight(g)) histCond -= 14;
    if (room.stale) histCond -= 8;
    const comp = {
      clean: 100 - dirtJudged,
      condition: clamp(room.condition + histCond + (room.tier === 'renovated' ? 8 : 0) + (room.finish === 'plush' ? 8 : 0) + ((room.fittings || []).includes('shower') ? 3 : 0) + 4 * trackLvl(g, 'rooms'), 0, 100), // the Rooms: kept counts
      wait: clamp(guest.waitScore + 5 * trackLvl(g, 'lobby'), 0, 100), // the Lobby: the wait, forgiven
      amenities: clamp(amen, 0, 100),
      noise: clamp(noise, 30, 100),
      match: matchScore(g, room, guest)
    };
    // Designer Pass 3: the house's name in the judging — your kind
    // feels the fit of the place; the closed door's kind never quite does.
    if (g.position && POSITIONS[g.position.id]){ const P = POSITIONS[g.position.id];
      if (guest.segment === P.seg) comp.match = clamp(comp.match + 8, 0, 100);
      else if (guest.segment === P.closed) comp.match = clamp(comp.match - 6, 0, 100); }
    const w = Object.assign({}, s.w);
    if (guest.wary && guest.memory && guest.memory.worst && w[guest.memory.worst]) w[guest.memory.worst] *= 1.6; // they are watching the thing that went wrong last time
    if (guest.trait === 'light-sleeper') w.noise *= 1.9;
    if (guest.trait === 'neat') w.clean *= 1.7;
    if (guest.trait === 'road-worn') w.amenities *= 1.6;
    let wSum = 0; for (const k of Object.keys(w)) wSum += w[k];
    let raw = 0; for (const k of Object.keys(w)) raw += (w[k] / wSum) * comp[k];
    const vf = clamp(Math.pow(s.ref * (1 + 0.03 * segLevel(g, guest.segment)) / guest.ratePaid, 0.65), 0.62, 1.12); // Pass J11: loyalty forgives the rate in the judging, too
    let score = raw * vf;
    if (guest.trait === 'easygoing') score += (72 - score) * 0.35;
    score += (guest.recovery || 0) + (guest.returning ? 4 : 0) + (guest.returning && guest.lastRoom && room.id === guest.lastRoom ? 3 : 0); // their old room, kept for them
    // Designer Pass 5: the beats in the judging — a house that rose
    // above a price war, or opened its doors in a storm, is remembered
    // kindly by the people who were there.
    if (beatActive(g, 'war') && beatStance(g, 'war') === 'rise') score += 3;
    if (beatActive(g, 'storm') && beatStance(g, 'storm') === 'shelter') score += 5;
    score = clamp(score, 0, 100);
    // A party judges as a party: the disposition colours everyone, and
    // each later score leans toward the family's own running average —
    // one bad room sours cousins three doors down.
    if (guest.group && g.parties && g.parties[guest.group]){
      const P = g.parties[guest.group];
      score += P.disp;
      if (P.scores.length){ const avg = P.scores.reduce((a, b) => a + b, 0) / P.scores.length;
        score += (avg - score) * 0.30; }
      score = clamp(score, 0, 100);
    }
    let stars = score >= 85 ? 5 : score >= 70 ? 4 : score >= 55 ? 3 : score >= 40 ? 2 : 1;
    // A comped night is a kept promise: the guest may not have loved it, but
    // they do not post the savage review — and a regular does not strike out.
    if (guest.compProtected && stars < 3) stars = 3;
    let worst = 'clean', best = 'clean';
    for (const k of Object.keys(comp)){ if (comp[k] < comp[worst]) worst = k; if (comp[k] > comp[best]) best = k; }
    return { comp, score, stars, worst, best };
  }

  function inspReviewText(stars){ // the Guide's man writes like the Guide
    if (stars >= 5) return 'Professionally run. The room immaculate, the desk unhurried, the coffee hot before it was asked for. The Starlight is doing the old things properly.';
    if (stars === 4) return 'A sound house. The faults are small, and noted as small. The Guide will list it with confidence.';
    if (stars === 3) return 'Adequate in the particulars, wanting in the aggregate. The Guide lists it, without enthusiasm.';
    if (stars === 2) return 'The room was tired, and the desk tired with it. Standards have slipped since the last edition.';
    return 'Not listable in its present state. The Guide will say so, briefly.';
  }
  function inspVerdict(g){ // both visits in: what the season earned
    if (!g.insp) return null;
    if (g.insp.a.done !== g.insp.b.done){ const s = g.insp.a.done ? g.insp.a : g.insp.b;
      return { star: false, text: `The Guide's man slept here once this season and scored the house ${s.stars}. The second visit never landed — the Guide lists on two stays, or not at all.` }; }
    if (!g.insp.a.done) return null;
    const avg = (g.insp.a.stars + g.insp.b.stars) / 2;
    if (avg >= 4.5) return { star: true, text: `The Guide's men scored the house ${g.insp.a.stars} and ${g.insp.b.stars}. The Starlight keeps its star — the one on the sign is earned.` };
    if (avg >= 3.5) return { star: false, text: `The Guide's men scored the house ${g.insp.a.stars} and ${g.insp.b.stars}. Listed, with confidence — the star wants a stronger season.` };
    if (avg >= 2.5) return { star: false, text: `The Guide's men scored the house ${g.insp.a.stars} and ${g.insp.b.stars}. Listed, without enthusiasm. The star stays in the drawer.` };
    return { star: false, text: `The Guide's men scored the house ${g.insp.a.stars} and ${g.insp.b.stars}. Struck from the Guide for a year. The sign keeps its star; the book takes its own back.` };
  }
  function reviewText(g, segKey, stars, worst, best){
    const c = (g.content && g.content.reviewFragments) || DEF_FRAGMENTS;
    if (stars >= 4 && c[best] && c[best].good) return pick(g, c[best].good);
    if (stars <= 2 && c[worst] && c[worst].bad) return pick(g, c[worst].bad);
    if (stars === 3 && c.mid) return pick(g, c.mid);
    if (c[worst] && c[worst].bad && stars <= 3) return pick(g, c[worst].bad);
    return pick(g, DEF_FRAGMENTS.mid);
  }

  function maybeInspection(g){
    if (isWinter(g) ? g.night !== 38 : (g.night !== 30 && g.night !== 60)) return; // Winter Pass: one inspection in the cold, on night 38 — the county doesn't send him twice into that
    if (g.lastInspection && g.lastInspection.night === g.night) return;
    const recent = g.cleanLog.filter(e => e.night > g.night - 8 && e.night < g.night);
    let avg;
    if (recent.length) avg = recent.reduce((a, e) => a + e.clean, 0) / recent.length;
    else {
      const rs = g.rooms.map(r => r.guest ? 100 - r.guest.dirtAtCheckIn : 100 - r.dirt);
      avg = rs.reduce((a, b) => a + b, 0) / rs.length;
    }
    avg = Math.round(avg);
    if (avg < 45){
      g.cash = roundMoney(g.cash - 400);
      g.rating = clamp(g.rating - 0.3, 1.5, 5);
      applyCreditDraw(g);
      g.lastInspection = { night: g.night, avg, outcome: 'fine', fine: 400,
        text: `The inspector averaged the week's cleanliness at ${avg} — the rooms left standing dirty counted the same as the rest. Under 45 is a $400 fine and a word with the county — it came out of the till this morning, and the rating took the knock.` };
    } else if (avg >= 80){
      g.amenities = clamp(g.amenities + 3, 0, 110);
      g.stats.certificates++;
      g.lastInspection = { night: g.night, avg, outcome: 'certificate', fine: 0,
        text: `The inspector averaged the week's cleanliness at ${avg} and left a framed certificate for the office wall. The place reads better for it — amenities +3, for good.` };
    } else {
      g.lastInspection = { night: g.night, avg, outcome: 'pass', fine: 0,
        text: `The inspector averaged the week's cleanliness at ${avg}. Passed — nothing framed, nothing fined. The certificate wants 80; the fine waits under 45.` };
    }
  }

  // THE WORTH OF THE PLACE (2026-11-28, the Legend accounting): the
  // season's success is judged the way the tycoon field judges it —
  // company value, not the drawer. Cash is what keeps the doors open
  // (bankruptcy still reads the cash alone); worth is what the summer
  // is graded on: the drawer plus everything standing, at the prices
  // printed on the cards it was bought from. Every input is a record
  // the sim already keeps — no new state, and a player can check the
  // figure against their own receipts.
  function buildValueOf(g){
    let v = 0;
    for (let i = 0; i < (g.expansions || 0) && i < EXPANSIONS.length; i++) v += EXPANSIONS[i].cost;
    for (const id of (g.upgrades || [])){ const u = UPGRADES.find(x => x.id === id); if (u) v += u.cost; }
    for (const r of (g.rooms || [])){
      if (r.tier === 'renovated') v += 950;
      if (r.klass === 'deluxe') v += 250; else if (r.klass === 'suite') v += 600; // Hotel Pass 2: the finer floors stand in the walls
      for (const f of (r.fittings || [])) if (FITTINGS[f]) v += FITTINGS[f].cost;
    }
    for (const pid of Object.keys(g.plant || {})){ const p = PLANT[pid]; if (p && p.cost) v += p.cost; }
    for (const id of (g.town || [])){ const t = TOWN.find(x => x.id === id); if (t) v += t.cost; }
    for (const id of Object.keys(g.forecourt || {})){ const t = FORE.find(x => x.id === id); if (t && g.forecourt[id]) v += t.cost; }
    return v;
  }
  // Net of the credit line, the way RCT's company value nets the loan:
  // money drawn is not money owned.
  function worthOf(g){ return Math.round(g.cash) - Math.round(g.credit || 0) + buildValueOf(g); }

  function computeEnding(g){
    ensureSeason(g);
    const cash = Math.round(g.cash), rating = g.rating;
    // The ending is graded on the same worth as everywhere else —
    // worthOf, net of the credit line (Ledger round-2 L2-D1: this was
    // cash + walls gross, grading borrowed money as the player's own).
    const walls = buildValueOf(g), worth = worthOf(g);
    const W = isWinter(g), sw = W ? 'winter' : 'summer';
    let tier, title, text;
    if (worth >= 30000 && rating >= 4.2){ tier = 'legend'; title = 'Starlight Legend';
      text = W ? 'Count the drawer and count the walls and the winter comes to a number worth framing. The board is kind, and the star over the house is the one drivers plan their night around — in the cold months, when a lit sign is a promise. You did not just keep the Starlight — you wintered it, and made it the stop.'
               : 'Count the drawer and count the walls and the summer comes to a number worth framing. The board is kind, and the star over the house is the one drivers plan their night around. You did not just keep the Starlight — you made it the stop.'; }
    else if (worth >= 20000 && rating >= 3.5){ tier = 'saved'; title = 'Season Saved';
      text = W ? 'The Starlight comes through the winter worth more standing than it started, with its name in good standing on a road that forgets nothing. The mortgage company sends statements, not warnings.'
               : 'The Starlight comes through the summer worth more standing than it started, with its name in good standing. The mortgage company sends statements, not warnings.'; }
    else if (worth >= 8000){ tier = 'scraped'; title = 'Scraped By';
      text = W ? 'The sign stays lit and the deed stays yours — barely. Another winter like this one and the arithmetic changes, but this winter, you held.'
               : 'The sign stays lit and the deed stays yours — barely. Another summer like this one and the arithmetic changes, but this summer, you held.'; }
    else { tier = 'bank'; title = 'The Bank Takes the Sign';
      text = W ? 'The season ends with the numbers where they are. The bank is patient right up until it is not, and this was the winter it stopped being patient.'
               : 'The season ends with the numbers where they are. The bank is patient right up until it is not, and this was the summer it stopped being patient.'; }
    const st = g.stats, trophies = [];
    if (st.fullHouses >= 10) trophies.push({ name: 'Full House Habit', text: `${st.fullHouses} nights with every door sold.` });
    if (st.certificates >= 2) trophies.push({ name: 'Clean Sheet', text: 'Both inspections ended with a framed certificate.' });
    else if (st.certificates === 1) trophies.push({ name: 'Framed Certificate', text: 'An inspector left something for the office wall.' });
    if (st.returners >= 10) trophies.push({ name: 'The Regulars’ Place', text: `${st.returners} stays were people coming back.` });
    if (g.rooms.length >= 32) trophies.push({ name: 'The Whole House', text: `Thirty-two rooms by ${sw}’s end.` });
    if (W) trophies.push({ name: 'Through the Deep Cold', text: 'The house stood open all seventy nights of it — boiler lit, doors unlocked, the road’s only warm mile.' });
    if ((st.maxCredit || 0) === 0) trophies.push({ name: 'Never Borrowed', text: 'The credit line stayed in its envelope all season.' });
    if (st.lowestRatingAfter20 !== null && st.lowestRatingAfter20 < 2.9 && rating >= 3.8)
      trophies.push({ name: 'The Comeback', text: `Down to ${st.lowestRatingAfter20.toFixed(1)}★ and back up to ${rating.toFixed(1)}★.` });
    if (st.fiveStarReviews >= 25) trophies.push({ name: 'Five-Star Wall', text: `${st.fiveStarReviews} five-star reviews pinned to the board.` });
    { const iv = inspVerdict(g); if (iv && iv.star) trophies.push({ name: 'The Guide’s Star', text: iv.text }); }
    if (st.incidentsHandled >= 6) trophies.push({ name: 'Calm Hands', text: `${st.incidentsHandled} knocks at the desk, seen to in person.` });
    if (g.upgrades.length >= 8) trophies.push({ name: 'Kept Improving', text: `${g.upgrades.length} lines of the catalog, bought and bolted on.` });
    return { tier, title, text, cash, rating, trophies, walls, worth, inspVerdict: inspVerdict(g) };
  }

  function resolveNight(g){
    const ratingStart = g.rating;
    const occRooms = g.rooms.filter(r => r.state === 'occupied');
    const occ = occRooms.length;
    const occIds = new Set(occRooms.map(r => r.id));
    let revenue = 0; for (const r of occRooms) revenue += r.guest.ratePaid;
    const roomRevenue = revenue;
    const vendingRevenue = hasUpgrade(g, 'vending') ? roundMoney(1.6 * occ * plantFactor(g, 'vending')) : 0;
    revenue = roundMoney(revenue + vendingRevenue);
    // Pass J12: the forecourt trades on its own account.
    let foreRevenue = 0; const foreLines = [];
    if (g.forecourt && occ > 0){
      if (g.forecourt.shop && g.shop && g.shop.stock > 0){
        const units = Math.min(g.shop.stock, Math.round(occ * (SHELF_TAKE[g.shop.price] || 0.7) * (0.85 + ticketHash(g, 'shop') * 0.3)));
        if (units > 0){ g.shop.stock -= units; foreRevenue += units * g.shop.price; foreLines.push(`The shop sold ${units} off the shelf at $${g.shop.price} — $${units * g.shop.price}, with ${g.shop.stock} left in the back.`); }
      }
      if (g.forecourt.pump){
        const mode = (g.pump && g.pump.mode) || 'match';
        const take = Math.round((14 + 3.5 * occ) * PUMP_MODES[mode].mult * (0.85 + ticketHash(g, 'pump') * 0.3));
        foreRevenue += take; foreLines.push(`The pump took $${take}, ${PUMP_MODES[mode].label}.`);
      }
      if (g.forecourt.wash){
        const washes = Math.floor(occ * 0.35 * (0.7 + ticketHash(g, 'wash') * 0.6));
        if (washes > 0){ foreRevenue += washes * 6; foreLines.push(`The wash ran ${washes} car${washes === 1 ? '' : 's'} through — $${washes * 6}.`); }
      }
    }
    foreRevenue = roundMoney(foreRevenue);
    const pieRevenue = hasUpgrade(g, 'piewindow') ? (g.vouchersTonight ? 0 : roundMoney(3.4 * occ)) : 0; // Pass J10: voucher nights, they eat at the diner. Fix Pass 1: the drip rose to meet the voucher halfway
    const voucherRevenue = (hasTown(g, 'piecase') && g.vouchersTonight) ? roundMoney(3.5 * occ) : 0; // Pass J10. Fix Pass 1: $5 → $3.50 — the free toggle no longer eats the pie window whole
    let petRevenue = 0;
    if (hasUpgrade(g, 'pets')){ for (let i = 0; i < occ; i++) if (rnd(g) < 0.18) petRevenue += 12; petRevenue = roundMoney(petRevenue); }
    revenue = roundMoney(revenue + pieRevenue + petRevenue + voucherRevenue + foreRevenue);
    // Pass P1: a scout's deposit taken at the desk is income like any
    // other, and the register says what the phone did with the night.
    const phoneDeposit = (g.phone && g.phone.status === 'taken' && g.phone.kind === 'scout') ? g.phone.deposit : 0;
    if (phoneDeposit) revenue = roundMoney(revenue + phoneDeposit);
    // Moments Pass: tonight's due consequences settle with the night —
    // money into the taking, cards onto the wall, words onto the road.
    const momentMoney = settleMomentFx(g);
    if (momentMoney) revenue = roundMoney(revenue + momentMoney);
    // Pass J6: a sent room-service ticket settles tonight — the price on
    // the bill, the cost out of the kitchen, and the guest remembers it
    // kindly when the stay is scored.
    let serviceCost = 0, serviceLine = '';
    if (g.serviceTicket && g.serviceTicket.status === 'sent'){
      const t = g.serviceTicket;
      revenue = roundMoney(revenue + t.price);
      serviceCost = t.cost;
      const tRoom = g.rooms.find(r => r.id === t.roomId);
      if (tRoom && tRoom.guest && tRoom.guest.name === t.name) tRoom.guest.recovery += 8;
      serviceLine = `${t.name} in Room ${t.roomId} sent up ${t.item} — $${t.price} on the bill, $${t.cost} out of the kitchen.`;
    }
    const regularLine = g.regularLine || ''; g.regularLine = null;
    const namedLines = Array.isArray(g.namedLines) ? g.namedLines.slice() : []; g.namedLines = null;
    // Designer Pass 5: the beat, written into the night's register.
    let beatLine = '';
    if (beatActive(g, 'war')){ const st = beatStance(g, 'war'); beatLine = `The price war — night ${g.night - BEATS.war.from + 1} of 7. ${st === 'match' ? 'You are matching the Inn, dollar for dollar.' : st === 'rise' ? 'You are rising above it, and the road can see you doing it.' : 'You are holding your nerve.'}`; }
    else if (beatActive(g, 'closure')){ beatLine = beatStance(g, 'closure') === 'crew' ? 'The road is closed at the bridge, and the crew is in — boots at five, and the till is steady.' : 'The road is closed at the bridge. The highway’s silence is total.'; }
    else if (beatActive(g, 'storm')){ beatLine = beatStance(g, 'storm') === 'shelter' ? 'The long storm — and the Starlight’s doors stand open to the stranded.' : 'The long storm — the house rides it out, and the stranded pay for the roof.'; }
    let phoneLine = '';
    if (g.phone && g.phone.status === 'taken'){
      if (g.phone.kind === 'wedding') phoneLine = `The phone: the ${g.phone.party} wedding took ${g.phone.filled || 0} room${g.phone.filled === 1 ? '' : 's'} at $${g.phone.rate} a door.`;
      else if (g.phone.kind === 'bus') phoneLine = `The phone: the broken-down bus sent ${g.phone.added || 0} more parties to the line.`;
      else if (g.phone.kind === 'scout') phoneLine = `The phone: the location scout put ${g.phone.rooms} rooms on the books for night ${g.phone.night}, at $${g.phone.rate} a door.`;
    }
    const blockLine = g.blockFilled ? `The film crew kept the scout's promise — ${g.blockFilled.rooms} room${g.blockFilled.rooms === 1 ? '' : 's'} at $${g.blockFilled.rate} a door.` : '';
    g.blockFilled = null;
    ensureSeason(g);
    g.stats.roomNights += occ;
    g.stats.possibleRoomNights += g.rooms.length;
    if (occ === g.rooms.length && occ > 0) g.stats.fullHouses++;

    const wear = hasUpgrade(g, 'ac') ? 0.3 : 0.6;
    const checkouts = [];
    const judgeTally = { worst: {}, best: {} };
    const snowboundNames = [];
    for (const room of occRooms){
      // Winter Pass: on a snow night, some of tonight's leavers simply
      // cannot leave — the road is shut, the car is a white lump, and
      // the room is theirs another night at the rate they came in on.
      // Hash-dealt like everything the stream must not know.
      if (snowNight(g) && room.guest.nightsLeft === 1 && !room.guest.snowbound && ticketHash(g, 'snowin' + room.id) < 0.35){
        room.guest.snowbound = true;
        room.guest.nightsLeft = 2; // the decrement below leaves them one more night in house
        snowboundNames.push(room.guest.name);
      }
      room.guest.nightsLeft--;
      if (room.guest.nightsLeft > 0){
        room.condition = clamp(Math.round((room.condition - wear * (room.finish === 'plush' ? 0.5 : 1)) * 10) / 10, 35, 100);
        continue;
      }
      const guest = room.guest;
      const sc = scoreStay(g, room, occ, occIds);
      if (guest.group && g.parties && g.parties[guest.group]) // the party's
        g.parties[guest.group].scores.push(Math.round(sc.score)); // book: every member's stay, kept for the one verdict
      const s = SEGMENTS[guest.segment];
      let review = null;
      let postP = s.post;
      if (guest.trait === 'chatty') postP *= 1.6;
      if (guest.trait === 'easygoing') postP *= 0.6;
      if (guest.returning) postP += 0.2;
      const posts = guest.group ? false : rnd(g) < (sc.stars <= 2 ? Math.max(postP, 0.75) : Math.min(postP, 0.95)); // a party member never posts alone — the verdict speaks for all of them
      const before = g.rating;
      if (posts){
        // The Guide's man pulls the rating like three guests in a trench coat.
        const pull = guest.inspector ? (1 - Math.pow(1 - 0.12, 3)) : 0.12;
        g.rating = clamp(g.rating + pull * (sc.stars - g.rating), 1.5, 5);
        review = { stars: sc.stars, text: guest.inspector ? inspReviewText(sc.stars) : reviewText(g, guest.segment, sc.stars, sc.worst, sc.best),
                   name: guest.name, segment: guest.segment, worst: sc.worst };
        g.stats.reviews++;
        if (sc.stars === 5) g.stats.fiveStarReviews++;
        if (sc.stars === 1) g.stats.oneStarReviews++;
        if (!g.reviewWall) g.reviewWall = [];
        g.reviewWall.push({ night: g.night, name: guest.name, stars: sc.stars, text: review.text, worst: sc.worst, inspector: !!guest.inspector });
        // The Guide's card is pinned: when the wall fills, the oldest
        // ordinary card comes down — his never does. (Designer Pass 2
        // debugging: the named regulars' extra cards were pushing his
        // marked card off the wall before the season could end.)
        while (g.reviewWall.length > 60){ const ix = g.reviewWall.findIndex(e => !e.inspector); if (ix < 0) break; g.reviewWall.splice(ix, 1); }
      }
      judgeTally.worst[sc.worst] = (judgeTally.worst[sc.worst] || 0) + 1;
      judgeTally.best[sc.best] = (judgeTally.best[sc.best] || 0) + 1;
      // Pass D1 (Show the judging): keep the six marks and name the
      // decider — the factor whose weighted shortfall cost the most
      // stars for THIS guest type, not merely the lowest raw mark.
      const compR = {}; for (const k of Object.keys(sc.comp)) compR[k] = Math.round(sc.comp[k]);
      let decider = sc.worst, dLoss = -1;
      for (const k of Object.keys(sc.comp)){ const loss = (s.w[k] || 0) * (100 - sc.comp[k]); if (loss > dLoss){ dLoss = loss; decider = k; } }
      checkouts.push({ roomId: room.id, name: guest.name, segment: guest.segment,
                       stars: sc.stars, score: Math.round(sc.score), review,
                       comp: compR, worst: sc.worst, best: sc.best, decider,
                       ratingBefore: before, ratingAfter: g.rating, inspector: !!guest.inspector });
      // Expansion Pass 1: the room remembers the night. A second
      // five-star card out of the same door gives the room a name the
      // road asks for — and when a past decided the card, either way,
      // the register says so.
      if (sc.stars === 5){ room.glow = (room.glow || 0) + 1;
        if (room.glow === 2) pushHistLine(g, `Room ${room.id} has a name now — two five-star nights out of that door, and the road has started asking for it.`); }
      const hNote = historyNote(g, room, sc, decider);
      if (hNote) pushHistLine(g, hNote);
      if (guest.inspector && g.insp){ // the visit is on the Guide's books now
        for (const slot of [g.insp.a, g.insp.b]) if (slot.placed && !slot.done){ slot.done = true; slot.stars = sc.stars; break; }
      }
      // The guest book remembers everyone who stayed the course of a visit.
      if (!g.guestBook) g.guestBook = [];
      const bi = g.guestBook.findIndex(e => e.name === guest.name && e.segment === guest.segment);
      if (guest.returning && sc.stars <= 2){ if (bi >= 0) g.guestBook.splice(bi, 1); }
      else if (bi >= 0){ const e = g.guestBook[bi]; e.visits++; e.lastStars = sc.stars; e.lastScore = Math.round(sc.score); e.lastNight = g.night; e.lastRoom = room.id; e.lastWorst = sc.worst; if (guest.trait) e.trait = guest.trait; }
      // (and below, the house's old rule stands: a returner who leaves at
      // two stars or worse is struck from the book entirely — that removal
      // IS the burn. There is no third chance to give.)
      else g.guestBook.push({ name: guest.name, segment: guest.segment, visits: 1, lastStars: sc.stars, lastScore: Math.round(sc.score), lastNight: g.night, lastRoom: room.id, lastWorst: sc.worst, trait: guest.trait || null });
      // Challenge guests (Pass F2): a happy stay — four stars or better —
      // is a kept promise. Two of them, and their business with the desk
      // is done: the unlock is theirs to give, and it is given for good.
      if (guest.challenge){
        ensureSeason(g);
        const cst = g.challenges[guest.challenge];
        const cc = CHALLENGES[guest.challenge];
        if (cst && cc && !cst.done){
          cst.stays++;
          if (sc.stars >= 4){
            cst.happy++;
            if (cst.happy >= cc.goal){ cst.done = true; g.challengeNote = { night: g.night + 1, text: cc.note }; }
          }
        }
      }
      g.cleanLog.push({ night: g.night, clean: 100 - guest.dirtAtCheckIn });
      room.condition = clamp(Math.round((room.condition - wear * (room.finish === 'plush' ? 0.5 : 1)) * 10) / 10, 35, 100);
      room.dirt = clamp(Math.round((45 + rnd(g) * 35 + s.dirtMod + (weatherFor(g, g.night).id === 'rain' ? 8 : 0)) * (KLASS_DIRT[room.klass || 'standard'] || 1)), 30, 95); // Hotel Pass 2: finer rooms, harder lived in. Weather Pass: a rain night tracks mud through every checkout
      if (room.history === 'flood' && stormNight(g)){ room.dirt = Math.max(room.dirt, 70); pushHistLine(g, `The low room took water in the night — Room ${room.id} stands soaked through, and wants the deep clean tomorrow.`); } // Expansion Pass 1: the creek came under the door
      if (g.staff && g.staff.hk && g.shifts && g.shifts.hk === 'evening') room.dirt = Math.round(room.dirt * 0.6); // the evening turn-down
      room.state = 'dirty'; room.guest = null;
      g.stats.checkouts++;
    }

    // Hotel Ideas 3: a party fully out of the house leaves ONE verdict —
    // its average stay, starred once, pulling the rating with the weight
    // of the whole party behind a single card.
    let groupLine = '';
    if (g.parties){
      const GTEXT = { 5: 'They looked after the lot of us. Every room ready, nobody kept waiting. We will be back with more of us.',
        4: 'A good house for a crowd. Small things went wrong and were put right in front of us.',
        3: 'Half of us slept fine. The other half have notes.',
        2: 'A party is only as happy as its worst room, and ours was tired. The desk heard about it at length.',
        1: 'We came as a party and left as a warning to other parties.' };
      for (const P of Object.values(g.parties)){
        if (P.posted || !P.scores.length) continue;
        if (g.rooms.some(r => r.guest && r.guest.group === P.name)) continue; // still in house
        P.posted = true;
        const avg = P.scores.reduce((a, b) => a + b, 0) / P.scores.length;
        const stars = avg >= 85 ? 5 : avg >= 70 ? 4 : avg >= 55 ? 3 : avg >= 40 ? 2 : 1;
        const wgt = Math.min(P.scores.length, 6);
        g.rating = clamp(g.rating + (1 - Math.pow(1 - 0.12, wgt)) * (stars - g.rating), 1.5, 5);
        if (!g.reviewWall) g.reviewWall = [];
        g.reviewWall.push({ night: g.night, name: P.name + ' party', stars, text: GTEXT[stars], worst: 'group', group: true });
        if (g.reviewWall.length > 60) g.reviewWall.shift();
        g.stats.reviews++; if (stars === 5) g.stats.fiveStarReviews++; if (stars === 1) g.stats.oneStarReviews++;
        groupLine = `The ${P.name} party's verdict — ${stars} star${stars === 1 ? '' : 's'} for ${P.scores.length} room${P.scores.length === 1 ? '' : 's'} over ${P.nights} night${P.nights === 1 ? '' : 's'}: “${GTEXT[stars]}”`;
      }
    }
    // Hotel Ideas 2: the walks settle. $95 to the Suites for the room,
    // $15 for the cab, and a one-star card that always posts — a walked
    // guest writes. The rating takes the ordinary pull toward one star.
    const walkedList = g.walkedTonight || []; g.walkedTonight = null;
    let walkCost = 0;
    for (const w of walkedList){
      walkCost += 110;
      g.rating = clamp(g.rating + 0.12 * (1 - g.rating), 1.5, 5);
      if (!g.reviewWall) g.reviewWall = [];
      g.reviewWall.push({ night: g.night, name: w.name, stars: 1, walked: true, worst: 'walked',
        text: 'Booked ahead, drove in at dusk, and was told the room was gone. The Starlight paid the Suites to take me in. I will remember it for that.' });
      if (g.reviewWall.length > 60) g.reviewWall.shift();
      g.stats.reviews++; g.stats.oneStarReviews++;
    }
    const walkLine = walkedList.length ? `Walked: ${walkedList.map(w => w.name).join(', ')} — $95 a door to the Suites and $15 for the cab, and a one-star card apiece for the wall.` : '';
    if (g.handymanTonight) for (const r of g.rooms) r.condition = clamp(r.condition + 1, 0, 100);
    // Winter Pass: the deep cold takes its toll in the small hours.
    // On the coldest nights a room's pipes can burst — an empty room
    // is a cold room, and cold rooms burst; a slept-in room's warmth
    // is some protection, and the low room by the creek, the cold's
    // own door, goes first and worst. Hash-dealt per room, so the
    // morning's register is the first anyone hears of it. The damage
    // is honest damage: condition knocked hard, the room standing in
    // water, a real clean wanted before anyone sleeps there again.
    let freezeLine = '';
    if (isWinter(g) && coldLevel(g, g.night) === 2){
      const burst = [];
      for (const room of g.rooms){
        const p = room.history === 'flood' ? 0.16 : (room.state === 'occupied' ? 0.03 : 0.06);
        if (ticketHash(g, 'freeze' + room.id) < p){
          room.condition = clamp(room.condition - 14, 35, 100);
          room.dirt = Math.max(room.dirt, 55);
          if (room.state === 'ready') room.state = 'dirty';
          burst.push(room.id);
          if (room.history === 'flood') pushHistLine(g, `The low room froze in the night — the creek door is the cold’s door too, and Room ${room.id} stands in burst-pipe water, wanting the deep clean and the plumber’s opinion.`);
        }
      }
      if (burst.length) freezeLine = `The deep cold took its toll in the small hours — pipes burst in Room${burst.length > 1 ? 's' : ''} ${burst.join(', ')}. Water everywhere, the condition knocked hard, and a real clean wanted before anyone sleeps there.`;
    }
    const plan = g.lastPlan || { minutesUsed: 0, extraCleaner: false };
    const evNow = activeEvent(g, g.night);
    const costs = {
      mortgage: mortgageOf(g),
      utilities: roundMoney((16 + 6.5 * occ) * (WX_UTIL[weatherFor(g, g.night).id] || 1) * (hasUpgrade(g, 'solar') ? 0.45 : 1)), // Weather Pass: the weather owns the meter now (WX_UTIL — heat and the cold bite, the rest run flat) — the calendar events' old utilities field is no longer read, so it is never counted twice
      housekeeping: roundMoney(plan.minutesUsed * HK_WAGE + (plan.extraCleaner ? EXTRA_COST : 0)),
      laundry: roundMoney(2.1 * occ * (hasUpgrade(g, 'laundry') ? 1 - 0.6 * plantFactor(g, 'laundry') : 1)),
      supplies: roundMoney(1.4 * occ)
    };
    if (walkCost) costs.walked = roundMoney(walkCost);
    // Winter Pass: the boiler is a line in the audit like any other —
    // per occupied room, by how deep the cold sits tonight. A mild
    // night costs nothing; the deep cold costs double the ordinary
    // cold, and the register's heating row is how the keeper sees it.
    if (isWinter(g)){ const hp = heatPerRoom(coldLevel(g, g.night)); if (hp > 0 && occ > 0) costs.heating = roundMoney(hp * occ); }
    if (hasUpgrade(g, 'breakfast')) costs.breakfast = roundMoney(0.9 * occ);
    if (trackLvl(g, 'breakfast')) costs.breakfastTrack = roundMoney(0.45 * trackLvl(g, 'breakfast') * occ); // Hotel Ideas 4: the counter runs every morning // Fix Pass 2: $3.80 ate the whole amenity gain — the worst buy in the game. The team's $1.90 still landed -$199 against their own test; $0.90 clears it (+396, win 0.61)
    if (g.handymanTonight) costs.handyman = handymanCost(g); // Pass J10: the garage owes you
    const staffWage = wageOf(g, 'hk') + wageOf(g, 'clerk') + wageOf(g, 'watch');
    if (staffWage) costs.staff = staffWage;
    if (serviceCost) costs.service = serviceCost;
    const mkt = mktCost(g); if (mkt) costs.marketing = mkt; // Pass J9: the word gets out, nightly
    // Insurance and the county are owed whether a single door sold or not —
    // the fixed nut an empty motel still pays, and the reason standing still
    // is a way to die, just a slower one.
    costs.insurance = 24;
    if (hasUpgrade(g, 'billboard')) costs.billboard = 13;
    if (g.credit > 0) costs.interest = roundMoney(Math.min(g.credit, 4000) * 0.0025 + Math.min(Math.max(0, g.credit - 4000), 2000) * 0.005 + Math.max(0, g.credit - 6000) * 0.0075);
    const costTotal = roundMoney(Object.values(costs).reduce((a, b) => a + b, 0));
    let profit = roundMoney(revenue - costTotal);
    g.cash = roundMoney(g.cash + profit);
    // Pass J13: the placards are judged at settlement — HERE, before the
    // credit draw and the bankruptcy snap below. The envelope is part of
    // the night's taking: a bounty earned tonight is in the till when the
    // bank decides, so a house it would have saved is saved whole, and the
    // register and the till agree to the cent. (The debug team's catch:
    // judged after the snap, the bounty landed on a till already snapped
    // to −$1,501 and the difference vanished silently.)
    let placardLine = '', placardBounty = 0;
    g.foreEarned = (g.foreEarned || 0) + foreRevenue;
    if (g.placards){
      const wonLines = [];
      for (const id of g.placards.dealt){
        if (g.placards.won[id]) continue;
        const p = PLACARDS.find(x => x.id === id);
        if (p && p.test(g, { revenue, checkouts, occ })){
          g.placards.won[id] = g.night;
          g.cash = roundMoney(g.cash + p.bounty);
          placardBounty += p.bounty;
          wonLines.push(`A placard comes down: ${p.name} — $${p.bounty} in an envelope from the highway association.`);
        }
      }
      placardLine = wonLines.join(' ');
      if (placardBounty) profit = roundMoney(profit + placardBounty);
    }
    g.stats.nights++; g.stats.revenue += revenue;
    if (g.stats.bestNightProfit === null || profit > g.stats.bestNightProfit) g.stats.bestNightProfit = profit;
    if (g.night >= 20) g.stats.lowestRatingAfter20 = g.stats.lowestRatingAfter20 === null ? g.rating : Math.min(g.stats.lowestRatingAfter20, g.rating);
    const creditDrawn = applyCreditDraw(g);
    // Pass D closes an old accounting hole: a draw used to cover only what
    // the line had left and quietly forgive the rest, so a motel could owe
    // money nobody collected. Now a night the cash and the line together
    // cannot cover is the night the bank takes the sign.
    if (g.cash < 0) g.cash = BANKRUPT_AT - 1;
    g.stats.peakCash = Math.max(g.stats.peakCash || 0, g.cash);
    g.cashHistory.push(g.cash);
    if (g.cashHistory.length > 120) g.cashHistory.shift();

    // Pass H5: the squeeze. The bank's cliff used to arrive unannounced —
    // fine, fine, fine, taken. Now the approach is a state of play: past
    // $6,000 on the line (or under water on cash) the phone rings more,
    // the desk's deals run meaner, and the register says where you stand
    // every night until you claw back out.
    const wasSqueezed = !!g.squeeze;
    g.squeeze = !g.tonight && (g.credit >= 6000 || g.cash < 0);
    let squeezeLine = '';
    if (g.squeeze && !wasSqueezed) squeezeLine = 'The squeeze is on: the line stands deep in the bank’s dearest money. The phone rings more now, the desk’s deals run meaner, and every night is a claw-back.';
    else if (g.squeeze) squeezeLine = `The squeeze holds — the line stands at $${g.credit.toLocaleString('en-US')} of $8,000. Rings are lifelines now; answer them like it matters, because it does.`;
    else if (wasSqueezed) squeezeLine = 'The line is back under $6,000 and the cash is your own again. The bank’s letters go back to being polite.';
    // Pass J2: the plant settles its wear after the night is scored — a
    // breakdown announced this morning bites tonight if it goes unrepaired.
    const plantBroke = settlePlant(g);
    let plantLine = '';
    if (plantBroke.length) plantLine = plantBroke.map(id => PLANT_BROKEN_LINES[id]).join(' ');
    else if (g.plant){
      let worst = null;
      for (const id of Object.keys(g.plant)){ const p = g.plant[id]; if (!p.broken && p.c < 40 && (!worst || p.c < g.plant[worst].c)) worst = id; }
      if (worst) plantLine = `The plant wants attention: the ${PLANT[worst].name.toLowerCase()} stands at ${Math.round(g.plant[worst].c)} and falling. A service in the catalog is cheaper than a breakdown.`;
    }
    // Pass J4: the roster learns. XP lands after the night is worked;
    // a level-up is named in the register the morning it lands.
    const levelUps = [];
    if (g.staff && g.people){
      for (const role of ['hk', 'clerk', 'watch']){
        const who = g.staff[role];
        if (!who || typeof who !== 'string') continue;
        if (!g.people[who]) g.people[who] = { xp: 0 };
        const before = personLevel(g, who);
        g.people[who].xp += occ >= 6 ? 2 : 1;
        const after = personLevel(g, who);
        if (after > before) levelUps.push(`${PEOPLE[who].name} has the run of the place a little more tonight — ${role === 'hk' ? 'housekeeper' : role === 'clerk' ? 'night clerk' : 'night watchman'}, level ${after}. The wage rises to $${wageOf(g, role)}, and the work shows it.`);
      }
    }
    const levelLine = levelUps.join(' ');
    // Staff Pass: the crew's hearts settle on the same night their
    // levels do — the load the plan laid on them, answered in mood,
    // strain, arcs, and (at the very bottom, always warned first) keys.
    settleCrew(g, occ);
    // Review pass: the adverts answer for themselves — whoever they
    // brought in tonight is counted at the desk, and named here.
    let mktLine = '';
    {
      const counts = {};
      for (const ch of (g.mktTonight || [])) counts[ch] = (counts[ch] || 0) + 1;
      const top = Object.entries(counts).sort((x, y) => y[1] - x[1])[0];
      if (top){
        const n = top[1], parties = n === 1 ? 'One party' : n + ' parties';
        if (top[0] === 'radio') mktLine = `The radio spot earned its keep — ${parties.toLowerCase()} came off the air tonight.`;
        else if (top[0] === 'paper') mktLine = `The county paper earned its keep — ${parties.toLowerCase()} read it and came tonight.`;
        else if (top[0].startsWith('campaign:')) mktLine = `The ${SEGMENTS[top[0].slice(9)].label} campaign earned its keep — it brought ${parties.toLowerCase()} in tonight.`;
      }
    }
    // Pass J11: the roads form their opinions at settlement — good turns
    // bank standing, poor ones spend it, and a delighted guest's name
    // goes in the referral book.
    let segLine = '';
    if (g.segXp){
      const ups = [];
      for (const c of checkouts){
        const rec = g.segXp[c.segment]; if (!rec) continue;
        const was = segLevel(g, c.segment);
        rec.xp = Math.max(0, rec.xp + (c.score >= 80 ? 2 : c.score >= 60 ? 1 : c.score < 40 ? -1 : 0));
        if (segLevel(g, c.segment) > was) ups.push(c.segment);
        if (c.score >= 80){
          const list = (g.referrers[c.segment] = g.referrers[c.segment] || []);
          if (!list.includes(c.name)){ list.push(c.name); if (list.length > 12) list.shift(); }
        }
      }
      if (ups.length) segLine = `Word of mouth: the ${SEGMENTS[ups[0]].label} road has taken to the place — it runs thicker now, and its people notice more.`;
    }
    // The placards themselves are judged earlier in this settlement, before
    // the bank's draw and the bankruptcy snap (see above) — only the
    // drew-once bookkeeping stays down here, past the draw it describes.
    if (g.credit > 0) g.drewOnce = true;
    // Expansion Pass 1: the rooms' pasts are drained HERE, below the
    // checkout loop — a name earned at midnight and a shower blamed on
    // a card are written during the settling, after the named lines
    // were taken at the top, and they belong to THIS night's register.
    const histLines = Array.isArray(g.histLines) ? g.histLines.slice() : []; g.histLines = null;
    const crewLines = Array.isArray(g.crewLines) ? g.crewLines.slice() : []; g.crewLines = null;
    const momentLines = Array.isArray(g.momentLines) ? g.momentLines.slice() : []; g.momentLines = null;
    const report = { night: g.night, dow: DOW_NAMES[dowOf(g.night)], revenue, roomRevenue, vendingRevenue, voucherRevenue, foreRevenue, foreLine: foreLines.join(' '), costs, costTotal,
                     profit, cashAfter: g.cash, occupied: occ, checkouts,
                     ratingAfter: g.rating, turnedAwayTotal: g.stats.turnedAway, droveOn: g.droveOn || 0,
                     phoneDeposit, momentMoney, phoneLine, blockLine, regularLine, namedLines, histLines, crewLines, momentLines, beatLine, squeezeLine, plantLine, levelLine, serviceLine, walkLine, groupLine,
                     creditDrawn, creditAfter: g.credit };
    if (segLine) report.segLine = segLine;
    { // Weather Pass: the register names the sky, so a hard night
      // reads as caused, not as luck. The line is the weather's own.
      const wxT = weatherFor(g, report.night);
      let wl = { clear:'Clear — an ordinary sky; the road was the road.',
                 rain:'Rain — walk-ins up, the pool quiet, and the rooms came back muddy.',
                 heat:'Heat — the pool earned its keep, and the meter ran hot.',
                 storm:'Storm — the highway emptied, the stranded paid, and the pool stood shut.',
                 cold:'Cold — the can’t-drive-on crowd, and a heating bill with opinions.',
                 snow:'Snow — the road thinned to the ones who must travel, and they paid gladly for a roof.' }[wxT.id];
      if (wxT.id === 'storm' && signDarkTonight(g, report.night) && g.signFix !== report.night) wl += ' The sign went dark in the blow — the road drove past a house it could not read.';
      else if (wxT.id === 'storm' && g.signFix === report.night) wl += ' The electrician’s morning work held — the sign burned through the blow.';
      if (wl) report.weatherLine = wl;
    }
    if (freezeLine) report.freezeLine = freezeLine;
    if (snowboundNames.length) report.snowLine = `${snowboundNames.join(', ')} couldn’t get out — the snow has the road, and ${snowboundNames.length === 1 ? 'they’re' : 'they are'} staying another night at the rate they came in on.`;
    if (mktLine) report.mktLine = mktLine;
    { // The rating ledger: the register says what moved the stars.
      const FACTOR_WORDS = { clean: 'the cleaning', condition: "the rooms' wear", wait: 'the wait at the desk', amenities: 'the amenities', noise: 'the noise', match: 'the room fit' };
      const posted = checkouts.filter(c => c.review);
      let ratingLine = '';
      if (posted.length){
        const avg = posted.reduce((a, c) => a + c.stars, 0) / posted.length;
        const delta = g.rating - ratingStart;
        const move = delta > 0.005 ? 'pulled them up' : delta < -0.005 ? 'dragged them down' : 'left them where they stood';
        ratingLine = `The stars: ${ratingStart.toFixed(1)} → ${g.rating.toFixed(1)} — ${posted.length} review${posted.length === 1 ? '' : 's'} posted tonight, averaging ${avg.toFixed(1)}★, ${move}.`;
        const topOf = t => Object.entries(t).sort((a, b) => b[1] - a[1])[0];
        const wTop = topOf(judgeTally.worst), bTop = topOf(judgeTally.best);
        if (bTop && bTop[1] >= 2 && bTop[1] >= checkouts.length / 2) ratingLine += ` ${FACTOR_WORDS[bTop[0]].replace(/^the /, 'The ')} carried the night.`;
        if (wTop && wTop[1] >= 2 && wTop[1] >= checkouts.length / 2 && (!bTop || wTop[0] !== bTop[0])) ratingLine += ` ${FACTOR_WORDS[wTop[0]].replace(/^the /, 'The ')} told against you most.`;
      } else if (checkouts.length){
        ratingLine = `No reviews posted tonight — the stars hold at ${g.rating.toFixed(1)}.`;
      }
      if (ratingLine) report.ratingLine = ratingLine;
    }
    if (placardLine) report.placardLine = placardLine;
    if (placardBounty) report.placardBounty = placardBounty;
    g.lastReport = report;
    // Past $4,000 on the line, the bank writes — once.
    if (g.credit > 4000 && !g.bankLetter) g.bankLetter = { night: g.night + 1, credit: g.credit };
    // The halfway mark is the halfway mark in any season: the standing gets written down, pace and all.
    if (report.night === Math.floor(seasonNights(g) / 2) && !g.standing){
      // The pace is judged on the same measure as the ending: the
      // projected drawer plus the walls projected at their first-half
      // rate — "hold this exact pace" includes the buying (Night Clerk
      // round 2: frozen walls under-promised a still-building player
      // in 8/8 spender seasons).
      const proj = Math.round(2 * g.cash - (g.startCash || 4250)) - Math.round(g.credit || 0) + 2 * buildValueOf(g);
      const pace = (g.rating >= 4.2 && proj >= 30000) ? 'Starlight Legend'
                 : (g.rating >= 3.5 && proj >= 20000) ? 'Season Saved'
                 : (proj >= 8000) ? 'Scraped By' : 'The Bank Takes the Sign';
      g.standing = { night: report.night + 1, cash: Math.round(g.cash), rating: +g.rating.toFixed(2),
                     occ: g.stats.possibleRoomNights ? Math.round(100 * g.stats.roomNights / g.stats.possibleRoomNights) : 0,
                     pace, proj, worth: worthOf(g) };
    }
    // Pass J8: the guide prints at the halfway mark and again in the run-in.
    if (!g.tonight && (report.night === Math.floor(seasonNights(g) / 2) || report.night === seasonNights(g) - 7)){
      const rows = guideRows(g);
      const pos = rows.findIndex(r => r.you) + 1;
      g.guidePrev = rows.map(r => r.name);
      g.guide = { night: g.night + 1, rows, pos };
      if (pos === 1) g.guideWord = { from: g.night + 1, until: g.night + 7, mult: 1.06 };
      else if (pos === 2) g.guideWord = { from: g.night + 1, until: g.night + 7, mult: 1.03 };
      report.guideLine = `The Highway Guide printed this morning — the Starlight stands ${['', 'first', 'second', 'third', 'fourth'][pos]} of four along this stretch.${pos <= 2 ? ' Travellers are carrying the guide this week, and the road runs thicker for it.' : ''}`;
      // Review pass: run away with the first printing and the chain
      // across the highway answers — the renovation is armed here and
      // fires at the night-60 settlement.
      if (!isWinter(g) && report.night === Math.floor(seasonNights(g) / 2) && !g.rivalAnswer){
        const youRow = rows.find(r => r.you), starRow = rows.find(r => r.name === 'The Starling Suites');
        if (youRow && starRow && youRow.score - starRow.score >= 8) g.rivalAnswer = { at: 61, fired: false };
      }
    }
    // Review pass: the rival's renovation lands — one register line,
    // a dark fortnight on their side of the highway, a brighter rival
    // when the Guide prints again.
    if (!isWinter(g) && g.rivalAnswer && !g.rivalAnswer.fired && report.night === 60){
      g.rivalAnswer.fired = true;
      report.rivalLine = 'Word from across the highway: the Starling Suites has gone dark — scaffolds up, a chain crew working under lights. They mean to reopen brighter, and the road is yours alone while they do.';
    }
    g.lastPlan = null;
    g.handymanTonight = false;
    if (g.cash < BANKRUPT_AT){ g.over = 'bankrupt'; return report; }
    if (g.night >= seasonNights(g)){
      g.night = seasonNights(g) + 1;
      g.phase = 'morning';
      g.ending = computeEnding(g);
      g.over = 'season';
      return report;
    }
    g.night++;
    g.roadMood = rollRoadMood(g);
    g.phase = 'morning';
    g.seasonFactor = arcOf(g, g.night);
    maybeInspection(g);
    if (g.cash < BANKRUPT_AT){ g.over = 'bankrupt'; return report; }
    genInquiry(g);
    genTicket(g);
    return report;
  }

  // Winter Pass: the motel does NOT close for winter — not this year.
  // The summer's house walks into the cold as itself: same rooms with
  // their pasts in them, same crew with their hearts rested but their
  // levels and stories kept, same name on the book and the same roads
  // remembering it. What the cold takes: the till pays to winterize
  // (boiler serviced, pipes lagged, salt and shovels by the door), the
  // billboard lease lapses with the summer it was let for, the rating
  // opens a notch colder (the winter road hasn't heard the summer's
  // word yet), and the house's name and the summer's storms are the
  // keeper's to choose again. What the cold cannot take: a regular
  // lost is lost in both seasons, and a person who handed in their
  // keys does not come back with the snow.
  function startWinter(g, content){
    ensureSeason(g);
    const summary = { season: g.season || 1, kind: 'summer', tier: g.ending ? g.ending.tier : null,
                      title: g.ending ? g.ending.title : '',
                      cash: Math.round(g.cash), rating: +g.rating.toFixed(2),
                      occ: g.stats.possibleRoomNights ? Math.round(100 * g.stats.roomNights / g.stats.possibleRoomNights) : 0,
                      trophies: g.ending && g.ending.trophies ? g.ending.trophies.length : 0,
                      rooms: g.rooms.length };
    const w = JSON.parse(JSON.stringify(g));
    w.season = (g.season || 1) + 1;
    w.seasonKind = 'winter';
    w.nightsTotal = WINTER_NIGHTS;
    w.calendar = WINTER_CALENDAR.slice();
    w.seed = ((g.seed >>> 0) + 104729) >>> 0; // the winter's own dice, dealt off the summer's
    w.night = 1; w.phase = 'morning'; w.over = null; w.ending = null; w.standing = null;
    w.content = content || g.content || null;
    // The till: cash carries whole, the line carries owed — and the
    // house pays once to be ready for the cold. The fee is floored so
    // winterizing alone can never hand the bank the sign.
    const fee = winterizeFee(w.rooms.length);
    w.cash = roundMoney(w.cash - Math.min(fee, Math.max(0, w.cash - (BANKRUPT_AT + 300))));
    w.winterFee = fee;
    w.startCash = w.cash;
    w.cashHistory = [w.cash];
    // The winter road hasn't heard the summer's word: the stars open
    // a notch colder, and earn their way back the same way they did.
    w.rating = clamp(Math.round((w.rating - 0.2) * 100) / 100, 2.6, 5);
    // The rooms: summer's last guests are gone, the between-season
    // clean has been through, the worst of the wear touched up. The
    // pasts stay exactly where they were earned.
    for (const r of w.rooms){
      r.guest = null;
      r.dirt = Math.min(r.dirt, 14);
      r.state = 'ready';
      r.condition = clamp(r.condition + 3, 35, 100);
      r.skipStreak = 0;
    }
    w.upgrades = (w.upgrades || []).filter(id => id !== 'billboard'); // the lease ran to the end of the season, and the season ended
    // The crew: a break between seasons is a kind beat — hearts come
    // back rested, strain washed out, a warning taken back by the
    // rest. Levels, goals and arcs carry; the keys that were handed
    // in stay handed in.
    if (w.people) for (const who of Object.keys(w.people)){
      const rec = w.people[who];
      if (!rec.quit && typeof rec.mood === 'number') rec.mood = Math.max(rec.mood, 78);
      rec.strain = 0; rec.warned = false;
    }
    // A new season's own weather: the name is the keeper's to choose
    // again, the beats were summer storms, the desk's stories are
    // spent, and the phone starts silent.
    w.position = null;
    w.signFix = null; // Weather Pass: the summer's electrician does not carry into the cold
    w.beats = {};
    w.moment = null; w.momentSeen = {}; w.momentFx = []; w.momentLines = null; w.momentWord = null;
    w.blocks = []; w.phone = null; w.inquiry = null; w.incident = null; w.serviceTicket = null;
    w.lastReport = null; w.lastPlan = null; w.walkedTonight = null; w.blockFilled = null;
    w.regularLine = null; w.namedLines = null; w.histLines = null; w.crewLines = null;
    w.lastInspection = null; w.guide = null; w.guidePrev = null; w.guideWord = null; w.rivalAnswer = null;
    delete w.insp; // the Guide sends its men fresh in the cold
    w.squeeze = !!(w.credit >= 6000 || w.cash < 0);
    w.placards = dealPlacards(w);
    w.stats = { nights:0, revenue:0, guests:0, turnedAway:0, droveOn:0, reviews:0, checkouts:0,
                roomNights:0, possibleRoomNights:0, fullHouses:0, fiveStarReviews:0, oneStarReviews:0, returners:0,
                incidents:0, incidentsHandled:0, certificates:0, bestNightProfit:null,
                lowestRatingAfter20:null, maxCredit: w.credit || 0, peakCash: w.cash };
    w.ledger = (g.ledger || []).concat([summary]);
    w.roadMood = rollRoadMood(w);
    w.seasonFactor = winterArc(1);
    ensureSeason(w);
    return w;
  }

  // Pass C: the motel closes for winter and opens again — a fresh court, a
  // fresh till, a newly dealt summer. What carries is what a keeper actually
  // keeps: the guest book (regulars return, the struck stay struck) and the
  // ledger of summers on the title screen.
  function startNextSeason(g, content){
    ensureSeason(g);
    const season = (g.season || 1) + 1;
    const summary = { season: g.season || 1, kind: g.seasonKind || 'summer', tier: g.ending ? g.ending.tier : null,
                      title: g.ending ? g.ending.title : '',
                      cash: Math.round(g.cash), rating: +g.rating.toFixed(2),
                      occ: g.stats.possibleRoomNights ? Math.round(100 * g.stats.roomNights / g.stats.possibleRoomNights) : 0,
                      trophies: g.ending && g.ending.trophies ? g.ending.trophies.length : 0,
                      rooms: g.rooms.length };
    const ng = createGame(((g.seed >>> 0) + season * 7919) >>> 0, content || g.content, season);
    ng.guestBook = JSON.parse(JSON.stringify(g.guestBook || []));
    ng.ledger = (g.ledger || []).concat([summary]);
    return ng;
  }

  /* Pass 6 — Tonight Only: the daily seed deals one standing motel on the
   * morning of night 43 — the Suites just opened across the highway, ten
   * rooms, a book with names in it — and the player runs exactly one night.
   * The state is an ordinary season state, so every system the night touches
   * (desk, knocks, the book, the Suites) behaves exactly as it does in a
   * season; the UI stops it after one resolve and grades the night. */
  function buildTonight(seed, content){
    const g = createGame(seed >>> 0, content);
    g.night = 43;
    g.cash = 5200;
    g.rating = 3.9;
    g.upgrades = ['sign', 'wifi', 'laundry'];
    // the third floor, built on night 22 like any expansion
    for (let i = 0; i < 8; i++)
      g.rooms.push({ id: g.rooms.length + 1, state: 'ready', dirt: ri(g, 0, 6), condition: 90, tier: 'standard', klass: roomKlass(g.rooms.length + 1), finish: null, fittings: [], quirk: drawQuirk(g), guest: null, size: roomSize(g.rooms.length + 1), history: bornHistory(g.rooms.length + 1), glow: 0, skipStreak: 0, stale: false });
    g.expansions = 1;
    const conds = [88, 74, 91, 63, 79, 55, 84, 70, 95, 68, 81, 73, 89, 66, 77, 58, 92, 71, 85, 64, 78, 60, 87, 69];
    g.rooms.forEach((r, i) => { r.condition = conds[i]; });
    // three parties already in the house from last night
    const stays = [
      { roomId: 1, segment: 'family', nightsLeft: 2, ratePaid: 88, visits: 2 },
      { roomId: 2, segment: 'trucker', nightsLeft: 1, ratePaid: 66, visits: 0 },
      { roomId: 3, segment: 'crew', nightsLeft: 1, ratePaid: 58, visits: 0 }
    ];
    for (const s of stays){
      const room = g.rooms.find(r => r.id === s.roomId);
      const trait = rollTrait(g);
      room.state = 'occupied'; room.dirt = 30;
      room.guest = { name: guestName(g), segment: s.segment, trait, nights: s.nightsLeft + 1,
        nightsLeft: s.nightsLeft, ratePaid: s.ratePaid, dirtAtCheckIn: 6, waitScore: 92,
        want: rollWant(g, s.segment, trait), wantRoom: null, line: segLine(g, s.segment),
        recovery: 0, returning: s.visits > 0, visits: s.visits, compProtected: false, wantsQuiet: false };
    }
    // last night's leavers left their rooms in honest states
    const dirt = { 4: 65, 5: 40, 6: 85, 7: 25, 8: 2, 9: 5, 10: 0, 18: 45, 21: 70, 23: 12 };
    for (const id in dirt){ const room = g.rooms.find(r => r.id === +id); room.dirt = dirt[id]; room.state = dirt[id] >= 15 ? 'dirty' : 'ready'; }
    // the book has names in it by night 43 — one of them keeps Room 8
    g.guestBook = [
      { name: 'Wanda Pepper', segment: 'family', visits: 3, lastStars: 5, lastScore: 91, lastNight: 36, trait: 'neat', lastRoom: 8 },
      { name: 'Earl Boone', segment: 'trucker', visits: 2, lastStars: 4, lastScore: 78, lastNight: 30, trait: null, lastRoom: 2 },
      { name: 'Marlene Kovich', segment: 'family', visits: 1, lastStars: 4, lastScore: 81, lastNight: 22, trait: 'chatty', lastRoom: 5 },
      { name: 'Doyle Rusk', segment: 'crew', visits: 1, lastStars: 3, lastScore: 63, lastNight: 18, trait: null, lastRoom: 6 }
    ];
    // a plausible summer so far behind the register
    g.stats = { nights: 42, revenue: 38140, guestsServed: 186, guests: 186, reviews: 121, checkouts: 186, roomNights: 231, possibleRoomNights: 21 * 16 + 21 * 24, reviewsPosted: 121, fiveStars: 34, turnedAway: 41 };
    g.cashHistory = [];
    let walk = 4250;
    for (let n = 0; n < 42; n++){ walk += ri(g, -160, 210); g.cashHistory.push(Math.max(900, walk)); }
    g.cashHistory.push(5200);
    g.roadMood = +(0.85 + rnd(g) * 0.35).toFixed(3);
    genInquiry(g);
    g.tonight = { night: 43, ratingBefore: 3.9 };
    return g;
  }

  return { createGame, forecast, planDay, assignRoom, turnAway, closeDesk, resolveIncident,
           startNextSeason, startWinter, isWinter, seasonNights, coldLevel, heatPerRoom, snowNight, namedCast, winterizeFee, WINTER_NAMED, WINTER_CALENDAR, WINTER_NIGHTS,
           buildCalendar, genInquiry, buildTonight, NAMED, namedState, POSITIONS, choosePosition, BEATS, beatStance, beatActive, chooseBeat,
           purchase, purchaseExpansion, roomWork, adjustCredit, ensureSeason, hasUpgrade,
           PLANT, buyPlant, servicePlant, settlePlant, plantFactor,
           PEOPLE, hireStaff, fireStaff, staffPerson, personLevel, wageOf, setShift, troubleP, answerTicket, moodOf, moodWord, roomSize, roomKlass, KLASS_STEP, klassStepOf, rateFor,
           prestige, prestigeDetail, buildValueOf, worthOf, bookProb, guideRows,
           AD_TIERS, mktCost, setFocus, setAdTier, setPackage,
           TOWN, hasTown, buyTown, handymanCost, mortgageOf, segLevel, SEG_XP_AT,
           FORE, SHELF_PRICES, PUMP_MODES, buyForecourt, buyStock, setShelfPrice, setPumpMode,
           PLACARDS, dealPlacards,
           SEGMENTS, SEG_KEYS, CLEAN_LEVELS, DOW_NAMES, dowOf, repMult,
           TRAITS, INCIDENTS, UPGRADES, EXPANSIONS, CALENDAR, COMBOS, activeCombos, CHALLENGES,
           activeEvent, calendarEntry, nextCalendar, seasonArc, competitorFactor, segmentPool,
           weatherFor, forecastWeather, signDarkTonight, signDarkActive, fixSign, SIGN_FIX_COST, WX_POOL, WX_PRICE, WX_UTIL, isWeatherEvent,
           QUIRKS, FITTINGS, FINISHES, HISTORIES, matchScore, scoreStay,
           setStaff, replyToReview, answerDeal, answerHaggle, answerPhone, answerMoment, MOMENTS: ALL_MOMENTS, REPLIES,
           housekeepingPool, cleanMinutes, queueCap, bookRequests, TRACKS, trackLvl, buyTrack,
           SEASON_NIGHTS, CREDIT_LIMIT,
           BASE_MINUTES, EXTRA_MINUTES, EXTRA_COST, MORTGAGE };
})();
/*SIM-END*/
