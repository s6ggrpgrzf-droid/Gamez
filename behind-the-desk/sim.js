/* Behind the Desk — pure sim. No DOM, canvas, or rAF access.
   Works in the browser (window.BTDSim) and in node (module.exports). */
(function (global) {
  'use strict';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var ROOMS = [
    { id: 'r101', number: '101', floor: 1, bed: 'queen', tags: ['ground', 'near-exit', 'quiet'] },
    { id: 'r102', number: '102', floor: 1, bed: 'two singles', tags: ['ground', 'near-ice', 'noisy', 'two-beds'] },
    { id: 'r103', number: '103', floor: 1, bed: 'queen', tags: ['ground', 'quiet', 'far-bar'] },
    { id: 'r104', number: '104', floor: 1, bed: 'two singles', tags: ['ground', 'two-beds', 'near-stairs'] },
    { id: 'r201', number: '201', floor: 2, bed: 'queen', tags: ['upper', 'quiet', 'far-bar'] },
    { id: 'r202', number: '202', floor: 2, bed: 'two singles', tags: ['upper', 'near-pool', 'noisy', 'two-beds'] },
    { id: 'r203', number: '203', floor: 2, bed: 'queen', tags: ['upper', 'near-stairs', 'near-bar'] },
    { id: 'r204', number: '204', floor: 2, bed: 'two singles', tags: ['upper', 'quiet', 'two-beds', 'far-bar'] }
  ];

  var NEEDS = {
    'quiet':    { label: 'a quiet room',        check: function (r) { return r.tags.indexOf('quiet') >= 0; },  violates: function (r) { return r.tags.indexOf('noisy') >= 0; } },
    'ground':   { label: 'a ground-floor room', check: function (r) { return r.tags.indexOf('ground') >= 0; }, violates: function (r) { return r.tags.indexOf('upper') >= 0; } },
    'two-beds': { label: 'two beds',            check: function (r) { return r.tags.indexOf('two-beds') >= 0; }, violates: function (r) { return false; } },
    'near-exit':{ label: 'a room near the exit',check: function (r) { return r.tags.indexOf('near-exit') >= 0; }, violates: function (r) { return false; } },
    'far-bar':  { label: 'a room far from the bar', check: function (r) { return r.tags.indexOf('near-bar') < 0; }, violates: function (r) { return r.tags.indexOf('near-bar') >= 0; } }
  };

  /* Each combo: a stated request (said out loud) + a hidden need (only hinted by clues). */
  var COMBOS = [
    { stated: 'two-beds', hidden: 'quiet',
      clues: ['eyes barely open', 'holding a sleeping baby against one shoulder', 'speaks in a whisper, apologises for whispering'],
      request: 'Two beds, if you have them. My sister is parking the car.' },
    { stated: 'near-exit', hidden: 'ground',
      clues: ['favouring one knee on the walk in', 'winces at the lobby stairs', 'suitcase looks heavier than she is'],
      request: 'Near the exit, please — I am out again before dawn.' },
    { stated: 'ground', hidden: 'far-bar',
      clues: ['rain-soaked coat, dripping on the mat', 'jaw tight; glances at the bar door and away', 'hands perfectly steady, voice a little too careful'],
      request: 'Ground floor, anywhere along the back. Long drive.' },
    { stated: 'quiet', hidden: 'two-beds',
      clues: ['guitar case and a second, smaller case', 'band T-shirt, tour lanyard still on', 'keeps yawning mid-sentence'],
      request: 'Somewhere quiet. We have been in a van for nine hours.' },
    { stated: 'two-beds', hidden: 'ground',
      clues: ['two kids asleep on the lobby bench already', 'dad carrying three bags and a travel cot', 'mum asks where the stairs are, then sighs at the answer'],
      request: 'Two beds for us, and the little ones will be on the floor.' },
    { stated: 'ground', hidden: 'quiet',
      clues: ['wedding shoes in one hand, heels long given up on', 'confetti still in his hair', 'both of them leaning on each other, giggling quietly'],
      request: 'Ground floor, we are in no shape for stairs. Best night of our lives.' },
    { stated: 'quiet', hidden: 'near-exit',
      clues: ['uniform pressed, boots muddy', 'alarm clock already in her hand', 'asks what time the doors lock, twice'],
      request: 'Quiet as you have got. I am on shift again at five.' },
    { stated: 'near-exit', hidden: 'far-bar',
      clues: ['old coat, newer shoes', 'asks for a wake-up call, then says no, better not', 'looks at the bar door the way you look at weather coming in'],
      request: 'Near the exit is fine. Anywhere along there.' }
  ];

  var NAMES = ['Ruth Ellery', 'Tom Okafor', 'June Park', 'Walter Sims', 'Ana Beltran', 'Frank Doyle',
    'Mildred Kwan', 'Eddie Voss', 'Carla Mendes', 'Hugo Lindqvist', 'Pearl Nguyen', 'Sam Whitaker',
    'Iris Callahan', 'Ben Osei', 'Lena Fischer', 'Ray Delgado'];

  var REGULARS = {
    marta: { regId: 'marta', name: 'Marta Voss', role: 'travelling saleswoman',
      stated: 'near-exit', hidden: 'quiet',
      clues: ['sample case on wheels, planner open to a 5 a.m. page', 'polished shoes, tired eyes', 'already knows where the coffee machine is'],
      request: 'Near the exit, love. Samples at dawn, same as always.' },
    dale: { regId: 'dale', name: 'Dale Rooker', role: 'long-haul trucker',
      stated: 'ground', hidden: 'quiet',
      clues: ['rig keys heavy in one fist', 'rolls his neck like it owes him money', 'third coffee of the night in a paper cup'],
      request: 'Ground floor, where I can see the rig. That is all I ask of the world.' }
  };

  var PHONE_POOL = [
    { kind: 'towels', text: 'Phone: Room upstairs — "Could we get two more towels? The little one has been sick."',
      choices: [
        { label: 'Take the towels up yourself', calm: 1, score: 5, money: 0, result: 'You take them up. A tired thank-you through the door.' },
        { label: 'Leave it till morning', calm: -1, score: -5, money: 0, result: 'A small sigh, and the line goes dead.' } ] },
    { kind: 'lost-key', text: 'Phone: A guest in the car park has locked their key in the room.',
      choices: [
        { label: 'Cut a spare, no charge', calm: 1, score: 5, money: 0, result: 'Spare cut. They promise to sleep with it under the pillow.' },
        { label: 'Charge the $10 spare fee', calm: -1, score: 0, money: 10, result: 'They pay it, slowly, coin by coin.' } ] }
  ];

  var COMPLAINT_EVENT = { kind: 'complaint',
    text: 'Phone: A guest you settled earlier — the room is not what they needed, and they can hear everything.',
    choices: [
      { label: 'Move them to a quieter room', calm: 1, score: 0, money: -10, result: 'You move them. The night settles again, $10 lighter.' },
      { label: 'Apologise, offer earplugs', calm: -1, score: -5, money: 0, result: 'Earplugs accepted the way an insult is accepted. Politely.' } ] };

  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

  function makeGuest(rng, combo, name, patience) {
    var rate = 80;
    var haggle = null;
    if (rng() < 0.45) haggle = { rate: rate, offer: 50 + Math.floor(rng() * 3) * 5 }; // 50/55/60
    return {
      name: name, isRegular: false, regId: null,
      stated: combo.stated, hidden: combo.hidden,
      clues: combo.clues.slice(), request: combo.request,
      callback: null,
      patience: patience, maxPatience: patience,
      haggle: haggle, haggleDone: false, moneyPending: haggle ? haggle.offer : rate,
      satMod: 0, done: false
    };
  }

  function makeRegular(rng, def, memory, patience) {
    var g = makeGuest(rng, def, def.name, patience);
    g.isRegular = true; g.regId = def.regId; g.role = def.role;
    g.haggle = null; g.moneyPending = 80; // regulars pay the rate, no haggle
    if (memory && memory[def.regId]) {
      var m = memory[def.regId];
      g.callback = 'Last time you put me in Room ' + m.room + ' — ' +
        (m.outcome === 'well' ? 'slept like the dead. Same again, if it is free.' :
         m.outcome === 'settled' ? 'it did the job. See if you can do me one better.' :
         'I barely slept a wink. Do better by me tonight.');
    }
    return g;
  }

  function createState(opts) {
    opts = opts || {};
    var night = opts.night || 1;
    var seed = (opts.seed == null ? 1234 : opts.seed) + night * 7919;
    var rng = mulberry32(seed);
    var patienceBase = night >= 3 ? 3 : 4; // difficulty: tighter patience from night 3
    var names = NAMES.slice();
    // seeded shuffle of the name pool
    for (var i = names.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = names[i]; names[i] = names[j]; names[j] = t; }

    var guests = [], ni = 0;
    for (var k = 0; k < 8; k++) {
      var combo = COMBOS[Math.floor(rng() * COMBOS.length)];
      var patience = patienceBase + (rng() < 0.4 ? 1 : 0);
      guests.push(makeGuest(rng, combo, names[ni++], patience));
      guests[k].phoneFlag = rng() < 0.4;                 // ~40% a phone event follows
      guests[k].phoneKind = Math.floor(rng() * PHONE_POOL.length);
    }
    // Regulars at fixed slots on nights 1-2; from night 3 they join the pool.
    var memory = opts.regularMemory || {};
    if (night === 1) {
      guests[1] = makeRegular(rng, REGULARS.marta, memory, patienceBase + 1);
      guests[4] = makeRegular(rng, REGULARS.dale, memory, patienceBase + 1);
    } else if (night === 2) {
      guests[2] = makeRegular(rng, REGULARS.dale, memory, patienceBase + 1);
      guests[5] = makeRegular(rng, REGULARS.marta, memory, patienceBase + 1);
    } else {
      if (rng() < 0.6) guests[Math.floor(rng() * 8)] = makeRegular(rng, REGULARS.marta, memory, patienceBase + 1);
      if (rng() < 0.6) guests[Math.floor(rng() * 8)] = makeRegular(rng, REGULARS.dale, memory, patienceBase + 1);
    }
    guests.forEach(function (g) { if (g.phoneFlag == null) { g.phoneFlag = false; g.phoneKind = 0; } });

    return {
      night: night, seed: seed,
      phase: 'guest', // guest | phone | dawn
      guestIndex: 0, guests: guests,
      roomsUsed: [], results: [],
      money: 0, calm: 10, scoreAdjust: 0,
      regularMemory: JSON.parse(JSON.stringify(memory)),
      phoneEvent: null, summary: null
    };
  }

  function currentGuest(state) {
    return state.phase === 'dawn' ? null : state.guests[state.guestIndex];
  }

  function walkOut(state, guest) {
    guest.done = true;
    state.calm -= 1;
    var res = { name: guest.name, room: null, outcome: 'walked', score: 0, money: 0,
      line: guest.name + ' waited, and waited, and then the door bell went the wrong way. Walked out.' };
    state.results.push(res);
    advance(state);
    return res;
  }

  function haggle(state, action) {
    var g = currentGuest(state);
    if (!g || !g.haggle || g.haggleDone || g.done) return { ok: false };
    if (action === 'accept') {
      g.moneyPending = g.haggle.offer; g.satMod += 5; g.haggleDone = true;
      return { ok: true, walked: false };
    }
    if (action === 'counter') {
      g.patience -= 1; g.moneyPending = g.haggle.offer + 10; g.haggleDone = true;
      if (g.patience <= 0) { walkOut(state, g); return { ok: true, walked: true }; }
      return { ok: true, walked: false };
    }
    if (action === 'hold') {
      g.patience -= 2; g.moneyPending = g.haggle.rate; g.satMod -= 5; g.haggleDone = true;
      if (g.patience <= 0) { walkOut(state, g); return { ok: true, walked: true }; }
      return { ok: true, walked: false };
    }
    return { ok: false };
  }

  function roomById(id) { for (var i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === id) return ROOMS[i]; return null; }

  function chooseRoom(state, roomId) {
    var g = currentGuest(state);
    var room = roomById(roomId);
    if (!g || !room || state.roomsUsed.indexOf(roomId) >= 0) return { ok: false };
    var statedOk = NEEDS[g.stated].check(room);
    var hiddenOk = NEEDS[g.hidden].check(room);
    var violatesHidden = NEEDS[g.hidden].violates(room);
    var score, outcome;
    if (statedOk && hiddenOk) { score = 100; outcome = 'well'; }
    else if (statedOk || hiddenOk) { score = 55; outcome = 'settled'; }
    else { score = 15; outcome = 'unhappy'; }
    if (violatesHidden) score = Math.max(0, score - 25);
    score = Math.max(0, score + g.satMod);
    var money = g.moneyPending;
    state.money += money;
    state.calm += outcome === 'well' ? 1 : outcome === 'settled' ? 0 : -2;
    state.roomsUsed.push(roomId);
    g.done = true;
    var line = g.name + ' — Room ' + room.number + ': ' +
      (outcome === 'well' ? 'settled beautifully. Exactly the room they needed, including the need they never said out loud.' :
       outcome === 'settled' ? 'settled. Not the whole story, but a bed is a bed.' :
       'unhappy. The room was wrong in a way they will remember at 3 a.m.');
    var res = { name: g.name, room: room.number, outcome: outcome, score: score, money: money, line: line,
      statedOk: statedOk, hiddenOk: hiddenOk, violatesHidden: violatesHidden };
    state.results.push(res);
    if (g.isRegular) {
      state.regularMemory[g.regId] = { room: room.number, outcome: outcome, night: state.night };
    }
    // Phone follows: a badly-violated hidden need guarantees a complaint; else the seeded flag.
    if (violatesHidden || outcome === 'unhappy') {
      state.phoneEvent = JSON.parse(JSON.stringify(COMPLAINT_EVENT)); state.phase = 'phone';
    } else if (g.phoneFlag) {
      state.phoneEvent = JSON.parse(JSON.stringify(PHONE_POOL[g.phoneKind])); state.phase = 'phone';
    } else {
      advance(state);
    }
    return { ok: true, result: res };
  }

  function resolvePhone(state, choiceIdx) {
    if (state.phase !== 'phone' || !state.phoneEvent) return { ok: false };
    var ch = state.phoneEvent.choices[choiceIdx];
    if (!ch) return { ok: false };
    state.calm += ch.calm; state.scoreAdjust += ch.score; state.money += ch.money;
    var resultText = ch.result;
    state.phoneEvent = null; state.phase = 'guest';
    advance(state);
    return { ok: true, result: resultText };
  }

  function advance(state) {
    state.guestIndex += 1;
    if (state.guestIndex >= 8) {
      state.phase = 'dawn';
      state.summary = summarize(state);
    } else {
      state.phase = 'guest';
    }
  }

  function summarize(state) {
    var counts = { well: 0, settled: 0, unhappy: 0, walked: 0 };
    var score = state.scoreAdjust;
    state.results.forEach(function (r) { counts[r.outcome] += 1; score += r.score; });
    score += state.calm * 2;
    var calmRating = state.calm >= 12 ? 'Serene' : state.calm >= 9 ? 'Steady' : state.calm >= 5 ? 'Frayed' : 'A rough night';
    var verdict = counts.walked >= 3 ? 'The desk won some and lost some, and the lost ones stung. But dawn came, same as always.' :
      counts.well >= 5 ? 'A clerk who listens with their eyes. The register practically glows.' :
      counts.well >= 3 ? 'A decent night at the desk. The hotel slept, mostly.' :
      'A hard night. Rooms were filled; people, less so. Dawn came anyway.';
    return { counts: counts, money: state.money, calm: state.calm, calmRating: calmRating,
      score: score, verdict: verdict, night: state.night };
  }

  var sim = {
    mulberry32: mulberry32, ROOMS: ROOMS, NEEDS: NEEDS, REGULARS: REGULARS,
    createState: createState, currentGuest: currentGuest,
    haggle: haggle, chooseRoom: chooseRoom, resolvePhone: resolvePhone, summarize: summarize
  };

  global.BTDSim = sim;
  if (typeof module !== 'undefined' && module.exports) module.exports = sim;
})(typeof window !== 'undefined' ? window : globalThis);
