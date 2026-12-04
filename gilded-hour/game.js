/* THE GILDED HOUR — Pass B format.
   A 15-question party show for 1-4 players. ONE VERB: ANSWER.
   Everybody answers every question on their own desk (pick chips at the
   table, their own phone online); Sterling runs the show — nobody hosts.
   Round 1 The Warm-Up x6, Round 2 Double Money x6, Round 3 The Big Finish
   x3 (public 1-3 chip bets). Five of the fifteen are guess questions:
   closest-number entries and most-people-say surveys. One lifeline only:
   Cut Two, one per player per show. Money can only be lost in the Big
   Finish, where a failed bet costs (Jeopardy pass, 2026-11-17). Pure
   show logic + DOM rendering; the rAF loop feeds dt. */
(function () {
  "use strict";

  /* ---------- seeded rng ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* the shared show rng runs mulberry32's exact algorithm with its
     state in a box, so a table show's precise draw position can be
     saved and restored across a refresh (improvement 4) — the draw
     sequence is bit-identical to the closure it replaces */
  var rngBox = { a: (Date.now() % 2147483647) || 7 };
  function rng() {
    rngBox.a = (rngBox.a + 0x6d2b79f5) | 0;
    var a = rngBox.a;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function ri(n) { return Math.floor(rng() * n); }
  function pick(arr) { return arr[ri(arr.length)]; }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) { var j = ri(i + 1); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  function money(n) { return (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US"); }
  function mplus(n) { return "+" + money(n); }

  /* ---------- constants ---------- */
  var PCOLORS = ["var(--p0)", "var(--p1)", "var(--p2)", "var(--p3)"];
  /* category colours — the study palette; the question's category takes
     over the slabs, chip, value figures and spotlight pool */
  var CATSTYLE = {
    "Movies":           { hi: "#F0568C", mid: "#E8437C", lo: "#C2255C", sh: "#8E1E47", rgb: "232,67,124", shi: "#C04570", smid: "#C83A6B" },
    "TV":               { hi: "#1B70C6", mid: "#1563B2", lo: "#10518F", sh: "#0A3D6E", rgb: "21,99,178", shi: "#186ABC", smid: "#135BA2" },
    "Music":            { hi: "#B983F0", mid: "#9B5DE5", lo: "#7C3AC9", sh: "#55239E", rgb: "155,93,229", shi: "#855EAD", smid: "#8C54CE" },
    "Ads & Jingles":    { hi: "#FFA25E", mid: "#FF8C42", lo: "#E56F1D", sh: "#A34D0E", rgb: "255,140,66", shi: "#FF9750", smid: "#F37F31" },
    "Toys & Games":     { hi: "#5CE38A", mid: "#3ECF6E", lo: "#34B35E", sh: "#177A38", rgb: "62,207,110", shi: "#48D678", smid: "#30B15B" },
    "Saturday Morning": { hi: "#F0DCA3", mid: "#E9CD8A", lo: "#D6AC4E", sh: "#9A7B38", rgb: "255,201,60" },
    "The Dial-Up Years": { hi: "#3FD8D4", mid: "#17BEBB", lo: "#27ACAA", sh: "#076B6E", rgb: "23,190,187", shi: "#27C8C5", smid: "#13ACAA" },
    "The Bookshelf":    { hi: "#CE6B5E", mid: "#B44A41", lo: "#93362F", sh: "#5F211C", rgb: "180,74,65", shi: "#A03E36", smid: "#93362F" },
    /* Research pass 10: the room's own category — rose-gold,
       in the family but nobody else's, for the one question a
       show did not get from the bank */
    "About This Room":  { hi: "#F2C4A0", mid: "#E0A878", lo: "#C08552", sh: "#7C4F26", rgb: "224,168,120" }
  };
  /* shi/smid are the answer-slab gradient stops (perfectionist fix #3):
     the identity hi/mid stay untouched for chips, pills and emblems,
     but cream slab text on Movies/Music measured 2.59–3.55:1 — under
     even the large-text floor. The slab-only stops deepen those two
     gradients so cream clears 4.5:1 at every stop; Toys/Dial-Up lo
     stops are lightened a step for the same reason (dark text).
     Finish pass (2026-11-12): the discipline is now the rule for
     every category, not the exception for two — TV, Ads, Toys and
     Dial-Up gain slab stops blended down toward their own lo/sh,
     so the big surfaces read as dyed glass in the room's light
     while the identity colour keeps the accents (pill, wheel,
     wash, letters). Toys, the candy offender, takes the firmest
     step. Saturday Morning carries no slab stops on purpose: its
     gold IS the house brass, already in discipline. */
  function catStyle(cat) { return CATSTYLE[cat] || CATSTYLE["Movies"]; }
  var CATTX = { "Ads & Jingles": "#431A04", "Toys & Games": "#0B3D1C", "Saturday Morning": "#4A3200", "The Dial-Up Years": "#063A3B" };
  function applyCat(cat) {
    var cs = catStyle(cat), g = $("scr-game");
    if (!g) return;
    g.style.setProperty("--cat", cs.mid);
    g.style.setProperty("--cat-hi", cs.hi);
    g.style.setProperty("--cat-lo", cs.lo);
    g.style.setProperty("--cat-sh", cs.sh);
    g.style.setProperty("--cat-rgb", cs.rgb);
    g.style.setProperty("--cat-shi", cs.shi || cs.hi);
    g.style.setProperty("--cat-smid", cs.smid || cs.mid);
    g.style.setProperty("--cat-tx", CATTX[cat] || "#FFF6E8");
  }
  /* category emblems (item 6): the eight symbols live in index.html;
     this stamps one beside a category name anywhere, at any size */
  var CATEMBLEM = {
    "Movies": "emb-movies", "TV": "emb-tv", "Music": "emb-music",
    "Ads & Jingles": "emb-ads", "Toys & Games": "emb-toys",
    "Saturday Morning": "emb-sat", "The Dial-Up Years": "emb-dial",
    "The Bookshelf": "emb-books"
  };
  function catEmblem(cat) {
    var id = CATEMBLEM[cat];
    if (!id) return "";
    return '<svg class="emb" viewBox="0 0 48 48" aria-hidden="true"><use href="#' + id + '"></use></svg>';
  }
  var PNAMES = ["Player One", "Player Two", "Player Three", "Player Four"];
  var BASE_VALUES = { easy: 100, medium: 200, hard: 300 };
  var R1_COUNT = 6, R2_COUNT = 6, R3_COUNT = 3;
  var QTIME = 20, NUM_TIME = 30;
  /* Design pass 5 — the difficulty ramp: each round's slots carry a
     fixed band profile (1 Warm, 2 Middle, 3 Deep Cut; see the bank's
     d field), non-decreasing across the round, and the dealer fills
     every slot from its target band. Guess slots override by schedule
     at the same positions, taking their bands from these same
     profiles: Round 1's nums are bands 1 and 2, Round 2's surveys 2
     and the Headline 3, Round 3's swing 3. A question's own diff
     still sets its dollar value — the ramp changes only WHICH
     questions land WHERE. */
  var R1_BANDS = [1, 1, 1, 2, 2, 2];
  var R2_BANDS = [2, 2, 2, 3, 3, 3];
  var R3_BANDS = [3, 3, 3];
  /* nearest-band fallback order: closest first, the LOWER band wins
     a tie (protect the early game) */
  var BAND_ORDER = { 1: [1, 2, 3], 2: [2, 1, 3], 3: [3, 2, 1] };
  /* exactly five guess questions: round:qInRound (0-based), interleaved,
     never first or last in a round */
  var GUESS_SLOTS = ["1:1", "1:4", "2:2", "2:5", "3:1"];
  /* THE BLUFF (research programme pass 2, 2026-11-13 — the Fibbage
     verb, from the trivia-games survey): one question per show is
     a bluff — Round 2's fourth question (never a guess slot, never
     the Headline's seat). The players invent the wrong answers
     themselves; the truth banks a flat $200 (no melt — the value
     must not drain while the room is admiring a lie), and every
     player a lie fools pays its author $25 from the house. No
     Cut Two rides it: the bluff is its own stake,
     and one stake per question already. */
  var BLUFF_ROUND = 2, BLUFF_Q = 3, BLUFF_VALUE = 200, BLUFF_FOOL = GH_RULES.BLUFF_FOOL, BLUFF_VOTE_TIME = 25;
  /* Design pass 2 — the Headline Question: Round 2's LAST question
     (overall Q12) plays at double value again under a halved clock.
     Derived from POSITION (round + index) only — never from the seed,
     never persisted — so a host refresh recomputes it identically,
     and it lands on whatever kind the slot deals (pinned: survey;
     a substitution deals the same treatment to its kind). */
  function isHeadline(round, qInRound) { return round === 2 && qInRound === R2_COUNT - 1; }
  /* The Golden Question (The Ten, pass 4): exactly one question per
     show is secretly GOLDEN and pays double under the Headline's
     grammar, revealed only at its own reveal. It hides in Rounds
     1-2 only — the eleven slots below, overall questions 1-11,
     EXCLUDING Q12 ("2:5"), the Headline's own seat: the two
     doubles never stack. Round 3 is excluded by arithmetic
     honesty: the Big Finish pays bet x $100, not question value,
     so gold there would double nothing — a golden Round 3 question
     would be a lie. The Decider is never golden (it banks nothing
     either, and its curs are built outside makeCur besides). The
     pick is drawn from the show's seeded rng at show start; at
     the table it rides the show save (a resume never re-rolls it,
     and no pre-reveal render reads it), online the host marks its
     publish with a hidden field the room keeps off every snapshot
     until the reveal, exactly like the answer. */
  var GOLDEN_SLOTS = ["1:0", "1:1", "1:2", "1:3", "1:4", "1:5", "2:0", "2:1", "2:2", "2:3", "2:4"];
  /* the draw excludes the Bluff's seat, exactly as the online
     script's draw does (ogBuildScript): the Bluff unprices every
     fold, so a pick landing there would silently void the show's
     one golden question — the tease promises one, so the draw
     must always land on a seat that can pay it */
  function drawGoldenSlot() { var pos = GOLDEN_SLOTS.filter(function (s) { return s !== BLUFF_ROUND + ":" + BLUFF_Q; }); return pos[ri(pos.length)]; }
  function isGoldenSlot(round, qInRound) { return !!G && G.goldenSlot === (round + ":" + qInRound); }
  function validGoldenSlot(s) { return typeof s === "string" && GOLDEN_SLOTS.indexOf(s) >= 0; }

  /* ---------- host lines (original writing — Sterling the playmate) ---------- */
  var HOST = {
    open: [
      "Good evening, I'm Sterling. Fifteen questions, everybody plays, and the only money you can lose here is a bet you place yourself. Those are the house rules — I invented them, so they're excellent.",
      "Welcome to The Gilded Hour: the questions are older than your first car and twice as reliable. I'm Sterling. Let's make some money.",
      "Evening, table. I'm Sterling — the questions are vintage, the money is pretend, and the company is the real prize. Shall we?",
      "Pull up a memory and settle in. Tonight we find out who actually remembers those years and who just dresses like them. I'm Sterling. We begin.",
      "Good evening. I'm Sterling, the questions are antiques, and the money is pretend — which has never once stopped a table from caring. Fifteen questions. Everybody plays.",
      "Evening. Sterling, at your service. Everything you're about to be asked, you once knew by heart — tonight we find out what the years kept and what they spent."
    ],
    /* Show the Band (The Ten, pass 3): when the dealt question is a
       Deep Cut, Sterling's intro beat says so — this pool REPLACES
       the read / numQ intro on band-3 questions only (never the
       Headline's line, never the Decider's), drawn locally through
       hostSay like every intro: no worker round-trip, no AI latch
       anywhere near it. */
    deepcut: [
      "This one's a deep cut, table — {cat}, from the shelves only the devotees dust.",
      "A deep cut from {cat}. If you know it, you know it in your bones; if you don't — bluff like you do.",
      "From the deep end of {cat}, table. The casual fans just sat up a little straighter. Nervously.",
      "Deep cut, this — and {cat} keeps its secrets well. Somewhere out there is exactly one cousin who knows it cold. Be that cousin.",
      "From the bottom shelf of {cat}, where the dust is thickest and the devotees live. A misspent youth is about to pay off — somebody's, anyway.",
      "A deep cut, table — {cat} at its most particular. The casual fans may sit this one out in their hearts; the rest of you, lean in."
    ],
    /* Subtraction Pass III — CALIBRATION IN THE OPEN: when the
       ledger has re-marked a question (its effective band stands
       a step from the tag it was written with), Sterling says so
       as the question opens — the house rule spoken at the moment
       it bites, replacing the read / deepcut intro for that
       question. remarkdown: rooms kept acing it, so it plays a
       step easier than written. remarkup: it kept besting rooms,
       so it plays a step harder. Authored, local, no worker. */
    remarkdown: [
      "House rule, in the open: this {cat} question wears a re-mark. Rooms kept acing it at its written band, so the house has stepped it down one. Blame your predecessors — they were too sharp for its old tag.",
      "Re-marked, table — {cat}, playing a step easier than it was written. The ledger keeps score of questions too, and this one kept losing to the room.",
      "This one carries a new mark: {cat}, stepped down a band by the house. Too many tables knew it too well for the tag it was born with.",
      "A confession from the ledger: this {cat} question has been re-marked down. It arrived wearing a harder tag than it earned, and the house has corrected the tailoring.",
      "Re-marked down, table — {cat}, one step easier than written. The question kept embarrassing its own label, so the label changed.",
      "This {cat} question plays below its written band tonight — re-marked by the house after too many rooms walked through it. The tag lied; the question didn't."
    ],
    remarkup: [
      "House rule, in the open: this {cat} question wears a re-mark. It kept besting the room at its written band, so the house has stepped it up one. The ledger believes it now, even if you don't.",
      "Re-marked, table — {cat}, playing a step harder than it was written. This question has been winning its nights, and the house has noticed.",
      "This one carries a new mark: {cat}, stepped up a band. Somewhere out there is a room still telling stories about missing it.",
      "A word from the ledger: this {cat} question has been re-marked up. It has beaten enough rooms at its written band that the house has stopped believing the tag.",
      "Re-marked up, table — {cat}, one step harder than it was written. Questions earn their marks here, and this one has been earning.",
      "This {cat} question carries a heavier mark than it was born with. The house stepped it up — its record against the room demanded it."
    ],
    bluffInvent: [
      "A different animal, this one, table. There is exactly one true answer to it — and the bank is not providing the wrong ones. You are. Lies, please — good ones.",
      "The Bluff, table. I know the truth and I am saying nothing. What I need from each of you is a lie convincing enough to steal a vote.",
      "This question's wrong answers have not been written yet — that's your job. Invent one each, make it sound like the truth wearing its best suit.",
      "One truth hides in this question and the rest is up to you. Write me a lie you'd bet a stranger on, table.",
      "The Bluff, table. One of these answers is true and the bank is providing it. The wrong ones are your department — craftsmanship, please.",
      "A question with only one honest answer, and it isn't yours to give. Invent the rest — lies with posture, table, lies that could run for office."
    ],
    bluffVote: [
      "There they are — one truth, and this table's finest fiction. Pick the one you believe — on your desk.",
      "Read them carefully. Somebody at this table is lying beautifully, and it might be everybody.",
      "The answers, as invented by the accused. Pick the one that's actually true — if you can.",
      "One truth, the rest couture. Read them like you mean it and pick the honest one.",
      "Somewhere in that row is the truth, wearing a row of very confident liars. Choose.",
      "The table has spoken — in fiction. One of those is real. Your desk, your call, table."
    ],
    bluffMark: [
      "Now the accounting of lies. Tap an answer, then the seats that believed it.",
      "Who fell for what? Tap each answer and point me at its believers.",
      "The reckoning, table — whose lie caught whom? Tap an answer, then its audience.",
      "Now we settle the fiction. Tap an answer; point me at everyone it fooled.",
      "Whose lie landed where? The honour system has carried this show for years — tap the answer, then its believers.",
      "The reckoning of lies, table — answer by answer, believer by believer. Tap them in."
    ],
    allHit: [
      "EVERYBODY. The whole table, paid in full. I shall alert the newspapers.",
      "A clean sweep! Drinks are on the house. The house is me. The drinks are imaginary.",
      "The WHOLE table. Every last one of you. I'm not saying it was easy — I'm saying you made it look that way.",
      "A clean sweep, with witnesses! If this were a casino, they'd be escorting us out by now.",
      "The whole table! Every seat, paid. Sterling has hosted a long time, and that sound never gets old.",
      "Unanimous, and correct. The room just played as one instrument, and it was in tune."
    ],
    someHit: [
      "{name} had it — and has company. The finger-vote never lies. Usually.",
      "Paid out to the sharp-eyed. The rest of you: beautiful confidence, wrong answer.",
      "{name} leads the believers home. The money moves, the room murmurs — this, table, is the good stuff.",
      "Banked, and banked properly. The rest of the table is taking notes it will pretend not to need.",
      "{name} had it, and the money has moved accordingly. The rest of the table has questions for itself.",
      "Paid: {name} and the sharp company they keep. Knowledge, table — it spends beautifully."
    ],
    allMiss: [
      "Nobody. Not one finger. The question retires undefeated, and slightly smug about it.",
      "The whole table looked straight at that one and blinked. It happens to the best rooms. Once.",
      "A swing and a miss from the entire orchestra. That question leaves in a limousine, undefeated.",
      "Not a soul had it. The answer slips out the stage door and into the night — and we shall speak of it at breakfast anyway.",
      "A collective blink. The question keeps its money and its mystery, and the table keeps its dignity — mostly.",
      "Nobody in the room. That one goes back in the vault unanswered, wearing a small, satisfied smile."
    ],
    numHit: [
      "{name} called it closest. Somewhere, a maths teacher just felt a small disturbance of pride.",
      "Closest shout: {name}. The number has been respected, and so have you.",
      "Nearest the mark: {name}. Precision like that deserves its own sound effect — the money will have to do.",
      "{name}, closest to the pin. The rest of you were answering a slightly different question, I can only assume.",
      "{name}, nearest the number. The rest of you were in the neighbourhood; {name} had the address.",
      "Closest call: {name}. Guessing is an art, and that was gallery work."
    ],
    numMiss: [
      "Nobody got near it. The number remains at large.",
      "Those guesses were… geographically diverse. No winner this time.",
      "The guesses have scattered to the four winds, and the truth sits untouched in the middle, waving. No money this time.",
      "Somewhere between the bravest guess and the shyest sits the number, unbothered. It keeps the money.",
      "The guesses have landed everywhere except near it. The number keeps its counsel, and its money.",
      "Not a near miss among them. Somewhere, the true number is telling this story at parties."
    ],
    /* Design pass 6 — Cut Two's moment. When the lifeline is spent,
       the moment speaks with THIS pool, drawn locally through the
       shuffle-bag (hostSay) so the line lands with the slash itself
       rather than whenever a fetched beat happens to return — the
       same discipline as the quick-draw call-out. Scissors forward:
       the play is the show's one scarcity being spent in public. */
    cutmoment: [
      "{name} reaches for the scissors — Cut Two! Two wrong answers are snipped clean out of the picture.",
      "Snip, snip — {name} spends the Cut Two. The picture narrows, and the room's breathing with it.",
      "{name} cuts two loose! The blades are out, the net draws tight — now choose well.",
      "The scissors flash for {name} — Cut Two, spent in broad daylight. Two answers fall away.",
      "The blades, for {name} — Cut Two. Two wrong answers leave the card, and the question stands a little plainer.",
      "{name} spends the scissors. Snip, snip — the field narrows to the truth and its nearest impersonator."
    ],
    /* Road-to-9/10 Pass 5 — THE TRAP. When two or more seats fall
       for the SAME wrong answer, the reveal names the answer and
       its fellowship ({names} fell for {answer}) instead of the
       generic beat. The moment is settled at the commit like the
       pot's, so a resumed reveal re-speaks it; it ranks below the
       night's arc and above the quick-draw call-out. */
    trap: [
      "One wrong answer, taken in chorus: ‘{answer}’. {names} fell together — which at least is company.",
      "‘{answer}’ — the answer this table wanted to be true. {names} wanted it most. The question disagrees.",
      "{names} cannot all be wrong the same way by accident — ‘{answer}’ simply looked that true. It wasn’t.",
      "The trap of the night, so far: ‘{answer}’. {names} all reached for it, and it was painted on the ceiling.",
      "‘{answer}’ — it gleamed like the truth and {names} reached for the gleam. Painted scenery, table.",
      "One answer, taken in harmony: ‘{answer}’. {names} sang it together. The composer, regrettably, was wrong."
    ],
    /* Road-to-9/10 Pass 7 — the audition. On a night with a
       guest (one first-timer among veterans, guestNameFor),
       Sterling presents them by name at the Round 1 intro,
       appended to whichever line owns the night — a role in
       the story inside the first five minutes, per the
       research's QI/Chase lesson */
    audition: [
      "One seat tonight is new to this room: {name}, our guest. The room is kind to guests — for exactly one question.",
      "Before we begin, a presentation: {name} sits with us for the first time. Everything you are about to hear about the rest of this table is true, and none of it is a warning.",
      "Tonight the room has a guest — {name}, first time under these lights. Play well, {name}; the book is watching, and it writes in ink.",
      "A new name for the book: {name}, our guest this evening. The regulars know the steps. {name} gets to invent them.",
      "A first-timer among the regulars: {name}, our guest. The room will be gentle — the questions have made no such promise.",
      "The book opens a new page tonight: {name}, first time at this table. Regulars, behave like the legends you believe you are."
    ],
    /* Road-to-9/10 Pass 5 — the second scissors. A Cut Two spent
       after the night's first names the seat that opened the
       blades ({first}); the first spender's own later spends
       keep the plain cutmoment pool — Sterling does not cite a
       player to themselves. */
    cutagain: [
      "The scissors are out again — {name} spends a Cut Two. {first} opened the blades tonight, and the room is getting surgical.",
      "Another Cut Two falls, this one {name}’s. {first} started the cutting tonight — a habit is forming.",
      "{name} cuts two more loose. The blades have been busy since {first} first reached for them.",
      "Cut Two, again — {name} this time. {first} set the scissors loose tonight and they have not rested since.",
      "Again the scissors — {name} this time. Since {first} opened them, the blades have known no rest.",
      "{name} cuts two more. {first} started something tonight, and the table has taken to it."
    ],
    /* Dynamics pass D2 — Second Wind: spoken at the break, only
       when the break actually granted one ({name} is the granted
       trailer, joined when the cellar is shared). The line is
       drawn once, at the moment of the grant, and carried with
       the break's state, so a resumed break repeats the same
       words — and a break that grants nothing stays silent. */
    wind: [
      "Second wind for {name} — the scissors come back. The house looks after its trailers.",
      "A kindness from the cellar: {name} takes the Cut Two back. Last place has its privileges.",
      "{name} sits last, so the house returns the blade — a second wind, and a second chance to spend it well.",
      "{name} trails, so the house intervenes: the Cut Two returns. Spend the second chance like it was the first.",
      "A second wind for {name} — the scissors, restored by the house. Last place is a position, not a verdict.",
      "The house returns {name}'s blade. The room's trailers get one kindness here, and this is it, beautifully timed."
    ],
    longshot: [
      "{name} takes the Long Shot — {chips} chips, a {amount} swing on a single answer. The room leans in.",
      "{name} goes long — {chips} chips, {amount} the swing. The room holds its breath in stereo.",
      "The Long Shot, taken by {name}: {chips} chips against the night, {amount} riding on being right.",
      "{name} believes, and proves it with {chips} chips — the Long Shot, {amount} in the balance.",
      "{name} rides long — {chips} chips, {amount} on one answer. Courage, or arithmetic. Either way, the room approves.",
      "The Long Shot, and it's {name}'s: {chips} chips against the night, {amount} the swing. Sterling does not breathe during these."
    ],
    headline: [
      "The Headline Question, table — double money again, half the clock, and every eye in the room on one card. Make it a good one.",
      "Front page, table: the Headline Question. Twice the money, half the time, all the nerve.",
      "Here it is — the one they print above the fold. The Headline Question: double value, double-quick clock.",
      "Last question of the round, and it's the Headline. Double money again — but the clock runs twice as fast, so think like a headline: fast and bold.",
      "The Headline Question. It closes the round, it doubles the money, and it halves the clock — the front page waits for no one.",
      "Above the fold, table: the Headline. Double money, half the thinking time, and the whole round watching."
    ],
    /* The Golden Question (The Ten, pass 4): the tease is spoken
       ONCE per show, at the Round 1 intro — the EXISTENCE is
       public from the first minute; the position never is. The
       line is drawn at show start and rides the save / host plan,
       so a resumed intro re-presents the same words. */
    goldtease: [
      "One house secret before we start, table: somewhere in the first two rounds, one question is golden. It pays double. I know which one. You don't.",
      "A confidence before the wheel turns: one question in the first two rounds tonight is worth double. Which one? That's my secret, and I keep it beautifully.",
      "House rules, one addition: a golden question hides somewhere in the first two rounds. Double money when it lands, no warning when it comes. It could be any of them. It is exactly one of them.",
      "Listen once, because I say this once: hiding in the first two rounds is a golden question — double pay, in plain sight. I know where it's buried. Dig carefully.",
      "One more house secret, and then Sterling seals his lips: a golden question is hiding in the first two rounds. Double pay. No map.",
      "Before the first spin, a confidence: one question tonight — early, unmarked — is golden. It pays double. It will not announce itself twice."
    ],
    /* ...and the reveal moment. Like the quick-draw call-out, a
       golden reveal speaks THIS pool instead of the generic beat
       and never consumes the AI beat latches; unlike it, the
       golden moment yields to a named streak moment (the streak
       arbitration was settled first, in its own pass). */
    golden: [
      "GOLDEN! There it is, table — that question was gold all along, and it pays DOUBLE.",
      "The gilt comes off: that was the Golden Question. Double money, exactly as secretly promised.",
      "Gold, table! Did you feel the clock hurry? That was why. The Golden Question — double, for everyone who had it.",
      "And THAT was the golden one. Hidden in plain sight, paid in double. Sterling keeps his secrets — and his promises.",
      "GOLD, table — the golden question, exactly where it was hiding. Double money for every right answer.",
      "There it was! The golden one, in plain sight all along. It pays double — Sterling's secrets keep beautifully, don't they?"
    ],
    /* Dynamics pass D1 — the Table Pot. Beats in the reveal
       arbitration's grammar (an authored pool replaces the
       generic beat and never consumes the AI beat latches):
       potfirst is the night's first feed, potgrand is a feed
       that carries the pot past a thousand. {amount} is the
       pot's total after the beat.
       Road-to-9/10 Pass 4 — THE POT'S SECOND ACT: the pot no
       longer rides with the crown. The last question is played
       for it — its bankers split the brass (potaward for one
       taker, potshare for several), and a last question that
       beats the whole table leaves it with the house (pothouse).
       {names} is the takers as a spoken list, {share} one
       taker's cut. */
    potfirst: [
      "And that, table, is the pot's first feeding — {amount} sits in the brass, waiting on the last question.",
      "Nobody banked it, so the pot keeps it: {amount}. The last question of the night will decide whose it is.",
      "Into the pot it goes — {amount}. Unclaimed money doesn't leave this table; it just changes its plans.",
      "The pot opens its account: {amount}. Every miss from here feeds it, and the last question inherits it all.",
      "First money into the brass — {amount}. The pot has begun its slow, patient evening.",
      "Unclaimed, and into the pot: {amount}. It will sit there gleaming until the last question decides its fate."
    ],
    potgrand: [
      "The pot passes a thousand — {amount} in the brass, and growing teeth. Somebody's evening just got heavier.",
      "A thousand and beyond: the pot stands at {amount}. The misses are building somebody a very good night.",
      "Look at it grow — {amount} in the pot. Every question this room fails is a deposit toward the last question.",
      "The pot stands at {amount} — four figures of other people's near-misses, waiting on one question.",
      "{amount} in the brass now. The pot has stopped being a detail and started being a motive.",
      "Look what the misses have built: {amount}. The last question of the night just got louder."
    ],
    potaward: [
      "And the pot — {amount} this table left behind — goes to {names} for the last answer, crown or no crown.",
      "Plus the pot: {amount} in unclaimed money, every dollar of it earned by other people's misses — {names} takes it for landing the last one.",
      "The brass is emptied into {names}'s hands — {amount} from the pot, won on the final question.",
      "And the brass empties to {names} — {amount} of unclaimed money, claimed at the last possible moment.",
      "The pot goes home with {names}: {amount}, gathered from every miss the table made tonight.",
      "{names} takes the pot — {amount}. The last answer was worth more than it knew."
    ],
    potshare: [
      "The last answer was shared, so the brass is too — {share} apiece to {names}, {amount} in all.",
      "{names} split the pot — {share} each, from {amount} in unclaimed money.",
      "The pot had more than one claimant: {share} apiece to {names}. The misses built it; the last answer divided it.",
      "Shared, like the answer: {share} apiece to {names}, out of {amount} in the brass.",
      "The brass divides — {share} each to {names}. {amount} of misses, split by the ones who finally landed one.",
      "More than one hand in the brass: {names} take {share} apiece from {amount}."
    ],
    pothouse: [
      "And the pot — {amount} — stays with the house. The last question beat the whole table, so the brass keeps what the brass collected.",
      "Nobody banked the last one, so {amount} in unclaimed money stays in the brass tonight. The house thanks you for your contributions.",
      "The pot goes unclaimed — {amount}. The last question was the pot's question, and the pot won it.",
      "The brass keeps its treasure: {amount}, unclaimed. The last question outplayed the whole table, and the pot goes home with the house.",
      "Nobody landed the last one, so the pot — {amount} — stays in the brass tonight. The house thanks you for your contributions.",
      "{amount} sits unclaimed in the brass. The house accepts the table's generous donation with a straight face."
    ],
    /* Pass N1 — The Report Card. report is the plain introduction
       printed over the finale's card; reportbig is drawn instead
       when the champion's biggest bank is the night's largest, and
       names only that recorded fact ({name}, {amount}) — Sterling
       reads the same card the table does, and invents nothing. */
    report: [
      "And now the part of the evening where I read your numbers back to you — the report card, table.",
      "Every show leaves its marks. Here is what the night recorded, exactly as it happened.",
      "Sterling keeps books, and tonight's are unusually well kept. The report card, for the record.",
      "The bookkeeping, table — every bank, every miss, exactly as the night wrote it. The report card.",
      "Sterling reads the record aloud exactly once, and the record does not negotiate. Your report card.",
      "What the night wrote down, in ink: the report card. Sterling merely holds the page."
    ],
    reportbig: [
      "The report card holds one number I cannot let pass quietly: {name}'s biggest bank of the night — {amount}, in a single question.",
      "Read the card by all means — but note {name}'s {amount} bank. The night's largest single haul, and a beauty.",
      "One figure on that card deserves its own applause: {name} banked {amount} on one question — the biggest bank of the night.",
      "One line on that card glows: {name}'s {amount} bank — the biggest single haul of the night.",
      "Before you read it yourselves, hear this: {name} banked {amount} on one question tonight. The card's finest figure.",
      "The card holds many numbers, but one stands taller: {name}, {amount}, a single question. The night's biggest bank."
    ],
    /* A3 review, proposal 2 (Jimmy's pick, 2026-11-11): when the
       night was settled by the decider, the report card's line
       says so — the podium's marker knew, and the card is the
       keepsake. Outranks reportbig in reportSayFor: the bank
       still stands as a fact on the champion's own row, but the
       decider is how the night ended. Facts only: a decider
       exists, it was one question, {name} took it. */
    reportdecider: [
      "It came down to one question — the decider — and {name} took it. The card below is the night's record; that was its final word.",
      "Fifteen questions could not separate this table. One more could — the decider — and {name} held their nerve.",
      "The night ended the way nights should: level, tense, one question for everything. {name} answered it. The report card follows.",
      "It took a decider to finish this night, and {name} finished it. The card that follows is the whole story — that was its last line.",
      "Dead level after fifteen, settled by one more: {name} took the decider. Here is the night's record, complete at last.",
      "The night needed one question past its ending, and {name} answered it. The report card, table — with its ending written."
    ],
    /* Pass N2 — House Rules. When the night plays under toggles
       the host chose at setup, Sterling names them once, at the
       Round 1 intro, appended to whichever line owns the bubble
       (the tease's own grammar). {rules} is the prose list of
       what is in force — facts only, composed by rulesProseText
       from the show's own record. The line is drawn once at show
       start and rides the save / the host plan, so a resumed show
       re-presents the identical words. */
    rules: [
      "House rules tonight, table: {rules}. Your call, your table — Sterling merely keeps the books.",
      "One note before the money moves: tonight we play with {rules}. Everything else is the Gilded Hour exactly as it ever was.",
      "The house has agreed to the table's terms: {rules}. I shall pretend they were my idea. We begin.",
      "The night's terms, for the record: {rules}. Agreed by the table, kept by the house.",
      "Tonight's variation, named once: {rules}. Sterling administers; the table decided.",
      "One adjustment to the usual liturgy: {rules}. Everything else proceeds exactly as the Hour demands."
    ],
    /* The Ten, pass 5 — House Players. house is the solo show's
       Round 1 introduction: the arrangement is named honestly,
       with the two cast names drawn in ({a}, {b}); the line is
       drawn at show start and rides the save like the golden
       tease, so a resumed intro re-presents the same words.
       housewin is the finale's line when a house player takes the
       show — spoken authored-only (sayWinnerAuthored), because the
       worker's winner line knows nothing of the house. */
    house: [
      "One chair is yours; the other two belong to the house. {a} and {b} play for Sterling's side tonight — they answer, they bet, they can take the night. Beat them and it is truly yours.",
      "Playing alone? Not at this table. The house sends two of its own — {a} and {b} — to keep the contest honest. They play by every rule you do, and they play to win.",
      "A solo show, with company: {a} and {b} are house players. They think fast, bet their own chips, and spend their own Cut Two. Take the night from them if you can.",
      "The house fills the empty chairs: {a} and {b}, playing for Sterling's side. They know the questions' habits. They do not know mercy, either.",
      "Two seats belong to the house tonight — {a} and {b}. They answer, they bet, they spend, and they would very much like your crown.",
      "Company for the soloist: {a} and {b} play for the house. Beat them fairly and the night is honestly yours."
    ],
    housewin: [
      "The house takes it — {name} played a beautiful show, and the table applauds its own. The record books stay with the guests; the glory, tonight, stays in the family.",
      "{name} for the house! Somewhere, Sterling is smiling into his sleeve. Your crown waits for another night — and it will keep.",
      "A house win, and a fair one: {name} outplayed the room at its own table. The crown stays home tonight — the chase continues.",
      "{name} takes it for the house. No disgrace in the losing, table — only in pretending it didn’t happen.",
      "The house keeps the crown — {name}, playing for Sterling's side, outplayed the room. The chase, table, is the best part anyway.",
      "{name} takes it for the house. A fair win, cleanly played — the guests will have their revenge another night."
    ],
    /* The House Rivalry (solo pass, 2026-11-25): Sterling's memory
       of the soloist's history with each house regular. rivaltheirs
       and rivalyours speak a live streak ({a} the regular, {n} its
       length); rivalold speaks a long acquaintance ({f} meetings,
       {l} taken by the guest, {w} by the regular); the cuppoint
       pools speak when tonight's show decides the race to five;
       the solocup pools are PRINTED on the finale when it does. */
    rivaltheirs: [
      "{a} again — and {a} has taken your last {n} meetings. The house sends its regards, and its problem.",
      "Look who the house sent: {a}, who has beaten you {n} meetings running. Revenge is a dish this kitchen serves nightly.",
      "{a} takes the far chair, {n} meetings unbeaten against you. Sterling keeps the count so you don't have to — though he suspects you do.",
      "It is {a}, of course. {n} straight meetings have gone the house's way when this face sits down. Tonight would be a fine night to end that.",
      "{a} is back at your table, carrying a streak of {n} at your expense. The room expects a contest.",
      "The house does not send {a} by accident. {n} meetings, {n} lessons. Class is in session, if you want it."
    ],
    rivalyours: [
      "{a} returns to the scene of it: you have taken your last {n} meetings. Some chairs hold grudges; this one holds {a}.",
      "The house sends {a} — brave of them. You have won your last {n} meetings against this face, and {a} knows it.",
      "{a} again, and the recent history is yours: {n} meetings running. Defend it.",
      "Your old sparring partner {a} takes a chair. The last {n} meetings went home with you; {a} has come to collect.",
      "{a}, whom you have beaten {n} times straight. The house believes in second chances. And thirds. And fourths.",
      "Across the table, {a} — a face you have had the better of {n} meetings running. Streaks, like guests, eventually leave. Usually."
    ],
    rivalold: [
      "{a} again — {f} meetings so far. Of those, {l} went home with you and {w} with {a}, and neither of you is finished.",
      "An old hand takes the chair: {a}. {f} meetings between you now — {l} yours, {w} theirs. Familiarity breeds a contest.",
      "{a} and you have history — {f} meetings, the count at {l} for you and {w} for {a}. The house could not keep you apart if it tried.",
      "{f} meetings in, {a} still comes back for more. The acquaintance stands {l} to {w} in your favour — or against it. Sterling reads it kindly either way.",
      "{a} once more. {f} meetings deep, {l} taken by you, {w} by the house's own. You know each other's tells by now. Or think you do.",
      "The house deals you {a} — {f} meetings, and the rivalry is the oldest furniture in the room. {l} for you, {w} for them."
    ],
    cuppointyou: [
      "And mark the standing: one more night in the race and the Solo Cup comes to you. The house knows it. Play like it.",
      "Tonight is worth more than a night: take it, and the Solo Cup is yours. The house has sent its best objections.",
      "Four nights banked in the race, one to go. Win tonight and Sterling polishes a cup with your name in mind.",
      "The race stands at match point — yours. Take tonight and the Solo Cup leaves the house's shelf.",
      "One win from the Solo Cup. The house will contest every inch of it, starting now.",
      "Sterling will say it plainly: win tonight and the cup is yours. The house has been reminded as well."
    ],
    cuppointhouse: [
      "And mark the standing: the house sits one win from the Solo Cup. Tonight is the defence of it.",
      "The race is at match point — the wrong way. If the house takes tonight, the Solo Cup stays on its shelf. Spoil it.",
      "Four nights the house has banked. One more and the cup is theirs. Sterling trusts the room finds that unacceptable.",
      "Tonight defends the cup itself: lose, and the house takes the race. Win, and the argument continues.",
      "The house stands one win from the Solo Cup. Favourites have fallen at this exact fence before.",
      "Match point, house. Sterling dislikes the phrase as much as you do. Take the night back."
    ],
    solocupyou: [
      "AND WITH IT, THE SOLO CUP — the race is yours, five nights taken. The shelf has a new name on it.",
      "THE SOLO CUP IS YOURS — five nights in the race. Sterling will have the engraving done by morning.",
      "AND THE SOLO CUP CHANGES HANDS — the house kept it warm; it belongs to the guest now.",
      "FIVE NIGHTS, AND THE RACE IS YOURS — the Solo Cup leaves with the only guest who ever truly wanted it.",
      "THE SOLO CUP, TAKEN — the house applauds, through its teeth, beautifully.",
      "AND THAT SETTLES THE RACE — the Solo Cup is yours. The house requests a rematch era, effective immediately."
    ],
    solocuphouse: [
      "AND WITH IT, THE SOLO CUP STAYS HOME — {name} settles the race for the house.",
      "THE SOLO CUP REMAINS THE HOUSE'S — {name} takes the deciding night.",
      "THE RACE GOES TO THE HOUSE — {name} closes it out, and the cup keeps its old shelf.",
      "AND THE CUP STAYS — {name} for the house, in the deciding night. The next race begins tomorrow.",
      "THE HOUSE TAKES THE RACE — {name} with the final word. Sterling expects the guest's reply, nightly, until further notice.",
      "THE SOLO CUP STAYS ON ITS SHELF — {name} defends it for the house. There will be other races."
    ],
    /* Design pass 3: the Quick-Draw call-out. When the first correct
     * lock-in is banked, this pool REPLACES the reveal's beat line
     * entirely — revealSay / ogRevealSay check for a quick-draw
     * winner first and never consume the AI beat latches on such a
     * reveal, so the call-out and the AI beat never fight. */
    quickdraw: [
      "Quick draw, {name}! First hand up, and right — {amt} for the fastest finger in the room.",
      "{name} beats the whole table to it — first in, and correct. The quick-draw {amt} is yours.",
      "Fastest finger: {name}. Locked in first, locked in right — {amt}, no waiting.",
      "A gunslinger's answer from {name} — drawn first, aimed true. {amt} for the quick draw.",
      "{name} was in before the ink dried — first AND right. {amt} for sheer speed.",
      "First and right: {name}. The quick-draw {amt} rewards the finger that didn't hesitate."
    ],
    /* Hot Streaks (New programme pass 3): the named streak moments.
     * Same discipline as the quick-draw pool — a moment REPLACES the
     * reveal's generic beat and never consumes the AI beat latches.
     * At most one streak line per reveal: the settlement picks the
     * moment (reaching 5+ outranks reaching 3, which outranks a 4+
     * run dying; inside a family, the higher count, then the
     * earlier seat). All authored — no worker round-trip. */
    streak3: [
      "Three straight for {name} — the table has a problem, and its name is {name}.",
      "{name} again! Three in a row — the streak is lit, and the room can feel it.",
      "One, two, three — {name} is streaking, table. Somebody cool that seat down.",
      "{name} makes it three straight. The room has started watching that podium differently.",
      "{name} again — that's three. The streak is young, loud, and entirely {name}'s fault.",
      "Three on the trot for {name}. The table has begun to answer a half-second slower, out of respect."
    ],
    streak5: [
      "Five straight for {name}! This is no longer a streak; it is a residency.",
      "{name} again — five in a row. Sterling is checking the questions for leaks. There are none. It's just {name}.",
      "Five! {name} is putting on a clinic and charging the rest of you tuition.",
      "Five straight. {name} is not playing the questions anymore; the questions are playing {name}.",
      "{name}, five in a row. Sterling has stopped pretending to be surprised and started taking notes.",
      "Five! The streak becomes a feature of the room — {name}, its architect."
    ],
    streakdeath: [
      "{name}'s run ends at {n} — the room exhales.",
      "The streak dies at {n}. {name} gave it a beautiful life; the question that killed it should be ashamed.",
      "All good runs end: {name}'s stops at {n}. The table applauds the run, not the ending.",
      "{n} straight, and then the wall. {name}, the room will remember the run.",
      "The run ends at {n} for {name}. Even the applause has a catch in it — that was a streak worth watching.",
      "{name}'s streak stops at {n}. The question that ended it will be remembered; so will the run."
    ],
    /* Sterling made present (improvement Pass 4, 2026-11-17): the
       night's own story, keyed to what actually happened at this
       table — hand-authored pools, fired by the arc tracker and
       the reveal arbitration, never by a generator */
    comeback: [
      "Mark the moment: {name} was a thousand down in this room and now leads it. A comeback does not knock — it kicks the door.",
      "From the back of the room to the front of it — {name}'s comeback is complete. The lead belongs to the seat nobody was watching.",
      "{name} has climbed out of a four-figure hole and taken the lead. If this comeback holds, breakfast will hear of it.",
      "A thousand down, and now the lead: {name}. Comebacks are the room's favourite genre, and this one is beautifully bound.",
      "{name} has walked the whole room back — from a four-figure hole to the front of it. The lead has a new name.",
      "The climb is complete: {name}, once a thousand behind, leads this table. Sterling has underlined it twice."
    ],
    collapse: [
      "And there it goes — {name} held this room by a thousand and the lead has slipped away. A collapse in evening dress is still a collapse.",
      "{name}'s thousand-dollar cushion is spent, and the lead with it. The room has watched a collapse and said nothing out of respect.",
      "The fall is complete: {name} once towered over this table, and now trails it. Every collapse needs a witness — you are all witnesses.",
      "{name} led this room by a thousand, and the lead is gone. The room files the collapse under evenings it will describe carefully.",
      "The cushion is spent and the lead with it — {name}'s collapse, witnessed by all, described by none. Until breakfast.",
      "From a thousand clear to chasing: {name}'s lead has left the building. Collapses, like streaks, become part of the furniture."
    ],
    bluffsweep: [
      "{name}'s lie fooled the whole table — every single picker walked into it. The truth stood in the room and nobody looked at it.",
      "A clean sweep of deception: {name} fooled the whole table. Sterling has checked — the lie was not even that good. The table simply believed.",
      "{name} fooled the whole table with a straight face and an invented answer. That is not luck; that is craft.",
      "Every picker. Every single one. {name}'s invention swept the table and the truth watched from the corner.",
      "{name} fooled the entire room with a fabricated answer. The Bluff requests permission to frame this moment.",
      "A total sweep: {name}'s lie took every vote the truth didn't. The truth got none. Magnificent, and slightly alarming."
    ],
    bluffbig: [
      "{name}'s lie fooled {n} of you — the invention outpolled the truth, and it pays like it means it.",
      "{n} players bought what {name} was selling, and none of it was true. The Bluff bows to its author.",
      "{name} fooled {n} seats with a made-up answer. Somewhere, the truth is asking for a recount.",
      "{n} seats believed {name}'s invention. The truth is considering legal action.",
      "{name}'s lie outdrew the truth by {n} believers. Fiction, professionally done.",
      "Count them: {n} fooled by {name}. The Bluff pays its respects — and its money."
    ],
    bluffnone: [
      "Nobody bit. Every lie at this table fooled nobody — the truth was spotted, sniffed, and taken home.",
      "A table of skeptics: the inventions fooled nobody tonight. The Bluff respects a room it cannot move.",
      "Not one seat was fooled — the lies fooled nobody, and the truth never looked safer.",
      "No takers. The table read every lie like a contract and signed none of them.",
      "The inventions fooled nobody. This room's suspicion is its finest garment, and it wears it well.",
      "Not a single believer. The Bluff bows to a table it could not move an inch."
    ],
    winner: [
      "{name} takes the Gilded Hour! The confetti is real, the money is imaginary, and the glory is legally binding.",
      "And the Hour belongs to {name}. Table, applaud. {name}, bow. I shall pretend not to enjoy this.",
      "{name}, the Hour is yours. The rest of you were magnificent and narrowly outshone — Sterling applauds until his gloves wear thin.",
      "Raise the lights for {name}, champion of the Gilded Hour. The crown is invisible; the bragging rights are extremely visible.",
      "The Hour belongs to {name}. The crown is pretend, the money is pretend — the winning, table, is entirely real.",
      "{name} takes the Gilded Hour. Applause, please — and {name}, the room is yours to gloat in, briefly and beautifully."
    ],
    /* Design pass 4: the champion returns. Shown as its own small
       line in the online lobby when a seated player's name matches
       the defending champion's — never an edit of the greeting
       itself, whatever supplied it. */
    champreturn: [
      "And look who's back — {name}, the defending champion, returning to guard the crown.",
      "{name} has taken a seat. The defending champion does not surrender a title quietly.",
      "The champion returns: {name} is in the room, and tonight's crown suddenly has a guard.",
      "{name} is back — the crown's current keeper, returning to defend it in person.",
      "The champion takes a seat: {name}. Titles are heavy; {name} carries it like a coat.",
      "Look who returns — {name}, defending champion. The crown has a guard tonight, and the guard has a record."
    ],
    /* Designer pass 5 (research programme Pass 3) — Sterling
       remembers: when a table returns as the same group that
       played the last recorded show on this device, the opening
       frame is a callback to that night, composed from the
       record (composeMemoryLine picks the pool the facts can
       fill — every line's vars are guaranteed by its gate).
       rematch: a winner and a real margin. rematchtotal: a
       winner, told by their total. rematchhonour: one of the
       night's honours, still held by the named guest.
       rematchdraw: the last night crowned nobody here. */
    rematch: [
      "Welcome back to the scene of the crime. Last time this table played, {winner} took the night by {margin} — a debt the rest of you have carried long enough.",
      "The same table, back for more. {winner} won the last one by {margin}; I've kept the receipt, and so, I suspect, have they.",
      "Back again — and not a moment too soon. Last time: {winner}, by {margin}. Somebody balance the books.",
      "The rematch, table. Last time, {winner} by {margin} — a result the rest of this room has been rehearsing answers to ever since.",
      "Same table, unfinished business: {winner} took the last one by {margin}. Sterling kept the table set.",
      "Back at the scene: {winner} won the last meeting by {margin}. Debts, table. Tonight we settle."
    ],
    rematchtotal: [
      "This table has history: last time out, {winner} took the night with {total}. The crown remembers, even if the losers pretend not to.",
      "Welcome back. {winner} closed the last show at this table with {total} — a number the rest of you have seen in your sleep.",
      "Same seats, same stakes. {winner} won the last one. That is the whole speech; the rest is revenge.",
      "Last time at this table, {winner} closed with {total}. The number has been on the room's mind — Sterling has checked.",
      "{winner} owns this table's last headline: {total}. The rest of you have had time to compose a reply.",
      "The book says {winner}, {total}, last time out. Tonight the book opens a fresh page — same table, same argument."
    ],
    rematchhonour: [
      "{honourName} walked off with {honour} the last time this table played. It is still theirs to lose.",
      "One thing this table remembers: {honourName} held {honour} last time out. Somebody take it off them.",
      "Last time here, {honour} belonged to {honourName}. The rest of you were there. You saw it. It clearly still stings.",
      "{honour} went home with {honourName} last time. It returns tonight as a target.",
      "The book remembers what the table pretends to forget: {honourName} holds {honour} from the last meeting.",
      "One laurel is already spoken for: {honourName} took {honour} last time out. Somebody relieve them of it."
    ],
    rematchdraw: [
      "The last time this table played, nobody took the crown — dead level, unfinished business. We finish it tonight.",
      "This table owes me a champion: last time out, the night ended level. Sterling has kept the table set ever since.",
      "Last time this table played, the night ended level — a champion owed and unpaid. Tonight we collect.",
      "The last show at this table crowned nobody. The crown has waited patiently. It waits no longer.",
      "Last time, this table played fifteen questions and crowned nobody. The debt is outstanding, and Sterling collects tonight.",
      "A level finish, last time out — the crown went unclaimed and the argument unresolved. We resolve it tonight."
    ],
    /* New programme pass 1 — the Decider. All four pools are LOCAL
       (authored, drawn through hostSay / authoredLine — no worker
       round-trip may gate the show's tensest beat). The intro names
       the two leaders through {a} and {b}; decideragain opens each
       re-dealt decider after a dead-level call; deciderhit speaks
       at the reveal when one call is closest; deciderlevel speaks
       when the closest calls are identical and it goes again;
       deciderwin is the finale's authored winner line when the
       crown was taken head-to-head. */
    decider: [
      "Dead level at the top — {a} and {b}, level on money and out of questions. So: one more. The Decider. Closest number takes the crown.",
      "The scoreboard refuses to split {a} and {b}, so we settle it the honest way — one question, two numbers, nearest to the truth takes the Hour.",
      "Nothing between them. Nothing at all. {a}, {b} — the Decider: one closest-number question, and the crown goes to the nearer call.",
      "{a} and {b}, level to the dollar, out of questions. The Decider, then: one number, nearest takes everything.",
      "The table cannot separate {a} and {b}, so the house will. One closest-number question for the crown.",
      "Dead level. {a}, {b} — one more question, of a different kind: call a number, and let the truth judge the distance."
    ],
    decideragain: [
      "Still nothing between them — so we go again. A fresh number, a fresh call. The Decider does not blink.",
      "The Decider deals another. Same two, same crown, new number — somebody be nearer this time.",
      "Again, then. The Decider has infinite patience and exactly one question at a time.",
      "Neither would yield, so the Decider asks once more. This is not indecision, table — this is thoroughness.",
      "Level again — the Decider shrugs, shuffles, and asks once more. It has nowhere else to be.",
      "Neither number would yield. Again, then — the Decider's patience is a house feature."
    ],
    deciderhit: [
      "{name} called it closest — the Decider has spoken, and so has the crown.",
      "Nearest the truth when everything rode on one number: {name}. The Decider is decisive after all.",
      "Closest when it mattered most: {name}. The Decider has its answer, and so does the crown.",
      "One number nearer than the other — {name} takes the Decider, and the night with it.",
      "Nearest, when nearest was everything: {name}. The Decider rests its case.",
      "{name} called it closest. One number, one crown, no appeals."
    ],
    deciderlevel: [
      "Identical. The same distance, to the unit. The number refuses to choose — so the Decider goes again.",
      "Dead level AGAIN. Even the truth can't split them. Another question, then.",
      "The same distance, again, to the unit. The Decider shrugs and deals once more.",
      "Level. Perfectly, stubbornly level. The Decider will ask again — it is enjoying this.",
      "The same distance. Again. The Decider is beginning to suspect collusion and deals once more.",
      "Level to the unit, a second time. The truth refuses to arbitrate — another question."
    ],
    deciderwin: [
      "{name} takes the Gilded Hour — and took it the hard way, closest to the truth with the whole show on one number.",
      "The crown goes to {name}, won head-to-head in the Decider. Nobody can say it was given away.",
      "Won in the Decider, which is to say won outright: {name} takes the Hour.",
      "{name}, champion by the narrowest instrument the house owns — one number, nearest the truth. The crown fits.",
      "{name} takes the Hour by the Decider's narrow arithmetic — closest number, whole crown.",
      "Won the hard way, in the Decider: {name}. The crown was earned one digit at a time."
    ],
    /* Programme pass 4 — Rematch Night. winnernight is the finale's
       authored winner line when this show's win also took the
       NIGHT (the winner's third series win): the beat must
       acknowledge the night, not just the show, so it is spoken
       authored-only (sayWinnerAuthored — the worker's generic
       winner line knows nothing of the series and may not displace
       it). scattered is the online lobby's explanation when a
       rematch tap finds no player still seated: the
       room stays open, the night pauses, nobody is blamed. */
    winnernight: [
      "{name} takes the show — and with it, the night. Three wins in one evening: the argument is over, and {name} won it.",
      "The show is {name}'s, and so is the night — first to three, and reached in style. Somebody frame the evening.",
      "Once more, {name} — and that makes three. The night has a name on it now, table, and you are all looking at them.",
      "Three shows, one evening, one name: {name} takes the night. The room will be telling this one accurately — it needs no embellishment.",
      "{name} again — three for the night. Sterling declares the evening closed and the argument settled.",
      "The night is {name}'s: three wins, first to three, no recount requested. Somebody write it in the book in the good ink."
    ],
    scattered: [
      "The table has scattered — every seat stands empty, and a rematch needs someone still in theirs. The room stays open: gather your people, and Sterling will deal again.",
      "Every chair stands empty and the room has gone quiet. This room stays open while you round them up — Sterling keeps the lights on.",
      "A rematch needs a table, and the table has gone home. The room keeps its code and its patience — bring them back.",
      "The seats are empty and the hour is late, but the room endures. Gather the table, and we go again.",
      "The room is empty and the code still warm. When the table gathers again, Sterling deals — the hour keeps its appointments.",
      "Every seat empty, the lights low. This room waits — gather the table and the show resumes where the night left it."
    ]
  };
  /* Improvement 5 — Sterling's category lines: reveal-moment pools
     keyed by category. "bank" lines read true whether one seat or the
     whole table banked; "miss" lines are for a whole-table miss. No
     line claims a fact about any specific question, so each is safe
     on every question its category can deal. */
  var CAT_LINES = {
    "Movies": {
      bank: [
        "The credits roll, and the money's already optioned for the sequel.",
        "Somewhere, a projectionist is nodding. Paid, and properly earned.",
        "Box-office gold. That answer just opened at number one."
      ],
      miss: [
        "That one goes straight to the cutting-room floor.",
        "The house lights come up on an empty cinema. Nobody had it.",
        "A twist ending — the question wins, the table applauds politely, and no money changes hands."
      ]
    },
    "TV": {
      bank: [
        "The ratings are in, and that answer is a hit. The money moves.",
        "A word from our sponsor — the sponsor is this table, and it's just been paid.",
        "Broadcast to the whole room and received in perfect quality: one correct answer, fully paid."
      ],
      miss: [
        "Dead air. That question was cancelled after a single showing.",
        "The test pattern comes up — nobody in the room was receiving that one.",
        "Someone changed the channel at exactly the wrong moment. That question is gone."
      ]
    },
    "Music": {
      bank: [
        "Straight in at number one. The money dances; let it.",
        "Gold-record behaviour. Played loud, paid in full.",
        "The B-side wins for once — and it pays like the A-side."
      ],
      miss: [
        "The needle skips clean over that one. Nobody was humming it.",
        "Off the charts in entirely the wrong direction. A blank, in stereo.",
        "That tune fades out with the whole room silent. A sad little outro."
      ]
    },
    "Ads & Jingles": {
      bank: [
        "Operators are standing by — and the money has already moved. Sold!",
        "But wait, there's more. There's money. Beautifully caught, table.",
        "That answer just moved the whole warehouse. Paid, with a jingle on top."
      ],
      miss: [
        "The offer expired while the table was still reading the small print.",
        "No sale. The product stays on the shelf — and so does the money.",
        "The jingle played to an empty room. A small tragedy, in three-part harmony."
      ]
    },
    "Toys & Games": {
      bank: [
        "Straight out of the toy box and into the bank. Paid!",
        "A winning move in the game inside the game. The money changes hands.",
        "Do not pass go — collect the money on your way past. Earned, table."
      ],
      miss: [
        "That one goes back in the box, unplayed.",
        "The whole table landed on the one square with nothing on it. The dice show no remorse.",
        "Some games you win; some games win you. That question just won."
      ]
    },
    "Saturday Morning": {
      bank: [
        "Part of a balanced breakfast: cartoons, cereal, and a cash prize.",
        "The cartoons would be proud — that answer earns the good cereal and the money to match.",
        "Saturday rules: stay in your pyjamas, get it right, get paid."
      ],
      miss: [
        "The bowl is empty and so is the table. That question went back to bed.",
        "Somebody changed the channel mid-cartoon, and the moment is gone.",
        "All that sugar on board, and still nobody caught it. The morning moves on."
      ]
    },
    "The Dial-Up Years": {
      bank: [
        "Connected at last — and this pays better than 56k ever did.",
        "The handshake completes, the page loads, the money arrives. Worth every beep.",
        "You've got mail, table — and it contains money."
      ],
      miss: [
        "Connection lost. That question timed out on everybody.",
        "A busy signal. The answer was engaged elsewhere.",
        "The download stalled at ninety-nine percent. So near, and yet so dial-up."
      ]
    },
    "The Bookshelf": {
      bank: [
        "From the top shelf, and it pays in hardcover. The table reads beautifully tonight.",
        "Well-read and well-paid. The library fines are forgiven.",
        "A first-edition answer — signed, sealed, and worth every penny."
      ],
      miss: [
        "The table has reached the chapter where nobody knows. We turn the page together.",
        "Dog-eared, underlined, and still missed. The book closes on that one.",
        "Some stories withhold their endings. That question was one of them."
      ]
    }
  };
  /* Host lines are drawn from a shuffle-bag per pool: every variant
     plays once before any variant repeats, and a refill never opens
     with the line that just played — so even a two-line pool cycled
     fifteen times a show stops sounding like a loop. Bags reset with
     each new show (startShow / ogStartShow). */
  var lineBags = {}, lineLast = {};
  function drawLine(kind) {
    var pool = HOST[kind] || ["…"];
    var bag = lineBags[kind];
    if (!bag || !bag.length) {
      bag = shuffle(pool.map(function (_, i) { return i; }));
      if (pool.length > 1 && bag[0] === lineLast[kind]) { var t = bag[0]; bag[0] = bag[1]; bag[1] = t; }
      lineBags[kind] = bag;
    }
    var idx = bag.shift();
    lineLast[kind] = idx;
    return pool[idx];
  }
  function resetLineBags() { lineBags = {}; lineLast = {}; revealPlayed = {}; revealLast = {}; }
  function authoredLine(kind, vars) {
    var line = drawLine(kind);
    if (vars) for (var k in vars) line = line.split("{" + k + "}").join(vars[k]);
    return line;
  }
  /* Improvement 5 — reveal draws for the five outcome pools run
     through one played-set per kind that folds the current question's
     category lines in with the generic pool: nothing repeats until
     everything eligible has played, a fresh cycle never opens with
     the line that just played, only the CURRENT category is ever
     eligible (a Movies line can land only on a Movies question), and
     with both pools stocked the category takes roughly half of the
     eligible reveals. */
  var revealPlayed = {}, revealLast = {};
  var REVEAL_BANK_KINDS = { allHit: true, someHit: true, numHit: true };
  var REVEAL_MISS_KINDS = { allMiss: true, numMiss: true };
  function drawRevealLine(kind, cat) {
    if (!REVEAL_BANK_KINDS[kind] && !REVEAL_MISS_KINDS[kind]) return drawLine(kind);
    var gen = HOST[kind] || ["…"];
    var sub = REVEAL_BANK_KINDS[kind] ? "bank" : "miss";
    var catPool = (cat && CAT_LINES[cat] && CAT_LINES[cat][sub]) || null;
    var played = revealPlayed[kind] || (revealPlayed[kind] = {});
    function candidates() {
      var out = [], i;
      for (i = 0; i < gen.length; i++) if (!played["g" + i]) out.push("g" + i);
      if (catPool) for (i = 0; i < catPool.length; i++) if (!played["c" + i]) out.push("c" + i);
      return out;
    }
    var cand = candidates();
    if (!cand.length) {
      revealPlayed[kind] = played = {};
      cand = candidates();
      if (cand.length > 1 && revealLast[kind]) {
        var lastId = revealLast[kind];
        cand = cand.filter(function (id) { return id !== lastId; });
      }
    }
    var id = cand[Math.floor(rng() * cand.length)];
    played[id] = true;
    revealLast[kind] = id;
    return id.charAt(0) === "g" ? gen[Number(id.slice(1))] : catPool[Number(id.slice(1))];
  }
  function revealLine(kind, vars, cat) {
    var line = drawRevealLine(kind, cat);
    if (vars) for (var k in vars) line = line.split("{" + k + "}").join(vars[k]);
    return line;
  }
  function hostSay(kind, vars) {
    $("hostLine").textContent = authoredLine(kind, vars);
    hostPanelSync();
    /* Pass 6: Sterling's line sets the hostbar's height, and the
       seats' reveal growth does the same below — both land AFTER
       the stage() paint that first measures the fit, so the fit
       is re-measured whenever either choke point runs (hostSay
       here; renderSeats calls fitStage at its own end). */
    fitStage();
  }
  /* a fully composed line (the Intermission's recap, the Rematch
     series framing) spoken verbatim — no pool draw, no fetch: the
     facts in it must land exactly as composed */
  function hostSayText(line) {
    var h = $("hostLine"); if (h) h.textContent = line;
    hostPanelSync();
  }
  /* Sterling shrink Pass 1 — quiet on the ordinary: the routine
     beats (the spin patter, the per-question read line, the vote
     and mark patter, the generic reveal line) no longer draw a
     pool line; the bubble clears and the card, the melt and the
     scoreboard carry the beat. Sterling speaks when something
     happens — the judging, the events, the remembering. The fit
     is re-measured here for the same reason hostSay does it: a
     cleared line changes the hostbar's height after the paint
     that measured it. */
  function hostQuiet() {
    hostSayText("");
    fitStage();
  }
  /* Sterling shrink Pass 4 — the panel rests: while the bubble
     is empty, #hostbar wears .resting (the medallion settles —
     smaller, dimmer, muted — and the bar's wash deepens, in
     06-polish-motion.css); the moment a line lands it returns
     to full presence. One observer on #hostLine keeps the class
     honest across every way the bubble is written — hostSay,
     hostSayText, hostQuiet, the composed recaps that assign
     textContent directly, and the pulse's appends. Layout never
     changes, so no fit measurement is involved. */
  function hostPanelSync() {
    var bar = document.getElementById("hostbar"), line = document.getElementById("hostLine");
    if (!bar || !line) return;
    bar.classList.toggle("resting", !(line.textContent || "").trim());
  }

  /* ---------- dom helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function el(html) { var d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; }
  function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  /* ---------- marquee bulbs (study): spaced around a frame, chasing ---------- */
  function buildBulbs(frame) {
    if (!frame || frame.dataset.bulbs) return;
    var w = frame.clientWidth, h = frame.clientHeight;
    if (!w || !h) return;
    frame.dataset.bulbs = "1";
    var spacing = 44, n = 0, x, y, b;
    function add(bx, by) {
      b = document.createElement("span");
      b.className = "bulb" + (n++ % 2 ? " b" : "");
      b.style.left = bx + "px"; b.style.top = by + "px";
      frame.appendChild(b);
    }
    for (x = spacing / 2; x < w; x += spacing) { add(x, 0); add(x, h); }
    for (y = spacing; y < h - 4; y += spacing) { add(0, y); add(w, y); }
  }

  /* ---------- the cast (original flat illustration, from the study) ---------- */
  /* Cast pass 1 — Sterling redrawn to a portrait standard (the same
     man, better drawn): eyes with whites and irises around the SAME
     r=6.5 pupils the blink/glance/gesture CSS animates, shaped brows,
     a nose line instead of the blob, cel shading from one light
     (upper-left: one shade step on the face's lower-right, one on the
     suit's right side), a coif with a part, silver at the temples, and
     finished tailoring — notched lapels, a proper tie, a pocket
     square, and the wheel worn as a brass lapel pin. The title screen
     carries this same body inline (index.html); the badge carries it
     at 120-unit scale. Podium + arms below are untouched geometry. */
  /* Visual pass V1 — Sterling in planes: the flat figure is rebuilt
     as drawn planes inside the same footprint and poses. The cast
     shadow pools at his feet; the torso rides the body plane; the
     head (ears, face, hair — and the face variant, painted last
     inside the head plane exactly as it painted last before) rides
     the head plane; each arm keeps its own gesture group (.st-arm —
     geometry and timing untouched) inside a plane wrapper. Every
     plane carries a painted rim: a silhouette copy offset toward
     the light (upper-left, the cel shading's own light) wearing
     .st-rim, which style.css fills with the live category's colour
     — brass when no category is live. The pose classes the rig
     already fires translate the planes a few pixels with a hair of
     stagger (style.css): arm leads, head follows, body settles,
     the shadow drifts opposite. No pose changes shape — only
     depth. The title figure and the host-face bust in index.html
     wear the same groups, so every Sterling stands in planes. */
  var STERLING_DEFS =
    '<defs><radialGradient id="stShadGrad" cx="50%" cy="50%" r="50%">' +
    '<stop offset="0" stop-color="#000" stop-opacity=".5"/>' +
    '<stop offset=".55" stop-color="#000" stop-opacity=".26"/>' +
    '<stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
    /* THE ARTISTIC PASS (2026-11-20, Jimmy's word — "more artistic, not
       engraved"): the study's painted kit, shared by every Sterling.
       Modelled skin, gradient hair and silk, soft-shadow filters. */
    '<radialGradient id="artSkin" cx=".38" cy=".3" r=".95">' +
    '<stop offset="0" stop-color="#FAD3A6"/><stop offset=".55" stop-color="#F4B183"/>' +
    '<stop offset="1" stop-color="#DE8F5C"/></radialGradient>' +
    '<radialGradient id="artBlush" cx=".5" cy=".5" r=".5">' +
    '<stop offset="0" stop-color="#EE785C" stop-opacity=".5"/>' +
    '<stop offset="1" stop-color="#EE785C" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="artHair" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#22385E"/><stop offset=".6" stop-color="#14263F"/>' +
    '<stop offset="1" stop-color="#0B1728"/></linearGradient>' +
    '<linearGradient id="artSuit" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#16283F"/><stop offset="1" stop-color="#0A1526"/></linearGradient>' +
    '<linearGradient id="artTie" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#F0568C"/><stop offset="1" stop-color="#B92A5C"/></linearGradient>' +
    '<filter id="artSoft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>' +
    '<filter id="artSoft2" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.4"/></filter></defs>';
  var STERLING_SHADOW =
    '<g class="st-shadow"><ellipse cx="150" cy="372" rx="122" ry="11" fill="url(#stShadGrad)"/></g>';
  var STERLING_TORSO =
    '<g class="st-rim" transform="translate(-2.5,-2)"><path d="M52,380 L64,258 Q68,206 128,196 L192,196 Q252,206 256,258 L268,380 Z"/></g>' +
    '<path d="M52,380 L64,258 Q68,206 128,196 L192,196 Q252,206 256,258 L268,380 Z" fill="url(#artSuit)"/>' +
    '<path d="M196,197 Q250,208 254,258 L266,380 L200,380 C206,320 206,250 196,197 Z" fill="#0A1526"/>' +
    '<path d="M134,196 L186,196 L160,292 Z" fill="#FFF6E8"/>' +
    '<path d="M126,196 L160,242 L138,310 L110,216 L119,207 L105,199 Q114,193 126,196 Z" fill="#1C3258"/>' +
    '<path d="M194,196 L160,242 L182,310 L210,216 L201,207 L215,199 Q206,193 194,196 Z" fill="#142847"/>' +
    '<path d="M150,199 L170,199 L166,221 L154,221 Z" fill="#C93A68"/>' +
    '<path d="M154,221 L166,221 L171,261 L160,283 L149,261 Z" fill="url(#artTie)"/>' +
    '<path d="M160,221 L166,221 L171,261 L160,283 Z" fill="#D1356B"/>' +
    '<path d="M134,196 L152,196 L146,210 L133,205 Z" fill="#FFF6E8"/>' +
    '<path d="M186,196 L168,196 L174,210 L187,205 Z" fill="#F3E4CE"/>' +
    '<path d="M199,255 L223,249 L219,265 L203,265 Z" fill="#FFF6E8"/>' +
    '<path d="M211,252 L223,249 L221,257 Z" fill="#E9CD8A"/>' +
    '<svg x="111" y="222" width="19" height="19" viewBox="0 0 120 120" aria-hidden="true"><use href="#emblem"></use></svg>' +
    '<path d="M194,196 L215,199 L210,216 L182,310 L160,310 L160,242 Z" fill="#000" opacity=".12"/>' +
    '<rect x="146" y="158" width="28" height="42" rx="9" fill="url(#artSkin)"/>' +
    '<rect x="146" y="184" width="28" height="13" fill="#D97F4A" opacity=".55"/>';
  var STERLING_HEADART =
    '<g class="st-rim" transform="translate(-2.5,-2)"><ellipse cx="160" cy="118" rx="64" ry="70"/><path d="M97,128 C90,84 96,40 128,26 C150,17 186,18 208,34 C226,48 232,84 223,128 C220,104 212,86 200,78 C192,84 184,84 176,72 C168,60 150,58 136,64 C118,70 104,92 97,128 Z"/></g>' +
    '<circle cx="94" cy="124" r="13" fill="url(#artSkin)"/><circle cx="93" cy="122" r="5" fill="#E89A63" opacity=".7"/>' +
    '<circle cx="226" cy="124" r="13" fill="url(#artSkin)"/><circle cx="227" cy="122" r="5" fill="#E89A63" opacity=".7"/>' +
    '<ellipse cx="160" cy="118" rx="64" ry="70" fill="url(#artSkin)"/>' +
    '<path d="M210,80 A64 70 0 0 1 154,188 C180,170 201,138 204,112 C205,98 208,88 210,80 Z" fill="rgba(146,72,32,.34)" filter="url(#artSoft)"/>' +
    '<path d="M163,113 L157,136 Q156,143 163,144 Q168,144 170,141" stroke="#D97F4A" stroke-width="4" stroke-linecap="round" fill="none"/>' +
    '<ellipse cx="110" cy="142" rx="11" ry="6.5" fill="url(#artBlush)"/>' +
    '<ellipse cx="206" cy="140" rx="10" ry="6" fill="url(#artBlush)"/>' +
    '<path d="M210,80 A64 70 0 0 1 154,188 C180,170 201,138 204,112 C205,98 208,88 210,80 Z" fill="#000" opacity=".05"/>' +
    '<ellipse cx="126" cy="94" rx="30" ry="36" transform="rotate(-10 126 94)" fill="#FFF" opacity=".07"/>' +
    '<path d="M97,128 C90,84 96,40 128,26 C150,17 186,18 208,34 C226,48 232,84 223,128 C220,104 212,86 200,78 C192,84 184,84 176,72 C168,60 150,58 136,64 C118,70 104,92 97,128 Z" fill="url(#artHair)"/>' +
    '<path d="M224,122 C229,88 224,54 209,37" stroke="rgba(233,205,138,.45)" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
    '<ellipse cx="207" cy="64" rx="21" ry="27" transform="rotate(8 207 64)" fill="#000" opacity=".15"/>' +
    '<path d="M148,31 C132,35 119,46 111,60 C121,44 134,35 148,31 Z" fill="#C2CEDF" opacity=".65"/>' +
    '<path d="M101,100 C104,84 110,72 120,65 C112,76 108,90 108,108 C104,105 102,102 101,100 Z" fill="#A9B8D2" opacity=".55"/>' +
    '<path d="M219,100 C216,84 210,72 200,65 C208,76 212,90 212,108 C216,105 218,102 219,100 Z" fill="#A9B8D2" opacity=".55"/>' +
    '<path d="M124,41 C142,30 166,28 186,34 C164,32 142,34 124,41 Z" fill="#24365E" opacity=".85"/>';
  /* The eye: almond white, iris, the r=6.5 pupil the rig animates,
     one spec dot — wrapped in .st-eye so st-blink can flatten the
     whole eye now that there is a white to close (see style.css). */
  function STERLING_EYE(cx) {
    return '<g class="st-eye">' +
      '<path d="M' + (cx - 14) + ',110 Q' + cx + ',98 ' + (cx + 14) + ',110 Q' + cx + ',120 ' + (cx - 14) + ',110 Z" fill="#FFF9F0" stroke="#0E1C33" stroke-width="3"/>' +
      '<circle cx="' + cx + '" cy="110" r="8.6" fill="#7A4A21"/>' +
      '<circle cx="' + cx + '" cy="110" r="6.5" fill="#0E1C33"/>' +
      '<circle cx="' + (cx - 2.5) + '" cy="107.5" r="2.2" fill="#FFF6E8"/></g>';
  }
  var STERLING_FACE_SMIRK =
    '<path d="M106,93 Q128,84 151,89 L149,95 Q128,89 108,98 Z" fill="#0E1C33"/>' +
    '<path d="M169,83 Q192,69 214,81 L212,88 Q192,76 171,89 Z" fill="#0E1C33"/>' +
    STERLING_EYE(131) + STERLING_EYE(189) +
    '<path d="M125,149 Q160,168 197,139" stroke="#7C2D3E" stroke-width="6.5" stroke-linecap="round" fill="none"/>' +
    '<path d="M197,139 Q203,134 204,127" stroke="#7C2D3E" stroke-width="5" stroke-linecap="round" fill="none"/>';
  var STERLING_FACE_PRESENT =
    '<path d="M106,91 Q128,78 151,85 L149,91 Q128,84 108,96 Z" fill="#0E1C33"/>' +
    '<path d="M169,85 Q192,78 214,91 L212,96 Q192,84 171,91 Z" fill="#0E1C33"/>' +
    STERLING_EYE(131) + STERLING_EYE(189) +
    '<path d="M121,143 Q160,188 199,143 Q160,162 121,143 Z" fill="#9C4250"/>' +
    '<path d="M129,146 Q160,158 191,146 Q160,151.5 129,146 Z" fill="#FFFFFF"/>' +
    '<path d="M136,159 Q160,167 184,159" stroke="rgba(255,190,170,.5)" stroke-width="2" fill="none" stroke-linecap="round"/>';
  /* Visual stage 2 — the podium + arms. The podium is drawn INSIDE
     Sterling's SVG, in front of the torso's lower half, so it scales
     with him in every layout for free: an ink lectern with a brass
     rail and the wheel medallion mounted on its front, its base on
     the SVG's own floor line (y=380). His arms pivot at the
     shoulders (84,218) / (236,218); at rest the forearms come in
     over the podium's top slab and the hands sit ON it — the
     natural host pose, and the pose every screenshot judges. The
     gesture classes (st-sweep / st-point-*) live on #scr-game and
     rotate these groups in style.css; the finale's "present" face
     keeps the same rest arms — the bow is the zone's own animation
     and no gesture ever fires there. */
  var STERLING_PODIUM =
    '<g class="st-podium">' +
    '<path d="M74,380 L88,306 L232,306 L246,380 Z" fill="#0A1424"/>' +
    '<path d="M84,380 L96,314 L224,314 L236,380 Z" fill="#0D1B33"/>' +
    '<path d="M160,306 L232,306 L246,380 L160,380 Z" fill="#000" opacity=".16"/>' +
    '<path d="M74,380 L88,306 L160,306 L160,380 Z" fill="#FFF" opacity=".05"/>' +
    '<path d="M100,372 L108,322 L212,322 L220,372 Z" fill="#1D3357" stroke="#C9A962" stroke-opacity=".45" stroke-width="2"/>' +
    '<svg x="132" y="318" width="56" height="56" viewBox="0 0 120 120" aria-hidden="true"><use href="#emblem"></use></svg>' +
    '<rect x="56" y="285" width="208" height="26" rx="12" fill="#0A1424"/>' +
    '<rect x="56" y="285" width="208" height="8" rx="4" fill="#C9A962" opacity=".8"/>' +
    '<rect x="56" y="306" width="208" height="5" fill="#C9A962"/>' +
    '<rect x="56" y="311" width="208" height="4" fill="#000" opacity=".35"/>' +
    "</g>";
  var STERLING_ARMS =
    '<g class="st-plane st-plane-arm-l"><g class="st-arm st-arm-l"><path class="st-rim-stroke" transform="translate(-2,-2)" d="M84,218 C60,238 54,262 70,282 C82,296 100,296 120,291" stroke-width="29"/><path d="M84,218 C60,238 54,262 70,282 C82,296 100,296 120,291" stroke="#22385E" stroke-width="29" stroke-linecap="round" fill="none"/><circle cx="104" cy="293" r="10" fill="#FFF6E8"/><circle cx="122" cy="290" r="13" fill="url(#artSkin)"/></g></g>' +
    '<g class="st-plane st-plane-arm-r"><g class="st-arm st-arm-r"><path class="st-rim-stroke" transform="translate(-2,-2)" d="M236,218 C260,238 266,262 250,282 C238,296 220,296 200,291" stroke-width="29"/><path d="M236,218 C260,238 266,262 250,282 C238,296 220,296 200,291" stroke="#22385E" stroke-width="29" stroke-linecap="round" fill="none"/><circle cx="216" cy="293" r="10" fill="#FFF6E8"/><circle cx="198" cy="290" r="13" fill="url(#artSkin)"/></g></g>';
  function sterlingSVG(variant, cls) {
    var face = variant === "present" ? STERLING_FACE_PRESENT : STERLING_FACE_SMIRK;
    var inner = STERLING_DEFS + STERLING_SHADOW +
      '<g class="st-plane st-plane-body">' + STERLING_TORSO + "</g>" +
      STERLING_PODIUM + STERLING_ARMS +
      '<g class="st-plane st-plane-head">' + STERLING_HEADART + face + "</g>";
    return '<svg class="' + (cls || "sterling sterling-md") + '" viewBox="0 0 320 380" aria-label="Sterling">' + inner + "</svg>";
  }

  /* THE FACE PASS (2026-11-13): the eight player portraits are
     retired. Sterling is the show's one character now; a player is
     a name, a colour and a score, and their mark is a brass
     medallion in the seat's colour carrying their initial — the
     same medallion grammar as the answer plaques' letter chips
     and the wheel emblem. medallionSVG(name, seat) draws it at
     any size (the .avatar class keeps every context's sizing
     rules; .medallion marks the new art). */
  var PCHEAD = ["#35D461", "#38B6FF", "#FF6B5E", "#B07FE8"];
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
    return "rgb(" + r + "," + g + "," + b + ")";
  }
  function medallionSVG(name, seat) {
    var si = Number.isInteger(seat) ? ((seat % 4) + 4) % 4 : 0;
    var col = PCHEAD[si];
    var ch = (String(name == null ? "" : name).trim().charAt(0) || "?").toUpperCase();
    return '<svg class="avatar medallion" viewBox="0 0 48 48" aria-hidden="true">' +
      '<circle cx="24" cy="24" r="23.5" fill="#6E5626"/>' +
      '<circle cx="24" cy="24" r="22" fill="#D8B25C"/>' +
      '<path d="M7,16.5 A19.5 19.5 0 0 1 41,16.5" stroke="#F8ECC8" stroke-width="1.6" fill="none" opacity=".6" stroke-linecap="round"/>' +
      '<circle cx="24" cy="24" r="17.5" fill="' + shade(col, .48) + '"/>' +
      '<circle cx="24" cy="24" r="17.5" fill="none" stroke="#F4E3B2" stroke-width="1" opacity=".5"/>' +
      '<ellipse cx="24" cy="16.5" rx="10.5" ry="5.5" fill="#FFFFFF" opacity=".10"/>' +
      '<text x="24" y="24.5" text-anchor="middle" dominant-baseline="central" font-family="GHSerif, Georgia, serif" font-size="19" font-weight="700" fill="#FFF6E8">' + esc(ch) + "</text></svg>";
  }

  /* ---------- sound (synthesized with WebAudio only — no files) ---------- */
  var Snd = {
    ctx: null, master: null, _lw: -1, _noise: null, muted: false,
    init: function () { try { this.muted = localStorage.getItem("gh_mute") === "1"; } catch (e) {} },
    ensure: function () {
      if (this.ctx) { if (this.ctx.state === "suspended") { var pr = this.ctx.resume(); if (pr && pr.catch) pr.catch(function () {}); } return true; }
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain(); this.master.gain.value = 0.22;
        this.master.connect(this.ctx.destination);
        return true;
      } catch (e) { return false; }
    },
    tone: function (freq, dur, type, vol, delay, slideTo) {
      if (!this.ctx || this.ctx.state !== "running") return;
      var t0 = this.ctx.currentTime + (delay || 0);
      var o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type || "triangle"; o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.5, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    },
    _noiseBuf: function () {
      if (!this._noise) {
        var len = this.ctx.sampleRate, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        var d = buf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this._noise = buf;
      }
      return this._noise;
    },
    noise: function (dur, vol, freq) {
      if (!this.ctx || this.ctx.state !== "running") return;
      this._noiseBuf();
      var t0 = this.ctx.currentTime;
      var src = this.ctx.createBufferSource(); src.buffer = this._noise; src.loop = true;
      var f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq || 240;
      var g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.5, t0 + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.05);
    },
    /* one short noise burst through a bandpass — the click / knock /
       tick the category signatures are built from. Same discipline
       as tone()/noise(): guarded, envelope-shaped, stops itself. */
    burst: function (dur, vol, freq, delay, q) {
      if (!this.ctx || this.ctx.state !== "running") return;
      var t0 = this.ctx.currentTime + (delay || 0);
      var src = this.ctx.createBufferSource(); src.buffer = this._noiseBuf();
      src.playbackRate.value = 0.9 + Math.random() * 0.2;
      var f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq || 2400; f.Q.value = q || 1.1;
      var g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.05);
    },
    /* ---------- category signatures (Improvement 3) ----------
       One short synthesized motif per category, played once when a
       question of that category opens — on the host only; the pads
       never call this. Punctuation under Sterling's voice, not
       performances: no element is driven past 0.36 where "correct"
       plays at 0.4 — and the bandpass bursts measure quieter than
       their drive, since the filter passes only a slice of the
       noise. The nightly special carries its
       underlying category in cat, so it signs with that category —
       the same rule as its emblem. */
    sig: {
      "Movies": function () { // projector clatter: a run of ticks that settles
        var d = [0, .06, .115, .165, .22, .285, .36, .45], v = [.35, .35, .31, .31, .28, .24, .21, .17], i;
        for (i = 0; i < d.length; i++) this.burst(.036, v[i], 2300, d[i], 1.2);
        this.tone(190, .06, "square", .07, .45);
      },
      "TV": function () { // channel-change zap: a static burst, then a clean test tone
        this.burst(.09, .3, 3000, 0, .7);
        this.burst(.06, .22, 1700, .06, .8);
        this.tone(1000, .22, "sine", .15, .16);
      },
      "Music": function () { // needle drop: a crackle tick, then one warm low note blooms
        this.burst(.018, .2, 4200, 0, .9);
        this.burst(.012, .11, 3700, .07, .9);
        this.tone(65.41, .8, "sine", .1, .05);
        this.tone(130.81, .82, "sine", .22, .05);
        this.tone(196.0, .68, "triangle", .06, .06);
      },
      "Ads & Jingles": function () { // a bright three-note jingle sting
        this.tone(659.25, .13, "triangle", .22, 0);
        this.tone(783.99, .13, "triangle", .22, .105);
        this.tone(1046.5, .32, "triangle", .24, .21);
        this.tone(1318.5, .2, "sine", .08, .21);
        this.tone(523.25, .3, "sine", .07, .21);
      },
      "Toys & Games": function () { // dice rattle: hard little knocks tumbling to rest
        var d = [0, .055, .14, .2, .315], fq = [2100, 1700, 2400, 1500, 1200], v = [.36, .29, .31, .24, .21], i;
        for (i = 0; i < d.length; i++) this.burst(.032, v[i], fq[i], d[i], 2);
        this.burst(.04, .24, 700, .4, 1.2);
        this.tone(180, .05, "square", .05, .4);
      },
      "Saturday Morning": function () { // cereal pour: a spray of tiny ticks, then a spoon clink
        var d = [0, .035, .06, .1, .13, .17, .205, .25, .29, .34, .385], i;
        for (i = 0; i < d.length; i++) this.burst(.014, i % 2 ? .13 : .09, 5400, d[i], 1.4);
        this.tone(3350, .16, "sine", .11, .46);
        this.tone(4750, .09, "sine", .05, .46);
      },
      "The Dial-Up Years": function () { // a tamed handshake: two answer tones and a short,
        // gentle chirp — the screech evoked, never assaulted
        this.tone(2225, .13, "sine", .09, 0);
        this.tone(2025, .11, "sine", .075, .15);
        this.tone(1250, .26, "sine", .065, .3, 1750);
        this.tone(1750, .2, "sine", .05, .36, 1200);
        this.tone(1046.5, .09, "sine", .07, .64);
      },
      "The Bookshelf": function () { // page turns: two soft paper swishes, then the cover settles shut
        this.burst(.16, .09, 1100, 0, .7);
        this.burst(.2, .11, 850, .2, .7);
        this.tone(164.81, .22, "sine", .05, .48);
      }
    },
    playSignature: function (cat) {
      if (this.muted || !this.ctx || this.ctx.state !== "running") return;
      var f = this.sig[cat];
      if (!f) return;
      try { f.call(this); } catch (e) {}
    },
    /* The Ten, pass 1 — the wheel's two voices. The runner calls
       wheelTick on every segment boundary that passes the needle, so
       the tick rate IS the wheel's angular velocity (dense at speed,
       sparse in the settle) with no scheduling table to drift. The
       counters are the drive's ears: they count SCHEDULED ticks and
       clunks whether or not an audio context is live to voice them;
       gh_mute silences the sound exactly like every other voice. */
    _wheelTicks: 0, _wheelClunks: 0,
    wheelTick: function (vel) {
      this._wheelTicks++;
      if (this.muted || !this.ctx || this.ctx.state !== "running") return;
      try { this.burst(0.018, 0.05 + 0.13 * Math.max(0, Math.min(1, vel || 0)), 2900, 0, 3.2); } catch (e) {}
    },
    wheelClunk: function () {
      this._wheelClunks++;
      if (this.muted || !this.ctx || this.ctx.state !== "running") return;
      try { this.burst(0.07, 0.22, 420, 0, 1.1); this.tone(96, 0.13, "sine", 0.26, 0, 64); } catch (e) {}
    },
    /* The Ten, pass 2 — the dial's ratchet. The runners call
       dialTick as the needle climbs (frac = progress along the
       rail, or the odometer's fraction of the truth) and the pitch
       climbs with it — a ratchet that rises, never a fixed click
       track. A pin pass is struck harder than a travel tick. The
       counter is the drive's ear, on the wheel counters' terms:
       it counts SCHEDULED ticks whether or not audio is live;
       gh_mute silences the sound like every other voice. The
       landing itself is the wheel's clunk, reused whole. */
    _dialTicks: 0,
    dialTick: function (frac, strong) {
      this._dialTicks++;
      if (this.muted || !this.ctx || this.ctx.state !== "running") return;
      var f = Math.max(0, Math.min(1, frac || 0));
      try { this.burst(strong ? 0.03 : 0.016, strong ? 0.2 : 0.08, 1500 + 1500 * f, 0, strong ? 2.4 : 3.2); } catch (e) {}
    },
    play: function (kind) {
      if (this.muted || !this.ctx || this.ctx.state !== "running") return;
      try {
        var i;
        if (kind === "theme") { var n = [196.0, 392.0, 523.25, 659.25, 783.99]; for (i = 0; i < n.length; i++) this.tone(n[i], 0.55, "triangle", 0.32, i * 0.09); this.tone(98.0, 0.9, "sine", 0.3, 0); }
        else if (kind === "correct") { this.tone(659.25, 0.16, "triangle", 0.4, 0); this.tone(987.77, 0.34, "triangle", 0.4, 0.09); }
        else if (kind === "gold") { var g = [1318.5, 1567.98, 2093.0]; for (i = 0; i < g.length; i++) this.tone(g[i], 0.22, "sine", 0.3, i * 0.06); }
        /* Design pass 6: the snip — two bandpass bursts off the kit's
           own noise primitive, a pair of scissor blades closing.
           Measured like the signatures: punctuation, not performance. */
        else if (kind === "snip") { this.burst(0.045, 0.34, 3600, 0, 2.2); this.burst(0.065, 0.27, 2600, 0.075, 2.2); }
        else if (kind === "wrong") { this.tone(220.0, 0.32, "sawtooth", 0.15, 0, 207.65); this.tone(110.0, 0.36, "sine", 0.3, 0.02); }
        else if (kind === "spin") { for (i = 0; i < 5; i++) this.tone(520 + i * 90, 0.07, "square", 0.07, i * 0.09); }
        else if (kind === "vote") { this.tone(392.0, 0.12, "triangle", 0.32, 0); this.tone(392.0, 0.12, "triangle", 0.32, 0.45); this.tone(392.0, 0.12, "triangle", 0.32, 0.9); this.tone(783.99, 0.42, "triangle", 0.36, 1.35); }
        else if (kind === "finale") { var c = [523.25, 659.25, 783.99, 1046.5]; for (i = 0; i < c.length; i++) this.tone(c[i], 1.5, "triangle", 0.19, i * 0.05); this.tone(261.63, 1.6, "sine", 0.22, 0); }
        else if (kind === "tick") { this.tone(64.0, 0.07, "sine", 0.5, 0); }
        /* The Ten, pass 7: a landing coin — two soft sine partials,
           a coin kissing the stack. Deliberately quiet: a full
           flight lands nine of these, and punctuation must never
           become a performance (the signatures' own rule) */
        else if (kind === "coin") { this.tone(2093.0, 0.05, "sine", 0.09, 0); this.tone(2960.0, 0.08, "sine", 0.045, 0.012); }
      } catch (e) {}
    },
    setMuted: function (m) { this.muted = m; try { localStorage.setItem("gh_mute", m ? "1" : "0"); } catch (e) {} }
  };
  Snd.init();

  /* ---------- production state (Pass 3 machinery, format-neutral) ---------- */
  var dispScore = [], writtenScore = [];
  var pageHidden = false, lastShownValue = null, coldTimer = null;
  var spinTimer = null, voteTimer = null;
  function setLight(state) { var g = $("scr-game"); if (g) g.setAttribute("data-light", state); }
  /* Graphics Pass 2 — THE LIGHTING PLOT: data-light keeps the
     round's mood; data-plot keeps the moment. house (lobby,
     intros, breaks) / question (the room falls away, the card is
     lit) / breath (the last seconds before a reveal) / reveal
     (the footlights wash in the banking seat's colour). */
  var plotState = "house";
  function setPlot(state, washSeat) {
    var g = $("scr-game"); if (!g) return;
    plotState = state;
    g.setAttribute("data-plot", state);
    if (state === "reveal") g.style.setProperty("--wash", washSeat != null ? "var(--p" + washSeat + ")" : "#33507e");
  }
  /* Graphics Pass 3 — THE CAMERA PUSH-IN: the framing tightens
     by round (1 wide / 2 closer / 3 closest / decider closest
     of all); the CSS moves it on a slow push. Same-value sets
     are no-ops, so per-question hooks never restart the move. */
  var camState = "";
  function setCam(level) {
    var g = $("scr-game"); if (!g) return;
    var v = level === "decider" ? "decider" : String(level || 1);
    if (camState === v) return;
    camState = v;
    g.setAttribute("data-cam", v);
  }
  /* Graphics Pass 4 — SPLIT-FLAP STANDINGS: the podium board's
     money is printed on flap wheels. flapSpan renders a figure
     as flap cells showing the last figure this seat displayed
     (a fresh seat starts at $0); when the target differs, the
     span carries data-to and flapSweep — called at the foot of
     every stage paint — rolls each digit wheel forward to it,
     staggered cell by cell like a station board. */
  var flapShown = {}, flapTimers = {};
  function flapCells(cur, to) {
    while (cur.length < to.length) cur = " " + cur;
    var out = "";
    for (var i = 0; i < to.length; i++) out += '<span class="flap-ch">' + esc(cur[i] || " ") + "</span>";
    return out;
  }
  function flapSpan(id, target) {
    var cur = flapShown[id];
    if (cur == null) cur = "$0";
    flapShown[id] = cur;
    return '<span class="flap-val" data-flap="' + id + '"' + (cur === target ? "" : ' data-to="' + esc(target) + '"') + ">" + flapCells(cur, target) + "</span>";
  }
  function flapRun(el) {
    var id = el.getAttribute("data-flap"), to = el.getAttribute("data-to");
    if (!id || !to) return;
    if (flapTimers[id]) clearInterval(flapTimers[id]);
    var cells = el.querySelectorAll(".flap-ch");
    var cur = "";
    for (var n = 0; n < cells.length; n++) cur += cells[n].textContent;
    while (cur.length < to.length) cur = " " + cur;
    var step = 0;
    flapTimers[id] = setInterval(function () {
      step++;
      var done = true, out = "";
      for (var i = 0; i < to.length; i++) {
        var tc = to[i], cc = cur[i] || " ";
        if (cc !== tc) {
          if (step <= i) { out += cc; done = false; continue; } /* this wheel has not started yet */
          if (/\d/.test(tc)) {
            if (!/\d/.test(cc)) cc = "0"; /* a digit wheel always starts at 0 and rolls up to its figure */
            else cc = String((+cc + 1) % 10);
          } else cc = tc; /* the $ and the comma snap */
          if (cc !== tc) done = false;
        }
        out += cc;
      }
      cur = out;
      flapShown[id] = cur;
      for (var j = 0; j < cells.length && j < cur.length; j++) {
        if (cells[j].textContent !== cur[j]) {
          cells[j].textContent = cur[j];
          cells[j].classList.remove("flip"); void cells[j].offsetWidth; cells[j].classList.add("flip");
        }
      }
      if (done) {
        clearInterval(flapTimers[id]); delete flapTimers[id];
        flapShown[id] = to;
        el.removeAttribute("data-to");
      }
    }, 55);
  }
  function flapSweep() {
    var els = document.querySelectorAll(".flap-val[data-to]");
    for (var n = 0; n < els.length; n++) flapRun(els[n]);
  }
  /* Visual stage 1: the footlights read the room's phase. Every
     phase presenter in both modes mirrors its phase here; the set's
     CSS warms the footlights on "reveal" and holds them full on
     "over". Event-driven only — no timers. */
  function stagePhase(p) { if (p !== "reveal") { clearRevealStaging(true); paceDisarm(); } var g = $("scr-game"); if (g) g.setAttribute("data-phase", p); if (p !== "reveal" && p !== "over") setMood(""); }
  /* Visual stage 3: the category backdrop. askCurrent and
     ogShowQuestion hand the question's category here at the same
     moment they call applyCat — so the nightly special wears its
     underlying category, exactly like its pill and its wash. The
     emblem swap is a two-copy crossfade: the dark copy takes the
     new emblem, then the .on class trades places, so no stale
     emblem can ever show. The back glow needs no code — it reads
     --cat-rgb like .set-mid does. Visibility is pure CSS, keyed to
     data-phase (question/reveal); the backdrop leaves with the
     question. A repeat of the current category is a no-op. */
  var catBackdropCat = null, catBackdropFlip = false;
  function setCatBackdrop(cat) {
    var id = CATEMBLEM[cat];
    if (!id || cat === catBackdropCat) return;
    var a = document.querySelector(".set-cat-a"), b = document.querySelector(".set-cat-b");
    if (!a || !b) return;
    catBackdropCat = cat; catBackdropFlip = !catBackdropFlip;
    var on = catBackdropFlip ? b : a, off = catBackdropFlip ? a : b;
    on.querySelector("use").setAttribute("href", "#" + id);
    on.classList.add("on"); off.classList.remove("on");
  }
  /* ---------- Visual stage 4: visible fortunes ----------
     Every seat wears a little cluster of brass coin stacks on the
     right-hand end of its desk. Height is the score told RELATIVELY:
     the leader's tallest stack stands full height, everyone else in
     proportion, so wealth reads across the room without a digit.
     $0 is an empty saucer spot — zero reads as zero. The piles are
     painted from displayed values (fortuneDisp / ogFortuneDisp) that
     chase the real scores more slowly than the count-up digits do,
     which times the growth to the coin flights: a bank's stack
     finishes rising just as the last coins land. One element per
     seat, three stack children, heights in px derived from --fmax
     (owned by the CSS per breakpoint); the only transition is the
     stacks' height. Painted at seat renders and from the same tick
     loops that run the score count-ups — no new timers. */
  var fortuneDisp = [], ogFortuneDisp = [];
  function fortuneHTML() {
    return '<div class="fortune zero" aria-hidden="true"><i class="fstk a"></i><i class="fstk b"></i><i class="fstk c"></i></div>';
  }
  /* stack heights as fractions of --fmax, ordered [mid, tall, short]:
     a pile grows a second stack past 30% of the leader and a third
     past 62%, and any money at all keeps a small pile standing */
  function fortuneFracs(score, scale) {
    if (!(score > 0) || !(scale > 0)) return null;
    var f = score / scale; if (f > 1) f = 1;
    var tall = Math.max(f, 0.18);
    var mid = f > 0.30 ? Math.max(f * 0.64, 0.13) : 0;
    var short = f > 0.62 ? Math.max(f * 0.40, 0.11) : 0;
    return [mid, tall, short];
  }
  function paintFortune(seat, dispVal, scale, isLead) {
    if (!seat) return;
    var f = seat.querySelector(".fortune");
    if (!f) return;
    var key = window.innerWidth + "x" + window.innerHeight;
    if (f._fkey !== key) {
      f._fkey = key;
      f._fmax = parseFloat(getComputedStyle(f).getPropertyValue("--fmax")) || 32;
    }
    var fr = fortuneFracs(dispVal, scale);
    var hs = fr ? fr.map(function (x) { return Math.round(x * f._fmax * 2) / 2; }) : [0, 0, 0];
    var sig = (fr ? hs.join(",") : "z") + (isLead ? "L" : "");
    if (f._fsig === sig) return;
    f._fsig = sig;
    f.classList.toggle("zero", !fr);
    f.classList.toggle("lead", !!isLead);
    var kids = f.children;
    for (var k = 0; k < 3; k++) if (kids[k]) {
      kids[k].style.height = hs[k] + "px";
      /* a stack with no height keeps its box (visibility, never
         display) so the height transition still runs when it
         grows back — a display flip would snap it */
      kids[k].classList.toggle("off", hs[k] <= 0);
    }
  }
  /* fortune rail: displayed totals tween toward real scores */
  function stepFortune(dt) {
    if (!G) return;
    if (revealBeatOne()) return; /* Pass #2 staging: the desks hold their pre-reveal figures through the answer beat — the chase is the settlement, and the settlement is beat 2 */
    var fortuneLead = 0, realLead = 0;
    G.players.forEach(function (p, i) {
      var dv = fortuneDisp[i] != null ? fortuneDisp[i] : p.score;
      if (dv > fortuneLead) fortuneLead = dv;
      if (p.score > realLead) realLead = p.score;
    });
    G.players.forEach(function (p, i) {
      if (dispScore[i] == null) dispScore[i] = p.score;
      var diff = p.score - dispScore[i];
      if (diff !== 0) {
        dispScore[i] += diff * Math.min(1, dt * 7);
        if (Math.abs(p.score - dispScore[i]) < 1) dispScore[i] = p.score;
      }
      var seat = document.querySelector('.seat[data-seat="' + i + '"]');
      if (!seat) return;
      if (diff > 0.5) { seat.classList.add("tick-up"); seat.classList.remove("tick-down"); }
      else if (diff < -0.5) { seat.classList.add("tick-down"); seat.classList.remove("tick-up"); }
      else { seat.classList.remove("tick-up"); seat.classList.remove("tick-down"); }
      var txt = money(Math.round(dispScore[i]));
      if (writtenScore[i] !== txt) {
        writtenScore[i] = txt;
        var sc = seat.querySelector(".seat-score"); if (sc) sc.textContent = txt;
      }
      /* Visual stage 4: the pile chases the same score at a slower
         rate than the digits (dt*7 above), so growth lands with the
         coin flight instead of racing it */
      if (fortuneDisp[i] == null) fortuneDisp[i] = p.score;
      var fdiff = p.score - fortuneDisp[i];
      if (fdiff !== 0) {
        fortuneDisp[i] += fdiff * Math.min(1, dt * 2.8);
        if (Math.abs(p.score - fortuneDisp[i]) < 2) fortuneDisp[i] = p.score;
      }
      paintFortune(seat, fortuneDisp[i], fortuneLead, p.score > 0 && p.score >= realLead);
    });
  }
  /* live question value: the very figure the reveal banks (elapsed-based decay) */
  function drawValue() {
    var vEl = $("qValue");
    if (!vEl || !G || !G.cur || G.cur.value <= 0 || G.cur.betRound) return;
    /* The Golden Question (pass 4): the banked figure is the
       drained DOUBLE, but the live display shows the un-doubled
       drain — a golden question must not price itself at double
       on the shared screen before its reveal. The drain still
       runs on the halved clock, so the room feels a brisk
       question; it learns why only when the gilt lands. */
    var dispBase = G.cur.golden ? G.cur.value / 2 : G.cur.value;
    var v = earned(dispBase, G.cur.elapsed, G.cur.clockTotal || QTIME);
    if (v !== lastShownValue) {
      lastShownValue = v;
      vEl.textContent = money(v);
      var wrap = vEl.closest ? vEl.closest(".q-value") : vEl.parentElement;
      if (wrap) {
        wrap.classList.toggle("low", v <= dispBase * 0.6);
        wrap.classList.remove("bump"); void wrap.offsetWidth; wrap.classList.add("bump");
      }
    }
  }
  /* ---------- Gameplay-visuals pass G1 — THE MELTING VALUE ----------
     The draining value gains a gauge: a slim vessel beside the
     numeral, filled with molten gold. The fill maps the value's LIVE
     multiplier — the very fraction earned() banks by, read off the
     same elapsed/clockTotal the one clock already keeps. This is a
     gauge on the existing clock, never a second one: it owns no
     timers and no state; the painters below only read the question's
     own figures and set a transform.

     Marks engraved on the glass, as fractions of the vessel height:
     the FLOOR line at 0.50 — the multiplier's floor, where every
     melt stops dead, the vessel's lower half below it an empty base;
     the FULL line at 0.86; and a 2x tick at the brim. A plain
     question fills to FULL and melts to the FLOOR. A doubled
     question (the Headline — its double is public) starts up at the
     2x tick and melts at its doubled rate, its clock being halved,
     to the SAME floor fraction: the floor line never moves. The
     Golden Question keeps pass 4's mask in the glass too — its
     numeral prints the un-doubled drain, so its vessel fills to
     FULL like any other; only the briskness of its melt (the halved
     clock again) hints at anything, and the double is still learned
     at the reveal, never from the gauge. The pad renders no draining
     value at all (its clock is a bar of time, its price lives on the
     shared screen), so the vessel rides the two screens that print
     the price: the table card and the online host card. */
  var MELT_FLOOR = 0.5, MELT_FULL = 0.86, MELT_2X = 1.0;
  function meltFrac(mult, doubled) {
    var s = Math.max(0, Math.min(1, (mult - 0.5) / 0.5));
    return MELT_FLOOR + ((doubled ? MELT_2X : MELT_FULL) - MELT_FLOOR) * s;
  }
  function meltMult(elapsed, total) { return 0.5 + 0.5 * speedFrac(elapsed, total); }
  function meltCool(mult) { return 0.38 * (1 - Math.max(0, Math.min(1, (mult - 0.5) / 0.5))); }
  /* the vessel's markup, painted at the question's true level in the
     HTML string itself — a repaint (resume, resync, a Cut Two
     re-stage) is born at the right level, no animation, no catch-up */
  function meltHTML(doubled, mult) {
    var f = meltFrac(mult, doubled);
    return '<div class="melt' + (doubled ? " dbl" : "") + '" aria-hidden="true"><div class="melt-glass">' +
      '<div class="melt-fill" style="transform:translateY(' + ((1 - f) * 100).toFixed(2) + '%)">' +
      '<div class="melt-cool" style="opacity:' + meltCool(mult).toFixed(3) + '"></div><div class="melt-men"></div></div>' +
      '<i class="melt-mark mk-floor"></i><i class="melt-mark mk-full"></i><i class="melt-mark mk-2x"></i>' +
      "</div></div>";
  }
  /* the tick painters: one cached element set, re-found whenever a
     stage repaint swaps the DOM out from under it. Transform and
     opacity only, per-frame allocation nil, and a write is skipped
     until the level has moved by a visible step */
  var meltCache = { fill: null, cool: null, f: -1, c: -1 };
  function meltPaint(mult, doubled) {
    var fill = meltCache.fill;
    if (!fill || !fill.isConnected) {
      fill = document.querySelector(".melt-fill");
      meltCache.fill = fill;
      meltCache.cool = fill ? fill.querySelector(".melt-cool") : null;
      meltCache.f = -1; meltCache.c = -1;
    }
    if (!fill) return;
    var f = meltFrac(mult, doubled);
    if (Math.abs(f - meltCache.f) > 0.0004) {
      meltCache.f = f;
      fill.style.transform = "translateY(" + ((1 - f) * 100).toFixed(2) + "%)";
    }
    var cool = meltCool(mult);
    if (meltCache.cool && Math.abs(cool - meltCache.c) > 0.004) {
      meltCache.c = cool;
      meltCache.cool.style.opacity = cool.toFixed(3);
    }
  }
  /* the table tick: rides beside drawValue() in the one rAF loop */
  function drawMelt() {
    if (!G || !G.cur) return;
    var mult = meltMult(G.cur.elapsed, G.cur.clockTotal || QTIME);
    /* V3: the card's gilt thins on the same multiplier — but only
       while the question phase stands; later beats (the mark
       screen's frozen card, the reveal's rested one) keep exactly
       the dress their own render gave them. A Big Finish card
       carries value 0 by construction (its money is the wager —
       no vessel, nothing to melt), yet its gilt still thins on
       its own clock: the card's time melts even when its money
       doesn't. The Decider abstains entirely, as its vessel does */
    if (G.cur.betRound) {
      if (G.phase === "question") giltPaint(mult);
      return;
    }
    if (G.cur.value <= 0) return;
    meltPaint(mult, !!G.cur.headline);
    if (G.phase === "question") giltPaint(mult);
  }
  /* ---------- Gameplay-visuals pass G7 — THE CLOCK AS LIGHT ----------
     The stage's rim of warm light is the clock: wide and soft at the
     window's open, contracting toward the card and deepening in amber
     as the window closes, so the closing is felt at the edge of
     vision before it is read off the ring. The mapping is the clock's
     own remaining fraction — the table reads clock.left/clock.total
     on the same rAF loop the melt rides; the online host feeds its
     window fraction (rimFeed, from ogTick's answer branch, the very
     rem/windowMs its numeral drains by) — so the light can never
     disagree with the drain or the melt beside the value. No new
     timers: drawClockLight rides the existing loop; the host's feed
     rides its existing 100ms tick and goes stale in a third of a
     second, whereupon the rim eases home. While a window is live the
     displayed fraction IS the true fraction (a repaint — resume,
     resync — is born at the true light, no sweep); when the question
     closes the rim eases back to its wide rest pose under the
     reveal's own footlight warmth, and the CSS keeps it only for the
     question's life (question + reveal phases). Paint is one custom
     property on change, past an epsilon — the layers cross-fade and
     contract on it by opacity/transform alone. */
  var rimEl = null, rimF = 1, rimPainted = -1;
  var rimOG = { frac: 1, stamp: 0 };
  function rimFeed(frac) { rimOG.frac = Math.max(0, Math.min(1, frac || 0)); rimOG.stamp = Date.now(); }
  function drawClockLight(dt) {
    var live = false, f = 1;
    if (clock.running && G && G.cur && clock.total > 0) { live = true; f = clock.left / clock.total; }
    else if (OG && OG.phase === "answer" && (Date.now() - rimOG.stamp) < 350) { live = true; f = rimOG.frac; }
    if (live) rimF = Math.max(0, Math.min(1, f));
    else if (rimF < 1) {
      rimF += (1 - rimF) * Math.min(1, dt * 5);
      if (1 - rimF < 0.004) rimF = 1;
    }
    if (Math.abs(rimF - rimPainted) > 0.0015) {
      if (!rimEl || !rimEl.isConnected) rimEl = document.querySelector(".set-rim");
      if (rimEl) { rimEl.style.setProperty("--rim-f", rimF.toFixed(4)); rimPainted = rimF; }
    }
  }
  /* ---------- Visual pass V3 — THE CARD AS AN OBJECT ----------
     The question card gains material life, in three drawn
     treatments (the CSS half lives with the golden frame's rules):
     THE GILT EDGE thins and dims as the value drains, on the melt's
     own s — giltS(mult) is the very s meltFrac maps from, so card,
     vessel and rim light can never tell different times. It is
     painted two ways, like the melt: born inline at the true level
     in each render's HTML (a repaint — resume, resync, the mark
     screen — is dressed exactly as the live card was), and ticked
     by giltPaint from the two places meltPaint already ticks from.
     The tick is gated on the live question (the table's question
     phase; the host's answer phase is ogTick's own gate), so it
     never re-drains a card a later beat dressed for itself — the
     mark screen's frozen gilt, the reveal's rested one.
     THE WEARING CORNERS are the round's state — cardWear() maps
     Round 1 crisp, Round 2 softened, Round 3 (and the Decider,
     the night's most-handled card) worn — set as a class at every
     card render, repaints identical.
     THE WAX SEAL exists only in a Golden Question's reveal render,
     appended by sealHTML from the unmasked record alone. During
     the question a golden card is built by the same helpers with
     the same inputs (its gilt rides its own halved clock exactly
     as its melt does — briskness is the only hint, and it was
     already the melt's), so nothing about the card names it. */
  function giltS(mult) { return Math.max(0, Math.min(1, (mult - 0.5) / 0.5)); }
  function cardWear(round, decider) { return (decider || round >= 3) ? 3 : (round === 2 ? 2 : 1); }
  function wearCls(round, decider) { var w = cardWear(round, decider); return w === 3 ? " wear3" : (w === 2 ? " wear2" : ""); }
  /* the card's two dressing children, born at the given multiplier's
     gilt level (mult 1 = the resting, full edge) */
  function cardDressHTML(mult) {
    return '<i class="card-gilt" style="--gilt-f:' + giltS(mult).toFixed(4) + '" aria-hidden="true"></i><i class="card-wear" aria-hidden="true"></i>';
  }
  /* the seal: golden reveals only; `settled` repaints wear it
     already landed, in the house rule for repaint theatre */
  function sealHTML(golden, settled) {
    return golden ? '<i class="wax-seal' + (settled ? " seal-set" : "") + '" aria-hidden="true"></i>' : "";
  }
  var giltCache = { el: null, f: -1 };
  function giltPaint(mult) {
    var el = giltCache.el;
    if (!el || !el.isConnected) {
      el = document.querySelector("#stage .q-text .card-gilt");
      giltCache.el = el;
      giltCache.f = -1;
    }
    if (!el) return;
    var s = giltS(mult);
    if (Math.abs(s - giltCache.f) > 0.004) {
      giltCache.f = s;
      el.style.setProperty("--gilt-f", s.toFixed(4));
    }
  }
  /* ---------- Gameplay-visuals pass G2 — STAKES CALLOUTS ----------
     A ribbon under the question's header, computed ONCE at the
     question's open from the standings as they stand, and worn
     until the reveal: FOR THE LEAD when a seat that does not lead
     could pass the leader by banking this question's full award;
     FOR THE NIGHT in the Big Finish while the crown is still
     reachable. It is a snapshot, never a live wire — the value may
     drain and the clock may run, the ribbon neither flickers nor
     retracts mid-question, and a repaint (resume, resync, a Cut
     Two re-stage) recomputes it from the same open-time inputs
     (scores move only at reveals; the award is the question's full
     figure), so it repaints identical. Silence is the default: a
     question that decides nothing wears nothing, and early in a
     show almost every question decides nothing.

     One pure helper decides, both engines and every pad consult
     it: stakeCallout(ctx) -> null | {kind:"lead"|"night", seat}.
     ctx = { scores:[per-seat, null = no seat], round, award,
             bigFinish, decider, remaining:[per-seat] }.
     - decider: always null — its stake is self-evident.
     - lead (Rounds 1-2): the award is the question's full PUBLIC
       figure at open — the Headline's double included (it is
       public), a masked Golden's NEVER (the doubling is secret
       until its reveal; pricing a callout at the doubled figure
       would leak the gold, so call sites pass the masked figure
       exactly as the card prints it). A chaser must STRICTLY pass
       the leader; seats at the lead (joint leaders included)
       already lead and are never chasers — at 0-0-0 everybody
       leads, so the first question of a show is always silent.
     - night (the Big Finish): remaining[seat] is the most that
       seat can still bank from this question onward, this
       question's bet counted at its Long Shot cap like every
       question after it. The crown is live while some chaser can
       at least REACH the leader (a reach forces the Decider — the
       night is still decided tonight); beyond reach, null.
     - the seat is named only when exactly ONE seat carries the
       stake; several carriers wear the general ribbon.
     Sterling never speaks these and no sound attends them — the
     ribbon is the voice. */
  function stakeCallout(ctx) {
    if (!ctx || ctx.decider) return null;
    var scores = ctx.scores || [], lead = null, i, s;
    for (i = 0; i < scores.length; i++) {
      s = scores[i];
      if (typeof s !== "number") continue;
      if (lead === null || s > lead) lead = s;
    }
    if (lead === null) return null;
    var holders = [];
    if (ctx.bigFinish) {
      var rem = ctx.remaining || [];
      for (i = 0; i < scores.length; i++) {
        s = scores[i];
        if (typeof s !== "number" || s >= lead) continue;
        if (s + (rem[i] || 0) >= lead) holders.push(i);
      }
      if (!holders.length) return null;
      return { kind: "night", seat: holders.length === 1 ? holders[0] : null };
    }
    var award = ctx.award || 0;
    if (!(award > 0)) return null;
    for (i = 0; i < scores.length; i++) {
      s = scores[i];
      if (typeof s !== "number" || s >= lead) continue;
      if (s + award > lead) holders.push(i);
    }
    if (!holders.length) return null;
    return { kind: "lead", seat: holders.length === 1 ? holders[0] : null };
  }
  function stakeLabel(stake, players) {
    var label = stake.kind === "night" ? "FOR THE NIGHT" : "FOR THE LEAD";
    if (stake.seat != null && players && players[stake.seat] && players[stake.seat].name)
      label += " — " + esc(String(players[stake.seat].name).toUpperCase());
    return label;
  }
  /* the big screens: a zero-height overlay pinned across the card's
     top edge, in the headline banner's own grammar — it takes no
     layout height, so no measured fit moves */
  function stakeRibbonHTML(stake, players) {
    if (!stake) return "";
    return '<div class="stake-ribbon ' + stake.kind + '"><span>' + stakeLabel(stake, players) + "</span></div>";
  }
  /* the table's context: scores as they stand, the award exactly
     as the card prints it (a golden question at its masked,
     un-doubled figure), the Big Finish's remaining money counted
     at each seat's Long Shot cap */
  function tableStakeCtx() {
    var scores = G.players.map(function (p) { return p.score; });
    if (G.round === 3) {
      var left = R3_COUNT - G.qInRound;
      return { scores: scores, round: 3, bigFinish: true, decider: !!G.cur.decider,
        remaining: G.players.map(function (_, i) { return left * tableBetCap(i) * 100; }) };
    }
    return { scores: scores, round: G.round, award: G.cur.golden ? G.cur.value / 2 : G.cur.value, decider: !!G.cur.decider };
  }
  /* gold leaf finale — pooled particles, capped, no per-frame allocation.
     Pass P: three depths (far/mid/near — size, speed and alpha ride the
     depth), leaf-shaped flecks among the rounds, and gold runs heavy. */
  var leaves = { active: false, parts: [], cv: null, cx: null, dpr: 1 };
  var LEAF_COLORS = ["#E8437C", "#2E9BFF", "#9B5DE5", "#FF8C42", "#3ECF6E", "#E9CD8A", "#17BEBB", "#F0DCA3", "#E2B76B", "#F6EBCB"];
  var LEAF_GOLD = [5, 7, 8, 9];
  var LEAF_DEPTH_SIZE = [0.55, 1, 1.55], LEAF_DEPTH_SPEED = [0.55, 1, 1.5], LEAF_DEPTH_ALPHA = [0.45, 0.8, 0.95];
  function resetLeaf(p, scatter) {
    var cv = leaves.cv; if (!cv) return;
    var ds = LEAF_DEPTH_SIZE[p.depth];
    p.x = Math.random() * cv.width;
    p.y = scatter ? Math.random() * cv.height : -20 - Math.random() * 60;
    p.w = (4 + Math.random() * 6) * ds; p.h = p.w * 1.5;
    p.vy = (26 + Math.random() * 34) * LEAF_DEPTH_SPEED[p.depth]; p.ph = Math.random() * 6.28;
    p.rot = Math.random() * 6.28; p.vr = (Math.random() - 0.5) * 2.4;
    p.col = Math.random() < 0.45 ? LEAF_GOLD[ri(LEAF_GOLD.length)] : ri(LEAF_COLORS.length);
  }
  function startLeaves() {
    var cv = $("leafCanvas"); if (!cv) return;
    leaves.dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.floor(window.innerWidth * leaves.dpr);
    cv.height = Math.floor(window.innerHeight * leaves.dpr);
    leaves.cv = cv; leaves.cx = cv.getContext("2d");
    if (!leaves.parts.length) {
      for (var i = 0; i < 56; i++) leaves.parts.push({ x: 0, y: 0, w: 5, h: 8, vy: 0, ph: 0, rot: 0, vr: 0, col: 0, depth: i % 3, leaf: i % 5 < 2 });
      leaves.parts.forEach(function (p) { resetLeaf(p, true); });
    }
    leaves.active = true; cv.classList.add("on");
  }
  function stepLeaves(dt) {
    if (!leaves.active || !leaves.cx) return;
    var cx = leaves.cx, cv = leaves.cv, dpr = leaves.dpr;
    cx.clearRect(0, 0, cv.width, cv.height);
    leaves.parts.forEach(function (p) {
      p.ph += dt * 1.6; p.rot += p.vr * dt;
      p.y += p.vy * dpr * dt; p.x += Math.sin(p.ph) * 22 * dpr * dt;
      if (p.y > cv.height + 24) resetLeaf(p, false);
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot);
      cx.fillStyle = LEAF_COLORS[p.col]; cx.globalAlpha = LEAF_DEPTH_ALPHA[p.depth];
      var flut = 0.35 + 0.65 * Math.abs(Math.sin(p.ph));
      if (p.leaf) {
        cx.beginPath();
        cx.ellipse(0, 0, p.w * dpr * 0.5, p.h * dpr * 0.5 * flut, 0, 0, 6.2832);
        cx.fill();
      } else {
        cx.fillRect(-p.w * dpr / 2, -p.h * dpr / 2, p.w * dpr, p.h * dpr * flut);
      }
      cx.restore();
    });
    cx.globalAlpha = 1;
  }
  function stopLeaves() { leaves.active = false; var cv = $("leafCanvas"); if (cv) cv.classList.remove("on"); }

  /* ================= Pass P — polish effects =================
     All pooled, all event-driven except the stage's own breathing
     (CSS) and the dust motes. Nothing here allocates per frame. */

  /* ---- dust motes in the stage light (26 pooled motes) ---- */
  var MOTES = 26;
  var motes = { parts: [], cv: null, cx: null, dpr: 1 };
  function sizeMotes() {
    var cv = $("moteCanvas"); if (!cv) return;
    motes.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.floor(window.innerWidth * motes.dpr);
    cv.height = Math.floor(window.innerHeight * motes.dpr);
    motes.cv = cv; motes.cx = cv.getContext("2d");
    if (!motes.parts.length) {
      for (var i = 0; i < MOTES; i++) {
        motes.parts.push({
          x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 1.5,
          vy: 3 + Math.random() * 7, ph: Math.random() * 6.28, sw: 4 + Math.random() * 9,
          z: i % 3 === 0 ? 0.55 : i % 3 === 1 ? 1 : 1.6
        });
      }
    }
  }
  function stepMotes(dt) {
    var g = $("scr-game");
    if (!g || !g.classList.contains("active")) return;
    if (!motes.cx) sizeMotes();
    if (!motes.cx) return;
    var cx = motes.cx, cv = motes.cv, dpr = motes.dpr, W = cv.width, H = cv.height;
    cx.clearRect(0, 0, W, H);
    cx.fillStyle = "#FFD478";
    for (var i = 0; i < motes.parts.length; i++) {
      var p = motes.parts[i];
      /* 3D Pass 6 — the motes drift in three planes: far motes
         (z .55) small, dim and slow; near motes (z 1.6) larger,
         brighter, faster, with a soft halo so they read as the
         out-of-focus dust between the audience and the stage. */
      p.ph += dt * 0.7; p.y -= p.vy * p.z * dt / H;
      if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
      var tw = 0.10 + 0.16 * (0.5 + 0.5 * Math.sin(p.ph * 1.7));
      var mx = (p.x + Math.sin(p.ph) * p.sw * p.z / W) * W, my = p.y * H;
      if (p.z > 1.3) {
        cx.globalAlpha = tw * 0.30;
        cx.beginPath();
        cx.arc(mx, my, p.r * p.z * 2.6 * dpr, 0, 6.2832);
        cx.fill();
      }
      cx.globalAlpha = tw * (p.z < 0.8 ? 0.5 : p.z > 1.3 ? 1.1 : 0.8);
      cx.beginPath();
      cx.arc(mx, my, p.r * p.z * dpr, 0, 6.2832);
      cx.fill();
    }
    cx.globalAlpha = 1;
  }

  /* ---- Sterling, alive: timed expression classes on the host face ---- */
  var stFx = { nextBlink: 0 };
  /* Designer's pass P16: Sterling's standing expression. The
     greeting face is the absence of a mood class; the reveal
     painters set delight (the moment landed for someone) or
     sorry (it landed for no one), the finales set delight, and
     stagePhase clears back to the greeting for every other
     phase — so a mood never outlives the beat that earned it. */
  function setMood(m) {
    var g = $("scr-game"); if (!g) return;
    g.classList.toggle("st-mood-delight", m === "delight");
    g.classList.toggle("st-mood-sorry", m === "sorry");
  }
  function stClass(cls, ms) {
    var g = $("scr-game"); if (!g) return;
    g.classList.add(cls);
    setTimeout(function () { g.classList.remove(cls); }, ms);
  }
  /* Research pass 8: the room's lights flash — one gold burst
     across the set's light layer, dealt by the reveal paths
     when a bank earns it (a fat bank, a full house) */
  function flashLights() { stClass("fx-flash", 780); }
  /* Visual stage 2 — gestures. The presenting sweep: a question has
     just opened and the card sits centre-stage, which from Sterling's
     place (stage-left in the standings frame, the host bar in play)
     is always his right — so the right arm does the presenting, in
     concert with a glance the same way. The point: aimed by MEASURED
     geometry, not by seat number — the banking seat's centre against
     Sterling's own centre decides left / centre / right, so the same
     code aims correctly from the host bar, the standings frame, or
     the finale frame, and the pupils travel with the arm (the CSS
     moves both). Nobody banks → no point is ever fired. The finale
     never calls either helper: the bow owns that screen. */
  function stSweep() { stClass("st-sweep", 1500); }
  function stPoint(seatIdx) {
    var seat = document.querySelector('.seat[data-seat="' + seatIdx + '"]');
    var host = document.querySelector("#stage .sterling") || document.querySelector(".host-face");
    if (!seat || !host) return;
    var sr = seat.getBoundingClientRect(), hr = host.getBoundingClientRect();
    if (!sr.width || !hr.width) return;
    var dx = (sr.left + sr.width / 2) - (hr.left + hr.width / 2);
    /* the bands are reach, not just direction: a seat near him gets
       the dropped-arm centre point, only a seat across the room
       earns the wide swing, and a seat genuinely to his left (the
       finale frame stands him stage-right) gets the left arm */
    stClass(dx < -30 ? "st-point-l" : dx > 240 ? "st-point-r" : "st-point-c", 1300);
  }
  /* Design pass 6 — Cut Two's moment helpers. The banner is a pure
     overlay: absolutely positioned over the stage, pointer-events
     none, self-removing — no layout box moves and the question clock
     never waits on it. It is dealt ONLY by the live spend paths
     (useCut / ogOnCut), never by a render, so a repaint or a resumed
     show shows the cut state settled with no replay. The seat flash
     rides the spender's desk tag for the same beat. */
  function cutBanner(name) {
    var st = $("stage"); if (!st) return;
    var old = st.querySelector(".cut-banner"); if (old) old.remove();
    var b = document.createElement("div");
    b.className = "cut-banner";
    b.textContent = "✂ " + name + " CUTS TWO";
    st.appendChild(b);
    setTimeout(function () { if (b.isConnected) b.remove(); }, 1300);
  }
  function seatCutFlash(i) {
    var s = document.querySelector('.seat[data-seat="' + i + '"]');
    if (s) s.classList.add("cutflash");
  }
  /* Visual stage 5 — reveal theatre. The light sweep: as a reveal
     paints, one band of stage light crosses the question card and a
     matching sheen crosses the correct slab (the CSS does the moving;
     this only deals the classes, in the same transient idiom as the
     gestures above). The receipt: whySlip() below is the why-line's
     reveal markup — a paper slip in a slot-topped wrap that prints
     with a stepped advance. A SETTLED reveal (a resumed show
     repainting its reveal, an online snapshot resync) gets neither:
     the slip sits fully printed and no light moves — the reveal as
     shown, not the reveal again. */
  function revealTheatre(settled, numKind) {
    revealStaging(settled, numKind);
    if (settled) return;
    var card = document.querySelector("#stage .q-text");
    if (card) card.classList.add("sweep");
    var ok = document.querySelector("#stage .ans-btn.correct");
    if (ok) ok.classList.add("sheen");
  }
  /* ---------- Pass #2 (2026-11-12, from the improvement list) —
     THE REVEAL, STAGED. A live reveal used to land as one chord:
     Sterling's line, the why-slip, the seat deltas, the score chase
     and the coin flights all fired inside the first ~150ms, three
     voices reading at once. Now a live reveal plays in beats:
       beat 1 — the ANSWER alone: the correct slab lights (the dial
                sweeps, for a number question), the desks hold
                their pre-reveal figures, Sterling's bubble waits
                empty of its new line;
       beat 2 — the STORY AND THE SETTLEMENT: the why-slip prints,
                the photo-finish strip and the seat grammar appear,
                the score chase runs and the coins fly;
       beat 3 — STERLING, last: his bubble arrives with the line
                the reveal chose (a live swap that lands during the
                hold simply changes the text he arrives with).
     A settled repaint (a resumed show, an online resync) never
     stages: it lands whole, exactly as it always has. The staging
     lives on #scr-game as .rv-live + data-rvbeat; any phase change
     off "reveal" clears it (stagePhase), so an eager CONTINUE can
     never strand a held bubble or a queued flight. A number
     question's first beat runs long — its dial IS the answer, and
     it gets its full sweep before the story starts. */
  var RV_B1_MS = 950, RV_B1_NUM_MS = 1750, RV_B2_MS = 1250;
  var rvTimers = [], rvCoinFn = null, rvCoinAt = 0, rvToken = 0;
  /* flush=true is the phase-change clear (stagePhase): a host who
     advances during beat 1 skips the wait, never the settlement —
     the queued flights fire as the reveal is left, measured off
     the reveal's own still-standing stage, and the score chase
     resumes behind them. A stale queue (the stage has been gone
     for seconds — a quit to the title and back) is dropped, not
     flushed. Every other clear (a settled repaint, a new reveal
     taking the stage) drops the queue untouched. */
  function clearRevealStaging(flush) {
    rvToken++;
    rvTimers.forEach(function (t) { clearTimeout(t); });
    rvTimers = [];
    var f = rvCoinFn; rvCoinFn = null;
    var fresh = f && (Date.now() - rvCoinAt < 5000);
    var g = $("scr-game");
    if (g) { g.classList.remove("rv-live", "rv-line-in"); g.removeAttribute("data-rvbeat"); }
    if (flush && fresh) f();
  }
  function revealBeatOne() {
    var g = $("scr-game");
    return !!(g && g.classList.contains("rv-live") && g.getAttribute("data-rvbeat") === "1");
  }
  /* the live reveal paths hand their coin flights here: under
     staging they wait for beat 2 (their closures re-check that
     their own reveal still owns the stage); anywhere else they
     fly at once, exactly as before */
  function queueRevealCoins(fn) {
    if (revealBeatOne()) { rvCoinFn = fn; rvCoinAt = Date.now(); return; }
    fn();
  }
  function revealStaging(settled, numKind) {
    var g = $("scr-game"); if (!g) return;
    clearRevealStaging(false);
    if (settled) return;
    var tok = rvToken;
    g.classList.add("rv-live");
    g.setAttribute("data-rvbeat", "1");
    /* the slip must not print during beat 1: its .printing class
       comes off before the first paint (this runs inside the same
       task that painted the reveal) and goes back on at beat 2,
       which starts the print then */
    var wrap = document.querySelector("#stage .why-wrap.printing");
    if (wrap) wrap.classList.remove("printing");
    rvTimers.push(setTimeout(function () {
      if (tok !== rvToken) return;
      var gg = $("scr-game"); if (!gg || !gg.classList.contains("rv-live")) return;
      gg.setAttribute("data-rvbeat", "2");
      var w2 = document.querySelector("#stage .why-wrap");
      if (w2) w2.classList.add("printing");
      if (rvCoinFn) { var f = rvCoinFn; rvCoinFn = null; f(); }
      rvTimers.push(setTimeout(function () {
        if (tok !== rvToken) return;
        var g3 = $("scr-game"); if (!g3 || !g3.classList.contains("rv-live")) return;
        g3.setAttribute("data-rvbeat", "3");
        g3.classList.add("rv-line-in");
        paceArmReveal(); /* Pass #3: the reveal is settled — if the host chose a pace, the dwell starts here */
      }, RV_B2_MS));
    }, numKind ? RV_B1_NUM_MS : RV_B1_MS));
  }

  /* ---------- Pass #3 (2026-11-12, improvement list #3) — SHOW
     PACE: the dead air, removed. The audit that shaped this pass:
     most of the show's waits are decisions (the question clock is
     the room thinking, the mark screen is the host judging, the
     bumpers are a break and a briefing) or theatre (the wheel,
     the count-in, the dials) — none of those are dead air and
     none are touched. What WAS dead: (1) a settled reveal sitting
     on CONTINUE for as long as the host took to notice it, in
     both engines; (2) online, an answer window running out its
     full clock after every connected player was already in — and
     its twin, the bet window waiting on a tap after the last bet.
     The host picks the pace on the setup sheet (gh_pace, per
     device, HOST LED by default = the show exactly as it was):
       FLOWING — a live reveal rolls on 6s after Sterling lands
                 (staging's beat 3 is the arm point, so the dwell
                 is pure settled time); online, a full house
                 closes its window after a 3s grace.
       BRISK   — the same at 3.5s / 1.5s, for rooms that know it.
     The grace is deliberate: an answer in is not an answer
     finished — pads may still change a pick (or spend a Cut Two)
     until the window closes, so the close waits a breath after
     the last seat lands, never fires the instant it does. An
     AWAY seat never holds the show hostage: only connected
     players count toward a full house (the Decider counts its
     eligible seats). Firing is the button's own click (reveal)
     or the CALL IT message itself (window), so an auto-advance
     can never walk a path a host tap wouldn't. Every timer is
     keyed to its reveal/question and re-checked at fire time;
     a host tap always wins, because the tap moves the phase and
     the stale timer's guard then reads a different show. Pace
     is host-screen behaviour only: it never enters the rules
     object, a save, or the room protocol. */
  var PACE_KEY = "gh_pace";
  var PACE_CFG = { flow: { reveal: 6000, grace: 3000 }, brisk: { reveal: 3500, grace: 1500 } };
  /* Review Pass 8 (2026-11-14): HOST LED is retired — Sterling
     runs the show now, so the pace is always armed and the stored
     value is a TEMPO, never a driver. A device still carrying the
     old "host" value (or anything unknown) reads as FLOWING. */
  function loadPace() {
    try { var v = localStorage.getItem(PACE_KEY); return PACE_CFG[v] ? v : "flow"; } catch (e) { return "flow"; }
  }
  function savePace(v) { try { localStorage.setItem(PACE_KEY, PACE_CFG[v] ? v : "flow"); } catch (e) {} }
  function paceCfg() { return PACE_CFG[loadPace()] || null; }
  var paceTimer = null, paceKey = null;
  function paceDisarm() { if (paceTimer) { clearTimeout(paceTimer); paceTimer = null; } paceKey = null; }
  /* which reveal owns the stage right now, and the button that
     moves it on — the arm and the fire read the same answer, so
     a timer can only ever click the reveal that armed it */
  function paceRevealBtn() {
    if (OG && OG.phase === "reveal") { var b = $("ogNext"); return b ? { btn: b, key: "og:" + OG.lastRevealQid } : null; }
    if (G && G.phase === "reveal" && G.cur) { var b2 = $("btnNext"); return b2 ? { btn: b2, key: "tb:" + G.round + ":" + G.qInRound + ":" + (G.cur.q ? G.cur.q.id : "?") } : null; }
    return null;
  }
  /* Pass 8: the same keyed-timer discipline, generalized — the
     show's remaining way-on buttons (the break's BEGIN, the round
     intro's start, the bet beat's SPIN) fire themselves after
     their dwell; a tap by anyone fires them sooner. The fire is
     the button's own click, guarded by key, connection and a
     phase predicate, so a stale timer can never walk a path a
     tap wouldn't. */
  var autoGoTimer = null, autoGoKey = null;
  function autoGo(btnId, key, ms, when) {
    var b = $(btnId); if (!b) return;
    if (autoGoTimer && autoGoKey === key) return;
    if (autoGoTimer) { clearTimeout(autoGoTimer); autoGoTimer = null; }
    autoGoKey = key;
    b.classList.add("pacing");
    b.style.setProperty("--pace-ms", ms + "ms");
    autoGoTimer = setTimeout(function () {
      autoGoTimer = null;
      var k = autoGoKey; autoGoKey = null;
      if (k !== key) return;
      var b2 = $(btnId);
      if (b2 && b2.isConnected && when()) b2.click();
    }, ms);
  }
  function paceArmReveal() {
    var cfg = paceCfg(); if (!cfg) return;
    var cur = paceRevealBtn(); if (!cur) return;
    paceDisarm();
    paceKey = cur.key;
    cur.btn.classList.add("pacing");
    cur.btn.style.setProperty("--pace-ms", cfg.reveal + "ms");
    paceTimer = setTimeout(function () {
      paceTimer = null;
      var now = paceRevealBtn();
      var k = paceKey; paceKey = null;
      if (now && now.key === k && now.btn.isConnected) now.btn.click();
    }, cfg.reveal);
  }
  /* the online full-house grace: answers and bets both report a
     live count, and both windows are the host's to close — when
     every connected player is in, the pace closes them after
     the grace instead of at the clock's end */
  var paceGraceTimer = null, paceGraceKey = null;
  function paceDisarmGrace() { if (paceGraceTimer) { clearTimeout(paceGraceTimer); paceGraceTimer = null; } paceGraceKey = null; }
  function ogExpectedIn() {
    if (!OG) return 0;
    if (OG.phase === "bet") return OG.players.filter(function (p) { return p && p.connected; }).length;
    if (OG.phase !== "answer" || !OG.cur) return 0;
    if (OG.cur.decider) {
      var el = OG.cur.eligible || [];
      return el.filter(function (i) { return OG.players[i] && OG.players[i].connected; }).length;
    }
    return OG.players.filter(function (p) { return p && p.connected; }).length;
  }
  function paceCheckAllIn() {
    var cfg = paceCfg(); if (!cfg || !OG) return;
    if (OG.phase !== "answer" && OG.phase !== "bet") return;
    var expected = ogExpectedIn(); if (expected <= 0) return;
    var have = OG.phase === "bet" ? (OG._betsIn || 0) : (OG._answersIn || 0);
    if (have < expected) return;
    var key = OG.phase + ":" + (OG.cur ? OG.cur.qid : "?");
    if (paceGraceKey === key && paceGraceTimer) return; /* this full house is already counting its grace */
    paceDisarmGrace();
    paceGraceKey = key;
    paceGraceTimer = setTimeout(function () {
      paceGraceTimer = null;
      var k = paceGraceKey; paceGraceKey = null;
      if (!OG || !OG.cur || k !== OG.phase + ":" + OG.cur.qid) return;
      if (OG.phase === "answer") ogSend({ t: "reveal", qid: OG.cur.qid });
      else if (OG.phase === "bet") { var b = $("ogBetsGo"); if (b && b.isConnected) b.click(); }
    }, cfg.grace);
  }
  function whySlip(text, settled, tag) {
    return '<div class="why-wrap' + (settled ? "" : " printing") + '"><p class="why why-slip">' + (tag ? '<span class="why-tag">' + esc(tag) + "</span>" : "") + esc(text) + "</p></div>";
  }
  /* The Golden Question (pass 4): the reveal's gilt wrap — the
     question card (already wearing its .golden-card frame) is
     wrapped so the banner rides it in the Headline banner's
     grammar. Called ONLY by the reveal painters: the question
     phase never wraps, never banners, never gilds — that absence
     is the secrecy the mechanic runs on. */
  function goldenCardHTML(qTextDiv, golden) {
    if (!golden) return qTextDiv;
    /* Pass 3 (visual fix programme): the banner rides IN FLOW in
       its own slot above the card — the Headline banner's hl-slot
       grammar. As an absolute ribbon straddling the card's top
       edge it painted over the headrow (audit #12: "THE ANSWER"
       lost its T, the band tag hid behind it at two sizes). In
       flow it can cover nothing, at any size. */
    return '<div class="q-cardwrap"><div class="hl-slot"><span class="headline-banner golden-banner inflow">★ GOLDEN QUESTION — DOUBLE</span></div>' + qTextDiv + "</div>";
  }
  /* the why-slip tag for a doubled reveal: the Headline's name,
     or the Golden's — the two never share a question (the golden
     slot list excludes the Headline's seat), so the order here is
     only a formality */
  function doubleTag(headline, golden) {
    return headline ? "HEADLINE ×2" : (golden ? "Golden — doubled." : null);
  }
  function stepSterling(t) {
    if (!stFx.nextBlink) { stFx.nextBlink = t + 2400; return; }
    if (t < stFx.nextBlink) return;
    stFx.nextBlink = t + 2900 + Math.random() * 4400;
    var g = $("scr-game");
    if (g && g.classList.contains("active")) stClass("st-blink", 150);
  }

  /* ---- the landing bloom: the category's colour washes the stage ---- */
  function stageBloom(cat) {
    var b = $("bloom"); if (!b) return;
    var cs = catStyle(cat);
    b.style.background = "radial-gradient(52% 46% at 50% 40%, rgba(" + cs.rgb + ",.5), rgba(" + cs.rgb + ",0) 70%)";
    b.classList.remove("on"); void b.offsetWidth; b.classList.add("on");
    setTimeout(function () { b.classList.remove("on"); }, 1050);
  }

  /* ---- money you can see move: pooled coin flights (cap 42) ---- */
  var COINS = 42;
  var coins = { parts: [], cv: null, cx: null, dpr: 1, busy: false };
  (function () {
    for (var i = 0; i < COINS; i++) coins.parts.push({ on: false, t: 0, dur: 0, delay: 0, linger: 0, x0: 0, y0: 0, cx: 0, cy: 0, x1: 0, y1: 0, spin: 0, flight: null });
  })();
  function coinCanvas() {
    var cv = $("coinCanvas"); if (!cv) return null;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.floor(window.innerWidth * dpr), h = Math.floor(window.innerHeight * dpr);
    if (coins.cv !== cv || cv.width !== w || cv.height !== h) {
      cv.width = w; cv.height = h; coins.cv = cv; coins.cx = cv.getContext("2d"); coins.dpr = dpr;
    }
    return cv;
  }
  function coinFlight(x0, y0, x1, y1, n, baseDelay, onArrive) {
    var cv = coinCanvas(); if (!cv) { if (onArrive) onArrive(); return; }
    cv.classList.add("on"); coins.busy = true;
    var flight = { left: 0, onArrive: onArrive };
    for (var i = 0; i < coins.parts.length && flight.left < n; i++) {
      var p = coins.parts[i];
      if (p.on) continue;
      p.on = true; p.t = 0; p.linger = 0.14; p.flight = flight;
      p.dur = 0.68 + Math.random() * 0.18;
      p.delay = baseDelay + flight.left * 0.05;
      p.x0 = x0 + (Math.random() - 0.5) * 26; p.y0 = y0 + (Math.random() - 0.5) * 14;
      p.x1 = x1; p.y1 = y1;
      p.cx = (p.x0 + x1) / 2 + (Math.random() - 0.5) * 30;
      p.cy = Math.min(p.y0, y1) - 80 - Math.random() * 60;
      p.spin = Math.random() * 6.28;
      flight.left++;
    }
    if (!flight.left && onArrive) onArrive();
  }
  /* The Ten, pass 7 — Money That Flies: a flight's size is a pure
     function of the seat's TOTAL award for that reveal (the base
     bank + the flat quick-draw and streak bonuses, or the Big
     Finish bet figure). The band edges sit on doubling boundaries
     (90 / 180 / 360 / 720), so a Golden-doubled award always
     out-flies its undoubled twin; $0 — an all-miss reveal, the
     Decider — flies nothing at all. */
  function coinsForAward(amt) {
    amt = Math.floor(amt) || 0;
    if (amt <= 0) return 0;
    if (amt <= 90) return 3;
    if (amt <= 180) return 4;
    if (amt <= 360) return 6;
    if (amt <= 720) return 8;
    return 9;
  }
  /* a landing tick, throttled: coins landing inside the same
     breath share one kiss of sound instead of a machine-gun row */
  var lastCoinTickAt = 0;
  function coinLandTick() {
    var now = performance.now();
    if (now - lastCoinTickAt < 45) return;
    lastCoinTickAt = now;
    Snd.play("coin");
  }
  /* every coin down, NOW: the host advancing mid-flight (or any
     screen change) leaves no orphans drifting over the next card */
  function clearCoins() {
    for (var i = 0; i < coins.parts.length; i++) { coins.parts[i].on = false; coins.parts[i].flight = null; }
    coins.busy = false;
    var cv = coins.cv || $("coinCanvas");
    if (cv) cv.classList.remove("on");
    if (coins.cx && coins.cv) coins.cx.clearRect(0, 0, coins.cv.width, coins.cv.height);
  }
  /* one stepper for both coin pools (the host's flights and the
     pad's hop): same arc, same painted coin — a soft shadow riding
     the landing plane and tightening as the coin falls to it, and
     a slight swell at mid-flight. Transforms and canvas paint
     only; the pools are fixed, so a frame allocates nothing. */
  function stepCoinPool(pool, radius, dt) {
    if (!pool.busy) return;
    var cx = pool.cx, cv = pool.cv;
    if (!cx || !cv) { pool.busy = false; return; }
    var dpr = pool.dpr;
    cx.clearRect(0, 0, cv.width, cv.height);
    var anyOn = false;
    for (var i = 0; i < pool.parts.length; i++) {
      var p = pool.parts[i];
      if (!p.on) continue;
      anyOn = true;
      if (p.delay > 0) { p.delay -= dt; continue; }
      if (p.t < 1) {
        p.t = Math.min(1, p.t + dt / p.dur);
        if (p.t >= 1) {
          coinLandTick();
          if (p.flight) {
            var fl = p.flight; p.flight = null; fl.left--;
            if (fl.left <= 0 && fl.onArrive) { var cb = fl.onArrive; fl.onArrive = null; cb(); }
          }
        }
      } else {
        p.linger -= dt;
        if (p.linger <= 0) { p.on = false; continue; }
      }
      var t = p.t, u = 1 - t;
      var px = u * u * p.x0 + 2 * u * t * p.cx + t * t * p.x1;
      var py = u * u * p.y0 + 2 * u * t * p.cy + t * t * p.y1;
      var alt = (p.y1 - py) / 130; if (alt < 0) alt = 0; if (alt > 1) alt = 1;
      var sr = radius * (1 - 0.45 * alt) * dpr;
      cx.save();
      cx.globalAlpha = 0.30 * (1 - 0.5 * alt);
      cx.translate(px * dpr, p.y1 * dpr); cx.scale(1, 0.34);
      cx.beginPath(); cx.arc(0, 0, sr, 0, 6.2832); cx.fillStyle = "#140722"; cx.fill();
      cx.restore();
      var sq = Math.abs(Math.cos(p.spin + t * 9));
      var r = radius * (1 + 0.22 * Math.sin(3.14159 * t)) * dpr;
      cx.save(); cx.translate(px * dpr, py * dpr); cx.scale(Math.max(0.18, sq), 1);
      cx.beginPath(); cx.arc(0, 0, r, 0, 6.2832);
      cx.fillStyle = "#D9930D"; cx.fill();
      cx.beginPath(); cx.arc(0, 0, r * 0.8, 0, 6.2832);
      cx.fillStyle = "#E9CD8A"; cx.fill();
      cx.beginPath(); cx.arc(-r * 0.19, -r * 0.19, r * 0.4, 0, 6.2832);
      cx.fillStyle = "#F6EBCB"; cx.fill();
      cx.restore();
    }
    if (!anyOn) { pool.busy = false; cv.classList.remove("on"); cx.clearRect(0, 0, cv.width, cv.height); }
  }
  function stepCoins(dt) { stepCoinPool(coins, 8.5, dt); }
  /* ---- the finale ceremony: seal stamp, the tip, the spotlight ---- */
  function finaleCeremony() {
    var g = $("scr-game");
    if (g) g.classList.add("sealed");
    stClass("st-tip", 1700);
    requestAnimationFrame(function () {
      var cone = document.querySelector(".spot-cone");
      var pod = document.querySelector(".finale-row .winner-podium");
      var wrap = document.querySelector(".finale-wrap");
      if (!cone || !pod || !wrap) return;
      var wr = wrap.getBoundingClientRect(), pr = pod.getBoundingClientRect();
      cone.style.left = ((pr.left + pr.width / 2 - wr.left) / wr.width * 100) + "%";
      cone.style.top = "2px";
      cone.style.height = Math.max(60, pr.top - wr.top - 6) + "px";
      cone.style.width = (pr.width * 2.1) + "px";
      cone.classList.add("on");
    });
  }

  /* Research pass 7 — THE POT, PAID OUT: the night's last
     motion. The vessel stood at the front of the stage all
     show, filling a little at a time; the finale screen takes
     it away in its repaint, so its ghost is re-raised where it
     stood, the coins fly from the brass to the champion's
     podium, and the vessel visibly EMPTIES — the fill falling,
     the total ticking down to nothing — as the money lands.
     A ceremony overlay only: no score moves here (the printed
     totals already carry the pot) and nothing is saved. */
  function potPayoutFx(ghost, seat) {
    /* Pass 4: the coins fly to the pot taker's podium — the
       champion's only when the champion is the taker */
    var pod = (seat != null ? document.querySelector(".finale-row .pod" + seat) : null)
      || document.querySelector(".finale-row .winner-podium") || document.querySelector(".winner-total");
    if (!pod) return;
    var pr = pod.getBoundingClientRect();
    if (!pr.width) return;
    var v = document.createElement("div");
    v.className = "pot-vessel pot-ghost";
    v.setAttribute("aria-hidden", "true");
    v.innerHTML = '<div class="pot-rim"></div><div class="pot-body"><div class="pot-fill"></div><span class="pot-shine"></span></div>' +
      '<div class="pot-label">THE POT</div><div class="pot-total">' + money(ghost.amt) + "</div>";
    v.style.left = ghost.x + "px"; v.style.top = ghost.y + "px";
    v.style.width = ghost.w + "px"; v.style.height = ghost.h + "px";
    document.body.appendChild(v);
    var fill = v.querySelector(".pot-fill"), tot = v.querySelector(".pot-total");
    if (fill) fill.style.height = Math.min(100, Math.max(0, ghost.amt / 3000 * 100)) + "%";
    coinFlight(ghost.x + ghost.w / 2, ghost.y + ghost.h * 0.3, pr.left + pr.width / 2, pr.top + pr.height / 2, coinsForAward(ghost.amt), 0.25, null);
    var t0 = Date.now(), dur = 1250;
    var iv = setInterval(function () {
      var t = Math.min(1, (Date.now() - t0) / dur);
      var left = Math.round(ghost.amt * (1 - t));
      if (tot) tot.textContent = money(left);
      if (fill) fill.style.height = Math.min(100, Math.max(0, left / 3000 * 100)) + "%";
      if (t >= 1) {
        clearInterval(iv);
        v.classList.add("pot-ghost-out");
        setTimeout(function () { if (v.isConnected) v.remove(); }, 650);
      }
    }, 50);
  }

  /* a bank lands: coins arc from the answer to the seat, then the
     seat's score shimmers as the count-up runs. Pass 7 sizes the
     flight by the award (coinsForAward) — a caller with no figure
     keeps the old flat nine, and a $0 award flies nothing. */
  function bankFx(seatIdx, delayBase, award) {
    var n = award == null ? 9 : coinsForAward(award);
    if (!n) return;
    var from = document.querySelector(".ans-btn.correct") || document.querySelector(".wager-amt") || document.querySelector(".dial") || document.querySelector("#stage .delta");
    var seat = document.querySelector('.seat[data-seat="' + seatIdx + '"]');
    if (!seat) return;
    var toEl = seat.querySelector(".seat-score") || seat;
    var tr = toEl.getBoundingClientRect();
    var tx = tr.left + tr.width / 2, ty = tr.top + tr.height / 2;
    var fx = tx, fy = ty - 140;
    if (from) { var fr = from.getBoundingClientRect(); fx = fr.left + fr.width / 2; fy = fr.top + fr.height / 2; }
    coinFlight(fx, fy, tx, ty, n, delayBase || 0, function () {
      var s2 = document.querySelector('.seat[data-seat="' + seatIdx + '"]');
      if (!s2) return;
      s2.classList.remove("banking"); void s2.offsetWidth; s2.classList.add("banking");
      setTimeout(function () { s2.classList.remove("banking"); }, 950);
    });
  }

  /* ---- Dynamics pass D1: the pot's vessel ----
     A brass pot stands at the front of the stage from the first
     question, wearing its running total. It is a child of #stage
     appended AFTER the screen's own paint (stage() replaces the
     stage's innerHTML, so paintPot re-raises it on every paint and
     a vessel born on any settled screen is born settled: a resync
     or a resume repaints the brass exactly as it stands, with no
     flight and no tick owed). Which engine's pot it wears follows
     the screen: the table's G, or the online host's OG with its
     room-mirrored total. At the finale it stands down — the award
     line in the marquee carries the pot from there. */
  var potDisp = 0, potDispTimer = null, potFeedPending = 0, potTagTimer = null;
  function potState() {
    if (typeof OG !== "undefined" && OG) {
      if (!OG.started) return null;
      return { pot: OG.pot || 0, over: OG.phase === "over" };
    }
    if (G) return { pot: G.pot || 0, over: G.phase === "over" };
    return null;
  }
  function ensurePotVessel() {
    var st = $("stage"); if (!st) return null;
    var ps = potState();
    var v = st.querySelector(".pot-vessel");
    if (!ps || ps.over) { if (v) v.remove(); return null; }
    if (!v) {
      v = document.createElement("div");
      v.className = "pot-vessel";
      v.setAttribute("aria-hidden", "true");
      v.innerHTML = '<div class="pot-rim"></div><div class="pot-body"><div class="pot-fill"></div><span class="pot-shine"></span></div>' +
        '<div class="pot-label">THE POT</div><div class="pot-total">$0</div>';
      st.appendChild(v);
      /* born settled at the truth, minus a feed whose flight is
         still owed (a live reveal paints the vessel BEFORE its
         coins fly, so the total can tick up as they land) */
      potDisp = Math.max(0, ps.pot - (potFeedPending || 0));
    }
    return v;
  }
  function paintPot() {
    var v = ensurePotVessel(); if (!v) return;
    var t = v.querySelector(".pot-total");
    if (t) t.textContent = money(Math.round(potDisp));
    /* Graphics Pass 6 — THE POT, FILLED HONESTLY: the vessel
       carries a visible fill of coin-gold, its level the pot
       itself against a $3,000 full bowl, so the room reads the
       stakes at a glance. paintPot runs on every tick of a
       feed's count-up, so the fill rises as the coins land. */
    var f = v.querySelector(".pot-fill");
    if (f) f.style.height = Math.min(100, Math.max(0, potDisp / 3000 * 100)) + "%";
  }
  /* a feed is a flight whose target is the pot (Money That Flies'
     own machinery and banding): the coins arc from the answer into
     the brass, and as they land the vessel's total ticks up to the
     settled figure and the pot takes a small fed glow. Fired ONLY
     by the live reveal paths — never by a render — so a repaint,
     a resume or a resync shows the pot standing, never feeding. */
  function potFeedFx(fed) {
    if (!(fed > 0)) return;
    potFeedPending = 0;
    var v = ensurePotVessel(); if (!v) return;
    var vr = v.getBoundingClientRect();
    if (!vr.width) { potDisp = (potState() || { pot: potDisp }).pot; paintPot(); return; }
    /* Teach the pot (improvement Pass 5, 2026-11-17): the feed
       gets words, not just motion — a small tag at the vessel
       names the deposit as the coins fly, so a first-time
       viewer learns what the vessel is by watching it fed */
    var tag = v.querySelector(".pot-feed-tag");
    if (!tag) { tag = document.createElement("div"); tag.className = "pot-feed-tag"; v.appendChild(tag); }
    tag.textContent = "+" + money(fed) + " TO THE POT";
    tag.classList.remove("show"); void tag.offsetWidth; tag.classList.add("show");
    if (potTagTimer) clearTimeout(potTagTimer);
    potTagTimer = setTimeout(function () { tag.classList.remove("show"); }, 2500);
    var from = document.querySelector(".ans-btn.correct") || document.querySelector(".wager-amt") || document.querySelector(".dial") || document.querySelector("#stage .delta");
    var tx = vr.left + vr.width / 2, ty = vr.top + vr.height * 0.28;
    var fx = tx, fy = ty - 140;
    if (from) { var fr = from.getBoundingClientRect(); fx = fr.left + fr.width / 2; fy = fr.top + fr.height / 2; }
    var fromDisp = potDisp;
    var target = (potState() || { pot: fromDisp + fed }).pot;
    coinFlight(fx, fy, tx, ty, coinsForAward(fed), 0, function () {
      if (potDispTimer) clearInterval(potDispTimer);
      var t0 = Date.now();
      potDispTimer = setInterval(function () {
        var f = Math.min(1, (Date.now() - t0) / 450);
        potDisp = fromDisp + (target - fromDisp) * f;
        paintPot();
        if (f >= 1) { clearInterval(potDispTimer); potDispTimer = null; }
      }, 40);
      var v2 = ensurePotVessel();
      if (v2) {
        v2.classList.remove("fed"); void v2.offsetWidth; v2.classList.add("fed");
        setTimeout(function () { v2.classList.remove("fed"); }, 950);
      }
    });
  }

  /* ---- the pad's hop (pass 7): the same drawn coin, a shorter
     arc, on the pad's own small pool. The host's coin canvas lives
     inside the game screen and sleeps while a pad is up, so the
     join screen grows a twin canvas of its own; the stepper, the
     arc and the painted coin are shared (stepCoinPool). The hop
     fires once per banked verdict, keyed like the bank pulse, so
     a snapshot re-render never re-fires it — and any pad render
     that leaves the reveal clears it, so no coin outlives its
     card. Flights are presentation only: the pad's score line
     already carries the settled figure the room sent. ---- */
  var JP_COINS = 12;
  var jpCoins = { parts: [], cv: null, cx: null, dpr: 1, busy: false };
  (function () {
    for (var i = 0; i < JP_COINS; i++) jpCoins.parts.push({ on: false, t: 0, dur: 0, delay: 0, linger: 0, x0: 0, y0: 0, cx: 0, cy: 0, x1: 0, y1: 0, spin: 0, flight: null });
  })();
  function jpClearCoins() {
    for (var i = 0; i < jpCoins.parts.length; i++) { jpCoins.parts[i].on = false; jpCoins.parts[i].flight = null; }
    jpCoins.busy = false;
    if (jpCoins.cv) jpCoins.cv.classList.remove("on");
    if (jpCoins.cx && jpCoins.cv) jpCoins.cx.clearRect(0, 0, jpCoins.cv.width, jpCoins.cv.height);
  }
  function stepJpCoins(dt) { stepCoinPool(jpCoins, 6.5, dt); }

  /* ---- the laurel: one marker that travels to whoever leads ---- */
  /* Cast pass (2026-11-12): the marker redrawn as what the
     show's own lines have always called it — a crown. The laurel
     it replaces measured as a gold scribble at the sizes it is
     worn (34px on the desk, 42px travelling): two fine branches,
     six small leaves and a star, all detail under the size where
     detail survives. The crown is one bold silhouette — three
     points, ball tips, a band, one jewel — in the brass family
     with the dark keyline the game's drawn style uses, and it
     reads at 30px. Same viewBox, same two homes (the travelling
     #laurel and the seat's .laurel-badge). */
  var LAUREL_SVG = '<svg viewBox="0 0 40 40" aria-hidden="true">' +
    '<path d="M7,29 L5,13 L13.5,19 L20,8.5 L26.5,19 L35,13 L33,29 Z" fill="#E9CD8A" stroke="#7E6530" stroke-width="1.8" stroke-linejoin="round"/>' +
    '<circle cx="5" cy="11" r="2.7" fill="#F6EBCB" stroke="#7E6530" stroke-width="1.4"/>' +
    '<circle cx="20" cy="6.8" r="3" fill="#F6EBCB" stroke="#7E6530" stroke-width="1.4"/>' +
    '<circle cx="35" cy="11" r="2.7" fill="#F6EBCB" stroke="#7E6530" stroke-width="1.4"/>' +
    '<rect x="6" y="29" width="28" height="5.2" rx="2.4" fill="#DEC084" stroke="#7E6530" stroke-width="1.6"/>' +
    '<circle cx="20" cy="23" r="3" fill="#E8437C" stroke="#7E6530" stroke-width="1.3"/></svg>';
  var laurelState = { seat: -1 };
  function laurelBadge() { return '<span class="laurel-badge">' + LAUREL_SVG + "</span>"; }
  function updateLaurel(source) {
    var wrap = $("laurel"); if (!wrap) return;
    if (!wrap.innerHTML) wrap.innerHTML = LAUREL_SVG;
    var players = null;
    if (source === "og") players = OG ? OG.players : null;
    else if (source === "table") players = G ? G.players : null;
    else players = ghMode === "host" ? (OG ? OG.players : null) : (G ? G.players : null);
    var lead = -1, best = 0;
    if (players) {
      players.forEach(function (p, i) { if (p && p.score > best) { best = p.score; lead = i; } });
    }
    var table = $("table");
    var seat = lead >= 0 ? document.querySelector('.seat[data-seat="' + lead + '"]') : null;
    if (!seat || !table) {
      wrap.classList.add("off"); laurelState.seat = -1; return;
    }
    var ava = seat.querySelector(".seat-ava") || seat;
    var tr = table.getBoundingClientRect(), ar = ava.getBoundingClientRect();
    var snap = laurelState.seat === -1;
    wrap.classList.toggle("snap", snap);
    wrap.style.left = (ar.left + ar.width / 2 - tr.left) + "px";
    wrap.style.top = (ar.top - tr.top + 6) + "px";
    wrap.classList.remove("off");
    if (snap) { void wrap.offsetWidth; wrap.classList.remove("snap"); }
    laurelState.seat = lead;
  }

  /* ---------- bank / deck ---------- */
  var BANK = (window.GH_BANK || []).map(function (q, i) { q.id = i; return q; });
  var CATS = []; BANK.forEach(function (q) { if (CATS.indexOf(q.cat) < 0) CATS.push(q.cat); });
  var seen = {};
  /* Pass 10 — freshness memory: the seen ledger gains a clock.
     seenWhen[id] is the number of the show that last dealt the
     question and seenSeq counts the shows this device has dealt,
     so "fresh" stops being a yes/no and becomes a distance:
     draws order by staleness — never dealt first, then the
     longest ago — shuffled within a stamp. A device that has
     met the whole bank rotates it evenly instead of trusting a
     shuffle to forget. The v1 list still loads (its ids migrate
     at stamp 0 — seen, at some unknown when) and is still
     written beside v2, so the record survives a step back. */
  var seenWhen = {}, seenSeq = 0;
  try {
    var seenV2 = JSON.parse(localStorage.getItem("gh_seen_v2") || "null");
    if (seenV2 && seenV2.when) {
      seenWhen = seenV2.when; seenSeq = seenV2.seq | 0;
      Object.keys(seenWhen).forEach(function (id) { seen[id] = 1; });
    } else {
      (JSON.parse(localStorage.getItem("gh_seen_v1") || "[]")).forEach(function (id) { seen[id] = 1; seenWhen[id] = 0; });
    }
  } catch (e) {}
  function saveSeen() {
    try { localStorage.setItem("gh_seen_v2", JSON.stringify({ seq: seenSeq, when: seenWhen })); } catch (e) {}
    try { localStorage.setItem("gh_seen_v1", JSON.stringify(Object.keys(seen).map(Number))); } catch (e) {}
  }
  function stampOf(id) { return seenWhen[id] == null ? -1 : seenWhen[id]; }
  function byStaleness(ids) {
    var groups = {};
    ids.forEach(function (id) { var s = stampOf(id); (groups[s] = groups[s] || []).push(id); });
    var out = [];
    Object.keys(groups).map(Number).sort(function (a, b) { return a - b; }).forEach(function (s) { out = out.concat(shuffle(groups[s])); });
    return out;
  }
  function stalestOf(ids) {
    var best = [], bs = Infinity;
    ids.forEach(function (id) { var s = stampOf(id); if (s < bs) { bs = s; best = [id]; } else if (s === bs) best.push(id); });
    return best;
  }
  function markSeen(id) { seen[id] = 1; seenWhen[id] = seenSeq; }
  /* Research pass 1 (2026-11-22) — THE CALIBRATION LEDGER.
     The bank's bands were assigned by judgement when each
     question was written, and never corrected by play. This
     ledger is the correction: every live reveal of an ordinary
     question records how the room actually fared — answers
     given, answers right — from human seats only (a house
     seat's roll is a policy, not a measurement). Once a
     question has ten answers on the books, its EFFECTIVE band
     steps one band toward the evidence: a question rooms
     answer right 88% of the time or better plays easier than
     its tag; one answered right 30% of the time or worse plays
     harder. One step, never more — the authored tag stays the
     anchor and the ledger only nudges. The pools below bucket
     by the effective band, and the dealt tag, the house's read
     of a question and the published band all follow the same
     figure, so the ramp, the card and the room never disagree
     about what was dealt. Guess questions keep their authored
     bands: "closest" is a contest, not a difficulty. The
     record itself is { id: [answers, correct] } in gh_cal_v1. */
  var cal = {};
  var calBankIds = null;
  try { cal = JSON.parse(localStorage.getItem("gh_cal_v1") || "{}") || {}; } catch (e) { cal = {}; }
  function saveCal() { try { localStorage.setItem("gh_cal_v1", JSON.stringify(cal)); } catch (e) {} }
  function calRecord(id, n, c) {
    if (id == null || !(n > 0)) return;
    /* only bank questions calibrate — a synthetic question
       (the room's own, dealt under the id "roomq") has no
       authored band to correct and must never enter the
       ledger; a bank id passes, from whichever path dealt it */
    if (!calBankIds) { calBankIds = {}; BANK.forEach(function (q) { calBankIds[q.id] = 1; }); }
    if (!calBankIds[id]) return;
    var r = cal[id] || (cal[id] = [0, 0]);
    r[0] += n; r[1] += c;
    saveCal();
  }
  var CAL_MIN = 10;
  function effBand(q) {
    var d = q && q.d;
    if (d !== 1 && d !== 2 && d !== 3) return d;
    var r = cal[q.id];
    if (!r || r[0] < CAL_MIN) return d;
    var rate = r[1] / r[0];
    if (rate >= 0.88) return Math.max(1, d - 1);
    if (rate <= 0.30) return Math.min(3, d + 1);
    return d;
  }
  /* Subtraction Pass III — CALIBRATION IN THE OPEN: the re-mark
     itself, as a sign. -1 when the ledger has stepped a question
     DOWN from its authored tag (rooms kept acing it), +1 when it
     has stepped it UP (it kept besting rooms), 0 when the band it
     wears is the band it was written with. Only ordinary bank
     questions can carry one: the ledger records multiple-choice
     reveals only, so a guess question's record never exists and
     its sign is always 0. */
  function remarkOf(q) {
    if (!q || (q.d !== 1 && q.d !== 2 && q.d !== 3)) return 0;
    var e = effBand(q);
    return e === q.d ? 0 : (e < q.d ? -1 : 1);
  }
  /* the band the most recent drawBand dealt its question AS —
     consumed by makeCur (table) and ogScriptEntries (online)
     the moment the question is wrapped, so a dealt question
     carries the band it was actually dealt under */
  var dealtBandNow = null;
  /* Design pass 5 — the deck. `pools` is the show's dealing state and
     is persisted verbatim in the table save: { b1, b2, b3 } are the
     band pools for multiple-choice questions (shuffled id lists,
     unseen-first across shows), and catUse counts how often each
     category has been dealt this show. The pools are built EAGERLY
     when a show's deck is reset (startShow / ogBuildScript), so every
     draw afterwards is a pure function of this saved state plus the
     guess map — a host refresh resumes the identical deal, question
     for question. */
  var pools = {};
  function bandPoolIds(band) {
    var ids = BANK.filter(function (q) { return !q.kind && effBand(q) === band; }).map(function (q) { return q.id; });
    return byStaleness(ids);
  }
  function resetDeck() {
    seenSeq++; /* a new show: the freshness clock ticks before it deals */
    pools = { b1: bandPoolIds(1), b2: bandPoolIds(2), b3: bandPoolIds(3), catUse: {}, eraTail: [] };
  }
  /* draw one multiple-choice question for a slot whose target band is
     `target`: the exact band while its pool lasts, else the nearest
     band (BAND_ORDER — lower wins a tie). Within a pool, category
     spread: take a card from a least-used category this show (the
     shuffled pool order breaks ties, so the seed still conducts).
     The draw itself consumes no rng — pools + catUse are the state. */
  function drawBand(target) {
    if (!pools.catUse) resetDeck(); // a save from before the ramp: build the deck now
    var order = BAND_ORDER[target] || BAND_ORDER[2];
    for (var oi = 0; oi < order.length; oi++) {
      var p = pools["b" + order[oi]];
      if (!p) { p = pools["b" + order[oi]] = bandPoolIds(order[oi]); }
      if (!p.length) continue;
      var best = 0, bestUse = Infinity;
      for (var i = 0; i < p.length; i++) {
        var q = BANK[p[i]];
        var u = pools.catUse[q.cat] || 0;
        if (u < bestUse) { bestUse = u; best = i; }
      }
      /* Pass 9 — the composition spread, era axis: if the last
         two ordinary questions dealt this show share an era, and
         a card from an equally least-used category in this pool
         carries a different era, deal that one instead — a show
         never serves three of an era in a row while the deck
         offers a way out. The ramp outranks it (the band pool is
         chosen first, as before) and category spread ties it
         (the candidate set is the same least-used cards; only
         the pick within them moves). "any" is era-less: it
         neither builds a run nor needs avoiding. The tail rides
         `pools`, so a resumed show keeps spreading from the
         same place; a save from before this pass has no tail
         and simply starts one. */
      var tail = pools.eraTail || [];
      if (tail.length === 2 && tail[0] === tail[1] && tail[1] !== "any") {
        for (var j = 0; j < p.length; j++) {
          var qj = BANK[p[j]];
          if ((pools.catUse[qj.cat] || 0) === bestUse && qj.era !== tail[1]) { best = j; break; }
        }
      }
      var id = p.splice(best, 1)[0];
      pools.catUse[BANK[id].cat] = (pools.catUse[BANK[id].cat] || 0) + 1;
      pools.eraTail = tail.concat(BANK[id].era || "any").slice(-2);
      markSeen(id);
      dealtBandNow = order[oi]; /* Research pass 1: the pool this card was dealt from is the band it wears */
      return BANK[id];
    }
    /* every band pool empty — unreachable in a 10-draw show from a
       124-question ordinary bank; rebuild and deal on, as the old deck did */
    resetDeck();
    return drawBand(target);
  }
  /* the five guess slots: kinds PINNED to the slots in GUESS_SLOTS
     order — Round 1's two are closest-number, Round 2's two are
     surveys, Round 3's one is the swing (num or survey) — because
     Sterling's Round 1 intro promises the table exactly two
     closest-number questions, and his stated rules stay true every
     show. Ids drawn per kind at the slot's band, unseen preferred. */
  function buildGuessSchedule() {
    /* Design pass 5: each pinned slot also carries a target band from
       its round's profile (R1's nums 1 then 2, R2's surveys 2 then 3,
       the swing 3). A slot takes an unused question of its kind at the
       target band — unseen preferred — else the nearest band (lower
       wins a tie), else the other kind on the same ladder. */
    var profiles = { 1: R1_BANDS, 2: R2_BANDS, 3: R3_BANDS };
    var used = {};
    function slotTarget(slot) { var p = slot.split(":"); return profiles[+p[0]][+p[1]]; }
    function take(kind, target) {
      var order = BAND_ORDER[target];
      for (var oi = 0; oi < order.length; oi++) {
        var cand = BANK.filter(function (q) { return q.kind === kind && q.d === order[oi] && !used[q.id]; }).map(function (q) { return q.id; });
        if (!cand.length) continue;
        var id = pick(stalestOf(cand));
        used[id] = 1; markSeen(id);
        return id;
      }
      return null;
    }
    var kinds = ["num", "num", "survey", "survey", rng() < 0.5 ? "num" : "survey"];
    var map = {};
    GUESS_SLOTS.forEach(function (slot, i) {
      var id = take(kinds[i], slotTarget(slot));
      if (id == null) id = take(kinds[i] === "num" ? "survey" : "num", slotTarget(slot));
      if (id != null) map[slot] = id;
    });
    return map;
  }

  /* ================= Pass N2 — HOUSE RULES =================
     Three toggles the host sets at setup, bending only numbers
     that already exist: LONGER CLOCK (every question window
     x1.5, applied where windows are born), SECOND CUT (two Cut
     Two tokens a seat instead of one — the token becomes a
     count), CALM TABLE (the hurry layer stands down: no danger
     vignette, no footlight pulse, no audience hush, no danger
     state on the timer — the clock still ends the question
     exactly on time). All default OFF, and with all three off
     every code path below runs the figures it ran before this
     pass. The host's choices persist per device (gh_rules) and
     pre-fill the next setup; a table show's rules are fixed at
     its start and ride its save; online, the choices ride room
     creation and the ROOM keeps and enforces them — every screen
     reads them from the room's snapshots, never from its own
     memory of the setup screen. */
  var RULES_KEY = "gh_rules";
  var RULE_DEFS = [
    { key: "longerClock", name: "LONGER CLOCK", phrase: "a longer clock on every question" },
    { key: "secondCut", name: "SECOND CUT", phrase: "two Cut Two tokens apiece" },
    { key: "calmTable", name: "CALM TABLE", phrase: "a calm table — no alarms, no flashing lights" }
  ];
  /* normalize a rules value from anywhere (prefs, a save, a
     snapshot, a plan): only a literal true is on */
  function cleanRulesObj(v) {
    var r = (v && typeof v === "object") ? v : {};
    return { longerClock: r.longerClock === true, secondCut: r.secondCut === true, calmTable: r.calmTable === true };
  }
  function loadRulePrefs() {
    try { return cleanRulesObj(JSON.parse(localStorage.getItem(RULES_KEY) || "null")); }
    catch (e) { return cleanRulesObj(null); }
  }
  function saveRulePrefs(r) {
    try { localStorage.setItem(RULES_KEY, JSON.stringify(cleanRulesObj(r))); } catch (e) {}
  }
  function rulesActive(r) { return !!(r && (r.longerClock || r.secondCut || r.calmTable)); }
  /* the break card / lobby wording: LONGER CLOCK · SECOND CUT */
  function rulesCapsText(r) {
    if (!r) return "";
    return RULE_DEFS.filter(function (d) { return r[d.key]; }).map(function (d) { return d.name; }).join(" · ");
  }
  /* Sterling's wording: "a longer clock on every question, two
     Cut Two tokens apiece and a calm table — ..." */
  function rulesProseText(r) {
    if (!r) return "";
    var ps = RULE_DEFS.filter(function (d) { return r[d.key]; }).map(function (d) { return d.phrase; });
    if (ps.length <= 1) return ps.join("");
    return ps.slice(0, -1).join(", ") + " and " + ps[ps.length - 1];
  }
  /* the Cut Two count a seat starts a show with under these rules */
  function cutStartOf(r) { return (r && r.secondCut) ? 2 : 1; }
  /* a snapshot player's Cut Two count: the referee's cutCount
     when it deals one, else its boolean (true -> 1, the starting
     count of the game that wrote it) */
  function snapCutN(p) {
    if (!p) return 0;
    if (typeof p.cutCount === "number" && isFinite(p.cutCount)) return Math.max(0, Math.min(2, Math.floor(p.cutCount)));
    return p.cutTwo ? 1 : 0;
  }
  /* is the table calm right now? The online room's rules rule
     its screens while a room is open; otherwise the table
     show's own. (The pad asks its snapshot directly.) */
  function calmNow() {
    if (OG) return !!(OG.rules && OG.rules.calmTable);
    return !!(G && G.rules && G.rules.calmTable);
  }
  /* the table clock's stretch, read where table windows are born */
  function winScale() { return (G && G.rules && G.rules.longerClock) ? 1.5 : 1; }

  /* ---------- game state ---------- */
  var G = null;
  function newGame(names) {
    return {
      players: names.map(function (nm, i) {
        return { name: nm, color: PCOLORS[i], score: 0, cut: 1, bet: 1, streak: 0 };
      }),
      round: 1, qInRound: 0,
      rules: null,              // Pass N2: the night's House Rules, fixed by startShow before the first question is born
      rulesLine: null,          // Pass N2: Sterling's drawn naming of them, spoken once at the Round 1 intro
      report: names.map(function () { return freshReportSeat(); }), // Pass N1: the report card's raw tallies, per seat
      reportSeq: 0,             // Pass N1: questions settled this show — the earliest-bank clock for best-category ties
      pot: 0,                   // Dynamics pass D1: the table pot — unbanked money; Pass 4: the last question's bankers take it
      potWinners: null,         // Pass 4: seats that banked the last question, captured at its reveal (null until then)
      tonight: null,            // Pass 5 (road-to-9/10): Sterling's Tonight Ledger {trap, bluff, firstCut, golden} — this show's facts, for his callbacks
      guest: null,              // Pass 7: tonight's guest — one first-timer among veterans (guestNameFor), or null
      guestLine: null,          // Pass 7: the audition line, drawn at show start and re-presented verbatim
      declared: {},             // LEGACY (Subtraction Pass II): the Declaration is cut — nothing reads or writes this; the field stays so saves written before the cut still load
      arc: null,                // Pass 4: the night's arc record {worst, best, queue, spoken} — Sterling's story memory
      goldenSlot: null,         // The Golden Question (pass 4): "round:qInRound" of the secret double, drawn at show start
      goldTease: null,          // the tease line drawn with it, spoken once at the Round 1 intro
      roomQs: [],               // Research pass 10, grown by road-to-9 Pass 6: the room's own questions [{fact, subject, round, shape, used}] — up to one planted per round
      showId: null,             // per-show key for the live Sterling lines
      decider: null,            // New programme pass 1: {eligible, usedIds, dealt, winner} once a tied finale triggers it
      facts: freshFacts(),      // New programme pass 2: the round-facts recorder the Intermission is told from
      windBreak: null,          // Dynamics pass D2: {round, seats, line} — the current break's Second Wind grant, drawn once and ridden like the facts
      bankedOnce: false, bigLeadDone: false, // live-beat latches (Pass 5)
      phase: "intro",           // intro|spin|bet|question|vote-count|vote|reveal|over
      cur: null,                // current question runtime
      guess: null,              // "round:qInRound" -> bank id for the 5 guess slots
      lastStand: {              // standings snapshot for race delta chips
        scores: names.map(function () { return 0; }),
        ranks: names.reduce(function (m, _n, i) { m[i] = i; return m; }, {})
      }
    };
  }

  /* ---------- Pass D4: one scoring grammar for every host reveal ----------
     bank -> a gold "+$N" (.seat-delta.bank) rises from the seat while the
             coins fly (bankFx) and the score counts up under its shimmer
     miss -> a muted "$0" (.seat-delta.miss) falls away from the seat
     guess questions (num + survey): banking seats also wear a CLOSEST
     chip beside the name for the whole reveal, so the room sees WHY.
     Each reveal rebuilds a descriptor (seat -> treatment); the seat
     renderers paint it whenever the phase is "reveal", so a mid-reveal
     re-render (an online snapshot, a seat going AWAY) repaints the
     same grammar instead of wiping it. */
  var tableFx = null, ogFx = null, ogQdSeat = -1, ogQdBonus = 0, ogStreakMoment = null, ogRevealGolden = false, ogPotMoment = null, ogBluffMoment = null, ogTrapMoment = null;
  function decorateSeat(s, fx) {
    if (!fx) return;
    /* Pass 5 (visual-fix programme): the reveal tags live on the
       desk's status line now, not in the name — the name line is the
       player's name alone, whole at every width (audit #17/#23). */
    var home = s.querySelector(".seat-status") || s.querySelector(".seat-name");
    if (fx.closest) {
      var nm = home;
      if (nm) {
        var tg = document.createElement("span");
        tg.className = "closest-tag";
        tg.textContent = "CLOSEST";
        nm.appendChild(tg);
      }
    }
    /* Design pass 3: the quick-draw tag lives in the same seat-name
       tag space as CLOSEST (the two never co-occur — guess kinds
       have no quick-draw, and only guess bankers wear CLOSEST). */
    if (fx.quickdraw) {
      var nm2 = home;
      if (nm2) {
        var tg2 = document.createElement("span");
        tg2.className = "closest-tag qdtag";
        tg2.textContent = "QUICK DRAW +$" + (fx.qdBonus || QUICK_DRAW_BONUS);
        nm2.appendChild(tg2);
      }
    }
    /* THE BLUFF: a lie that earned wears its take — counted in
       players fooled, at the tag width the name line can carry */
    if (fx.bluffFool) {
      var nm5 = home;
      if (nm5) {
        var tg5 = document.createElement("span");
        tg5.className = "closest-tag blufftag";
        tg5.textContent = "FOOLED " + Math.round(fx.bluffFool / BLUFF_FOOL) + " · +$" + fx.bluffFool;
        nm5.appendChild(tg5);
      }
    }
    if (fx.delta) {
      var desk = s.querySelector(".desk");
      var d = document.createElement("span");
      d.className = "seat-delta " + fx.delta;
      d.textContent = fx.delta === "bank" ? mplus(fx.amt) : (fx.delta === "lost" ? money(-fx.amt) : "$0");
      d.style.animationDelay = (fx.delay || 0) + "s";
      /* The span rides the SEAT, not the desk: the desk's clip-path
         trapezoid clips any child painted above its top edge. Its
         height comes from the desk's offset, so it still floats
         exactly off the desk's top-centre in every layout. */
      d.style.top = ((desk ? desk.offsetTop : 0) - 13) + "px";
      s.appendChild(d);
    }
  }

  /* ---------- Pass 5 (visual-fix programme): the desks' fit pass ----
     Runs at the end of every seat render and guarantees the audit's
     desk family mechanically, at every width: names shrink (uniformly
     across the row) until the longest name fits its desk whole; scores
     shrink (uniformly) until their ink clears the coin pile — the pile
     stands beside the digits, never over them; bet figures shrink
     until the whole figure fits its pill; a status line's pills shrink
     until the widest pill fits the desk. Floors keep every line
     legible; the CSS ellipsis stays as the last resort for a name
     longer than the floor can carry. */
  function fitUniform(els, floor) {
    var target = null;
    els.forEach(function (elm) {
      elm.style.fontSize = "";
      elm.style.letterSpacing = "";
      var sw = elm.scrollWidth, cw = elm.clientWidth;
      if (!sw || !cw || sw <= cw + 1) return;
      var cur = parseFloat(getComputedStyle(elm).fontSize) || 0;
      if (!cur) return;
      var need = Math.floor(cur * (cw / sw) * 2) / 2;
      if (target == null || need < target) target = need;
    });
    if (target != null) els.forEach(function (elm) {
      var cur = parseFloat(getComputedStyle(elm).fontSize) || 0;
      var size = Math.max(floor, Math.min(cur, target));
      if (size < cur - 0.24) elm.style.fontSize = size + "px";
    });
    /* rescue: an element still overflowing at the floor (the widest
       name in the row) gives up its letter-spacing, then steps to
       the hard floor — whole at a whisper beats clipped at a shout */
    els.forEach(function (elm) {
      if (elm.scrollWidth <= elm.clientWidth + 1) return;
      elm.style.letterSpacing = "0px";
      if (elm.scrollWidth <= elm.clientWidth + 1) return;
      var size = parseFloat(getComputedStyle(elm).fontSize) || floor, guard = 0;
      while (size > 7 && elm.scrollWidth > elm.clientWidth + 1 && guard++ < 6) { size -= 0.5; elm.style.fontSize = size + "px"; }
    });
  }
  function fitScores(seats) {
    var target = null;
    seats.forEach(function (s) {
      var sc = s.querySelector(".seat-score"), pile = s.querySelector(".fortune");
      if (!sc || !pile) return;
      sc.style.fontSize = "";
      var size = parseFloat(getComputedStyle(sc).fontSize) || 0;
      var floor = 10, guard = 0, trial = size;
      var clear = function () {
        var node = null, w = document.createTreeWalker(sc, NodeFilter.SHOW_TEXT);
        while (w.nextNode()) { if (w.currentNode.textContent.trim()) { node = w.currentNode; break; } }
        if (!node) return true;
        var rg = document.createRange(); rg.selectNodeContents(node);
        var ir = rg.getBoundingClientRect(), pr = pile.getBoundingClientRect();
        var ox = Math.min(ir.right, pr.right) - Math.max(ir.left, pr.left);
        var oy = Math.min(ir.bottom, pr.bottom) - Math.max(ir.top, pr.top);
        return !(ox > 1 && oy > 1);
      };
      sc.style.fontSize = trial + "px";
      while (trial > floor && !clear() && guard++ < 24) { trial -= 0.5; sc.style.fontSize = trial + "px"; }
      sc.style.fontSize = "";
      if (trial < size && (target == null || trial < target)) target = trial;
    });
    if (target != null) seats.forEach(function (s) {
      var sc = s.querySelector(".seat-score");
      if (sc) sc.style.fontSize = target + "px";
    });
  }
  function fitStatusLines(seats) {
    seats.forEach(function (s) {
      var line = s.querySelector(".seat-status");
      if (!line || !line.children.length) return;
      line.style.fontSize = "";
      var size = parseFloat(getComputedStyle(line).fontSize) || 0;
      if (!size) return;
      var start = size, floor = 6.5, guard = 0;
      var widest = function () {
        var wmax = 0;
        for (var k = 0; k < line.children.length; k++) wmax = Math.max(wmax, line.children[k].getBoundingClientRect().width);
        return wmax;
      };
      while (size > floor && widest() > line.clientWidth + 1 && guard++ < 12) { size -= 0.5; line.style.fontSize = size + "px"; }
      if (size >= start - 0.24) line.style.fontSize = "";
    });
  }
  /* ---------- Finding F4 (2026-11-20): desk names fitted by ink ----
     fitUniform judges by scrollWidth, and scrollWidth under-measures
     a letter-spaced, centred name. At 390 portrait the online desks'
     name boxes are 74px; the audit's longest names measured 75/74 by
     scrollWidth — a pass under fitUniform's +1 tolerance — while
     their true ink ran 75.5/74.5, so the browser ellipsized them
     anyway (audit #28, still live after Pass 5 shrank the names to
     borderline). Names are therefore fitted the way the finale's
     pills are (F1): by Range ink against the name box, with no
     tolerance fudge — the ink must fit, full stop. The floors are
     Pass 5's: uniform 8, letter-spacing surrendered next, hard
     floor 7; the CSS ellipsis stays the last resort past the
     floor, exactly as Pass 5 designed it. */
  function fitNames(names) {
    var rows = names.map(function (nm) {
      nm.style.fontSize = ""; nm.style.letterSpacing = "";
      return { nm: nm, avail: nm.clientWidth, cur: parseFloat(getComputedStyle(nm).fontSize) || 0, ink: 0 };
    });
    var target = null;
    rows.forEach(function (r) {
      if (!r.avail || !r.cur) return;
      r.ink = finaleInkWidth(r.nm);
      if (r.ink > r.avail) { var need = Math.floor(r.cur * (r.avail / r.ink) * 2) / 2; if (target == null || need < target) target = need; }
    });
    if (target != null) rows.forEach(function (r) {
      if (!r.avail || !r.cur) return;
      var size = Math.max(8, Math.min(r.cur, target));
      if (size < r.cur - 0.24) r.nm.style.fontSize = size + "px";
    });
    rows.forEach(function (r) {
      if (!r.avail || finaleInkWidth(r.nm) <= r.avail) return;
      r.nm.style.letterSpacing = "0px";
      if (finaleInkWidth(r.nm) <= r.avail) return;
      var size = parseFloat(getComputedStyle(r.nm).fontSize) || 8, guard = 0;
      while (size > 7 && finaleInkWidth(r.nm) > r.avail && guard++ < 4) { size -= 0.5; r.nm.style.fontSize = size + "px"; }
    });
  }
  function fitDeskText(bot) {
    if (!bot) return;
    var seats = Array.prototype.slice.call(bot.querySelectorAll(".seat"));
    if (!seats.length) return;
    var names = [], amts = [];
    seats.forEach(function (s) {
      var nm = s.querySelector(".seat-name"); if (nm) names.push(nm);
      var am = s.querySelector(".bet-amt"); if (am) amts.push(am);
    });
    fitNames(names);
    fitUniform(amts, 9);
    fitScores(seats);
    fitStatusLines(seats);
    fitTags(seats);
  }

  /* ---------- Defect 9 (2026-12-03): the Cut Two owner name ----
     At portrait the tools row stands four pills across a 390px
     stage, each pill's small print in an 81px box — and a cap-length
     (14-char) name carries 85-94px of ink at the small's 8.5px, so
     the name ellipsized on every desk ("AlexandrinaM…", audit V7)
     while the lifeline line beneath it fit. The name now wears its
     own span (toolsHTML's .ct-name, block at the portrait tier in
     stratum 12, the .seat-name dress) and is fitted by the same
     Range-ink machinery as the desk names: one uniform size for
     the row, floor 8, letter-spacing surrendered next, hard floor
     7 — rows whose names fit at 8.5 are never touched, and the
     ellipsis stays the last resort past the floor. Only the
     portrait tier makes the span a block, so the sweep gates on
     that: at landscape/desktop the name stays inline in the small
     and this is a no-op, exactly as those sizes already fit. */
  function fitToolNames() {
    var spans = Array.prototype.slice.call(document.querySelectorAll(".tools .tool-btn small .ct-name"));
    spans = spans.filter(function (s) { return s.clientWidth > 0 && getComputedStyle(s).display === "block"; });
    if (spans.length) fitNames(spans);
  }
  /* the self-hosted faces land a beat after the first paint and
     reflow the ink wider — measure again when they arrive, the
     same guard fitStage keeps */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitToolNames(); });

  /* ---------- Finding F9 (2026-11-21): desk tags fitted by lines --
     The longest tag a desk prints (a house seat's LONG SHOT line in
     the Big Finish bet phase) wrapped 4 lines in short landscape
     even after stratum 12 stepped its type down — the string simply
     cannot pack its four segments into the 74px column at 7px.
     Measured at the tier: 6.5px packs it to exactly 3. So the tags
     are fitted the way the status lines are, but by LINE COUNT and
     as a row: every tag steps down together by the same delta (the
     house seat's half-step offset under its neighbours is
     preserved) until the longest tag in the row reads 3 lines,
     floor 6.5px. Rows already at 3 lines or fewer — portrait,
     desktop, most phases — are never touched. */
  function fitTags(seats) {
    var tags = [];
    seats.forEach(function (s) { var t = s.querySelector(".tag"); if (t) tags.push(t); });
    if (!tags.length) return;
    var lines = function (el) {
      var rg = document.createRange(); rg.selectNodeContents(el);
      var tops = {}, n = 0, rects = rg.getClientRects();
      for (var k = 0; k < rects.length; k++) { if (rects[k].width > 0) { var key = Math.round(rects[k].top); if (!tops[key]) { tops[key] = 1; n++; } } }
      return n;
    };
    var bases = tags.map(function (t) { t.style.fontSize = ""; return parseFloat(getComputedStyle(t).fontSize) || 0; });
    var base = Math.max.apply(null, bases);
    if (!base) return;
    var worst = 0;
    tags.forEach(function (t) { worst = Math.max(worst, lines(t)); });
    if (worst <= 3) return;
    var floor = 6.5, delta = 0, guard = 0;
    while (worst > 3 && base - delta > floor && guard++ < 8) {
      delta += 0.5;
      tags.forEach(function (t, i) { t.style.fontSize = Math.max(floor, bases[i] - delta) + "px"; });
      worst = 0;
      tags.forEach(function (t) { worst = Math.max(worst, lines(t)); });
    }
  }

  /* ---------- Finding F1 (2026-11-20): the finale's fit pass -------
     The standings desks got fitDeskText in Pass 5; the finale
     podiums never did, so at phone sizes a long name's pill — an
     inline-block sized by its own ink — spilled sideways over the
     neighbouring desks, and the money line clipped inside its desk
     (W5: overlaps 11 at 390×844 and 12 at the 844 sizes, .pmoney
     carrying 83px of ink in a 73px desk, 0 at desktop). Names are
     fitted by INK against the DESK, the pill's own box being the
     thing that overflows, so scrollWidth cannot judge it: one
     uniform size for the row, letter-spacing surrendered next, and
     a name still too wide at the floor is marked .wrapped —
     stratum 12 breaks a wrapped pill to two lines inside its own
     desk rather than letting it run over the next. Money is plain
     text in a bounded box, so fitUniform judges it. The pill wears
     9px of padding a side (stratum 02); the ink must fit the desk
     less that padding or the pill still spills. */
  function finaleInkWidth(el) {
    var node = null, w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { if (w.currentNode.textContent.trim()) { node = w.currentNode; break; } }
    if (!node) return el.scrollWidth;
    var rg = document.createRange(); rg.selectNodeContents(node);
    return rg.getBoundingClientRect().width;
  }
  /* ---------- Defect 3 (2026-12-02): the controlled name stack ----
     When a finale name cannot fit its desk on one line even at the
     rescue floor, the old answer was .wrapped — stratum 12 broke
     the pill anywhere, so a 14-char name painted three or four
     ragged mid-word lines in the landscape desks (audit V3).
     The stack instead splits the name at its best boundary — a
     space, else the last capital that starts its final segment
     ("Alexandrina|Max", "Cassandra|Maxim"), else no split — and
     sets the two segments as block lines in one pill, sized by
     the same ink discipline as the one-line fit: each segment's
     ink must fit the desk less the pill's padding AND the desk's
     trapezoid at that segment's own height (the desk is a
     clip-path trapezoid, 88% wide at its top edge, so a pill the
     box math passes can still lose its end glyphs to the slant —
     the portrait half of Defect 3). A name with no boundary, or
     whose segments fit nowhere in the hunted range, keeps the
     old .wrapped fallback. */
  function finaleSplitAt(text) {
    var sp = text.lastIndexOf(" ");
    if (sp >= 4 && sp <= text.length - 3) return sp;
    for (var i = text.length - 3; i >= 5; i--) { if (text[i] >= "A" && text[i] <= "Z") return i; }
    return -1;
  }
  function tryFinaleSplit(nm, avail) {
    var text = nm.textContent, at = finaleSplitAt(text);
    if (at < 0) return false;
    var a = text.slice(0, at).replace(/\s+$/, ""), b = text.slice(text[at] === " " ? at + 1 : at);
    if (!a || !b) return false;
    var desk = nm.closest(".desk");
    nm.innerHTML = '<span class="pname-seg">' + esc(a) + '</span><span class="pname-seg">' + esc(b) + "</span>";
    nm.classList.add("splitname");
    var segs = Array.prototype.slice.call(nm.querySelectorAll(".pname-seg"));
    /* the stack's budget is the trapezoid itself, not the one-line
       avail: the desk's side padding is 0 in the tight scopes and
       the pill wears 14px there (stratum 12), so a segment fits
       when its ink + 14 clears the trapezoid at its own height.
       The hunt runs to 6px: a boundary segment of a cap-length
       name ("Bartholomew", 11 wide glyphs) needs ~6.5px in the
       65px landscape desks — under the one-line rescue floor,
       which is the honest price of a two-line boundary stack in
       that column, and still larger than the 4-line wrapped
       scramble it replaces read at 7.5. */
    for (var size = 10.5; size >= 6; size -= 0.25) {
      nm.style.fontSize = size + "px";
      var ok = segs.every(function (sg) {
        var ink = finaleInkWidth(sg);
        if (!desk) return ink <= avail + 1;
        var dr = desk.getBoundingClientRect(), sr = sg.getBoundingClientRect();
        if (!dr.height || !sr.height) return ink <= avail + 1;
        var t = Math.min(1, Math.max(0, ((sr.top + sr.height / 2) - dr.top) / dr.height));
        return ink + 14 <= dr.width * (0.88 + 0.12 * t) - 1;
      });
      if (ok) return true;
    }
    nm.textContent = text; nm.classList.remove("splitname");
    return false;
  }
  function fitFinaleText() {
    var wrap = document.querySelector(".finale-wrap");
    if (!wrap) return;
    var moneys = Array.prototype.slice.call(wrap.querySelectorAll(".podium .pmoney"));
    if (moneys.length) fitUniform(moneys, 9);
    var names = Array.prototype.slice.call(wrap.querySelectorAll(".podium .pname"));
    if (!names.length) return;
    var rows = names.map(function (nm) {
      nm.style.fontSize = ""; nm.style.letterSpacing = ""; nm.classList.remove("wrapped");
      if (nm.classList.contains("splitname")) { nm.textContent = nm.textContent; nm.classList.remove("splitname"); }
      var desk = nm.closest(".desk");
      return { nm: nm, avail: (desk ? desk.clientWidth : nm.clientWidth) - 18, cur: parseFloat(getComputedStyle(nm).fontSize) || 0, ink: 0 };
    });
    var target = null;
    rows.forEach(function (r) {
      r.ink = finaleInkWidth(r.nm);
      if (r.ink > r.avail && r.cur) { var need = Math.floor(r.cur * (r.avail / r.ink) * 2) / 2; if (target == null || need < target) target = need; }
    });
    if (target != null) rows.forEach(function (r) {
      var size = Math.max(9, Math.min(r.cur, target));
      if (size < r.cur - 0.24) r.nm.style.fontSize = size + "px";
    });
    var splitSizes = [];
    rows.forEach(function (r) {
      if (finaleInkWidth(r.nm) <= r.avail + 1) return;
      r.nm.style.letterSpacing = "0px";
      if (finaleInkWidth(r.nm) <= r.avail + 1) return;
      var size = parseFloat(getComputedStyle(r.nm).fontSize) || 9, guard = 0;
      while (size > 7.5 && finaleInkWidth(r.nm) > r.avail + 1 && guard++ < 4) { size -= 0.5; r.nm.style.fontSize = size + "px"; }
      if (finaleInkWidth(r.nm) > r.avail + 1) {
        if (tryFinaleSplit(r.nm, r.avail)) splitSizes.push(parseFloat(r.nm.style.fontSize) || 0);
        else r.nm.classList.add("wrapped");
      }
    });
    /* one size for every stacked name in the row, as the one-line
       fit holds one size for the row */
    if (splitSizes.length) {
      var smin = Math.min.apply(null, splitSizes);
      names.forEach(function (nm) { if (nm.classList.contains("splitname")) nm.style.fontSize = smin + "px"; });
    }
  }

  /* ---------- Finding F11 (2026-11-21): the race podiums fitted ---
     The standings race is the third podium family, and it never got
     a fit: fitFinaleText sweeps only the finale wrap, fitDeskText
     the seat desks. In portrait the four race desks stand ~92px
     wide and a cap-length name carries ~130px of ink — the pill,
     sized by its own ink, spills sideways under the neighbouring
     desks ("Bartholo…", "Christoph…") and the flap money, ~106px
     of ink at its 20px floor size, is cut mid-glyph ("$84,5…").
     The fit mirrors F1's shape — names by Range ink, one uniform
     size for the row, letter-spacing surrendered next, a .wrapped
     two-line pill past the floor (stratum 12 carries the race
     scope of the wrapped rule); money fitted uniformly by flap
     ink. One difference from F1: the race desk is a trapezoid
     (clip-path 6%/94% at the top edge, full width at the foot),
     so the room at a line's height is the desk's width
     interpolated to that height, less the paddings the line
     wears. Floors: names 8.5 (the podium-preview size), rescue
     to 7.5 as F1; money 10.5, and its room is the desk's content
     box rather than the taper (the block-child rule, measured
     below where it is applied). At desktop sizes nothing
     overflows and the fit never fires. */
  function raceAvail(desk, el, extra) {
    var dr = desk.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (!dr.height) return 0;
    var t = Math.min(1, Math.max(0, ((er.top + er.height / 2) - dr.top) / dr.height));
    return dr.width * (0.88 + 0.12 * t) - extra;
  }
  function raceMoneyInk(pm) {
    var flap = pm.querySelector(".flap-val");
    if (flap) return flap.getBoundingClientRect().width;
    return finaleInkWidth(pm);
  }
  function fitRaceText() {
    var wrap = document.querySelector(".race-wrap");
    if (!wrap) return;
    var names = Array.prototype.slice.call(wrap.querySelectorAll(".podium .pname"));
    var rows = names.map(function (nm) {
      nm.style.fontSize = ""; nm.style.letterSpacing = ""; nm.classList.remove("wrapped");
      var desk = nm.closest(".desk");
      return { nm: nm, avail: desk ? raceAvail(desk, nm, 34) : 0, cur: parseFloat(getComputedStyle(nm).fontSize) || 0, ink: 0 };
    });
    var target = null;
    rows.forEach(function (r) {
      r.ink = finaleInkWidth(r.nm);
      if (r.avail && r.ink > r.avail && r.cur) { var need = Math.floor(r.cur * (r.avail / r.ink) * 2) / 2; if (target == null || need < target) target = need; }
    });
    if (target != null) rows.forEach(function (r) {
      var size = Math.max(8.5, Math.min(r.cur, target));
      if (size < r.cur - 0.24) r.nm.style.fontSize = size + "px";
    });
    rows.forEach(function (r) {
      if (!r.avail || finaleInkWidth(r.nm) <= r.avail + 1) return;
      r.nm.style.letterSpacing = "0px";
      if (finaleInkWidth(r.nm) <= r.avail + 1) return;
      var size = parseFloat(getComputedStyle(r.nm).fontSize) || 8.5, guard = 0;
      while (size > 7.5 && finaleInkWidth(r.nm) > r.avail + 1 && guard++ < 4) { size -= 0.5; r.nm.style.fontSize = size + "px"; }
      if (finaleInkWidth(r.nm) > r.avail + 1) r.nm.classList.add("wrapped");
    });
    /* the money's room is ruled differently from the name's: the
       name pill is an inline block that may spill into the desk's
       padding and is bounded only by the trapezoid clip, but the
       money is a block child — its plaque fills the desk's content
       box, so the flap must fit that box less the plaque's own
       12px of padding: clientWidth - 16 - 12, no taper. */
    var moneys = Array.prototype.slice.call(wrap.querySelectorAll(".podium .pmoney"));
    var mrows = moneys.map(function (pm) {
      pm.style.fontSize = "";
      var desk = pm.closest(".desk");
      return { pm: pm, avail: desk ? desk.clientWidth - 28 : 0, cur: parseFloat(getComputedStyle(pm).fontSize) || 0, ink: 0 };
    });
    var mtarget = null;
    mrows.forEach(function (r) {
      r.ink = raceMoneyInk(r.pm);
      if (r.avail && r.ink > r.avail && r.cur) { var need = Math.floor(r.cur * (r.avail / r.ink) * 2) / 2; if (mtarget == null || need < mtarget) mtarget = need; }
    });
    if (mtarget != null) mrows.forEach(function (r) {
      var size = Math.max(10.5, Math.min(r.cur, mtarget));
      if (size < r.cur - 0.24) r.pm.style.fontSize = size + "px";
    });
    mrows.forEach(function (r) {
      if (!r.avail) return;
      var size = parseFloat(getComputedStyle(r.pm).fontSize) || 10.5, guard = 0;
      while (size > 10.5 && raceMoneyInk(r.pm) > r.avail + 1 && guard++ < 6) { size -= 0.5; r.pm.style.fontSize = size + "px"; }
    });
  }

  /* ---------- Pass 6 (visual-fix programme): the stage's fit pass ----
     stage() composes every question and reveal, and the resting
     composition of the bank's longest questions stands taller than
     the stage — answers and the committing controls below the fold
     at rest (audit #13/#16/#32/#14). fitStage measures the real
     overflow and steps the fit classes (stratum 12's Pass 6 block)
     to the SHALLOWEST step that brings the whole composition into
     the stage. Ordinary content never overflows, so the approved
     spacing stands untouched for the whole bank bar its longest
     tail. The classes are cumulative: fit2 wears fit1's trims too. */
  function fitStage() {
    var scr = $("scr-game"), st = $("stage");
    if (!scr || !st) return;
    scr.classList.remove("fit1", "fit2", "fit3");
    if (!st.clientHeight || st.scrollHeight <= st.clientHeight + 1) return;
    var steps = ["fit1", "fit2", "fit3"];
    for (var i = 0; i < steps.length; i++) {
      scr.classList.add(steps[i]);
      if (st.scrollHeight <= st.clientHeight + 1) return;
    }
  }
  /* The fit is measured at paint time, but the self-hosted faces
     land a beat later and reflow the text taller — the first
     measurement can swear a long composition fits when it only
     fits in the fallback face. When the faces arrive, measure
     again and step to where the settled type actually lives. */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitStage(); });

  /* ---------- seats (the podium row) ---------- */
  function seatsVisible(v) { var g = $("scr-game"); if (g) g.classList.toggle("noseats", !v); }
  function renderSeats() {
    var top = $("seatsTop"), bot = $("seatsBottom");
    top.innerHTML = ""; bot.innerHTML = "";
    if (!G) return;
    var bestScore = Math.max.apply(null, G.players.map(function (x) { return x.score; }));
    G.players.forEach(function (p, i) {
      var shown = money(Math.round(dispScore[i] != null ? dispScore[i] : p.score));
      writtenScore[i] = shown;
      var s = el('<div class="seat pod' + i + (p.house != null ? " house" : "") + threatClass(p.streak || 0) + '" data-seat="' + i + '">' +
        '<div class="seat-ava">' + medallionSVG(p.name, i) + "</div>" +
        '<div class="desk"><span class="seat-name">' + esc(p.name) + (G.guest && p.name === G.guest ? ' <span class="guest-tag">GUEST</span>' : '') + '</span>' +
        '<span class="seat-status"></span>' +
        '<span class="seat-score">' + shown + '</span>' +
        '<span class="tag">' + tagsFor(i) + "</span>" + houseGuessHTML(p, i) + humanGuessHTML(p, i) + deskBetsHTML(p, i) + deskStackHTML(p, i) + deskPicksHTML(p, i) + fortuneHTML() + "</div></div>");
      /* New programme pass 1: during the Decider, a seat that is not
         playing steps back — dimmed out of the light while the tied
         leaders settle it (the winner is crowned, the class lifts) */
      if (G.decider && G.decider.winner == null && G.decider.eligible.indexOf(i) < 0) s.classList.add("spectator");
      if (G.cur && G.cur.kind === "num" && G.phase === "question" && G.cur.guessTurn === i) s.classList.add("entering");
      if (p.score === bestScore && bestScore > 0) s.classList.add("lead");
      if (G.cur && G.cur.marks && G.cur.marks[i]) s.classList.add("gotit");
      if (G.phase === "reveal" && tableFx) decorateSeat(s, tableFx.seats[i]);
      s.addEventListener("click", function () { onSeatTap(i); });
      s.querySelectorAll("[data-pick]").forEach(function (pb) {
        pb.addEventListener("click", function (e) {
          e.stopPropagation();
          var parts = pb.getAttribute("data-pick").split("|");
          deskPick(parseInt(parts[0], 10), parseInt(parts[1], 10));
        });
      });
      bot.appendChild(s);
      /* Visual stage 4: a rebuilt seat paints its pile at the
         displayed value, so a mid-chase re-render (a vote tap, the
         reveal itself) never snaps the stacks — the tick loop
         keeps growing them from exactly here */
      paintFortune(s, fortuneDisp[i] != null ? fortuneDisp[i] : p.score,
        Math.max.apply(null, G.players.map(function (x, j) { return fortuneDisp[j] != null ? fortuneDisp[j] : x.score; })),
        p.score === bestScore && bestScore > 0);
    });
    paintDeskHead();
    fitDeskText(bot);
    updateLaurel("table");
    fitStage();
  }
  /* Design pass 1 — the Long Shot: in the Big Finish a player's
     chip cap is 3 plus one per full $1,000 they trail the leader,
     never more than 5. It derives from the scores entering the
     question only; nothing about it is persisted. */
  function longShotCap(players, i) {
    if (!players || !players[i]) return GH_RULES.BASE_BET_CAP;
    return GH_RULES.betCap(players.map(function (p) { return p.score; }), i);
  }
  function tableBetCap(i) { return G ? longShotCap(G.players, i) : 3; }
  function betLabel(chips) { return chips + (chips === 1 ? " CHIP" : " CHIPS") + " · " + money(chips * 100); }
  /* Gameplay-visuals pass G3 — the Bet Projector: while Big Finish
     bets are placed, the chips preview the standings they create.
     projStandings is the one pure computation both the extraction
     tests and the table strip consult: given [{score, bet}] it
     returns the seats in projected order — projected score (score
     + bet x $100) descending, ties ordered by the CURRENT standings
     (score descending, then seat) so the strip never shuffles
     equals. Ranks are competition ranks (1 + the seats strictly
     ahead) on BOTH sides, so a projected tie shares its rank and
     the movement marker (current rank - projected rank) can never
     inflate: level is level. Presentation only — settlement never
     reads a word of this. */
  function projStandings(list) {
    var curRank = list.map(function (e) {
      return 1 + list.filter(function (o) { return o.score > e.score; }).length;
    });
    var proj = list.map(function (e) { return e.score + (e.bet || 1) * 100; });
    var projRank = proj.map(function (v) {
      return 1 + proj.filter(function (o) { return o > v; }).length;
    });
    var order = list.map(function (_, i) { return i; }).sort(function (a, b) {
      return (proj[b] - proj[a]) || (list[b].score - list[a].score) || (a - b);
    });
    return order.map(function (i) {
      return { seat: i, proj: proj[i], rank: projRank[i], move: curRank[i] - projRank[i] };
    });
  }
  /* the pad's personal projection: my chips against the standings
     as the snapshot reports them — my own bet exact, everyone else
     standing pat (their bets are secret until the reveal, and the
     line's grammar says exactly what it assumes: where *I* land
     IF I BANK). A level finish reads JOINT, never a fake place. */
  function jpProjLine(myScore, otherScores, chips) {
    var proj = myScore + chips * 100;
    var place = 1 + otherScores.filter(function (s) { return s > proj; }).length;
    var joint = otherScores.some(function (s) { return s === proj; });
    var ord = ["1ST", "2ND", "3RD", "4TH"][place - 1] || (place + "TH");
    return chips + (chips === 1 ? " CHIP" : " CHIPS") + " → " + money(proj) + " · " +
      (joint ? "JOINT " : "") + ord + " IF YOU BANK";
  }
  /* Hot Streaks: the desk tag's streak segment — warm amber, deeper
     (and lit) at 5+. It is the LOWEST-priority segment on the line:
     in Round 3 the bet segment always precedes it, and the Long
     Shot line keeps its own grammar with the streak riding last. */
  function streakSegHTML(n) {
    if (!(n >= 3)) return "";
    return '<span class="streakseg' + (n >= 5 ? " hot" : "") + '">STREAK ×' + n + "</span>";
  }
  /* Gameplay-visuals pass G8 — Threat Displays: the streak made
     ambient. The tag PRINTS the run from 3; this maps the same
     settled streak onto the seat itself — kindling at 2 (one bank
     from the bonus), ember at 3–4 (the bonus is live), full ember
     at 5+ (the tag's own hot tier) — so a hot seat reads across
     the room without anyone reading a word. One mapping, three
     surfaces: the table desks (renderSeats), the online host
     desks (ogRenderSeats) and the pad's standings rows
     (jpStandRows). It is a pure function of the settled streak,
     repainted wherever those surfaces repaint, so it is born at
     the settlement that extends the run and dies at the one that
     breaks it — no state of its own, nothing extra revealed. */
  function threatClass(n) {
    if (n >= 5) return " ember emberfull";
    if (n >= 3) return " ember";
    if (n === 2) return " kindling";
    return "";
  }
  function tagsFor(i) {
    var p = G.players[i], t = [];
    var seg = streakSegHTML(p.streak || 0);
    /* House Players (pass 5): a house seat wears its allegiance
       first on the tag line — a small brass HOUSE segment ahead of
       the same cut/bet/streak grammar every seat carries. The
       house tiers in style.css squeeze this longer line a step
       further in the tight layouts, the portrait fix's own grammar */
    var houseSeg = p.house != null ? '<span class="houseseg">HOUSE</span>' : "";
    if (G.round === 3 && ((G.phase === "bet" && tableBetCap(i) > 3) || p.bet > 3)) {
      /* Desk-tag fit pass (2026-11-15): this is the longest line
         a desk ever prints, and in portrait it overran the desk —
         the .lsl span lets the portrait stylesheet step this one
         line down a size (see the fit block in style.css). */
      return '<span class="lsl">' + (houseSeg ? houseSeg + " · " : "") + "LONG SHOT · BET " + p.bet + (p.bet === 1 ? " CHIP" : " CHIPS") + (seg ? " · " + seg : "") + "</span>";
    }
    if (houseSeg) t.push(houseSeg);
    /* Pass N2: a pocket holding two says so on the tag; one is
       the plain CUT TWO the tag has always worn.
       Repairs pass (2026-11-12): in round 3 the bet is the
       tag's story and the cut steps off it — the long-shot
       line above already reads exactly that way. The cut's
       state still rides the tools row and the pads; what the
       desk gives back is a round-3 tag short enough to print
       at a size a room can read (see the repairs block in
       style.css, desk tags). */
    /* Review Pass 6 (2026-11-14): while the MCQ/survey question
       stage is up, the tools row at its foot already carries a
       CUT TWO button per player — holder, count and all — so an
       in-hand cut steps off the desk tag (the round-3 precedent
       above, extended). CUT SPENT stays on the tag in every
       phase: the button's small print never says it, and the
       spender's flash moment is read off this tag. */
    var toolsUp = G.phase === "question" && G.cur && (G.cur.kind === "mcq" || G.cur.kind === "survey");
    if (G.round !== 3) {
      if (!toolsUp) t.push(p.cut >= 2 ? "CUT TWO ×2" : p.cut > 0 ? "CUT TWO" : "CUT SPENT");
      else if (p.cut <= 0) t.push("CUT SPENT");
    }
    if (G.round === 3) t.push("BET " + p.bet + (p.bet === 1 ? " CHIP" : " CHIPS"));
    if (seg) t.push(seg);
    return t.join(" · ");
  }
  /* Designer's pass P11 (2026-11-11): the bet steppers live on
     the desks now. In the table game's bet phase each desk grows
     its own − / amount / + row (a house desk shows its policy bet
     with no steppers — the house is never tapped for), and the
     tag line keeps its full grammar above it. The buttons carry
     the same data-bet address they always did; one delegated
     listener on the seats row (registered beside betBeat) works
     them, so the seats' constant rebuilding can't orphan them. */
  function deskBetsHTML(p, i) {
    if (!G || G.phase !== "bet" || typeof ghMode === "undefined" || ghMode !== "table") return "";
    if (p.house != null) {
      return '<div class="desk-bets house"><span class="house-bet">HOUSE BET</span>' +
        '<span class="bet-amt" id="betAmt' + i + '">' + betLabel(p.bet) + "</span></div>";
    }
    return '<div class="desk-bets"><button class="chip bet-step" data-bet="' + i + '|-1">− 1</button>' +
      '<span class="bet-amt" id="betAmt' + i + '">' + betLabel(p.bet) + "</span>" +
      '<button class="chip bet-step" data-bet="' + i + '|1">+ 1</button></div>';
  }
  /* Research pass 5 (Jimmy's word — more animation, a show that
     is FUN to look at): in the Big Finish the stake stops being
     a number and becomes a pile. Each desk carries a stack of
     gold chips, one disc per chip ridden, from the bet beat
     through the reveal — so the held breath is spent looking at
     what is actually on the table, and a raise is a chip landing
     on the pile (the pop rides the bet phase only, so a lock-in
     repaint mid-question cannot make the pile twitch). Table
     only: the desks are the table game's furniture. */
  function deskStackHTML(p, i) {
    if (!G || typeof ghMode === "undefined" || ghMode !== "table") return "";
    if (G.round !== 3 || G.decider) return "";
    if (G.phase !== "bet" && G.phase !== "spin" && G.phase !== "question" && G.phase !== "reveal") return "";
    var n = Math.max(0, Math.min(5, p.bet || 0));
    if (!n) return "";
    var chips = "";
    for (var k = 0; k < n; k++) chips += '<span class="stk"></span>';
    return '<div class="chip-stack' + (G.phase === "bet" ? " growing" : "") + '" data-stack="' + i + '" aria-hidden="true">' + chips + "</div>";
  }
  /* The reveal's settlement, played: a losing seat's stack
     leaves its desk and lands on the first banker's pile — or
     flies to the pot vessel when nobody banked. A transient
     fixed clone in the cut banner's idiom (measured geometry,
     like Sterling's point): no layout box moves, the real
     stack simply steps aside while its double travels. */
  function flyBetStacks(winners) {
    var stage = $("stage"); if (!stage) return;
    var target = null;
    if (winners && winners.length) {
      target = document.querySelector('.seat[data-seat="' + winners[0] + '"] .chip-stack') ||
        document.querySelector('.seat[data-seat="' + winners[0] + '"]');
    }
    if (!target) target = stage.querySelector(".pot-vessel");
    if (!target) return;
    var tr = target.getBoundingClientRect();
    if (!tr.width) return;
    document.querySelectorAll(".chip-stack").forEach(function (st) {
      var seat = +st.getAttribute("data-stack");
      if (winners && winners.indexOf(seat) >= 0) return;
      var r = st.getBoundingClientRect();
      if (!r.width) return;
      var fly = st.cloneNode(true);
      fly.className = "chip-stack stack-fly";
      fly.removeAttribute("data-stack");
      fly.style.left = r.left + "px"; fly.style.top = r.top + "px";
      fly.style.width = r.width + "px"; fly.style.height = r.height + "px";
      document.body.appendChild(fly);
      st.classList.add("stack-gone");
      var dx = (tr.left + tr.width / 2) - (r.left + r.width / 2);
      var dy = (tr.top + tr.height / 2) - (r.top + r.height / 2);
      requestAnimationFrame(function () {
        fly.style.transform = "translate(" + dx + "px," + dy + "px) scale(.55) rotate(" + (dx > 0 ? 7 : -7) + "deg)";
        fly.style.opacity = "0.12";
      });
      setTimeout(function () { if (fly.isConnected) fly.remove(); }, 950);
    });
  }
  /* P11: the projector strip is the desks' shared header — it
     lives in #deskHead, between the stage and the seats, filled
     for the table bet phase and emptied for everything else.
     renderSeats runs on every beat, so the header follows the
     phase exactly, and a stepper tap's re-render repaints the
     strip in its new order (the G3 promise, kept). */
  function paintDeskHead() {
    var dh = $("deskHead");
    if (!dh) return;
    if (G && G.phase === "bet" && typeof ghMode !== "undefined" && ghMode === "table") {
      dh.innerHTML = '<div class="proj-wrap"><div class="proj-label">IF THEY BANK</div><div class="proj-strip" id="projStrip"></div></div>';
      paintProjector();
    } else if (dh.innerHTML) {
      dh.innerHTML = "";
    }
  }
  /* House Players (pass 5): the lock order becomes a race on one
     clock. Every marked seat carries a lock-in TIME — a host tap's
     time is the question's burned elapsed plus the seconds this
     mark screen has been open (with a per-tap sequence whisker, so
     two taps in the same instant still order as tapped); a house
     seat's time is its simulated lock-in, drawn on the same scale
     at question open. syncLockOrder keeps cur.lockOrder as the
     marked seats sorted by those times, and quickDrawWinner reads
     the order exactly as it always has. For a table of humans the
     times increase tap by tap, so the sorted order IS the tap
     order Design pass 3 defined — marking appends, unmarking
     withdraws, a re-mark queues behind what stayed marked. */
  function syncLockOrder() {
    var c = G.cur; if (!c) return;
    var lt = c.lockTimes || {};
    c.lockOrder = Object.keys(c.marks || {}).map(Number).sort(function (a, b) {
      var ta = lt[a] != null ? lt[a] : 1e9 + a, tb = lt[b] != null ? lt[b] : 1e9 + b;
      return (ta - tb) || (a - b);
    });
  }
  function onSeatTap(i) {
    if (!G || !G.cur || G.phase !== "vote") return;
    /* THE BLUFF's mark screen assigns picks, not marks — its own
       grammar, behind the same seat taps */
    if (G.cur.kind === "bluff") { bluffSeatTap(i); return; }
    /* the Decider's mark screen is for the tied leaders only — a
       spectator's seat is stepped back and takes no marks */
    if (G.decider && G.decider.eligible.indexOf(i) < 0) return;
    /* House Players (pass 5): on an option question a house seat's
       mark was settled by its own roll before this screen opened —
       the host never taps for them. On a closest-number question
       the tap IS the closest call, and house seats take it like
       any seat — their number is printed on the desk to be read. */
    if (G.players[i].house != null && G.cur.kind !== "num") return;
    if (!Array.isArray(G.cur.lockOrder)) G.cur.lockOrder = [];
    if (!G.cur.lockTimes) G.cur.lockTimes = {};
    if (G.cur.marks[i]) {
      delete G.cur.marks[i];
      delete G.cur.lockTimes[i];
    } else {
      G.cur.marks[i] = 1;
      G.cur.lockSeq = (G.cur.lockSeq || 0) + 1;
      var stamp = G.cur.elapsed + (G.cur.voteAt ? (Date.now() - G.cur.voteAt) / 1000 : 0) + G.cur.lockSeq * 0.000001;
      /* Audit A1: a resumed question's earlier locks were stamped
         on the pre-refresh timeline — curFromSave restarts elapsed
         and voteAt at zero, so a naive fresh stamp would undercut
         them and steal the quick-draw (and lie to the photo-finish
         margins and the report card's fastest hand, which read the
         same stamps). A new lock can never precede a lock already
         on the question: floor the stamp a whisker above the
         latest one standing. On a never-resumed question the fresh
         stamp already clears every standing one, so the live path
         is unchanged — only the dead refresh interval is lost
         from the margins, which is the honest loss: the mark
         screen was closed, nobody could lock. */
      var prevMax = 0, ltKeys = Object.keys(G.cur.lockTimes);
      for (var li = 0; li < ltKeys.length; li++) {
        var lv = G.cur.lockTimes[ltKeys[li]];
        if (typeof lv === "number" && lv > prevMax) prevMax = lv;
      }
      if (prevMax > 0 && stamp <= prevMax) stamp = prevMax + G.cur.lockSeq * 0.000001;
      G.cur.lockTimes[i] = stamp;
    }
    syncLockOrder();
    renderSeats();
    paintVoteChips();
    saveTableShow();
  }

  /* ---------- clock ---------- */
  var clock = { left: 0, total: 0, running: false, onEnd: null };
  function startClock(seconds, onEnd) {
    clock.left = seconds; clock.total = seconds; clock.running = true; clock.onEnd = onEnd;
    Snd._lw = -1;
    drawClock();
  }
  function stopClock() { clock.running = false; var d = $("dangerFx"); if (d) d.classList.remove("on"); var sg = $("scr-game"); if (sg) sg.classList.remove("hurry"); }
  var lastT = 0;
  function loop(t) {
    var dt = Math.min((t - lastT) / 1000 || 0, 0.1); lastT = t;
    if (clock.running && G && G.cur) {
      clock.left -= dt; G.cur.elapsed += dt;
      if (clock.left <= 0) { clock.left = 0; clock.running = false; drawClock(); if (clock.onEnd) clock.onEnd(); }
      else drawClock();
    }
    if (!pageHidden) { stepFortune(dt); drawValue(); drawMelt(); drawClockLight(dt); stepLeaves(dt); stepMotes(dt); stepCoins(dt); stepJpCoins(dt); stepSterling(t); }
    requestAnimationFrame(loop);
  }
  function drawClock() {
    var num = $("timerNum"), ring = $("timerProg");
    if (!num || !ring) return;
    var C = 2 * Math.PI * 30;
    var frac = clock.total ? clock.left / clock.total : 0;
    ring.style.strokeDashoffset = String(C * (1 - frac));
    num.textContent = String(Math.ceil(clock.left));
    /* Pass N2 — Calm Table: the whole hurry layer reads one
       gate. Under a calm table none of it ever raises — the
       ring's danger state, the footlights' pulse (and, riding
       .hurry in the CSS, the audience's hush) and the vignette
       all stand down — while the clock above keeps ending the
       question exactly on time. Calm is a manner, not a mercy. */
    var calm = calmNow();
    $("timerSvg").classList.toggle("low", !calm && clock.left <= 5.05);
    /* G7: the footlights' hurry rides the danger threshold's own
       condition — on the online host the shared clock's running flag
       is never raised, so an answer-phase room counts as running */
    var sg7 = $("scr-game");
    if (sg7) sg7.classList.toggle("hurry", !calm && clock.left <= 5.05 && clock.left > 0 && (clock.running || (OG && OG.phase === "answer")));
    var dfx = $("dangerFx");
    if (dfx) dfx.classList.toggle("on", !calm && clock.running && clock.left <= 5.05 && clock.left > 0);
    /* Graphics Pass 2: the clock's final three seconds hold the
       room's breath, on the same Calm Table gate as the hurry */
    if (clock.running && !calm && clock.left <= 3.05 && clock.left > 0 && plotState === "question") setPlot("breath");
    if (clock.running) {
      var w = Math.ceil(clock.left);
      if (w !== Snd._lw) { Snd._lw = w; if (w <= 10 && w >= 1) Snd.play("tick"); }
    }
  }
  function timerHTML() {
    var C = (2 * Math.PI * 30).toFixed(1);
    return '<div class="timer-wrap"><svg id="timerSvg" class="timer-ring" width="76" height="76" viewBox="0 0 76 76">' +
      '<defs><linearGradient id="timerGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6EBCB"/><stop offset=".55" stop-color="#E9CD8A"/><stop offset="1" stop-color="#C9A962"/></linearGradient></defs>' +
      '<circle class="hair" cx="38" cy="38" r="34.5" fill="none"></circle>' +
      '<circle class="track" cx="38" cy="38" r="30" fill="none" stroke-width="5"></circle>' +
      '<circle id="timerProg" class="prog" cx="38" cy="38" r="30" fill="none" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="0"></circle>' +
      '<text id="timerNum" class="timer-num" x="38" y="44" transform="rotate(90 38 38)">20</text></svg></div>';
  }

  /* ---------- stage ---------- */
  /* every stage repaint is a curtain: coins still in the air from
     the last card come down with it (pass 7) — flights start only
     after their own reveal has painted, so this never eats one */
  function stage(html) { clearCoins(); var st = $("stage"); st.innerHTML = '<div class="stage-inner enter">' + html + "</div>"; st.scrollTop = 0; paintPot(); flapSweep(); fitStage(); fitFinaleText(); fitRaceText(); raceRefitLater(); fitToolNames(); }
  /* F11: the race's entrance grows into its geometry — over the
     first ~2s the desks and the flap ink widen by a few percent
     as the composition settles, so a fit measured at compose
     time lands a step short (the money read 57px on its way to
     65). One deferred re-fit, guarded to the wrap that was
     composed, closes the gap; if the show has moved on, the
     guard lets it go. */
  function raceRefitLater() {
    var rw = document.querySelector(".race-wrap");
    if (!rw) return;
    setTimeout(function () { if (rw.isConnected) fitRaceText(); }, 2000);
  }
  /* Graphics Pass 1 — THE CURTAIN: one element, three postures.
     Closed BEHIND the front-of-curtain cards (round intros, the
     breaks, the finale); raised over the stage for one beat while
     it closes over a finished round or parts over a round's first
     question; open — panels bunched at the edges — while the show
     plays. The seq token keeps a stale timer from dropping the
     curtain's z-order after a newer posture has been set. */
  var curtainSeq = 0;
  function curtainSnapClosed() {
    var c = $("curtain"); if (!c) return; curtainSeq++;
    c.classList.add("snap"); c.dataset.state = "closed"; c.classList.add("behind");
    requestAnimationFrame(function () { requestAnimationFrame(function () { c.classList.remove("snap"); }); });
  }
  function curtainEnsureClosed() {
    var c = $("curtain"); if (!c) return;
    if (c.dataset.state !== "closed") curtainSnapClosed();
  }
  function curtainClose() {
    var c = $("curtain"); if (!c) return;
    if (c.dataset.state === "closed" && c.classList.contains("behind")) return;
    var my = ++curtainSeq;
    c.classList.remove("behind"); c.dataset.state = "closed";
    setTimeout(function () { if (curtainSeq === my) c.classList.add("behind"); }, 980);
  }
  function curtainPart() {
    var c = $("curtain"); if (!c) return;
    if (c.dataset.state === "open") return;
    var my = ++curtainSeq;
    c.classList.remove("behind"); c.dataset.state = "open";
    setTimeout(function () { if (curtainSeq === my) c.classList.add("behind"); }, 1020);
  }
  function standingsHTML() {
    var order = G.players.map(function (p, i) { return i; }).sort(function (a, b) { return G.players[b].score - G.players[a].score; });
    var ranks = {}; order.forEach(function (pi, pos) { ranks[pi] = pos; });
    var prev = G.lastStand;
    var disp = order.slice();
    if (disp.length > 1) { var t = disp[0]; disp[0] = disp[1]; disp[1] = t; } // 2nd, 1st, 3rd, 4th
    var pods = disp.map(function (pi) {
      var p = G.players[pi], pos = ranks[pi];
      var chips = "";
      if (prev) {
        var gain = p.score - prev.scores[pi];
        var rd = prev.ranks[pi] - pos;
        if (gain > 0) chips += '<span class="gain-chip">' + mplus(gain) + "</span>";
        if (rd > 0) chips += '<span class="delta up">▲ ' + rd + "</span>";
        else if (rd < 0) chips += '<span class="delta down">▼ ' + (-rd) + "</span>";
      }
      var badgeCls = pos === 0 ? "gold" : pos === 1 ? "silver" : pos === 2 ? "bronze" : "plain";
      return '<div class="podium pod' + pi + " big rank" + (pos + 1) + (pos === 0 ? " lit" : "") + '">' +
        '<span class="rank-badge ' + badgeCls + '">' + (pos + 1) + "</span>" + (pos === 0 ? laurelBadge() : "") + chips +
        medallionSVG(p.name, pi) +
        '<div class="desk"><div class="pname">' + esc(p.name) + '</div><div class="pmoney">' + flapSpan("stand" + pi, money(p.score)) + "</div></div></div>";
    }).join("");
    var leadName = G.players[order[0]].name, lastName = G.players[order[order.length - 1]].name;
    var line = order[0] === order[order.length - 1]
      ? "Dead level at the top. The kitchen is everybody's tonight."
      : esc(leadName) + " is cooking. " + esc(lastName) + " — the kitchen is still open.";
    G.lastStand = { scores: G.players.map(function (p) { return p.score; }), ranks: ranks };
    return '<div class="race-wrap"><div class="race-stage">' +
      '<div class="race-sterling"><div class="bubble bubble-stand">' + line + "</div>" + sterlingSVG("smirk") + "</div>" +
      '<div class="race-podiums">' +
      '<svg class="swap-arrows" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M28,34 Q40,4 54,10" fill="none" stroke="#35D461" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="3 2.6" opacity=".55"/>' +
      '<path d="M54,10 l-4.4,.4 M54,10 l-1.2,4.2" stroke="#35D461" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>' +
      '<path d="M58,8 Q70,32 82,28" fill="none" stroke="#FF6B5E" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="3 2.6" opacity=".45"/></svg>' +
      pods + "</div></div></div>";
  }
  function updateTop() {
    var labels = { 1: "ROUND 1 · THE WARM-UP", 2: "ROUND 2 · DOUBLE MONEY", 3: "ROUND 3 · THE BIG FINISH" };
    if (G && G.decider) {
      $("roundLabel").textContent = "★ THE DECIDER";
      $("qCounter").textContent = "WINNER TAKES THE CROWN";
      return;
    }
    $("roundLabel").textContent = labels[G.round] + (isHeadline(G.round, G.qInRound) ? " · ★ HEADLINE QUESTION" : "");
    var n = G.round === 1 ? G.qInRound + 1 : G.round === 2 ? R1_COUNT + G.qInRound + 1 : R1_COUNT + R2_COUNT + G.qInRound + 1;
    $("qCounter").textContent = "QUESTION " + Math.min(n, 15) + " OF 15";
  }
  function speedFrac(elapsed, total) { return Math.max(0, Math.min(1, 1 - elapsed / total)); }
  /* earned() is the shared melt (rules-core.js) at multiplier 1 —
     one melt, one rounding ($10), local and online alike since
     the finding #9 unification (2026-11-16). speedFrac is the
     un-elapsed fraction, so the melt's frac is its complement. */
  function earned(value, elapsed, total) { return GH_RULES.melt(value, 1, 1 - speedFrac(elapsed, total)); }

  /* ---------- screen wake lock (improvement 1) ----------
     A show must never be interrupted by the device deciding to
     sleep: the host screen going dark mid-question stops the whole
     party, and a pad in a player's hand is their controller. So
     while a show state exists — a table game (G), a host room (OG)
     or a joined pad (JP) — the screen stays awake; at the title
     and in the menus nothing holds a lock (a menu keeping a phone
     awake is a battery bug, not a feature). The desired state is
     DERIVED from the game's own state, at the lifecycle choke
     points only: startShow / ogJoinRoom / jpConnect sync on as
     their state is created; ogTeardown / jpTeardown and the table
     exits (btnLobby / btnQuit) sync off as it goes. The lock
     follows the game, never leads it. The API releases the
     sentinel itself when the page hides, so visibilitychange
     re-acquires while a show state still exists. Where the API is
     missing or a request refuses (older browsers, battery savers,
     insecure contexts) everything degrades silently: no UI, no
     error, no behaviour change. */
  var WakeLock = {
    want: false,
    sentinel: null,
    supported: function () {
      return typeof navigator !== "undefined" && !!navigator.wakeLock &&
        typeof navigator.wakeLock.request === "function";
    },
    sync: function () { this.set(!!G || !!OG || !!JP); },
    set: function (want) {
      this.want = !!want;
      if (this.want) this.acquire();
      else this.release();
    },
    acquire: function () {
      if (!this.want || this.sentinel || !this.supported()) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      var self = this, p = null;
      try { p = navigator.wakeLock.request("screen"); } catch (e) { return; }
      if (!p || typeof p.then !== "function") return;
      p.then(function (s) {
        if (!self.want) { /* the show ended while the request was in flight */
          if (s && typeof s.release === "function") { try { s.release(); } catch (e) {} }
          return;
        }
        self.sentinel = s || null;
        if (self.sentinel && typeof self.sentinel.addEventListener === "function") {
          try {
            self.sentinel.addEventListener("release", function () {
              if (self.sentinel === s) self.sentinel = null;
            });
          } catch (e) {}
        }
      }, function () { /* refused — silent by design */ });
    },
    release: function () {
      var s = this.sentinel;
      this.sentinel = null;
      if (s && typeof s.release === "function") { try { s.release(); } catch (e) {} }
    }
  };
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && WakeLock.want) WakeLock.acquire();
  });

  /* ---------- improvement 4: a table show survives a refresh ----------
     The whole show is reconstructible state: the players, the score
     sheet, the exact draw position (remaining pools + rng state + the
     seen list) and the question in flight. It is saved at every
     meaningful transition to gh_table_show {v:1}; on load, a valid
     unfinished save raises a brass chip on the title — RESUME rebuilds
     the show at the saved phase, DISCARD throws the save away. A show
     that finishes (or is ended) clears its save: a completed show
     never offers to resume. Sterling's exact last line is NOT part of
     the save — each phase re-speaks its own line on resume. */
  var TABLE_SAVE_KEY = "gh_table_show";
  function saveCurForSave(c) {
    if (!c) return null;
    var o = {
      kind: c.kind, cat: c.cat, diff: c.diff, value: c.value, clockTotal: c.clockTotal,
      opts: c.opts || null, marks: c.marks || {}, resolved: !!c.resolved, cutUsed: !!c.cutUsed,
      /* G6: the committed cut pair rides the save — a resumed
         question previews and spends the pair it was dealt, and a
         holding finger after a refresh sees the truth */
      cutPair: c.cutPair ? c.cutPair.slice() : null,
      cutBy: c.cutBy ? Object.assign({}, c.cutBy) : {},
      /* Design pass 3: the GOT IT tap order is the table's quick-draw
         record — it must survive a host refresh or the winner could
         change across a resume. */
      lockOrder: (c.lockOrder || []).slice(),
      /* House Players (pass 5): the question's house record — each
         house seat's roll (ok/lock/guess/cut state), the lock-in
         times and the tap sequence — rides the save so a resumed
         question keeps the very rolls it was dealt, never re-rolls */
      house: c.house || null,
      lockTimes: c.lockTimes || null,
      lockSeq: c.lockSeq || 0,
      /* Review Pass 8 (2026-11-14): the desk picks ARE the answer
         record now — they ride the save beside the lock times, and
         picksLive marks a question dealt under the no-host flow
         (a pre-pass save in its vote beat keeps the old mark
         screen; a live one settles from its picks) */
      picks: c.picks ? JSON.parse(JSON.stringify(c.picks)) : null,
      bluffPicks: c.bluffPicks ? Object.assign({}, c.bluffPicks) : null,
      picksLive: !!c.picksLive,
      guesses: c.guesses ? Object.assign({}, c.guesses) : null,
      betRound: !!c.betRound, bankValue: c.bankValue || 0,
      /* Research pass 1: the dealt band rides the save — a
         resumed question reprints the band it was dealt as,
         which calibration may have moved from the authored tag */
      dealtBand: (c.dealtBand === 1 || c.dealtBand === 2 || c.dealtBand === 3) ? c.dealtBand : null,
      special: !!c.special, intro: c.intro || null,
      /* New programme pass 1: a decider question must repaint as a
         decider after a refresh (fx, stage, continue-routing) */
      decider: !!c.decider,
      /* Hot Streaks (New programme pass 3): the settled streak
         record — per-seat count + bonus paid, and the reveal's one
         named moment. A resumed reveal repaints from THESE, never
         by re-running the settlement, so the bonus can't re-pay. */
      streakFx: c.streakFx || null,
      streakMoment: c.streakMoment || null,
      /* Dynamics pass D1: the question's feed record — the amount
         it fed the pot and the beat it earned. A resumed reveal
         repaints from these, never by re-running the feed, so the
         pot can't be fed twice for one question */
      potFed: c.potFed || 0,
      potMoment: c.potMoment || null,
      /* Pass 5: the question's trap record — the wrong answer
         two or more seats fell for together, settled at the
         commit, so a resumed reveal re-speaks the trap line */
      trapMoment: c.trapMoment || null,
      /* Pass 12 (visual fix programme): THE BLUFF's dealt and
         settled records ride the save with the rest. They were
         the serializer's blind spot: a refresh after the deal
         resumed at the invent stage with the dealt answers
         orphaned, and a refresh at the reveal lost bluffFool —
         the credits (recomputed from bluffPicks) said "fooled
         2 players" while Sterling, reading the settled map,
         said "fooled nobody". The dealt fakes and the settled
         fool purse are records of fact like streakFx and potFed:
         a resumed stage repaints from them, never by re-dealing
         or re-settling. */
      bluffDealt: !!c.bluffDealt,
      bluffFakes: c.bluffFakes ? Object.assign({}, c.bluffFakes) : null,
      bluffFool: c.bluffFool ? Object.assign({}, c.bluffFool) : null
    };
    /* bank questions rebuild from their id; the nightly special is a
       synthetic question and travels whole */
    if (c.q && c.q.id != null) o.qid = c.q.id; else o.q = c.q || null;
    return o;
  }
  function curFromSave(o) {
    if (!o) return null;
    var q = o.qid != null ? BANK[o.qid] : o.q;
    if (!q) return null;
    return {
      q: q, kind: o.kind, cat: o.cat, diff: o.diff, value: o.value,
      elapsed: 0, clockTotal: o.clockTotal,
      opts: o.opts ? o.opts.map(function (oo) { var n = Object.assign({}, oo); delete n.gone; delete n.cut; return n; }) : null, marks: o.marks || {}, resolved: !!o.resolved, cutUsed: !!o.cutUsed, cutBy: (o.cutBy && typeof o.cutBy === "object") ? Object.assign({}, o.cutBy) : {},
      /* G6: saves written before the commitment existed carry no
         pair — null here, and the first preview or spend commits
         one from the untouched wrong answers (commitCutPair) */
      cutPair: Array.isArray(o.cutPair) ? o.cutPair.slice() : null,
      /* older saves predate the quick-draw record: fall back to the
         numeric order of the seats already marked — deterministic */
      lockOrder: Array.isArray(o.lockOrder) ? o.lockOrder.slice()
        : Object.keys(o.marks || {}).map(Number).sort(function (a, b) { return a - b; }),
      /* House Players (pass 5): saves written before the house
         existed carry none of this — the question simply has no
         house record and plays as it always did */
      house: o.house || null,
      lockTimes: o.lockTimes || {},
      lockSeq: o.lockSeq || 0,
      picks: (o.picks && typeof o.picks === "object") ? o.picks : null,
      bluffPicks: (o.bluffPicks && typeof o.bluffPicks === "object") ? o.bluffPicks : null,
      picksLive: !!o.picksLive,
      /* Pass 8, the Audit A1 discipline for desk picks: a restored
         pick was stamped on the pre-refresh timeline and the clock
         restarts at zero, so a fresh pick could undercut it and
         steal the quick-draw. The floor remembers the latest
         restored stamp; deskPick floors new stamps a whisker
         above it (in-memory only — each restore re-derives it). */
      pickFloor: (function () {
        var mx = 0, pk = (o.picks && typeof o.picks === "object") ? o.picks : null;
        if (pk) Object.keys(pk).forEach(function (k) { if (pk[k] && typeof pk[k].at === "number" && pk[k].at > mx) mx = pk[k].at; });
        return mx;
      })(),
      pickSeq: 0,
      guesses: (o.guesses && typeof o.guesses === "object") ? o.guesses : null,
      voteAt: null,
      betRound: !!o.betRound, bankValue: o.bankValue || 0, headline: false, golden: false,
      /* Research pass 1: the dealt band, restored — a save from
         before the ledger carries none and the tag falls back
         to the authored band, as it always did */
      dealtBand: (o.dealtBand === 1 || o.dealtBand === 2 || o.dealtBand === 3) ? o.dealtBand : null,
      special: !!o.special, intro: o.intro || null, decider: !!o.decider,
      /* saves written before Hot Streaks carry neither field; the
         reveal simply repaints without streak grammar */
      streakFx: o.streakFx || null, streakMoment: o.streakMoment || null,
      /* saves written before the Table Pot carry neither field;
         the reveal repaints without a feed record */
      potFed: o.potFed || 0, potMoment: o.potMoment || null,
      trapMoment: (o.trapMoment && typeof o.trapMoment.answer === "string" && Array.isArray(o.trapMoment.names)) ? o.trapMoment : null, /* Pass 5 */
      /* Pass 12: saves written before the bluff records rode
         carry none of the three — an undealt bluff resumes at
         its invent stage exactly as it always did, and a reveal
         from such a save repaints without the fool purse (the
         one legacy case the audit caught contradicting itself) */
      bluffDealt: !!o.bluffDealt,
      bluffFakes: (o.bluffFakes && typeof o.bluffFakes === "object") ? Object.assign({}, o.bluffFakes) : null,
      bluffFool: (o.bluffFool && typeof o.bluffFool === "object") ? Object.assign({}, o.bluffFool) : null
    };
  }
  function saveTableShow() {
    if (!G || G.phase === "over") { return; }
    try {
      localStorage.setItem(TABLE_SAVE_KEY, JSON.stringify({
        v: 1, savedAt: Date.now(),
        players: G.players.map(function (p) {
          /* Hot Streaks: the run count rides the save — a refresh
             mid-run resumes the streak, never restarts it */
          /* House Players (pass 5): a house seat's profile index
             rides along — a resumed solo show restores the same
             cast members, brains included */
          return { name: p.name, color: p.color, score: p.score, cut: p.cut, bet: p.bet, streak: p.streak || 0, house: (p.house != null ? p.house : null) };
        }),
        round: G.round, qInRound: G.qInRound, showId: G.showId,
        bankedOnce: !!G.bankedOnce, bigLeadDone: !!G.bigLeadDone,
        /* the decider state rides the save: a refresh mid-decider
           resumes the same question, the same two names, and the
           same already-dealt decider questions (never re-dealt) */
        decider: G.decider ? {
          eligible: G.decider.eligible.slice(),
          usedIds: (G.decider.usedIds || []).slice(),
          dealt: G.decider.dealt || 0,
          winner: G.decider.winner != null ? G.decider.winner : null
        } : null,
        /* New programme pass 2: the facts ride the save — a refresh
           mid-break (or mid-anything) keeps the story the break
           will tell, exactly as recorded */
        facts: G.facts || null,
        /* Pass N1: the report tallies ride the save beside the
           facts — a resumed show keeps accumulating the same card,
           and its earliest-bank clock keeps its place */
        report: G.report || null,
        reportSeq: G.reportSeq || 0,
        /* The Golden Question (pass 4): the pick and its tease
           ride the save — a resume never re-rolls the pick, and
           the saved words are re-presented verbatim at the intro */
        golden: G.goldenSlot || null,
        goldTease: G.goldTease || null,
        roomQs: (G.roomQs || []).map(function (r) { return { fact: r.fact, subject: r.subject, round: r.round, shape: r.shape, used: !!r.used }; }),
        /* Pass N2: the show's House Rules ride the save beside
           the tease — a resumed show keeps the night it started
           (its questions were born under these rules, its seats
           dealt their counts under them), and Sterling's naming
           of them is re-presented verbatim at a resumed intro */
        rules: G.rules || null,
        rulesLine: G.rulesLine || null,
        /* House Players (pass 5): the solo flag and its drawn
           introduction line ride the save, like the golden pair */
        solo: !!G.solo,
        soloLine: G.soloLine || null,
        soloRivalLine: G.soloRivalLine || null,
        /* Dynamics pass D1: the pot rides the save exactly — a
           refresh mid-show restores the brass as it stood, and a
           resumed reveal (whose feed is already inside this
           figure) can never feed it a second time */
        pot: G.pot || 0,
        /* Pass 4 (road-to-9/10): the pot's claimants ride the
           save — a refresh between the last reveal and the
           crowning keeps the award with its bankers */
        potWinners: Array.isArray(G.potWinners) ? G.potWinners.slice() : null,
        /* Pass 5: the Tonight Ledger rides the save — a resumed
           show keeps Sterling's memory of the night so far */
        tonight: G.tonight ? JSON.parse(JSON.stringify(G.tonight)) : null,
        guest: G.guest || null,
        guestLine: G.guestLine || null,
        /* Pass 3: the declarations ride the save — a refresh at
           the break or during the Big Finish keeps every call */
        declared: {},             // LEGACY (Subtraction Pass II): written empty so the save shape never changes; nothing reads it
        /* Pass 4: the arc rides the save — a resumed show keeps
           its story (depths, heights, and beats already spoken) */
        arc: G.arc || null,
        /* Dynamics pass D2: the break's Second Wind record rides
           the save — the restored token is already in the seats
           above; this record is what lets a resumed break retell
           the grant (the card's row, Sterling's drawn words)
           instead of forgetting it happened */
        windBreak: G.windBreak ? { round: G.windBreak.round, seats: G.windBreak.seats.slice(), line: G.windBreak.line } : null,
        phase: G.phase, guess: G.guess, lastStand: G.lastStand,
        cur: saveCurForSave(G.cur),
        pools: pools, rngState: rngBox.a,
        seen: Object.keys(seen).map(Number),
        seenWhen: seenWhen, seenSeq: seenSeq,
        nightly: (nightlyState && nightlyState.key === G.showId) ? nightlyState.data : null
      }));
    } catch (e) {}
  }
  function clearTableSave() { try { localStorage.removeItem(TABLE_SAVE_KEY); } catch (e) {} }
  var TABLE_PHASES = ["coldopen", "intro", "intermission", "spin", "bet", "question", "vote-count", "vote", "reveal"];
  function validTableSave(sv) {
    if (!sv || sv.v !== 1) return false;
    if (!Array.isArray(sv.players) || sv.players.length < 2 || sv.players.length > 4) return false;
    for (var i = 0; i < sv.players.length; i++) {
      var p = sv.players[i];
      if (!p || typeof p.name !== "string" || typeof p.score !== "number" ||
          typeof p.cut !== "number" || typeof p.bet !== "number") return false;
    }
    if (!(sv.round >= 1 && sv.round <= 3) || !(sv.qInRound >= 0 && sv.qInRound <= 5)) return false;
    if (TABLE_PHASES.indexOf(sv.phase) < 0) return false;
    if (!sv.guess || typeof sv.guess !== "object") return false;
    if (!sv.pools || typeof sv.pools !== "object") return false;
    if (typeof sv.rngState !== "number" || typeof sv.showId !== "string") return false;
    if (["spin", "bet", "question", "vote-count", "vote", "reveal"].indexOf(sv.phase) >= 0 && !curFromSave(sv.cur)) return false;
    return true;
  }
  function loadTableSave() {
    var raw = null, sv = null;
    try { raw = localStorage.getItem(TABLE_SAVE_KEY); } catch (e) {}
    if (raw == null) return null;
    try { sv = JSON.parse(raw); } catch (e) { sv = null; }
    if (!sv || !validTableSave(sv)) { clearTableSave(); return null; } /* corrupt or foreign: discard silently */
    return sv;
  }
  function paintTableResume() {
    var chip = $("resumeChip"); if (!chip) return;
    var sv = loadTableSave();
    chip.classList.toggle("hidden", !sv);
    var card = document.querySelector(".setup-card");
    if (card) card.classList.toggle("has-resume", !!sv);
    if (sv) {
      var base = sv.round === 1 ? 0 : sv.round === 2 ? R1_COUNT : R1_COUNT + R2_COUNT;
      var n = Math.min(base + sv.qInRound + 1, 15);
      $("resumeDetail").textContent = "ROUND " + sv.round + " OF 3 · QUESTION " + n + " OF 15";
    }
  }
  function resumeTableShow() {
    var sv = loadTableSave();
    if (!sv) { paintTableResume(); return; }
    pools = sv.pools || {};
    rngBox.a = sv.rngState | 0;
    seen = {}; (sv.seen || []).forEach(function (id) { seen[id] = 1; });
    /* the freshness clock rides the same snapshot (Pass 10); a
       save from before it derives stamps from the seen list */
    seenWhen = sv.seenWhen || {}; (sv.seen || []).forEach(function (id) { if (seenWhen[id] == null) seenWhen[id] = 0; });
    if (typeof sv.seenSeq === "number" && sv.seenSeq > seenSeq) seenSeq = sv.seenSeq;
    nightlyState = { key: sv.showId, data: sv.nightly || null };
    G = {
      players: sv.players.map(function (p, i) {
        return {
          name: p.name, color: PCOLORS[i], score: p.score, cut: p.cut, bet: p.bet,
          /* a save written before Hot Streaks has no streak field */
          streak: (typeof p.streak === "number" && p.streak > 0) ? Math.floor(p.streak) : 0,
          /* House Players (pass 5): a saved profile index restores
             the house seat; anything malformed deals a guest */
          house: (Number.isInteger(p.house) && HOUSE_PROFILES[p.house]) ? p.house : null
        };
      }),
      round: sv.round, qInRound: sv.qInRound, showId: sv.showId,
      bankedOnce: !!sv.bankedOnce, bigLeadDone: !!sv.bigLeadDone,
      /* a save written before the Decider existed has no decider
         field at all; a malformed one is dropped, never trusted */
      decider: (sv.decider && Array.isArray(sv.decider.eligible) && sv.decider.eligible.length >= 2)
        ? {
          eligible: sv.decider.eligible.slice(),
          usedIds: Array.isArray(sv.decider.usedIds) ? sv.decider.usedIds.slice() : [],
          dealt: sv.decider.dealt | 0,
          winner: (typeof sv.decider.winner === "number") ? sv.decider.winner : null
        }
        : null,
      /* a save written before the Intermission existed has no
         facts field; the recorder simply starts empty */
      facts: factsFromSave(sv.facts),
      /* Pass N1: the report tallies restored as recorded; a save
         written before the card existed starts it blank */
      report: reportFromSave(sv.report, sv.players.length),
      reportSeq: (typeof sv.reportSeq === "number" && sv.reportSeq > 0) ? Math.floor(sv.reportSeq) : 0,
      /* Dynamics pass D1: the pot is restored exactly; a save
         written before the pot existed resumes an empty one */
      pot: (typeof sv.pot === "number" && sv.pot > 0) ? Math.floor(sv.pot) : 0,
      potWinners: Array.isArray(sv.potWinners) ? sv.potWinners.filter(function (n) { return Number.isInteger(n) && n >= 0 && n < sv.players.length; }) : null,
      /* Pass 5: the ledger restored as recorded; a save written
         before Sterling kept one resumes with none */
      tonight: tonightFromSave(sv.tonight),
      guest: typeof sv.guest === "string" ? sv.guest : null,
      guestLine: typeof sv.guestLine === "string" ? sv.guestLine : null,
      /* Pass 4: the arc restored as recorded; a save written
         before Sterling kept a story resumes with none */
      arc: (function () {
        var a = sv.arc;
        if (!a || typeof a !== "object") return null;
        var nums = function (v) { return Array.isArray(v) ? v.map(function (x) { return (typeof x === "number" && x > 0) ? Math.floor(x) : 0; }) : []; };
        var beats = function (v) {
          return Array.isArray(v) ? v.filter(function (q) {
            return q && (q.kind === "comeback" || q.kind === "collapse") && Number.isInteger(q.seat) && q.seat >= 0 && q.seat < sv.players.length;
          }).map(function (q) { return { kind: q.kind, seat: q.seat }; }) : [];
        };
        return { worst: nums(a.worst), best: nums(a.best), queue: beats(a.queue), spoken: beats(a.spoken) };
      })(),
      /* Dynamics pass D2: the break's Second Wind record is
         restored as recorded — the token itself already rides
         in the seats; a save written before Second Wind (or a
         malformed record) resumes with none */
      windBreak: (sv.windBreak && Array.isArray(sv.windBreak.seats) && typeof sv.windBreak.line === "string" && sv.windBreak.seats.length)
        ? { round: sv.windBreak.round | 0, seats: sv.windBreak.seats.filter(function (n) { return Number.isInteger(n) && n >= 0 && n < sv.players.length; }), line: sv.windBreak.line }
        : null,
      /* The Golden Question (pass 4): the pick is restored from
         the save, validated against the very list it was drawn
         from — a save written before the Golden existed (or a
         hand-edited one) deals an un-gilded show this time rather
         than inventing a double mid-show */
      goldenSlot: validGoldenSlot(sv.golden) ? sv.golden : null,
      goldTease: typeof sv.goldTease === "string" ? sv.goldTease : null,
      roomQs: roomQsFromSave(sv),
      /* Pass N2: the rules are restored as recorded; a save
         written before they existed resumes the plain game,
         which is the game that save was playing */
      rules: cleanRulesObj(sv.rules),
      rulesLine: typeof sv.rulesLine === "string" ? sv.rulesLine : null,
      /* House Players (pass 5): the solo arrangement is restored
         from the seats themselves (their profile indices are the
         fact; the flag and cast list are derived), and a missing
         introduction line is redrawn from the same pool */
      solo: !!sv.solo || sv.players.some(function (p) { return p.house != null; }),
      soloLine: typeof sv.soloLine === "string" ? sv.soloLine : null,
      soloRivalLine: typeof sv.soloRivalLine === "string" ? sv.soloRivalLine : null,
      /* Rematch Night: the series context needs no save field of
         its own — at the table it is a pure function of the cast,
         so it is rebuilt from the saved names, and the opening
         line recomposed below from the stored series (this show
         has not advanced it yet, so the composition is identical) */
      seriesCtx: seriesCtxFor(sv.players.map(function (p) { return p.name; })),
      seriesLine: null,
      phase: sv.phase, cur: curFromSave(sv.cur), guess: sv.guess, lastStand: sv.lastStand
    };
    G.seriesLine = composeSeriesOpening(liveSeriesFor(G.seriesCtx), G.seriesCtx);
    G.memoryLine = memoryLineFor(G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; }), G.showId);
    G.rivalryLine = rivalryLineFor(G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; }));
    G.seasonLine = seasonLineFor(G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; }));
    /* Pass 7: the guest rides the save; a save that kept the
       guest but lost their line redraws it from the same pool
       (the soloLine precedent, just below) */
    if (G.guest && !G.guestLine) G.guestLine = authoredLine("audition", { name: G.guest });
    /* House Players (pass 5): the cast list rides out of the
       restored seats (seat order is cast order), so a resumed solo
       show's rematch keeps the same two house players */
    G.houseCast = G.players.filter(function (p) { return p.house != null; }).map(function (p) { return p.house; });
    if (G.houseCast.length !== 2) G.houseCast = null;
    if (G.solo && !G.soloLine && G.players.length === 3)
      G.soloLine = authoredLine("house", { a: G.players[1].name, b: G.players[2].name });
    /* The House Rivalry: a save that kept the cast but lost the
       rivalry line recomposes it from the same book (this show
       has not advanced it yet, so the facts are identical) */
    if (G.solo && !G.soloRivalLine && G.houseCast) G.soloRivalLine = composeSoloRivalLine(G.houseCast);
    if (G.cur) G.cur.headline = isHeadline(G.round, G.qInRound); // Design pass 2: position-derived, never saved
    /* The Golden Question (pass 4): the flag is never saved on the
       question either — it is re-derived from the restored pick and
       the position, so a resumed golden question (even mid-reveal)
       wears its gilt, and no other question can borrow it */
    if (G.cur) G.cur.golden = !G.cur.decider && G.cur.kind !== "bluff" && isGoldenSlot(G.round, G.qInRound);
    tableFx = null;
    dispScore = G.players.map(function (p) { return p.score; });
    fortuneDisp = G.players.map(function (p) { return p.score; });
    writtenScore = [];
    lastShownValue = null;
    clearInterval(spinTimer); clearInterval(voteTimer); spinTimer = voteTimer = null;
    stopClock();
    showScreen("scr-game");
    $("scr-game").classList.remove("sealed");
    WakeLock.sync(); /* a resumed show re-acquires the lock like a fresh one */
    setLight(G.round === 1 ? "open" : G.round === 2 ? "hot" : "vault");
    seatsVisible(true);
    updateTop(); renderSeats();
    /* the phase function re-presents the beat; a question saved
       mid-answer restarts with a FRESH FULL clock (the fair rule),
       a reveal repaints as shown without re-banking */
    switch (G.phase) {
      case "coldopen": case "intro": roundIntro(); break;
      case "intermission": seatsVisible(false); paintIntermission(); break;
      case "spin": spinBeat(); break;
      case "bet": betBeat(); break;
      case "question": askCurrent(); break;
      case "vote-count": voteBeat(); break;
      case "vote": markScreen(); break;
      case "reveal": if (G.cur && G.cur.decider) buildDeciderFx(); else buildTableFx(); paintReveal(true); break;
      default: roundIntro();
    }
    saveTableShow();
  }

  /* ================= Road-to-9/10 Pass 8 — the pulse =================
     The show's long waits (the breaks, the Big Finish bet
     beats, the Bluff invent) already speak once, at their
     opening — and then sit in stillness until they advance.
     The pulse is the second breath: partway through a wait,
     if the room is still holding, Sterling speaks once more,
     and what he says is composed at that moment from the
     night as it stands — the race, the money on the felt,
     the bets still out. One pulse per wait (a new wait's arm
     replaces any pending one, exactly as the waits never
     overlap), fired on its own timer so it never touches the
     wait's own auto-advance, and silent if the room moved
     first. The finale envelope is deliberately NOT a pulse
     wait: it opens itself at 2.8 seconds — there is no dead
     air in it to fill. */
  var pulseTimer = null;
  function pulseArm(ms, when, fire) {
    if (pulseTimer) { clearTimeout(pulseTimer); pulseTimer = null; }
    pulseTimer = setTimeout(function () {
      pulseTimer = null;
      if (!when()) return;
      var line = fire();
      if (!line) return;
      var h = $("hostLine");
      if (h) h.textContent += " " + line;
    }, ms);
  }
  /* The race as it stands, read at the break's midpoint */
  function pulseStandings(players, questionsLeft) {
    var ps = (players || []).filter(function (p) { return p && typeof p.score === "number"; }).slice().sort(function (a, b) { return b.score - a.score; });
    if (ps.length < 2) return null;
    var lead = ps[0], second = ps[1], margin = lead.score - second.score;
    if (margin === 0) return lead.name + " and " + second.name + ", level at " + money(lead.score) + " — the break finds no daylight at the top of the table.";
    if (margin <= 300) return lead.name + " by " + money(margin) + " over " + second.name + " — one good question erases it, and " + questionsLeft + " remain.";
    if (margin < 900) return "As it stands: " + lead.name + ", " + money(margin) + " clear of " + second.name + ". The room can see the gap from here.";
    return lead.name + " by " + money(margin) + ", with " + questionsLeft + " questions left to catch them in. Somebody's evening needs to change.";
  }
  /* The felt as it stands, read at the bet beat's midpoint —
     the table's chips, every seat carrying at least the floor */
  function pulseBets(bets) {
    if (!bets || !bets.length) return null;
    var total = 0, max = bets[0], atFloor = 0;
    bets.forEach(function (b) { var n = b.bet || 0; total += n; if (n > (max.bet || 0)) max = b; if (n <= 1) atFloor++; });
    if (atFloor === bets.length) return "A chip apiece, and no more — so far the table is betting like it apologises. The question will collect more than that in pride.";
    if ((max.bet || 0) >= 3) return money(total * 100) + " on the table, and " + max.name + " is riding " + max.bet + " chips of it. The Big Finish believes in somebody.";
    return money(total * 100) + " riding on this one so far — the boldest hand is " + max.name + "'s, at " + max.bet + " chips.";
  }
  /* The online felt: amounts are secret until the reveal, so
     the pulse reads the count — the only fact the host holds */
  function pulseBetsIn(inCount, seats) {
    if (!seats || seats < 1) return null;
    if (!inCount) return "No bets in yet. The phones are quiet, which in the Big Finish usually means arithmetic.";
    if (inCount >= seats) return "Every bet is in. The felt is full and the question hasn't even been asked — that's the Big Finish working as designed.";
    return inCount + " of " + seats + " bets are in. The rest are doing the arithmetic every trailer does: how much of the gap dares ride on one question.";
  }
  /* The invent, while the room writes — the stakes, restated
     once, in the quiet */
  function pulseBluff(cat) {
    var lines = [
      "The truth is already on the table — it's the one answer nobody in this room had to invent. What you're hearing is the sound of its competition being written.",
      "Two hundred dollars for the truth, twenty-five a head for a lie that lands. Somewhere in this room, a straight face is being rehearsed."
    ];
    return lines[(cat ? String(cat).length : 0) % 2];
  }

  /* ================= Design pass 4 — Sterling remembers =================
     The between-show layer. Every show this device HOSTS (table or
     online host screen — pads are guests and record nothing) writes
     one quiet record at the moment it completes: who played, who
     won, what they've banked across every show this screen has
     hosted, and who currently holds the crown. It lives in
     localStorage under gh_records_v1 and nowhere else; no gameplay
     number ever reads it, and a storage failure (full, blocked,
     private mode) degrades to amnesia, never to a broken finale —
     every touch is wrapped. Identity is the player NAME (trimmed,
     matched case-insensitively): two humans sharing a name share a
     record, which is household fuzz this design accepts on purpose.
     A show ended early records nothing at all — the write hangs off
     the finale transition, which an early END SHOW never reaches. */
  var RECORDS_KEY = "gh_records_v1";
  function recNameKey(name) { return String(name == null ? "" : name).trim().toLowerCase(); }
  function loadRecords() {
    var rec = null;
    try { rec = JSON.parse(localStorage.getItem(RECORDS_KEY) || "null"); } catch (e) { rec = null; }
    if (!rec || rec.v !== 1 || !rec.players || typeof rec.players !== "object") return { v: 1, players: {}, champion: null, lastShowId: null, h2h: {} };
    if (!("champion" in rec)) rec.champion = null;
    if (!("lastShowId" in rec)) rec.lastShowId = null;
    if (!rec.h2h || typeof rec.h2h !== "object") rec.h2h = {};
    if (!rec.seasons || typeof rec.seasons !== "object") rec.seasons = {};
    if (!Array.isArray(rec.cups)) rec.cups = [];
    return rec;
  }
  function saveRecords(rec) { try { localStorage.setItem(RECORDS_KEY, JSON.stringify(rec)); } catch (e) {} }
  function recToday() {
    var d = new Date(); function p2(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  }
  /* Record one completed show, exactly once. finishers are
     [{name, score}] in seat order; winnerIdx is the winning
     finisher's index, or -1 for a drawn show (shows and purses still
     count; no win is recorded and the champion is NOT dethroned).
     The show's own id is the guard: a finale reached a second time
     — a refresh at the winner screen, a host rejoin — finds
     lastShowId already equal and writes nothing. */
  function recordShow(showId, finishers, winnerIdx, awards) {
    try {
      if (!showId || !finishers || !finishers.length) return false;
      var rec = loadRecords();
      if (rec.lastShowId === showId) return false;
      var finisherKeys = {};
      finishers.forEach(function (f) {
        var key = recNameKey(f && f.name);
        if (!key) return;
        finisherKeys[key] = true;
        var r = rec.players[key];
        if (!r) { r = { name: "", wins: 0, shows: 0, purse: 0 }; rec.players[key] = r; }
        r.name = String(f.name).trim();   /* the record wears the most recent sighting's name */
        /* Pass 7: a first recorded show is marked as the
           debut — only ever written from a zero-show record,
           so the book's old hands (whose debuts predate the
           field) are never given a false one */
        if (!r.debut && r.shows === 0) r.debut = showId;
        r.shows += 1;
        /* Pass 4: the purse counts every dollar a guest won —
           the frozen score, plus their share of the pot when
           the last question paid them (f.pot, usually absent) */
        r.purse += Math.round(f.score || 0) + Math.round(f.pot || 0);
      });
      if (winnerIdx != null && winnerIdx >= 0 && finishers[winnerIdx]) {
        var wKey = recNameKey(finishers[winnerIdx].name), wr = rec.players[wKey];
        if (wr) {
          wr.wins += 1;
          var streak = (rec.champion && rec.champion.nameKey === wKey) ? (rec.champion.streak || 1) + 1 : 1;
          rec.champion = { nameKey: wKey, streak: streak, amount: Math.round(finishers[winnerIdx].score || 0) + Math.round(finishers[winnerIdx].pot || 0), date: recToday() };
        }
      }
      /* Designer pass 5 (research programme Pass 3) — the night
         leaves two more things in the book. THE HONOURS PERSIST:
         the Awards Board's four honours (the caller's
         reportAwardsOf, the finale card's own derivation) are
         counted onto each holder's record, so the shelf can say
         how many times a guest has held each one — only holders
         among this show's finishers are written (the book is
         for guests; a house holder's honour is the night's,
         never the record's). And LAST SHOW: the facts the next
         meeting of this same group will be greeted with — the
         winner, their total, the margin, and the honours as
         they fell — keyed by the group's cast key, the series
         grammar, so a changed cast is a different table and is
         greeted as one. Both writes ride the same show-id
         guard as everything else in this function. */
      var HONOUR_SLOTS = { "BEST CATEGORY": "best", "FASTEST HAND": "fastest", "BIGGEST BANK": "biggest", "HOTTEST STREAK": "streak", "THE POT": "pot" };
      var flatHonours = [];
      if (awards) awards.forEach(function (a) {
        var slot = HONOUR_SLOTS[a.k]; if (!slot) return;
        (a.winners || []).forEach(function (w) {
          var key = recNameKey(w.name);
          if (!key || !finisherKeys[key]) return;
          flatHonours.push({ k: a.k, name: String(w.name).trim(), v: w.v });
          var r = rec.players[key];
          if (r) {
            if (!r.honours) r.honours = { best: 0, fastest: 0, biggest: 0, streak: 0, pot: 0 };
            r.honours[slot] = (r.honours[slot] || 0) + 1;
          }
        });
      });
      var sortedScores = finishers.map(function (f) { return Math.round(f.score || 0); }).sort(function (a, b) { return b - a; });
      var hasWin = winnerIdx != null && winnerIdx >= 0 && !!finishers[winnerIdx];
      rec.lastShow = {
        id: showId, date: recToday(),
        key: castKeyFor(finishers.map(function (f) { return f.name; })),
        winner: hasWin ? String(finishers[winnerIdx].name).trim() : null,
        winnerTotal: sortedScores.length ? sortedScores[0] : 0,
        margin: (hasWin && sortedScores.length > 1) ? Math.max(0, sortedScores[0] - sortedScores[1]) : 0,
        honours: flatHonours
      };
      /* Research pass 9 — the mythology: every pair of guests
         who finish a show together leaves a mark in the book —
         who finished ahead, and how often. A level finish is a
         shared honour (a draw). The pairs ride the same
         show-id guard as everything above: a night writes its
         pairs exactly once. */
      if (!rec.h2h) rec.h2h = {};
      var pairFin = finishers.filter(function (f) { return !!recNameKey(f && f.name); });
      for (var pi = 0; pi < pairFin.length; pi++) {
        for (var pj = pi + 1; pj < pairFin.length; pj++) {
          var ka = recNameKey(pairFin[pi].name), kb = recNameKey(pairFin[pj].name);
          if (ka === kb) continue;
          var lo = ka < kb ? ka : kb, hi = ka < kb ? kb : ka;
          var cell = rec.h2h[lo + "|" + hi];
          if (!cell) { cell = { a: 0, b: 0, d: 0, n: 0 }; rec.h2h[lo + "|" + hi] = cell; }
          var sa = Math.round(pairFin[ka === lo ? pi : pj].score || 0);
          var sb = Math.round(pairFin[ka === lo ? pj : pi].score || 0);
          if (sa > sb) cell.a += 1; else if (sb > sa) cell.b += 1; else cell.d += 1;
          cell.n += 1;
        }
      }
      /* Research pass 12 — the season takes the show: the
         company's table gains the night (wins, purses, a
         holder by wins then purse), and a winner reaching
         SEASON_TARGET closes the season — a cup in the list,
         a flag for the finale that earned it, and the table
         wiped for the next season's first night */
      seasonJustWon = null;
      var seasonKey = castKeyFor(finishers.map(function (f) { return f.name; }));
      if (seasonKey && finishers.length >= 2) {
        if (!rec.seasons) rec.seasons = {};
        if (!Array.isArray(rec.cups)) rec.cups = [];
        var season = rec.seasons[seasonKey];
        if (!season) {
          var pastCups = rec.cups.filter(function (c) { return c.key === seasonKey; }).length;
          season = { n: pastCups + 1, shows: 0, table: {}, holder: null };
          rec.seasons[seasonKey] = season;
        }
        season.shows += 1;
        finishers.forEach(function (f) {
          var k = recNameKey(f.name); if (!k) return;
          var row = season.table[k] || (season.table[k] = { name: "", wins: 0, purse: 0 });
          row.name = String(f.name).trim();
          row.purse += Math.round(f.score || 0);
        });
        var winKeyS = hasWin ? recNameKey(finishers[winnerIdx].name) : null;
        if (winKeyS && season.table[winKeyS]) season.table[winKeyS].wins += 1;
        var holderKey = null;
        Object.keys(season.table).forEach(function (k) {
          if (!holderKey) { holderKey = k; return; }
          var r = season.table[k], h = season.table[holderKey];
          if (r.wins > h.wins || (r.wins === h.wins && r.purse > h.purse)) holderKey = k;
        });
        season.holder = holderKey;
        if (winKeyS && season.table[winKeyS] && season.table[winKeyS].wins >= SEASON_TARGET) {
          rec.cups.push({ n: season.n, name: seasonName(season.n), champion: String(finishers[winnerIdx].name).trim(), key: seasonKey, date: recToday(), shows: season.shows });
          seasonJustWon = { n: season.n, name: seasonName(season.n), champion: String(finishers[winnerIdx].name).trim() };
          delete rec.seasons[seasonKey];
        }
      }
      rec.lastShowId = showId;
      saveRecords(rec);
      return true;
    } catch (e) { return false; }
  }
  /* The finale marquee's subline for a just-finished show, judged
     against the champion as they stood BEFORE this show recorded:
     a defence (with the new streak when it runs past one), a
     dethroning, or the first crowning this device has ever seen —
     which, the champion being null until somebody wins one, can
     only ever be printed for that one crowning. A drawn show and a
     failed read both earn the empty string. */
  function champSubline(prevChamp, winnerKey, newChamp) {
    if (!winnerKey) return "";
    if (prevChamp && prevChamp.nameKey === winnerKey)
      return "DEFENDS THE TITLE" + (newChamp && newChamp.streak > 1 ? " · ×" + newChamp.streak + " IN A ROW" : "");
    if (prevChamp) return "A NEW CHAMPION";
    return "FIRST CHAMPION";
  }
  /* Designer pass 5 — Sterling remembers (the greeting half).
     The stored last show, when the guests now seated are the
     group that played it: an exact cast-key match or nothing —
     a changed cast is a new table and gets a new table's
     greeting. The line is composed from the recorded facts
     only, through the pool those facts can fill, and the
     honour-versus-winner choice is hashed off the last show's
     id so a night is greeted the same way all evening. */
  var HONOUR_DISPLAY = { "BEST CATEGORY": "the Best Category", "FASTEST HAND": "the Fastest Hand", "BIGGEST BANK": "the Biggest Bank", "HOTTEST STREAK": "the Hottest Streak" };
  function composeMemoryLine(ls) {
    if (!ls) return null;
    if (ls.winner && ls.honours && ls.honours.length) {
      var hsum = 0, hid = String(ls.id || "");
      for (var ci = 0; ci < hid.length; ci++) hsum += hid.charCodeAt(ci);
      if (hsum % 2 === 0) {
        var h = ls.honours[0];
        return authoredLine("rematchhonour", { honourName: h.name, honour: HONOUR_DISPLAY[h.k] || h.k });
      }
    }
    if (ls.winner && ls.margin > 0) return authoredLine("rematch", { winner: ls.winner, margin: money(ls.margin) });
    if (ls.winner) return authoredLine("rematchtotal", { winner: ls.winner, total: money(ls.winnerTotal || 0) });
    return authoredLine("rematchdraw", {});
  }
  function memoryLineFor(guestNames, currentShowId) {
    var rec = loadRecords();
    if (!rec.lastShow || !guestNames || !guestNames.length) return null;
    if (rec.lastShow.id === currentShowId) return null;
    if (castKeyFor(guestNames) !== rec.lastShow.key) return null;
    return composeMemoryLine(rec.lastShow);
  }
  /* Research pass 9 — the mythology, read back. A pair's cell
     from one name's side of the table: {a: that name's
     ahead-count, b: the other's, d: draws, n: shows together} */
  function h2hCell(rec, nameA, nameB) {
    var ka = recNameKey(nameA), kb = recNameKey(nameB);
    if (!ka || !kb || ka === kb || !rec || !rec.h2h) return null;
    var lo = ka < kb ? ka : kb, hi = ka < kb ? kb : ka;
    var cell = rec.h2h[lo + "|" + hi];
    if (!cell) return null;
    return ka === lo ? { a: cell.a, b: cell.b, d: cell.d, n: cell.n } : { a: cell.b, b: cell.a, d: cell.d, n: cell.n };
  }
  /* Sterling reads the room's history at the top of the night:
     of every pair seated, the sharpest account — a whitewash
     first (three or more shows, never once ahead), then a lead
     with a history, then a level account old enough to settle.
     Anything thinner is small talk, and he keeps it (the house
     rule since the stakes lines: memory speaks only when it
     matters). Display names are tonight's sightings. */
  function composeRivalryLine(rec, names) {
    if (!rec || !names || names.length < 2) return null;
    var best = null;
    for (var i = 0; i < names.length; i++) {
      for (var j = i + 1; j < names.length; j++) {
        var cell = h2hCell(rec, names[i], names[j]);
        if (!cell || cell.n < 2) continue;
        var score = Math.abs(cell.a - cell.b) * 10 + cell.n;
        if (!best || score > best.score) best = { score: score, cell: cell, aName: names[i], bName: names[j] };
      }
    }
    if (!best) return null;
    var c = best.cell;
    var wWins = Math.max(c.a, c.b), lWins = Math.min(c.a, c.b);
    var wName = c.a >= c.b ? best.aName : best.bName;
    var lName = c.a >= c.b ? best.bName : best.aName;
    if (lWins === 0 && c.n >= 3) {
      return c.n + " shows together, and " + lName + " has never once finished ahead of " + wName + ". Some habits are just facts with good tailoring.";
    }
    if (wWins - lWins >= 2) {
      return wName + " leads " + lName + ", " + wWins + " shows to " + lWins + " — a gap with a history. Tonight it narrows, or it becomes a story.";
    }
    if (wWins === lWins && c.n >= 3) {
      return best.aName + " and " + best.bName + " are level — " + wWins + " shows apiece across " + c.n + " meetings. Somebody's account settles tonight.";
    }
    return null;
  }
  function rivalryLineFor(guestNames) {
    return composeRivalryLine(loadRecords(), guestNames);
  }
  /* Road-to-9/10 Pass 7 — the guest. A guest is a seated
     player whose name has never finished a show in this
     room's book (no record, or no shows in it) while at least
     one other seat has. The arc arms for EXACTLY ONE such
     name among veterans: two or more first-timers is a new
     company finding its feet together, not a guest in
     somebody else's room */
  function guestNameFor(names) {
    if (!names || names.length < 2) return null;
    var rec = loadRecords();
    var fresh = [], vets = 0;
    names.forEach(function (nm) {
      var r = rec.players[recNameKey(nm)];
      if (r && r.shows >= 1) vets++;
      else fresh.push(nm);
    });
    return (fresh.length === 1 && vets >= 1) ? fresh[0] : null;
  }
  /* The fresh rivalry: the crowning's guest thread, composed
     in the finale fragments' grammar (Pass 5) — the guest
     measured against the champion, the pairing the book's
     head-to-head cells have just opened. Variant picked
     deterministically from the two names */
  function guestDuelFrag(guest, champName) {
    if (!guest || !champName) return null;
    var pick = (guest.length + champName.length) % 2;
    if (guest === champName) {
      return [
        "And the night belongs to the guest: " + guest + ", first time at this table, takes the room. Remember where you were when it started.",
        "A debut and a coronation in one evening — " + guest + " arrived a guest and leaves the champion. The book opens their page with a win."
      ][pick];
    }
    return [
      "The guest's first thread is on the book: " + guest + ", measured against " + champName + " — tonight it reads " + champName + ", and the room will want the rematch.",
      "First nights are auditions; " + guest + "'s ended in a chase — " + champName + " holds the night, and " + guest + " holds a reason to return."
    ][pick];
  }
  /* Research pass 11 — the usual cast: the table's company,
     remembered. One small store beside the records book —
     the names of the last full table this device hosted — so
     the setup screen can seat them again without a word of
     typing, and the night can begin the way nights begin:
     with the usual company already at the table */
  var CAST_KEY = "gh_cast_v1";
  function loadCast() {
    try {
      var c = JSON.parse(localStorage.getItem(CAST_KEY) || "null");
      if (c && Array.isArray(c.names)) {
        var names = c.names.map(function (n) { return String(n == null ? "" : n).trim(); }).filter(Boolean);
        if (names.length >= 1 && names.length <= 4) return names;
      }
    } catch (e) {}
    return null;
  }
  function saveCast(names) {
    try { localStorage.setItem(CAST_KEY, JSON.stringify({ v: 1, names: names })); } catch (e) {}
  }
  /* Research pass 12 — the season. The series owns a night;
     the season owns the months. For each company (a cast key,
     like everything else in the book) a season runs until one
     guest has won SEASON_TARGET shows: a running table of
     wins and purses, a holder, and at the end a name in the
     cups list and a new season begun. The name is Sterling's
     grammar — a number and an epithet, cycling */
  var SEASON_TARGET = 5;
  var SEASON_EPITHETS = ["THE LONG NIGHTS", "THE BRASS HOURS", "THE VELVET LEDGER", "THE WINTER TABLES", "THE GILDED WAGER", "THE QUIET FORTUNES", "THE LAMPLIGHT HOURS", "THE LAST WALTZ", "THE OPEN VAULT", "THE CLOSING BELL"];
  function toRoman(n) {
    var T = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]], out = "";
    for (var i = 0; i < T.length; i++) { while (n >= T[i][0]) { out += T[i][1]; n -= T[i][0]; } }
    return out || "I";
  }
  function seasonName(n) { return "SEASON " + toRoman(n) + " · " + SEASON_EPITHETS[(n - 1) % SEASON_EPITHETS.length]; }
  /* set by recordShow when a show takes a season; read and
     cleared by the finale that earned it */
  var seasonJustWon = null;
  function takeSeasonResult() { var r = seasonJustWon; seasonJustWon = null; return r; }
  function seasonLineFor(guestNames) {
    var rec = loadRecords();
    if (!guestNames || guestNames.length < 2 || !rec.seasons) return null;
    var season = rec.seasons[castKeyFor(guestNames)];
    if (!season || !season.holder || !season.table) return null;
    var lead = season.table[season.holder];
    if (!lead || lead.wins !== SEASON_TARGET - 1) return null;
    var tied = Object.keys(season.table).some(function (k) { return k !== season.holder && season.table[k].wins === lead.wins; });
    if (tied) return null;
    return lead.name + " stands one show from the Cup — win tonight, and " + seasonName(season.n) + " is theirs. The rest of the room knows what to do about that.";
  }
  function seasonPlaqueText(rec, castNames) {
    if (!rec || !rec.seasons || !castNames || castNames.length < 2) return null;
    var season = rec.seasons[castKeyFor(castNames)];
    if (!season || !season.table) return null;
    var holder = season.holder && season.table[season.holder];
    if (!holder) return null;
    var tiedTop = Object.keys(season.table).filter(function (k) { return season.table[k].wins === holder.wins; }).length > 1;
    return "★ THE GILDED CUP — " + seasonName(season.n) + " · " +
      (tiedTop ? "LEVEL AT THE TOP, " + holder.wins + (holder.wins === 1 ? " WIN" : " WINS") + " APIECE"
               : holder.name.toUpperCase() + " LEADS WITH " + holder.wins + (holder.wins === 1 ? " WIN" : " WINS")) +
      " · " + season.shows + (season.shows === 1 ? " SHOW" : " SHOWS") + " IN";
  }
  /* ---------- the title plaque + the trophy shelf ---------- */
  function paintChampion() {
    var pl = $("champPlaque"); if (!pl) return;
    var rec = loadRecords(), c = rec.champion;
    if (!c) { pl.classList.add("hidden"); pl.textContent = ""; return; }
    var r = rec.players[c.nameKey];
    var nm = (r && r.name) || c.nameKey;
    var wins = r ? r.wins : 0, purse = r ? r.purse : 0;
    pl.textContent = "★ DEFENDING CHAMPION — " + nm +
      (c.streak > 1 ? " · ×" + c.streak + " IN A ROW" : "") +
      " · " + wins + (wins === 1 ? " WIN" : " WINS") +
      " · " + money(purse) + " BANKED";
    pl.classList.remove("hidden");
    /* Pass 9 (audit #4): the line is nowrap by design and a long
       reign used to ellipsize the champion's own name — step the
       type down until the whole line fits the plaque */
    pl.style.fontSize = "";
    var pfs = 12.5;
    while (pl.scrollWidth > pl.clientWidth + 1 && pfs > 8) { pfs -= 0.5; pl.style.fontSize = pfs.toFixed(1) + "px"; }
  }
  /* Research pass 12: the season plaque under the champion's —
     the usual company's running account with the Cup, painted
     wherever the title is painted */
  function paintSeason() {
    var pl = $("seasonPlaque"); if (!pl) return;
    var text = seasonPlaqueText(loadRecords(), loadCast());
    if (!text) { pl.classList.add("hidden"); pl.textContent = ""; return; }
    pl.textContent = text;
    pl.classList.remove("hidden");
    pl.style.fontSize = "";
    var pfs = 12.5;
    while (pl.scrollWidth > pl.clientWidth + 1 && pfs > 8) { pfs -= 0.5; pl.style.fontSize = pfs.toFixed(1) + "px"; }
  }
  function renderRecordsSheet() {
    var list = $("recordsList"); if (!list) return;
    var rec = loadRecords();
    var rows = Object.keys(rec.players).map(function (k) { return { key: k, r: rec.players[k] }; })
      .sort(function (a, b) {
        return (b.r.wins - a.r.wins) || (b.r.purse - a.r.purse) || String(a.r.name).localeCompare(String(b.r.name));
      });
    if (!rows.length) {
      list.innerHTML = '<p class="records-empty">The shelf is bare — no show has finished on this screen yet. The first finale starts the story.</p>';
      return;
    }
    list.innerHTML = rows.map(function (row, idx) {
      var r = row.r, isChamp = !!(rec.champion && rec.champion.nameKey === row.key);
      /* Designer pass 5: the honours a guest has held, counted
         across every recorded night — the shelf remembers what
         the finale card only borrows for an evening. The line
         takes the row's full width, and the reigning crown
         moves down into it: in the name's own column (89px on
         a phone) the crown was being ellipsised mid-word —
         measured, not guessed */
      var honParts = [];
      if (r.honours) {
        var HONOUR_ORDER = [["best", "BEST CATEGORY"], ["fastest", "FASTEST HAND"], ["biggest", "BIGGEST BANK"], ["streak", "HOTTEST STREAK"], ["pot", "THE POT"]];
        HONOUR_ORDER.forEach(function (pr) { if (r.honours[pr[0]] > 0) honParts.push(pr[1] + " ×" + r.honours[pr[0]]); });
      }
      var honLine = "";
      if (isChamp && honParts.length) honLine = '<div class="record-honours">★ REIGNING · ' + honParts.join(" · ") + "</div>";
      else if (isChamp) honLine = '<div class="record-honours">★ REIGNING</div>';
      else if (honParts.length) honLine = '<div class="record-honours">★ ' + honParts.join(" · ") + "</div>";
      return '<div class="record-row">' + medallionSVG(r.name, idx % 4) +
        '<div class="record-who"><div class="record-name">' + esc(r.name) + '</div>' +
        '<div class="record-sub">' + r.shows + (r.shows === 1 ? " SHOW" : " SHOWS") + "</div></div>" +
        '<div class="record-nums"><div class="record-wins">' + r.wins + (r.wins === 1 ? " WIN" : " WINS") + "</div>" +
        '<div class="record-purse">' + money(r.purse) + " LIFETIME</div></div>" + honLine + "</div>";
    }).join("");
  }
  var recordsClearArmed = false, recordsClearTimer = null;
  function paintRecordsClear() {
    var b = $("recordsClear"); if (!b) return;
    b.textContent = recordsClearArmed ? "ARE YOU SURE? TAP AGAIN TO CLEAR" : "CLEAR RECORDS";
    b.classList.toggle("armed", recordsClearArmed);
  }
  function disarmRecordsClear() {
    recordsClearArmed = false;
    if (recordsClearTimer) { clearTimeout(recordsClearTimer); recordsClearTimer = null; }
    paintRecordsClear();
  }
  (function wireRecords() {
    var pl = $("champPlaque"), ov = $("recordsOverlay");
    if (pl) pl.addEventListener("click", function () {
      Snd.ensure();
      renderRecordsSheet();
      disarmRecordsClear();
      if (ov) ov.classList.remove("hidden");
    });
    var cl = $("recordsClose");
    if (cl) cl.addEventListener("click", function () { if (ov) ov.classList.add("hidden"); });
    if (ov) ov.addEventListener("click", function (e) { if (e.target === ov) ov.classList.add("hidden"); });
    var cb = $("recordsClear");
    if (cb) cb.addEventListener("click", function () {
      if (!recordsClearArmed) {
        recordsClearArmed = true;
        paintRecordsClear();
        recordsClearTimer = setTimeout(disarmRecordsClear, 3000);
        return;
      }
      disarmRecordsClear();
      saveRecords({ v: 1, players: {}, champion: null, lastShowId: null });
      renderRecordsSheet();
      paintChampion();
    });
  })();
  /* the lobby acknowledgement: drawn once per room (the bag would
     otherwise re-draw on every join/leave re-render) and only while
     a seated player's name matches the champion's */
  var ogChampAckCache = { key: null, line: null };
  function ogChampAckLine() {
    var rec = loadRecords();
    if (!rec.champion || typeof OG === "undefined" || !OG) { ogChampAckCache = { key: null, line: null }; return null; }
    var hit = null;
    ogJoined().forEach(function (p) { if (!hit && recNameKey(p.name) === rec.champion.nameKey) hit = p; });
    if (!hit) return null;
    var key = rec.champion.nameKey + "|" + OG.code;
    if (ogChampAckCache.key !== key) ogChampAckCache = { key: key, line: authoredLine("champreturn", { name: hit.name }) };
    return ogChampAckCache.line;
  }
  /* Designer pass 5 — Sterling remembers, in the lobby: when the
     seated room is the group that played the last recorded show
     on this device, the acknowledgement under the greeting is
     the callback to that night. It outranks the champion's
     return line — the group's story is the wider one, and the
     champion is in it. Cached per room + last show, like the
     champion line, so join/leave re-renders never re-draw it. */
  var ogMemAckCache = { key: null, line: null };
  function ogMemoryAckLine() {
    var rec = loadRecords();
    if (!rec.lastShow || typeof OG === "undefined" || !OG) { ogMemAckCache = { key: null, line: null }; return null; }
    var names = ogJoined().map(function (p) { return p.name; });
    if (!names.length || castKeyFor(names) !== rec.lastShow.key) return null;
    var key = rec.lastShow.id + "|" + OG.code;
    if (ogMemAckCache.key !== key) ogMemAckCache = { key: key, line: composeMemoryLine(rec.lastShow) };
    return ogMemAckCache.line;
  }

  /* ================= Programme pass 4 — Rematch Night =================
     The night gets a memory of its own: a SERIES, kept on the host
     device beside (and entirely separate from) Sterling Remembers.
     A series is one cast, one night: gh_series_v1 holds exactly one
     — {v, night, key, wins, shows, lastShowId} — and every show
     that COMPLETES with the same cast on the same host-local night
     advances it, however that show was started (the finale's
     REMATCH button, the old play-again path under its new name, or
     a fresh lobby start with the identical cast). A changed cast
     or a new day replaces it with a fresh one. Shows ended early
     count nothing: the advance hangs off the same finale transition
     as Records' write, is guarded by the show's own id exactly as
     Records is, and takes its winner from the finale's own verdict
     — so a crown taken through the Decider is a series point like
     any other (one definition of "the winner", reused). Records
     (gh_records_v1) is never read or written by this code; a
     rematch show records there exactly as every show does.
     The cast is captured when a show STARTS: at the table, the
     names at the seats; online, the seats the show was dealt to
     (the room's roster) — with one narrower door: a rematch is
     dealt to the players still present, so a rematch tapped
     after a player has wandered off deals a genuinely different
     cast, and the key, seeing to it, starts that table a fresh
     series. (The ONE LEFT settlement, 2026-11-21: a series is a
     contest between the people playing it — a departed player's
     seat may be house-played, but it does not hold the night
     open for a table that has moved on.) First to
     SERIES_TARGET wins takes the night. */
  var SERIES_KEY = "gh_series_v1";
  var SERIES_TARGET = 3;
  function loadSeries() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(SERIES_KEY) || "null"); } catch (e) { s = null; }
    if (!s || s.v !== 1 || typeof s.night !== "string" || typeof s.key !== "string" ||
        !s.wins || typeof s.wins !== "object" || typeof s.shows !== "number") return null;
    if (!("lastShowId" in s)) s.lastShowId = null;
    return s;
  }
  function saveSeries(s) { try { localStorage.setItem(SERIES_KEY, JSON.stringify(s)); } catch (e) {} }
  /* the cast key: who is at the table, order-free — the same cast
     in different seats is the same series */
  function castKeyFor(names) {
    return names.map(recNameKey).filter(Boolean).sort().join("|");
  }
  /* a show's series context: the key plus the roster in seat order
     (the lines are composed in roster order; the key is sorted) */
  function seriesCtxFor(names) {
    var roster = (names || []).map(function (n) {
      return { key: recNameKey(n), name: String(n == null ? "" : n).trim() };
    }).filter(function (r) { return !!r.key; });
    return { key: castKeyFor(names || []), roster: roster };
  }
  /* the stored series, when it belongs to this cast on this night */
  function liveSeriesFor(ctx) {
    if (!ctx || !ctx.key) return null;
    var s = loadSeries();
    return (s && s.night === recToday() && s.key === ctx.key) ? s : null;
  }
  /* The advance, as a pure function of the stored shape: given the
     current record (or null), a finished show's id, its cast and
     its winner, produce the record to store and whether THIS show
     took the night. A winnerless show (winnerKey null) and a show
     already counted (the id guard — a finale re-rendered after a
     refresh writes nothing twice) both leave the record untouched;
     nightWon still reports truly on the guarded path, because the
     winner who reached the target in the counted show still stands
     at exactly the target with this show as the last one counted. */
  function seriesAdvanceState(state, showId, ctx, winnerKey, night) {
    if (!showId || !ctx || !ctx.key || !winnerKey) return { state: state || null, counted: false, nightWon: false };
    var s = state;
    if (!s || s.night !== night || s.key !== ctx.key) {
      s = { v: 1, night: night, key: ctx.key, wins: {}, shows: 0, lastShowId: null };
    }
    var counted = false;
    if (s.lastShowId !== showId) {
      s.shows += 1;
      s.wins[winnerKey] = (s.wins[winnerKey] || 0) + 1;
      s.lastShowId = showId;
      counted = true;
    }
    return { state: s, counted: counted, nightWon: s.wins[winnerKey] === SERIES_TARGET && s.lastShowId === showId };
  }
  /* the storage wrapper the finales call, at the same moment (and
     under the same once-per-show discipline) as recordShow. With
     no winner to advance (a drawn finale) it writes nothing and
     simply reports this cast's standing, so the finale can still
     tell the night's score under its honours */
  function advanceSeries(showId, ctx, winnerKey) {
    try {
      if (!winnerKey) {
        var lv = liveSeriesFor(ctx);
        return lv ? { shows: lv.shows, wins: lv.wins, nightWon: false, counted: false } : null;
      }
      var r = seriesAdvanceState(loadSeries(), showId, ctx, winnerKey, recToday());
      if (r.counted) saveSeries(r.state);
      return r.state ? { shows: r.state.shows, wins: r.state.wins, nightWon: r.nightWon, counted: r.counted } : null;
    } catch (e) { return null; }
  }
  /* Sterling frames the night at a show's opening, composed from
     the stored series and this show's cast. Null when the cast has
     no live series (a first show together, a new cast, a new day)
     — the standard opening owns those. Otherwise ONE line: the
     score, then the night's situation in order of gravity — the
     first rematch teaches the house rule (first to three takes the
     night); a night already taken says so; a dead-level top with
     at least two shows played makes this show the decider of the
     night; a lone leader one win from the target plays for the
     night; and a cast member still waiting for a first win, on a
     night with no decider pending, gets the needle. */
  function composeSeriesOpening(state, ctx) {
    if (!state || !ctx || !ctx.roster.length || state.shows < 1) return null;
    var wins = state.wins || {};
    var scored = ctx.roster.map(function (r, i) {
      return { name: r.name, key: r.key, w: wins[r.key] || 0, seat: i };
    });
    var top = 0;
    scored.forEach(function (r) { if (r.w > top) top = r.w; });
    var leaders = scored.filter(function (r) { return r.w === top; });
    var byScore = scored.slice().sort(function (a, b) { return (b.w - a.w) || (a.seat - b.seat); });
    var line = "The score tonight: " + byScore.map(function (r) { return r.name + " " + r.w; }).join(", ") + ".";
    if (state.shows === 1) line += " First to three takes the night.";
    if (top >= SERIES_TARGET) {
      line += " " + leaders[0].name + " has the night at " + top + " — everything from here is pride, and the showing off is mandatory.";
      return line;
    }
    if (leaders.length > 1 && top >= 1 && state.shows >= 2) {
      line += " Dead level at the top — this show is the decider of the night.";
      return line;
    }
    if (leaders.length === 1 && top === SERIES_TARGET - 1) {
      line += " " + leaders[0].name + " plays for the night.";
      return line;
    }
    if (state.shows >= 2) {
      var winless = scored.filter(function (r) { return r.w === 0; });
      if (winless.length) line += " " + winless[0].name + " — the universe owes you one.";
    }
    return line;
  }
  /* ...and at the finale: nothing until the series has two
     completed shows; then the night's score in roster order (any
     winner from outside the roster — a reclaimed seat — appended
     with their count). On the one finale where a winner REACHES
     the target, the line is the taking of the night itself. */
  function composeSeriesFinale(state, ctx, nightWon, winnerName) {
    if (!state || !ctx) return null;
    if (nightWon && winnerName) return "★ " + String(winnerName).toUpperCase() + " TAKES THE NIGHT";
    if (state.shows < 2) return null;
    var wins = state.wins || {};
    var parts = ctx.roster.map(function (r) {
      return String(r.name).toUpperCase() + " " + (wins[r.key] || 0);
    });
    var inRoster = {};
    ctx.roster.forEach(function (r) { inRoster[r.key] = true; });
    Object.keys(wins).forEach(function (k) {
      if (!inRoster[k] && wins[k] > 0) parts.push(k.toUpperCase() + " " + wins[k]);
    });
    return "ON THE NIGHT — " + parts.join(" · ");
  }
  /* Pass 7 (Sterling series memory): the opening framing is
     spoken once, at the show's start, and the finale reports the
     result — between them Sterling forgot the night entirely.
     At the last break, with the Big Finish still to play, he
     renews the stakes when the night has come to a point: a
     leader one win from the target takes the night with this
     finish; a dead-level top makes the finish the decider; a
     night already taken turns the finish into a lap of honour.
     Anything younger keeps the ordinary break line — memory
     that speaks only when it matters. Composed from the stored
     series (which advances only at a finale, so at the break it
     still reads as it did at the opening), in the opening
     composer's gravity order and clipped register. */
  function composeSeriesStakes(state, ctx) {
    if (!state || !ctx || !ctx.roster.length || state.shows < 1) return null;
    var wins = state.wins || {};
    var scored = ctx.roster.map(function (r, i) {
      return { name: r.name, key: r.key, w: wins[r.key] || 0, seat: i };
    });
    var top = 0;
    scored.forEach(function (r) { if (r.w > top) top = r.w; });
    var leaders = scored.filter(function (r) { return r.w === top; });
    if (top >= SERIES_TARGET) {
      return "The night is already " + leaders[0].name + "'s at " + top + ". The Big Finish is the lap of honour — run it properly.";
    }
    if (leaders.length > 1 && top >= 1 && state.shows >= 2) {
      return "Dead level at the top. The Big Finish decides the night — whoever takes it, takes the evening.";
    }
    if (leaders.length === 1 && top === SERIES_TARGET - 1) {
      var byScore = scored.slice().sort(function (a, b) { return (b.w - a.w) || (a.seat - b.seat); });
      return leaders[0].name + " takes the night with this finish — the score stands " +
        byScore.map(function (r) { return r.name + " " + r.w; }).join(", ") +
        ". Everyone else plays to keep the night alive.";
    }
    return null;
  }

  /* Research pass 3 (2026-11-22) — STERLING READS THE TABLE.
     Pass 7 taught him the series at the last break; this pass
     teaches him the Big Finish itself. At the bet beat, with
     the chips as they stand, he names what the question in
     front of the table actually decides — in the same clipped
     register and the same gravity order as composeSeriesStakes
     above, and only when the figures give him something true
     to say; a quiet table keeps the generic bet line. The
     projections are the projector strip's own (projStandings:
     every seat banks its bet); the last question's arithmetic
     is exact, from the shared rules — a bank pays the stake,
     a miss on the last question
     loses the stake whole, plus the penalty. Table only, by
     design: online, the bets are secret until the reveal, and
     a host who read them aloud at the bet beat would break
     the room's own rule. */
  function composeFinaleStakes(players, qInRound) {
    var ex = composeFinaleStakesEx(players, qInRound);
    return ex ? ex.line : null;
  }
  /* Research pass 4: the same reading with its subject — the
     seat the line is about, so the bet beat can aim Sterling's
     gesture at the player his words name (a level table has
     no single subject and takes the sweep instead) */
  function composeFinaleStakesEx(players, qInRound) {
    if (!players || players.length < 2) return null;
    var top = -Infinity;
    players.forEach(function (p) { if (p.score > top) top = p.score; });
    var leaderIdx = [];
    players.forEach(function (p, i) { if (p.score === top) leaderIdx.push(i); });
    var rows = projStandings(players);
    var projLeader = rows.length ? rows[0].seat : null;
    if (qInRound === R3_COUNT - 1) {
      if (leaderIdx.length > 1) {
        return { line: "Level at the top, one question left. Whoever banks takes the night — whoever misses pays for the privilege of trying.", seat: null };
      }
      var li = leaderIdx[0], L = players[li];
      var lWorst = Math.max(0, L.score - GH_RULES.betLoss(L.bet || 1, qInRound));
      var chaser = null, chaserIdx = null, chaserBest = -1;
      players.forEach(function (p, i) {
        if (i === li) return;
        var best = p.score + GH_RULES.betPayout(p.bet || 1);
        if (best > chaserBest) { chaserBest = best; chaser = p; chaserIdx = i; }
      });
      if (!chaser) return null;
      if (chaserBest <= lWorst) {
        return { line: "The crown is beyond reach — " + L.name + " cannot be caught. The last question plays for the pot, and for pride.", seat: li };
      }
      if (projLeader != null && projLeader !== li) {
        return { line: "As the chips stand, " + players[projLeader].name + " takes the crown if they bank. " + L.name + " must answer to hold the night.", seat: projLeader };
      }
      return { line: L.name + " leads by " + money(top - chaser.score) + " — and a miss on the last question costs the whole stake. " + chaser.name + " is one card from the crown.", seat: chaserIdx };
    }
    /* questions one and two: the projections speak first */
    if (projLeader != null && players[projLeader].score !== top) {
      var holder = players[leaderIdx[0]];
      var hb = holder.bet || 1;
      return { line: "As the bets stand, " + players[projLeader].name + "'s chips take the lead if they land — " + holder.name + " is betting " + hb + (hb === 1 ? " chip" : " chips") + " to hold it.", seat: projLeader };
    }
    var longShot = null, longShotIdx = null;
    players.forEach(function (p, i) {
      if ((p.bet || 1) >= 4 && p.score < top && (!longShot || p.score < longShot.score)) { longShot = p; longShotIdx = i; }
    });
    if (longShot) {
      return { line: longShot.name + " rides " + (longShot.bet || 1) + " chips from behind — the Long Shot, played out loud. Land it, and the table turns.", seat: longShotIdx };
    }
    return null;
  }

  /* ---------- show flow ---------- */
  function showScreen(id) {
    /* pass 7: leaving a screen lands its coins — no flight
       outlives the room it was flown in */
    if (id !== "scr-game") clearCoins();
    if (id !== "scr-join") jpClearCoins();
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.remove("active"); });
    $(id).classList.add("active");
    if (id === "scr-title") { var g = $("scr-game"); if (g) g.classList.remove("sealed"); if (g) g.removeAttribute("data-phase"); paintTableResume(); paintChampion(); paintUsualCast(); paintSeason(); }
  }
  /* Research pass 10: the setup card's room question, carried
     from the START tap to the one startShow it belongs to —
     consumed there, so a rematch (which never passes the card)
     starts without one */
  var pendingRoomFacts = null;
  function startShow(names, soloCast, rulesOverride) {
    G = newGame(names);
    G.showId = "table-" + Date.now().toString(36) + "-" + ri(1000000);
    /* Rematch Night: the show takes its place in the night's
       series — the cast is captured now (its finale advance will
       be keyed by it, not by whoever happens to be around then),
       and if this cast already has a score tonight, Sterling's
       framing line is composed now and spoken at the Round 1
       intro, where the room can actually read it */
    G.seriesCtx = seriesCtxFor(names);
    G.seriesLine = composeSeriesOpening(liveSeriesFor(G.seriesCtx), G.seriesCtx);
    /* Designer pass 5 — Sterling remembers: if these guests are
       the group that played the last recorded show on this
       device, the Round 1 frame is a callback to that night.
       The series line (same cast, same night) is the more
       specific frame and keeps precedence at the intro. */
    G.memoryLine = memoryLineFor(G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; }), G.showId);
    G.rivalryLine = rivalryLineFor(G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; }));
    G.seasonLine = seasonLineFor(G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; }));
    /* Pass 7: tonight's guest, if the table has one — named
       now, presented at the Round 1 intro, gifted the Round 2
       plant below, and measured at the crowning */
    G.guest = guestNameFor(G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; }));
    G.guestLine = G.guest ? authoredLine("audition", { name: G.guest }) : null;
    /* Research pass 10: plant the room's question, if the card
       offered one and the table can carry it — two or more
       humans, and the subject seated among them (the answers
       are the cast's own names, borrowed where a small table
       runs short) */
    G.roomQs = [];
    /* Research pass 11: the table is remembered as the usual
       company. A full table (two or more humans) always
       rewrites the memory; a solo night only fills an empty
       or solo memory — one quiet evening against the house
       never erases the company (Jimmy's correction, 2026-11-22:
       the table is not always four — it can be one or two) */
    var castNames = G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; });
    var existingCast = loadCast();
    if (castNames.length >= 1 && (castNames.length >= 2 || !existingCast || existingCast.length === 1)) {
      saveCast(castNames);
    }
    if (pendingRoomFacts) {
      var rqHumans = G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; });
      var rqFacts = pendingRoomFacts.filter(function (f) { return f && f.fact && rqHumans.indexOf(f.subject) >= 0; });
      if (rqHumans.length >= 2 && rqFacts.length) G.roomQs = roomAssignRounds(rqFacts, G.guest);
      pendingRoomFacts = null;
    }
    resetDeck();
    resetLineBags();
    /* The Golden Question (pass 4): the pick is drawn from the
       show's rng NOW, at show start — one slot in rounds 1-2,
       never the Headline's seat — and the tease line with it, so
       the save carries both and a resume re-presents the identical
       words without ever re-rolling */
    G.goldenSlot = drawGoldenSlot();
    G.goldTease = authoredLine("goldtease");
    /* Pass N2 — HOUSE RULES: the night's toggles are fixed NOW,
       at the show's start — from the caller's hand (a rematch
       keeps the table it is played at) or from the device's
       saved setup choices — and every seat is dealt its starting
       Cut Two count under them. Sterling's naming of the rules
       is drawn with the tease, so the save re-presents the
       identical words at a resumed intro. */
    G.rules = cleanRulesObj(rulesOverride || loadRulePrefs());
    G.players.forEach(function (p) { p.cut = cutStartOf(G.rules); });
    G.rulesLine = rulesActive(G.rules) ? authoredLine("rules", { rules: rulesProseText(G.rules) }) : null;
    /* House Players (pass 5): a solo show's cast rides in with the
       names — two profile indices for seats 2-3, dealt by
       startSoloShow or carried over a rematch verbatim (one cast,
       one series key, all night). The seats take their profiles'
       faces, not the table's saved picks, and the introduction
       line is drawn now so the save re-presents it verbatim */
    if (Array.isArray(soloCast) && soloCast.length === 2) {
      G.solo = true;
      G.houseCast = soloCast.slice();
      soloCast.forEach(function (pi, k) {
        var p = G.players[k + 1];
        if (p && HOUSE_PROFILES[pi]) { p.house = pi; }
      });
      G.soloLine = authoredLine("house", { a: names[1], b: names[2] });
      /* The House Rivalry: the memory of these two faces is
         composed at the same moment, from the soloist's book —
         and rides the save beside the introduction, so a resumed
         intro re-presents the identical words */
      G.soloRivalLine = composeSoloRivalLine(soloCast);
    }
    G.guess = buildGuessSchedule();
    showScreen("scr-game");
    $("scr-game").classList.remove("sealed");
    WakeLock.sync(); /* a show is running: keep this screen awake */
    setLight("open");
    stopLeaves();
    dispScore = G.players.map(function () { return 0; });
    fortuneDisp = G.players.map(function () { return 0; });
    writtenScore = [];
    prefetchShowLines(names);
    sayLive("greeting", { names: names.slice() }, authoredLine("open"),
      { window: 2500, guard: function () { return !!G && G.phase === "coldopen"; } });
    fetchNightlyForShow(G.showId);
    renderSeats(); updateTop();
    Snd.ensure(); Snd.play("theme");
    G.phase = "coldopen"; stagePhase("coldopen");
    var letters = "THE GILDED HOUR".split("").map(function (ch, i) {
      return '<span class="co-l" style="animation-delay:' + (i * 45) + 'ms">' + (ch === " " ? "&nbsp;" : ch) + "</span>";
    }).join("");
    stage('<div class="coldopen"><div class="co-marquee marquee"><div class="co-sweep"></div>' +
      '<div class="co-kicker">STERLING PRESENTS</div>' +
      '<div class="co-title">' + letters + "</div>" +
      '<div class="co-sub">Fifteen questions · everybody plays · the clock is money</div></div></div>');
    buildBulbs(document.querySelector(".co-marquee"));
    seatsVisible(false);
    coldTimer = setTimeout(function () { if (G && G.phase === "coldopen") roundIntro(); }, 2100);
    saveTableShow(); /* a fresh show overwrites any older save */
  }
  /* ================= New programme pass 2 — the Intermission =================
     Between rounds the show now rests, the way television does.
     A small recorder keeps the facts the break is told in — each
     round's biggest single bank (seat, amount, category) and the
     running quick-draw tally — written once per reveal from the
     numbers that reveal actually paid (at the table: revealAnswer's
     own gains; online: the reveal payload's banked figures, guarded
     by qid so a resynced reveal is never counted twice). Everything
     else on the card — the leader and the gap, the Cut Two status,
     the prospective Long Shot cap — is composed live from the
     standings at the moment of the break, so there is nothing else
     to keep in sync. The facts ride both show saves, and Sterling's
     recap line is a deterministic composition from them (authored
     fragments, never a fetch — the break must not wait on a
     worker), so a refresh mid-break returns to the identical card,
     word for word. */
  function freshFacts() { return { rounds: {}, qd: [0, 0, 0, 0], seen: {} }; }
  function factsFromSave(o) {
    var f = freshFacts();
    if (!o || typeof o !== "object") return f;
    if (o.rounds && typeof o.rounds === "object") {
      [1, 2, 3].forEach(function (r) {
        var rb = o.rounds[r], b = rb && rb.biggest;
        if (b && Number.isInteger(b.seat) && typeof b.amt === "number" && typeof b.cat === "string")
          f.rounds[r] = { biggest: { seat: b.seat, amt: b.amt, cat: b.cat } };
      });
    }
    if (Array.isArray(o.qd)) o.qd.forEach(function (n, i) { if (i < 4 && typeof n === "number" && n > 0) f.qd[i] = Math.floor(n); });
    if (o.seen && typeof o.seen === "object") Object.keys(o.seen).forEach(function (k) { f.seen[k] = 1; });
    return f;
  }
  function noteFacts(facts, round, gains, qdSeat, cat) {
    if (!facts) return;
    var rf = facts.rounds[round] || (facts.rounds[round] = { biggest: null });
    Object.keys(gains || {}).forEach(function (k) {
      var amt = gains[k];
      if (amt > 0 && (!rf.biggest || amt > rf.biggest.amt)) rf.biggest = { seat: Number(k), amt: amt, cat: cat };
    });
    if (qdSeat >= 0 && facts.qd[qdSeat] != null) facts.qd[qdSeat]++;
  }
  /* ================= Pass N1 — THE REPORT CARD (the recorder) =====
     Four per-seat facts kept through the night and read back at
     the finale — recorded facts only, the Intermission's rule: a
     fact that wasn't recorded doesn't appear. The raw tally per
     seat: cats {cat -> {amt, n, first}} (money banked there, banks
     there, the settled-question number of the first bank there),
     fastest (the quickest correct lock-in, in the table clock's
     own seconds, read off the mark's stamp in cur.lockTimes — the
     very record the photo-finish strip reads), biggest (the
     largest settled single-question gain), peak (the highest run
     the streak settlement ever left standing). Written ONLY by
     noteReport, in the reveal's single commit, from the same
     gains the scores took — the Decider never reaches it (its
     reveal returns before the money moves). The online referee
     keeps the identical tallies in the room and derives the
     identical card (reportFor there, deriveReport here — one
     definition: most money, then most banks, then earliest). */
  function freshReportSeat() { return { cats: {}, fastest: null, biggest: 0, peak: 0 }; }
  function reportFromSave(o, n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(freshReportSeat());
    if (!Array.isArray(o)) return out;
    o.forEach(function (s, ix) {
      if (ix >= n || !s || typeof s !== "object") return;
      var st = out[ix];
      if (s.cats && typeof s.cats === "object") Object.keys(s.cats).forEach(function (cat) {
        var c = s.cats[cat];
        if (c && typeof c.amt === "number" && c.amt > 0 && Number.isInteger(c.n) && c.n > 0 && Number.isInteger(c.first) && c.first >= 1)
          st.cats[cat] = { amt: Math.floor(c.amt), n: c.n, first: c.first };
      });
      if (typeof s.fastest === "number" && s.fastest >= 0) st.fastest = s.fastest;
      if (typeof s.biggest === "number" && s.biggest > 0) st.biggest = Math.floor(s.biggest);
      if (typeof s.peak === "number" && s.peak > 0) st.peak = Math.floor(s.peak);
    });
    return out;
  }
  function deriveReport(st) {
    if (!st || typeof st !== "object") return { best: null, fastest: null, biggest: 0, peak: 0 };
    var best = null;
    Object.keys(st.cats || {}).forEach(function (cat) {
      var c = st.cats[cat];
      if (!c || !(c.amt > 0)) return;
      if (!best || c.amt > best.amt || (c.amt === best.amt && (c.n > best.n || (c.n === best.n && c.first < best.first))))
        best = { cat: cat, amt: c.amt, n: c.n, first: c.first };
    });
    return {
      best: best ? { cat: best.cat, amt: best.amt } : null,
      fastest: (typeof st.fastest === "number") ? st.fastest : null,
      biggest: st.biggest || 0,
      peak: st.peak || 0,
      lost: st.lost || 0
    };
  }
  function noteReport(c, gains, so) {
    if (!G || !Array.isArray(G.report)) return;
    var seq = (G.reportSeq = (G.reportSeq || 0) + 1);
    G.players.forEach(function (p, i) {
      var st = G.report[i];
      if (!st) return;
      var pk = so && so.streakOut ? so.streakOut[i] : null;
      if (typeof pk === "number" && pk > st.peak) st.peak = pk;
      var gain = gains ? (gains[i] || 0) : 0;
      if (gain > 0) {
        if (gain > st.biggest) st.biggest = gain;
        if (c.cat) {
          var e = st.cats[c.cat] || (st.cats[c.cat] = { amt: 0, n: 0, first: 0 });
          if (!e.n) e.first = seq;
          e.amt += gain; e.n++;
        }
        /* the mark's own stamp is the lock moment — house seats
           carry their simulated stamp from the same record */
        if (c.lockTimes && typeof c.lockTimes[i] === "number" && c.lockTimes[i] >= 0
          && (st.fastest == null || c.lockTimes[i] < st.fastest)) st.fastest = c.lockTimes[i];
      }
      /* Jeopardy (Pass 2): the night's debit column — what this
         seat's failed Big Finish bets cost, floored deductions
         as settled, read off the question's own record */
      var loss = c.betLoss ? (c.betLoss[i] || 0) : 0;
      if (loss > 0) st.lost = (st.lost || 0) + loss;
    });
  }
  /* the server's derived entry, in the renderer's own units
     (fastest in seconds) — one card shape for every screen */
  function reportView(entry) {
    if (!entry || typeof entry !== "object") return null;
    return {
      best: entry.best || null,
      fastest: (typeof entry.fastestMs === "number") ? entry.fastestMs / 1000 : null,
      biggest: entry.biggest || 0,
      peak: entry.peak || 0,
      lost: entry.lost || 0
    };
  }
  /* the facts a derived card actually holds, in reading order —
     each present only if it was recorded. A peak of one is a
     bank, not a streak, so the run is told from two. */
  function reportFactsOf(d) {
    var out = [];
    if (!d) return out;
    if (d.best) out.push({ k: "BEST", full: "BEST CATEGORY", v: d.best.cat + " " + money(d.best.amt) });
    if (d.fastest != null) out.push({ k: "FASTEST HAND", full: "FASTEST HAND", v: (Math.round(d.fastest * 10) / 10).toFixed(1) + "s" });
    if (d.biggest > 0) out.push({ k: "BIGGEST BANK", full: "BIGGEST BANK", v: money(d.biggest) });
    if (d.lost > 0) out.push({ k: "LOST IN THE FINISH", full: "LOST IN THE BIG FINISH", v: money(d.lost) });
    if (d.peak >= 2) out.push({ k: "HOTTEST STREAK", full: "HOTTEST STREAK", v: String(d.peak) });
    return out;
  }
  /* The Awards Board (2026-11-13, Jimmy's call — "the report card
     is all crammed in there. Fix it all"): the per-seat fact rows
     are retired. The card now prints the night's four HONOURS —
     one line per honour, whoever holds it, however many seats
     played — so the closing card is four composed lines instead
     of four facts times every seat poured into the leftover
     corner of the busiest screen in the game. Same recorded
     tallies, same derivation underneath (reportFactsOf still
     feeds the pad and the share flourish); only the telling
     changed. A tie prints every holder. An honour nobody earned
     is simply not on the board. */
  function reportAwardsOf(rows) {
    function holders(val, mode) {
      var best = null;
      rows.forEach(function (r) {
        if (!r.d) return;
        var v = val(r.d);
        if (v == null) return;
        if (best === null || (mode === "min" ? v < best : v > best)) best = v;
      });
      if (best === null) return null;
      return rows.filter(function (r) { return r.d && val(r.d) === best; });
    }
    function fmtFast(x) { return (Math.round(x * 10) / 10).toFixed(1) + "s"; }
    var out = [];
    var h;
    h = holders(function (d) { return d.best ? d.best.amt : null; }, "max");
    if (h) out.push({ k: "BEST CATEGORY", winners: h.map(function (r) { return { name: r.name, v: r.d.best.cat + " " + money(r.d.best.amt) }; }) });
    h = holders(function (d) { return d.fastest; }, "min");
    if (h) out.push({ k: "FASTEST HAND", winners: h.map(function (r) { return { name: r.name, v: fmtFast(r.d.fastest) }; }) });
    h = holders(function (d) { return d.biggest > 0 ? d.biggest : null; }, "max");
    if (h) out.push({ k: "BIGGEST BANK", winners: h.map(function (r) { return { name: r.name, v: money(r.d.biggest) }; }) });
    h = holders(function (d) { return d.peak >= 2 ? d.peak : null; }, "max");
    if (h) out.push({ k: "HOTTEST STREAK", winners: h.map(function (r) { return { name: r.name, v: String(r.d.peak) }; }) });
    return out;
  }
  function reportPanelHTML(rows, say, potEntry) {
    var awards = reportAwardsOf(rows);
    /* Pass 4: the pot's honour joins the board when it was
       taken — a fifth line beside the four tally honours */
    if (potEntry) awards = awards.concat([potEntry]);
    var body;
    if (awards.length) {
      body = awards.map(function (a) {
        var who = a.winners.map(function (w) {
          return '<span class="award-win"><b>' + esc(w.name) + '</b> <span class="award-v">' + esc(w.v) + "</span></span>";
        }).join('<span class="report-dot">·</span>');
        return '<div class="award-row"><span class="award-k">' + a.k + '</span><span class="award-who">' + who + "</span></div>";
      }).join("");
    } else {
      /* a night where nobody recorded a thing still gets one
         honest line — voice, never an invented fact */
      body = '<div class="award-row"><span class="award-k">THE NIGHT</span><span class="award-who">' +
        '<span class="award-win report-quiet">a quiet one — nobody troubled the pot</span></span></div>';
    }
    return '<div class="report-card"><div class="report-head">THE REPORT CARD</div>' +
      (say ? '<div class="report-say">' + esc(say) + "</div>" : "") + body + "</div>";
  }
  /* Sterling's one line over the card: when the champion's biggest
     bank is the night's largest, he names that fact and nothing
     else; otherwise the plain introduction */
  function reportSayFor(champName, champD, rows, viaDecider, tnFrag, gdFrag) {
    /* the decider line leads when the night ended in one: it is
       the rarer fact and the final one (proposal 2, above) */
    var line;
    if (viaDecider) line = authoredLine("reportdecider", { name: champName });
    else {
      var night = 0;
      rows.forEach(function (r) { if (r.d && r.d.biggest > night) night = r.d.biggest; });
      if (champD && champD.biggest > 0 && champD.biggest >= night)
        line = authoredLine("reportbig", { name: champName, amount: money(champD.biggest) });
      else line = authoredLine("report", {});
    }
    /* Road-to-9/10 Pass 5: the Tonight Ledger's flagship fact
       rides the spoken line — the night quoted back at its close */
    if (tnFrag) line += " " + tnFrag;
    /* Pass 7: the guest's thread closes the report — the
       fresh rivalry, opened in the book tonight */
    if (gdFrag) line += " " + gdFrag;
    return line;
  }
  /* ================= Pass N3 — SHARE THE NIGHT =================
     The finale becomes a card worth sending: a 1080x1350 portrait
     card composed on a canvas from the facts each screen already
     holds at its finale — the champion and their total exactly as
     the marquee states them (their score alone since Pass 4 —
     the pot prints as its own line, naming its takers), the
     standings as
     the desks show them, the night's biggest bank from the Report
     Card's own tallies, the series line when the night has one.
     Recorded facts only, as always: a drawn online finale crowns
     nobody, so its card crowns nobody, and a pad — which never
     holds the night's series — prints no series line. The game
     posts nothing anywhere: the card leaves through the phone's
     own share sheet, or as a saved PNG where no sheet can take
     it. Each finale builds its data model as it renders and
     leaves it in shareNight; the button only ever opens it. */
  var shareNight = null;   /* the night on show: the card's data model */
  var shareReady = null;   /* Promise<Blob> for the composed card */
  var SHARE_W = 1080, SHARE_H = 1350;
  function shareDateStr() {
    var d = new Date();
    var days = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
    var months = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
    return days[d.getDay()] + ", " + months[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear();
  }
  function shareFileName() {
    var dt = new Date();
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    return "the-gilded-hour-" + dt.getFullYear() + "-" + p2(dt.getMonth() + 1) + "-" + p2(dt.getDate()) + (shareVariant === "winner" ? "-winner" : "") + ".png";
  }
  /* Pass 8 (the winner's share card): the champion's OWN honours,
     from their report row in the Report Card's own terms — the
     category they owned, their biggest bank, their hottest
     streak (the card's threshold: a streak of one is no streak),
     their fastest hand. Null when they hold none of them: a
     champion without an honour has no winner's card to send. */
  function championHonours(d) {
    if (!d) return null;
    var h = {
      best: d.best ? { cat: d.best.cat, amt: d.best.amt } : null,
      biggest: d.biggest > 0 ? d.biggest : 0,
      peak: d.peak >= 2 ? d.peak : 0,
      fastest: (typeof d.fastest === "number") ? d.fastest : null
    };
    return (h.best || h.biggest || h.peak || h.fastest != null) ? h : null;
  }
  /* the night's biggest bank across a set of {name, d} report rows
     (either engine's derivation) — null when nobody banked at all */
  function nightBiggest(rows) {
    var best = null;
    (rows || []).forEach(function (r) {
      if (r && r.d && r.d.biggest > 0 && (!best || r.d.biggest > best.amt)) best = { name: r.name, amt: r.d.biggest };
    });
    return best;
  }
  /* Pass 4: the share card's pot line — the brass belongs to
     the last question's bankers now, and the card says whose
     it was; a card rebuilt without the takers (a pad's) prints
     the amount alone rather than credit the champion */
  function sharePotText(d) {
    if (d.potHouse) return "THE HOUSE KEEPS THE POT — " + money(d.pot);
    if (d.potNames && d.potNames.length === 1 && d.champion && d.potNames[0] === d.champion.name)
      return "★ AND TOOK THE " + money(d.pot) + " POT ★";
    if (d.potNames && d.potNames.length)
      return "★ THE POT — " + money(d.pot) + " TO " + d.potNames.map(function (n) { return String(n).toUpperCase(); }).join(" & ") + " ★";
    return "★ THE POT — " + money(d.pot) + " ★";
  }
  function finishShareData(o) {
    o.date = shareDateStr();
    o.text = o.champion
      ? "★ THE GILDED HOUR — " + o.champion.name + " takes the night with " + money(o.champion.total) + " · " + o.date
      : "★ THE GILDED HOUR — dead level at " + money(o.standings.length ? o.standings[0].score : 0) + ", no crown tonight · " + o.date;
    return o;
  }
  /* the table's card: built inside winnerScreen, where the pot,
     the series line and the verdict are all in hand */
  function shareDataTable(i, potAmt, seriesLine, award) {
    var p = G.players[i];
    var order = G.players.map(function (pp, ii) { return ii; }).sort(function (a, b) { return G.players[b].score - G.players[a].score; });
    var rows = order.map(function (ii) { return { name: G.players[ii].name, d: deriveReport(G.report ? G.report[ii] : null) }; });
    return finishShareData({
      champion: { name: p.name, seat: i, total: p.score, house: p.house != null, honours: championHonours(deriveReport(G.report ? G.report[i] : null)) },
      pot: potAmt || 0,
      potNames: award && !award.house ? award.seats.map(function (ii) { return G.players[ii].name; }) : null,
      potHouse: !!(award && award.house),
      standings: order.map(function (ii) { return { name: G.players[ii].name, score: G.players[ii].score, seat: ii }; }),
      seriesLine: seriesLine || null,
      flourish: nightBiggest(rows)
    });
  }
  /* the online host's card: built inside ogWinner — a drawn show
     crowns nobody, but Pass 4's pot answers to the last question,
     not the crown, so its line rides the card either way */
  function shareDataHost(winSeat, hasWinner, potAmt, seriesLine, award) {
    var idxs = [];
    OG.players.forEach(function (p, ii) { if (p) idxs.push(ii); });
    var order = idxs.slice().sort(function (a, b) { return OG.players[b].score - OG.players[a].score; });
    var p = OG.players[winSeat];
    var rows = OG.report ? order.map(function (ii) { return { name: OG.players[ii].name, d: reportView(OG.report[ii]) }; }) : [];
    return finishShareData({
      champion: hasWinner ? { name: p.name, seat: winSeat, total: p.score, house: false, honours: championHonours(OG.report ? reportView(OG.report[winSeat]) : null) } : null,
      pot: potAmt || 0,
      potNames: award && !award.house ? award.seats.map(function (ii) { return OG.players[ii].name; }) : null,
      potHouse: !!(award && award.house),
      standings: order.map(function (ii) { return { name: OG.players[ii].name, score: OG.players[ii].score, seat: ii }; }),
      seriesLine: seriesLine || null,
      flourish: nightBiggest(rows)
    });
  }
  /* the pad's card: everything it prints is on its ended snapshot
     — the champion its own screen names (a decider's pick, else a
     lone leader; a dead level crowns nobody), the pot the room
     reports, and the referee's full report card, which at the
     ended phase the room deals to every screen alike — so the
     night's biggest bank is a fact the pad honestly holds. The
     series is the host device's book, never the pad's: no line. */
  function jpShareData() {
    var s = JP && JP.snap;
    if (!s) return null;
    var seats = [];
    s.players.forEach(function (p, ii) { if (p) seats.push(ii); });
    var champSeat = null;
    if (s.lastReveal && s.lastReveal.decider && s.lastReveal.deciderWinner != null && s.players[s.lastReveal.deciderWinner]) champSeat = s.lastReveal.deciderWinner;
    else if (seats.length) {
      var mx = Math.max.apply(null, seats.map(function (ii) { return s.players[ii].score; }));
      var tops = seats.filter(function (ii) { return s.players[ii].score === mx; });
      if (tops.length === 1) champSeat = tops[0];
    }
    var order = seats.slice().sort(function (a, b) { return s.players[b].score - s.players[a].score; });
    var rows = s.report ? order.map(function (ii) { return { name: s.players[ii].name, d: reportView(s.report[ii]) }; }) : [];
    var cp = champSeat != null ? s.players[champSeat] : null;
    return finishShareData({
      champion: cp ? { name: cp.name, seat: champSeat, total: cp.score, house: false, honours: championHonours(s.report ? reportView(s.report[champSeat]) : null) } : null,
      /* Pass 4: the pad's snapshot carries the pot's size but not
         its takers — the card prints the brass without a name
         rather than credit it to the champion by default */
      pot: s.pot || 0,
      potNames: null,
      potHouse: false,
      standings: order.map(function (ii) { return { name: s.players[ii].name, score: s.players[ii].score, seat: ii }; }),
      seriesLine: null,
      flourish: nightBiggest(rows)
    });
  }
  /* one medallion, drawn from the game's own SVG: serialized with
     an explicit size (the bare string carries only a viewBox) into
     a same-origin blob — the canvas it lands on stays clean and
     exportable, which the toBlob in composeShareCard proves */
  function shareMedallionImage(name, seat) {
    return new Promise(function (resolve) {
      var svg = medallionSVG(name, seat).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" ');
      var url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }
  function drawShareCard(d, av) {
    var cv = $("shareCanvas");
    if (!cv) return;
    var ctx = cv.getContext("2d");
    var W = SHARE_W, CX = W / 2;
    var F = "Fredoka, 'Arial Rounded MT Bold', sans-serif";
    var FM = "'GHTab', " + F;
    function centered(txt, y, font, fill, ls) {
      ctx.font = font; ctx.fillStyle = fill; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.shadowColor = "transparent"; ctx.shadowOffsetY = 0;
      try { ctx.letterSpacing = ls || "0px"; } catch (e) {}
      ctx.fillText(txt, CX, y);
      try { ctx.letterSpacing = "0px"; } catch (e) {}
    }
    function fitPx(txt, base, maxW, weight, fam) {
      var px = base;
      ctx.font = weight + " " + px + "px " + fam;
      while (px > 20 && ctx.measureText(txt).width > maxW) { px -= 4; ctx.font = weight + " " + px + "px " + fam; }
      return px;
    }
    function goldGrad(y0, y1) {
      var g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, "#F6EBCB"); g.addColorStop(0.55, "#E2B76B"); g.addColorStop(1, "#DFAF63");
      return g;
    }
    /* the room itself: deep plum, warmer at the heart */
    var bg = ctx.createLinearGradient(0, 0, 0, SHARE_H);
    bg.addColorStop(0, "#0A1730"); bg.addColorStop(0.45, "#0C1930"); bg.addColorStop(1, "#060E1D");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, SHARE_H);
    var glow = ctx.createRadialGradient(CX, 430, 60, CX, 430, 660);
    glow.addColorStop(0, "rgba(226,183,107,.20)"); glow.addColorStop(1, "rgba(226,183,107,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, SHARE_H);
    /* the brass frame, double-ruled like the marquee's */
    ctx.strokeStyle = "#C9A962"; ctx.lineWidth = 4; ctx.strokeRect(36, 36, W - 72, SHARE_H - 72);
    ctx.strokeStyle = "rgba(255,183,58,.45)"; ctx.lineWidth = 2; ctx.strokeRect(54, 54, W - 108, SHARE_H - 108);
    /* the masthead */
    centered("THE", 148, "600 30px " + F, "#FFF6E8", "14px");
    ctx.shadowColor = "#27436E"; ctx.shadowOffsetY = 5;
    centered("GILDED HOUR", 244, "700 96px " + F, goldGrad(160, 248));
    ctx.shadowColor = "transparent"; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = "rgba(201,169,98,.85)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(228, 294); ctx.lineTo(474, 294); ctx.moveTo(606, 294); ctx.lineTo(852, 294); ctx.stroke();
    centered("★", 310, "38px " + F, "#E9CD8A");
    centered("FINAL RESULT", 356, "700 30px " + F, "#F6EBCB", "7px");
    centered(d.date, 400, "500 29px " + F, "rgba(255,246,232,.78)", "2px");
    var cursor;
    if (d.champion) {
      if (av.champ) {
        ctx.save();
        ctx.beginPath(); ctx.arc(CX, 530, 104, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(av.champ, CX - 104, 530 - 104, 208, 208);
        ctx.restore();
        ctx.beginPath(); ctx.arc(CX, 530, 104, 0, Math.PI * 2);
        ctx.strokeStyle = "#E9CD8A"; ctx.lineWidth = 5; ctx.stroke();
      }
      centered(d.champion.house ? "★ HOUSE WIN ★" : "★ CHAMPION ★", 700, "700 30px " + F, "#E9CD8A", "6px");
      var nameUp = d.champion.name.toUpperCase();
      var npx = fitPx(nameUp, 66, 872, "700", F);
      centered(nameUp, 768, "700 " + npx + "px " + F, "#FFF6E8");
      var tot = money(d.champion.total);
      var tpx = fitPx(tot, 96, 820, "700", FM);
      ctx.shadowColor = "#27436E"; ctx.shadowOffsetY = 4;
      centered(tot, 862, "700 " + tpx + "px " + FM, goldGrad(786, 866));
      ctx.shadowColor = "transparent"; ctx.shadowOffsetY = 0;
      cursor = 916;
      if (d.pot > 0) {
        var potTxt = sharePotText(d);
        var ppx = fitPx(potTxt, 36, 872, "700", F);
        centered(potTxt, cursor + 20, "700 " + ppx + "px " + F, "#F6EBCB");
        cursor += 76;
      }
    } else {
      ctx.shadowColor = "#27436E"; ctx.shadowOffsetY = 5;
      centered("DEAD LEVEL", 548, "700 88px " + F, goldGrad(478, 552));
      ctx.shadowColor = "transparent"; ctx.shadowOffsetY = 0;
      centered("NO CROWN TONIGHT — THE TABLE STANDS MATCHED AT " + money(d.standings.length ? d.standings[0].score : 0), 606, "500 30px " + F, "rgba(255,246,232,.85)");
      cursor = 668;
      /* Pass 4: a drawn show still had a last question — the
         pot's line stands even when the crown's doesn't */
      if (d.pot > 0) {
        var potTxt2 = sharePotText(d);
        var ppx2 = fitPx(potTxt2, 36, 872, "700", F);
        centered(potTxt2, cursor + 20, "700 " + ppx2 + "px " + F, "#F6EBCB");
        cursor += 76;
      }
    }
    /* Queue Pass 16 (2026-11-22): the stack used to run on fixed
       pitches, so the fullest night (pot, four standings, a
       flourish and a series line) dealt its series line at 1324 —
       below the inner frame's bottom rule (1296) and past the
       footer line fixed at 1282. The stack now measures itself
       before it paints: when the projected last baseline would
       pass 1244, the standings pitch tightens (58 toward a 44
       floor), then the flourish advance and the standings tail
       give, until the whole stack stands inside the frame.
       Ordinary nights keep the original geometry exactly. */
    var pitch = 58, tail = 18, flAdv = 66;
    (function fitStack() {
      function lastBase() {
        var c = cursor + d.standings.length * pitch + tail;
        if (d.flourish) return d.seriesLine ? c + flAdv + 16 : c + 16;
        if (d.seriesLine) return c + 16;
        return cursor + (d.standings.length - 1) * pitch;
      }
      while (lastBase() > 1244 && pitch > 44) pitch -= 2;
      while (lastBase() > 1244 && flAdv > 50) flAdv -= 4;
      while (lastBase() > 1244 && tail > 8) tail -= 2;
    })();
    /* the standings, in the order the night left them */
    d.standings.forEach(function (r, k) {
      var base = cursor + k * pitch;
      var isChamp = !!d.champion && r.seat === d.champion.seat;
      var img = av.rows[k];
      if (img) {
        ctx.save();
        ctx.beginPath(); ctx.arc(126, base - 14, 21, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(img, 105, base - 36, 42, 42);
        ctx.restore();
        ctx.beginPath(); ctx.arc(126, base - 14, 21, 0, Math.PI * 2);
        ctx.strokeStyle = isChamp ? "#E9CD8A" : "rgba(233,205,138,.45)"; ctx.lineWidth = 2; ctx.stroke();
      }
      ctx.textBaseline = "alphabetic"; ctx.shadowColor = "transparent"; ctx.shadowOffsetY = 0;
      ctx.fillStyle = isChamp ? "#F6EBCB" : "rgba(255,246,232,.6)";
      ctx.font = "700 36px " + F; ctx.textAlign = "left";
      ctx.fillText((k + 1) + ".", 168, base);
      ctx.fillStyle = isChamp ? "#F6EBCB" : "#FFF6E8";
      var spx = fitPx(r.name.toUpperCase(), 38, 560, "700", F);
      ctx.font = "700 " + spx + "px " + F;
      ctx.fillText(r.name.toUpperCase(), 226, base);
      ctx.fillStyle = isChamp ? goldGrad(base - 34, base) : "#FFF6E8";
      ctx.font = "700 40px " + FM; ctx.textAlign = "right";
      ctx.fillText(money(r.score), 936, base);
    });
    cursor += d.standings.length * pitch + tail;
    /* the flourish: the night's biggest bank, from the same
       tallies the Report Card reads */
    if (d.flourish) {
      var fl = "★ BIGGEST BANK OF THE NIGHT — " + money(d.flourish.amt) + " BY " + d.flourish.name.toUpperCase();
      var fpx = fitPx(fl, 34, 880, "700", F);
      centered(fl, cursor + 16, "700 " + fpx + "px " + F, "#E9CD8A");
      cursor += flAdv;
    }
    if (d.seriesLine) {
      var sx = fitPx(d.seriesLine, 31, 880, "700", F);
      centered(d.seriesLine, cursor + 16, "700 " + sx + "px " + F, "#C9A962");
      cursor += 60;
    }
    centered("s6ggrpgrzf-droid.github.io/Gamez/gilded-hour", 1282, "500 23px " + F, "rgba(201,169,98,.8)", "1px");
  }
  /* compose the card: the real letterforms first (the draw waits
     on document.fonts), every needed medallion alongside, then the
     PNG itself — the toBlob is the proof the canvas stayed clean */
  function composeShareCard(d) {
    var av = { champ: null, rows: {} };
    var urls = [];
    var jobs = [];
    function take(key, name, seat) {
      jobs.push(shareMedallionImage(name, seat).then(function (got) {
        if (!got) return;
        urls.push(got.url);
        if (key === "champ") av.champ = got.img; else av.rows[key] = got.img;
      }));
    }
    if (d.champion) take("champ", d.champion.name, d.champion.seat);
    d.standings.forEach(function (r, k) { take(k, r.name, r.seat); });
    var loads = Promise.resolve();
    if (document.fonts && document.fonts.load) {
      loads = Promise.all([
        document.fonts.load("700 90px Fredoka"), document.fonts.load("600 30px Fredoka"),
        document.fonts.load("500 30px Fredoka"), document.fonts.load("700 90px GHTab", "$0")
      ]).catch(function () {});
    }
    var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    return Promise.all([ready, loads].concat(jobs)).then(function () {
      drawShareCard(d, av);
      urls.forEach(function (u) { URL.revokeObjectURL(u); });
      return new Promise(function (resolve) {
        var cv = $("shareCanvas");
        if (cv && cv.toBlob) cv.toBlob(function (b) { resolve(b); }, "image/png");
        else resolve(null);
      });
    });
  }
  /* Pass 8: the WINNER'S card — the same room, frame and
     masthead as the night's card, composed around the champion
     alone: a larger medallion, their total and pot, then their
     own honours one to a line in the Report Card's vocabulary,
     and the series line when the night has one. No standings —
     this is the card the winner sends. It fits by construction:
     the honours are at most four lines, and the last of them
     lands well clear of the footer the night's card crowds. */
  function drawWinnerCard(d) {
    var cv = $("shareCanvas");
    if (!cv) return;
    var ctx = cv.getContext("2d");
    var W = SHARE_W, CX = W / 2;
    var F = "Fredoka, 'Arial Rounded MT Bold', sans-serif";
    var FM = "'GHTab', " + F;
    function centered(txt, y, font, fill, ls) {
      ctx.font = font; ctx.fillStyle = fill; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.shadowColor = "transparent"; ctx.shadowOffsetY = 0;
      try { ctx.letterSpacing = ls || "0px"; } catch (e) {}
      ctx.fillText(txt, CX, y);
      try { ctx.letterSpacing = "0px"; } catch (e) {}
    }
    function fitPx(txt, base, maxW, weight, fam) {
      var px = base;
      ctx.font = weight + " " + px + "px " + fam;
      while (px > 20 && ctx.measureText(txt).width > maxW) { px -= 4; ctx.font = weight + " " + px + "px " + fam; }
      return px;
    }
    function goldGrad(y0, y1) {
      var g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, "#F6EBCB"); g.addColorStop(0.55, "#E2B76B"); g.addColorStop(1, "#DFAF63");
      return g;
    }
    var bg = ctx.createLinearGradient(0, 0, 0, SHARE_H);
    bg.addColorStop(0, "#0A1730"); bg.addColorStop(0.45, "#0C1930"); bg.addColorStop(1, "#060E1D");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, SHARE_H);
    var glow = ctx.createRadialGradient(CX, 430, 60, CX, 430, 660);
    glow.addColorStop(0, "rgba(226,183,107,.20)"); glow.addColorStop(1, "rgba(226,183,107,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, SHARE_H);
    ctx.strokeStyle = "#C9A962"; ctx.lineWidth = 4; ctx.strokeRect(36, 36, W - 72, SHARE_H - 72);
    ctx.strokeStyle = "rgba(255,183,58,.45)"; ctx.lineWidth = 2; ctx.strokeRect(54, 54, W - 108, SHARE_H - 108);
    centered("THE", 148, "600 30px " + F, "#FFF6E8", "14px");
    ctx.shadowColor = "#27436E"; ctx.shadowOffsetY = 5;
    centered("GILDED HOUR", 244, "700 96px " + F, goldGrad(160, 248));
    ctx.shadowColor = "transparent"; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = "rgba(201,169,98,.85)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(228, 294); ctx.lineTo(474, 294); ctx.moveTo(606, 294); ctx.lineTo(852, 294); ctx.stroke();
    centered("★", 310, "38px " + F, "#E9CD8A");
    centered("THE WINNER", 356, "700 30px " + F, "#F6EBCB", "7px");
    centered(d.date, 400, "500 29px " + F, "rgba(255,246,232,.78)", "2px");
    var ch = d.champion;
    return shareMedallionImage(ch.name, ch.seat).then(function (got) {
      if (got) {
        ctx.save();
        ctx.beginPath(); ctx.arc(CX, 548, 110, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(got.img, CX - 110, 548 - 110, 220, 220);
        ctx.restore();
        ctx.beginPath(); ctx.arc(CX, 548, 110, 0, Math.PI * 2);
        ctx.strokeStyle = "#E9CD8A"; ctx.lineWidth = 5; ctx.stroke();
        URL.revokeObjectURL(got.url);
      }
      centered(ch.house ? "★ HOUSE WIN ★" : "★ CHAMPION ★", 716, "700 30px " + F, "#E9CD8A", "6px");
      var nameUp = ch.name.toUpperCase();
      var npx = fitPx(nameUp, 66, 872, "700", F);
      centered(nameUp, 782, "700 " + npx + "px " + F, "#FFF6E8");
      var tot = money(ch.total);
      var tpx = fitPx(tot, 96, 820, "700", FM);
      ctx.shadowColor = "#27436E"; ctx.shadowOffsetY = 4;
      centered(tot, 872, "700 " + tpx + "px " + FM, goldGrad(796, 876));
      ctx.shadowColor = "transparent"; ctx.shadowOffsetY = 0;
      var cursor = 916;
      if (d.pot > 0) {
        var potTxt = ch.house
          ? "THE HOUSE KEEPS THE POT TOO — " + money(d.pot)
          : "★ AND TOOK THE " + money(d.pot) + " POT ★";
        var ppx = fitPx(potTxt, 36, 872, "700", F);
        centered(potTxt, cursor + 20, "700 " + ppx + "px " + F, "#F6EBCB");
        cursor += 76;
      }
      var h = ch.honours || {};
      var lines = [];
      if (h.best) lines.push("★ BEST CATEGORY — " + String(h.best.cat).toUpperCase() + " " + money(h.best.amt));
      if (h.biggest) lines.push("★ BIGGEST BANK — " + money(h.biggest));
      if (h.peak) lines.push("★ HOTTEST STREAK — " + h.peak);
      if (h.fastest != null) lines.push("★ FASTEST HAND — " + (Math.round(h.fastest * 10) / 10).toFixed(1) + "s");
      lines.forEach(function (ln) {
        var lpx = fitPx(ln, 33, 880, "700", F);
        centered(ln, cursor + 44, "700 " + lpx + "px " + F, "#E9CD8A");
        cursor += 54;
      });
      if (d.seriesLine) {
        var sx = fitPx(d.seriesLine, 31, 880, "700", F);
        centered(d.seriesLine, cursor + 52, "700 " + sx + "px " + F, "#C9A962");
      }
      centered("s6ggrpgrzf-droid.github.io/Gamez/gilded-hour", 1282, "500 23px " + F, "rgba(201,169,98,.8)", "1px");
    });
  }
  function composeWinnerCard(d) {
    var loads = Promise.resolve();
    if (document.fonts && document.fonts.load) {
      loads = Promise.all([
        document.fonts.load("700 90px Fredoka"), document.fonts.load("600 30px Fredoka"),
        document.fonts.load("500 30px Fredoka"), document.fonts.load("700 90px GHTab", "$0")
      ]).catch(function () {});
    }
    var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
    return Promise.all([ready, loads]).then(function () {
      return drawWinnerCard(d);
    }).then(function () {
      return new Promise(function (resolve) {
        var cv = $("shareCanvas");
        if (cv && cv.toBlob) cv.toBlob(function (b) { resolve(b); }, "image/png");
        else resolve(null);
      });
    });
  }
  /* which card the sheet currently shows — the night's, or the
     winner's. The winner's is offered only when the night
     crowned a champion who holds an honour. */
  var shareVariant = "night";
  function winnerCardOffered() {
    return !!(shareNight && shareNight.champion && shareNight.champion.honours);
  }
  function paintShareTabs() {
    var tabs = $("shareTabs");
    if (tabs) tabs.classList.toggle("hidden", !winnerCardOffered());
    var tn = $("shareTabNight"), tw = $("shareTabWinner");
    if (tn) tn.classList.toggle("on", shareVariant === "night");
    if (tw) tw.classList.toggle("on", shareVariant === "winner");
  }
  function setShareVariant(v) {
    if (!shareNight || v === shareVariant) return;
    if (v === "winner" && !winnerCardOffered()) return;
    shareVariant = v;
    shareReady = v === "winner" ? composeWinnerCard(shareNight) : composeShareCard(shareNight);
    paintShareTabs();
  }
  function openShareNight() {
    if (!shareNight) return;
    Snd.ensure();
    shareVariant = "night";
    shareReady = composeShareCard(shareNight);
    paintShareTabs();
    var go = $("shareGo");
    if (go) go.classList.toggle("hidden", !(navigator.share || navigator.canShare));
    $("shareOverlay").classList.remove("hidden");
  }
  function closeShareNight() { var ov = $("shareOverlay"); if (ov) ov.classList.add("hidden"); }
  function saveShareImage() {
    if (!shareReady) return;
    shareReady.then(function (blob) {
      if (!blob) return;
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = shareFileName();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    });
  }
  function shareGoNow() {
    if (!shareNight || !shareReady) return;
    var d = shareNight;
    shareReady.then(function (blob) {
      var file = null;
      try { if (blob) file = new File([blob], shareFileName(), { type: "image/png" }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: "The Gilded Hour", text: d.text }).catch(function () {});
      } else if (navigator.share) {
        /* the sheet without file support still carries the night —
           in words — and the image stays one tap away on SAVE */
        navigator.share({ title: "The Gilded Hour", text: d.text }).catch(function () {});
      } else saveShareImage();
    });
  }
  $("shareGo").addEventListener("click", shareGoNow);
  $("shareSave").addEventListener("click", saveShareImage);
  $("shareClose").addEventListener("click", closeShareNight);
  var stN = $("shareTabNight"), stW = $("shareTabWinner");
  if (stN) stN.addEventListener("click", function () { setShareVariant("night"); });
  if (stW) stW.addEventListener("click", function () { setShareVariant("winner"); });
  function joinNames(names) {
    if (names.length <= 1) return names.join("");
    if (names.length === 2) return names[0] + " and " + names[1];
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }
  /* Dynamics pass D2 — Second Wind: who earns a Cut Two back at
     a break. Pure over the same normalised seats the card is
     composed from: every seat tied for last whose count stands
     below its STARTING count (Pass N2: seats carry the count,
     and the start is the caller's — one under the plain rule,
     two under Second Cut). A trailer already holding their full
     count is owed nothing — the grant tops up by one toward the
     start, never past it; at a starting count of one this is
     exactly the D2 rule as first dealt. Both engines ask this
     one question (the table of its seats, the online host of
     its mirror of the room — the room itself answers it
     authoritatively when the break message lands). */
  function windSeatsFor(seats, startCount) {
    if (!seats || !seats.length) return [];
    var start = (typeof startCount === "number" && startCount > 0) ? startCount : 1;
    var min = Math.min.apply(null, seats.map(function (s) { return s.score; }));
    return seats.filter(function (s) { return s.score === min && s.cut < start; }).map(function (s) { return s.seat; });
  }
  /* Compose the break from a normalised table — seats:
     [{seat, name, score, cut}] for everyone in the show. Pure: the
     same seats + facts always compose the same card. */
  function breakView(seats, facts, doneRound, pot, windNames, rules, cbFrag) {
    var sorted = seats.slice().sort(function (a, b) { return b.score - a.score || a.seat - b.seat; });
    var top = sorted[0], second = sorted.length > 1 ? sorted[1] : null;
    var tiedTop = sorted.filter(function (s) { return s.score === top.score; });
    var leaderLine, leaderFrag;
    if (tiedTop.length > 1) {
      var tn = joinNames(tiedTop.map(function (s) { return s.name; }));
      leaderLine = "Dead level at the top — " + tn + " matched on " + money(top.score) + ".";
      leaderFrag = "it is dead level at the top — " + tn + " matched on " + money(top.score);
    } else if (second) {
      leaderLine = top.name + " leads — " + money(top.score - second.score) + " clear of " + second.name + ".";
      leaderFrag = top.name + " leads " + second.name + " by " + money(top.score - second.score);
    } else {
      leaderLine = top.name + " leads on " + money(top.score) + ".";
      leaderFrag = top.name + " leads on " + money(top.score);
    }
    var rb = facts && facts.rounds ? facts.rounds[doneRound] : null;
    var big = rb && rb.biggest ? rb.biggest : null;
    var bigSeat = big ? (seats.filter(function (s) { return s.seat === big.seat; })[0] || null) : null;
    var bankLine = (big && bigSeat) ? bigSeat.name + " — " + money(big.amt) + " on " + big.cat + ", the biggest bank of the round." : null;
    var qdLine = null, qdFrag = "";
    if (facts && facts.qd) {
      var qmax = Math.max.apply(null, facts.qd);
      if (qmax > 0) {
        var qNames = seats.filter(function (s) { return facts.qd[s.seat] === qmax; }).map(function (s) { return s.name; });
        if (qNames.length === 1) {
          qdLine = qNames[0] + " owns the quick-draw — " + qmax + (qmax === 1 ? " first-and-right bonus" : " first-and-right bonuses") + " so far.";
          qdFrag = qNames[0] + " is first-and-rightest, with " + qmax + (qmax === 1 ? " quick-draw bonus" : " quick-draw bonuses");
        } else if (qNames.length > 1) {
          qdLine = joinNames(qNames) + " share the quick-draw — " + qmax + " apiece.";
          qdFrag = joinNames(qNames) + " share the quick-draw honours";
        }
      }
    }
    var holders = seats.filter(function (s) { return s.cut; }), spent = seats.filter(function (s) { return !s.cut; });
    var cutLine;
    /* Pass N2: under Second Cut the pockets hold two apiece, and
       the row says so — a holder may also have spent one. Under
       the plain rule the wording is the D2 row, unchanged. */
    if (rules && rules.secondCut) {
      if (!spent.length) cutLine = "Nobody has spent both — every pocket still holds a blade.";
      else if (!holders.length) cutLine = "All spent, both apiece — the scissors are put away for the night.";
      else cutLine = joinNames(holders.map(function (s) { return s.name; })) + (holders.length === 1 ? " still holds a blade" : " still hold a blade") +
        " · " + joinNames(spent.map(function (s) { return s.name; })) + (spent.length === 1 ? " has spent both." : " have spent both.");
    }
    else if (!spent.length) cutLine = "Nobody has spent one — every blade is still in its pocket.";
    else if (!holders.length) cutLine = "All spent — the scissors are put away for the night.";
    else cutLine = joinNames(holders.map(function (s) { return s.name; })) + (holders.length === 1 ? " still holds one" : " still hold theirs") +
      " · " + joinNames(spent.map(function (s) { return s.name; })) + (spent.length === 1 ? " has spent theirs." : " have spent theirs.");
    var trailer = sorted[sorted.length - 1];
    var tGap = top.score - trailer.score;
    var cap = Math.min(5, 3 + Math.floor(Math.max(0, tGap) / 1000));
    var tease;
    if (doneRound === 1) {
      tease = "Double Money is next — every value doubles, and the round closes with the ★ Headline Question: twice the money, half the clock.";
    } else {
      tease = "The Big Finish is next — three questions, chips committed in the open, and a miss costs real money: half the stake, and on the last question all of it and more." +
        (tGap === 0 ? " Dead level from first to last — nobody trails, so the Long Shot sleeps: three chips is everyone's cap."
          : cap > 3 ? " " + trailer.name + " trails by " + money(tGap) + " — the Long Shot lets a trailer ride up to " + cap + " chips."
            : " " + trailer.name + " trails by " + money(tGap) + " — not far enough to wake the Long Shot: three chips is the cap.");
    }
    /* Sterling shrink Pass 2: the recap opens on the facts —
       the rotating ceremonial opener is gone, and so is the
       'Refill something' closer below. What remains is the
       standings, the round's biggest bank, the pot and the
       Tonight Ledger's fragment: reporting, not oratory. */
    var recap = leaderFrag + ".";
    if (big && bigSeat) recap += " The round's biggest bank was " + bigSeat.name + "'s — " + money(big.amt) + " on " + big.cat + ".";
    else recap += " Nobody banked a thing that round — a quiet table, saving its noise.";
    if (qdFrag) recap += " And " + qdFrag + ".";
    /* Dynamics pass D1: the pot is a recorded fact of the night,
       told like the rest — and, like an unbanked round, it is
       simply absent while it stands at nothing */
    var potLine = (typeof pot === "number" && pot > 0) ? "The pot stands at " + money(pot) + " — the last question plays for it." : null;
    if (potLine) recap += " " + potLine;
    /* Dynamics pass D2: a granted Second Wind is a recorded fact
       of the break, told like the rest — the granted names are
       handed in by whichever engine granted, and the row is
       simply absent when the standings granted nothing. The CUT
       TWO row above already reads the post-grant seats, so this
       row is the explanation, not a second account. */
    var windLine = (windNames && windNames.length)
      ? joinNames(windNames) + (windNames.length === 1 ? " gets" : " get") + " their Cut Two back."
      : null;
    /* Road-to-9/10 Pass 5: Sterling's callback — the Tonight
       Ledger's freshest story, told in the recap's own grammar,
       handed in by whichever engine is at the break */
    if (cbFrag) recap += " " + cbFrag;
    return {
      leaderLine: leaderLine, bankLine: bankLine, qdLine: qdLine, cutLine: cutLine, potLine: potLine, windLine: windLine,
      /* Pass N2: the night's rules, named on the card in one
         quiet line — present only while a rule is in force,
         omitted entirely under the plain game */
      rulesLine: rulesActive(rules) ? rulesCapsText(rules) : null,
      tease: tease, recap: recap, cap: cap, nextRound: doneRound + 1
    };
  }
  function breakCardHTML(view, btnId) {
    function row(k, v) { return v ? '<div class="fact-row"><span class="fact-k">' + k + '</span><span class="fact-v">' + esc(v) + "</span></div>" : ""; }
    return '<div class="bumper break-card"><div class="round-kicker">THE GILDED HOUR · THE INTERMISSION</div>' +
      '<div class="round-title">THE STORY SO FAR</div>' +
      '<div class="fact-list">' +
      row("THE LEADER", view.leaderLine) + row("BIGGEST BANK", view.bankLine) +
      row("QUICK-DRAW", view.qdLine) + row("THE POT", view.potLine) + row("CUT TWO", view.cutLine) +
      row("SECOND WIND", view.windLine) + row("HOUSE RULES", view.rulesLine) +
      "</div>" +
      '<p class="round-text break-tease">' + esc(view.tease) + "</p>" +
      (btnId ? '<button class="btn-gold" id="' + btnId + '">' + (view.nextRound === 2 ? "BEGIN ROUND TWO" : "BEGIN THE BIG FINISH") + "</button>" : "") + "</div>";
  }
  function tableBreakSeats() {
    /* Pass N2: the seats carry the token COUNT now — breakView's
       holders/spent reading is the same truth at any count, and
       windSeatsFor measures the count against the show's start */
    return G.players.map(function (p, i) { return { seat: i, name: p.name, score: p.score, cut: p.cut }; });
  }
  /* the break at the table: G.round has already advanced, so the
     round just played is G.round - 1 — at entry and on a resume
     alike, which is what makes the repaint identical */
  function paintIntermission() {
    setPlot("house"); /* Graphics Pass 2: the break rests at house light */
    curtainEnsureClosed(); /* Graphics Pass 1: the break is a front-of-curtain card */
    stagePhase("intermission");
    seatsVisible(false); /* the break rests without the desks, as before */
    audDecider(false); /* V4: the break rests — no hush survives into it */
    setLight(G.round === 2 ? "open" : "hot"); /* the finished round's light — the break rests in it */
    /* Dynamics pass D2: this break's grant, retold from its
       record — the same seats, the same drawn words, on the
       first paint and on a resume alike */
    var wb = (G.windBreak && G.windBreak.round === G.round - 1 && G.windBreak.seats.length) ? G.windBreak : null;
    var view = breakView(tableBreakSeats(), G.facts, G.round - 1, G.pot || 0,
      wb ? wb.seats.map(function (si) { return G.players[si].name; }) : null, G.rules,
      tonightBreakFrag(G.tonight, G.round - 1));
    stage(breakCardHTML(view, "btnBreakGo"));
    $("hostLine").textContent = view.recap + (wb && wb.line ? " " + wb.line : "");
    /* Pass 7 (Sterling series memory): at the last break, with
       the Big Finish still to play, Sterling renews the night's
       stakes when the series has come to a point. Composed from
       the stored series, so a repaint or a resume reads the
       identical words. */
    if (G.round === 3 && G.seriesCtx) {
      var stakesT = composeSeriesStakes(liveSeriesFor(G.seriesCtx), G.seriesCtx);
      if (stakesT) $("hostLine").textContent += " " + stakesT;
    }
    $("btnBreakGo").addEventListener("click", function () { roundIntro(); });
    /* (Subtraction Pass II: the last break once rested a beat
       longer for the Declaration's decision; the call is cut,
       so both breaks rest the same standard breath again) */
    autoGo("btnBreakGo", "break:" + G.round, (paceCfg() ? paceCfg().reveal : 6000) * 2, function () { return !!G && G.phase === "intermission"; });
    /* Pass 8: the break's second breath, at the midpoint of
       its rest — the race as it stands when it fires */
    var pulseBreakRound = G.round;
    pulseArm(Math.round(((paceCfg() ? paceCfg().reveal : 6000) * 2) * 0.55),
      function () { return !!G && G.phase === "intermission" && G.round === pulseBreakRound; },
      function () { return pulseStandings(G.players, pulseBreakRound === 2 ? 9 : 3); });
  }
  function beginIntermission() {
    curtainClose(); /* Graphics Pass 1: the curtain falls over the finished round */
    G.phase = "intermission";
    /* Dynamics pass D2 — Second Wind: the grant fires HERE, at
       the moment the break begins — every seat tied for last
       with a spent Cut Two gets it back (house seats included:
       they are seats, and their brains simply hold a token
       again). The tokens are restored in the seats BEFORE the
       card is composed and the save is taken, so the break that
       is painted, saved and resumed is the break that was
       granted; the Sterling words are drawn once, now, and ride
       the state like the golden tease rides its save. */
    /* Pass N2: the grant is one token toward the show's starting
       count — under the plain rule that is the spent trailer's
       one blade back, exactly as D2 dealt it */
    var granted = windSeatsFor(tableBreakSeats(), cutStartOf(G.rules));
    G.windBreak = null;
    if (granted.length) {
      granted.forEach(function (si) { G.players[si].cut = Math.min(G.players[si].cut + 1, cutStartOf(G.rules)); });
      var wNames = granted.map(function (si) { return G.players[si].name; });
      G.windBreak = { round: G.round - 1, seats: granted.slice(), line: authoredLine("wind", { name: joinNames(wNames) }) };
    }
    seatsVisible(false);
    updateTop(); renderSeats();
    paintIntermission();
    saveTableShow();
  }

  function roundIntro() {
    setCam(G.round); /* Graphics Pass 3: the push happens at the round intro */
    setPlot("house"); /* Graphics Pass 2: intros play at house light */
    curtainEnsureClosed(); /* Graphics Pass 1: the intro card hangs on the closed curtain */
    G.phase = "intro"; stagePhase("intro"); setLight(G.round === 1 ? "open" : G.round === 2 ? "hot" : "vault");
    seatsVisible(false);
    updateTop(); renderSeats();
    var titles = { 1: "THE WARM-UP", 2: "DOUBLE MONEY", 3: "THE BIG FINISH" };
    /* Designer's pass P6 (2026-11-11, Jimmy's pick — shape B,
       the ledger): the bumper's wall of prose is now ruled rows
       in the break card's dress. Every fact from the old
       paragraphs survives, one per row; the online game's intro
       keeps its own phone-flavoured text, untouched. */
    var rows = {
      1: [["Questions", "Six — everybody answers every one"],
          ["The wheel", "Sterling spins the category"],
          ["The pay", "$100 easy · $200 medium · $300 hard"],
          ["The drain", "The value melts while the room thinks — commit early"],
          ["Cut Two", "One token each — yours for the whole show"],
          ["What it does", "Hold it on a question to see two wrong answers; tap to strike them — your eyes only"],
          ["The fingers", "1, 2, 3 or 4 when the clock stops — right fingers bank"],
          ["Quick-draw", "First right answer in pockets the bonus — $50 in Round 1, $100 in Round 2, $150 in the Big Finish"],
          ["The streak", "Three in a row starts it — Sterling keeps count, and the table keeps score of who's running"],
          ["Closest number", "Twice this round — key in a number, nearest takes it"]],
      2: (G.rules && G.rules.secondCut)
        ? [["The money", "Same game, double — $200 · $400 · $600"],
           ["Cut Two", "Two tokens each — yours for the whole show"],
           ["What it does", "Called before the fingers go up: two wrong answers vanish — from your desk only; the room still sees four"],
           ["The spend", "Spend them like they matter — because they do"],
           ["The Bluff", "One question this round has no written wrong answers — the table invents them. $200 for the truth, $25 for every player your lie fools"],
           ["The Headline", "The round closes with it — double money again, half the clock"]]
        : [["The money", "Same game, double — $200 · $400 · $600"],
           ["Cut Two", "One token each — yours for the whole show"],
           ["What it does", "Called before the fingers go up: two wrong answers vanish — from your desk only; the room still sees four"],
           ["The spend", "Spend it like it's the last one — it is"],
           ["The Bluff", "One question this round has no written wrong answers — the table invents them. $200 for the truth, $25 for every player your lie fools"],
           ["The Headline", "The round closes with it — double money again, half the clock"]],
      3: [["Questions", "Three"],
          ["The bet", "Before each one, bet on yourself out loud — a chip is $100"],
          ["The Long Shot", "Chasing the leader? The further behind you are, the more chips you may ride — up to five"],
          ["The pay", "Get it right and the bet pays in full — no drain, no deductions"],
          ["The risk", "Get it wrong and the bet takes its cut — half your stake"],
          ["The last one", "Question 15 takes everything: a miss costs the whole stake, and a wrong answer costs $300 more"],
          ["The pot", "Everything the table missed sits in the brass — the last question plays for it: its bankers split it, and a table it beats leaves it with the house"]]
    };
    /* Perfectionist fix pass 2 (2026-11-15): the rows are dealt
       into two .fact-col stacks in the markup, so a short stage
       can stand them side by side as real columns (see the fit
       block in the stylesheet) — CSS multicol fragmented the
       flex rows and painted their rules through the labels.
       Taller stages stack the columns back into one ledger. */
    var half = Math.ceil(rows[G.round].length / 2);
    var factCols = [0, 1].map(function (c) {
      return '<div class="fact-col">' + rows[G.round].slice(c * half, c * half + half).map(function (r) {
        return '<div class="fact-row"><span class="fact-k">' + r[0] + '</span><span class="fact-v">' + r[1] + "</span></div>";
      }).join("") + "</div>";
    }).join("");
    stage('<div class="bumper break-card"><div class="round-kicker">ROUND ' + G.round + "</div>" +
      '<div class="round-title">' + titles[G.round] + "</div>" +
      '<div class="fact-list">' + factCols + "</div>" +
      (G.round > 1 ? standingsHTML() : "") +
      '<button class="btn-gold" id="btnRoundGo">' + (G.round === 1 ? "START THE WARM-UP" : G.round === 2 ? "DOUBLE IT" : "TO THE BIG FINISH") + "</button></div>");
    /* Rematch Night: on a series show, Sterling's framing of the
       night owns the Round 1 intro — it waits on this screen for
       the host's tap, where the room can actually read the score.
       Designer pass 5: behind it stands the memory frame — the
       same guests as the last recorded show, whenever that
       night was — spoken the same way, in the same slot */
    if (G.round === 1 && G.seriesLine) hostSayText(G.seriesLine);
    else if (G.round === 1 && G.memoryLine) hostSayText(G.memoryLine);
    else if (G.round === 1 && G.seasonLine) hostSayText(G.seasonLine);
    else if (G.round === 1 && G.rivalryLine) hostSayText(G.rivalryLine);
    else hostQuiet(); /* Shrink Pass 2: no memory to report — no ceremony either; the ledger card teaches the round */
    /* The Golden Question (pass 4): the tease rides the Round 1
       intro — spoken once per show, appended to whichever line
       owns the bubble (the series framing or the round line).
       The words were drawn at show start and ride the save, so a
       resumed intro re-presents them verbatim */
    if (G.round === 1 && G.goldTease) { var hTease = $("hostLine"); if (hTease) hTease.textContent += " " + G.goldTease; }
    /* Pass 7: the audition rides the same bubble, appended to
       whichever line owns the night — the guest is presented
       inside the first five minutes, not discovered later */
    if (G.round === 1 && G.guestLine) { var hGuest = $("hostLine"); if (hGuest) hGuest.textContent += " " + G.guestLine; }
    /* House Players (pass 5): the solo arrangement is named at the
       same intro, appended after the tease — the house is never a
       surprise sprung mid-show */
    if (G.round === 1 && G.soloLine) { var hSolo = $("hostLine"); if (hSolo) hSolo.textContent += " " + G.soloLine; }
    /* The House Rivalry: the memory rides the same bubble, right
       behind the introduction — the past is part of the seating */
    if (G.round === 1 && G.soloRivalLine) { var hRival = $("hostLine"); if (hRival) hRival.textContent += " " + G.soloRivalLine; }
    /* Pass N2 — House Rules: Sterling names the night's toggles
       at the same intro, appended after the tease and the house
       introduction — drawn at show start, ridden by the save,
       so a resumed intro re-presents the identical words */
    if (G.round === 1 && G.rulesLine) { var hRules = $("hostLine"); if (hRules) hRules.textContent += " " + G.rulesLine; }
    $("btnRoundGo").addEventListener("click", function () { nextQuestion(); });
    autoGo("btnRoundGo", "intro:" + G.round, (paceCfg() ? paceCfg().reveal : 6000) + 4000, function () { return !!G && G.phase === "intro"; });
    saveTableShow();
  }
  function nextQuestion() {
    if (G.round === 1 && G.qInRound >= R1_COUNT) { G.round = 2; G.qInRound = 0; beginIntermission(); return; }
    if (G.round === 2 && G.qInRound >= R2_COUNT) { G.round = 3; G.qInRound = 0; beginIntermission(); return; }
    if (G.round === 3 && G.qInRound >= R3_COUNT) { finishShow(); return; }
    var gid = G.guess ? G.guess[G.round + ":" + G.qInRound] : null;
    if (G.round === BLUFF_ROUND && G.qInRound === BLUFF_Q && gid == null) {
      var bid = pickBluff();
      G.cur = bid != null ? makeCur(BANK[bid], "bluff") : makeCur(drawNormal(), "mcq");
    }
    else if (gid != null) G.cur = makeCur(BANK[gid], BANK[gid].kind);
    else if (G.round === 1 && G.qInRound === 2 && nightlyState.data && nightlyState.key === G.showId) G.cur = makeCurServed(nightlyState.data);
    else if (G.qInRound === 0 && roomQForRound(G.round)) {
      /* Research pass 10, grown by Pass 6: a planted room
         question takes its round's first ordinary slot —
         never a guess slot (this branch sits below the guess
         branch), so the night's five guess questions stand
         untouched */
      var plant = roomQForRound(G.round);
      plant.used = true;
      dealtBandNow = null;
      G.cur = makeCur(roomQuestionOf(plant), "mcq");
    }
    else G.cur = makeCur(drawNormal(), "mcq");
    if (G.round === 3) betBeat(); else spinBeat();
  }
  function drawNormal() {
    var pat = G.round === 1 ? R1_BANDS : G.round === 2 ? R2_BANDS : R3_BANDS;
    return drawBand(pat[G.qInRound] || 2);
  }
  /* Pass 6 (road to 9/10): the room writes more of the show.
     Every seat may offer a fact; up to three are planted, one
     per round, and the builder gains a second shape. The
     helpers below are pure and shared by both engines: facts
     are {fact, subject} with names for subjects. */
  function roomFactClean(t) { return String(t || "").trim().replace(/[.?!]+$/, ""); }
  function roomStatement(subject, fact) { return subject + " " + roomFactClean(fact); }
  /* Sterling's fabrications: specific enough to be safely
     false of anyone, in the game's own fallback grammar (the
     'Nobody — Sterling made it up' precedent) — they fill a
     which-shape's board when the room's real facts run short */
  var ROOM_FAB = [
    "once won a regional pie-eating contest",
    "has a tattoo of a lighthouse",
    "was once an extra in a car commercial",
    "keeps a lucky coin from 1974 in a shoe",
    "once auditioned for a boy band",
    "has never seen the sea",
    "won a spelling bee with the word 'chrysanthemum'",
    "once got locked in a museum overnight"
  ];
  function roomHash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  /* The which-shape's wrong answers: the room's OTHER facts
     (about other subjects, distinctly worded) pinned on this
     subject, filled to three with fabrications. Null when
     fewer than two real ones exist — the shape then falls
     back to the who-question */
  function roomWhichWrongs(fact, allFacts) {
    var mine = roomFactClean(fact.fact).toLowerCase();
    var seen = {}, wrongs = [];
    (allFacts || []).forEach(function (f) {
      if (!f || f.subject === fact.subject) return;
      var t = roomFactClean(f.fact);
      var k = t.toLowerCase();
      if (!t || k === mine || seen[k]) return;
      seen[k] = 1;
      wrongs.push(roomStatement(fact.subject, t));
    });
    if (wrongs.length < 2) return null;
    var start = roomHash(fact.subject + "|" + mine) % ROOM_FAB.length;
    for (var i = 0; i < ROOM_FAB.length && wrongs.length < 3; i++) {
      var cand = roomStatement(fact.subject, ROOM_FAB[(start + i) % ROOM_FAB.length]);
      if (wrongs.indexOf(cand) < 0) wrongs.push(cand);
    }
    return wrongs.slice(0, 3);
  }
  /* Round 2 keeps the who-shape it has always had; the outer
     rounds take the which-shape when the room's facts can
     stock its board, and the who-shape when they cannot */
  function roomShapeFor(fact, allFacts, round) {
    if (round === 2) return "who";
    return roomWhichWrongs(fact, allFacts) ? "which" : "who";
  }
  /* Facts are dealt to rounds in the order 2, 1, 3 — a lone
     fact lands where it always has (Round 2's first slot), a
     second joins it in Round 1, a third completes the night
     in the Big Finish, bets and all. Pass 7: on a guest's
     night, a fact ABOUT the guest is dealt first — the
     show's most personal question becomes their introduction
     to the room (the gift) */
  function roomAssignRounds(facts, guestName) {
    var deal = facts.slice();
    if (guestName) {
      for (var gi = 0; gi < deal.length; gi++) {
        if (deal[gi].subject === guestName) { deal.unshift(deal.splice(gi, 1)[0]); break; }
      }
    }
    var order = [2, 1, 3], out = [];
    for (var i = 0; i < deal.length && i < order.length; i++) {
      out.push({ fact: deal[i].fact, subject: deal[i].subject, round: order[i], shape: roomShapeFor(deal[i], facts, order[i]), used: false });
    }
    return out;
  }
  function roomQForRound(round) {
    var list = G && G.roomQs ? G.roomQs : [];
    for (var i = 0; i < list.length; i++) if (list[i].round === round && !list[i].used) return list[i];
    return null;
  }
  function roomQsFromSave(sv) {
    if (sv && Array.isArray(sv.roomQs)) {
      var out = [];
      sv.roomQs.forEach(function (r) {
        if (r && typeof r.fact === "string" && typeof r.subject === "string" && (r.round === 1 || r.round === 2 || r.round === 3)) {
          out.push({ fact: r.fact, subject: r.subject, round: r.round, shape: r.shape === "which" ? "which" : "who", used: !!r.used });
        }
      });
      return out;
    }
    /* a save from before Pass 6 carries the single roomQ —
       it resumes as the Round 2 plant it always was */
    if (sv && sv.roomQ && typeof sv.roomQ.fact === "string" && typeof sv.roomQ.subject === "string") {
      return [{ fact: sv.roomQ.fact, subject: sv.roomQ.subject, round: 2, shape: "who", used: !!sv.roomQ.used }];
    }
    return [];
  }

  /* Research pass 10: the room's question, built in the bank's
     own shape so every downstream path — the melt, Cut Two,
     the quick-draw — treats it as what it is, an
     ordinary medium question. Its answers are the cast's own
     names; a three-handed table borrows Sterling himself as
     the fourth name, which he bears with dignity. Pass 6 adds
     the which-shape: the fact itself is the answer, stated of
     its subject, and the wrong answers are the room's other
     facts pinned on the same name */
  function roomQuestionOf(rq) {
    if (rq.shape === "which") {
      var pool = (G.roomQs || []).map(function (r) { return { fact: r.fact, subject: r.subject }; });
      var ww = roomWhichWrongs(rq, pool);
      if (ww) {
        return {
          id: "roomq", cat: "About This Room", d: 2, diff: "medium",
          q: "Which of these is true of " + rq.subject + "?",
          why: "No archive on this one — it was written in this room, about this room.",
          a: roomStatement(rq.subject, rq.fact), w: ww
        };
      }
    }
    var humans = G.players.filter(function (p) { return p.house == null; }).map(function (p) { return p.name; });
    var wrongs = humans.filter(function (n) { return n !== rq.subject; });
    if (wrongs.length < 3 && wrongs.indexOf("Sterling") < 0) wrongs.push("Sterling");
    if (wrongs.length < 3) {
      /* a two-handed table borrows its remaining names from
         the book — guests this device has hosted before, who
         are fairly wrong answers: they are not in this room.
         An empty book falls back to the honest joke */
      var rec = loadRecords();
      var guests = Object.keys(rec.players || {}).map(function (k) { return rec.players[k]; })
        .sort(function (a, b) { return (b.shows || 0) - (a.shows || 0); });
      for (var gi = 0; gi < guests.length && wrongs.length < 3; gi++) {
        var gn = guests[gi].name;
        if (gn && wrongs.indexOf(gn) < 0 && humans.indexOf(gn) < 0 && gn !== rq.subject) wrongs.push(gn);
      }
    }
    if (wrongs.length < 3) wrongs.push("Nobody — Sterling made it up");
    var fact = String(rq.fact || "").trim().replace(/[.?!]+$/, "");
    return {
      id: "roomq", cat: "About This Room", d: 2, diff: "medium",
      q: "Who in this room " + fact + "?",
      why: "No archive on this one — it was written in this room, about this room.",
      a: rq.subject, w: wrongs.slice(0, 3)
    };
  }
  /* THE BLUFF's draw: a bluff prompt the table has not seen this
     show where one exists, marked seen like every other deal */
  function pickBluff() {
    var ids = [];
    BANK.forEach(function (q, i) { if (q.kind === "bluff") ids.push(i); });
    if (!ids.length) return null;
    var id = pick(stalestOf(ids));
    markSeen(id);
    return id;
  }
  function makeCur(q, kind) {
    var diff = q.diff || "medium";
    var betRound = G.round === 3;
    /* Design pass 2: the Headline folds into the two numbers every
       downstream path already reads — value carries the extra x2 (so
       the display shows the doubled figure natively and callIt banks
       drained x2 through the one earned() path), and clockTotal
       halves (so the drain reaches its 50% floor in half the window;
       the floor itself does not move). */
    var headline = isHeadline(G.round, G.qInRound);
    /* The Golden Question (pass 4) folds in under the Headline's
       EXACT grammar — value x2, clock halved to the same floor —
       through the same two numbers, so callIt banks the drained
       double through the one earned() path for MCQ and guess
       kinds alike, and the streak / quick-draw bonuses stay flat
       on top, as always. The two folds can never stack: the
       golden slot list excludes the Headline's seat by
       construction. One difference, and it is the whole point:
       the Headline's double is public and displays natively,
       while the golden double is a SECRET — the live value
       display masks it (drawValue and the question card print
       the un-doubled drain) so nothing prices this question at
       double until its reveal. Round 3 never folds (betRound
       pays by chips, not value). */
    var golden = !betRound && isGoldenSlot(G.round, G.qInRound);
    var cur = {
      q: q, kind: kind, cat: q.cat, diff: diff,
      value: betRound ? 0 : BASE_VALUES[diff] * (G.round === 2 ? 2 : 1) * (headline ? 2 : 1) * (golden ? 2 : 1),
      /* Pass N2 — Longer Clock: the stretch folds into the same
         one number everything downstream reads, applied to the
         base BEFORE the Headline/Golden halving, so a doubled
         question runs on half of the LONGER window; rules-off
         the scale is 1 and the figure is the one it always was */
      elapsed: 0, clockTotal: (kind === "num" ? NUM_TIME : QTIME) * winScale() / ((headline || golden) ? 2 : 1),
      opts: null, marks: {}, resolved: false, cutUsed: false, cutBy: {}, lockOrder: [],
      betRound: betRound, bankValue: 0, headline: headline, golden: golden,
      dealtBand: null
    };
    /* Research pass 1: an ordinary question dealt by drawBand
       wears the band it was dealt AS — the pool it came from,
       which the calibration ledger may have moved from the
       authored tag. The stamp is consumed here, so no later
       deal can leak its band into this question's card. It
       rides G.cur, so the table save carries it and a resumed
       question reprints the band it was dealt under. */
    if (kind === "mcq") { cur.dealtBand = dealtBandNow; dealtBandNow = null; }
    if (kind !== "num" && kind !== "bluff") {
      cur.opts = shuffle([{ t: q.a, ok: true }].concat(q.w.map(function (w) { return { t: w, ok: false }; })));
    }
    if (kind === "bluff") {
      /* THE BLUFF unprices every fold: the Headline/Golden grammar
         priced the slot before anyone knew what it was, and the
         bluff plays flat — $200, no melt, a vote window of its
         own. Its answers do not exist yet: the table invents them
         in the invent phase, and dealBluff builds the plaques. */
      cur.value = BLUFF_VALUE; cur.headline = false; cur.golden = false;
      cur.clockTotal = BLUFF_VOTE_TIME * winScale();
      cur.bluffDealt = false; cur.bluffFakes = null; cur.bluffPicks = null;
    }
    commitCutPair(cur);
    lastShownValue = null;
    return cur;
  }

  /* The Ten, pass 1 — THE WHEEL, REAL (retires Pass P's chip row).
     The spin is a drawn wheel now: seven segments in the category
     colours, each wearing its emblem and name, a brass rim and hub,
     one fixed needle at the top. The deal still decides everything —
     the wheel is presentation built around the predetermined
     category. wheelRotationFor computes a final rotation — at least
     two full turns on from wherever the wheel last rested — that
     leaves the target segment's CENTRE exactly under the needle, and
     the runner eases the rotor to precisely that angle, so the
     landing is exact by construction: wheelSegAtNeedle(final) is
     the target for every start (drive-wheel proves it with the
     wheel's own math, across every category). The runner keeps the
     retired runner's exact contract — (targetCat, alive, store,
     onDone), timer ids through store, the alive guard on every frame
     and again before onDone, the same 350ms tail — so both engines'
     phase flow downstream of the spin is untouched. Total beat:
     WHEEL_MS + 350 = 2000ms, against the chip plan's measured
     1675 / 2016 / 2356 (min / mean / max over its own rng). */
  var WHEEL_SEG = 360 / CATS.length; /* segments follow the bank's categories — eight since The Bookshelf joined (2026-11-20) */
  var WHEEL_MS = 1650;
  var wheelRest = 0; /* where the wheel last stopped — a real wheel starts there */
  function wheelMod(a, n) { return ((a % n) + n) % n; }
  /* the segment index under the fixed needle at rotation rot:
     the wheel point at the needle has wheel-angle -rot (mod 360) */
  function wheelSegAtNeedle(rot) { return Math.floor(wheelMod(-rot, 360) / WHEEL_SEG) % CATS.length; }
  function wheelRotationFor(targetCat, fromRot) {
    var ti = CATS.indexOf(targetCat); if (ti < 0) ti = 0;
    var centre = (ti + 0.5) * WHEEL_SEG;
    var base = fromRot + 720; /* two full turns, minimum */
    return base + wheelMod(-centre - base, 360);
  }
  function wheelEase(f) { return 1 - Math.pow(1 - f, 4); } /* fast start, long settle */
  function wheelPolar(r, deg) { var a = deg * Math.PI / 180; return [200 + r * Math.sin(a), 200 - r * Math.cos(a)]; }
  function wheelFrameHTML(targetCat) {
    var parts = [];
    parts.push('<svg class="wheel-svg" viewBox="0 0 400 400" aria-hidden="true">');
    parts.push('<defs><linearGradient id="wheelBrass" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#F6EBCB"/><stop offset=".45" stop-color="#B9974F"/>' +
      '<stop offset=".75" stop-color="#7E6530"/><stop offset="1" stop-color="#F0DCA3"/></linearGradient></defs>');
    parts.push('<circle cx="200" cy="200" r="195" fill="#060E1D"/>');
    parts.push('<circle cx="200" cy="200" r="195" fill="none" stroke="url(#wheelBrass)" stroke-width="6"/>');
    parts.push('<g class="wheel-rotor" transform="rotate(' + wheelRest + ' 200 200)">');
    CATS.forEach(function (cat, i) {
      var cs = catStyle(cat), a0 = i * WHEEL_SEG, a1 = a0 + WHEEL_SEG, am = a0 + WHEEL_SEG / 2;
      var p1 = wheelPolar(184, a0), p2 = wheelPolar(184, a1), p3 = wheelPolar(63, a1), p4 = wheelPolar(63, a0);
      parts.push('<path d="M' + p4[0].toFixed(1) + "," + p4[1].toFixed(1) +
        " L" + p1[0].toFixed(1) + "," + p1[1].toFixed(1) +
        " A184,184 0 0 1 " + p2[0].toFixed(1) + "," + p2[1].toFixed(1) +
        " L" + p3[0].toFixed(1) + "," + p3[1].toFixed(1) +
        " A63,63 0 0 0 " + p4[0].toFixed(1) + "," + p4[1].toFixed(1) +
        ' Z" fill="' + cs.mid + '" stroke="#060E1D" stroke-width="2.5"/>');
      var bp = wheelPolar(178, a0);
      parts.push('<circle cx="' + bp[0].toFixed(1) + '" cy="' + bp[1].toFixed(1) + '" r="3.4" fill="#F0DCA3" opacity=".85"/>');
      parts.push('<g transform="rotate(' + am.toFixed(2) + ' 200 200)">' +
        '<svg x="176" y="53" width="48" height="48" viewBox="0 0 48 48"><use href="#' + (CATEMBLEM[cat] || "") + '"/></svg>' +
        '<text class="wheel-label" x="200" y="34" fill="' + (CATTX[cat] || "#FFF6E8") + '">' + esc(cat.toUpperCase()) + "</text></g>");
    });
    parts.push("</g>");
    parts.push('<circle cx="200" cy="200" r="57" fill="#0C1930" stroke="url(#wheelBrass)" stroke-width="4"/>');
    parts.push('<svg x="168" y="168" width="64" height="64" viewBox="0 0 120 120"><use href="#emblem"/></svg>');
    parts.push("</svg>");
    return '<div class="wheel-frame" data-target="' + esc(targetCat || "") + '"><div class="wheel-needle"></div>' + parts.join("") + "</div>";
  }
  function runWheel(targetCat, alive, store, onDone) {
    var frame = document.querySelector(".wheel-frame");
    var rotor = frame ? frame.querySelector(".wheel-rotor") : null;
    var needle = frame ? frame.querySelector(".wheel-needle") : null;
    function storeId(id) { if (store) store(id); }
    var from = wheelRest, to = wheelRotationFor(targetCat, from);
    if (frame) frame.setAttribute("data-rot", String(Math.round(to * 100) / 100));
    if (!rotor) { storeId(setTimeout(function () { if (alive()) onDone(); }, 60)); return; }
    var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    var lastRot = from, lastSeg = wheelSegAtNeedle(from), flick = 1;
    function frameStep() {
      if (!alive()) { storeId(null); return; }
      var now = (window.performance && performance.now) ? performance.now() : Date.now();
      var f = (now - t0) / WHEEL_MS; if (f > 1) f = 1;
      var rot = from + (to - from) * wheelEase(f);
      rotor.setAttribute("transform", "rotate(" + rot.toFixed(2) + " 200 200)");
      var seg = wheelSegAtNeedle(rot);
      if (seg !== lastSeg) {
        /* a segment boundary just passed the needle: tick, at a
           volume riding the actual angular velocity of this frame */
        Snd.wheelTick(Math.min(1, Math.abs(rot - lastRot) / (WHEEL_SEG * 0.6)));
        if (needle) { flick = -flick; needle.style.transform = "translateX(-50%) rotate(" + (flick * 7) + "deg)"; }
        lastSeg = seg;
      }
      lastRot = rot;
      if (f < 1) { storeId(setTimeout(frameStep, 16)); return; }
      /* landed — the exact angle, the clunk, the bloom, then the
         same 350ms held breath the chip plan ended on */
      wheelRest = to;
      rotor.setAttribute("transform", "rotate(" + to + " 200 200)");
      if (frame) frame.setAttribute("data-landed", targetCat);
      if (needle) { needle.style.transform = "translateX(-50%)"; needle.classList.remove("land"); void needle.offsetWidth; needle.classList.add("land"); }
      Snd.wheelClunk();
      stageBloom(targetCat);
      storeId(setTimeout(function () { if (alive()) onDone(); }, 350));
    }
    storeId(setTimeout(frameStep, 30));
  }

  /* ---------- the spin (Sterling chooses the category — pure theatre) ---------- */
  function spinBeat() {
    /* Research pass 10: the room's question never pretends to
       come off the wheel — it gets its own beat, dealt by hand */
    if (G.cur && G.cur.q && G.cur.q.id === "roomq") { roomQBeat(); return; }
    G.phase = "spin"; stagePhase("spin");
    seatsVisible(true);
    updateTop(); renderSeats();
    stage('<div class="q-cat">STERLING SPINS THE CATEGORIES</div>' +
      (G.cur.headline ? '<div class="hl-slot"><span class="headline-banner inflow">★ THE HEADLINE QUESTION ★</span></div>' : "") +
      wheelFrameHTML(G.cur.cat) +
      '<p class="round-text">Where it stops, nobody knows. Sterling knows. Sterling always knows.</p>');
    if (G.cur.special && G.cur.intro) $("hostLine").textContent = G.cur.intro;
    else if (G.cur.headline) { G.cur.headlineSaid = true; hostSay("headline", { cat: G.cur.cat }); }
    else hostQuiet(); /* Shrink Pass 1: the wheel needs no patter */
    Snd.play("spin");
    stClass("st-glance", 1600);
    clearInterval(spinTimer);
    runWheel(G.cur.cat,
      function () { return !!G && G.phase === "spin"; },
      function (id) { spinTimer = id; },
      function () { entArm(G.cur); askCurrent(); });
    saveTableShow();
  }

  /* Research pass 10: the planted question's own beat — a
     card, a framing from Sterling, and a hand on the deal.
     It wears the spin phase, so a resume mid-beat re-deals
     the same moment through spinBeat's door */
  function roomQBeat() {
    G.phase = "spin"; stagePhase("spin");
    seatsVisible(true);
    updateTop(); renderSeats();
    stage('<div class="q-cat">A QUESTION FROM THIS ROOM</div>' +
      '<p class="round-text">This one is not in the bank. Somebody at this table wrote it, about somebody at this table — and the room must answer about itself.</p>' +
      '<button class="btn-gold" id="btnRoomQGo">DEAL IT</button>');
    hostSayText("A question from this room, about this room. I shall deal it now — and I shall enjoy it.");
    $("btnRoomQGo").addEventListener("click", function () { entArm(G.cur); askCurrent(); });
    saveTableShow();
  }

  /* G3: the projected standings strip. Painted from live state
     on every beat render (a resumed beat repaints betBeat, so
     the strip is rebuilt from the bets as they stand — no stale
     figures), and repainted inside the stepper handler so the
     sort follows a chip the moment it moves. Since the
     designer's pass P11 (2026-11-11) the strip is the desks'
     shared header (#deskHead via paintDeskHead); the painting
     itself is unchanged. */
  function paintProjector() {
    var strip = $("projStrip");
    if (!strip || !G) return;
    var rows = projStandings(G.players.map(function (p) { return { score: p.score, bet: p.bet || 1 }; }));
    strip.innerHTML = rows.map(function (r) {
      var p = G.players[r.seat];
      var mv = r.move > 0 ? '<span class="proj-move up">▲' + r.move + "</span>"
        : r.move < 0 ? '<span class="proj-move down">▼' + (-r.move) + "</span>"
        : '<span class="proj-move flat">—</span>';
      return '<span class="proj-seat">' + mv +
        '<span class="name-dot" style="background:' + p.color + '"></span>' +
        '<span class="proj-name">' + esc(p.name) + "</span>" +
        '<span class="proj-amt">' + money(r.proj) + "</span></span>";
    }).join("");
  }

  /* ---------- the Big Finish bet beat ---------- */
  function betBeat() {
    G.phase = "bet"; stagePhase("bet");
    var caps = G.players.map(function (_, i) { return tableBetCap(i); });
    G.players.forEach(function (p, i) { p.bet = Math.max(1, Math.min(caps[i], p.bet || 1)); });
    /* House Players (pass 5): house seats bet by policy — their
       read of the coming question's band, leaned on with both
       hands: three chips on a Warm question, two on a Middle, one
       on a Deep Cut — under the same Long Shot cap as every seat */
    G.players.forEach(function (p, i) {
      if (p.house != null) p.bet = Math.max(1, Math.min(caps[i], HOUSE_BET_BY_BAND[houseBandOf(G.cur)] || 1));
    });
    seatsVisible(true);
    updateTop(); renderSeats();
    /* Designer's pass P11 (2026-11-11): the per-player bet rows
       and the stage's strip are gone — the steppers live on the
       desks (deskBetsHTML, in renderSeats) and the strip is the
       desks' shared header (#deskHead, paintDeskHead). The stage
       keeps only the words and the way on. */
    stage('<div class="round-kicker">THE BIG FINISH · QUESTION ' + (G.qInRound + 1) + " OF 3</div>" +
      '<p class="round-text">Bet on yourself, out loud — a chip is $100; right pays, wrong costs only pride. Chasing the leader? The further behind you are, the more chips you may ride — up to five.</p>' +
      '<button class="btn-gold" id="btnBetsDone">BETS ARE IN — SPIN THE CATEGORY</button>');
    /* Research pass 3: Sterling reads the table before the
       cards — when the race has come to a point, he says what
       the bets mean in plain figures instead of the generic
       invitation (the series stakes at the break set the
       precedent: memory that speaks only when it matters).
       hostSayText does not re-measure the stage, so the fit
       the generic path takes inside hostSay is taken here */
    var finaleEx = composeFinaleStakesEx(G.players, G.qInRound);
    if (finaleEx) {
      hostSayText(finaleEx.line); fitStage();
      /* Research pass 4: the words name a player, so the
         gesture does too — he points at the seat the line is
         about (the geometry aims it, as at a reveal); a level
         table has no single subject and takes the sweep */
      if (finaleEx.seat != null) stPoint(finaleEx.seat); else stSweep();
    }
    else hostQuiet(); /* Shrink Pass 2: the chips are the content — no generic invitation */
    betLongShotCalled = {};
    $("btnBetsDone").addEventListener("click", spinBeat);
    autoGo("btnBetsDone", "bet:" + G.round + ":" + G.qInRound, 12000, function () { return !!G && G.phase === "bet"; });
    /* Pass 8: the felt's second breath, midway through the
       beat — the money as it stands when it fires */
    var pulseBetQi = G.qInRound;
    pulseArm(6500,
      function () { return !!G && G.phase === "bet" && G.qInRound === pulseBetQi; },
      function () { return pulseBets(G.players.map(function (p) { return { name: p.name, bet: p.bet || 0 }; })); });
    saveTableShow();
  }
  /* P11: the steppers' one delegated listener — registered once,
     working every show, because the desks rebuild on every beat
     and per-button wiring would die with the first re-render.
     The cap is read at tap time (tableBetCap derives from the
     scores, which never move during the bet beat, so it equals
     the cap betBeat clamped with). */
  var betLongShotCalled = {};
  $("seatsBottom").addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest("[data-bet]") : null;
    if (!b || !G || G.phase !== "bet") return;
    var parts = b.getAttribute("data-bet").split("|");
    var pi = parseInt(parts[0], 10), p = G.players[pi];
    if (!p || p.house != null) return;
    p.bet = Math.max(1, Math.min(tableBetCap(pi), p.bet + parseInt(parts[1], 10)));
    var amt = $("betAmt" + pi);
    if (amt) amt.textContent = betLabel(p.bet);
    if (p.bet >= 4 && betLongShotCalled[pi] !== p.bet) {
      betLongShotCalled[pi] = p.bet;
      $("hostLine").textContent = authoredLine("longshot", { name: p.name, chips: p.bet, amount: money(p.bet * 100) });
    }
    renderSeats();
    paintProjector();
    saveTableShow();
  });

  /* ================= The Ten, pass 6 — Seven Entrances =================
     Every category's question arrives its own way: one keyframed
     class on the question card, played ONLY on a fresh open — the
     wheel's landing at the table, the publish online. A pure skin
     on the open beat: an entrance touches nothing but the card's
     own transform/clip/opacity/filter (the inputs are live from
     the first frame — nothing gates a tap, nothing stops the
     clock), and the drain starts on the same timeline it always
     did, so an entrance can neither gift nor steal a tick of
     value. When the motion ends the classes come off and the
     settled card is byte-for-byte the card that always was.
     Freshness is proven, never assumed. At the table, the two
     fresh call sites — the wheel's onDone and the Decider's deal —
     hand askCurrent a one-shot token keyed to the very question
     object; a repaint through screen() carries no token and paints
     plain. Online, the host and each pad key the moment to
     room + question id in sessionStorage (the host-ticket's own
     store), so a reconnect or refresh mid-question — a snapshot
     repaint — never replays it, while the next question, a new
     id, arrives in character again. The sound is the category
     signature the open beat already plays (Improvement 3); this
     pass adds no voice. Depth is drawn throughout — gradients,
     clip-paths and shadows; no real 3D anything. */
  var ENTSLUG = {
    "Movies": "movies", "TV": "tv", "Music": "music",
    "Ads & Jingles": "ads", "Toys & Games": "toys",
    "Saturday Morning": "sat", "The Dial-Up Years": "dialup",
    "The Bookshelf": "books"
  };
  function entSlug(cat) { return ENTSLUG[cat] || null; }
  function entRun(host, animEl, slug) {
    if (!host || !animEl || !slug) return;
    host.classList.add("ent", "ent-" + slug);
    var done = false;
    var clean = function () {
      if (done) return; done = true;
      host.classList.remove("ent", "ent-" + slug);
    };
    animEl.addEventListener("animationend", function h(ev) {
      if (ev.target !== animEl || ev.pseudoElement || !/^ent/.test(ev.animationName || "")) return;
      animEl.removeEventListener("animationend", h); clean();
    });
    setTimeout(clean, 950);
  }
  function entApply(wrap, cat) {
    if (!wrap) return;
    entRun(wrap, wrap.querySelector(".q-text") || wrap, entSlug(cat));
  }
  function entPadApply(main, slug) {
    if (!main || !slug) return;
    var el = main.querySelector(".jp-pad, .jp-card");
    entRun(el, el, slug);
  }
  /* the table's fresh-open token: the question object itself */
  var entTokenQ = null;
  function entArm(q) { entTokenQ = q || null; }
  function entTake(q) { var ok = !!q && entTokenQ === q; entTokenQ = null; return ok; }
  /* online freshness: room + qid, once per browser session */
  var entSeenMem = {};
  function entOnce(key) {
    if (!key) return false;
    if (entSeenMem[key]) return false;
    entSeenMem[key] = 1;
    try {
      var s = JSON.parse(sessionStorage.getItem("gh_ent_seen") || "{}");
      if (s[key]) return false;
      s[key] = 1;
      sessionStorage.setItem("gh_ent_seen", JSON.stringify(s));
    } catch (e) {}
    return true;
  }

  /* ---------- asking ---------- */
  function questionHTML() {
    var c = G.cur;
    var btns = c.opts.map(function (o, i) {
      return '<button class="ans-btn' + (o.gone ? " cut" : "") + '" style="--d:' + (i * 0.09).toFixed(2) + 's" disabled>' +
        '<span class="letter">' + (i + 1) + '</span><span>' + esc(o.t) + "</span></button>";
    }).join("");
    /* Perfectionist pass (2026-11-13): the header carried TWO
       difficulty vocabularies — the dealt band (WARM · MIDDLE ·
       DEEP CUT) beside the pill and the bank's own diff word
       (EASY…) at the right. The band is the show's word; the bank
       word is backstage metadata (it still prices the question
       and derives the band fallback — it just no longer prints).
       A plain MCQ now wears no right-hand word at all. */
    var head = c.kind === "survey" ? "MOST PEOPLE SAY…" : "";
    var pill = c.special ? "TONIGHT'S GILDED QUESTION" : esc(c.cat.toUpperCase()) + (c.headline ? " · HEADLINE" : "");
    return '<div class="q-headrow"><span class="cat-pill' + (c.special ? " gilded" : "") + (c.headline ? " headline" : "") + '">' + catEmblem(c.cat) + pill + '</span>' + bandTagHTML(curBand(c)) + remarkTagHTML(c.q, curBand(c)) + (head ? '<span class="q-kind">' + head + "</span>" : "") + "</div>" +
      stakeRibbonHTML(c.stake, G.players) +
      '<div class="q-cardwrap">' + (c.headline ? '<div class="headline-banner">★ THE HEADLINE QUESTION ★</div>' : "") +
      '<div class="q-text' + (c.headline ? " headline-card" : "") + wearCls(G.round, false) + '">' + esc(c.q.q) + cardDressHTML(c.betRound ? 1 : meltMult(c.elapsed, c.clockTotal)) + "</div></div>" +
      /* Surfacing pass (2026-11-13): the Gilded Question names its
         own provenance under the card — one question, chosen for
         the date, identical at every table playing tonight. */
      (c.special ? '<div class="special-note">THE SAME QUESTION AT EVERY TABLE TONIGHT</div>' : "") +
      '<div class="q-meta">' +
      (c.betRound
        ? '<div class="q-for">Bets are in — right pays the bet; wrong, the bet takes its cut.</div>'
        : '<div class="q-value">' + meltHTML(!!c.headline, meltMult(c.elapsed, c.clockTotal)) + '<div class="q-valmain"><small>QUESTION VALUE</small><span id="qValue">' + money(c.golden ? c.value / 2 : c.value) + "</span></div></div>") +
      timerHTML() + "</div>" +
      '<div class="answers pop-in">' + btns + "</div>" + toolsHTML();
  }
  function numHTML() {
    var c = G.cur;
    /* the Decider wears its banner in the Headline's grammar (an
       overlay on the card — no layout box moves) and trades the
       money lines for the stakes: no money on it, the crown only */
    var vsLine = "";
    if (c.decider && G.decider) {
      var vsNames = G.decider.eligible.map(function (i) { return esc(G.players[i].name); });
      vsLine = vsNames.join(" vs ") + " — closest number takes the crown. Everybody else: witness.";
    }
    return '<div class="q-headrow"><span class="cat-pill' + (c.headline ? " headline" : "") + '">' + catEmblem(c.cat) + esc(c.cat.toUpperCase()) + (c.headline ? " · HEADLINE" : "") + '</span>' + bandTagHTML(curBand(c)) + '<span class="q-kind">CLOSEST NUMBER</span></div>' +
      stakeRibbonHTML(c.stake, G.players) +
      '<div class="q-cardwrap">' + (c.decider ? '<div class="headline-banner decider-banner">★ THE DECIDER ★</div>' : (c.headline ? '<div class="headline-banner">★ THE HEADLINE QUESTION ★</div>' : "")) +
      '<div class="q-text' + (c.headline ? " headline-card" : "") + wearCls(G.round, !!c.decider) + '">' + esc(c.q.q) + cardDressHTML((c.decider || c.betRound) ? 1 : meltMult(c.elapsed, c.clockTotal)) + "</div></div>" +
      '<div class="q-meta">' +
      (c.decider
        ? '<div class="q-for">No money on this one — the crown only.</div>'
        : c.betRound
        ? '<div class="q-for">Bets are on — the closest number takes their bet money.</div>'
        : '<div class="q-value">' + meltHTML(!!c.headline, meltMult(c.elapsed, c.clockTotal)) + '<div class="q-valmain"><small>QUESTION VALUE</small><span id="qValue">' + money(c.golden ? c.value / 2 : c.value) + "</span></div></div>") +
      timerHTML() + "</div>" +
      '<div class="q-for">' + (c.decider ? vsLine : "No options. No hiding. Sterling takes each number in turn — key yours in when your desk lights up.") + "</div>" +
      '<div id="numEntry"></div>';
  }

  /* Pass 8: the number entry — one seat at a time, Sterling's
     order, on a single shared pad. A locked number is the seat's
     answer of record; the closest is COMPUTED at the settle from
     every locked number and the house seats' rolled guesses —
     nobody judges closest by ear any more. The melt keeps
     running while the room keys: a slow entry is a cheaper
     question, exactly as a slow shout was. */
  var numBuf = "";
  function numEntryOrder() {
    var c = G.cur;
    return G.players.map(function (_, i) { return i; }).filter(function (i) {
      if (G.players[i].house != null) return false;
      if (c.decider && G.decider && G.decider.eligible.indexOf(i) < 0) return false;
      return true;
    });
  }
  function numEntryBegin() {
    var c = G.cur;
    if (!c || c.kind !== "num" || c.resolved) return;
    c.guesses = c.guesses || {};
    var order = numEntryOrder(), next = -1;
    for (var k = 0; k < order.length; k++) if (c.guesses[order[k]] == null) { next = order[k]; break; }
    c.guessTurn = next;
    numBuf = "";
    if (next < 0) { callIt(); return; }
    paintNumEntry();
    renderSeats();
  }
  function paintNumEntry() {
    var host = $("numEntry");
    var c = G.cur;
    if (!host || !c || c.guessTurn == null || c.guessTurn < 0) return;
    var p = G.players[c.guessTurn];
    var keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "neg", "0", "del"];
    host.innerHTML = '<div class="num-entry"><div class="num-turn">' + esc(p.name).toUpperCase() + " — YOUR NUMBER</div>" +
      '<div class="num-buf">' + (numBuf === "" ? "· · ·" : esc(numBuf)) + "</div>" +
      '<div class="num-pad">' + keys.map(function (k) {
        var label = k === "neg" ? "−" : k === "del" ? "⌫" : k;
        return '<button class="num-key" data-numk="' + k + '">' + label + "</button>";
      }).join("") + "</div>" +
      '<button class="btn-gold num-lock" id="btnNumLock"' + (numBuf === "" || numBuf === "-" ? " disabled" : "") + ">LOCK IT IN</button></div>";
    host.querySelectorAll("[data-numk]").forEach(function (b) {
      b.addEventListener("click", function () { numKey(b.getAttribute("data-numk")); });
    });
    var lock = $("btnNumLock");
    if (lock) lock.addEventListener("click", numLock);
    fitStage();
  }
  function numKey(k) {
    var c = G.cur;
    if (!c || c.guessTurn == null || c.guessTurn < 0 || c.resolved) return;
    if (k === "del") numBuf = numBuf.slice(0, -1);
    else if (k === "neg") numBuf = numBuf.charAt(0) === "-" ? numBuf.slice(1) : (numBuf === "" ? "-" : numBuf);
    else if (numBuf.replace("-", "").length < 7) numBuf += k;
    Snd.play("tick");
    paintNumEntry();
  }
  function numLock() {
    var c = G.cur;
    if (!c || c.guessTurn == null || c.guessTurn < 0 || numBuf === "" || numBuf === "-") return;
    var v = parseInt(numBuf, 10);
    if (!isFinite(v)) return;
    c.guesses[c.guessTurn] = v;
    Snd.play("coin");
    saveTableShow();
    numEntryBegin();
  }
  /* the settle for a number question: closest to the truth among
     every locked human number and every house roll — ties share
     the mark, as a dead heat always has */
  function settleFromGuesses() {
    var c = G.cur; if (!c) return;
    G.phase = "vote";
    c.marks = {}; c.lockOrder = []; c.lockTimes = {}; c.lockSeq = 0;
    var truth = c.q.num, best = null, cand = {};
    G.players.forEach(function (p, i) {
      var g = null;
      if (p.house != null) { if (c.house && c.house[i] && c.house[i].guess != null) g = c.house[i].guess; }
      else if (c.guesses && c.guesses[i] != null) g = c.guesses[i];
      if (g == null) return;
      if (c.decider && G.decider && G.decider.eligible.indexOf(i) < 0) return;
      cand[i] = g;
      var d = Math.abs(g - truth);
      if (best == null || d < best) best = d;
    });
    Object.keys(cand).forEach(function (k) { if (Math.abs(cand[k] - truth) === best) c.marks[k] = 1; });
    c.voteAt = Date.now();
    renderSeats();
    revealAnswer();
  }
  function humanGuessHTML(p, i) {
    var c = G.cur;
    if (p.house != null || !c || c.kind !== "num" || !c.guesses || c.guesses[i] == null) return "";
    if (G.phase !== "vote" && G.phase !== "reveal") return "";
    return '<span class="seat-guess">SAID ' + Number(c.guesses[i]).toLocaleString("en-US") + "</span>";
  }
  /* The Cut Two button's small print after the holder's name —
     one source for the wording: toolsHTML renders it at the
     question's birth and useCut rewrites it at the spend
     (Defect 7, 2026-12-03), so the two can never disagree */
  function cutRestText(p) { return p.cut >= 2 ? "'s lifeline · two in hand" : "'s one lifeline"; }
  function toolsHTML() {
    if (!G.cur || G.cur.kind === "num") return "";
    var h = '<div class="tools">';
    G.players.forEach(function (p, i) {
      /* House Players (pass 5): a house seat's lifeline is spent by
         its own policy, never by the host's hand — its tool stands
         in the row (the row's shape is the show's grammar) but
         carries no data-cut and never arms */
      if (p.house != null) {
        h += '<button class="tool-btn" disabled>CUT TWO<small><span class="ct-name">' + esc(p.name) + '</span><span class="ct-rest"> plays their own</span></small></button>';
      } else {
        h += '<button class="tool-btn" data-cut="' + i + '"' + (p.cut > 0 && !(G.cur.cutBy && G.cur.cutBy[i]) ? "" : " disabled") + ">CUT TWO<small><span class=\"ct-name\">" + esc(p.name) + '</span><span class="ct-rest">' + cutRestText(p) + "</span></small></button>";
      }
    });
    /* Pass 8: no CALL IT — Sterling's clock closes the window,
       or a full house of desk picks closes it early */
    return h + "</div>";
  }
  /* ================= THE BLUFF (research programme pass 2) =================
     The invent phase runs off the clock, at the table's pace: the
     host collects each human player's lie into a row of inputs —
     the table game has no per-player device, so the lie is spoken
     and the host types it, the same tap-in trust as the marks.
     A blank line (or a lie that collides with the truth or with
     another lie) is dealt an authored decoy instead, so every seat
     always has a lie in play. House seats play decoys of their
     own. The vote is the ordinary finger vote over however many
     plaques the dealing produced — truth plus one lie per seat. */
  function bluffNorm(s) { return String(s || "").replace(/\s+/g, " ").trim().toLowerCase().replace(/^(the|a|an) /, ""); }
  function bluffInventStage() {
    var c = G.cur;
    stage(bluffInventHTML());
    if (entTake(c)) entApply(document.querySelector("#stage .q-cardwrap"), c.cat);
    hostSay("bluffInvent", { cat: c.cat });
    Snd.playSignature(c.cat);
    var btn = $("btnDealBluff");
    if (btn) btn.addEventListener("click", dealBluff);
    saveTableShow();
    /* Pass 8: the invent's second breath — the room writes in
       quiet for nine seconds, then Sterling keeps it company */
    var pulseBluffCur = c;
    pulseArm(9000,
      function () { return !!G && G.cur === pulseBluffCur && !pulseBluffCur.bluffDealt && !!$("btnDealBluff"); },
      function () { return pulseBluff(pulseBluffCur.cat); });
  }
  function bluffInventHTML() {
    var c = G.cur;
    var rows = G.players.map(function (p, i) {
      if (p.house != null) return '<div class="bluff-row house"><span class="bluff-seat">' + esc(p.name) + '</span><span class="bluff-note">the house is inventing its own…</span></div>';
      return '<div class="bluff-row"><label class="bluff-seat" for="bluffIn' + i + '">' + esc(p.name) + '</label><input class="bluff-in" id="bluffIn' + i + '" data-seat="' + i + '" type="text" maxlength="42" autocomplete="off" placeholder="their lie, in their words"></div>';
    }).join("");
    return '<div class="q-headrow"><span class="cat-pill">' + catEmblem(c.cat) + esc(c.cat.toUpperCase()) + '</span>' + bandTagHTML(curBand(c)) + '<span class="q-kind bluff-kind">★ THE BLUFF ★</span></div>' +
      '<div class="q-cardwrap"><div class="q-text' + wearCls(G.round, false) + '">' + esc(c.q.q) + cardDressHTML(1) + '</div></div>' +
      '<p class="round-text">One answer to this one is true. The rest, this table invents. Each player types their own lie — an empty line gets a house lie dealt to it instead. When every lie is in, anyone deals.</p>' +
      '<div class="bluff-rows">' + rows + '</div>' +
      '<div style="margin-top:8px"><button class="btn-gold" id="btnDealBluff">DEAL THE ANSWERS</button></div>';
  }
  function dealBluff() {
    var c = G.cur; if (!c || c.kind !== "bluff" || c.bluffDealt) return;
    var decoys = shuffle((c.q.decoys || []).slice());
    var used = {}; used[bluffNorm(c.q.a)] = 1;
    function takeDecoy() {
      while (decoys.length) { var d = decoys.shift(); if (!used[bluffNorm(d)]) { used[bluffNorm(d)] = 1; return d; } }
      return null;
    }
    var fakes = {};
    G.players.forEach(function (p, i) {
      if (p.house != null) return;
      var inp = $("bluffIn" + i);
      var t = inp ? inp.value.replace(/\s+/g, " ").trim() : "";
      if (t && !used[bluffNorm(t)]) { used[bluffNorm(t)] = 1; fakes[i] = t; }
    });
    G.players.forEach(function (p, i) { if (fakes[i] == null) { var d = takeDecoy(); if (d) fakes[i] = d; } });
    c.bluffFakes = fakes;
    var opts = [{ t: c.q.a, ok: true, by: -1 }];
    Object.keys(fakes).forEach(function (k) { opts.push({ t: fakes[k], ok: false, by: +k }); });
    c.opts = shuffle(opts);
    c.bluffDealt = true;
    Snd.play("coin");
    askCurrent();
  }
  function bluffQuestionHTML() {
    var c = G.cur;
    var btns = c.opts.map(function (o, i) {
      return '<button class="ans-btn" style="--d:' + (i * 0.09).toFixed(2) + 's" disabled><span class="letter">' + (i + 1) + '</span><span>' + esc(o.t) + '</span></button>';
    }).join("");
    return '<div class="q-headrow"><span class="cat-pill">' + catEmblem(c.cat) + esc(c.cat.toUpperCase()) + '</span>' + bandTagHTML(curBand(c)) + remarkTagHTML(c.q, curBand(c)) + '<span class="q-kind bluff-kind">★ THE BLUFF ★</span></div>' +
      stakeRibbonHTML(c.stake, G.players) +
      '<div class="q-cardwrap"><div class="q-text' + wearCls(G.round, false) + '">' + esc(c.q.q) + cardDressHTML(1) + '</div></div>' +
      '<div class="q-meta"><div class="q-for">One of these is true — the rest were invented at this table. $200 for the truth, and $25 for every player your lie fools. Pick on your own desk.</div>' + timerHTML() + '</div>' +
      '<div class="answers pop-in">' + btns + '</div>';
  }
  function bluffTruthIx() { var c = G.cur; if (!c || !c.opts) return -1; for (var i = 0; i < c.opts.length; i++) if (c.opts[i].ok) return i; return -1; }
  /* a house seat's pick, from its own roll at question open: the
     truth when it rolled right, otherwise a lie that is not its
     own — the house can be fooled like anybody */
  function bluffHousePicks() {
    var c = G.cur; if (!c.house) return;
    c.bluffPicks = c.bluffPicks || {};
    var tix = bluffTruthIx();
    Object.keys(c.house).forEach(function (k) {
      var i = +k, e = c.house[k];
      if (c.bluffPicks[i] != null) return;
      if (e.ok) { c.bluffPicks[i] = tix; return; }
      var cands = [];
      c.opts.forEach(function (o, oi) { if (!o.ok && o.by !== i) cands.push(oi); });
      if (cands.length) c.bluffPicks[i] = cands[Math.floor(rng() * cands.length)];
    });
  }
  function bluffMarkScreen() {
    G.phase = "vote";
    var c = G.cur;
    c.bluffPicks = c.bluffPicks || {};
    bluffHousePicks();
    renderSeats();
    stage(bluffMarkHTML());
    hostSay("bluffMark");
    wireBluffMark();
    saveTableShow();
  }
  function bluffMarkHTML() {
    var c = G.cur;
    var btns = c.opts.map(function (o, i) {
      return '<button class="ans-btn bluff-pick" data-opt="' + i + '"><span class="letter">' + (i + 1) + '</span><span class="ans-tx"><span class="vote-chips" data-chips="' + i + '"></span>' + esc(o.t) + '</span></button>';
    }).join("");
    return '<div class="q-headrow"><span class="cat-pill">' + catEmblem(c.cat) + esc(c.cat.toUpperCase()) + '</span><span class="q-kind">WHO PICKED WHAT?</span></div>' +
      '<div class="q-text' + wearCls(G.round, false) + '" style="font-size:clamp(18px,3vw,25px)">' + esc(c.q.q) + cardDressHTML(1) + '</div>' +
      '<p class="round-text">Tap an answer, then tap the seats that held up its number. A seat can never be put on its own lie — and a seat left untapped sat this one out.</p>' +
      '<div class="answers bluff-marking">' + btns + '</div>' +
      '<button class="btn-gold" id="btnReveal">REVEAL THE ANSWER</button>';
  }
  var bluffSelOpt = null;
  function paintBluffChips() {
    var c = G.cur; if (!c || !c.bluffPicks) return;
    document.querySelectorAll(".bluff-marking [data-chips]").forEach(function (box) {
      var oi = +box.getAttribute("data-chips"), h = "";
      Object.keys(c.bluffPicks).forEach(function (k) {
        if (c.bluffPicks[k] !== oi) return;
        var p = G.players[+k]; if (!p) return;
        h += '<span class="vote-chip pod' + k + '" title="' + esc(p.name) + '">' + medallionSVG(p.name, +k) + '</span>';
      });
      box.innerHTML = h;
    });
  }
  function wireBluffMark() {
    var c = G.cur;
    bluffSelOpt = null;
    document.querySelectorAll(".bluff-pick").forEach(function (b) {
      b.addEventListener("click", function () {
        bluffSelOpt = +b.getAttribute("data-opt");
        document.querySelectorAll(".bluff-pick").forEach(function (x) { x.classList.toggle("sel", +x.getAttribute("data-opt") === bluffSelOpt); });
      });
    });
    paintBluffChips();
    $("btnReveal").addEventListener("click", function () {
      c.marks = {};
      Object.keys(c.bluffPicks || {}).forEach(function (k) {
        var o = c.opts[c.bluffPicks[k]];
        if (o && o.ok) c.marks[k] = true;
      });
      revealAnswer();
    });
  }
  function bluffSeatTap(i) {
    var c = G.cur, p = G.players[i];
    if (!c || c.kind !== "bluff" || !c.bluffPicks) return;
    if (p.house != null) return; /* a house seat's pick is its own */
    if (bluffSelOpt == null) return;
    if (c.opts[bluffSelOpt] && c.opts[bluffSelOpt].by === i) return; /* never your own lie */
    if (c.bluffPicks[i] === bluffSelOpt) delete c.bluffPicks[i];
    else c.bluffPicks[i] = bluffSelOpt;
    paintBluffChips();
    saveTableShow();
  }
  /* the reveal's accounting of lies: whose invention each plaque
     was, and what it earned — the comedy and the money in one list */
  function bluffCreditHTML(c) {
    if (!c || !c.opts) return "";
    var rows = c.opts.map(function (o, i) {
      if (o.ok) return '<div class="bluff-credit truth"><span class="bc-tag">THE TRUTH</span><span class="bc-text">' + esc(o.t) + '</span></div>';
      var author = (o.by != null && o.by >= 0 && G.players[o.by]) ? G.players[o.by].name : "The house";
      var n = 0;
      Object.keys(c.bluffPicks || {}).forEach(function (k) { if (c.bluffPicks[k] === i && +k !== o.by) n++; });
      return '<div class="bluff-credit"><span class="bc-tag">' + esc(author).toUpperCase() + "'S LIE</span><span class=\"bc-text\">" + esc(o.t) + '</span>' +
        (n ? '<span class="bc-fooled">fooled ' + n + (n === 1 ? " player" : " players") + " · +" + money(n * BLUFF_FOOL) + "</span>" : '<span class="bc-fooled none">fooled nobody</span>') + "</div>";
    }).join("");
    return '<div class="bluff-credits">' + rows + '</div>';
  }

  function askCurrent() {
    setCam(G.decider ? "decider" : G.round); /* Graphics Pass 3: resumes land at the round's framing */
    setPlot("question"); /* Graphics Pass 2: the room falls away, the card is lit */
    curtainPart(); /* Graphics Pass 1: a round's first question opens the curtain */
    G.phase = "question"; stagePhase("question");
    if (G.cur) G.cur.picksLive = true; /* Pass 8: dealt under the no-host flow */
    audDecider(!!(G.cur && G.cur.decider)); /* V4: the Decider hushed from its first second */
    applyCat(G.cur.cat); setCatBackdrop(G.cur.cat);
    /* G2: the stakes snapshot — computed once, here at the open,
       from the standings as they stand; the card painters below
       (and any repaint of this question) wear exactly this */
    G.cur.stake = stakeCallout(tableStakeCtx());
    seatsVisible(true);
    updateTop(); renderSeats();
    if (G.cur.kind === "bluff" && !G.cur.bluffDealt) { bluffInventStage(); return; }
    if (G.cur.kind === "num") {
      stage(numHTML());
      if (G.cur.decider && G.decider) {
        /* the Decider opens with its own authored line — the first
           deal names the two leaders; a re-deal after a dead-level
           call opens from the again pool */
        var names2 = G.decider.eligible.map(function (i) { return G.players[i].name; });
        hostSay(G.decider.dealt > 1 ? "decideragain" : "decider",
          { a: names2[0] || "", b: names2.slice(1).join(" and ") || "" });
      }
      else if (!G.cur.headline) {
        /* Shrink Pass 3: a Deep Cut number still earns its line;
           an ordinary number open is quiet, exactly as online
           has been since Pass 1 (the table's numQ draw was the
           one patter draw Pass 1 missed) */
        if (G.cur.q && G.cur.q.d === 3) hostSay("deepcut", { cat: G.cur.cat });
        else hostQuiet();
      }
    } else if (G.cur.kind === "bluff") {
      stage(bluffQuestionHTML());
      hostSay("bluffVote", { cat: G.cur.cat });
    } else {
      stage(questionHTML());
      if (!G.cur.headline) { var rkT = remarkOf(G.cur.q); if (rkT < 0) hostSay("remarkdown", { cat: G.cur.cat }); else if (rkT > 0) hostSay("remarkup", { cat: G.cur.cat }); else if (G.cur.q && G.cur.q.d === 3) hostSay("deepcut", { cat: G.cur.cat }); else hostQuiet(); }
    }
    if (entTake(G.cur)) entApply(document.querySelector("#stage .q-cardwrap"), G.cur.cat);
    if (G.cur.headline && !G.cur.headlineSaid) { G.cur.headlineSaid = true; hostSay("headline", { cat: G.cur.cat }); }
    Snd.playSignature(G.cur.cat);
    stSweep();
    wireQuestion();
    houseRolls();
    startClock(G.cur.clockTotal, function () { callIt(); });
    if (G.cur.kind === "num") numEntryBegin();
    tableAllInCheck();
    saveTableShow();
  }
  /* Gameplay-visuals pass G6 — CUT TWO, PREVIEWED. The honesty
     premise: a preview can only show what a spend WILL cut if the
     pair is already committed, so the pair is committed HERE, at
     the deal — two of the question's three wrong answers, drawn on
     a DEDICATED mulberry32 stream seeded from the live rng state
     (read, never advanced: the shared stream's draw sequence stays
     bit-identical, so the house rolls and every other seeded beat
     are untouched) folded with a hash of the question's text. The
     distribution is the old spend-time roll's own — uniform over
     the three wrong answers, two kept — and nothing before a spend
     can remove an answer (the pair is a property of the deal —
     every seat that cuts this question cuts the same two), so
     the committed pair is always exactly
     the pair the old roll could have landed on. useCut consumes
     the committed pair and nothing else; the pair rides the table
     save, so a resume keeps the very commitment it was dealt. A
     save written before this pass carries no pair — the first
     touch (a preview or the spend itself) commits it then, from
     the same untouched wrong answers, by the same rule. */
  function commitCutPair(c) {
    if (!c || c.cutPair || c.kind === "num" || !c.opts) return;
    var wrong = [];
    c.opts.forEach(function (o, ix) { if (!o.ok && !o.gone) wrong.push(ix); });
    if (wrong.length < 2) return;
    var h = 2166136261, s = (c.q && c.q.q) || "";
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var r = mulberry32((h ^ rngBox.a) | 0);
    for (var k = wrong.length - 1; k > 0; k--) { var j = Math.floor(r() * (k + 1)); var t = wrong[k]; wrong[k] = wrong[j]; wrong[j] = t; }
    c.cutPair = wrong.slice(0, 2).sort(function (a, b) { return a - b; });
  }
  /* the ghost: the committed pair wears the cut's slashed seam at
     ghost strength while a hold lasts. Pure presentation — it
     spends nothing, saves nothing, and leaves no trace on release:
     the classes come off and the slabs are the slabs again. */
  var CUT_HOLD_MS = 350;
  var cutGhostPair = null;
  var cutGhostSeat = null;
  /* The Private Cut: the ghost haunts the HOLDER's desk alone —
     their two pick chips wear the seam at ghost strength while
     the shared slabs stay clean for the rest of the table */
  function cutGhostShow(c0, seat) {
    if (!G || G.cur !== c0 || G.phase !== "question") return;
    commitCutPair(c0);
    if (!c0.cutPair) return;
    cutGhostPair = c0.cutPair.slice();
    cutGhostSeat = seat;
    document.querySelectorAll("[data-pick]").forEach(function (b) {
      var parts = b.getAttribute("data-pick").split("|");
      if (parseInt(parts[0], 10) === seat && cutGhostPair.indexOf(parseInt(parts[1], 10)) >= 0) b.classList.add("cutghost");
    });
  }
  function cutGhostHide() {
    cutGhostPair = null;
    cutGhostSeat = null;
    document.querySelectorAll(".pick-chip.cutghost").forEach(function (b) { b.classList.remove("cutghost"); });
  }
  /* if the stage is rebuilt mid-hold (the clock calls it, a spend
     lands), the held button may never see its own release — the
     document hears it and puts the ghost away */
  document.addEventListener("pointerup", cutGhostHide);
  document.addEventListener("pointercancel", cutGhostHide);
  /* The gesture grammar for a Cut Two control, the same at the
     table and on a pad: a TAP spends (press and release under the
     hold threshold, released on the control); holding past the
     threshold is a PREVIEW for as long as the hold lasts, and
     releasing a preview NEVER spends, wherever the release lands.
     Sliding off or a cancelled press ends everything unspent.
     Two press-less arrivals spend, as a click always has: a
     keyboard/synthetic click (detail 0), and a real click whose
     pointer press never reached this control at all (a stream
     eaten upstream — the click is the only evidence of the tap,
     and the old wiring spent on it). A click trailing a RECORDED
     pointer press is that press's echo and is ignored: the press
     already settled itself, by spending or by previewing. */
  function wireCutHold(btn, hooks) {
    var downAt = 0, timer = null, previewing = false, lastDownAt = 0, seq = 0, previewSeq = -1;
    function endPress(spendIt, ev) {
      if (!downAt) return;
      downAt = 0;
      if (timer) { clearTimeout(timer); timer = null; }
      var was = previewing; previewing = false;
      btn.classList.remove("holding");
      if (was) { previewSeq = seq; hooks.hide(); return; }
      if (spendIt) {
        if (ev && ev.clientX != null) {
          var r = btn.getBoundingClientRect();
          if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
        }
        hooks.spend();
      }
    }
    btn.addEventListener("pointerdown", function () {
      if (btn.disabled) return;
      seq++;
      downAt = Date.now(); lastDownAt = downAt; previewing = false;
      timer = setTimeout(function () {
        timer = null;
        if (!downAt) return;
        previewing = true;
        btn.classList.add("holding");
        hooks.show();
      }, CUT_HOLD_MS);
    });
    btn.addEventListener("pointerup", function (e) { endPress(true, e); });
    btn.addEventListener("pointercancel", function () { endPress(false, null); });
    btn.addEventListener("pointerleave", function () { endPress(false, null); });
    btn.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    btn.addEventListener("click", function (e) {
      if (downAt || previewing) return;
      if (e.detail === 0) { hooks.spend(); return; }
      /* the echo of a settled preview is ignored WITHOUT the
         clock: the 1000ms recency window below used to be the only
         guard, so a preview held past a second — or a release whose
         click handling starved on a slow host — fell through it and
         SPENT on release, breaking the grammar this function states
         ( Audit A3: drive-cutpreview T3/P2, holds of ~0.8s landing
         past the window under load). A preview's release never
         spends, however long the hold or the machine took. */
      if (seq === previewSeq) return;
      if (!lastDownAt || Date.now() - lastDownAt > 1000) hooks.spend();
    });
  }
  function wireQuestion() {
    document.querySelectorAll("[data-cut]").forEach(function (b) {
      var seat = parseInt(b.getAttribute("data-cut"), 10);
      var c0 = G.cur;
      wireCutHold(b, {
        show: function () { cutGhostShow(c0, seat); },
        hide: cutGhostHide,
        spend: function () { useCut(seat); }
      });
    });
    /* Pass 8: the question card and the tools row carry no call —
       the clock (or a full house) closes the window */
  }
  function useCut(i) {
    var c = G.cur, p = G.players[i];
    if (!c || G.phase !== "question" || c.kind === "num" || c.kind === "bluff" || (c.cutBy && c.cutBy[i]) || p.cut <= 0) return;
    p.cut--; c.cutUsed = true;
    c.cutBy = c.cutBy || {}; c.cutBy[i] = true;
    /* G6: the spend consumes the pair committed at the deal (a
       pre-pass save commits its pair here, at first touch, by the
       same rule) — what a hold previewed is what falls */
    commitCutPair(c);
    /* The Private Cut (2026-11-23, Jimmy's call): the pair falls
       on the SPENDER's desk alone. The shared question keeps all
       four answers — a lifeline one player paid for must not
       narrow the field for the whole table — and the lock is per
       player, not per question: another seat with a token in hand
       may still cut the same question for itself, and gets the
       same committed pair. The moment is still staged (Design
       pass 6), but on the spender's desk: Sterling names the play
       from the cutmoment pool (never the answers), the snip
       sounds, a banner names the player over the stage, the
       spender's two pick chips shear fresh-cut on their own desk,
       their control disables, and every other desk is untouched.
       A repaint or resume renders the same state settled — the
       cut class without cutfresh, and no banner, line or sound. */
    /* Road-to-9/10 Pass 5: the night's first scissors are a
       ledger fact — a later spend by another seat names the seat
       that opened the blades; the first spender's own later
       spends keep the plain moment (Sterling does not cite a
       player to themselves). A house seat's spend is staged like
       any other but writes nothing: the ledger keeps the guests'
       stories. */
    if (p.house == null) {
      var T5c = tonightOf(G);
      if (!T5c.firstCut) { T5c.firstCut = { name: p.name, round: G.round }; hostSay("cutmoment", { name: p.name }); }
      else if (T5c.firstCut.name !== p.name) hostSay("cutagain", { name: p.name, first: T5c.firstCut.name });
      else hostSay("cutmoment", { name: p.name });
    } else hostSay("cutmoment", { name: p.name });
    Snd.play("snip");
    renderSeats();
    (c.cutPair || []).forEach(function (ix) {
      var chip = document.querySelector('[data-pick="' + i + "|" + ix + '"]');
      if (chip) chip.classList.add("cutfresh");
    });
    var cb = document.querySelector('[data-cut="' + i + '"]');
    if (cb) {
      cb.disabled = true;
      /* Defect 7 (2026-12-03): the small print was computed only
         when toolsHTML rendered the question, so a Second Cut
         spender's button kept its born "two in hand" for the rest
         of the question while the state already held one. Rewrite
         the spender's own .ct-rest in place, from the same
         cutRestText the render uses — the node keeps its
         wireCutHold wiring, every other seat's button is
         untouched, and no live hold/preview state is rebuilt the
         way a tools-row re-render would rebuild it. At zero the
         print reads "…'s one lifeline", exactly what the next
         question's fresh render says for a spent-out seat: the
         button's print never says spent — CUT SPENT is the desk
         tag's word, and renderSeats above already repaints it.
         (A house seat's button carries no data-cut, so cb is
         null there and its "plays their own" print stands.) */
      var cr = cb.querySelector(".ct-rest");
      if (cr) cr.textContent = cutRestText(p);
    }
    cutBanner(p.name);
    seatCutFlash(i);
    stPoint(i);
    saveTableShow();
  }

  /* ================= Review Pass 8 (2026-11-14) — NO HOST =================
     Sterling runs the show; nobody works the screen. At the table
     the answers now come in through the desks themselves: during
     a question each human seat's desk carries its pick chips, a
     tap locks that seat's answer with the clock's own timestamp,
     and the settlement is derived from the picks — the mark
     screen's tap-in trust is gone, and Quick Draw is judged on
     real locks for the first time at the table. The window closes
     on the clock, or early — after the pace grace — when every
     human seat is in. The old mark screen survives only as the
     landing for a save written before this pass. */
  function deskPicksHTML(p, i) {
    var c = G.cur;
    if (!c || G.phase !== "question" || c.resolved || p.house != null || !c.opts) return "";
    if (c.kind === "bluff") {
      if (!c.bluffDealt) return "";
      var bp = (c.bluffPicks && c.bluffPicks[i] != null) ? c.bluffPicks[i] : -1;
      return '<span class="pick-chips">' + c.opts.map(function (o, oi) {
        return '<button class="pick-chip' + (bp === oi ? " locked" : "") + '" data-pick="' + i + "|" + oi + '"' + (o.by === i ? " disabled" : "") + ">" + (oi + 1) + "</button>";
      }).join("") + "</span>";
    }
    if (c.kind !== "mcq" && c.kind !== "survey") return "";
    var pk = (c.picks && c.picks[i]) ? c.picks[i].opt : -1;
    return '<span class="pick-chips">' + c.opts.map(function (o, oi) {
      var myCut = !!(c.cutBy && c.cutBy[i] && c.cutPair && c.cutPair.indexOf(oi) >= 0);
      return '<button class="pick-chip' + (pk === oi ? " locked" : "") + (myCut ? " cut" : "") + '" data-pick="' + i + "|" + oi + '"' + (o.gone || myCut ? " disabled" : "") + ">" + (oi + 1) + "</button>";
    }).join("") + "</span>";
  }
  function deskPick(i, oi) {
    var c = G.cur, p = G.players[i];
    if (!c || G.phase !== "question" || c.resolved || !p || p.house != null) return;
    if (c.kind === "bluff") {
      if (!c.bluffDealt || !c.opts || !c.opts[oi] || c.opts[oi].by === i) return;
      c.bluffPicks = c.bluffPicks || {};
      if (c.bluffPicks[i] === oi) delete c.bluffPicks[i]; else c.bluffPicks[i] = oi;
    } else if (c.kind === "mcq" || c.kind === "survey") {
      if (!c.opts || !c.opts[oi] || c.opts[oi].gone) return;
      if (c.cutBy && c.cutBy[i] && c.cutPair && c.cutPair.indexOf(oi) >= 0) return;
      c.picks = c.picks || {};
      /* a fresh lock restamps the seat: changing your mind trades
         your place in the quick-draw race for the new certainty */
      if (c.picks[i] && c.picks[i].opt === oi) delete c.picks[i];
      else {
        var at = c.elapsed || 0;
        if (c.pickFloor && at <= c.pickFloor) { c.pickSeq = (c.pickSeq || 0) + 1; at = c.pickFloor + c.pickSeq * 0.001; }
        c.picks[i] = { opt: oi, at: at };
      }
    } else return;
    Snd.play("tick");
    renderSeats();
    saveTableShow();
    tableAllInCheck();
  }
  var tableGraceTimer = null, tableGraceCur = null;
  function tableAllInCheck() {
    var c = G.cur;
    if (!c || G.phase !== "question" || c.resolved) return;
    if (c.kind !== "mcq" && c.kind !== "survey" && c.kind !== "bluff") return;
    var allIn = G.players.every(function (p, i) {
      if (p.house != null) return true;
      if (c.kind === "bluff") return c.bluffPicks && c.bluffPicks[i] != null;
      return !!(c.picks && c.picks[i]);
    });
    if (!allIn) {
      if (tableGraceTimer && tableGraceCur === c) { clearTimeout(tableGraceTimer); tableGraceTimer = null; tableGraceCur = null; }
      if (plotState === "breath") setPlot("question"); /* a withdrawn pick lets the room breathe again */
      return;
    }
    if (tableGraceTimer && tableGraceCur === c) return;
    setPlot("breath"); /* Graphics Pass 2: everyone is in — the room holds its breath */
    tableGraceCur = c;
    tableGraceTimer = setTimeout(function () {
      tableGraceTimer = null;
      var was = tableGraceCur; tableGraceCur = null;
      if (!G || G.cur !== was || G.phase !== "question" || was.resolved) return;
      callIt();
    }, paceCfg() ? paceCfg().grace : 3000);
  }
  /* the vote beat's landing for a live question: the marks, the
     lock order and the lock times are derived from the picks and
     the house rolls, and the reveal runs — no screen between */
  function settleFromPicks() {
    var c = G.cur; if (!c) return;
    G.phase = "vote";
    c.marks = {}; c.lockOrder = []; c.lockTimes = {}; c.lockSeq = 0;
    if (c.kind === "bluff") {
      bluffHousePicks();
      Object.keys(c.bluffPicks || {}).forEach(function (k) {
        var o = c.opts[c.bluffPicks[k]];
        if (o && o.ok) c.marks[k] = true;
      });
    } else {
      housePreMark();
      Object.keys(c.picks || {}).forEach(function (k) {
        var pk = c.picks[k];
        if (!pk || !c.opts[pk.opt]) return;
        c.lockTimes[k] = pk.at;
        if (c.opts[pk.opt].ok) c.marks[k] = 1;
      });
      syncLockOrder();
    }
    c.voteAt = Date.now();
    renderSeats();
    revealAnswer();
  }

  /* ---------- the finger-vote ---------- */
  function callIt() {
    if (!G || !G.cur || G.phase !== "question" || G.cur.resolved) return;
    G.cur.resolved = true; stopClock();
    houseLapseCuts();
    G.cur.bankValue = G.cur.betRound ? 0 : (G.cur.kind === "bluff" ? G.cur.value : earned(G.cur.value, G.cur.elapsed, G.cur.clockTotal));
    voteBeat();
  }
  function voteBeat() {
    G.phase = "vote-count";
    G.cur.marks = {};
    G.cur.lockOrder = [];
    G.cur.lockTimes = {};
    G.cur.lockSeq = 0;
    G.cur.voteAt = null;
    renderSeats();
    stage('<div class="q-cat">' + (G.cur.decider ? "THE DECIDER" : "EVERYBODY READY?") + '</div>' +
      '<div class="round-title" id="voteCount">ANSWERS IN…</div>' +
      '<p class="round-text">' + (G.cur.decider && G.decider
        ? G.decider.eligible.map(function (i) { return esc(G.players[i].name); }).join(" and ") + " — numbers ready, shout yours on SHOW ME. Everybody else: witness."
        : G.cur.kind === "bluff"
        ? "Every pick is in — one of them is true, and the rest are this table's own lies."
        : G.cur.kind === "num"
        ? (G.cur.guesses ? "Every number is locked in. Who came closest?" : "Numbers ready — shout yours on SHOW ME.")
        : "Every answer is locked on a desk. Who's holding the right one?") + "</p>");
    hostQuiet(); /* Shrink Pass 1: the countdown needs no patter */
    Snd.play("vote");
    saveTableShow();
    var steps = ["3", "2", "1", "SHOW ME!"];
    var si = 0;
    clearInterval(voteTimer);
    voteTimer = setInterval(function () {
      var vc = $("voteCount");
      if (!vc || !G || G.phase !== "vote-count") { clearInterval(voteTimer); voteTimer = null; return; }
      vc.textContent = steps[si];
      vc.classList.remove("pop"); void vc.offsetWidth; vc.classList.add("pop");
      si++;
      if (si >= steps.length) {
        clearInterval(voteTimer); voteTimer = null;
        /* Pass 8: a live question settles from its desk picks —
           the mark screen remains only for a pre-pass save that
           lands in this beat with no picks to settle from */
        var c = G.cur;
        if (c && c.picksLive && (c.kind === "mcq" || c.kind === "survey" || c.kind === "bluff")) settleFromPicks();
        else if (c && c.picksLive && c.kind === "num" && c.guesses) settleFromGuesses();
        else markScreen();
      }
    }, 450);
  }
  /* Designer's pass P9 (2026-11-11): the mark screen keeps the
     answers on stage, dimmed — the room watches each marked
     seat's face gather on the right slab as the host taps,
     instead of marking against a question that vanished. The
     correct slab is the one wearing chips; a cut slab can never
     wear one (a cut option is never the answer). Guess questions
     (no slabs) and the Decider keep their text-only screen. */
  function markGridHTML() {
    var c = G.cur;
    if (!c || !c.opts || c.decider) return "";
    var btns = c.opts.map(function (o, i) {
      return '<button class="ans-btn' + (o.gone ? " cut" : "") + '" disabled>' +
        '<span class="letter">' + (i + 1) + '</span><span class="ans-tx"><span class="vote-chips"></span>' + esc(o.t) + '</span></button>';
    }).join("");
    return '<div class="answers marking">' + btns + "</div>";
  }
  function paintVoteChips() {
    var grid = document.querySelector(".answers.marking");
    if (!grid || !G || !G.cur || !G.cur.opts) return;
    var okIx = -1;
    G.cur.opts.forEach(function (o, i) { if (o.ok) okIx = i; });
    var slabs = grid.querySelectorAll(".ans-btn");
    slabs.forEach(function (b) { var box = b.querySelector(".vote-chips"); if (box) box.innerHTML = ""; });
    if (okIx < 0 || !slabs[okIx]) return;
    var box = slabs[okIx].querySelector(".vote-chips");
    if (!box) return;
    var order = (Array.isArray(G.cur.lockOrder) && G.cur.lockOrder.length) ? G.cur.lockOrder : Object.keys(G.cur.marks || {}).map(Number);
    var h = "";
    order.forEach(function (i) {
      if (!G.cur.marks || !G.cur.marks[i]) return;
      var p = G.players[i]; if (!p) return;
      h += '<span class="vote-chip pod' + i + '" title="' + esc(p.name) + '">' + medallionSVG(p.name, i) + "</span>";
    });
    box.innerHTML = h;
  }
  /* Pass 8: the mark screens are retired — the desks carry the
     picks now — so the reveal itself gathers the medallion chips
     the mark screen used to gather: the banking seats' chips on
     the correct slab, and on a Bluff every slab wears the chips
     of the seats it fooled (the Face Pass grammar, kept). Reads
     only settled state (marks / lockOrder / bluffPicks), so a
     resumed repaint hangs the same chips. */
  function paintRevealChips() {
    var c = G.cur; if (!c || !c.opts) return;
    document.querySelectorAll("#stage .answers [data-chips]").forEach(function (box) {
      var oi = +box.getAttribute("data-chips"), h = "";
      if (c.kind === "bluff") {
        Object.keys(c.bluffPicks || {}).forEach(function (k) {
          if (c.bluffPicks[k] !== oi) return;
          var p = G.players[+k]; if (!p) return;
          h += '<span class="vote-chip pod' + k + '" title="' + esc(p.name) + '">' + medallionSVG(p.name, +k) + "</span>";
        });
      } else if (c.opts[oi] && c.opts[oi].ok) {
        var order = (Array.isArray(c.lockOrder) && c.lockOrder.length) ? c.lockOrder : Object.keys(c.marks || {}).map(Number);
        order.forEach(function (i) {
          if (!c.marks || !c.marks[i]) return;
          var p = G.players[i]; if (!p) return;
          h += '<span class="vote-chip pod' + i + '" title="' + esc(p.name) + '">' + medallionSVG(p.name, i) + "</span>";
        });
      }
      box.innerHTML = h;
    });
  }
  function markScreen() {
    if (G.cur && G.cur.kind === "bluff") { bluffMarkScreen(); return; }
    G.phase = "vote";
    renderSeats();
    stage('<div class="q-headrow"><span class="cat-pill">' + catEmblem(G.cur.cat) + esc(G.cur.cat.toUpperCase()) + '</span><span class="q-kind">WHO HAD IT?</span></div>' +
      '<div class="q-text' + wearCls(G.round, !!G.cur.decider) + '" style="font-size:clamp(18px,3vw,25px)">' + esc(G.cur.q.q) + cardDressHTML((G.cur.decider || G.cur.betRound) ? 1 : meltMult(G.cur.elapsed, G.cur.clockTotal)) + "</div>" +
      '<p class="round-text">' + (G.cur.decider && G.decider
        ? "Only the tied leaders play this one. Who called the closest number? Tap their seat — a dead heat between them, tap both, and the Decider goes again."
        : G.cur.kind === "num"
        ? "Who called the closest number? Tap their seat — tap two seats if it's a dead heat."
        : "Tap the seat of everyone holding up the right fingers. Wrong fingers, no tap — and nobody loses a thing either way.") + "</p>" +
      markGridHTML() +
      '<button class="btn-gold" id="btnReveal">REVEAL THE ANSWER</button>');
    hostQuiet(); /* Shrink Pass 1: the marking grid instructs itself */
    G.cur.voteAt = Date.now();
    housePreMark();
    paintVoteChips();
    $("btnReveal").addEventListener("click", revealAnswer);
    saveTableShow();
  }

  /* ================= The Ten, pass 3 — SHOW THE BAND =================
     The Difficulty Ramp (Design pass 5) dealt every question a band
     — 1 Warm, 2 Middle, 3 Deep Cut — and until now the band was the
     dealer's private knowledge, shaping the show from backstage.
     This pass prints it: a small engraved tag in the question
     card's header line, beside the category, on the table card,
     the online host card and every pad, from question open through
     the reveal (every header repaint carries it). The table reads
     the dealt entry itself (c.q.d); online, the band is public
     protocol — the host names it on publish, the room validates
     and deals it back in the snapshot's question view, and screens
     read THAT (falling back to the host's own dealt entry, the
     very record it published). A question with no band — the
     nightly special, whose served shape carries none — wears no
     tag; a band is never invented. Wording is exact and learned
     by the room: WARM · MIDDLE · DEEP CUT. */
  var BAND_WORDS = { 1: "WARM", 2: "MIDDLE", 3: "DEEP CUT" };
  function bandWord(d) { return (d === 1 || d === 2 || d === 3) ? BAND_WORDS[d] : null; }
  /* Research pass 1: the band a dealt question wears — the
     band it was dealt as where a deal stamped one (the
     calibration ledger may have moved it), else the authored
     tag, else nothing (the nightly special wears no band) */
  function curBand(c) { return (c && c.dealtBand != null) ? c.dealtBand : (c && c.q ? c.q.d : null); }
  function bandTagHTML(d) {
    var w = bandWord(d);
    return w ? '<span class="band-tag b' + d + '">' + w + "</span>" : "";
  }
  /* Subtraction Pass III — CALIBRATION IN THE OPEN: the visible
     companion to the band tag. When the ledger has re-marked the
     question, the card says so beside the band it now wears —
     the correction is printed, never just applied. The band is
     public presentation on the big screens by design (the pads
     carry no band), so the mark lives exactly where the band
     lives: table card, host card, their reveals. The mark reads
     the DEALT band against the authored tag — the same frozen
     fact its neighbour band tag prints — never the live ledger:
     a reveal records tonight's answers before it paints, and
     the mark describes the band the question was dealt under,
     not the ledger's newest mood. */
  function remarkTagHTML(q, dealt) {
    if (!q) return "";
    var d = (typeof dealt === "number") ? dealt : effBand(q);
    return d !== q.d ? '<span class="band-remark">RE-MARKED</span>' : "";
  }
  /* online, the band of the question on screen: the snapshot's
     public view first (the room's dealt fact), the host's own
     dealt entry behind it */
  function ogBandOf(q, e) {
    if (q && q.band != null) return q.band;
    if (e && e.dealtBand != null) return e.dealtBand; /* Research pass 1: the host's own dealt band, behind the room's word */
    return e && e.bank ? e.bank.d : null;
  }

  /* ================= The Ten, pass 2 — THE NUMBER DIAL =================
     Closest-number reveals get a machine, in two forms from one
     geometry, because the two rooms honestly hold different data.
     Online, every player's number exists (the pads submitted them;
     the reveal payload carries them), so the host paints the
     SPREAD: a brass rail spanning the padded extent of guesses ∪
     truth, a standing pin per guess in the seat's colour, the
     truth as a brass gate, and a needle that sweeps from the low
     end and stops dead ON the truth. At the table the numbers are
     shouted and never entered — only the closest seats are marked
     — so the table paints the COUNT: an odometer that races up
     from zero and lands exactly on the truth, which then takes the
     big-number treatment it has always had. No number is invented
     anywhere: the spread is drawn only from payload results, and
     the count shows only the truth. Pads get the settled spread —
     the map without the sweep; the sweep is host theatre. Survey
     reveals are answer reveals and are untouched.
     Depth is drawn, per the standing rule: pins stand on painted
     shadows with a lit top edge, the rail is brass with a bright
     top rim, the gate a framed portal — flat code, dimensional
     read, no 3D engine anywhere near it. */

  /* The geometry, pure: (guesses, truth) -> positions. guesses are
     {seat, name, num, crown?}; entries with num == null are not
     guesses and are dropped. The extent is the guesses ∪ truth,
     padded by 12% of the span on each side (a span of zero pads by
     5% of the value, floor 1), so no pin or the gate ever sits on
     the rail's very ends. Positions are percentages of that extent.
     A pin's distance is |num - truth|. Crowns: if ANY guess
     carries an explicit crown flag (the server's own verdict,
     online), crowns are taken verbatim; otherwise the closest by
     distance wear them, ties sharing. Rows: pins sort by position;
     a pin whose label would crowd the previous pin on a row (under
     11% of rail away) takes the other row — equal guesses always
     split across the two rows, a third at one spot falls back to
     row 0 rather than inventing a third. */
  var DIAL_PAD_FRAC = 0.12, DIAL_LABEL_GAP = 11;
  function dialLayout(guesses, truth) {
    var gs = (guesses || []).filter(function (g) { return g && g.num != null && isFinite(Number(g.num)); })
      .map(function (g) {
        return { seat: g.seat, name: g.name, num: Number(g.num), crown: g.crown != null ? !!g.crown : null };
      });
    var vals = gs.map(function (g) { return g.num; }); vals.push(truth);
    var lo0 = Math.min.apply(null, vals), hi0 = Math.max.apply(null, vals);
    var span = hi0 - lo0;
    var padAmt = span > 0 ? span * DIAL_PAD_FRAC : Math.max(1, Math.abs(truth) * 0.05);
    var lo = lo0 - padAmt, hi = hi0 + padAmt;
    function pct(v) { return (v - lo) / (hi - lo) * 100; }
    var anyCrown = gs.some(function (g) { return g.crown != null; });
    var minDist = null;
    gs.forEach(function (g) {
      g.dist = Math.abs(g.num - truth);
      if (minDist === null || g.dist < minDist) minDist = g.dist;
    });
    gs.forEach(function (g) {
      g.closest = anyCrown ? !!g.crown : (minDist !== null && g.dist === minDist);
      g.pct = pct(g.num);
    });
    gs.sort(function (a, b) { return (a.pct - b.pct) || (a.seat - b.seat); });
    var rowLast = [-Infinity, -Infinity];
    gs.forEach(function (g) {
      var row = 0;
      if (g.pct - rowLast[0] < DIAL_LABEL_GAP) row = (g.pct - rowLast[1] < DIAL_LABEL_GAP) ? 0 : 1;
      g.row = row; rowLast[row] = g.pct;
    });
    return { lo: lo, hi: hi, truthPct: pct(truth), pins: gs };
  }
  function dialFmt(n) { return Number(n).toLocaleString("en-US"); }
  /* the spread's guesses from a reveal payload: the seats that
     actually entered a number, crowned by the server's verdict */
  function dialGuesses(players, results) {
    return (results || []).filter(function (res) { return res.num != null; }).map(function (res) {
      var p = players && players[res.seat];
      return { seat: res.seat, name: p ? p.name : "Player " + (res.seat + 1), num: res.num, crown: !!res.correct };
    });
  }
  function spreadDialHTML(guesses, truth, opts) {
    opts = opts || {};
    var L = dialLayout(guesses, truth);
    var pins = L.pins.map(function (p) {
      var edge = p.pct < 9 ? " edge-l" : p.pct > 91 ? " edge-r" : "";
      return '<div class="dial-pin r' + p.row + (opts.mine === p.seat ? " mine" : "") + '" data-seat="' + p.seat + '" data-num="' + p.num + '" data-pct="' + p.pct.toFixed(2) + '" style="left:' + p.pct.toFixed(2) + '%">' +
        '<span class="dial-lab' + (opts.settled ? " lit" : "") + edge + '"><b>' + esc(p.name) + "</b> " + dialFmt(p.num) +
        "<i>" + (p.dist === 0 ? "EXACT" : "off by " + dialFmt(p.dist)) + "</i></span>" +
        '<span class="dial-stem"></span>' +
        '<span class="dial-disc' + (p.closest ? " closest" : "") + '" style="--pin:' + (PCOLORS[p.seat % PCOLORS.length]) + '">' + (p.closest ? "★" : "") + "</span></div>";
    }).join("");
    return '<div class="dial spread' + (opts.pad ? " pad" : "") + (opts.settled ? " landed" : "") + '" data-settled="' + (opts.settled ? "1" : "0") + '" data-truth="' + truth + '" data-truthpct="' + L.truthPct.toFixed(2) + '">' +
      '<div class="dial-rail"></div>' +
      '<div class="dial-gate" style="left:' + L.truthPct.toFixed(2) + '%"><span class="dial-gate-num">' + dialFmt(truth) + "</span></div>" +
      pins +
      '<div class="dial-needle" style="left:' + (opts.settled ? L.truthPct.toFixed(2) : "0") + '%"></div></div>';
  }
  function countDialHTML(truth, settled) {
    return '<div class="count-dial' + (settled ? " landed" : "") + '" data-truth="' + truth + '">' +
      '<div class="wager-amt count-num">' + dialFmt(settled ? truth : 0) + "</div>" +
      '<div class="count-rail"><div class="count-fill" style="width:' + (settled ? "100" : "0") + '%"></div></div></div>';
  }
  /* the sweep discipline is the wheel's: 16ms frames, an ease that
     dies into the stop, a run token + a still-in-the-DOM check so
     a phase change orphans nothing, and a snap — tapping the dial
     (CONTINUE is already on stage) finishes it instantly. The
     needle's final position is ASSIGNED from the layout's truthPct
     at the finish, never accumulated, so the stop is exact by
     construction. A settled repaint never calls the runners at
     all: its markup was born landed. */
  var DIAL_MS = 1600, COUNT_MS = 1500;
  function dialEase(f) { return 1 - Math.pow(1 - f, 4); }
  function dialNow() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function runSpreadDial(dial) {
    if (!dial || dial.getAttribute("data-settled") === "1") return;
    var needle = dial.querySelector(".dial-needle");
    var truthPct = parseFloat(dial.getAttribute("data-truthpct"));
    var pins = Array.prototype.slice.call(dial.querySelectorAll(".dial-pin"));
    var pinPcts = pins.map(function (p) { return parseFloat(p.getAttribute("data-pct")); });
    var run = (dial._dialRun || 0) + 1; dial._dialRun = run;
    var t0 = dialNow(), lastBand = 0, passed = {};
    function finish() {
      if (dial._dialRun !== run) return;
      dial._dialRun = run + 1000;
      if (needle) needle.style.left = truthPct + "%";
      pins.forEach(function (p) { var l = p.querySelector(".dial-lab"); if (l) l.classList.add("lit"); });
      dial.classList.add("landed");
      Snd.wheelClunk();
    }
    dial.addEventListener("click", finish);
    function step() {
      if (dial._dialRun !== run || !document.body.contains(dial)) return;
      var f = (dialNow() - t0) / DIAL_MS; if (f > 1) f = 1;
      var p = truthPct * dialEase(f);
      if (needle) needle.style.left = p + "%";
      pins.forEach(function (pin, i) {
        if (!passed[i] && p >= pinPcts[i] - 0.001) {
          passed[i] = 1;
          var l = pin.querySelector(".dial-lab"); if (l) l.classList.add("lit");
          Snd.dialTick(Math.min(1, pinPcts[i] / 100), true);
        }
      });
      var band = Math.floor(p / 7);
      if (band > lastBand) { lastBand = band; if (f < 1) Snd.dialTick(Math.min(1, p / 100), false); }
      if (f < 1) { setTimeout(step, 16); return; }
      finish();
    }
    setTimeout(step, 30);
  }
  function runCountDial(dial) {
    if (!dial || dial.classList.contains("landed")) return;
    var truth = parseFloat(dial.getAttribute("data-truth"));
    var numEl = dial.querySelector(".count-num");
    var fill = dial.querySelector(".count-fill");
    var run = (dial._dialRun || 0) + 1; dial._dialRun = run;
    var t0 = dialNow(), lastBand = 0;
    function finish() {
      if (dial._dialRun !== run) return;
      dial._dialRun = run + 1000;
      if (numEl) numEl.textContent = dialFmt(truth);
      if (fill) fill.style.width = "100%";
      dial.classList.add("landed");
      Snd.wheelClunk();
    }
    dial.addEventListener("click", finish);
    function step() {
      if (dial._dialRun !== run || !document.body.contains(dial)) return;
      var f = (dialNow() - t0) / COUNT_MS; if (f > 1) f = 1;
      var e = dialEase(f);
      if (numEl) numEl.textContent = dialFmt(Math.round(truth * e));
      if (fill) fill.style.width = (e * 100) + "%";
      var band = Math.floor(e * 14);
      if (band > lastBand) { lastBand = band; if (f < 1) Snd.dialTick(e, false); }
      if (f < 1) { setTimeout(step, 16); return; }
      finish();
    }
    setTimeout(step, 30);
  }

  /* ---------- the reveal (scores commit first, effects after) ---------- */
  /* Design pass 3: the Quick-Draw winner at the table. Multiple-
     choice only (guess kinds are excluded — closeness, not speed).
     The host's marks are the correctness record and cur.lockOrder is
     the commit order, so the winner is the first marked seat in lock
     order — recomputed identically by buildTableFx on a resumed
     reveal, which is why this is a pure function of marks+lockOrder. */
  function quickDrawWinner(c) {
    if (!c || c.kind !== "mcq") return -1;
    var order = Array.isArray(c.lockOrder) ? c.lockOrder : [];
    for (var k = 0; k < order.length; k++) if (c.marks[order[k]]) return order[k];
    /* a record with marks but no order (pre-pass saves): fall back to
       the earliest marked seat, deterministically */
    var marked = Object.keys(c.marks || {}).map(Number).sort(function (a, b) { return a - b; });
    return marked.length ? marked[0] : -1;
  }
  var QUICK_DRAW_BONUS = GH_RULES.QUICK_DRAW_BONUS;
  /* ---------- Gameplay-visuals pass G5 — THE PHOTO-FINISH ----------
     The reveal draws the race the quick-draw already judged: the
     correct finishers standing on a slim brass track, in the order
     they locked in, spaced by their margins. One builder serves
     both big screens — the table feeds it the lock order the
     settlement itself used (cur.lockOrder, so the strip can never
     disagree with who took the quick-draw) with margins from the stamped
     lockTimes the marks and the house seats' simulated lock-ins
     share; the online host feeds it the reveal's correct results
     ordered by the server-received lockMs. It is furniture, not a
     verdict: pure markup from the record, born complete on every
     repaint (a resync rebuilds it identically, with no racing
     animation), and it touches no settlement, timing or line. */
  function pfMargin(ms) { return "+" + (ms / 1000).toFixed(1) + "s"; }
  function photoFinishHTML(finishers, players, qdAmt) {
    if (!finishers || !finishers.length) return "";
    var n = finishers.length;
    var t0 = finishers[0].ms, tN = finishers[n - 1].ms;
    var span = (t0 != null && tN != null) ? (tN - t0) : 0;
    var pos = finishers.map(function (f, i) {
      if (n === 1) return 0;
      if (span > 0 && f.ms != null) return (f.ms - t0) / span * 100;
      return i / (n - 1) * 100;
    });
    /* near-ties would stack their labels: walk the line once and
       hold a minimum gap, order untouched — the labels still carry
       the true margins; the discs just queue politely */
    var GAP = 13;
    for (var i = 1; i < n; i++) if (pos[i] < pos[i - 1] + GAP) pos[i] = pos[i - 1] + GAP;
    if (n > 1 && pos[n - 1] > 100) {
      var over = pos[n - 1] - 100;
      for (var j = 0; j < n; j++) pos[j] = Math.max(0, pos[j] - over);
    }
    var chips = finishers.map(function (f, i) {
      var p = players && players[f.seat];
      var nm = p ? p.name : "Player " + (f.seat + 1);
      var tag;
      if (n === 1) tag = "ONLY FINISHER — +$" + (qdAmt || QUICK_DRAW_BONUS);
      else if (i === 0) tag = "FIRST · QUICK DRAW +$" + (qdAmt || QUICK_DRAW_BONUS);
      else tag = (f.ms != null && t0 != null) ? pfMargin(f.ms - t0) : "IN";
      var edge = pos[i] < 10 ? " edge-l" : pos[i] > 90 ? " edge-r" : "";
      return '<div class="pf-chip" data-seat="' + f.seat + '" data-ms="' + (f.ms != null ? Math.round(f.ms) : "") + '" style="left:' + pos[i].toFixed(2) + '%">' +
        '<span class="pf-lab' + edge + '"><b>' + esc(nm) + "</b><i>" + tag + "</i></span>" +
        '<span class="pf-disc' + (i === 0 ? " first" : "") + '" style="--pin:' + (PCOLORS[f.seat % PCOLORS.length]) + '">' + (i === 0 ? "★" : "") + "</span></div>";
    }).join("");
    return '<div class="pf-strip"><div class="pf-rail"></div>' + chips + '<div class="pf-cap">PHOTO FINISH</div></div>';
  }
  /* ---------- Hot Streaks (New programme pass 3) ----------
     A streak is consecutive MULTIPLE-CHOICE questions banked.
     Guess kinds (num/survey) are NEUTRAL — they neither build nor
     break a run — and the Decider never reaches this code (its
     branch in revealAnswer returns first). SUBTRACTION PASS I
     (2026-11-23): streaks no longer PAY — the bonus was a positive
     feedback loop paying the player already running away with the
     night. The run still counts, Sterling still names its moments
     (reaching 3, reaching 5, a long run dying), and the pods still
     show it — narration only, never money. This function is
     the table's whole settlement, and it is PURE: given the kind,
     the marks and the runs going in, it returns the runs coming
     out and the reveal's ONE named moment
     (reaching 5+ outranks reaching 3, which outranks a streak of
     4+ dying; inside a family the higher count wins, then the
     earlier seat). revealAnswer commits its verdict exactly once
     and records it on the question (streakFx/streakMoment), so a
     resumed reveal repaints from the record —
     the online room server runs the identical settlement. */
  function streakOutcomes(kind, marks, streaksIn, round) {
    var streakOut = {}, bonuses = {}, events = [];
    var seats = [];
    for (var k = 0; k < streaksIn.length; k++) seats.push(k);
    if (kind !== "mcq") {
      seats.forEach(function (i) { streakOut[i] = streaksIn[i] || 0; bonuses[i] = 0; });
      return { streakOut: streakOut, bonuses: bonuses, moment: null };
    }
    seats.forEach(function (i) {
      var before = streaksIn[i] || 0, after = 0, bonus = 0;
      if (marks[i]) {
        after = before + 1;
        if (after >= 5 && before < 5) events.push({ type: "reach5", seat: i, n: after });
        else if (after >= GH_RULES.STREAK_MIN && before < GH_RULES.STREAK_MIN) events.push({ type: "reach3", seat: i, n: after });
      } else if (before >= GH_RULES.STREAK_DEATH_MIN) events.push({ type: "death", seat: i, n: before });
      streakOut[i] = after; bonuses[i] = bonus;
    });
    var rank = { reach5: 0, reach3: 1, death: 2 };
    events.sort(function (a, b) { return (rank[a.type] - rank[b.type]) || (b.n - a.n) || (a.seat - b.seat); });
    return { streakOut: streakOut, bonuses: bonuses, moment: events.length ? events[0] : null };
  }
  /* speaks a settled streak moment through the authored pools;
     returns true when it spoke (the caller then skips its generic
     beat — the AI beat latches are never consumed by a named
     moment, the quick-draw discipline) */
  function streakLineSay(moment, players) {
    if (!moment || !players) return false;
    var p = players[moment.seat];
    if (!p) return false;
    hostSay(moment.type === "death" ? "streakdeath" : (moment.type === "reach5" ? "streak5" : "streak3"),
      { name: p.name, n: moment.n });
    return true;
  }
  /* Dynamics pass D1 — THE TABLE POT (table settlement half).
     Money nobody banks feeds the pot; the online room server
     runs the identical rule (closeQuestion in room.js). Since
     Pass 4 the brass belongs to the last question's bankers —
     the feed rule itself never changed, only the award.
     PURE: given the question in its settled state — the marks ARE
     the answer record at the table — and the seats' bets, it
     returns what this question feeds. Rounds 1-2 feed only on a
     FULL miss, and the figure is the question's settled bankValue:
     the drained amount a winner would have taken, with the
     Headline/Golden doubling already folded into it at deal time.
     The Big Finish has no bankValue, so each seat the room did NOT
     mark feeds its own stake instead — bet x $100. The Decider
     banks $0 by design and feeds nothing. The pot is never a
     score: it is added to the champion's DISPLAYED total and
     recorded purse at the finale, and only there. */
  function tablePotFeed(c, players) {
    if (!c || c.decider) return 0;
    var winners = Object.keys(c.marks || {}).map(Number);
    if (c.betRound) {
      var fed = 0;
      (players || []).forEach(function (p, i) { if (!c.marks[i]) fed += (p.bet || 1) * 100; });
      return fed;
    }
    return winners.length ? 0 : (c.bankValue || 0);
  }
  /* which named pot beat a feed earns, judged against the pot as
     it stood BEFORE this question: the night's first feeding, or
     the feeding that carries the pot past a thousand. Anything
     else feeds quietly — the vessel and the coins tell it. */
  function potMomentFor(before, fed) {
    if (!(fed > 0)) return null;
    if (!(before > 0)) return "first";
    if (before < 1000 && before + fed >= 1000) return "grand";
    return null;
  }
  /* Road-to-9/10 Pass 4 — THE POT'S SECOND ACT: the pot's
     award, computed once at the crowning from the bankers of
     the last question (captured at its reveal: G.potWinners /
     OG.potWinners). The crown no longer carries the brass:
     the last question's bankers split it in equal shares
     rounded to the game's $10 grammar, and a last question
     that beat the whole table leaves it with the house. A $0
     pot has no award and prints nothing, exactly as before. */
  function potAwardOf(potAmt, seats, players) {
    if (!(potAmt > 0)) return null;
    var takers = (seats || []).filter(function (i) { return !!players[i]; });
    if (!takers.length) return { house: true, amt: potAmt, seats: [], shares: {}, share: 0, names: "" };
    var share = Math.max(10, Math.round(potAmt / takers.length / 10) * 10);
    var shares = {};
    takers.forEach(function (i) { shares[i] = share; });
    var names = takers.map(function (i) { return players[i].name; });
    var spoken = names.length === 1 ? names[0]
      : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
    return { house: false, amt: potAmt, seats: takers, shares: shares, share: share, names: spoken };
  }
  function potAwardLine(award) {
    if (!award) return "";
    if (award.house) return authoredLine("pothouse", { amount: money(award.amt) });
    return authoredLine(award.seats.length > 1 ? "potshare" : "potaward",
      { names: award.names, amount: money(award.amt), share: money(award.share) });
  }
  /* the Awards Board's fifth line: the pot's own honour,
     present only on a night the pot was taken */
  function potAwardEntry(award, players) {
    if (!award || award.house) return null;
    return { k: "THE POT", winners: award.seats.map(function (i) { return { name: players[i].name, v: money(award.shares[i]) }; }) };
  }
  /* ============ Road-to-9/10 Pass 5 — THE TONIGHT LEDGER ============
     Sterling keeps a short memory inside the night: the wrong
     answer this table fell for together, the Bluff's best lie in
     its own words, the first scissors spent, the Golden
     Question's bankers. Facts only — recorded at the same commits
     that move the money, human seats only (a house seat's fall is
     a policy roll, not a story) — and spent back at the beats a
     host would spend them: the trap names itself at its own
     reveal, a later Cut names the first, the breaks and the
     Report Card quote the night back at the table. The fragments
     below are composed prose in the Intermission recap's grammar;
     every var is guaranteed by its gate, the rematch pools'
     discipline. */
  function newTonight() { return { trap: null, bluff: null, firstCut: null, golden: null }; }
  function tonightOf(holder) { if (!holder.tonight) holder.tonight = newTonight(); return holder.tonight; }
  function tonightFromSave(v) {
    if (!v || typeof v !== "object") return null;
    var names = function (a) { return Array.isArray(a) ? a.filter(function (s) { return typeof s === "string" && s; }) : []; };
    var T = newTonight();
    if (v.trap && typeof v.trap.answer === "string" && names(v.trap.names).length >= 2)
      T.trap = { answer: v.trap.answer, names: names(v.trap.names), n: Math.max(2, Math.floor(v.trap.n) || 2) };
    if (v.bluff && typeof v.bluff.lie === "string" && v.bluff.lie && typeof v.bluff.name === "string" && v.bluff.name)
      T.bluff = { lie: v.bluff.lie, name: v.bluff.name, n: Math.max(1, Math.floor(v.bluff.n) || 1) };
    if (v.firstCut && typeof v.firstCut.name === "string" && v.firstCut.name)
      T.firstCut = { name: v.firstCut.name, round: Math.floor(v.firstCut.round) || 1 };
    if (v.golden && names(v.golden.names).length)
      T.golden = { names: names(v.golden.names) };
    return (T.trap || T.bluff || T.firstCut || T.golden) ? T : null;
  }
  /* the shape of a trap: two or more picks on the SAME wrong
     answer. picks: [{opt, ok, name, text}] in seat order. Returns
     {answer, names, n} for the largest fellowship (the earliest
     dealt wins a tie), or null. */
  function trapShape(picks) {
    var byOpt = {}, order = [];
    (picks || []).forEach(function (pk) {
      if (!pk || pk.opt == null || pk.ok) return;
      if (!byOpt[pk.opt]) { byOpt[pk.opt] = []; order.push(pk.opt); }
      byOpt[pk.opt].push(pk);
    });
    var best = null;
    order.forEach(function (k) {
      var g = byOpt[k];
      if (g.length >= 2 && (!best || g.length > best.n))
        best = { answer: g[0].text, names: g.map(function (x) { return x.name; }), n: g.length };
    });
    return best;
  }
  function noteTrap(T, cand) { if (cand && (!T.trap || cand.n > T.trap.n)) T.trap = cand; }
  function bluffFrag(b, v) {
    return v === 0
      ? "The Bluff still hangs in the air: " + b.name + "’s ‘" + b.lie + "’ caught " + b.n + " of this table."
      : "And nobody has forgotten the Bluff — ‘" + b.lie + "’, " + b.name + "’s invention, took " + b.n + (b.n === 1 ? " seat" : " seats") + " with it.";
  }
  function trapFrag(t, v) {
    return v === 0
      ? "The room is still talking about ‘" + t.answer + "’ — " + joinNames(t.names) + " reached for it together, and it was not there."
      : "‘" + t.answer + "’ remains the night’s favourite wrong answer — " + joinNames(t.names) + " cannot all have invented the same mistake.";
  }
  function goldenFrag(g, v) {
    return v === 0
      ? "The Golden Question has had its say tonight — " + joinNames(g.names) + " banked it, at double."
      : joinNames(g.names) + " found the night’s buried gold: the Golden Question, paid at double.";
  }
  /* the break's callback: the freshest story the ledger can tell
     at this point in the night — after Round 2 the Bluff leads;
     before it exists, the trap; the gold is the quiet third. */
  function tonightBreakFrag(T, doneRound) {
    if (!T) return null;
    if (doneRound >= 2 && T.bluff) return bluffFrag(T.bluff, (T.bluff.lie.length + T.bluff.n) % 2);
    if (T.trap) return trapFrag(T.trap, (T.trap.answer.length + T.trap.n) % 2);
    if (T.golden) return goldenFrag(T.golden, T.golden.names.length % 2);
    if (T.bluff) return bluffFrag(T.bluff, (T.bluff.lie.length + T.bluff.n) % 2);
    return null;
  }
  /* the finale's callback, appended to the Report Card's spoken
     line: the night's flagship fact, in the same grammar */
  function tonightFinaleFrag(T) {
    if (!T) return null;
    if (T.bluff) return bluffFrag(T.bluff, (T.bluff.lie.length + T.bluff.n + 1) % 2);
    if (T.trap) return trapFrag(T.trap, (T.trap.answer.length + T.trap.n + 1) % 2);
    if (T.golden) return goldenFrag(T.golden, (T.golden.names.length + 1) % 2);
    return null;
  }
  /* Visual pass V4 — THE AUDIENCE: the house answers the reveal.
     A bank ripples the row (a staggered lift, left to right), an
     all-miss dips it (a sympathetic slump); the class lives ~1.5s
     and is then lifted, and only a LIVE reveal arms it — a resumed
     reveal (paintReveal(true)) and a resynced snapshot (ogOnReveal
     with fromSnap) leave the crowd exactly as they found it. The
     Decider banks nothing, so its reveal never calls this: the
     room stays hushed through the verdict instead. */
  var audTimer = null;
  function audReact(banked) {
    var g = $("scr-game"); if (!g) return;
    g.classList.remove("aud-ripple", "aud-dip");
    void g.offsetWidth; /* restart the pass if a class ever re-lands */
    g.classList.add(banked ? "aud-ripple" : "aud-dip");
    if (audTimer) clearTimeout(audTimer);
    audTimer = setTimeout(function () {
      audTimer = null;
      var gg = $("scr-game");
      if (gg) gg.classList.remove("aud-ripple", "aud-dip");
    }, 1500);
  }
  /* the Decider's hush is the whole question, not just its last
     five seconds (those are .hurry's, and need no help): set at the
     question's open in both engines, lifted at its reveal and at
     the break. A fresh question also sweeps any reaction class a
     previous reveal somehow left standing. */
  function audDecider(on) {
    var g = $("scr-game"); if (!g) return;
    /* Pass N2 — Calm Table: the Decider's hush is part of the
       hurry layer, and a calm house does not hush — the crowd
       keeps its gentle bob even for the crown question */
    if (on && calmNow()) on = false;
    g.classList.toggle("aud-hush", !!on);
    if (on) g.classList.remove("aud-ripple", "aud-dip");
  }
  /* SUBTRACTION PASS I (2026-11-23): THE DOUBLE is cut — a third
     money-multiplier doing a job the round doubling and the finale
     bet already do. One question's pay for one seat, from the one
     formula both the settlement and the seat fx read — so the
     number that moves is always the number that paints. */
  function seatGain(c, p, i, qdSeat, sBonus, sole) {
    /* a banked Big Finish bet pays the stake plain (betPayout
       in the shared core); the Quick Draw bonus below still
       lands flat on top */
    var base = c.betRound ? GH_RULES.betPayout(p.bet) : c.bankValue;
    return base + (i === qdSeat ? QUICK_DRAW_BONUS * (G.round || 1) : 0) + (sBonus || 0);
  }
  /* Research pass 2 (2026-11-22) — THE HELD BREATH: the length
     of the pause the Big Finish takes between the marks settling
     and the reveal landing, counted from the chips riding on the
     question. Every seat's bet counts, house seats included — it
     is the table's money, not one player's. Nothing outside the
     Big Finish holds its breath, and the Decider never does: its
     verdict is a different theatre and keeps its own timing. */
  function finaleBreathMs(c) {
    if (!c || !c.betRound || c.decider || !G) return 0;
    var chips = 0;
    G.players.forEach(function (p) { chips += p.bet || 1; });
    var ms = 600 + 110 * chips;
    if (G.qInRound === R3_COUNT - 1) ms *= 1.4; /* the last question of the night holds the longest breath */
    return Math.max(850, Math.min(3000, Math.round(ms)));
  }
  function revealAnswer() {
    if (!G || !G.cur || G.phase !== "vote") return;
    var c = G.cur;
    G.phase = "reveal";
    /* the Decider commits nothing but the verdict: scores frozen,
       no coins, no winner prefetch — the marked eligible seats ARE
       the closest call, and its fx paints only that */
    if (c.decider && G.decider) {
      buildDeciderFx();
      audDecider(false); /* V4: no ripple for the Decider — nothing banked; the hush simply lifts */
      setPlot("reveal", null); /* Graphics Pass 2: the verdict lands in cool light — nothing was banked */
      paintReveal();
      saveTableShow();
      return;
    }
    var winners = Object.keys(c.marks).map(Number).sort(function (a, b) { return a - b; });
    var qdSeat = quickDrawWinner(c);
    /* Graphics Pass 2: the footlights wash in the colour of the
       seat that banked first — the Quick Draw winner when they
       banked, else the earliest banker in the lock order; a
       room-wide miss keeps the cool slate */
    var washSeat = null;
    if (qdSeat != null && c.marks[qdSeat]) washSeat = qdSeat;
    else if (winners.length) {
      var bankOrder = (c.lockOrder || []).filter(function (i) { return c.marks[i]; });
      washSeat = bankOrder.length ? bankOrder[0] : winners[0];
    }
    setPlot("reveal", washSeat);
    /* Hot Streaks: settle the runs BEFORE the money moves, so the
       bonus lands inside the same single commit as every other
       dollar this reveal pays; the record rides the question so a
       resumed reveal repaints it instead of re-paying it */
    var so = streakOutcomes(c.kind, c.marks, G.players.map(function (p) { return p.streak || 0; }), G.round);
    var gains = {};
    var soleBank = winners.length === 1;
    winners.forEach(function (i) {
      var p = G.players[i];
      var gain = seatGain(c, p, i, qdSeat, so.bonuses[i] || 0, soleBank);
      p.score += gain;
      gains[i] = gain;
    });
    /* THE BLUFF settles its second purse in the same commit: every
       player a lie fooled pays its author $25 from the house —
       nobody is ever charged for being fooled. The count rides
       the question (bluffFool), so the fx, the report tallies
       below and any resumed repaint all read the same figures. */
    if (c.kind === "bluff") {
      c.bluffFool = {};
      var foolCount = {};
      Object.keys(c.bluffPicks || {}).forEach(function (k) {
        var o = c.opts[c.bluffPicks[k]];
        if (!o || o.ok || o.by == null || o.by < 0 || +k === o.by) return;
        foolCount[o.by] = (foolCount[o.by] || 0) + 1;
      });
      Object.keys(foolCount).forEach(function (k) {
        var amt = foolCount[k] * BLUFF_FOOL;
        G.players[+k].score += amt;
        gains[k] = (gains[k] || 0) + amt;
        c.bluffFool[k] = amt;
      });
    }
    /* Jeopardy (improvement Pass 2, 2026-11-17): a failed Big
       Finish bet costs real money now — half the stake on the
       round's first two questions, the whole stake plus the $300
       penalty on the last (GH_RULES.betLoss, single-sourced).
       The deduction is floored at the seat's score — nobody goes
       below $0 — and rides the question (c.betLoss) so the fx,
       the report tally and any resumed repaint read the same
       figures the scores moved by. The pot's feed below is the
       older, separate rule and is unchanged. */
    c.betLoss = {};
    if (c.betRound) {
      G.players.forEach(function (p, i) {
        if (c.marks[i]) return;
        var due = GH_RULES.betLoss(p.bet || 1, G.qInRound);
        var taken = Math.min(due, Math.max(0, p.score));
        if (taken > 0) { p.score -= taken; c.betLoss[i] = taken; }
      });
    }
    c.streakFx = {}; c.streakMoment = so.moment;
    G.players.forEach(function (p, i) {
      p.streak = so.streakOut[i];
      c.streakFx[i] = { streak: so.streakOut[i], bonus: so.bonuses[i] || 0 };
    });
    /* Dynamics pass D1: the pot settles in the same single commit
       as every other dollar this reveal moves — the feed and its
       named beat are recorded on the question (potFed/potMoment),
       so a resumed reveal repaints them instead of re-feeding */
    var potBefore = G.pot || 0;
    var potFed = tablePotFeed(c, G.players);
    G.pot = potBefore + potFed;
    c.potFed = potFed;
    c.potMoment = potMomentFor(potBefore, potFed);
    /* Road-to-9/10 Pass 4: the last question of the night is
       played for the pot — its bankers, and only they, split
       the brass at the crowning. The capture rides the same
       single commit as the feed, so a resumed reveal repaints
       it identically. House seats bank for the room, never
       for the pot: a last question only house seats banked
       is a night the house keeps it. (The Decider returned
       far above and can never reach this line.) */
    if (G.round === 3 && G.qInRound === R3_COUNT - 1) {
      G.potWinners = winners.filter(function (i) { return G.players[i] && G.players[i].house == null; });
    }
    /* Road-to-9/10 Pass 5: the Tonight Ledger is written in the
       same commit — the trap this question set (its moment rides
       the question like the pot's, so a resumed reveal re-speaks
       it), the Bluff's best lie in its own words, and the Golden
       Question's bankers. The trap's fallers and the gold's
       bankers are human seats only (a house seat's fall is a
       policy roll, not a story); the Bluff's author is whoever
       wrote the night's best lie, as bluffSay already rules. */
    var T5 = tonightOf(G);
    if (c.kind === "mcq" && c.picks && c.opts) {
      var tPicks = [];
      G.players.forEach(function (p, i) {
        if (p.house != null) return;
        var pk = c.picks[i];
        if (pk && c.opts[pk.opt]) tPicks.push({ opt: pk.opt, ok: !!c.opts[pk.opt].ok, name: p.name, text: c.opts[pk.opt].t });
      });
      var tCand = trapShape(tPicks);
      if (tCand) { c.trapMoment = tCand; noteTrap(T5, tCand); }
    }
    if (c.kind === "bluff" && c.bluffFool && c.opts) {
      var bTop5 = -1, bN5 = 0;
      Object.keys(c.bluffFool).forEach(function (k) { var n = Math.round((c.bluffFool[k] || 0) / BLUFF_FOOL); if (n > bN5) { bN5 = n; bTop5 = +k; } });
      if (bTop5 >= 0 && bN5 >= 1 && G.players[bTop5]) {
        var lieOpt = null;
        c.opts.forEach(function (o) { if (o && o.by === bTop5 && !o.ok && !lieOpt) lieOpt = o; });
        if (lieOpt) T5.bluff = { lie: lieOpt.t, name: G.players[bTop5].name, n: bN5 };
      }
    }
    if (c.golden) {
      var gNames5 = winners.filter(function (i) { return G.players[i] && G.players[i].house == null; }).map(function (i) { return G.players[i].name; });
      if (gNames5.length) T5.golden = { names: gNames5 };
    }
    /* New programme pass 2: the reveal writes the round's facts
       while the numbers are in its hands — biggest bank and the
       quick-draw tally the Intermission will be told from */
    noteFacts(G.facts, G.round, gains, qdSeat, c.cat);
    /* Pass N1: the report card's tallies are written in the same
       commit, from the same gains and the same streak settlement */
    noteReport(c, gains, so);
    /* Research pass 1: the calibration ledger takes this
       question's measure in the same commit — human seats only
       (a house seat's answer is a policy roll, not evidence),
       ordinary questions only. revealAnswer runs exactly once
       per question (a resumed show repaints, never re-settles),
       so the record can never double-count. */
    if (c.kind === "mcq" && c.q && c.q.id != null) {
      var calN = 0, calC = 0;
      G.players.forEach(function (p, i) { if (p.house != null) return; calN++; if (c.marks[i]) calC++; });
      calRecord(c.q.id, calN, calC);
    }
    /* Pass 4: the arc reads the settled scores in the same commit */
    arcTrack();
    buildTableFx();
    /* the last question's reveal settles the final standings — start
       the winner line's generation now, not at the finale screen */
    if (G.round === 3 && G.qInRound === R3_COUNT - 1) winnerPrefetchAtReveal(winnerFactsFrom(G.players));
    potFeedPending = potFed; /* the vessel paints pre-feed; its coins are owed */
    /* Research pass 2 — THE HELD BREATH: in the Big Finish the
       reveal does not land the instant the marks settle. The
       room holds its breath for a span that grows with the
       chips riding on the question, and Sterling makes them
       wait it out on the vote-count frame. The settlement
       above is already committed and stays invisible until
       the paint (the desks do not repaint until paintReveal),
       so what waits is only the landing: the light, the
       house's reaction, the reveal itself. The breath is a
       moment, never a state — it is not saved, and a refresh
       inside it resumes onto the settled reveal painted
       whole, exactly as a refresh after it does. */
    var breathMs = finaleBreathMs(c);
    if (breathMs > 0) {
      var holdG = G, holdC = c;
      setPlot("breath");
      /* Research pass 4: Sterling holds the breath with the
         room — he leans in for exactly as long as the money
         makes them wait, and straightens only when it lands */
      stClass("st-lean", breathMs);
      saveTableShow();
      setTimeout(function () {
        if (!holdG || G !== holdG || G.cur !== holdC || G.phase !== "reveal") return;
        setPlot("reveal", washSeat);
        audDecider(false); audReact(winners.length > 0); /* V4: the house ripples a bank, dips an all-miss */
        paintReveal();
        saveTableShow();
      }, breathMs);
      return;
    }
    audDecider(false); audReact(winners.length > 0); /* V4: the house ripples a bank, dips an all-miss */
    paintReveal();
    saveTableShow();
  }
  /* Pass D4: this reveal's scoring grammar, painted at the seats by
     renderSeats. Marked seats banked; unmarked seats missed (at the
     table the host's marks ARE the answer record — an unmarked seat
     already slumps). Guess questions tag every banker CLOSEST so the
     room sees why the money moved. Factored out of revealAnswer so a
     resumed show can rebuild the same reveal WITHOUT re-applying the
     scores it already banked (improvement 4). */
  function buildTableFx() {
    var c = G.cur;
    var fxSeats = {}, bankSeq = 0, guessQ = (c.kind === "num" || c.kind === "survey");
    var qdSeat = quickDrawWinner(c);
    G.players.forEach(function (p, i) {
      /* Hot Streaks: the bank figure carries the settled bonus from
         the question's own record (c.streakFx) — a resumed reveal
         re-derives the same fx and never touches the scores */
      var sBonus = (c.streakFx && c.streakFx[i]) ? (c.streakFx[i].bonus || 0) : 0;
      var soleFx = G.players.filter(function (_, j) { return c.marks[j]; }).length === 1;
      var foolAmt = (c.kind === "bluff" && c.bluffFool && c.bluffFool[i]) || 0;
      if (c.marks[i]) fxSeats[i] = { delta: "bank", amt: seatGain(c, p, i, qdSeat, sBonus, soleFx) + foolAmt, closest: guessQ, quickdraw: i === qdSeat, qdBonus: i === qdSeat ? QUICK_DRAW_BONUS * (G.round || 1) : 0, streakBonus: sBonus, bluffFool: foolAmt, delay: bankSeq++ * 0.12 };
      else if (foolAmt > 0) fxSeats[i] = { delta: "bank", amt: foolAmt, bluffFool: foolAmt, delay: bankSeq++ * 0.12 };
      else if (c.betLoss && c.betLoss[i] > 0) fxSeats[i] = { delta: "lost", amt: c.betLoss[i], delay: i * 0.05 };
      else fxSeats[i] = { delta: "miss", delay: i * 0.05 };
    });
    tableFx = { seats: fxSeats };
  }
  /* the Decider's seat grammar: no deltas (no money moved), only
     the CLOSEST tag on the marked eligible seats — the whole story
     of the reveal is who was nearest */
  function buildDeciderFx() {
    var c = G.cur, fxSeats = {};
    G.players.forEach(function (p, i) {
      fxSeats[i] = (c.marks && c.marks[i] && G.decider && G.decider.eligible.indexOf(i) >= 0)
        ? { closest: true } : null;
    });
    tableFx = { seats: fxSeats };
  }
  /* paints the reveal stage from G.cur exactly as revealAnswer left
     it — scores already committed, so this half is safe to re-run.
     settled=true is the resume repaint (improvement 4): the reveal
     lands as shown — slip printed, no sweep (visual stage 5) */
  function paintReveal(settled) {
    stagePhase("reveal");
    var c = G.cur;
    var winners = Object.keys(c.marks).map(Number).sort(function (a, b) { return a - b; });
    setMood(c.decider ? (winners.length === 1 ? "delight" : "sorry") : (winners.length ? "delight" : "sorry"));
    var nextBtn = '<div style="margin-top:12px"><button class="btn-gold" id="btnNext">CONTINUE</button></div>';
    if (c.kind === "num") {
      var dNum = "";
      if (c.decider) {
        /* the Decider's reveal speaks plainly: one closest call and
           the crown is decided; anything else goes again. The
           Sterling line is local (deciderhit / deciderlevel) — no
           live beat may claim money moved when none did */
        if (winners.length !== 1)
          dNum = '<div class="delta"><span class="down">Dead level — the closest calls are identical. The Decider goes again.</span></div>';
      } else if (!winners.length) {
        dNum = '<div class="delta"><span class="down">Nobody got close. The number keeps its dignity.</span></div>';
      }
      stage('<div class="q-headrow"><span class="cat-pill">' + catEmblem(c.cat) + esc(c.cat.toUpperCase()) + '</span>' + bandTagHTML(curBand(c)) + '<span class="q-kind">THE NUMBER WAS</span></div>' +
        goldenCardHTML('<div class="q-text' + (c.headline ? " headline-card" : "") + (c.golden ? " golden-card" : "") + wearCls(G.round, !!c.decider) + '" style="font-size:clamp(18px,3vw,25px)">' + sealHTML(c.golden, settled) + esc(c.q.q) + cardDressHTML(1) + "</div>", c.golden) +
        countDialHTML(Number(c.q.num), settled) +
        dNum +
        whySlip(c.q.why, settled, doubleTag(c.headline, c.golden)) + nextBtn);
      if (c.decider) {
        if (winners.length === 1) hostSay("deciderhit", { name: G.players[winners[0]].name });
        else hostSay("deciderlevel");
        Snd.play(winners.length === 1 ? "correct" : "wrong");
      } else {
        revealSay(winners.length ? "numHit" : "numMiss", { name: winners.length ? G.players[winners[0]].name : "" }, winners);
        Snd.play(winners.length ? "correct" : "wrong");
      }
    } else {
      var correctIdx = c.opts.findIndex(function (o) { return o.ok; });
      var btns = c.opts.map(function (o, i) {
        var cls = "ans-btn" + (c.kind === "bluff" ? " bluff-pick" : "") + (i === correctIdx ? " correct" : (o.gone ? " dim wrong" : " dim"));
        return '<button class="' + cls + '" disabled data-opt="' + i + '"><span class="letter">' + (i + 1) + '</span><span class="ans-tx"><span class="vote-chips" data-chips="' + i + '"></span>' + esc(o.t) + '</span></button>';
      }).join("");
      var dMcq = winners.length ? ""
        : '<div class="delta"><span class="down">No fingers on it. The money stays in Sterling\'s pocket — this time.</span></div>';
      /* Gameplay-visuals pass G5: the photo-finish strip joins an
         MCQ reveal — the marked seats in the settlement's own lock
         order, spaced by their stamped times. A repaint rebuilds
         it from the same record; a survey's closest call is not a
         race and a decider never reaches this branch. */
      var pfStrip = "";
      if (c.kind === "mcq") {
        var pfFin = (c.lockOrder || []).filter(function (si) { return c.marks[si]; }).map(function (si) {
          return { seat: si, ms: (c.lockTimes && c.lockTimes[si] != null) ? c.lockTimes[si] * 1000 : null };
        });
        pfStrip = photoFinishHTML(pfFin, G.players, QUICK_DRAW_BONUS * (G.round || 1));
      }
      stage('<div class="q-headrow"><span class="cat-pill">' + catEmblem(c.cat) + esc(c.cat.toUpperCase()) + '</span>' + bandTagHTML(curBand(c)) + remarkTagHTML(c.q, curBand(c)) + '<span class="q-kind">THE ANSWER</span></div>' +
        goldenCardHTML('<div class="q-text' + (c.headline ? " headline-card" : "") + (c.golden ? " golden-card" : "") + wearCls(G.round, !!c.decider) + '" style="font-size:clamp(18px,3vw,25px)">' + sealHTML(c.golden, settled) + esc(c.q.q) + cardDressHTML(1) + "</div>", c.golden) +
        '<div class="answers">' + btns + "</div>" +
        pfStrip +
        (c.kind === "bluff" ? bluffCreditHTML(c) : "") +
        dMcq +
        whySlip(c.q.why, settled, doubleTag(c.headline, c.golden)) + nextBtn);
      paintRevealChips();
      var hk = winners.length === 0 ? "allMiss" : (winners.length === G.players.length ? "allHit" : "someHit");
      revealSay(hk, { name: winners.length ? G.players[winners[0]].name : "" }, winners);
      Snd.play(winners.length ? "correct" : "wrong");
    }
    renderSeats();
    /* Visual stage 5: the reveal's first beat is lit — the sweep
       crosses the card as the correct slab lights (its sheen rides
       along), with the footlights' warm-up from stage 1 */
    revealTheatre(settled, c.kind === "num");
    /* The Ten, pass 2: a live num reveal runs the count dial; a
       settled repaint's dial was born landed in countDialHTML */
    if (c.kind === "num" && !settled) { var cdEl = document.querySelector(".count-dial"); if (cdEl) runCountDial(cdEl); }
    /* Pass P: Sterling leans in for the reveal; a fat bank earns the
       nod; and the money visibly travels to each winner's seat */
    stClass("st-lean", 1000);
    /* Visual stage 2: he points at the (first) banking seat — on a
       guess question the marked seats ARE the closest bankers, so
       the point lands on the story. A Big Finish bank points too:
       the reveal is an answer reveal and the seat did bank. */
    if (winners.length && (!c.decider || winners.length === 1)) stPoint(winners[0]);
    var maxGain = 0;
    winners.forEach(function (wi) { var gn = c.betRound ? G.players[wi].bet * 100 : c.bankValue; if (gn > maxGain) maxGain = gn; });
    if (maxGain >= 300) stClass("st-nod", 600);
    /* Research pass 4: the Bluff's author gets the hat-tip
       when their invention fooled the room in earnest — two
       or more players bought the lie. The purse map is the
       settled record, so the tip reads the same figures the
       credits print; a settled repaint tips nothing (it is a
       picture of the moment, not the moment) */
    if (!settled && c.kind === "bluff" && c.bluffFool) {
      var bigFool = Object.keys(c.bluffFool).some(function (k) { return c.bluffFool[k] >= 2 * BLUFF_FOOL; });
      if (bigFool) stClass("st-tip", 1700);
    }
    /* Research pass 8 (Jimmy's word — answers should pop and
       lights should flash): the reveal's punctuation. A fat
       bank or a full house flashes the room's lights; a slab
       the room backed and got wrong shakes it off before it
       dims. Read from the settled picks, not the painted
       chips, so the marks are the record's, and live reveals
       only — a settled repaint is a picture, not a moment */
    if (!settled && !c.decider) {
      var humansN = G.players.filter(function (p) { return p.house == null; }).length;
      if (maxGain >= 300 || (winners.length > 1 && winners.length >= humansN)) flashLights();
      if (c.kind === "mcq" && c.picks && c.opts) {
        var correctOi = -1;
        c.opts.forEach(function (o, oi) { if (o.ok) correctOi = oi; });
        var backedWrong = {};
        Object.keys(c.picks).forEach(function (k) { var pk = c.picks[k]; var pko = pk && typeof pk === "object" ? pk.opt : pk; if (pko != null && pko !== correctOi) backedWrong[pko] = 1; });
        var slabs = document.querySelectorAll("#stage .answers .ans-btn");
        Object.keys(backedWrong).forEach(function (oi) { if (slabs[+oi]) slabs[+oi].classList.add("missed"); });
      }
    }
    /* a decider banks nothing, so no coins fly for it — the point
       and the CLOSEST tag carry its reveal. Pass 7: the flights
       ride the LIVE reveal only (a settled repaint lands as
       shown, coinless), banking seats fly in lock-in order — the
       quick-draw's own record — and each flight is sized by that
       seat's total award for the reveal */
    if (!c.decider && !settled) queueRevealCoins(function () {
      if (!G) return; /* the flights measure the live stage — at beat 2 it is this reveal's; on an early-advance flush it is still this reveal's, not yet repainted */
      /* Pass 8: the flights follow the fx ledger, not the winners
         list — a Bluff seat whose lie fooled the table banks its
         $25 without holding the truth, and its coins fly like any
         other bank (the fx already records it as one) */
      var flyOrder = G.players.map(function (_, i) { return i; }).filter(function (i) {
        var fxr = tableFx && tableFx.seats ? tableFx.seats[i] : null;
        return fxr && fxr.delta === "bank" && fxr.amt > 0;
      }).sort(function (a, b) {
        var ia = (c.lockOrder || []).indexOf(a), ib = (c.lockOrder || []).indexOf(b);
        if (ia < 0) ia = 100 + a; if (ib < 0) ib = 100 + b;
        return ia - ib;
      });
      flyOrder.forEach(function (wi, k) {
        var fxr = tableFx && tableFx.seats ? tableFx.seats[wi] : null;
        bankFx(wi, k * 0.12, fxr ? fxr.amt : null);
      });
      /* Dynamics pass D1: what the room failed to bank flies the
         other way — from the card into the pot — in the same beat */
      if (c.potFed > 0) potFeedFx(c.potFed);
    });
    /* Research pass 5: the losers' piles travel — to the first
       banker's desk, or to the pot when the room missed whole.
       Live reveals only, like the flights above */
    if (!c.decider && !settled && c.betRound) flyBetStacks(winners);
    $("btnNext").addEventListener("click", function () {
      if (c.decider && G.decider && G.decider.winner == null) { deciderContinue(); return; }
      G.qInRound++; nextQuestion();
    });
  }

  /* ================= New programme pass 1 — the Decider (table) =================
     A finale reached with two or more players level at the top no
     longer crowns the earliest seat: the tied leaders play
     closest-number questions — drawn unused from the bank's num
     pool on the pass-5 band ladder (Deep Cut first) — until one of
     them is nearest alone. The machinery is the show's own guess
     machinery (askCurrent → callIt → vote → mark → reveal); what
     is new is only WHO may be marked (the eligible seats — the
     rest step back as spectators), that no score ever moves, and
     where the reveal's CONTINUE leads. G.decider carries
     {eligible, usedIds, dealt, winner} and rides the table save,
     so a refresh mid-decider resumes the same question with the
     same names and never re-deals a spent decider question. */
  function deciderUsedIds() {
    var used = {};
    if (G.guess) Object.keys(G.guess).forEach(function (k) { used[G.guess[k]] = 1; });
    (G.decider.usedIds || []).forEach(function (id) { used[id] = 1; });
    return used;
  }
  function drawDeciderQuestion() {
    var used = deciderUsedIds();
    var order = BAND_ORDER[3]; /* Deep Cut first, then the nearest band down */
    for (var oi = 0; oi < order.length; oi++) {
      var cand = BANK.filter(function (q) { return q.kind === "num" && q.d === order[oi] && !used[q.id]; }).map(function (q) { return q.id; });
      if (!cand.length) continue;
      var id = pick(stalestOf(cand));
      markSeen(id);
      return BANK[id];
    }
    /* the unused pool is dry — 24 num in the bank, at most three
       spent by the show's pinned slots, so this needs a long run
       of dead-level deciders; rather than stall a live show,
       re-deal a num the show itself used but the decider hasn't */
    var again = BANK.filter(function (q) { return q.kind === "num" && (G.decider.usedIds || []).indexOf(q.id) < 0; });
    return again.length ? pick(again) : null;
  }
  function makeDeciderCur(q) {
    lastShownValue = null;
    return {
      q: q, kind: "num", cat: q.cat, diff: q.diff || "medium",
      value: 0, elapsed: 0, clockTotal: NUM_TIME * winScale(), /* Pass N2: the Decider's window stretches like any other */
      opts: null, marks: {}, resolved: false, cutUsed: false, cutBy: {}, lockOrder: [],
      betRound: false, bankValue: 0, headline: false, golden: false, decider: true
    };
  }
  function beginDecider(tied) {
    setCam("decider"); /* Graphics Pass 3: one step closer for the Decider */
    G.decider = { eligible: tied.slice(), usedIds: [], dealt: 0, winner: null };
    dealDeciderQuestion();
  }
  function dealDeciderQuestion() {
    var q = drawDeciderQuestion();
    if (!q) { /* no number question exists at all — unreachable with
                this bank; fall back to the earliest tied seat, as
                finales did before the Decider */
      winnerScreen(G.decider.eligible[0], null);
      return;
    }
    G.decider.usedIds.push(q.id);
    G.decider.dealt++;
    G.cur = makeDeciderCur(q);
    entArm(G.cur);
    askCurrent();
    saveTableShow();
  }
  /* the reveal's CONTINUE for a decider question — a pure function
     of the marks, so a resumed reveal routes identically: exactly
     one marked leader takes the crown; anything else (a dead heat
     between the marked, or nobody marked at all) deals another */
  function deciderContinue() {
    if (!G || !G.decider) return;
    var marked = G.decider.eligible.filter(function (i) { return G.cur && G.cur.marks && G.cur.marks[i]; });
    if (marked.length === 1) {
      G.decider.winner = marked[0];
      winnerScreen(marked[0], null);
      return;
    }
    dealDeciderQuestion();
  }

  /* ---------- the result ---------- */
  function finishShow() {
    var best = Math.max.apply(null, G.players.map(function (p) { return p.score; }));
    var tied = G.players.map(function (p, i) { return i; }).filter(function (i) { return G.players[i].score === best; });
    /* dead level at the top is not a result any more — the tied
       leaders settle it head-to-head in the Decider */
    if (tied.length > 1) { beginDecider(tied); return; }
    winnerScreen(tied[0], null);
  }
  /* Graphics Pass 5 — THE SEALED ENVELOPE: the crowning is a
     ritual now. Before the winner screen paints, Sterling
     produces the envelope — sealed, in the fiction, when the
     Big Finish began — and the champion's name comes out of it
     on a card. The seal breaks on its own clock (or the room's
     tap); the card's button then deals the crowning proper.
     Drawn shows (tiedIdx) skip the envelope: there is no single
     name to seal. Resumed finales never see it — a finished
     show clears its save before this can be re-entered. */
  function envelopeHTML(name, total) {
    return '<div class="env-wrap"><div class="round-kicker">THE GILDED HOUR · THE RESULT</div>' +
      '<div class="env-scene"><div class="env" id="envBox">' +
      '<div class="env-card"><div class="env-card-k">★ THE GILDED HOUR CHAMPION ★</div><div class="env-card-name">' + esc(name) + '</div><div class="env-card-rule"></div><div class="env-card-sub">' + esc(total) + '</div></div>' +
      '<div class="env-back"></div><div class="env-side env-side-l"></div><div class="env-side env-side-r"></div><div class="env-pocket"></div><div class="env-flap"></div><div class="env-seal">GH</div>' +
      '</div></div>' +
      '<p class="round-text env-cap" id="envCap">Sealed when the Big Finish began — not even Sterling has seen the name since.</p>' +
      '<button class="btn-gold" id="btnEnvOpen">BREAK THE SEAL</button></div>';
  }
  function envelopeWire(onDone) {
    var opened = false, t = 0;
    function open() {
      var box = $("envBox"); if (!box || opened) return;
      opened = true;
      box.classList.add("open");
      Snd.play("coin");
      var cap = $("envCap"); if (cap) cap.textContent = "The card reads…";
      var b = $("btnEnvOpen"); if (b) b.textContent = "TO THE CROWNING";
    }
    t = setTimeout(open, 2800);
    $("btnEnvOpen").addEventListener("click", function () {
      if (!opened) { clearTimeout(t); open(); return; }
      onDone();
    });
  }
  function envelopeBeat(i, tiedIdx) {
    setCam(1); /* Graphics Pass 3: the crowning pulls back wide */
    setPlot("house"); /* Graphics Pass 2: house light for the ritual */
    var p = G.players[i];
    stage(envelopeHTML(p.name, money(p.score)));
    envelopeWire(function () { G._envDone = true; winnerScreen(i, tiedIdx); });
    autoGo("btnEnvOpen", "env", 14000, function () { return !!G && !G._envDone; });
  }
  function winnerScreen(i, tiedIdx) {
    if (!tiedIdx && !G._envDone) { envelopeBeat(i, tiedIdx); return; }
    setCam(1); /* Graphics Pass 3: the crowning pulls back wide */
    setPlot("house"); /* Graphics Pass 2: the room comes back up for the crowning */
    G.phase = "over"; stagePhase("over");
    setMood("delight");
    clearTableSave(); /* the show is complete — nothing left to resume */
    if (G.cur) G.cur.marks = {};
    var p = G.players[i];
    /* Design pass 4: the show is complete — Sterling writes it into
       the record (guarded by the show id, so this finale can render
       again without counting twice), and the marquee learns whether
       the crown was defended, taken, or crowned for the first time */
    var prevChampW = loadRecords().champion;
    /* House Players (pass 5): Sterling's record is a book for
       guests — house players are NEVER written to it (no purse, no
       wins, no crown), and a house win crowns nobody; the human's
       participation records exactly as any show does. The night's
       SERIES, advanced below, is a different book: it counts
       house seats like any seat at the table. */
    /* Road-to-9/10 Pass 4: the pot's award is settled before
       anything is written — the last question's bankers split
       the brass, the crown keeps only its own score */
    var potAmt = G.pot || 0;
    var potAward = potAwardOf(potAmt, G.potWinners, G.players);
    var guestFinishers = [], guestWin = -1;
    G.players.forEach(function (pp, ii) {
      if (pp.house != null) return;
      if (ii === i && !tiedIdx) guestWin = guestFinishers.length;
      /* Pass 4: a finisher's recorded score is the frozen score
         alone — the pot was never part of any score. A pot
         taker's share rides as its own figure (pot), and the
         record adds it to their purse, as money they won */
      guestFinishers.push({ name: pp.name, score: pp.score, pot: (potAward && potAward.shares[ii]) || 0 });
    });
    /* Designer pass 5: the night's honours ride into the record
       with the show — the same derivation the Report Card is
       about to print, computed here from the reveal tallies */
    var awardsT = reportAwardsOf(G.players.map(function (pp, ii) { return { name: pp.name, d: deriveReport(G.report ? G.report[ii] : null) }; }));
    var potEntryT = potAwardEntry(potAward, G.players);
    if (potEntryT) awardsT.push(potEntryT);
    if (guestFinishers.length) recordShow(G.showId, guestFinishers, guestWin, awardsT);
    /* The House Rivalry: the soloist's book is written at the
       same guarded moment, from the same verdict — and if the
       night decided the race, its line prints on the finale */
    var soloCupLine = recordSoloShow(G.showId, i, tiedIdx);
    var seasonWonT = takeSeasonResult();
    /* Programme pass 4 — Rematch Night: the night advances at the
       same guarded moment, under the same show id, on the finale's
       own verdict. What it earns — the night's score, or the
       taking of the night — is told under the show's honours */
    var sAdv = advanceSeries(G.showId, G.seriesCtx, tiedIdx ? null : recNameKey(p.name));
    var sNightWon = !!(sAdv && sAdv.nightWon);
    var sFinaleLine = composeSeriesFinale(sAdv, G.seriesCtx, sNightWon, p.name);
    var titleSub = champSubline(prevChampW, (tiedIdx || p.house != null) ? null : recNameKey(p.name), loadRecords().champion);
    /* a crown taken through the Decider is recorded exactly like
       any other (the purse is the winner's frozen score) — what
       differs is only the telling: the deciderwin line and the
       marker on the winner's podium */
    var deciderWon = !!(G.decider && G.decider.winner === i);
    /* Pass 4: the crowning total is the champion's own score —
       the pot is a separate honour with its own line under it,
       naming its takers (or the house that kept it). A $0 pot
       changes not one word of this screen. */
    var potLineHtml = potAward
      ? '<div class="winner-sub pot-line">' + esc(potAwardLine(potAward)) + "</div>"
      : "";
    var wStand = G.players.map(function (pp) { return { name: pp.name, score: pp.score }; })
      .sort(function (a, b) { return b.score - a.score; });
    /* a night taken is Sterling's biggest beat of the evening: its
       line is authored-only — the worker's winner line, which knows
       nothing of the series, may not displace it */
    if (p.house != null) sayWinnerAuthored(authoredLine("housewin", { name: p.name }));
    else if (sNightWon) sayWinnerAuthored(authoredLine("winnernight", { name: p.name }));
    /* Pass 4: a crown the Decider chose is spoken authored-only,
       like a series night — the worker's facts are the frozen
       tied scores, and it has already once called such a show
       "joint champions" over the Decider's verdict */
    else if (deciderWon) sayWinnerAuthored(authoredLine("deciderwin", { name: p.name }));
    else sayWinner({ winner: p.name, standings: wStand, topScore: p.score }, authoredLine("winner", { name: p.name }),
      function () { return !!G && G.phase === "over"; });
    seatsVisible(false);
    var order = G.players.map(function (pp, ii) { return ii; }).sort(function (a, b) { return G.players[b].score - G.players[a].score; });
    var ranks = {}; order.forEach(function (pi, pos) { ranks[pi] = pos; });
    var disp = order.slice();
    if (disp.length > 1) { var t = disp[0]; disp[0] = disp[1]; disp[1] = t; } // 2nd, 1st, 3rd, 4th
    var pods = disp.map(function (ii) {
      var pp = G.players[ii], pos = ranks[ii];
      var badgeCls = pos === 1 ? "silver" : pos === 2 ? "bronze" : "plain";
      var top = ii === i
        ? ""
        : '<span class="rank-badge ' + badgeCls + '">' + (pos + 1) + "</span>";
      return '<div class="podium pod' + ii + " big rank" + (pos + 1) + (ii === i ? " winner-podium lit" : "") + '">' + top + (ii === i ? laurelBadge() : "") +
        medallionSVG(pp.name, ii) +
        '<div class="desk"><div class="pname">' + esc(pp.name) + '</div><div class="pmoney">' + money(pp.score) + "</div>" +
        (ii === i && deciderWon ? '<div class="decider-marker">★ WON THE DECIDER</div>' : "") + "</div></div>";
    }).join("");
    var tieNote = "";
    if (tiedIdx) {
      var names = tiedIdx.map(function (ii) { return G.players[ii].name; }).join(" and ");
      tieNote = '<p class="round-text tie-note">Dead level at the top — ' + esc(names) + " matched at " + money(p.score) +
        ". The crown goes to the earliest seat, and the rematch is now legally mandatory.</p>";
    }
    /* Pass N1 — the Report Card panel: every seat's recorded
       night, in standing order, under the podium. Derived here
       from the tallies the reveals wrote; nothing on it was not
       first settled by a reveal. */
    var reportRowsT = order.map(function (ii) { return { name: G.players[ii].name, d: deriveReport(G.report ? G.report[ii] : null) }; });
    var reportHTMLT = reportPanelHTML(reportRowsT, reportSayFor(p.name, deriveReport(G.report ? G.report[i] : null), reportRowsT, deciderWon, tonightFinaleFrag(G.tonight), guestDuelFrag(G.guest, p.name)), potEntryT);
    /* Pass N3: the share card's data model, built from this same
       verdict — champion, pot and series line exactly as printed */
    shareNight = shareDataTable(i, potAmt, sFinaleLine, potAward);
    /* Research pass 7: the stage repaint below takes the vessel
       with it — remember where it stood and what it held, so
       the ceremony can pay the pot out in view of the room */
    var potGhost = null;
    if (potAmt > 0) {
      var pvEl = document.querySelector("#stage .pot-vessel");
      if (pvEl) { var pvr = pvEl.getBoundingClientRect(); if (pvr.width) potGhost = { x: pvr.left, y: pvr.top, w: pvr.width, h: pvr.height, amt: potAmt }; }
    }
    stage('<div class="finale-wrap has-report' + (sFinaleLine ? " has-series" : "") + '"><div class="spot-cone" aria-hidden="true"></div><div class="finale-main">' +
      '<div class="marquee finale-marquee"><div class="kicker">THE GILDED HOUR · FINAL RESULT</div>' +
      '<div class="winner-word">WINNER</div>' +
      '<div class="winner-name">' + esc(p.name) + (p.house != null ? '<span class="champ-tag">★ HOUSE WIN</span>' : '<span class="champ-tag">★ CHAMPION</span>') + '</div>' +
      '<div class="winner-total">' + money(p.score) + "</div>" +
      potLineHtml +
      (titleSub ? '<div class="winner-sub">' + titleSub + "</div>" : "") +
      (seasonWonT ? '<div class="winner-sub season-line">AND WITH IT, THE SEASON — ' + esc(seasonWonT.champion.toUpperCase()) + " TAKES THE GILDED CUP · " + esc(seasonWonT.name) + "</div>" : "") +
      (sFinaleLine ? '<div class="winner-sub series-line' + (sNightWon ? " night-won" : "") + '">' + esc(sFinaleLine) + "</div>" : "") +
      (soloCupLine ? '<div class="winner-sub series-line">' + esc(soloCupLine) + "</div>" : "") +
      '<span class="gold-seal" aria-hidden="true"><svg class="wheel-emblem emblem-seal" viewBox="0 0 120 120"><use href="#emblem"></use></svg></span></div>' +
      '<div class="sterling-zone"><div class="bubble bubble-finale">Sealed with a kiss of confetti — the hour is yours, ' + esc(p.name) + ".</div>" +
      sterlingSVG("present", "sterling sterling-lg") + "</div></div>" +
      tieNote +
      '<div class="podium-row finale-row">' + pods + "</div>" +
      reportHTMLT +
      '<div class="finale-btns"><button class="btn-gold" id="btnAgain">REMATCH</button>' +
      '<button class="btn-ghost" id="btnShareNight">SHARE THE NIGHT</button>' +
      '<button class="btn-ghost" id="btnLobby">BACK TO LOBBY</button></div></div>');
    Snd.play("finale");
    startLeaves();
    saveSeen();
    renderSeats();
    buildBulbs(document.querySelector(".finale-marquee"));
    finaleCeremony();
    /* Pass 4: the brass pays out only when it was taken — and
       it flies to a taker's podium now, not the champion's */
    if (potGhost && potAward && !potAward.house) potPayoutFx(potGhost, potAward.seats[0]);
    $("btnShareNight").addEventListener("click", function () { openShareNight(); });
    $("btnAgain").addEventListener("click", function () {
      stopLeaves();
      /* Pass N2: a rematch keeps the same table's rules — the
         hand that dealt this show passes its toggles to the
         next, whatever the setup screen now says */
      startShow(G.players.map(function (pp) { return pp.name; }), G.solo ? G.houseCast : null, G.rules);
    });
    $("btnLobby").addEventListener("click", function () { stopLeaves(); clearTableSave(); showScreen("scr-title"); G = null; WakeLock.sync(); });
  }

  /* ================= The Ten, pass 5 — HOUSE PLAYERS =================
     A third way to play at the table: the SOLO SHOW. One human,
     and the house fills seats 2-3 with two of its own, so a lone
     player gets the full fifteen-question contest — every rule
     identical, every dollar settled through the same marks the
     host's taps settle for humans. The brain is local and seeded
     by the show rng (reproducible, no worker, no AI): each cast
     member is a profile — a skill offset and per-category leans —
     and at every question open each house seat's fate is rolled
     ONCE and recorded on the question (cur.house): correctness
     and a simulated lock-in time for option questions, a perturbed
     guess for closest-number ones. The mark screen then reads the
     record: option-question marks are pre-set by the rolls (the
     host never taps for a house seat), the quick-draw races the
     simulated times against the host's real tap times on one
     clock, and a closest-number guess is printed on the seat for
     the host to judge like any shouted number. Two books are kept
     differently, by design: Sterling's RECORD never writes a house
     player (no purse, no wins, no crown — see winnerScreen), while
     the night's SERIES counts them like any seat. */
  var HOUSE_PROFILES = [
    /* Marlowe: sharp on the screen categories, lost online */
    { name: "Marlowe", skill: 0.05, strong: ["Movies", "TV", "The Bookshelf"], weak: ["The Dial-Up Years"] },
    /* Vivian: raised on Saturday mornings and the jingles between them */
    { name: "Vivian", skill: 0.02, strong: ["Saturday Morning", "Ads & Jingles"], weak: ["Toys & Games"] },
    /* Caspar: a toys-and-games hand, no ear for music at all */
    { name: "Caspar", skill: -0.02, strong: ["Toys & Games", "The Dial-Up Years"], weak: ["Music"] },
    /* Odette: the strongest seat in the house — music and movies are hers */
    { name: "Odette", skill: 0.08, strong: ["Music", "Movies"], weak: ["Saturday Morning", "The Bookshelf"] }
  ];
  /* correctness by the question's band (Design pass 5's ladder),
     before skill and leans; the clamp keeps every seat beatable
     and every seat dangerous */
  var HOUSE_BAND_PROB = { 1: 0.85, 2: 0.65, 3: 0.45 };
  /* Big Finish policy: chips leaned on the question's band */
  var HOUSE_BET_BY_BAND = { 1: 3, 2: 2, 3: 1 };
  /* a missed roll with an unspent token flips this coin to spend */
  var HOUSE_CUT_POLICY = 0.5;
  var houseCutTimer = null;
  /* a question's band for house purposes: the dealt entry's own d;
     the nightly special carries none, so its diff speaks instead */
  function houseBandOf(cur) {
    if (!cur) return 2;
    /* Research pass 1: the house reads the band the question
       was dealt as, like the card prints — calibration moves
       its read (and so its wagers and its odds) with the room's
       evidence; the nightly special still speaks by diff */
    var d = cur.dealtBand != null ? cur.dealtBand : (cur.q && cur.q.d);
    if (d === 1 || d === 2 || d === 3) return d;
    return cur.diff === "easy" ? 1 : cur.diff === "hard" ? 3 : 2;
  }
  function houseProb(band, prof, cat) {
    var pr = (HOUSE_BAND_PROB[band] || 0.65) + (prof.skill || 0);
    if (prof.strong.indexOf(cat) >= 0) pr += 0.10;
    else if (prof.weak.indexOf(cat) >= 0) pr -= 0.10;
    return Math.max(0.05, Math.min(0.97, pr));
  }
  /* a house guess: the truth perturbed by a band-scaled spread
     (tight on Warm, wide on a Deep Cut), skill drawing it closer;
     an integer, never negative — a shout, not a measurement */
  function houseGuess(truth, band, prof) {
    var t = Number(truth) || 0;
    var frac = band === 1 ? 0.12 : band === 3 ? 0.60 : 0.30;
    var spread = Math.max(2, Math.abs(t) * frac) * (1 - (prof.skill || 0));
    var g = Math.round(t + (rng() * 2 - 1) * spread * (0.25 + rng() * 0.75));
    return g < 0 ? 0 : g;
  }
  /* the deal: two profiles from the show rng, neither wearing the
     human's own name — two same-named seats would blur the desk */
  /* The House Rivalry (solo pass, 2026-11-25): the soloist's own
     book — one small store (gh_solo_v1) holding the head-to-head
     with each house regular (meetings faced, nights each way, the
     live streak between them), the race to five for the Solo Cup,
     the cups themselves, and the last pair dealt. It is a THIRD
     book: Sterling's Record keeps guests only, the night's series
     counts the whole table, and this one belongs to the soloist
     and the house alone. Nothing here ever touches the others. */
  var SOLO_KEY = "gh_solo_v1";
  function loadSoloStore() {
    try { var s = JSON.parse(localStorage.getItem(SOLO_KEY) || "null"); if (s && s.regs && s.race && s.cups) return s; } catch (e) {}
    return null;
  }
  function freshSoloStore() { return { regs: {}, race: { you: 0, house: 0 }, cups: { you: 0, house: 0 }, lastPair: null, seen: [] }; }
  function saveSoloStore(s) { try { localStorage.setItem(SOLO_KEY, JSON.stringify(s)); } catch (e) {} }
  function soloReg(s, i) { if (!s.regs[i]) s.regs[i] = { f: 0, w: 0, l: 0, s: 0 }; return s.regs[i]; }
  function soloFacedTotal(s) { var t = 0; for (var k in s.regs) t += s.regs[k].f || 0; return t; }
  /* the dealing policy: the house plays the standing. A first
     night gets the gentle pair (Caspar, Vivian); a guest leading
     the race gets Odette, the strongest seat, with the most
     charged of the rest; a house running away by two or more
     eases off to its gentlest pair; anything else is dealt by
     charge — live streaks first, meetings as weight, the roll
     for the rest. The guest's own name is never dealt (the
     original rule), and a resumed show never re-deals: the cast
     rides the save as before */
  function dealHouseCast(humanName) {
    var hn = String(humanName || "").trim().toLowerCase();
    var eligible = [0, 1, 2, 3].filter(function (i) { return HOUSE_PROFILES[i].name.toLowerCase() !== hn; });
    var store = loadSoloStore();
    if (!store || soloFacedTotal(store) === 0) {
      var gentle = [2, 1].filter(function (i) { return eligible.indexOf(i) >= 0; });
      while (gentle.length < 2 && eligible.length) gentle.push(eligible.shift());
      return gentle.slice(0, 2);
    }
    if (store.race.you > store.race.house && eligible.indexOf(3) >= 0) {
      var partner = null, bestCharge = -1;
      eligible.forEach(function (i) {
        if (i === 3) return;
        var r = soloReg(store, i), charge = Math.abs(r.s) * 10 + r.f;
        if (charge > bestCharge) { bestCharge = charge; partner = i; }
      });
      return [3, partner];
    }
    if (store.race.house - store.race.you >= 2) {
      var soft = eligible.slice().sort(function (a, b) { return HOUSE_PROFILES[a].skill - HOUSE_PROFILES[b].skill; }).slice(0, 2);
      if (store.lastPair && soft.join() === store.lastPair.join() && eligible.length > 2)
        soft[1] = eligible.filter(function (i) { return soft.indexOf(i) < 0; })[0];
      return soft;
    }
    var scored = eligible.map(function (i) {
      var r = soloReg(store, i);
      return { i: i, score: Math.abs(r.s) * 2 + r.f * 0.3 + rng() * 1.5 };
    }).sort(function (a, b) { return b.score - a.score; });
    return [scored[0].i, scored[1].i];
  }
  /* the rivalry Sterling names at the solo intro: the cup point
     outranks everything; then a live streak of two or more,
     either way; then a long acquaintance. Nothing charged,
     nothing said — a first meeting gets the house line alone */
  function composeSoloRivalLine(cast) {
    var store = loadSoloStore();
    if (!store || !cast || cast.length !== 2) return null;
    if (store.race.you >= 4) return authoredLine("cuppointyou");
    if (store.race.house >= 4) return authoredLine("cuppointhouse");
    var theirs = null, yours = null, old = null;
    cast.forEach(function (i) {
      var r = soloReg(store, i);
      if (r.s >= 2 && (!theirs || r.s > theirs.r.s)) theirs = { i: i, r: r };
      if (r.s <= -2 && (!yours || r.s < yours.r.s)) yours = { i: i, r: r };
      if (r.f >= 4 && (!old || r.f > old.r.f)) old = { i: i, r: r };
    });
    var pick = theirs && yours ? (Math.abs(theirs.r.s) >= Math.abs(yours.r.s) ? theirs : yours) : (theirs || yours);
    if (pick) return authoredLine(pick.r.s > 0 ? "rivaltheirs" : "rivalyours", { a: HOUSE_PROFILES[pick.i].name, n: Math.abs(pick.r.s) });
    if (old) return authoredLine("rivalold", { a: HOUSE_PROFILES[old.i].name, f: old.r.f, l: old.r.l, w: old.r.w });
    return null;
  }
  /* the standing as the setup card prints it — a fact line, not
     a speech: the race, the cups if any have been taken, and the
     sharpest live streak in the room */
  function composeSoloStanding() {
    var store = loadSoloStore();
    if (!store || soloFacedTotal(store) === 0) return null;
    var txt = "You " + store.race.you + " · house " + store.race.house + " in the race to five";
    if (store.cups.you || store.cups.house) txt += " · Solo Cups — you " + store.cups.you + " · house " + store.cups.house;
    var sharp = null;
    [0, 1, 2, 3].forEach(function (i) {
      var r = store.regs[i];
      /* the sharpest streak; on a tie the house's streak over
         the guest is the sharper fact — the standing is a
         warning before it is a boast */
      if (r && Math.abs(r.s) >= 2 && (!sharp || Math.abs(r.s) > Math.abs(sharp.r.s) ||
        (Math.abs(r.s) === Math.abs(sharp.r.s) && r.s > sharp.r.s))) sharp = { i: i, r: r };
    });
    if (sharp) txt += ". " + (sharp.r.s > 0
      ? HOUSE_PROFILES[sharp.i].name + " has taken your last " + sharp.r.s + " meetings"
      : "You have taken " + HOUSE_PROFILES[sharp.i].name + "'s last " + Math.abs(sharp.r.s) + " meetings") + ".";
    return txt;
  }
  /* the book is written once per show, at the crowning, under
     the show's own id — a finale that renders again (or a tie
     still resolving) can never count twice, and a tied night
     with no single winner writes nothing at all */
  function recordSoloShow(showId, winnerIdx, tiedIdx) {
    if (!G.solo || tiedIdx || winnerIdx == null) return null;
    var store = loadSoloStore() || freshSoloStore();
    if (store.seen.indexOf(showId) >= 0) return null;
    store.seen.push(showId); if (store.seen.length > 60) store.seen = store.seen.slice(-60);
    var winner = G.players[winnerIdx];
    var humanWon = winner && winner.house == null;
    G.players.forEach(function (p) {
      if (p.house == null) return;
      var r = soloReg(store, p.house);
      r.f++;
      if (winner && winner.house === p.house) { r.w++; r.s = r.s > 0 ? r.s + 1 : 1; }
      else if (humanWon) { r.l++; r.s = r.s < 0 ? r.s - 1 : -1; }
      else r.s = 0;
    });
    var cupLine = null;
    if (humanWon) {
      store.race.you++;
      if (store.race.you >= 5) { cupLine = authoredLine("solocupyou"); store.cups.you++; store.race.you = 0; store.race.house = 0; }
    } else if (winner) {
      store.race.house++;
      if (store.race.house >= 5) { cupLine = authoredLine("solocuphouse", { name: winner.name }); store.cups.house++; store.race.you = 0; store.race.house = 0; }
    }
    store.lastPair = G.houseCast ? G.houseCast.slice() : store.lastPair;
    saveSoloStore(store);
    return cupLine;
  }
  function startSoloShow(humanName) {
    var cast = dealHouseCast(humanName);
    startShow([humanName, HOUSE_PROFILES[cast[0]].name, HOUSE_PROFILES[cast[1]].name], cast);
  }
  /* the rolls, made once at question open (askCurrent) and kept on
     the question; a resumed question finds its record waiting and
     only re-arms a cut that was still pending */
  function houseRolls() {
    var c = G.cur;
    if (!c || !G.solo) return;
    if (c.house) { armHouseCuts(); return; }
    var band = houseBandOf(c), h = {}, any = false;
    G.players.forEach(function (p, i) {
      if (p.house == null) return;
      if (c.decider && G.decider && G.decider.eligible.indexOf(i) < 0) return;
      any = true;
      var prof = HOUSE_PROFILES[p.house];
      var e = { prob: 0, ok: false, lock: 0, guess: null, cut: "none" };
      if (c.kind === "num") {
        e.guess = houseGuess(c.q.num, band, prof);
      } else {
        e.prob = houseProb(band, prof, c.cat);
        e.ok = rng() < e.prob;
        /* the simulated lock-in: inside the question's own window,
           skill pulling it earlier — one honest number on the same
           clock the host's taps are timed by */
        e.lock = Math.max(1.2, (2 + rng() * Math.max(3, c.clockTotal - 4)) * (1 - (prof.skill || 0)));
        if (c.kind !== "bluff" && p.cut > 0 && !e.ok && rng() < HOUSE_CUT_POLICY) e.cut = "pending";
      }
      h[i] = e;
    });
    if (any) { c.house = h; armHouseCuts(); }
  }
  /* a pending house cut fires a few seconds into the question —
     through the very useCut a host tap fires, so the spend is
     staged identically (Sterling names it, the slabs shear, the
     banner flies, the tag flips). The question allows ONE cut;
     if the host's hand spends it first, the policy simply lapses.
     A spend re-rolls the seat's correctness at the improved odds
     of a two-option question: half the remaining doubt removed. */
  function armHouseCuts() {
    if (houseCutTimer) { clearTimeout(houseCutTimer); houseCutTimer = null; }
    var c = G.cur;
    if (!c || !c.house || c.kind === "num" || G.phase !== "question") return;
    var pend = Object.keys(c.house).filter(function (k) { return c.house[k].cut === "pending"; });
    if (!pend.length) return;
    var cur0 = c;
    houseCutTimer = setTimeout(function () {
      houseCutTimer = null;
      if (!G || G.cur !== cur0 || G.phase !== "question") return;
      pend.forEach(function (k) {
        var i = +k, e = cur0.house[i];
        if (!e || e.cut !== "pending") return;
        e.cut = "passed";
        if (cur0.cutBy && cur0.cutBy[i]) return;
        var before = G.players[i].cut;
        useCut(i);
        if (G.players[i].cut < before) {
          e.cut = "spent";
          e.prob = Math.min(0.97, e.prob + (1 - e.prob) * 0.5);
          e.ok = rng() < e.prob;
          e.lock = cur0.elapsed + 1 + rng() * 3;
        }
      });
      saveTableShow();
    }, 2200 + rng() * 3800);
  }
  /* the question ended before a pending policy fired — the token
     stays unspent and the miss stands, exactly as rolled */
  function houseLapseCuts() {
    if (houseCutTimer) { clearTimeout(houseCutTimer); houseCutTimer = null; }
    var c = G.cur;
    if (c && c.house) Object.keys(c.house).forEach(function (k) {
      if (c.house[k].cut === "pending") c.house[k].cut = "passed";
    });
  }
  /* the mark screen opens with the house record already on it:
     every house seat that rolled correct is marked, at its
     simulated time — from here the race is the host's taps against
     those times, settled by the one sorted lock order */
  function housePreMark() {
    var c = G.cur;
    if (!c || !c.house || c.kind === "num") return;
    if (!c.lockTimes) c.lockTimes = {};
    Object.keys(c.house).forEach(function (k) {
      var i = +k, e = c.house[k];
      if (e && e.ok) { c.marks[i] = 1; c.lockTimes[i] = e.lock; }
    });
    syncLockOrder();
  }
  /* a house seat's shouted number, printed on its desk from the
     mark screen onward — the host judges closest across all seats
     by reading the room, and this seat's shout is on its desk */
  function houseGuessHTML(p, i) {
    var c = G.cur;
    if (p.house == null || !c || c.kind !== "num" || !c.house || !c.house[i] || c.house[i].guess == null) return "";
    if (G.phase !== "vote" && G.phase !== "reveal") return "";
    if (c.decider && G.decider && G.decider.eligible.indexOf(i) < 0) return "";
    return '<span class="seat-guess">SHOUTED ' + Number(c.house[i].guess).toLocaleString("en-US") + "</span>";
  }

  /* ---------- setup screen ---------- */
  var playerCount = 3;
  var soloMode = false;
  /* Pass 9: names typed at setup live here, not only in the DOM —
     buildNameRows rebuilds the rows on every count/solo change,
     and a rebuild used to throw the typed names away */
  var setupNames = ["", "", "", ""];
  function renderPodiumPreview() {
    var wrap = $("podiumPreview");
    if (!wrap) return;
    var inputs = $("panelTable").querySelectorAll(".name-input");
    if (soloMode) {
      /* the cast is dealt at showtime, so the preview promises the
         arrangement, not the players: one named guest, two chairs
         the house will fill */
      var nm0 = (inputs[0] && inputs[0].value.trim()) || PNAMES[0];
      wrap.innerHTML = '<div class="podium pod0">' + medallionSVG(nm0, 0) +
        '<div class="desk"><div class="pname">' + esc(nm0) + '</div><div class="pmoney">$0</div></div></div>' +
        '<div class="podium house-pod"><div class="house-q">?</div><div class="desk"><div class="pname">A HOUSE PLAYER</div><div class="pmoney">DEALT AT SHOWTIME</div></div></div>' +
        '<div class="podium house-pod"><div class="house-q">?</div><div class="desk"><div class="pname">A HOUSE PLAYER</div><div class="pmoney">DEALT AT SHOWTIME</div></div></div>';
      return;
    }
    var html = "";
    for (var i = 0; i < playerCount; i++) {
      var nm = (inputs[i] && inputs[i].value.trim()) || PNAMES[i];
      html += '<div class="podium pod' + i + '">' + medallionSVG(nm, i) +
        '<div class="desk"><div class="pname">' + esc(nm) + '</div><div class="pmoney">$0</div></div></div>';
    }
    wrap.innerHTML = html;
  }
  /* Research pass 10, grown by Pass 6: one fact row per seat —
     each player may write a fact and pick its subject. Rows
     are rebuilt whenever the name rows are (a count change, a
     name edit); typed facts are harvested into roomQRowsState
     before every rebuild and subjects are kept by name, so an
     edit never silently moves a fact onto somebody else */
  var roomQRowsState = [];
  function harvestRoomQRows() {
    var wrap = $("roomQRows"); if (!wrap) return;
    wrap.querySelectorAll(".roomq-fact").forEach(function (inp, j) {
      if (!roomQRowsState[j]) roomQRowsState[j] = { fact: "", subject: null };
      roomQRowsState[j].fact = inp.value;
    });
  }
  function paintRoomQRows() {
    var blk = $("roomQBlock"); if (blk) blk.classList.toggle("hidden", !!soloMode);
    var wrap = $("roomQRows"); if (!wrap) return;
    harvestRoomQRows();
    var names = [];
    for (var i = 0; i < (soloMode ? 1 : playerCount); i++) names.push((setupNames[i] || "").trim() || PNAMES[i]);
    wrap.innerHTML = "";
    names.forEach(function (nm, i) {
      if (!roomQRowsState[i]) roomQRowsState[i] = { fact: "", subject: null };
      var st = roomQRowsState[i];
      if (st.subject && names.indexOf(st.subject) < 0) st.subject = null;
      var seat = el('<div class="roomq-seat"></div>');
      var r1 = el('<div class="roomq-row"><span class="roomq-who">' + esc(nm.toUpperCase()) + " WRITES</span></div>");
      var inp = el('<input class="roomq-fact" maxlength="90" placeholder="once got fired from a job they hadn&rsquo;t started yet" autocomplete="off">');
      inp.value = st.fact || "";
      inp.addEventListener("input", function () { st.fact = inp.value; });
      r1.appendChild(inp);
      var r2 = el('<div class="roomq-row"><span class="roomq-who">IT&rsquo;S ABOUT</span></div>');
      names.forEach(function (sn) {
        var b = el('<button type="button" class="roomq-chip' + (st.subject === sn ? " sel" : "") + '">' + esc(sn) + "</button>");
        b.addEventListener("click", function () { st.subject = (st.subject === sn) ? null : sn; paintRoomQRows(); });
        r2.appendChild(b);
      });
      seat.appendChild(r1); seat.appendChild(r2);
      wrap.appendChild(seat);
    });
  }
  /* Research pass 11: the usual-company button — painted
     whenever the title is, from the remembered cast and the
     records book: who they are, and (when the last recorded
     show was this same company) how the last night ended.
     One tap seats them and starts the show — the ritual is
     that there is no setup to do */
  function paintUsualCast() {
    var btn = $("btnUsual"); if (!btn) return;
    var cast = soloMode ? null : loadCast();
    if (!cast || cast.length < 2) { btn.classList.add("hidden"); return; }
    var sub = cast.join(" · ");
    var rec = loadRecords();
    if (rec.lastShow && rec.lastShow.key === castKeyFor(cast)) {
      if (rec.lastShow.winner) sub += " — LAST TIME, " + rec.lastShow.winner.toUpperCase() + " TOOK IT" + (rec.lastShow.margin > 0 ? " BY " + money(rec.lastShow.margin) : "");
      else sub += " — LAST TIME, NOBODY TOOK IT";
    }
    var subEl = $("usualSub"); if (subEl) subEl.textContent = sub;
    btn.classList.remove("hidden");
  }
  function applyCastToSetup(names) {
    playerCount = names.length;
    setupNames = [names[0] || "", names[1] || "", names[2] || "", names[3] || ""];
    document.querySelectorAll(".count-btn").forEach(function (x) {
      x.classList.toggle("sel", parseInt(x.getAttribute("data-n"), 10) === names.length);
    });
    buildNameRows();
  }
  function buildNameRows() {
    var wrap = $("nameRows");
    /* Pass 9: harvest whatever is typed before the rebuild, so a
       count change or the solo toggle never discards a name */
    wrap.querySelectorAll(".name-input").forEach(function (inp, j) {
      if (inp.value.trim()) setupNames[j] = inp.value;
    });
    wrap.innerHTML = "";
    var rowCount = soloMode ? 1 : playerCount;
    for (var i = 0; i < rowCount; i++) {
      var row = el('<div class="name-row"><span class="ava-pick" data-avaseat="' + i + '" aria-hidden="true">' +
        medallionSVG(PNAMES[i], i) + "</span>" +
        '<input class="name-input" maxlength="14" data-seat="' + i + '">' +
        '<span class="name-seat">SEAT ' + (i + 1) + "</span></div>");
      var inpEl = row.querySelector(".name-input");
      /* the value is set as a property, never interpolated into
         markup — a typed quote cannot break the attribute */
      inpEl.value = setupNames[i] || PNAMES[i];
      inpEl.addEventListener("input", function () {
        setupNames[parseInt(this.getAttribute("data-seat"), 10)] = this.value;
        paintAvaPicks(); renderPodiumPreview(); paintRoomQRows();
      });
      wrap.appendChild(row);
    }
    if (soloMode) {
      wrap.appendChild(el('<div class="house-note">SEATS 2 &amp; 3 — THE HOUSE PLAYS ITS OWN<span>Two house players, dealt when the show starts. They answer, bet and spend like anyone at the table.</span></div>'));
      /* The House Rivalry: once the soloist has a book, the card
         prints the standing — the race and the sharpest streak —
         in the same note grammar, under its own heading */
      var soloStanding = composeSoloStanding();
      if (soloStanding) wrap.appendChild(el('<div class="house-note">THE HOUSE RIVALRY<span>' + esc(soloStanding) + '</span></div>'));
    }
    renderPodiumPreview();
    paintRoomQRows();
  }
  /* repaint just the medallions (typing a name must not rebuild
     the rows — that would throw away the name being typed); the
     medallion's letter follows the name in its row */
  function paintAvaPicks() {
    var inputs = $("panelTable") ? $("panelTable").querySelectorAll(".name-input") : [];
    document.querySelectorAll(".ava-pick").forEach(function (b) {
      var seat = parseInt(b.getAttribute("data-avaseat"), 10);
      var nm = (inputs[seat] && inputs[seat].value.trim()) || PNAMES[seat] || "?";
      b.innerHTML = medallionSVG(nm, seat);
    });
  }
  document.querySelectorAll(".count-btn").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll(".count-btn").forEach(function (x) { x.classList.remove("sel"); });
      b.classList.add("sel");
      playerCount = parseInt(b.getAttribute("data-n"), 10);
      soloMode = false;
      paintSolo();
      buildNameRows();
    });
  });
  /* House Players (pass 5): the solo toggle — its own chip in the
     setup's grammar; picking a headcount instead stands it down */
  function paintSolo() {
    var b = $("btnSolo");
    if (b) b.classList.toggle("sel", soloMode);
    /* Pass 9: the count row answers to the same state — SOLO lit
       and a headcount lit at once read as two answers to one
       question, so the count stands down while solo stands */
    document.querySelectorAll(".count-btn").forEach(function (x) {
      x.classList.toggle("sel", !soloMode && parseInt(x.getAttribute("data-n"), 10) === playerCount);
    });
  }
  var btnSoloEl = $("btnSolo");
  if (btnSoloEl) btnSoloEl.addEventListener("click", function () {
    Snd.ensure();
    soloMode = !soloMode;
    paintSolo();
    buildNameRows();
  });
  /* Pass N2 — HOUSE RULES setup: the three brass toggles share
     one per-device record (gh_rules) between the table and the
     online host — the table show reads it at its start, the room
     is created under it — and what is lit here is what the next
     setup shows, until the host changes their mind */
  function paintRuleToggles() {
    var prefs = loadRulePrefs();
    document.querySelectorAll(".rule-toggle").forEach(function (b) {
      b.classList.toggle("on", !!prefs[b.getAttribute("data-rule")]);
    });
  }
  document.querySelectorAll(".rule-toggle").forEach(function (b) {
    b.addEventListener("click", function () {
      Snd.ensure();
      var prefs = loadRulePrefs();
      var k = b.getAttribute("data-rule");
      prefs[k] = !prefs[k];
      saveRulePrefs(prefs);
      paintRuleToggles();
    });
  });
  paintRuleToggles();
  /* SHOW PACE setup: a two-way tempo choice (Pass 8 retired the
     HOST LED third way — Sterling drives now), persisting per
     device in gh_pace exactly as the rules persist in gh_rules */
  function paintPaceToggles() {
    var p = loadPace();
    document.querySelectorAll(".pace-toggle").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-pace") === p);
    });
  }
  document.querySelectorAll(".pace-toggle").forEach(function (b) {
    b.addEventListener("click", function () {
      Snd.ensure();
      savePace(b.getAttribute("data-pace"));
      paintPaceToggles();
    });
  });
  paintPaceToggles();
  $("btnStart").addEventListener("click", function () {
    Snd.ensure();
    if (soloMode) {
      pendingRoomFacts = null;
      var inp = $("panelTable").querySelector(".name-input");
      startSoloShow((inp && inp.value.trim()) || PNAMES[0]);
      return;
    }
    var names = Array.prototype.map.call($("panelTable").querySelectorAll(".name-input"), function (inp, i) {
      return inp.value.trim() || PNAMES[i];
    });
    /* Research pass 10, grown by Pass 6: harvest the room
       question rows — one fact and subject per seat, or
       nothing from that seat (the rows are optional and an
       empty one plants nothing) */
    var factInputs = $("roomQRows") ? $("roomQRows").querySelectorAll(".roomq-fact") : [];
    var harvested = [];
    for (var fi = 0; fi < names.length; fi++) {
      var fst = roomQRowsState[fi];
      var fv = factInputs[fi] ? factInputs[fi].value.trim() : (fst ? (fst.fact || "").trim() : "");
      if (fv && fst && fst.subject && names.indexOf(fst.subject) >= 0) harvested.push({ fact: fv, subject: fst.subject });
    }
    pendingRoomFacts = harvested.length ? harvested : null;
    startShow(names);
  });
  /* Research pass 11: one tap — the usual company, seated
     and started. The names land in the rows first (so the
     room question card and everything downstream of the
     setup state sees the same table), then the ordinary
     START hand does the rest */
  $("btnUsual").addEventListener("click", function () {
    var cast = loadCast();
    if (!cast) return;
    Snd.ensure();
    applyCastToSetup(cast);
    $("btnStart").click();
  });
  /* improvement 4: the title's resume chip */
  $("btnResumeShow").addEventListener("click", function () { Snd.ensure(); resumeTableShow(); });
  $("btnDiscardShow").addEventListener("click", function () { clearTableSave(); paintTableResume(); });
  $("btnQuit").addEventListener("click", function () {
    stopClock(); stopLeaves(); saveSeen(); clearTableSave();
    seatsVisible(true);
    clearInterval(spinTimer); clearInterval(voteTimer); spinTimer = voteTimer = null;
    ogTeardown();
    G = null; showScreen("scr-title");
    WakeLock.sync(); /* back at the title: the screen may sleep again */
  });
  /* Research pass 11: the setup opens already seated — the
     remembered company is in the rows before a finger moves */
  var bootCast = loadCast();
  if (bootCast) {
    setupNames = [bootCast[0] || "", bootCast[1] || "", bootCast[2] || "", bootCast[3] || ""];
    /* a remembered company seats the count too; a remembered
       solo name fills its row and leaves the count alone —
       there is no one-handed count button to press */
    if (bootCast.length >= 2) {
      playerCount = bootCast.length;
      document.querySelectorAll(".count-btn").forEach(function (x) {
        x.classList.toggle("sel", parseInt(x.getAttribute("data-n"), 10) === bootCast.length);
      });
    }
  }
  buildNameRows();
  paintUsualCast();
  buildBulbs($("marqueeTitle"));
  /* mute toggles — one on the title screen, one in the show topbar —
     same gh_mute persistence and wording; the show reads fully silent */
  var muteBtns = [$("btnMute"), $("btnMuteShow")].filter(Boolean);
  function paintMute() {
    muteBtns.forEach(function (b) {
      b.textContent = Snd.muted ? "SOUND: OFF" : "SOUND: ON";
      b.classList.toggle("on", !Snd.muted);
    });
  }
  muteBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      Snd.ensure(); Snd.setMuted(!Snd.muted); paintMute();
      if (!Snd.muted) Snd.play("correct");
    });
  });
  paintMute();
  /* ---------- how tonight works (teaching cards) ----------
     A manual overlay off the title screen: six beats (the pot
     took its own card in Pass 5; the teach-at-the-moment pass
     added the gate as beat 1 — the show may start there, and
     the detailed beats behind it are reference, not the road),
     no game state touched. gh_taught only records that a player checked
     "Don't show this again" — the entry point stays either way,
     and picks up a quiet tick when the table has been taught. */
  var howBeat = 0;
  function howTaught() { try { return localStorage.getItem("gh_taught") === "1"; } catch (e) { return false; } }
  function paintHowEntry() { $("btnHow").textContent = howTaught() ? "HOW TONIGHT WORKS ✓" : "HOW TONIGHT WORKS"; }
  function showBeat(n) {
    howBeat = n;
    document.querySelectorAll(".how-beat").forEach(function (p) { p.classList.toggle("hidden", +p.getAttribute("data-beat") !== n); });
    document.querySelectorAll(".how-dot").forEach(function (d, i) { d.classList.toggle("sel", i === n); });
    var last = n === document.querySelectorAll(".how-beat").length - 1;
    /* the gate beat (teach-at-the-moment pass): the show may be
       started from the second card — the detailed beats behind
       it are the reference, not the road */
    var cur = document.querySelector(".how-beat[data-beat=\"" + n + "\"]");
    var gate = !!(cur && cur.classList.contains("how-gate"));
    $("howNext").classList.toggle("hidden", last);
    $("howClose").classList.toggle("hidden", !last);
    $("howStart").classList.toggle("hidden", !(last || gate));
  }
  function openHow() {
    $("howAgain").checked = howTaught(); showBeat(0);
    /* the last beat's gold button only starts a show at the table —
       in the online modes it merely closes, so it says so (fix #9) */
    $("howStart").textContent = ghMode === "table" ? "START THE SHOW" : "GOT IT";
    $("howOverlay").classList.remove("hidden");
  }
  function closeHow() { $("howOverlay").classList.add("hidden"); }
  $("btnHow").addEventListener("click", function () { Snd.ensure(); openHow(); });
  $("howSkip").addEventListener("click", closeHow);
  $("howClose").addEventListener("click", closeHow);
  $("howNext").addEventListener("click", function () { showBeat(Math.min(document.querySelectorAll(".how-beat").length - 1, howBeat + 1)); });
  $("howStart").addEventListener("click", function () {
    closeHow();
    if (ghMode === "table") $("btnStart").click();
  });
  $("howAgain").addEventListener("change", function () {
    try {
      if ($("howAgain").checked) localStorage.setItem("gh_taught", "1");
      else localStorage.removeItem("gh_taught");
    } catch (e) {}
    paintHowEntry();
  });
  paintHowEntry();
  /* the cold open is skippable — a tap never traps the table */
  $("stage").addEventListener("click", function () {
    if (G && G.phase === "coldopen") { clearTimeout(coldTimer); roundIntro(); }
  });
  /* heavy animation and audio rest while the tab is hidden */
  document.addEventListener("visibilitychange", function () {
    pageHidden = document.hidden;
    if (Snd.ctx) { try { if (document.hidden) Snd.ctx.suspend(); else Snd.ctx.resume(); } catch (e) {} }
  });
  window.addEventListener("resize", function () { sizeMotes(); updateLaurel(); fitStage(); fitFinaleText(); fitRaceText(); fitPadName(); paintChampion(); fitToolNames(); });
  requestAnimationFrame(loop);

  /* ================= Pass 4: online rooms =================
     The room server (gilded-hour-rooms) referees the same format:
     the host screen publishes questions, players answer privately on
     their own phones, the server clock owns the window and the scores.
     Local pass-and-play above is untouched and remains the default. */
  /* ---- the one clearly-marked endpoint (parent deploys the worker;
     override for local testing with ?ghw=<url> or localStorage gh_worker) ---- */
  var WORKER_URL = "https://gilded-hour-rooms.chaoticutopia84.workers.dev";
  try {
    var _ghw = new URLSearchParams(location.search).get("ghw");
    if (_ghw) WORKER_URL = _ghw.replace(/\/+$/, "");
    else { var _lsw = localStorage.getItem("gh_worker"); if (_lsw) WORKER_URL = _lsw.replace(/\/+$/, ""); }
  } catch (e) {}
  function wsBase() { return WORKER_URL.replace(/^http/, "ws"); }

  /* ================= Pass 5: the Sterling + nightly workers =================
     Two small AI workers lend the show a live voice and one special
     question a night. Everything they offer is decoration on top of the
     authored game: every fetch is timeout-capped and fail-soft, a line
     (prefetched or authored) always renders instantly, and nothing
     anywhere waits on the network. No labels, no spinners — Sterling
     just sounds like Sterling, on his good nights slightly more so. */
  var STERLING_URL = "https://gilded-hour-sterling.chaoticutopia84.workers.dev";
  var NIGHTLY_URL = "https://gilded-hour-nightly.chaoticutopia84.workers.dev";
  /* The live workers belong to the HOSTED game. A page served over
     http(s) — or pointed at a local worker with the ?ghw= override —
     uses them; a file:// copy is a fully self-contained build and
     makes no network attempts at all (a refused fetch logs a console
     error even when handled, so "fail-soft" alone cannot keep an
     offline copy error-free — the gate is what guarantees it). */
  var LIVE_OK = /^https?:$/.test(location.protocol) || !!_ghw;
  /* fetch JSON with a hard timeout; resolves null on ANY failure
     (offline, timeout, bad status, bad JSON) and never rejects */
  function fetchJSON(url, opts, timeoutMs) {
    return new Promise(function (resolve) {
      var done = false, timer = null, ctrl = null;
      function fin(v) { if (!done) { done = true; if (timer) clearTimeout(timer); resolve(v); } }
      try {
        var o = opts || {};
        if (typeof AbortController !== "undefined") { ctrl = new AbortController(); o.signal = ctrl.signal; }
        timer = setTimeout(function () { if (ctrl) { try { ctrl.abort(); } catch (e) {} } fin(null); }, timeoutMs || 2500);
        fetch(url, o).then(function (r) {
          if (!r || !r.ok) { fin(null); return null; }
          return r.json();
        }).then(function (j) { fin(j == null ? null : j); }).catch(function () { fin(null); });
      } catch (e) { fin(null); }
    });
  }
  function sterlingLine(kind, facts, timeoutMs) {
    var body = { kind: kind };
    for (var k in facts) body[k] = facts[k];
    return fetchJSON(STERLING_URL + "/g", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    }, timeoutMs || 2500).then(function (j) {
      return j && typeof j.line === "string" && j.line.trim() ? j.line : null;
    });
  }
  function liveShowKey() {
    if (OG && OG.code) return "room-" + OG.code;
    if (G && G.showId) return G.showId;
    return null;
  }
  /* ---------- prefetch + patient swaps ----------
     Cold Workers AI generation takes seconds, not milliseconds, so
     the old fetch-at-the-moment-and-swap-within-900ms almost never
     landed a generated line. Now the lines whose facts are knowable
     in advance — the greeting for the names at the table, a first
     bank or a Cut Two for each of them, a whole-table miss — are
     fetched BEFORE the moment (the online lobby, table show start)
     into a per-show cache; at the beat, a cached line simply renders
     and no swap is involved. The lines whose facts cannot be known
     in advance (a runaway lead's margin, the winner's standings)
     still fetch at the moment, but with beat-specific patience, and
     the sequence-token + bubble-text guards keep any late reply from
     overwriting a newer line. A prefetch that times out or fails
     just leaves the authored line in place — nothing retries. The
     winner is the extreme case: its facts exist only once the final
     reveal settles, yet a cold generation outran even a 4s finale
     window in production — so the winner request fires AT that
     reveal (sayWinner's prefetch, 9s budget) and the finale rides
     the in-flight promise on its own guard channel. */
  var livePrefetch = { scope: null, map: {} };
  function pfFactsKey(facts) {
    if (facts.names) return "names:" + facts.names.join(",");
    if (facts.beat) return facts.beat + "|" + (facts.name || "");
    return "";
  }
  function pfKey(kind, facts) { return kind + "|" + pfFactsKey(facts); }
  function prefetchEntry(kind, facts) {
    var scope = liveShowKey();
    if (!scope) return null;
    if (livePrefetch.scope !== scope) livePrefetch = { scope: scope, map: {} };
    return livePrefetch.map[pfKey(kind, facts)] || null;
  }
  function prefetchLine(kind, facts, timeoutMs) {
    if (!LIVE_OK) return;
    var scope = liveShowKey();
    if (!scope) return;
    if (livePrefetch.scope !== scope) livePrefetch = { scope: scope, map: {} };
    var k = pfKey(kind, facts);
    if (livePrefetch.map[k]) return;   // fetched or fetching — never twice
    var entry = { status: "wait", line: null, promise: null };
    livePrefetch.map[k] = entry;
    var f = {}; for (var key in facts) f[key] = facts[key];
    f.showKey = scope;
    entry.promise = sterlingLine(kind, f, timeoutMs).then(function (line) {
      if (livePrefetch.map[k] !== entry) return line;  // a newer show owns the cache now
      entry.status = line ? "ok" : "miss";
      entry.line = line || null;
      return line;
    });
  }
  /* the predictable set for a table of names — fired in the online
     lobby and re-fired whenever the player set changes (the greeting
     key carries the names, so a changed set fetches a fresh greeting
     while unchanged per-player lines stay cached), and at table
     show start */
  function prefetchShowLines(names) {
    if (!LIVE_OK || !names || !names.length) return;
    prefetchLine("greeting", { names: names.slice() });
    prefetchLine("beat", { beat: "whole_miss" });
    names.forEach(function (n) {
      prefetchLine("beat", { beat: "first_bank", name: n });
      prefetchLine("beat", { beat: "cut_used", name: n });
    });
  }
  /* Render a Sterling line for this beat. A prefetched line renders
     as-is. Otherwise the authored line renders NOW and the live reply
     may still swap in within this beat's window (opts.window; default
     2500ms — greeting 2500, big_lead 2500) — but only while the
     sequence token is current, the bubble still shows that same
     authored line, and the caller's guard (opts.guard, if any) still
     holds. If the matching prefetch is still in flight, ride it
     instead of asking the worker twice. (The winner line has its own
     channel — sayWinner, below — with a longer patience.) */
  var saySeq = 0;
  function sayLive(kind, facts, authored, opts) {
    var hl = $("hostLine"); if (!hl) return;
    var seq = ++saySeq;
    var entry = LIVE_OK ? prefetchEntry(kind, facts) : null;
    if (entry && entry.status === "ok") { hl.textContent = entry.line; return; }
    hl.textContent = authored;
    if (!LIVE_OK) return;
    var key = liveShowKey();
    if (!key) return;
    var windowMs = (opts && opts.window) || 2500;
    var guard = opts && opts.guard;
    var promise;
    if (entry && entry.status === "wait" && entry.promise) {
      promise = entry.promise;
    } else {
      var f = {}; for (var k in facts) f[k] = facts[k];
      f.showKey = key;
      promise = sterlingLine(kind, f, Math.max(2500, windowMs + 500));
    }
    var t0 = Date.now();
    promise.then(function (line) {
      if (!line) return;
      if (Date.now() - t0 > windowMs) return;    // too late — the moment has passed
      if (seq !== saySeq) return;                // a newer line was requested since
      var el2 = $("hostLine");
      if (!el2 || el2.textContent !== authored) return; // the bubble has moved on
      if (guard && !guard()) return;             // the beat's stage has passed
      el2.textContent = line;
    });
  }
  /* ---------- the winner line: fired early, on its own channel ----
     The winner's facts are final the instant the LAST question's
     reveal settles, seconds before the finale screen renders — so
     the request fires there (winnerPrefetchAtReveal, both modes)
     with a 9s fetch budget, and the finale's sayWinner rides the
     in-flight prefetch instead of asking at the last moment. The
     finale screen then dwells until PLAY AGAIN, so the swap window
     is also 9s: a single late swap there reads as Sterling adding a
     thought, never as a glitch. The guard is deliberately NOT the
     shared saySeq — unrelated beats settling between the final
     reveal and the finale must not kill the swap. sayWinner has its
     own sequence (winnerSeq) and requires: still on the finale
     screen (the caller's isFinale closure over its own mode state),
     and the bubble still showing the authored winner line the
     finale rendered. The static .bubble-finale inside the finale
     stage is a different element and is never the target. */
  var winnerSeq = 0;
  function winnerFactsFrom(players) {
    var best = -Infinity, wi = -1;
    players.forEach(function (p, i) { if (p && p.score > best) { best = p.score; wi = i; } });
    if (wi < 0) return null;
    var standings = players.filter(function (p) { return !!p; })
      .map(function (p) { return { name: p.name, score: p.score }; })
      .sort(function (a, b) { return b.score - a.score; });
    return { winner: players[wi].name, standings: standings, topScore: best };
  }
  /* fire the winner request the moment the final standings exist */
  function winnerPrefetchAtReveal(facts) {
    if (!facts) return;
    /* Pass 4 (Sterling made present): a reveal that leaves the
       top TIED has not settled a winner at all — the Decider
       owns that name now, and facts computed from the frozen
       scores would name whichever tied seat sorts first. The
       worker once turned exactly those facts into a "joint
       champions" herald over a show the Decider had settled.
       Tied standings prefetch nothing; a Decider show's winner
       line is authored-only at the finale (both finales below),
       like a series night — the worker knows nothing of the
       Decider, so it may not speak its result. */
    if (facts.standings && facts.standings.length > 1 && facts.standings[1].score === facts.topScore) return;
    prefetchLine("winner", facts, 9000);
  }
  function sayWinner(facts, authored, isFinale) {
    var hl = $("hostLine"); if (!hl) return;
    var seq = ++winnerSeq;
    var entry = LIVE_OK ? prefetchEntry("winner", facts) : null;
    if (entry && entry.status === "ok") { hl.textContent = entry.line; return; }
    hl.textContent = authored;
    if (!LIVE_OK) return;
    var key = liveShowKey();
    if (!key) return;
    var promise;
    if (entry && entry.status === "wait" && entry.promise) {
      promise = entry.promise;   // fired at the final reveal — ride it
    } else {
      var f = {}; for (var k in facts) f[k] = facts[k];
      f.showKey = key;
      promise = sterlingLine("winner", f, 9000);
    }
    var t0 = Date.now();
    promise.then(function (line) {
      if (!line) return;
      if (Date.now() - t0 > 9000) return;         // past the finale's patience
      if (seq !== winnerSeq) return;             // a newer finale owns the bubble
      if (isFinale && !isFinale()) return;       // the finale screen has passed
      var el2 = $("hostLine");
      if (!el2 || el2.textContent !== authored) return; // the bubble has moved on
      el2.textContent = line;
    });
  }
  /* Programme pass 4: the winner line for the night's biggest beat
     (a series taken) is spoken authored-only — the line is set
     directly and the winner sequence advances, so no in-flight
     generic winner fetch can land over it afterwards */
  function sayWinnerAuthored(line) {
    winnerSeq++;
    var hl = $("hostLine"); if (hl) hl.textContent = line;
  }
  /* Sterling made present (improvement Pass 4, 2026-11-17): the
     arc — how deep each seat has been tonight, how high each has
     flown, and the two story beats a night can earn: a comeback
     (a seat $1,000+ down at some settled reveal now leads alone)
     and a collapse (a seat that has led by $1,000+ now trails by
     $250+). Shared by both modes: the table feeds it settled
     scores at the commit; the online host feeds it the reveal's
     own deltas. A queued beat waits for its rank in the reveal
     arbitration, speaks once, and is remembered as spoken so it
     can never queue twice. */
  function arcUpdate(a, scores) {
    var live = scores.filter(function (s) { return typeof s === "number"; });
    if (live.length < 2) return;
    var top = Math.max.apply(null, live);
    var leaders = 0, leadSeat = -1;
    scores.forEach(function (s, i) { if (s === top) { leaders++; leadSeat = i; } });
    scores.forEach(function (s, i) {
      if (typeof s !== "number") return;
      var mo = -Infinity;
      scores.forEach(function (o, j) { if (j !== i && typeof o === "number" && o > mo) mo = o; });
      a.worst[i] = Math.max(a.worst[i] || 0, top - s);
      if (mo > -Infinity) a.best[i] = Math.max(a.best[i] || 0, s - mo);
    });
    var has = function (list, kind, seat) { return (list || []).some(function (q) { return q.kind === kind && q.seat === seat; }); };
    a.queue = a.queue || []; a.spoken = a.spoken || [];
    if (leaders === 1 && (a.worst[leadSeat] || 0) >= 1000 && !has(a.queue, "comeback", leadSeat) && !has(a.spoken, "comeback", leadSeat))
      a.queue.push({ kind: "comeback", seat: leadSeat });
    scores.forEach(function (s, i) {
      if (typeof s !== "number" || s === top) return;
      if ((a.best[i] || 0) >= 1000 && (top - s) >= 250 && !has(a.queue, "collapse", i) && !has(a.spoken, "collapse", i))
        a.queue.push({ kind: "collapse", seat: i });
    });
  }
  function arcSayFor(a, players) {
    if (!a || !a.queue || !a.queue.length) return false;
    var q = a.queue.shift();
    a.spoken = a.spoken || [];
    a.spoken.push({ kind: q.kind, seat: q.seat });
    if (players[q.seat]) hostSay(q.kind, { name: players[q.seat].name });
    return true;
  }
  function arcTrack() {
    if (!G || G.decider) return;
    if (!G.arc) G.arc = { worst: [], best: [], queue: [], spoken: [] };
    arcUpdate(G.arc, G.players.map(function (p) { return p.score; }));
  }
  function ogArcTrack(r) {
    if (!OG || r.decider) return;
    if (!OG.arc) OG.arc = { worst: [], best: [], queue: [], spoken: [] };
    var post = OG.players.map(function (p) { return p ? p.score : null; });
    (r.results || []).forEach(function (res) { if (post[res.seat] != null) post[res.seat] += (res.banked || 0) - (res.lost || 0); });
    arcUpdate(OG.arc, post);
  }
  /* The Bluff's outcome at the table, from the question's own
     settled record: a sweep (one lie fooled at least two seats
     and nobody found the truth), a big lie (two or more fooled),
     or a table of skeptics (nobody fooled, truth found) */
  function bluffSay() {
    var c = G.cur;
    if (!c || c.kind !== "bluff") return false;
    var topSeat = -1, topN = 0, total = 0;
    Object.keys(c.bluffFool || {}).forEach(function (k) {
      var n = Math.round((c.bluffFool[k] || 0) / BLUFF_FOOL);
      total += n;
      if (n > topN) { topN = n; topSeat = +k; }
    });
    var winnersN = c.marks ? Object.keys(c.marks).length : 0;
    if (topSeat >= 0 && topN >= 2 && winnersN === 0) { hostSay("bluffsweep", { name: G.players[topSeat].name }); return true; }
    if (topSeat >= 0 && topN >= 2) { hostSay("bluffbig", { name: G.players[topSeat].name, n: topN }); return true; }
    if (total === 0 && winnersN > 0) { hostSay("bluffnone", {}); return true; }
    return false;
  }
  function ogBluffSay() {
    if (!ogBluffMoment || !OG) return false;
    if (ogBluffMoment.kind === "bluffnone") { hostSay("bluffnone", {}); return true; }
    if (!OG.players[ogBluffMoment.seat]) return false;
    hostSay(ogBluffMoment.kind, { name: OG.players[ogBluffMoment.seat].name, n: ogBluffMoment.n || 0 });
    return true;
  }
  /* reveal-time live beats for the table show: a whole-table miss, the
     first bank of the night, a runaway lead (>= $500, once per show).
     Anything else keeps the authored line the reveal already chose. */
  function revealSay(hk, vars, winners) {
    /* Hot Streaks: a named streak moment on this reveal speaks
       before everything — threshold crossings happen once per run,
       so the streak family outranks even the quick-draw call-out
       below; same discipline (authored pool, AI beat latches
       untouched). The moment was settled once, at the commit. */
    if (G && streakLineSay(G.cur && G.cur.streakMoment, G.players)) return;
    /* The Golden Question (pass 4): a golden reveal speaks the
       golden pool — the question's own moment, once per show. It
       yields only to the streak arbitration above (settled in its
       own pass) and, like the quick-draw call-out below, replaces
       the generic beat without consuming the AI beat latches. */
    if (G && G.cur && G.cur.golden) { hostSay("golden", {}); return; }
    /* Sterling made present (Pass 4): the story beats speak
       before the quick-draw call-out — the Bluff's outcome (the
       question's own story) and the night's queued arc beat are
       once-a-night events; the quick draw is a per-question
       micro-beat and still fires on every reveal that carries
       no bigger story. Only the streak moment and the Golden
       Question outrank them. All authored; the AI beat latches
       stay unconsumed. */
    if (G && bluffSay()) return;
    if (G && arcSayFor(G.arc, G.players)) return;
    /* Road-to-9/10 Pass 5: the trap names itself — two or more
       seats fell for the same wrong answer, so Sterling says
       which answer, and who. The moment was settled at the
       commit (c.trapMoment) like the pot's, so a resumed reveal
       re-speaks it; it ranks below the night's arc, above the
       quick-draw micro-beat. */
    if (G && G.cur && G.cur.trapMoment) { hostSay("trap", { answer: G.cur.trapMoment.answer, names: joinNames(G.cur.trapMoment.names) }); return; }
    /* Design pass 3: a quick-draw reveal speaks the call-out and
       nothing else — the authored pool replaces the beat line, and
       the AI beat latches are NOT consumed, so a first_bank/big_lead
       beat that would have fired here simply lands on the next
       reveal instead of fighting the call-out for the bubble. */
    if (G && G.cur && G.cur.kind === "mcq" && tableFx) {
      var qdSeatT = -1;
      Object.keys(tableFx.seats).forEach(function (k) { if (tableFx.seats[k].quickdraw) qdSeatT = Number(k); });
      if (qdSeatT >= 0 && G.players[qdSeatT]) {
        hostSay("quickdraw", { name: G.players[qdSeatT].name, amt: "$" + (QUICK_DRAW_BONUS * (G.round || 1)) });
        return;
      }
    }
    /* Dynamics pass D1: a named pot beat — the night's first
       feeding, or the one that carries the pot past a thousand —
       speaks its own pool below the question's own moments and
       above the generic beats, whose latches it never consumes.
       The beat was named once, at the commit (c.potMoment), so a
       resumed reveal re-speaks it from the record. */
    if (G && G.cur && G.cur.potMoment) { hostSay(G.cur.potMoment === "first" ? "potfirst" : "potgrand", { amount: money(G.pot || 0) }); return; }
    var cat = G && G.cur ? G.cur.cat : null;
    var authored = revealLine(hk, vars, cat);
    if (!G) { var h0 = $("hostLine"); if (h0) h0.textContent = authored; return; }
    if (winners.length === 0) { sayLive("beat", { beat: "whole_miss", category: cat || undefined }, authored); return; }
    if (!G.bankedOnce) {
      G.bankedOnce = true;
      sayLive("beat", { beat: "first_bank", name: G.players[winners[0]].name, category: cat || undefined }, authored);
      return;
    }
    if (!G.bigLeadDone) {
      var srt = G.players.map(function (p) { return p.score; }).sort(function (a, b) { return b - a; });
      if (srt.length > 1 && srt[0] - srt[1] >= 500) {
        G.bigLeadDone = true;
        var leadName = "";
        G.players.forEach(function (p) { if (p.score === srt[0] && !leadName) leadName = p.name; });
        sayLive("beat", { beat: "big_lead", name: leadName, lead: srt[0] - srt[1], category: cat || undefined }, authored, { window: 2500 });
        return;
      }
    }
    /* Shrink Pass 1: no event fired — the reveal says nothing.
       (The authored generic still serves above as the fallback
       voice of the three sayLive event beats: whole_miss,
       first_bank, big_lead.) */
    var hl = $("hostLine"); if (hl) { hl.textContent = ""; fitStage(); }
  }
  /* the same beats for the online host, against server scores */
  function ogRevealSay(hk, vars, winners) {
    /* Hot Streaks: the server's reveal named a streak moment
       (ogStreakMoment, set in ogOnReveal) — it speaks first, ahead
       of the quick-draw call-out, latches untouched. */
    if (OG && streakLineSay(ogStreakMoment, OG.players)) return;
    /* The Golden Question (pass 4): the server's reveal named this
       question golden (ogRevealGolden, set in ogOnReveal) — the
       host speaks the golden pool, same arbitration as the table:
       below the streak moment, above the quick-draw and the
       beats, latches untouched. */
    if (OG && ogRevealGolden) { hostSay("golden", {}); return; }
    /* Sterling made present (Pass 4): the same story beats as
       the table, from the payload's own record (computed in
       ogOnReveal), at the same rank — above the quick-draw
       call-out, below the streak and the Golden */
    if (OG && ogBluffSay()) return;
    if (OG && arcSayFor(OG.arc, OG.players)) return;
    /* Road-to-9/10 Pass 5: the trap names itself, online — the
       moment derived from the reveal payload in ogOnReveal, at
       the same rank as the table's */
    if (OG && ogTrapMoment) { hostSay("trap", { answer: ogTrapMoment.answer, names: joinNames(ogTrapMoment.names) }); return; }
    /* Design pass 3: same rule as the table — a quick-draw reveal
       speaks the call-out instead of the beat, and the AI beat
       latches stay unconsumed for the next reveal. The winner comes
       from the server's reveal (ogQdSeat, set in ogOnReveal). */
    if (OG && OG.cur && OG.cur.kind === "normal" && ogQdSeat >= 0 && OG.players[ogQdSeat]) {
      hostSay("quickdraw", { name: OG.players[ogQdSeat].name, amt: "$" + (ogQdBonus || QUICK_DRAW_BONUS * (OG.curRound || 1)) });
      return;
    }
    /* Dynamics pass D1: the pot's named beats, same arbitration
       as the table — the room's reveal named the moment
       (ogPotMoment, derived in ogOnReveal from the payload's own
       pot/potFed, so a resync derives the identical beat) */
    if (OG && ogPotMoment) { hostSay(ogPotMoment === "first" ? "potfirst" : "potgrand", { amount: money(OG.pot || 0) }); return; }
    var cat = OG && OG.cur ? OG.cur.cat : null;
    var authored = revealLine(hk, vars, cat);
    if (!OG) { var h0 = $("hostLine"); if (h0) h0.textContent = authored; return; }
    if (winners.length === 0) { sayLive("beat", { beat: "whole_miss", category: cat || undefined }, authored); return; }
    if (!OG.bankedOnce) {
      OG.bankedOnce = true;
      var fp = OG.players[winners[0]];
      sayLive("beat", { beat: "first_bank", name: fp ? fp.name : "A player", category: cat || undefined }, authored);
      return;
    }
    if (!OG.bigLeadDone) {
      var sc = [];
      OG.players.forEach(function (p) { if (p) sc.push(p.score); });
      sc.sort(function (a, b) { return b - a; });
      if (sc.length > 1 && sc[0] - sc[1] >= 500) {
        OG.bigLeadDone = true;
        var leadName2 = "";
        OG.players.forEach(function (p) { if (p && p.score === sc[0] && !leadName2) leadName2 = p.name; });
        sayLive("beat", { beat: "big_lead", name: leadName2, lead: sc[0] - sc[1], category: cat || undefined }, authored, { window: 2500 });
        return;
      }
    }
    /* Shrink Pass 1: no event fired — the reveal says nothing,
       same rule as the table. */
    var hl = $("hostLine"); if (hl) { hl.textContent = ""; fitStage(); }
  }
  /* ---------- tonight's special question (served ready-made) ---------- */
  function chicagoDateStr() {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    } catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function validServed(j) {
    return !!(j && j.question && j.question.kind === "normal" &&
      typeof j.question.q === "string" && Array.isArray(j.question.a) && j.question.a.length === 4 &&
      Number.isInteger(j.question.correct) && j.question.correct >= 0 && j.question.correct <= 3 &&
      typeof j.question.cat === "string");
  }
  /* table mode: one fetch per show, keyed by the show id; the result
     (or the lack of one) is simply read when Round 1 reaches slot 3 */
  var nightlyState = { key: null, data: null };
  function fetchNightlyForShow(key) {
    nightlyState = { key: key, data: null };
    if (!LIVE_OK) return;
    fetchJSON(NIGHTLY_URL + "/tonight", null, 2500).then(function (j) {
      if (nightlyState.key !== key) return;
      if (validServed(j)) nightlyState.data = j;
    });
  }
  /* a table-show runtime for the special: options arrive pre-shuffled
     from the worker and are used exactly as served — the parallel path
     alongside makeCur, which builds options from a bank entry */
  function makeCurServed(sv) {
    var q = sv.question;
    var diff = BASE_VALUES[q.diff] ? q.diff : "medium";
    /* The Golden Question (pass 4): the special only ever sits in
       Round 1's third seat — which is one of the eleven golden
       slots. The pick names the SEAT, not the bank entry, so a
       special dealt into the golden seat is golden too, folded
       the same way (its value otherwise rides at Round 1's x1) */
    var golden = isGoldenSlot(1, 2);
    var cur = {
      q: { q: q.q, why: q.why || "", cat: q.cat, diff: diff, special: true },
      kind: "mcq", cat: q.cat, diff: diff,
      value: BASE_VALUES[diff] * (golden ? 2 : 1),   // the special only ever sits in Round 1 (x1)
      elapsed: 0, clockTotal: QTIME * winScale() / (golden ? 2 : 1), /* Pass N2: the special's window stretches too */
      opts: q.a.map(function (t, i) { return { t: t, ok: i === q.correct }; }),
      marks: {}, resolved: false, cutUsed: false, lockOrder: [],
      betRound: false, bankValue: 0, headline: false, golden: golden,
      special: true, intro: sv.intro || null
    };
    commitCutPair(cur);
    lastShownValue = null;
    return cur;
  }
  /* an online script entry for the special: same served order, a qid
     the phones recognise ("nightly.<date>.<seed36>"), and a pair of
     cut indices chosen the way ogOptsFor chooses them (seeded) */
  function ogSpecialEntry(sv, seed) {
    var q = sv.question;
    var diff = BASE_VALUES[q.diff] ? q.diff : "medium";
    var wrong = [0, 1, 2, 3].filter(function (i) { return i !== q.correct; });
    var r = mulberry32(seed);
    for (var i = wrong.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = wrong[i]; wrong[i] = wrong[j]; wrong[j] = t; }
    return {
      seq: 3, round: 1, qInRound: 2,
      bank: { q: q.q, why: q.why || "", cat: q.cat, diff: diff },
      kind: "normal", cat: q.cat, diff: diff,
      baseValue: BASE_VALUES[diff], multiplier: 1, windowMs: QTIME * 1000,
      answers: q.a.slice(), correctIdx: q.correct,
      cutIndices: wrong.slice(0, 2).sort(function (a, b) { return a - b; }),
      special: true, intro: sv.intro || null,
      qid: "nightly." + chicagoDateStr() + "." + seed.toString(36)
    };
  }

  /* Protocol note: publish_question carries ids and secrets, never the
     question wording — so the host encodes the bank id and the shuffle
     seed in the qid ("q<seq>.<bankId>.<seed36>"), and player clients
     rebuild the exact question and answer order from their own copy of
     the bank with this shared seeded shuffle. Picks, numbers and bets
     stay server-secret until the reveal; only the public wording of a
     question already on the big screen is reconstructed. */
  function ogOptsFor(q, seed) {
    var r = mulberry32(seed);
    var opts = [{ t: q.a, ok: true }].concat(q.w.map(function (w) { return { t: w, ok: false }; }));
    for (var i = opts.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = opts[i]; opts[i] = opts[j]; opts[j] = t; }
    var correctIdx = -1;
    opts.forEach(function (o, i) { if (o.ok) correctIdx = i; });
    var wrong = opts.map(function (o, i) { return i; }).filter(function (i) { return i !== correctIdx; });
    for (var k = wrong.length - 1; k > 0; k--) { var j2 = Math.floor(r() * (k + 1)); var t2 = wrong[k]; wrong[k] = wrong[j2]; wrong[j2] = t2; }
    return { answers: opts.map(function (o) { return o.t; }), correctIdx: correctIdx, cutIndices: wrong.slice(0, 2) };
  }
  function ogParseQid(qid) {
    var m = /^q(\d+)\.(\d+)\.([0-9a-z]+)$/.exec(String(qid || ""));
    if (!m) return null;
    return { seq: parseInt(m[1], 10), bankId: parseInt(m[2], 10), seed: parseInt(m[3], 36) };
  }
  /* build the 15-question script with the same deck machinery the
     local show uses (pools, seen-set, the five guess slots) */
  /* One round's worth of script entries, drawn with the shared
     helpers against the scratch G the caller sets up. seq runs
     on from seqStart so a script built in two sittings (below)
     still numbers 1..15 in order. */
  function ogScriptEntries(rounds, guess, seqStart) {
    var out = [];
    rounds.forEach(function (rr) {
      G.round = rr[0];
      for (var qi = 0; qi < rr[1]; qi++) {
        G.qInRound = qi;
        dealtBandNow = null; /* Research pass 1: a guess slot draws no band; an ordinary draw below stamps its own */
        var gid = guess[rr[0] + ":" + qi];
        var q, kind;
        if (gid != null) { q = BANK[gid]; kind = q.kind; }
        else if (rr[0] === BLUFF_ROUND && qi === BLUFF_Q) {
          /* THE BLUFF rides the script at the table's own slot —
             the prompt is dealt here; its answers are invented in
             the room and dealt by the referee, so the entry carries
             no answers and no correctIdx, only the truth it will
             publish and the flat money it plays for */
          var bid2 = pickBluff();
          if (bid2 != null) { q = BANK[bid2]; kind = "bluff"; }
          else { q = drawBand(rr[2][qi] || 2); kind = "normal"; }
        }
        else { q = drawBand(rr[2][qi] || 2); kind = "normal"; }
        var seed = (Math.random() * 2147483646 + 1) | 0;
        var e = {
          seq: seqStart + out.length + 1, round: rr[0], qInRound: qi, bank: q, kind: kind,
          cat: q.cat, diff: q.diff || "medium",
          baseValue: BASE_VALUES[q.diff || "medium"],
          multiplier: rr[0] === 2 ? 2 : 1,
          windowMs: kind === "num" ? NUM_TIME * 1000 : QTIME * 1000,
          dealtBand: dealtBandNow /* Research pass 1: the band this entry was dealt as (null for guess slots) */
        };
        if (kind === "num") e.trueNum = Number(q.num);
        else if (kind !== "bluff") { var o = ogOptsFor(q, seed); e.answers = o.answers; e.correctIdx = o.correctIdx; e.cutIndices = o.cutIndices; }
        if (kind === "bluff") { e.baseValue = BLUFF_VALUE; e.multiplier = 1; e.windowMs = BLUFF_VOTE_TIME * 1000; }
        /* The Golden Question (pass 4): the pick names a SEAT,
           drawn at show start (ogBuildScript) from the same
           eleven slots the table draws from, the Bluff's seat
           excluded — the flag lands on whichever entry is dealt
           into that seat, in whichever sitting deals it, and
           rides the host's saved plan (ogSaveEntry) as before */
        if (OG && OG.goldenSlot === rr[0] + ":" + qi && kind !== "bluff") e.golden = true;
        e.qid = "q" + e.seq + "." + q.id + "." + seed.toString(36);
        out.push(e);
        dealtBandNow = null; /* the stamp is on the entry now — it must not leak into the next deal */
      }
    });
    return out;
  }
  function ogBuildScript() {
    var saved = G;
    G = newGame(["—", "—", "—", "—"]); // scratch state for the shared draw helpers
    resetDeck();
    var guess = buildGuessSchedule();
    /* Only Round 1 is dealt now. Rounds 2-3 are dealt later by
       ogBuildTail, when the show first reaches for them — the
       guess map and the golden seat are fixed for the whole show
       here, as they always were, and ride the host save. */
    OG.guess = guess;
    var goldPos = GOLDEN_SLOTS.filter(function (s) { return s !== BLUFF_ROUND + ":" + BLUFF_Q; });
    OG.goldenSlot = goldPos[ri(goldPos.length)];
    var script = ogScriptEntries([[1, R1_COUNT, R1_BANDS]], guess, 0);
    /* Pass 6: Round 1's room plant is made HERE, where the
       head is born — the tail's plants happen in ogBuildTail,
       and a tail-time Round 1 plant could never be dealt. It
       takes a fact only when at least two are in the pocket:
       a lone fact belongs to Round 2, where it always landed */
    var fpHead = ogFactPool();
    if (fpHead.pool.length >= 2) ogPlantInto(script, [1], fpHead);
    G = saved;
    saveSeen();
    return script;
  }
  /* The tail of the script — Rounds 2 and 3, dealt when the
     show first reaches for them (the publish path calls this
     the moment a tail question is due). The deck is wherever
     the show left it: in this session the
     pools still hold Round 1's leavings; after a host refresh
     they were rebuilt from the seen ledger, so the questions
     already on the script are struck from them first and can
     never be dealt twice. Runs once; the completed script rides
     the host save like the old single-sitting one. */
  /* Pass 13: the planted entry, built in the script's own
     shape from one collected fact — the bank is synthetic
     (id "roomq", the room's own category), the answers are
     the seated players' names, padded by the table version's
     ladder where a small room runs short. A golden seat, if
     the draw had put one here, keeps its gold */
  /* Pass 6: the pocket, rebuilt on demand — every collected
     fact whose subject is seated, less any fact already
     planted on the current script (matched by its dealt
     face), so a host refresh never plants the same fact
     twice. `all` keeps every fact, planted or not: unplanted
     facts still stock the which-shape's board */
  function ogFactPool() {
    var names = OG.players.map(function (p) { return p ? p.name : null; });
    var seatedN = OG.players.filter(Boolean).length;
    if (seatedN < 2) return { pool: [], all: [] };
    var all = Object.keys(OG.roomFacts || {}).map(function (s) { return OG.roomFacts[s]; })
      .filter(function (f) { return f && f.text && OG.players[f.subject]; });
    var dealtFaces = {};
    (OG.script || []).forEach(function (e) {
      if (e && e.roomq && e.bank) { dealtFaces[e.bank.q] = 1; if (e.bank.a) dealtFaces[e.bank.a] = 1; }
    });
    var pool = all.filter(function (f) {
      return !dealtFaces["Who in this room " + roomFactClean(f.text) + "?"] && !dealtFaces[roomStatement(names[f.subject], f.text)];
    });
    return { pool: pool, all: all };
  }
  /* Plant facts over the first ordinary entry of each wanted
     round, in the order given — the same protections as ever
     (never a guess slot: the kind check is the guard), facts
     drawn at random without replacement */
  function ogPlantInto(script, roundsWanted, fp) {
    var names = OG.players.map(function (p) { return p ? p.name : null; });
    for (var i = 0; i < roundsWanted.length && fp.pool.length; i++) {
      var idx = -1;
      for (var j = 0; j < script.length; j++) {
        if (script[j].round === roundsWanted[i] && script[j].qInRound === 0 && script[j].kind === "normal" && !script[j].roomq) { idx = j; break; }
      }
      if (idx < 0) continue;
      /* Pass 7: the guest's fact is dealt on purpose, never
         by the draw — Round 1's plant draws around it (it is
         reserved for the showcase), and Round 2's plant
         prefers it when the pocket holds it */
      var pickAt = -1;
      if (OG.guest && roundsWanted[i] === 2) {
        for (var pk = 0; pk < fp.pool.length; pk++) if (names[fp.pool[pk].subject] === OG.guest) { pickAt = pk; break; }
      } else if (OG.guest && roundsWanted[i] === 1) {
        var others = [];
        for (var po = 0; po < fp.pool.length; po++) if (names[fp.pool[po].subject] !== OG.guest) others.push(po);
        if (others.length) pickAt = others[ri(others.length)];
      }
      var fact = pickAt >= 0 ? fp.pool.splice(pickAt, 1)[0] : fp.pool.splice(ri(fp.pool.length), 1)[0];
      script[idx] = ogRoomEntry(script[idx], fact, fp.all);
    }
  }
  /* Pass 6: the entry keeps the slot it replaces — its round,
     its place in the round, its value and multiplier ride
     from the old entry, so a plant in the Big Finish carries
     finale weight exactly as the bank question it stands in
     for would have. The shape follows the shared rule
     (roomShapeFor): Round 2 asks who; the outer rounds ask
     which, when the room's facts can stock the board */
  function ogRoomEntry(old, fact, allFacts) {
    var names = OG.players.map(function (p) { return p ? p.name : null; });
    var subjectName = names[fact.subject];
    var named = (allFacts || []).map(function (f) { return { fact: f.text, subject: names[f.subject] }; });
    var shape = roomShapeFor({ fact: fact.text, subject: subjectName }, named, old.round);
    var bank = null;
    if (shape === "which") {
      var ww = roomWhichWrongs({ fact: fact.text, subject: subjectName }, named);
      if (ww) {
        bank = {
          id: "roomq", cat: "About This Room", d: 2, diff: "medium",
          q: "Which of these is true of " + subjectName + "?",
          why: "No archive on this one — it was written in this room, about this room.",
          a: roomStatement(subjectName, fact.text), w: ww
        };
      }
    }
    if (!bank) {
      var wrongs = names.filter(function (n, i) { return n && i !== fact.subject; });
      if (wrongs.length < 3 && wrongs.indexOf("Sterling") < 0) wrongs.push("Sterling");
      if (wrongs.length < 3) {
        var rec = loadRecords();
        var guests = Object.keys(rec.players || {}).map(function (k) { return rec.players[k]; })
          .sort(function (a, b) { return (b.shows || 0) - (a.shows || 0); });
        for (var gi = 0; gi < guests.length && wrongs.length < 3; gi++) {
          var gn = guests[gi].name;
          if (gn && wrongs.indexOf(gn) < 0 && names.indexOf(gn) < 0 && gn !== subjectName) wrongs.push(gn);
        }
      }
      if (wrongs.length < 3) wrongs.push("Nobody — Sterling made it up");
      var factText = roomFactClean(fact.text);
      bank = {
        id: "roomq", cat: "About This Room", d: 2, diff: "medium",
        q: "Who in this room " + factText + "?",
        why: "No archive on this one — it was written in this room, about this room.",
        a: subjectName, w: wrongs.slice(0, 3)
      };
    }
    var seed = (Math.random() * 2147483646 + 1) | 0;
    var o = ogOptsFor(bank, seed);
    var e = {
      seq: old.seq, round: old.round, qInRound: old.qInRound, bank: bank, kind: "normal",
      cat: bank.cat, diff: "medium",
      baseValue: old.baseValue != null ? old.baseValue : BASE_VALUES.medium,
      multiplier: old.multiplier != null ? old.multiplier : 1,
      windowMs: QTIME * 1000, dealtBand: null,
      answers: o.answers, correctIdx: o.correctIdx, cutIndices: o.cutIndices,
      qid: "roomq." + seed.toString(36), roomq: true
    };
    if (old.golden) e.golden = true;
    return e;
  }
  function ogBuildTail() {
    if (!OG || OG.tailBuilt) return;
    if (OG.script && OG.script.length >= R1_COUNT + R2_COUNT + R3_COUNT) { OG.tailBuilt = true; return; } // a plan from before the vote: already whole
    var saved = G;
    G = newGame(["—", "—", "—", "—"]); // scratch state for the shared draw helpers
    if (!pools.catUse) resetDeck();
    var usedIds = {};
    (OG.script || []).forEach(function (e) { if (e.bank && e.bank.id != null) usedIds[e.bank.id] = 1; });
    ["b1", "b2", "b3"].forEach(function (k) {
      if (pools[k]) pools[k] = pools[k].filter(function (id) { return !usedIds[id]; });
    });
    var tail = ogScriptEntries([[2, R2_COUNT, R2_BANDS], [3, R3_COUNT, R3_BANDS]], OG.guess || {}, (OG.script || []).length);
    OG.script = (OG.script || []).concat(tail);
    /* Pass 13 — About This Room, online, grown by Pass 6: the
       tail's plants (Rounds 2 and 3) happen here, where the
       tail is born; Round 1's plant already happened in
       ogBuildScript, where the head is born — a tail-time
       plant could never be dealt, Round 1 being long
       published by then. ogFactPool rebuilds the pool from
       the pocket, less any fact already planted on the
       script, so a host refresh re-plants nothing twice */
    ogPlantInto(OG.script, [2, 3], ogFactPool());
    OG.tailBuilt = true;
    G = saved;
    saveSeen();
  }

  /* ---------- title: mode choice ---------- */
  var ghMode = "table";
  function setMode(m) {
    ghMode = m;
    document.querySelectorAll(".mode-tab").forEach(function (b) { b.classList.toggle("sel", b.getAttribute("data-mode") === m); });
    $("panelTable").classList.toggle("hidden", m !== "table");
    $("panelHost").classList.toggle("hidden", m !== "host");
    $("panelJoin").classList.toggle("hidden", m !== "join");
    /* Pass N2: the house rules belong to whoever runs the show —
       the table host and the room host share the one block; a
       joining phone sets no rules and never sees the toggles */
    var rb = $("rulesBlock");
    if (rb) rb.classList.toggle("hidden", m === "join");
    var pb = $("paceBlock"); /* Pass #3: the pace is the show-runner's too — a joining phone never sees it */
    if (pb) pb.classList.toggle("hidden", m === "join");
    $("btnStart").classList.toggle("hidden", m !== "table");
    /* Designer's pass P7 (2026-11-11): the start actions live in
       the docked start bar now — each mode's button shows there,
       pinned to the sheet's bottom, instead of inside its panel */
    $("btnCreateRoom").classList.toggle("hidden", m !== "host");
    $("btnJoinRoom").classList.toggle("hidden", m !== "join");
    var ml = document.querySelector(".microline");
    if (ml) ml.textContent = m === "table" ? "Pass-and-play · 2–4 players · One phone, one TV"
      : m === "host" ? "Online · you run the show · friends join on their phones"
      : "Online · join the show from your phone";
    paintHostPanel(); paintJoinPanel();
  }
  document.querySelectorAll(".mode-tab").forEach(function (b) {
    b.addEventListener("click", function () { Snd.ensure(); setMode(b.getAttribute("data-mode")); });
  });

  /* ================= host (online show screen) ================= */
  var OG = null;
  /* Programme pass 4: a one-note explanation the lobby renders when
     it has something to account for (a rematch that found the table
     scattered) — rendered until a show starts, then cleared */
  var ogLobbyNote = null;
  function ogPill(txt, warn) {
    var p = $("ogPill"); if (!p) return;
    if (!txt) { p.classList.add("hidden"); return; }
    p.textContent = txt; p.classList.toggle("warn", !!warn); p.classList.remove("hidden");
  }
  function ogSend(o) { if (OG && OG.ws && OG.ws.readyState === 1) { try { OG.ws.send(JSON.stringify(o)); return true; } catch (e) {} } return false; }
  function ogJoined() { return OG ? OG.players.filter(Boolean) : []; }
  /* ---------- improvement 4: the online host survives a refresh ----------
     The server owns the room (players, scores, the in-flight question
     and its deadline); the one thing only the host knows is the SHOW
     PLAN — the 15-question script it built. Both halves are saved:
     {code, hostToken} plus the plan, to gh_host_show {v:1}, on room
     creation and at every advance. Rejoining with the plan rebuilds
     OG as a CONTROLLING host on the server's snapshot; rejoining
     without one (the old sessionStorage ticket) keeps the view-only
     resync it always was. */
  var HOST_SAVE_KEY = "gh_host_show";
  function ogSaveEntry(e) {
    var o = {
      seq: e.seq, round: e.round, qInRound: e.qInRound, kind: e.kind, cat: e.cat, diff: e.diff,
      baseValue: e.baseValue, multiplier: e.multiplier, windowMs: e.windowMs, qid: e.qid
    };
    if (e.trueNum != null) o.trueNum = e.trueNum;
    if (e.answers) { o.answers = e.answers; o.correctIdx = e.correctIdx; o.cutIndices = e.cutIndices; }
    /* a decider entry is an ordinary bank num question plus its
       flag and its two (or more) names — the eligible list must
       survive the save or a restored host loses who may play */
    if (e.decider) { o.decider = true; o.eligible = e.eligible ? e.eligible.slice() : []; }
    /* The Golden Question (pass 4): the pick must survive the
       host's own refresh — the save is this device's localStorage,
       so the secret rides it without leaving the host */
    if (e.golden) o.golden = true;
    /* the nightly special's synthetic bank travels whole; bank
       questions rebuild from their id */
    if (e.dealtBand != null) o.dealtBand = e.dealtBand; /* Research pass 1: the dealt band rides the plan, so a restored host publishes the band the question was dealt as */
    if (e.special) { o.special = true; o.intro = e.intro || null; o.bank = e.bank; }
    else if (e.roomq) { o.roomq = true; o.bank = e.bank; } /* Pass 13: the planted question's synthetic bank travels whole, like the nightly's */
    else o.bankId = (e.bank && e.bank.id != null) ? e.bank.id : null;
    return o;
  }
  function ogLoadEntry(o) {
    if (!o || typeof o.qid !== "string") return null;
    var e = {
      seq: o.seq, round: o.round, qInRound: o.qInRound, kind: o.kind, cat: o.cat, diff: o.diff,
      baseValue: o.baseValue, multiplier: o.multiplier, windowMs: o.windowMs, qid: o.qid
    };
    if (o.trueNum != null) e.trueNum = o.trueNum;
    if (o.answers) { e.answers = o.answers; e.correctIdx = o.correctIdx; e.cutIndices = o.cutIndices; }
    if (o.decider) { e.decider = true; e.eligible = Array.isArray(o.eligible) ? o.eligible.slice() : []; }
    if (o.golden) e.golden = true; // The Golden Question (pass 4): the restored plan keeps its pick
    if (o.dealtBand != null) e.dealtBand = o.dealtBand; // Research pass 1: the restored plan keeps its dealt band
    if (o.special) { e.special = true; e.intro = o.intro || null; e.bank = o.bank; if (!e.bank) return null; }
    else if (o.roomq) { e.roomq = true; e.bank = o.bank; if (!e.bank) return null; }
    else { if (o.bankId == null || !BANK[o.bankId]) return null; e.bank = BANK[o.bankId]; }
    return e;
  }
  function ogSaveHostShow() {
    if (!OG || !OG.code || !OG.hostToken) return;
    try {
      localStorage.setItem(HOST_SAVE_KEY, JSON.stringify({
        v: 1, code: OG.code, hostToken: OG.hostToken,
        started: !!OG.started, idx: OG.idx || 0, curRound: OG.curRound || 0,
        bankedOnce: !!OG.bankedOnce, bigLeadDone: !!OG.bigLeadDone,
        /* New programme pass 2: the facts ride the host save, so a
           refresh anywhere — above all mid-break — keeps the story
           the Intermission tells (and the seen set keeps a
           resynced reveal from being counted twice) */
        facts: OG.facts || null,
        /* Programme pass 4: the series context rides the plan — it
           was captured from who was connected when this show
           started, and a restore cannot re-derive that moment */
        seriesCtx: OG.seriesCtx || null,
        seriesLine: OG.seriesLine || null,
        /* The Golden Question (pass 4): the tease rides the plan
           with the series line — drawn once at the show's start */
        goldTease: OG.goldTease || null,
        /* Pass N2: the room's rules and Sterling's naming of them
           ride the plan as a repaint bridge, like the tease — the
           room remains their only authority */
        rules: OG.rules || null,
        rulesLine: OG.rulesLine || null,
        /* Dynamics pass D1: the pot rides the plan as a repaint
           bridge — the room remains its only authority */
        pot: OG.pot || 0,
        /* Pass 4: the pot's claimants ride the plan too — they
           are the host's own capture from the last reveal, and
           no snapshot carries them */
        potWinners: Array.isArray(OG.potWinners) ? OG.potWinners.slice() : null,
        /* Pass 5: the Tonight Ledger rides the plan beside the
           claimants — the host's own captures, no snapshot
           carries them */
        tonight: OG.tonight ? JSON.parse(JSON.stringify(OG.tonight)) : null,
        guest: OG.guest || null,
        guestLine: OG.guestLine || null,
        /* Dynamics pass D2: the break's Second Wind telling rides
           the plan like the tease — the granted names and the
           drawn words, so a host restored mid-break retells the
           grant exactly; the room remains the token's authority */
        breakWind: OG.breakWind ? { names: OG.breakWind.names.slice(), line: OG.breakWind.line } : null,
        /* the two-sitting script rides the plan — the guess map
           and golden seat (without them the tail cannot be dealt
           as drawn) and the tail flag */
        guess: OG.guess || null,
        goldenSlot: OG.goldenSlot || null,
        tailBuilt: !!OG.tailBuilt,
        decider: OG.decider ? {
          eligible: OG.decider.eligible.slice(),
          winner: OG.decider.winner != null ? OG.decider.winner : null,
          used: (OG.decider.used || []).slice()
        } : null,
        lastStand: OG.lastStand || null,
        script: OG.script ? OG.script.map(ogSaveEntry) : null,
        savedAt: Date.now()
      }));
    } catch (e) {}
  }
  function ogDropHostSave() { try { localStorage.removeItem(HOST_SAVE_KEY); } catch (e) {} }
  function ogLoadHostSave() {
    var raw = null, sv = null;
    try { raw = localStorage.getItem(HOST_SAVE_KEY); } catch (e) {}
    if (raw == null) return null;
    try { sv = JSON.parse(raw); } catch (e) { sv = null; }
    /* any unusable saved plan is discarded on sight (the legacy
       sessionStorage ticket is a separate key and survives) */
    if (!sv || sv.v !== 1 || typeof sv.code !== "string" || typeof sv.hostToken !== "string") { ogDropHostSave(); return null; }
    if (sv.started) {
      if (!Array.isArray(sv.script) || !sv.script.length) { ogDropHostSave(); return null; }
      var script = sv.script.map(ogLoadEntry);
      if (script.some(function (e) { return !e; })) { ogDropHostSave(); return null; } /* a plan with a hole in it is no plan */
      sv.script = script;
    } else sv.script = null;
    return sv;
  }
  function ogClearHostSave() {
    try { localStorage.removeItem(HOST_SAVE_KEY); } catch (e) {}
    try { sessionStorage.removeItem("gh_host_room"); } catch (e) {}
  }
  function ogSavedHost() {
    var sv = ogLoadHostSave();
    if (sv) return sv;
    /* legacy ticket (this tab, pre-refresh): credentials only, so the
       rejoin stays the view-only resync it has always been */
    try { var x = JSON.parse(sessionStorage.getItem("gh_host_room") || "null"); if (x && x.code && x.hostToken) return { code: x.code, hostToken: x.hostToken, started: false, script: null }; } catch (e) {}
    return null;
  }
  function paintHostPanel() {
    var sv = ogSavedHost(), b = $("btnRejoinRoom");
    if (!b) return;
    b.classList.toggle("hidden", !sv);
    if (sv) b.textContent = sv.started ? "REJOIN YOUR SHOW · ROOM " + sv.code : "REJOIN ROOM " + sv.code;
  }
  function ogCreate() {
    var st = $("hostStatus");
    st.classList.remove("err"); st.textContent = "Opening your room…";
    $("btnCreateRoom").disabled = true;
    /* Pass N2 — House Rules: the host's setup toggles ride the
       creation itself, so the room is born under them and keeps
       them for its whole life (its snapshots deal them to every
       screen; changing them later means a new room) */
    var rules = loadRulePrefs();
    fetch(WORKER_URL + "/room", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rules: rules }) })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) {
        if (!j.code || !j.hostToken) throw new Error("bad reply");
        try { sessionStorage.setItem("gh_host_room", JSON.stringify({ code: j.code, hostToken: j.hostToken })); } catch (e) {}
        ogJoinRoom(j.code, j.hostToken, null, rules);
      })
      .catch(function () {
        st.classList.add("err");
        st.textContent = "The room server didn't answer. Check your connection and try again — the table game is unaffected.";
      })
      .then(function () { $("btnCreateRoom").disabled = false; });
  }
  function ogJoinRoom(code, hostToken, plan, createRules) {
    ogTeardown(); /* (also clears any saved host state — the plan in hand is re-saved below) */
    ogLobbyNote = null; /* a new room has nothing to account for */
    ogFortuneDisp = []; /* Visual stage 4: a new room starts with empty desks */
    OG = {
      code: code, hostToken: hostToken, ws: null, dead: false,
      rules: createRules ? cleanRulesObj(createRules) : null, // Pass N2: the toggles this room was created under — the room's snapshots are their authority and re-deal them on every state
      rulesLine: null,          // Pass N2: Sterling's drawn naming of them, drawn at show start like the tease
      players: [null, null, null, null], snap: null, offset: 0,
      started: false, script: null, idx: 0, curRound: 0, cur: null,
      decider: null,           // New programme pass 1: {eligible, winner, used} once a tied finale triggers it
      roomFacts: {},           // Pass 13: the lobby's collected facts {seat: {text, subject}}, mirrored from the host snapshot — one is planted in Round 2
      arc: null,               // Pass 4: the night's arc record — Sterling's story memory for this room
      facts: freshFacts(),     // New programme pass 2: the round-facts recorder the Intermission is told from
      seriesCtx: null, seriesLine: null, // Programme pass 4: the night's series, captured at the show's start
      goldTease: null,         // The Golden Question (pass 4): the tease line drawn at the show's start
      guess: null, goldenSlot: null, tailBuilt: false, // Designer pass 6: the show's guess map, golden seat, and whether the script's tail (Rounds 2-3) has been dealt
      tailBuilt: false,
      pot: 0,                  // Dynamics pass D1: the room's pot, mirrored from its snapshots and reveals
      potWinners: null,        // Pass 4: seats that banked the last question, captured at its reveal (null until then)
      tonight: null,           // Pass 5: Sterling's Tonight Ledger {trap, bluff, firstCut, golden} — this show's facts, for his callbacks
      guest: null,             // Pass 7: tonight's guest (guestNameFor), or null
      guestLine: null,         // Pass 7: the audition line, drawn at show start
      report: null,            // Pass N1: the referee's report card, dealt with the ended broadcast / ended snapshot
      breakWind: null,         // Dynamics pass D2: {names, line} — this break's Second Wind grant, as this screen tells it
      phase: "connecting", lastRevealQid: null,
      bankedOnce: false, bigLeadDone: false,
      disp: [null, null, null, null], lastStand: null,
      backoff: 1000, tickInt: null, spinInt: null,
      restoring: false, welcomed: false, rejoin: !!plan
    };
    /* a saved plan for THIS room rebuilds a controlling host: the
       server's first snapshot then re-attaches the show in flight */
    if (plan && plan.code === code && plan.started && Array.isArray(plan.script) && plan.script.length) {
      OG.started = true;
      OG.script = plan.script;
      OG.idx = Math.min(Math.max(plan.idx | 0, 0), plan.script.length - 1);
      OG.curRound = plan.curRound | 0;
      OG.bankedOnce = !!plan.bankedOnce;
      OG.bigLeadDone = !!plan.bigLeadDone;
      OG.facts = factsFromSave(plan.facts);
      OG.lastStand = plan.lastStand || null;
      /* a saved plan mid-decider restores the decider with the
         script entries it dealt (they ride the script save below) */
      if (plan.decider && Array.isArray(plan.decider.eligible) && plan.decider.eligible.length >= 2) {
        OG.decider = {
          eligible: plan.decider.eligible.slice(),
          winner: (typeof plan.decider.winner === "number") ? plan.decider.winner : null,
          used: Array.isArray(plan.decider.used) ? plan.decider.used.slice() : []
        };
      }
      /* a saved plan from a series show restores its context
         (lightly shape-checked, like everything else in the plan);
         a plan written before Rematch Night has neither field */
      if (plan.seriesCtx && typeof plan.seriesCtx.key === "string" && Array.isArray(plan.seriesCtx.roster)) {
        OG.seriesCtx = {
          key: plan.seriesCtx.key,
          roster: plan.seriesCtx.roster
            .filter(function (r) { return r && typeof r.key === "string" && typeof r.name === "string"; })
            .map(function (r) { return { key: r.key, name: r.name }; })
        };
        OG.seriesLine = typeof plan.seriesLine === "string" ? plan.seriesLine : null;
      }
      /* The Golden Question (pass 4): the tease rides the plan
         beside the series line; a plan written before the Golden
         existed simply has no tease to re-present */
      OG.goldTease = typeof plan.goldTease === "string" ? plan.goldTease : null;
      /* the two-sitting script, restored as recorded — a plan
         written earlier holds a whole fifteen-question script
         (its tail flag reads dealt) */
      OG.guess = (plan.guess && typeof plan.guess === "object") ? plan.guess : null;
      OG.goldenSlot = validGoldenSlot(plan.goldenSlot) ? plan.goldenSlot : null;
      OG.tailBuilt = plan.tailBuilt != null ? !!plan.tailBuilt : true;
      /* Pass N2: the plan's rules bridge the moments before the
         room's first snapshot lands; the snapshot remains their
         authority and overwrites this on arrival. A plan written
         before the rules existed leaves the mirror to the room. */
      if (plan.rules) OG.rules = cleanRulesObj(plan.rules);
      OG.rulesLine = typeof plan.rulesLine === "string" ? plan.rulesLine : null;
      /* Dynamics pass D1: the pot rides the plan as a repaint
         bridge only — the room's first snapshot re-deals the true
         figure and overwrites this; a plan written before the pot
         existed restarts it empty */
      OG.pot = (typeof plan.pot === "number" && plan.pot > 0) ? Math.floor(plan.pot) : 0;
      OG.potWinners = Array.isArray(plan.potWinners) ? plan.potWinners.filter(function (n) { return Number.isInteger(n) && n >= 0 && n < 4; }) : null;
      OG.tonight = tonightFromSave(plan.tonight); /* Pass 5: the ledger restored from the plan; older plans carry none */
      OG.guest = typeof plan.guest === "string" ? plan.guest : null; /* Pass 7: the guest rides the plan; older plans carry none */
      OG.guestLine = typeof plan.guestLine === "string" ? plan.guestLine : null;
      /* Dynamics pass D2: the break's Second Wind telling rides
         the plan beside the tease; a plan written before Second
         Wind has none, and the room's snapshot can still supply
         the names (ogOnState) */
      OG.breakWind = (plan.breakWind && Array.isArray(plan.breakWind.names) && plan.breakWind.names.length)
        ? { names: plan.breakWind.names.slice(), line: typeof plan.breakWind.line === "string" ? plan.breakWind.line : null }
        : null;
      OG.restoring = true;
    }
    showScreen("scr-game");
    seatsVisible(true);
    setLight("open");
    $("roundLabel").textContent = "ONLINE ROOM";
    $("qCounter").textContent = "ROOM " + code;
    ogPill("CONNECTING…", true);
    stage('<div class="q-cat">OPENING THE ROOM</div><div class="round-title">One moment…</div><p class="round-text">Waking Sterling up and chalking the board.</p>');
    hostSay("open");
    OG.tickInt = setInterval(ogTick, 100);
    ogOpenSocket();
    WakeLock.sync(); /* hosting a room (lobby + show): stay awake */
    ogSaveHostShow();
  }
  function ogOpenSocket() {
    if (!OG || OG.dead) return;
    var ws;
    try { ws = new WebSocket(wsBase() + "/room/" + OG.code); } catch (e) { ogScheduleReconnect(); return; }
    OG.ws = ws;
    ws.onopen = function () { ogSend({ t: "hello", role: "host", hostToken: OG.hostToken }); };
    ws.onmessage = function (ev) { var m; try { m = JSON.parse(ev.data); } catch (e) { return; } ogOnMsg(m); };
    ws.onclose = function () { if (OG && !OG.dead) { ogPill("RECONNECTING…", true); ogScheduleReconnect(); } };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }
  function ogScheduleReconnect() {
    if (!OG || OG.dead) return;
    var d = OG.backoff; OG.backoff = Math.min(OG.backoff * 2, 8000);
    setTimeout(function () { if (OG && !OG.dead) ogOpenSocket(); }, d);
  }
  function ogTeardown() {
    if (!OG) return;
    ogClearHostSave(); /* leaving a room for good retires its saved host state */
    OG.dead = true;
    if (OG.tickInt) clearInterval(OG.tickInt);
    if (OG.spinInt) clearInterval(OG.spinInt);
    if (OG.ws) { try { OG.ws.close(); } catch (e) {} }
    OG = null;
    WakeLock.sync(); /* no room, no show: release the screen */
    ogPill(null);
    var gg = $("scr-game"); if (gg) gg.classList.remove("sealed");
    clock.running = false;
  }
  /* a restore that discovers its room is gone (or its token no
     longer fits) retires the saved host state and lands at the title
     with the news, instead of resyncing a ghost */
  function ogHostGone() {
    ogTeardown(); /* clears the saved host state */
    showScreen("scr-title");
    setMode("host");
    var st = $("hostStatus");
    if (st) { st.classList.add("err"); st.textContent = "That room has closed — the show that was in it is over. Open a new room when you're ready."; }
    paintHostPanel();
  }
  function ogOnMsg(m) {
    if (!OG) return;
    if (m.t === "welcome") { OG.backoff = 1000; OG.welcomed = true; OG.restoring = false; ogPill("ONLINE · ROOM " + OG.code, false); return; }
    if (m.t === "error") {
      if (OG.rejoin && !OG.welcomed) {
        if (m.msg === "Bad host token." || m.msg === "Room expired.") { ogHostGone(); return; }
        /* "Host already connected." on a rejoin means the previous
           socket is still draining server-side — close this one and let
           the reconnect backoff retry the hello; the save stays */
        if (m.msg === "Host already connected." && OG.ws) { try { OG.ws.close(); } catch (e) {} return; }
      }
      var ls = $("ogLobbyStatus");
      if (ls && OG.phase === "lobby") { ls.textContent = m.msg || ""; ls.classList.add("err"); }
      return;
    }
    if (m.t === "counts") {
      if (OG.phase === "answer") { var c = $("ogCount"); if (c) c.textContent = String(m.answersIn); OG._answersIn = m.answersIn || 0; }
      if (OG.phase === "bet") { OG._betsIn = m.betsIn || 0; ogPaintBets(m.betsIn); }
      paceCheckAllIn(); /* Pass #3: a full house starts its grace */
      return;
    }
    if (m.t === "cut") { ogOnCut(m); return; }
    if (m.t === "reveal") { ogOnReveal(m, false); return; }
    if (m.t === "ended") { ogOnEnded(m); return; }
    if (m.t === "state") { ogOnState(m.state); return; }
  }
  function ogEntryByQid(qid, snapQ) {
    if (OG.script) {
      for (var i = 0; i < OG.script.length; i++) if (OG.script[i].qid === qid) return OG.script[i];
    }
    if (snapQ) { // resync after a reconnect: rebuild the entry from the snapshot + bank
      var p = ogParseQid(qid);
      if (!p || !BANK[p.bankId]) return null;
      var q = BANK[p.bankId];
      var e = {
        seq: p.seq, round: snapQ.round, qInRound: 0, bank: q, kind: snapQ.kind, cat: snapQ.category,
        diff: q.diff || "medium", baseValue: snapQ.baseValue, multiplier: snapQ.multiplier, windowMs: snapQ.windowMs,
        qid: qid
      };
      if (snapQ.kind === "num") e.trueNum = snapQ.trueNum;
      else { var o = ogOptsFor(q, p.seed); e.answers = o.answers; e.correctIdx = snapQ.correctIdx != null ? snapQ.correctIdx : o.correctIdx; e.cutIndices = o.cutIndices; }
      return e;
    }
    return null;
  }
  function ogOnState(s) {
    if (!OG || !s) return;
    OG.snap = s;
    if (s.players) OG.players = s.players;
    /* Dynamics pass D1: the room's pot is the snapshot's fact —
       every state push re-deals it, so the vessel can never drift
       from the referee (a snapshot that predates the pot carries
       no field and leaves the mirror as it stands) */
    if (typeof s.pot === "number") OG.pot = s.pot;
    /* Pass N1: the report card rides only an ended snapshot — the
       mirror takes it when it is dealt and holds it for the finale
       this state is painting (a mid-show snapshot carries null
       and leaves the mirror alone) */
    if (s.report) OG.report = s.report;
    /* Pass N2: the room's rules are the snapshot's fact — every
       state push re-deals them, so this screen's lobby line,
       break card and calm manner can never drift from the
       referee's night (a snapshot that predates the rules
       carries no field and leaves the mirror as it stands) */
    if (s.rules) OG.rules = cleanRulesObj(s.rules);
    if (s.facts && typeof s.facts === "object") OG.roomFacts = s.facts; /* Pass 13: the host's snapshot carries the collected facts (host-only on the wire) */
    if (s.question) OG.offset = s.question.openedAt - Date.now();
    if (s.phase === "lobby") {
      if (!OG.started) {
        ogShowLobby();
        /* Pass 8: when every connected phone has said READY, the
           show starts itself — the big screen's START remains as
           the room's override, not its duty */
        var rdy = (s.players || []).filter(Boolean);
        if (rdy.length >= 1 && rdy.every(function (p) { return !p.connected || p.ready; }) && rdy.some(function (p) { return p.connected && p.ready; })) ogStartShow();
      }
      /* a restored host whose show never left the lobby room-side:
         re-present the round intro it was driving */
      else if (OG.phase === "connecting") ogIntro();
      else ogRenderSeats();
      return;
    }
    if (!OG.started && s.phase !== "lobby") {
      // rejoined a room whose show is already running, without the script:
      // this screen can watch the room but cannot drive it
      if (OG.phase !== "watching") {
        OG.phase = "watching";
        seatsVisible(true); ogRenderSeats();
        stage('<div class="q-cat">ROOM ' + esc(OG.code) + '</div><div class="round-title">This show is already running</div>' +
          '<p class="round-text">This screen rejoined mid-show. The script lived in the tab that started it, so this screen can only watch the scores — start a new room to run a new show.</p>' +
          '<button class="btn-gold" id="ogWatchLobby">BACK TO THE TITLE</button>');
        $("ogWatchLobby").addEventListener("click", function () { ogTeardown(); showScreen("scr-title"); });
      } else ogRenderSeats();
      return;
    }
    /* New programme pass 2: the room is resting between rounds.
       The server's phase is the ground truth — a host restored
       mid-break (its local phase still "connecting") repaints its
       card from its saved facts; a host already resting just
       refreshes its seats; a host that has already begun the next
       round locally ignores the lagging phase (the server clears
       it when the next question publishes). Handled — and returned
       from — before the script-position adoption below: the
       snapshot's question is still the finished round's last one,
       and adopting it would rewind the plan into that reveal. */
    if (s.phase === "intermission") {
      /* Dynamics pass D2: the room's record of the grant is the
         authority for the card's row. A host that predicted the
         grant at its own break already holds the same names; one
         restored into the break (or whose mirror lagged) learns
         them here — and if its card is already up without them,
         the card repaints so the row lands. The spoken line is
         not improvised here: it was drawn at the grant and rides
         the host save, or the recap stands alone. */
      if (s.intermission && Array.isArray(s.intermission.wind) && s.intermission.wind.length && !OG.breakWind) {
        var bwNames = s.intermission.wind.map(function (si) { return s.players && s.players[si] ? s.players[si].name : ""; }).filter(Boolean);
        if (bwNames.length) {
          OG.breakWind = { names: bwNames, line: null };
          if (OG.phase === "intermission") { ogPaintIntermission(s.intermission.nextRound || OG.curRound + 1); return; }
        }
      }
      if (OG.phase === "intermission") { ogRenderSeats(); }
      else if (OG.phase === "connecting") {
        var nr = (s.intermination && s.intermination.nextRound) || OG.curRound + 1;
        OG.phase = "intermission"; stagePhase("intermission");
        seatsVisible(false);
        $("roundLabel").textContent = { 2: "ROUND 2 · DOUBLE MONEY", 3: "ROUND 3 · THE BIG FINISH" }[nr] || "";
        $("qCounter").textContent = "THE INTERMISSION";
        ogPaintIntermission(nr);
      }
      return;
    }
    /* a restored host adopts the snapshot's position in its own
       script — the server's question is the ground truth */
    if (OG.script) {
      var snapQid = s.question ? s.question.qid : s.bet ? s.bet.qid : (s.phase === "reveal" && s.lastReveal ? s.lastReveal.qid : null);
      if (snapQid) for (var qi = 0; qi < OG.script.length; qi++) if (OG.script[qi].qid === snapQid) { OG.idx = qi; break; }
    }
    if (s.phase === "bet") {
      if (OG.phase !== "bet") { var be = ogEntryByQid(s.bet && s.bet.qid, null); if (be) ogBetWait(be); }
      else ogPaintBets(s.bet ? s.bet.betsIn : 0);
      ogRenderSeats();
    } else if (s.phase === "invent") {
      /* THE BLUFF, collecting: the big screen shows the prompt and
         the lie count while the room invents; the dealing is the
         host's button or the last lie's arrival */
      var ie2 = ogEntryByQid(s.question && s.question.qid, s.question);
      if (ie2) ogShowInvent(ie2, s.question);
      ogRenderSeats();
    } else if (s.phase === "answer") {
      if (OG.phase !== "answer" || !OG.cur || OG.cur.qid !== s.question.qid) {
        var ae = ogEntryByQid(s.question.qid, s.question);
        if (ae) ogShowQuestion(ae, s.question);
      } else {
        ogRenderSeats();
      }
    } else if (s.phase === "reveal") {
      if (OG.phase !== "reveal" && s.lastReveal) {
        /* a restored host lands mid-reveal with no current question —
           rebuild it from the script so the reveal can paint */
        if (OG.started && !OG.cur) OG.cur = ogEntryByQid(s.lastReveal.qid, null);
        if (OG.cur) ogOnReveal(s.lastReveal, true); else ogRenderSeats();
      }
      else ogRenderSeats();
    } else if (s.phase === "ended") {
      if (OG.phase !== "over") ogWinner();
    }
  }
  function ogShowLobby() {
    OG.phase = "lobby"; stagePhase("lobby");
    seatsVisible(true);
    ogRenderSeats();
    /* warm the predictable Sterling lines for the table as it stands;
       re-rendered on every join/leave, and the cache keys make a
       changed player set fetch only what is actually new */
    prefetchShowLines(ogJoined().map(function (p) { return p.name; }));
    var joined = ogJoined().length;
    /* Design pass 4: if the defending champion is among the seated,
       Sterling acknowledges the return — a line of its own under the
       greeting, never an edit of the greeting itself. Designer
       pass 5: a returning GROUP outranks the champion — when the
       room is the cast of the last recorded show, the line is
       the callback to that night instead */
    var champAck = ogMemoryAckLine() || ogChampAckLine();
    stage('<div class="q-cat">YOUR ROOM IS OPEN — PLAYERS JOIN WITH THIS CODE</div>' +
      '<div class="og-coderow"><div class="og-code">' + esc(OG.code) + "</div>" +
      '<div class="og-qr" id="ogQr"><svg class="wheel-emblem emblem-lobby" viewBox="0 0 120 120" aria-hidden="true"><use href="#emblem-sm"></use></svg><canvas id="ogQrCanvas" width="240" height="240" aria-label="QR code to join this room"></canvas><div class="og-qr-cap">SCAN TO JOIN</div></div>' +
      '<button class="btn-ghost og-copy" id="ogCopy">COPY CODE</button></div>' +
      '<p class="round-text">' + (joined
        ? joined + (joined === 1 ? " player is" : " players are") + " in. Sterling is warming up the room."
        : "Waiting for players — they open the game on their phones, tap JOIN A ROOM, and type the code.") + "</p>" +
      (champAck ? '<p class="champ-return" id="ogChampReturn">' + esc(champAck) + "</p>" : "") +
      /* Pass N2: the night's rules are named in the lobby, where
         the room gathers — only the ones in force, and nothing
         at all under the plain game */
      (rulesActive(OG.rules) ? '<p class="round-text og-rules-line">HOUSE RULES — ' + esc(rulesCapsText(OG.rules)) + "</p>" : "") +
      (ogLobbyNote ? '<p class="round-text og-lobby-note" id="ogLobbyNote">' + esc(ogLobbyNote) + "</p>" : "") +
      /* Pass 13: the pocket fills in the lobby — the host sees
         how many facts Sterling holds, never whose or what
         (the plant is a surprise on this screen too, until
         Round 2 deals it) */
      (Object.keys(OG.roomFacts || {}).length ? '<p class="round-text og-lobby-note">FACTS IN STERLING&rsquo;S POCKET — ' + Object.keys(OG.roomFacts).length + " · DEALT THROUGH THE NIGHT, ONE A ROUND</p>" : "") +
      /* Surfacing pass (2026-11-13): the room's one piece of
         machinery worth naming, said plainly where the room
         gathers — the room is server-held, so a dropped phone
         rejoins by code and reclaims its seat. Always printed;
         it is a fact about the room, not a state of it. */
      '<p class="og-room-note">This room is kept on the show\u2019s server, not on this screen \u2014 a phone that drops out rejoins with the code and takes its seat back.</p>' +
      '<button class="btn-gold" id="ogStart"' + (joined >= 1 ? "" : " disabled") + ">START THE SHOW</button>" +
      '<div class="og-statusline" id="ogLobbyStatus"></div>');
    var b = $("ogStart"); if (b) b.addEventListener("click", ogStartShow);
    var lst = $("ogLobbyStatus");
    if (lst) {
      var connP = OG.players.filter(function (p) { return p && p.connected; });
      var rdyN = connP.filter(function (p) { return p.ready; }).length;
      lst.textContent = joined >= 1
        ? (connP.length && rdyN === connP.length ? "Every phone is ready — Sterling starts the show." : "READY " + rdyN + " / " + connP.length + " — Sterling starts it when every phone is ready.")
        : "";
    }
    ogPaintQr();
    var bc = $("ogCopy");
    if (bc) bc.addEventListener("click", function () {
      function copied() {
        bc.textContent = "COPIED ✓";
        setTimeout(function () { if (bc.isConnected) bc.textContent = "COPY CODE"; }, 1600);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(OG.code).then(copied, function () { ogCopyFallback(bc, copied); });
      } else ogCopyFallback(bc, copied);
    });
  }
  /* the join deep link: this page's own directory + ?room=<CODE>,
     derived from the live URL so it works on any host with no
     hardcoded environment; the join side reads ?room= at boot */
  function ogJoinUrl() {
    var base = location.href.split(/[?#]/)[0].replace(/[^/]+\.html?$/i, "");
    if (base.charAt(base.length - 1) !== "/") base += "/";
    return base + "?room=" + OG.code;
  }
  /* draw the lobby QR with the vendored offline generator (qr.js);
     if the library somehow failed to load, the plate hides itself
     and the big code + COPY CODE still carry the lobby */
  function ogPaintQr() {
    var plate = $("ogQr"), cv = $("ogQrCanvas");
    if (!plate || !cv) return;
    var url = ogJoinUrl();
    plate.setAttribute("data-payload", url);
    if (typeof qrcode !== "function") { plate.style.display = "none"; return; }
    try {
      var qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      var n = qr.getModuleCount(), quiet = 4, total = n + quiet * 2;
      var px = cv.width, cell = px / total;
      var ctx = cv.getContext("2d");
      ctx.fillStyle = "#FFF6E8";
      ctx.fillRect(0, 0, px, px);
      ctx.fillStyle = "#0D1B33";
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, Math.ceil(cell), Math.ceil(cell));
      }
    } catch (e) { plate.style.display = "none"; }
  }
  /* clipboard fallback for browsers without the async API */
  function ogCopyFallback(btn, done) {
    try {
      var ta = document.createElement("textarea");
      ta.value = OG.code;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) { done(); return; }
    } catch (e) {}
    btn.textContent = "CODE: " + OG.code;
    setTimeout(function () { if (btn.isConnected) btn.textContent = "COPY CODE"; }, 1600);
  }
  function ogRenderSeats() {
    if (!OG) return;
    var top = $("seatsTop"), bot = $("seatsBottom");
    top.innerHTML = ""; bot.innerHTML = "";
    var best = -1;
    OG.players.forEach(function (p) { if (p && p.score > best) best = p.score; });
    OG.players.forEach(function (p, i) {
      if (!p) return;
      var shown = money(Math.round(OG.disp[i] != null ? OG.disp[i] : p.score));
      /* Pass N2: the desk tag reads the snapshot's count — two
         in hand says ×2, exactly as the table's tag does */
      var cutN2 = snapCutN(p);
      var tags = [cutN2 >= 2 ? "CUT TWO ×2" : cutN2 > 0 ? "CUT TWO" : "CUT SPENT"];
      if (!p.connected) tags.push("AWAY");
      /* Hot Streaks: the same segment as the table's desk tag, read
         straight off the snapshot's per-player streak */
      var oseg = streakSegHTML(p.streak || 0);
      if (oseg) tags.push(oseg);
      var s = el('<div class="seat pod' + i + (p.connected ? "" : " away") + threatClass(p.streak || 0) + '" data-seat="' + i + '">' +
        '<div class="seat-ava">' + medallionSVG(p.name, i) + "</div>" +
        '<div class="desk"><span class="seat-name">' + esc(p.name) + (OG.guest && p.name === OG.guest ? ' <span class="guest-tag">GUEST</span>' : '') + '</span>' +
        '<span class="seat-status"></span>' +
        '<span class="seat-score">' + shown + '</span>' +
        '<span class="tag">' + tags.join(" · ") + "</span>" + fortuneHTML() + "</div></div>");
      if (p.score === best && best > 0) s.classList.add("lead");
      /* the Decider steps its spectators back on the big screen too */
      if (OG.cur && OG.cur.decider && OG.decider && OG.decider.winner == null && (OG.cur.eligible || []).indexOf(i) < 0) s.classList.add("spectator");
      if (OG.phase === "reveal" && ogFx && ogFx.qid === OG.lastRevealQid) decorateSeat(s, ogFx.seats[i]);
      bot.appendChild(s);
      /* Visual stage 4: same rule as the table seats — a rebuild
         paints the displayed pile, ogTick keeps growing it */
      paintFortune(s, ogFortuneDisp[i] != null ? ogFortuneDisp[i] : p.score,
        Math.max.apply(null, OG.players.map(function (x, j) { return x ? (ogFortuneDisp[j] != null ? ogFortuneDisp[j] : x.score) : 0; })),
        p.score === best && best > 0);
    });
    /* Light & stage pass (2026-11-12): the lobby's empty chairs.
       In the lobby the row shows the table as it will be — every
       unfilled slot up to the room's four keeps a chair: the setup
       screen's own grammar for an unfilled seat (a ringed ? over
       an unclaimed desk), here named an open seat, waiting. Inert
       by construction: no data-seat, no name in any list, gone
       the moment the show leaves the lobby. */
    if (OG.phase === "lobby") {
      var seated = 0;
      OG.players.forEach(function (p) { if (p) seated++; });
      for (var gi = seated; gi < 4; gi++) {
        bot.appendChild(el('<div class="seat ghost-seat" aria-hidden="true">' +
          '<div class="seat-ava"><div class="ghost-q">?</div></div>' +
          '<div class="desk"><span class="seat-name">AN OPEN SEAT</span>' +
          '<span class="seat-score">&nbsp;</span>' +
          '<span class="tag">WAITING FOR A PLAYER</span></div></div>'));
      }
    }
    fitDeskText(bot);
    updateLaurel("og");
    fitStage();
  }
  function ogTick() {
    if (!OG) return;
    var rvHold = revealBeatOne(); /* Pass #2 staging: the online desks hold through the answer beat too */
    if (!rvHold) OG.players.forEach(function (p, i) {
      if (!p) return;
      if (OG.disp[i] == null) OG.disp[i] = p.score;
      var diff = p.score - OG.disp[i];
      if (diff !== 0) {
        OG.disp[i] += diff * 0.35;
        if (Math.abs(p.score - OG.disp[i]) < 1) OG.disp[i] = p.score;
        var seat = document.querySelector('.seat[data-seat="' + i + '"]');
        if (seat) {
          seat.classList.toggle("tick-up", diff > 0.5);
          var sc = seat.querySelector(".seat-score");
          if (sc) sc.textContent = money(Math.round(OG.disp[i]));
        }
      }
    });
    /* Visual stage 4: the piles chase snapshot scores on this same
       100ms tick, a touch slower than the digits — a reveal's growth
       lands with its coin flight, and any snapshot that changes a
       score (a bet settling, a rejoin) grows the desk to match */
    var ogDispLead = 0, ogRealLead = 0;
    OG.players.forEach(function (p, i) {
      if (!p) return;
      var dv = ogFortuneDisp[i] != null ? ogFortuneDisp[i] : p.score;
      if (dv > ogDispLead) ogDispLead = dv;
      if (p.score > ogRealLead) ogRealLead = p.score;
    });
    if (!rvHold) OG.players.forEach(function (p, i) {
      if (!p) return;
      if (ogFortuneDisp[i] == null) ogFortuneDisp[i] = p.score;
      var fd = p.score - ogFortuneDisp[i];
      if (fd !== 0) {
        ogFortuneDisp[i] += fd * 0.22;
        if (Math.abs(p.score - ogFortuneDisp[i]) < 2) ogFortuneDisp[i] = p.score;
      }
      paintFortune(document.querySelector('.seat[data-seat="' + i + '"]'),
        ogFortuneDisp[i], ogDispLead, p.score > 0 && p.score >= ogRealLead);
    });
    if (OG.phase === "answer" && OG.snap && OG.snap.question) {
      var q = OG.snap.question;
      var rem = q.deadline - (Date.now() + OG.offset);
      if (rem < 0) rem = 0;
      clock.left = rem / 1000;
      drawClock();
      var vEl = $("qValue");
      if (vEl && OG.cur && !q.betted) {
        var frac = Math.min(Math.max((q.windowMs - rem) / q.windowMs, 0), 1);
        /* The Golden Question (pass 4): the tick keeps the
           question print's mask — a golden entry drains its own
           un-doubled figures on the room's halved window, so the
           shared screen never prices the double early */
        var v = GH_RULES.melt(OG.cur.golden ? OG.cur.baseValue : (q.baseValue != null ? q.baseValue : OG.cur.baseValue), OG.cur.golden ? OG.cur.multiplier : (q.multiplier != null ? q.multiplier : OG.cur.multiplier), frac);
        var txt = money(v);
        if (vEl.textContent !== txt) {
          vEl.textContent = txt;
          var wrap = vEl.closest ? vEl.closest(".q-value") : vEl.parentElement;
          if (wrap) wrap.classList.toggle("low", frac > 0.75);
        }
        /* G1: the vessel melts on the very window fraction this tick
           just drained the numeral by — one clock, two readings */
        meltPaint(1 - 0.5 * frac, !!OG.meltDbl);
        /* V3: the host card's gilt thins on the same fraction, in
           the same gated beat (answer phase, un-betted) */
        giltPaint(1 - 0.5 * frac);
      } else if (vEl && OG.cur && q.betted) {
        /* V3: a betted host card has no numeral to drain and no
           vessel, but its gilt still thins on the window */
        var bFrac = Math.min(Math.max((q.windowMs - rem) / q.windowMs, 0), 1);
        giltPaint(1 - 0.5 * bFrac);
      }
      /* G7: the host's rim drinks from the same window — rem/windowMs
         is the remaining share the light contracts by; fed on every
         answer tick (betted or not: the window closes either way) and
         left to go stale the moment the phase turns */
      rimFeed(q.windowMs ? rem / q.windowMs : 1);
      if (rem <= 0) clock.running = false;
    }
  }
  function ogStartShow() {
    if (!OG || OG.started || ogJoined().length < 1) return;
    ogBeginShow();
  }
  /* a rematch's cast override: ogRematch deals its show to the
     players still present, so it names that cast here and
     ogBeginShow's capture honours it for that one show (the
     ONE LEFT settlement — see the series header) */
  var ogCastOverride = null;
  /* the show-start core, shared by the lobby's START THE SHOW and
     the finale's REMATCH (Programme pass 4): a fresh script under
     the ramp, every per-show field reset, and the night's series
     context captured from the seats the show is dealt to — the
     cast the show will count for (a rematch narrows its cast to
     the players still present, via ogCastOverride). On a series show the
     standard greeting stands down: Sterling's framing of the
     night is spoken at the Round 1 intro instead (ogIntro), where
     the room reads before the first question */
  function ogBeginShow() {
    OG.started = true;
    $("scr-game").classList.remove("sealed");
    resetLineBags();
    /* Pass 7: tonight's guest is named BEFORE the script is
       built — the head plant must know whose fact to reserve
       for Round 2's showcase */
    OG.guest = guestNameFor(ogJoined().map(function (p) { return p.name; }));
    OG.guestLine = OG.guest ? authoredLine("audition", { name: OG.guest }) : null;
    OG.script = ogBuildScript();
    /* The Golden Question (pass 4): ogBuildScript has already
       marked the show's one golden entry (a rematch deals a FRESH
       pick, because the script is rebuilt here); the tease line is
       drawn with the show and spoken at the first spin's bumper
       beat (ogSpinThenPublish), where the Round 1 line is set */
    OG.goldTease = authoredLine("goldtease");
    /* Pass N2: Sterling's naming of the room's rules is drawn
       with the tease and spoken at the same beat — the rules
       themselves are the room's, read from its record, so a
       rematch (which keeps them) names the same night again */
    OG.rulesLine = rulesActive(OG.rules) ? authoredLine("rules", { rules: rulesProseText(OG.rules) }) : null;
    OG.idx = 0; OG.curRound = 0;
    OG.cur = null; OG.decider = null;
    OG.pot = 0; /* Dynamics pass D1: a fresh show's pot is empty — the room resets its own on new_show; this mirror follows */
    OG.potWinners = null; /* Pass 4: a fresh show has no claimants yet */
    OG.tonight = null; /* Pass 5: a fresh show's ledger is unwritten */
    OG.report = null; /* Pass N1: a fresh show's card is unwritten until its own finale deals it */
    OG.tailBuilt = false; /* the dealt tail belongs to the last show */
    OG.facts = freshFacts();
    OG.lastRevealQid = null;
    OG.bankedOnce = false; OG.bigLeadDone = false;
    ogFx = null; ogQdSeat = -1; ogQdBonus = 0; ogStreakMoment = null; ogRevealGolden = false; ogBluffMoment = null; ogTrapMoment = null;
    OG.disp = [null, null, null, null];
    ogFortuneDisp = [];
    OG.lastStand = { scores: [0, 0, 0, 0], ranks: {} };
    ogLobbyNote = null;
    OG.seriesCtx = seriesCtxFor(ogCastOverride || OG.players.filter(function (p) { return !!p; }).map(function (p) { return p.name; }));
    ogCastOverride = null;
    OG.seriesLine = composeSeriesOpening(liveSeriesFor(OG.seriesCtx), OG.seriesCtx);
    Snd.ensure(); Snd.play("theme");
    if (!OG.seriesLine && !OG.guestLine) sayLive("greeting", { names: ogJoined().map(function (p) { return p.name; }) }, authoredLine("open"),
      { window: 2500, guard: function () { return !!OG && OG.phase === "intro"; } });
    /* tonight's special: fetched once per show; if it lands before
       Round 1 reaches its third question, it takes that slot in the
       script (the phones only ever see its qid at publish time) */
    var ogRef = OG;
    if (LIVE_OK) fetchJSON(NIGHTLY_URL + "/tonight", null, 2500).then(function (j) {
      if (!ogRef || OG !== ogRef || ogRef.dead || !validServed(j)) return;
      if (!ogRef.script || ogRef.idx > 2) return;
      var slot = ogRef.script[2];
      if (!slot || slot.round !== 1 || slot.qInRound !== 2 || slot.special) return;
      ogRef.script[2] = ogSpecialEntry(j, (Math.random() * 2147483646 + 1) | 0);
      /* The Golden Question (pass 4): the pick names the SEAT, not
         the entry — if the special takes the golden seat, the gold
         moves with the seat onto the special's entry */
      if (slot.golden) ogRef.script[2].golden = true;
      ogSaveHostShow(); /* the plan changed — the saved copy follows */
    });
    ogIntro();
    ogSaveHostShow();
  }
  function ogStandingsHTML() {
    var idxs = [];
    OG.players.forEach(function (p, i) { if (p) idxs.push(i); });
    var order = idxs.slice().sort(function (a, b) { return OG.players[b].score - OG.players[a].score; });
    var ranks = {}; order.forEach(function (pi, pos) { ranks[pi] = pos; });
    var prev = OG.lastStand || { scores: [0, 0, 0, 0], ranks: {} };
    var disp = order.slice();
    if (disp.length > 1) { var t = disp[0]; disp[0] = disp[1]; disp[1] = t; }
    var pods = disp.map(function (pi) {
      var p = OG.players[pi], pos = ranks[pi];
      var chips = "";
      var gain = p.score - (prev.scores[pi] || 0);
      var rd = (prev.ranks[pi] != null ? prev.ranks[pi] : pos) - pos;
      if (gain > 0) chips += '<span class="gain-chip">' + mplus(gain) + "</span>";
      if (rd > 0) chips += '<span class="delta up">▲ ' + rd + "</span>";
      else if (rd < 0) chips += '<span class="delta down">▼ ' + (-rd) + "</span>";
      var badgeCls = pos === 0 ? "gold" : pos === 1 ? "silver" : pos === 2 ? "bronze" : "plain";
      return '<div class="podium pod' + pi + " big rank" + (pos + 1) + (pos === 0 ? " lit" : "") + '">' +
        '<span class="rank-badge ' + badgeCls + '">' + (pos + 1) + "</span>" + (pos === 0 ? laurelBadge() : "") + chips +
        medallionSVG(p.name, pi) +
        '<div class="desk"><div class="pname">' + esc(p.name) + '</div><div class="pmoney">' + flapSpan("stand" + pi, money(p.score)) + "</div></div></div>";
    }).join("");
    var line = order.length < 2
      ? "The race is young. The kitchen is everybody's tonight."
      : esc(OG.players[order[0]].name) + " is cooking. " + esc(OG.players[order[order.length - 1]].name) + " — the kitchen is still open.";
    OG.lastStand = { scores: OG.players.map(function (p) { return p ? p.score : 0; }), ranks: ranks };
    return '<div class="race-wrap"><div class="race-stage">' +
      '<div class="race-sterling"><div class="bubble bubble-stand">' + line + "</div>" + sterlingSVG("smirk") + "</div>" +
      '<div class="race-podiums">' +
      '<svg class="swap-arrows" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M28,34 Q40,4 54,10" fill="none" stroke="#35D461" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="3 2.6" opacity=".55"/>' +
      '<path d="M54,10 l-4.4,.4 M54,10 l-1.2,4.2" stroke="#35D461" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>' +
      '<path d="M58,8 Q70,32 82,28" fill="none" stroke="#FF6B5E" stroke-width="1.1" stroke-linecap="round" stroke-dasharray="3 2.6" opacity=".45"/></svg>' +
      pods + "</div></div></div>";
  }
  function ogIntro() {
    setPlot("house"); /* Graphics Pass 2: intros play at house light */
    curtainEnsureClosed(); /* Graphics Pass 1: the intro card hangs on the closed curtain */
    /* Designer pass 6: a Round 2 or 3 intro needs its entry —
       if the tail has somehow not been dealt (a plan restored
       around the vote), deal it now under whatever era stands */
    if (!OG.script[OG.idx] && OG.idx < R1_COUNT + R2_COUNT + R3_COUNT) ogBuildTail();
    var e = OG.script[OG.idx]; if (!e) return;
    OG.curRound = e.round;
    setCam(e.round); /* Graphics Pass 3: the push happens at the round intro */
    OG.phase = "intro"; stagePhase("intro");
    setLight(e.round === 1 ? "open" : e.round === 2 ? "hot" : "vault");
    seatsVisible(false);
    $("roundLabel").textContent = { 1: "ROUND 1 · THE WARM-UP", 2: "ROUND 2 · DOUBLE MONEY", 3: "ROUND 3 · THE BIG FINISH" }[e.round];
    $("qCounter").textContent = "QUESTION " + e.seq + " OF 15";
    var titles = { 1: "THE WARM-UP", 2: "DOUBLE MONEY", 3: "THE BIG FINISH" };
    var texts = {
      1: "Six questions, and everybody answers every one — on your own phones this time. Sterling spins the category. Easy pays $100, medium $200, hard $300, and the value drains while the room thinks. When the window closes, every correct phone banks the money. And on every multiple-choice question, the first correct answer in also pockets a quick-draw bonus — $50 in this round, and it grows with the night: $100 in Round 2, $150 in the Big Finish — be quick AND right. Three correct in a row starts a streak — Sterling keeps count out loud, and the room keeps score of who's running. Closest-number questions: type your number — the nearest takes it. And every phone holds a Cut Two for the show — hold it on a question to peek at two wrong answers, tap to strike them from your screen alone.",
      2: (OG.rules && OG.rules.secondCut)
        ? "Same game, double money — $200, $400, $600. Your lifelines are live: each of you holds TWO Cut Two tokens for the whole show. Call one from your phone before the window closes and two wrong answers vanish — from your phone only; every other screen still sees four. And the round closes with the Headline Question — double money again, half the time on the clock."
        : "Same game, double money — $200, $400, $600. Your one lifeline is live: each of you holds a single Cut Two for the whole show. Call it from your phone before the window closes and two wrong answers vanish — from your phone only; every other screen still sees four. And the round closes with the Headline Question — double money again, half the time on the clock.",
      3: "Three questions. Before each one, bet on yourself from your phone — a chip is $100, and the bet stays secret until the reveal. Chasing the leader? That's the Long Shot: the further behind you are, the more chips you may ride — up to five. Get it right and the bet pays in full. Get it wrong and the bet costs you — half your stake, all of it on the last question, and $300 more for a wrong answer there. And the pot — everything the table has missed all night — rides on that last question: bank it and you split the brass; if it beats the whole table, the house keeps it."
    };
    stage('<div class="bumper"><div class="round-kicker">ROUND ' + e.round + "</div>" +
      '<div class="round-title">' + titles[e.round] + "</div>" +
      '<p class="round-text">' + texts[e.round] + "</p>" +
      (e.round > 1 ? ogStandingsHTML() : "") +
      '<button class="btn-gold" id="ogRoundGo">' + (e.round === 1 ? "START THE WARM-UP" : e.round === 2 ? "DOUBLE IT" : "TO THE BIG FINISH") + "</button></div>");
    /* Round 1 does NOT set its bumper line here: the greeting owns
       the bubble for this screen (setting the bumper line in the same
       tick as ogStartShow's greeting was the same-tick overwrite that
       killed every live greeting). The Round-1 bumper line is set
       when the first question's spin begins, in ogSpinThenPublish.
       Rematch Night's exception: on a series show the greeting
       stood down in ogBeginShow precisely so this framing could
       own the bubble — no race, because nothing else was said. */
    if (e.round === 1 && OG.seriesLine) hostSayText(OG.guestLine ? OG.seriesLine + " " + OG.guestLine : OG.seriesLine);
    /* Pass 7: with no series line, the audition owns the
       Round 1 bubble outright (the live greeting stood down
       in ogBeginShow) — the open line, then the presentation */
    else if (e.round === 1 && OG.guestLine) hostSayText(authoredLine("open") + " " + OG.guestLine);
    else if (e.round !== 1) hostQuiet(); /* Shrink Pass 2: Rounds 2–3 open quiet online too — the card teaches the round */
    $("ogRoundGo").addEventListener("click", ogServe);
    autoGo("ogRoundGo", "ogintro:" + e.round, (paceCfg() ? paceCfg().reveal : 6000) + 4000, function () { return !!OG && OG.phase === "intro"; });
    ogSaveHostShow(); /* curRound moved with this intro — the save follows */
  }
  /* ================= New programme pass 1 — the Decider (online) =================
     The online mirror of the table's decider. When the fifteenth
     reveal leaves the room dead level at the top, ogAdvance does
     not finish: the host draws ONE extra closest-number question
     (unused, Deep Cut first on the pass-5 ladder) and appends it
     to its own script as a flagged entry — so the host save, the
     snapshot resync and the qid machinery all treat it as an
     ordinary script entry. It publishes through ogPublish with
     decider + eligible attached; the ROOM referees it (server:
     non-eligible answers rejected, no money moves, the reveal
     names deciderWinner). This screen only presents it and routes
     on the verdict: winner → the finale crowns them; still level
     → another is dealt. OG.decider rides the host save. */
  function ogTopTied() {
    var idxs = [];
    OG.players.forEach(function (p, i) { if (p) idxs.push(i); });
    if (idxs.length < 2) return idxs;
    var best = Math.max.apply(null, idxs.map(function (i) { return OG.players[i].score; }));
    return idxs.filter(function (i) { return OG.players[i].score === best; });
  }
  function ogDeciderEntryFor(q) {
    OG.decider.used.push(q.id);
    var seed = (Math.random() * 2147483646 + 1) | 0;
    var seq = OG.script.length + 1;
    return {
      seq: seq, round: 3, qInRound: 2 + OG.decider.used.length, bank: q, kind: "num",
      cat: q.cat, diff: q.diff || "medium",
      baseValue: BASE_VALUES[q.diff || "medium"], multiplier: 1, windowMs: NUM_TIME * 1000,
      trueNum: Number(q.num),
      qid: "q" + seq + "." + q.id + "." + seed.toString(36),
      decider: true, eligible: OG.decider.eligible.slice()
    };
  }
  function ogDrawDeciderEntry() {
    var used = {};
    (OG.script || []).forEach(function (e) { if (e.bank && e.bank.id != null) used[e.bank.id] = 1; });
    (OG.decider.used || []).forEach(function (id) { used[id] = 1; });
    var order = BAND_ORDER[3]; /* Deep Cut first, then the nearest band down */
    for (var oi = 0; oi < order.length; oi++) {
      var cand = BANK.filter(function (q) { return q.kind === "num" && q.d === order[oi] && !used[q.id]; });
      if (!cand.length) continue;
      return ogDeciderEntryFor(pick(stalestOf(cand.map(function (q) { return q.id; })).map(function (id) { return BANK[id]; })));
    }
    /* the unused pool is dry (24 num in the bank, at most three
       spent by the script's pinned slots) — re-deal a num the show
       used but the decider hasn't, rather than stall the room */
    var again = BANK.filter(function (q) { return q.kind === "num" && (OG.decider.used || []).indexOf(q.id) < 0; });
    return again.length ? ogDeciderEntryFor(pick(again)) : null;
  }
  function ogStartDecider(tied) {
    OG.decider = { eligible: tied.slice(), winner: null, used: [] };
    ogDealAnotherDecider();
  }
  function ogDealAnotherDecider() {
    var e = ogDrawDeciderEntry();
    if (!e) { ogFinish(); return; } /* no number question exists — unreachable with this bank */
    OG.script.push(e);
    OG.idx = OG.script.length - 1;
    ogSaveHostShow(); /* the plan grew — the saved copy follows */
    ogServe();
  }
  function ogServe() {
    if (!OG || !OG.script) return;
    var e = OG.script[OG.idx];
    if (!e) { ogFinish(); return; }
    OG.cur = e;
    seatsVisible(true);
    if (e.decider) {
      /* the Decider skips the spin and the bet phase both: banner,
         names, one question — published straight onto the stage */
      $("roundLabel").textContent = "★ THE DECIDER";
      $("qCounter").textContent = "WINNER TAKES THE CROWN";
      ogPublish(e);
      return;
    }
    $("qCounter").textContent = "QUESTION " + e.seq + " OF 15";
    if (e.round === 3) { ogSend({ t: "bet_phase", qid: e.qid }); ogBetWait(e); }
    else ogSpinThenPublish(e);
  }
  function ogBetWait(e) {
    OG.phase = "bet"; OG.cur = e; stagePhase("bet");
    seatsVisible(true); ogRenderSeats();
    stage('<div class="round-kicker">THE BIG FINISH · QUESTION ' + (e.qInRound + 1) + " OF 3</div>" +
      '<div class="round-title">BET TIME</div>' +
      '<p class="round-text">Bets are being placed on phones, secret until the reveal — a chip is $100; right pays the bet, and a miss costs half the stake — on the last question, all of it and $300 more. Chasing the leader? The further behind you are, the more chips you may ride — up to five.</p>' +
      '<div><span class="og-count">BETS IN&nbsp;<b id="ogBetsIn">0</b> / ' + ogJoined().length + "</span></div>" +
      '<div style="margin-top:14px"><button class="btn-gold" id="ogBetsGo">BETS ARE IN — SPIN THE CATEGORY</button></div>');
    hostQuiet(); /* Shrink Pass 2: the bets are the content — no generic invitation */
    $("ogBetsGo").addEventListener("click", function () { ogSpinThenPublish(e); });
    if (OG.snap && OG.snap.bet) ogPaintBets(OG.snap.bet.betsIn);
    OG._betsIn = (OG.snap && OG.snap.bet) ? (OG.snap.bet.betsIn || 0) : 0;
    paceCheckAllIn(); /* Pass #3: a bet window painted already-full starts its grace */
    /* Pass 8: the online felt's second breath — the count is
       the only fact the host holds, so the count is what it
       reads, as it stands when it fires */
    var pulseOgBet = e;
    pulseArm(6500,
      function () { return !!OG && OG.phase === "bet" && OG.cur === pulseOgBet; },
      function () { return pulseBetsIn(OG._betsIn || 0, ogJoined().length); });
  }
  function ogPaintBets(n) { var b = $("ogBetsIn"); if (b) b.textContent = String(n || 0); }
  function ogSpinThenPublish(e) {
    OG.phase = "spin"; stagePhase("spin");
    seatsVisible(true); ogRenderSeats();
    var spinHeadline = isHeadline(e.round, e.qInRound);
    stage('<div class="q-cat">STERLING SPINS THE CATEGORIES</div>' +
      (spinHeadline ? '<div class="hl-slot"><span class="headline-banner inflow">★ THE HEADLINE QUESTION ★</span></div>' : "") +
      wheelFrameHTML(e.cat) +
      '<p class="round-text">Where it stops, nobody knows. Sterling knows. Sterling always knows.</p>');
    if (e.special && e.intro) $("hostLine").textContent = e.intro;
    else if (spinHeadline) { e.headlineSaid = true; hostSay("headline", { cat: e.cat }); }
    else if (e.round === 1 && e.qInRound === 0) {
      hostQuiet();   // Shrink Pass 2: the Round-1 bumper is quiet online too — the appends below (the Golden tease, the rules) still ride the bubble
      /* The Golden Question (pass 4): the tease rides that same
         beat — the host's Round 1 intro moment — appended to the
         bumper line, exactly as the table appends it at
         roundIntro. Drawn once at the show's start (ogBeginShow)
         and carried in the saved plan, never re-drawn */
      if (OG.goldTease) { var hTease2 = $("hostLine"); if (hTease2) hTease2.textContent += " " + OG.goldTease; }
      /* Pass N2: the rules are named at the same beat, after the
         tease — the table appends them at its Round 1 intro */
      if (OG.rulesLine) { var hRules2 = $("hostLine"); if (hRules2) hRules2.textContent += " " + OG.rulesLine; }
    }
    else hostQuiet(); /* Shrink Pass 1: the wheel needs no patter */
    Snd.play("spin");
    stClass("st-glance", 1600);
    clearInterval(OG.spinInt);
    runWheel(e.cat,
      function () { return !!OG && OG.phase === "spin"; },
      function (id) { OG.spinInt = id; },
      function () { ogPublish(e); });
  }
  function ogPublish(e) {
    OG.phase = "publishing";
    var msg = {
      t: "publish_question", qid: e.qid, round: e.round, kind: e.kind, category: e.cat,
      deadlineMs: e.windowMs, baseValue: e.baseValue, multiplier: e.multiplier
    };
    if (e.kind === "num") msg.trueNum = e.trueNum;
    else if (e.kind === "bluff") { msg.bluffTruth = e.bank.a; msg.decoys = (e.bank.decoys || []).slice(); }
    else { msg.correctIdx = e.correctIdx; msg.answersCount = 4; msg.cutIndices = e.cutIndices; }
    /* Pass 13: a planted question publishes its face with it —
       the texts are in no bank, so the room carries them on
       the record for the pads (public; the secret stays the
       correctIdx alone, as always) */
    if (e.roomq) { msg.roomText = e.bank.q; msg.roomAnswers = e.answers.slice(); }
    /* Show the Band (pass 3): the dealt entry's difficulty band
       rides the publish — public information by design; the room
       validates it to 1|2|3 and deals it back in the snapshot */
    if (e.dealtBand != null) msg.band = e.dealtBand; /* Research pass 1: the band it was dealt as, calibration and all */
    else if (e.bank && e.bank.d) msg.band = e.bank.d;
    /* The Golden Question (pass 4): the secret pick rides THIS
       publish as a hidden field — the room folds the double into
       the record, keeps the flag off every snapshot (the host's
       included), and names it back only inside the reveal. A
       room too old to know the field ignores it, and the
       question simply settles plain there */
    if (e.golden) msg.golden = true;
    /* the Decider rides the ordinary publish — the server validates
       the flag and the eligible list like any other field */
    if (e.decider) { msg.decider = true; msg.eligible = (e.eligible || []).slice(); }
    ogSend(msg);
  }
  /* G1: the melt's live multiplier for the host card, read off the
     snapshot's own window — the same figures ogTick drains by, so a
     resync repaint is born at the level the room's clock has reached */
  function ogMeltMult(q) {
    if (!q || !q.windowMs || q.deadline == null) return 1;
    var rem = q.deadline - (Date.now() + OG.offset);
    if (rem < 0) rem = 0;
    var frac = Math.min(1, Math.max(0, (q.windowMs - rem) / q.windowMs));
    return 1 - 0.5 * frac;
  }
  /* G2: the host's stakes context, from state this screen already
     holds — the seats' public scores, and the award exactly as
     this card prints it: the snapshot's effective figures for an
     ordinary question, the plan entry's own un-doubled figures
     for a golden one (the mask, exactly as the value line above
     keeps it). The Big Finish's remaining money is counted at
     each seat's Long Shot cap, derived from the same public
     scores by the one shared cap function */
  function ogStakeCtx(e, q) {
    var scores = OG.players.map(function (p) { return p ? p.score : null; });
    if (e.round === 3) {
      var left = R3_COUNT - (e.qInRound || 0);
      var san = OG.players.map(function (p) { return p ? { score: p.score } : { score: 0 }; });
      return { scores: scores, round: 3, bigFinish: true, decider: !!e.decider,
        remaining: OG.players.map(function (p, i) { return p ? left * longShotCap(san, i) * 100 : 0; }) };
    }
    var award = e.golden ? e.baseValue * e.multiplier
      : (q && q.baseValue != null ? q.baseValue : e.baseValue) * (q && q.multiplier != null ? q.multiplier : e.multiplier);
    return { scores: scores, round: e.round, award: award, decider: !!e.decider };
  }
  /* THE BLUFF, collecting (host screen): the prompt on the big
     screen, the lies arriving on phones, and the host's DEAL —
     the same beat the table host plays with its inputs */
  function ogShowInvent(e, q) {
    var fakesIn = q && q.fakesIn != null ? q.fakesIn : 0;
    if (OG.phase === "invent" && OG.cur === e && OG._fakesIn === fakesIn) return;
    OG.phase = "invent"; OG.cur = e; stagePhase("question");
    OG._fakesIn = fakesIn;
    applyCat(e.cat); setCatBackdrop(e.cat);
    seatsVisible(true); ogRenderSeats();
    $("qCounter").textContent = "QUESTION " + e.seq + " OF 15";
    stage('<div class="q-headrow"><span class="cat-pill">' + catEmblem(e.cat) + esc(e.cat.toUpperCase()) + '</span><span class="q-kind bluff-kind">★ THE BLUFF ★</span></div>' +
      '<div class="q-cardwrap"><div class="q-text' + wearCls(e.round, false) + '">' + esc(e.bank.q) + cardDressHTML(1) + '</div></div>' +
      '<p class="round-text">One answer to this one is true — the rest, the players are inventing on their phones right now. $200 for the truth, and $25 for every player a lie fools.</p>' +
      '<div><span class="og-count">LIES IN&nbsp;<b>' + fakesIn + "</b> / " + ogJoined().length + "</span></div>");
    hostSay("bluffInvent", { cat: e.cat });
    Snd.playSignature(e.cat);
    /* Road-to-9/10 Pass 8 (the pulse): the invent's second
       breath, armed once per question — the room writes in
       quiet for nine seconds, then Sterling keeps it company */
    if (OG._pulseBluffFor !== e.qid) {
      OG._pulseBluffFor = e.qid;
      var pulseOgBluffQid = e.qid;
      pulseArm(9000,
        function () { return !!OG && OG._bluffDealtFor !== pulseOgBluffQid && !!document.querySelector("#stage .og-count"); },
        function () { return pulseBluff(e.cat); });
    }
    /* Pass 8: no dealer — when every connected phone's lie is in,
       this screen deals the answers itself (the room also deals
       on its invent deadline for a phone that never lands) */
    var ogConn = OG.players.filter(function (p) { return p && p.connected; }).length;
    if (fakesIn > 0 && ogConn > 0 && fakesIn >= ogConn && OG._bluffDealtFor !== e.qid) {
      OG._bluffDealtFor = e.qid;
      ogSend({ t: "bluff_deal", qid: e.qid });
    }
    if (entOnce("og:" + OG.code + ":" + e.qid)) entApply(document.querySelector("#stage .q-cardwrap"), e.cat);
  }
  /* the reveal's accounting of lies, host-screen edition — the
     same list the table prints, fed by the referee's payload */
  function ogBluffCreditHTML(r) {
    var opts = (r.bluff && r.bluff.options) || [];
    if (!opts.length) return "";
    var rows = opts.map(function (o, i) {
      if (o.truth) return '<div class="bluff-credit truth"><span class="bc-tag">THE TRUTH</span><span class="bc-text">' + esc(o.t) + '</span></div>';
      var author = (o.by != null && o.by >= 0 && OG.players[o.by]) ? OG.players[o.by].name : "The house";
      var n = 0;
      (r.results || []).forEach(function (res) { if (res.pick === i && res.seat !== o.by) n++; });
      return '<div class="bluff-credit"><span class="bc-tag">' + esc(author).toUpperCase() + "'S LIE</span><span class=\"bc-text\">" + esc(o.t) + '</span>' +
        (n ? '<span class="bc-fooled">fooled ' + n + (n === 1 ? " player" : " players") + " · +" + money(n * BLUFF_FOOL) + "</span>" : '<span class="bc-fooled none">fooled nobody</span>') + "</div>";
    }).join("");
    return '<div class="bluff-credits">' + rows + '</div>';
  }
  function ogShowQuestion(e, q) {
    setPlot("question"); /* Graphics Pass 2: the room falls away, the card is lit */
    curtainPart(); /* Graphics Pass 1: a round's first question opens the curtain */
    OG.phase = "answer"; OG.cur = e; stagePhase("question");
    /* THE BLUFF: the answers were dealt by the room — the entry
       adopts the snapshot's texts (authorship stays in the room) */
    if (e.kind === "bluff" && q && q.options) e.answers = q.options.slice();
    audDecider(!!e.decider); /* V4: the Decider hushed from its first second */
    applyCat(e.cat); setCatBackdrop(e.cat);
    seatsVisible(true); ogRenderSeats();
    /* the Decider's stage furniture: its own banner in the Headline
       grammar, the money line traded for the stakes, and the count
       over the eligible seats only */
    var isDec = !!e.decider;
    if (isDec) $("roundLabel").textContent = "★ THE DECIDER";
    $("qCounter").textContent = isDec ? "WINNER TAKES THE CROWN" : "QUESTION " + e.seq + " OF 15";
    var eligSeats = (q.eligible && q.eligible.length) ? q.eligible : (e.eligible || []);
    if (isDec && !e.eligible && eligSeats.length) e.eligible = eligSeats.slice();
    /* Design pass 2: the server derives the Headline itself and deals
       the effective figures in the snapshot — the host screen mirrors
       them (doubled multiplier, halved window), never its own claim */
    var headline = q.headline != null ? !!q.headline : isHeadline(e.round, e.qInRound);
    OG.meltDbl = headline; /* G1: the vessel's doubled grammar follows the same flag the banner wears */
    var head = e.kind === "bluff" ? "★ THE BLUFF ★" : e.kind === "survey" ? "MOST PEOPLE SAY…" : e.kind === "num" ? "CLOSEST NUMBER" : "";
    var top = '<div class="q-headrow"><span class="cat-pill' + (e.special ? " gilded" : "") + (headline ? " headline" : "") + '">' + catEmblem(e.cat) + (e.special ? "TONIGHT'S GILDED QUESTION" : esc(e.cat.toUpperCase()) + (headline ? " · HEADLINE" : "")) + '</span>' + bandTagHTML(ogBandOf(q, e)) + remarkTagHTML(e.bank, ogBandOf(q, e)) + (head ? '<span class="q-kind">' + head + "</span>" : "") + "</div>" +
      stakeRibbonHTML(stakeCallout(ogStakeCtx(e, q)), OG.players) +
      '<div class="q-cardwrap">' + (isDec ? '<div class="headline-banner decider-banner">★ THE DECIDER ★</div>' : (headline ? '<div class="headline-banner">★ THE HEADLINE QUESTION ★</div>' : "")) +
      '<div class="q-text' + (headline ? " headline-card" : "") + wearCls(e.round, isDec) + '">' + esc(e.bank.q) + cardDressHTML(isDec ? 1 : ogMeltMult(q)) + "</div></div>" +
      (e.special ? '<div class="special-note">THE SAME QUESTION AT EVERY TABLE TONIGHT</div>' : "") +
      (e.roomq ? '<div class="special-note">WRITTEN IN THIS ROOM, ABOUT THIS ROOM</div>' : "");
    var meta = '<div class="q-meta">' + (e.kind === "bluff"
      ? '<div class="q-for">One of these is true — the rest were invented on the phones around this room. $200 for the truth, $25 for every player a lie fools.</div>'
      : isDec
      ? '<div class="q-for">No money on this one — the crown only.</div>'
      : q.betted
      ? '<div class="q-for">Bets are in — right pays the bet; wrong, the bet takes its cut.</div>'
      /* The Golden Question (pass 4): the snapshot's figures are
         the room's EFFECTIVE ones (already doubled) — but the big
         screen must not price a golden question at double before
         its reveal, so a golden entry displays its own un-doubled
         figures here (the tick below keeps the same mask). The
         drain still runs on the room's halved window. */
      : '<div class="q-value">' + meltHTML(headline, ogMeltMult(q)) + '<div class="q-valmain"><small>QUESTION VALUE</small><span id="qValue">' + money(e.golden ? e.baseValue * e.multiplier : (q.baseValue != null ? q.baseValue : e.baseValue) * (q.multiplier != null ? q.multiplier : e.multiplier)) + "</span></div></div>") + timerHTML() + "</div>";
    if (e.kind === "num") {
      var vsLine = isDec
        ? eligSeats.map(function (i) { return OG.players[i] ? esc(OG.players[i].name) : ""; }).filter(Boolean).join(" vs ") + " — closest number takes the crown. Everyone else watches."
        : "No options. No hiding. Numbers are being typed on phones — the closest takes it.";
      stage(top + meta +
        '<div class="q-for">' + vsLine + '</div>' +
        '<div><span class="og-count">ANSWERS IN&nbsp;<b id="ogCount">' + (q.answersIn || 0) + "</b> / " + (isDec ? eligSeats.length : ogJoined().length) + "</span></div>");
    } else {
      /* Design pass 6: the host screen NEVER cuts its own slabs —
         it is the room's shared display, and dimming the two wrong
         answers here would hand the spender's help to everyone
         watching. The cut lives on the spender's pad; this screen
         only announces it (see ogOnCut). A snapshot that already
         carries q.cut therefore paints whole slabs here too. */
      var btns = e.answers.map(function (t, i) {
        return '<button class="ans-btn" style="--d:' + (i * 0.09).toFixed(2) + 's" disabled><span class="letter">' + (i + 1) + "</span><span>" + esc(t) + "</span></button>";
      }).join("");
      stage(top + meta +
        '<div class="answers pop-in">' + btns + "</div>" +
        '<div><span class="og-count">ANSWERS IN&nbsp;<b id="ogCount">' + (q.answersIn || 0) + "</b> / " + ogJoined().length + "</span></div>");
    }
    if (isDec && !e.deciderSaid) {
      /* the Decider's opening line is authored and local, like the
         table's — the first deal names the leaders, a re-deal after
         a dead-level call opens from the again pool */
      e.deciderSaid = true;
      var dNames = eligSeats.map(function (i) { return OG.players[i] ? OG.players[i].name : ""; }).filter(Boolean);
      hostSay(OG.decider && (OG.decider.used || []).length > 1 ? "decideragain" : "decider",
        { a: dNames[0] || "", b: dNames.slice(1).join(" and ") || "" });
    }
    else if (headline && !e.headlineSaid) { e.headlineSaid = true; hostSay("headline", { cat: e.cat }); }
    else if (e.kind === "bluff") hostSay("bluffVote", { cat: e.cat });
    else if (!headline) { var rkO = e.kind === "normal" ? remarkOf(e.bank) : 0; if (rkO < 0) hostSay("remarkdown", { cat: e.cat }); else if (rkO > 0) hostSay("remarkup", { cat: e.cat }); else if (ogBandOf(q, e) === 3) hostSay("deepcut", { cat: e.cat }); else hostQuiet(); }
    Snd.playSignature(e.cat);
    stSweep();
    /* Pass 8: no CALL IT on the big screen — the room's own
       deadline closes the window, and a full house closes it
       early through the pace grace (paceCheckAllIn below) */
    if (entOnce("og:" + OG.code + ":" + e.qid)) entApply(document.querySelector("#stage .q-cardwrap"), e.cat);
    clock.total = (q.windowMs || e.windowMs) / 1000; clock.left = clock.total; clock.running = true; Snd._lw = -1;
    drawClock();
    OG._answersIn = q.answersIn || 0;
    paceCheckAllIn(); /* Pass #3: a window painted already-full starts its grace */
  }
  function ogOnCut(m) {
    if (!OG || !OG.cur || m.qid !== OG.cur.qid) return;
    /* Design pass 6 — the host's half of the moment is ANNOUNCEMENT
       ONLY. The server's cut broadcast already reaches this screen
       the instant a pad spends (no protocol addition needed), but
       the screen must not cut its own slabs: it is the room's
       shared display, and the two wrong answers stay standing on
       it. What the room gets instead is the play made public — the
       banner, Sterling's line from the local cutmoment pool, the
       snip, his turn toward the seat, and the spender's desk tag
       flipping under a flash. The spend is applied to OG.players
       here so it paints now — Pass N2: as a decrement of the
       count (the mirror keeps the snapshot's dual shape, boolean
       and count together), so a seat holding a second blade
       keeps its CUT TWO tag; the next state snapshot carries the
       same count and agrees. Snapshots and re-renders never
       re-fire any of this — ogOnState does not call here — so a
       reconnected host sees the spent tag settled and hears
       nothing twice. */
    var p = OG.players[m.bySeat];
    if (p) { var leftAfter = Math.max(0, snapCutN(p) - 1); p.cutTwo = leftAfter > 0; p.cutCount = leftAfter; }
    ogRenderSeats();
    seatCutFlash(m.bySeat);
    cutBanner(p ? p.name : "A player");
    /* Road-to-9/10 Pass 5: the night's first scissors, online —
       this handler fires on the live broadcast only (snapshots
       never reach it), so the ledger write happens exactly once
       per spend; a later spend by another seat names the first */
    if (p) {
      var T5d = tonightOf(OG);
      if (!T5d.firstCut) { T5d.firstCut = { name: p.name, round: OG.curRound || 1 }; hostSay("cutmoment", { name: p.name }); }
      else if (T5d.firstCut.name !== p.name) hostSay("cutagain", { name: p.name, first: T5d.firstCut.name });
      else hostSay("cutmoment", { name: p.name });
    } else hostSay("cutmoment", { name: "A player" });
    Snd.play("snip");
    stPoint(m.bySeat);
  }
  /* Visual fix programme Pass 1: the online reveal wears the
     same chooser medallions as the table's — paintRevealChips'
     grammar, read from the reveal payload itself: on a Bluff
     every slab wears the chips of the seats who picked it (in
     seat order, as the table's bluffPicks reads); on anything
     else only the correct slab wears them, its correct seats in
     lock order (lockMs — the photo-finish order). Reads only
     the payload's settled results, so a resynced reveal hangs
     the identical chips. */
  function ogPaintRevealChips(r, ci, isBluff) {
    var byPick = {};
    (r.results || []).forEach(function (res) {
      if (res.pick == null) return;
      (byPick[res.pick] = byPick[res.pick] || []).push(res);
    });
    document.querySelectorAll("#stage .answers [data-chips]").forEach(function (box) {
      var oi = +box.getAttribute("data-chips"), list = [];
      if (isBluff) {
        list = (byPick[oi] || []).slice().sort(function (a, b) { return a.seat - b.seat; });
      } else if (oi === ci) {
        list = (byPick[oi] || []).filter(function (res) { return res.correct; })
          .sort(function (a, b) { return (a.lockMs == null ? 1e12 : a.lockMs) - (b.lockMs == null ? 1e12 : b.lockMs); });
      }
      var h = "";
      list.forEach(function (res) {
        var p = OG.players[res.seat]; if (!p) return;
        h += '<span class="vote-chip pod' + res.seat + '" title="' + esc(p.name) + '">' + medallionSVG(p.name, res.seat) + "</span>";
      });
      box.innerHTML = h;
    });
  }
  function ogOnReveal(r, fromSnap) {
    if (!OG || !OG.cur) return;
    setPlot("reveal", (r.winners && r.winners.length) ? r.winners[0] : null); /* Graphics Pass 2: the wash takes the first banker's colour */
    if (OG.lastRevealQid === r.qid && OG.phase === "reveal") return;
    OG.lastRevealQid = r.qid;
    OG.phase = "reveal"; stagePhase("reveal");
    /* THE BLUFF: a host that resyncs straight onto the reveal may
       never have painted the vote — the payload's texts complete
       the entry either way */
    if (r.bluff && r.bluff.options && OG.cur) OG.cur.answers = r.bluff.options.map(function (o) { return o.t; });
    clock.running = false;
    (r.scores || []).forEach(function (sc, i) { if (OG.players[i] && sc != null) OG.players[i].score = sc; });
    /* Dynamics pass D1: the pot arrives on the reveal itself —
       the total after this question and what this question fed.
       The named beat is derived from those two figures alone
       (before = pot − potFed), so a resynced reveal derives the
       identical moment and the live one needs no other record.
       A legacy room whose reveal carries neither field leaves
       the mirror to the snapshots. */
    var rPotFed = typeof r.potFed === "number" ? r.potFed : 0;
    if (typeof r.pot === "number") OG.pot = r.pot;
    ogPotMoment = potMomentFor((OG.pot || 0) - rPotFed, rPotFed);
    potFeedPending = fromSnap ? 0 : rPotFed;
    /* the Decider's verdict lands on OG.decider the moment its
       reveal does (live or resynced — the routing in ogAdvance
       reads only this): a seat, or null while it stays dead level */
    if (r.decider && OG.decider) OG.decider.winner = (r.deciderWinner != null ? r.deciderWinner : null);
    /* the last question's reveal settles the final standings — start
       the winner line's generation now, not at the finale screen
       (a decider reveal settles nothing yet: skip it) */
    if (OG.script && OG.idx === OG.script.length - 1 && !(OG.cur && OG.cur.decider)) winnerPrefetchAtReveal(winnerFactsFrom(OG.players));
    var e = OG.cur;
    /* New programme pass 2: the host's facts recorder reads the
       reveal payload itself — the banked figure per seat, the
       quick-draw seat — exactly the numbers the room paid. The
       qid guard is the whole safety story: a reveal whose facts
       were already saved is never counted twice, and a resynced
       reveal (fromSnap) whose facts never reached a save is
       counted exactly once, here. Decider reveals record nothing
       — no money moved in them. */
    if (!r.decider && OG.facts && !OG.facts.seen[r.qid]) {
      OG.facts.seen[r.qid] = 1;
      var ogGains = {};
      (r.results || []).forEach(function (res) { if (res.banked > 0) ogGains[res.seat] = res.banked; });
      noteFacts(OG.facts, e.round, ogGains, r.quickDrawSeat != null ? r.quickDrawSeat : -1, e.cat);
    }
    /* Research pass 1: the calibration ledger's online twin —
       live reveals only (a resynced reveal was counted when it
       landed, or the moment passed; never twice), ordinary
       questions only, measured on the seats that actually
       answered (a silent pad is not a wrong answer) */
    if (!fromSnap && !r.decider && e.kind === "normal" && e.bank && e.bank.id != null) {
      var ogCalN = 0, ogCalC = 0;
      (r.results || []).forEach(function (res) { if (res.pick != null) { ogCalN++; if (res.correct) ogCalC++; } });
      calRecord(e.bank.id, ogCalN, ogCalC);
    }
    var winners = [];
    (r.results || []).forEach(function (res) {
      if (res.correct) winners.push(res.seat);
    });
    /* Road-to-9/10 Pass 4: the last question is played for the
       pot — its bankers, and only they, split the brass at the
       crowning. The capture reads the referee's own payload,
       so a resynced reveal restores it identically; the
       Decider banks nothing and never reaches this line. */
    if (!r.decider && OG.script && OG.idx === OG.script.length - 1) {
      OG.potWinners = winners.slice();
    }
    /* Pass D4: the table's scoring grammar, derived from this very
       payload. banked > 0 banks; a wrong answer that was actually
       given (pick/num present) misses; a seat that never answered
       keeps the plain slump it already had — no third treatment.
       Guess questions tag their correct seats CLOSEST. Painted at
       the seats by ogRenderSeats, and repainted by any mid-reveal
       snapshot re-render via ogFx. */
    var guessQ = (e.kind === "num" || e.kind === "survey");
    var fxSeats = {}, bankSeq = 0, anyBank = false;
    (r.results || []).forEach(function (res) {
      var fx = null;
      if (res.banked > 0) { fx = { delta: "bank", amt: res.banked, delay: bankSeq++ * 0.12 }; anyBank = true; }
      else if (res.lost > 0) fx = { delta: "lost", amt: res.lost, delay: res.seat * 0.05 };
      else if (!res.correct && (res.pick != null || res.num != null)) fx = { delta: "miss", delay: res.seat * 0.05 };
      if (guessQ && res.correct) { fx = fx || {}; fx.closest = true; }
      /* Design pass 3: the server already decided the quick-draw —
         banked carries the +50; the client only wears the tag and
         names the winner (ogRevealSay reads ogQdSeat). */
      if (res.quickDraw) { fx = fx || {}; fx.quickdraw = true; fx.qdBonus = res.quickDrawBonus || 0; }
      /* THE BLUFF: the referee marked what the seat's lie earned —
       * the desk wears the same FOOLED tag as the table's */
      if (res.fool) { fx = fx || {}; fx.bluffFool = res.fool; }
      /* Hot Streaks: the server settles the streak counts too —
         narration only since Subtraction Pass I (no money rides a
         streak); the reveal's one named moment rides the payload
         (captured just below). */
      if (fx) fxSeats[res.seat] = fx;
    });
    ogStreakMoment = r.streakMoment || null;
    /* Sterling made present (Pass 4): the online twins of the
       table's story beats, computed from this reveal's payload —
       the Bluff's outcome (from the fool purses the referee
       marked) and the night's arc (from the reveal's own
       deltas) */
    ogBluffMoment = null;
    if (e.kind === "bluff") {
      var bTop = -1, bN = 0, bTot = 0;
      (r.results || []).forEach(function (res) { var n = res.fool ? Math.round(res.fool / BLUFF_FOOL) : 0; bTot += n; if (n > bN) { bN = n; bTop = res.seat; } });
      if (bTop >= 0 && bN >= 2 && winners.length === 0) ogBluffMoment = { kind: "bluffsweep", seat: bTop };
      else if (bTop >= 0 && bN >= 2) ogBluffMoment = { kind: "bluffbig", seat: bTop, n: bN };
      else if (bTot === 0 && winners.length > 0) ogBluffMoment = { kind: "bluffnone", seat: -1 };
    }
    /* Road-to-9/10 Pass 5: the Tonight Ledger's online entries,
       derived from this same payload — the trap from the seats'
       own picks and the dealt answers, the Bluff's best lie from
       the settled authorship the reveal carries, the Golden
       Question's bankers from its winners — so a resynced reveal
       restores every fact identically. ogTrapMoment is this
       question's own moment, re-derived (or cleared) per reveal. */
    var T5o = tonightOf(OG);
    ogTrapMoment = null;
    if (e.kind === "normal" && e.answers) {
      var oPicks = [];
      (r.results || []).forEach(function (res) {
        if (res.pick != null && OG.players[res.seat] && e.answers[res.pick] != null)
          oPicks.push({ opt: res.pick, ok: !!res.correct, name: OG.players[res.seat].name, text: e.answers[res.pick] });
      });
      var oCand = trapShape(oPicks);
      if (oCand) { ogTrapMoment = oCand; noteTrap(T5o, oCand); }
    }
    if (e.kind === "bluff" && typeof bTop === "number" && bTop >= 0 && bN >= 1 && OG.players[bTop] && r.bluff && r.bluff.options) {
      var oLie = null;
      r.bluff.options.forEach(function (o) { if (o && o.by === bTop && !o.truth && !oLie) oLie = o; });
      if (oLie) T5o.bluff = { lie: oLie.t, name: OG.players[bTop].name, n: bN };
    }
    if (r.golden === true) {
      var ogNames5 = winners.map(function (s) { return OG.players[s] ? OG.players[s].name : null; }).filter(Boolean);
      if (ogNames5.length) T5o.golden = { names: ogNames5 };
    }
    ogArcTrack(r);
    setMood((anyBank || winners.length) ? "delight" : "sorry");
    /* The Golden Question (pass 4): the reveal is the first place
       the flag exists outside the room — capture it for the gilt,
       the why-slip tag and Sterling's moment (ogRevealSay) */
    ogRevealGolden = r.golden === true;
    ogQdSeat = (r.quickDrawSeat != null) ? r.quickDrawSeat
      : ((r.results || []).find(function (res) { return res.quickDraw; }) || {}).seat;
    if (ogQdSeat == null) ogQdSeat = -1;
    ogQdBonus = ((r.results || []).find(function (res) { return res.quickDraw; }) || {}).quickDrawBonus || 0;
    ogFx = { qid: r.qid, seats: fxSeats };
    audDecider(false); /* V4: the hush lifts with the reveal */
    if (!fromSnap && !r.decider) audReact(anyBank); /* V4: the house answers a live reveal only — a resync never replays it */
    ogRenderSeats();
    var nextBtn = '<div style="margin-top:12px"><button class="btn-gold" id="ogNext">CONTINUE</button></div>';
    var headline = r.headline != null ? !!r.headline : isHeadline(e.round, e.qInRound);
    var head = '<div class="q-headrow"><span class="cat-pill">' + catEmblem(e.cat) + esc(e.cat.toUpperCase()) + '</span>' + bandTagHTML(ogBandOf(OG.snap && OG.snap.question, e)) + remarkTagHTML(e.bank, ogBandOf(OG.snap && OG.snap.question, e)) + '<span class="q-kind">' + (e.kind === "num" ? "THE NUMBER WAS" : "THE ANSWER") + "</span></div>" +
      goldenCardHTML('<div class="q-text' + (headline ? " headline-card" : "") + (ogRevealGolden ? " golden-card" : "") + wearCls(e.round, !!r.decider) + '" style="font-size:clamp(18px,3vw,25px)">' + sealHTML(ogRevealGolden, fromSnap) + esc(e.bank.q) + cardDressHTML(1) + "</div>", ogRevealGolden);
    if (e.kind === "num") {
      var tn = r.trueNum != null ? r.trueNum : e.trueNum;
      if (r.decider) {
        /* the Decider's reveal: the truth, the verdict, and a local
           line — the generic num painting would announce banked
           money that never moved */
        var dWin = (r.deciderWinner != null && OG.players[r.deciderWinner]) ? OG.players[r.deciderWinner] : null;
        stage(head + spreadDialHTML(dialGuesses(OG.players, r.results), tn, { settled: !!fromSnap }) +
          '<div class="q-for">' + (dWin
            ? esc(dWin.name) + " called it closest — the crown is decided."
            : "Dead level — the closest calls are identical. The Decider goes again.") + "</div>" +
          whySlip(e.bank.why, fromSnap, null) + nextBtn);
        if (dWin) hostSay("deciderhit", { name: dWin.name });
        else hostSay("deciderlevel");
      } else {
        stage(head + spreadDialHTML(dialGuesses(OG.players, r.results), tn, { settled: !!fromSnap }) +
          (anyBank ? "" : '<div class="delta"><span class="down">Nobody got close. The number keeps its dignity.</span></div>') +
          whySlip(e.bank.why, fromSnap, doubleTag(headline, ogRevealGolden)) + nextBtn);
        ogRevealSay(winners.length ? "numHit" : "numMiss", { name: winners.length && OG.players[winners[0]] ? OG.players[winners[0]].name : "" }, winners);
      }
    } else {
      var ci = r.correctIdx != null ? r.correctIdx : e.correctIdx;
      var btns = e.answers.map(function (t, i) {
        return '<button class="ans-btn' + (i === ci ? " correct" : " dim") + '" disabled><span class="letter">' + (i + 1) + '</span><span class="ans-tx"><span class="vote-chips" data-chips="' + i + '"></span>' + esc(t) + '</span></button>';
      }).join("");
      /* Gameplay-visuals pass G5: the photo-finish strip joins a
         'normal' reveal — the correct results ordered by their
         server-received lockMs, which is the quick-draw's own
         order, so the first disc is always the seat the room paid
         the quick-draw. A resync rebuilds it from lastReveal's identical
         record; guess kinds never race. */
      var pfStripO = "";
      if (e.kind === "normal") {
        var pfFinO = (r.results || []).filter(function (res) { return res.correct && res.lockMs != null; })
          .sort(function (a, b) { return a.lockMs - b.lockMs; })
          .map(function (res) { return { seat: res.seat, ms: res.lockMs }; });
        pfStripO = photoFinishHTML(pfFinO, OG.players, ogQdBonus || QUICK_DRAW_BONUS * (OG.curRound || 1));
      }
      stage(head + '<div class="answers">' + btns + "</div>" +
        pfStripO +
        (r.bluff ? ogBluffCreditHTML(r) : "") +
        (anyBank ? "" : '<div class="delta"><span class="down">No one had it. The money stays in Sterling\'s pocket — this time.</span></div>') +
        whySlip(e.bank.why, fromSnap, doubleTag(headline, ogRevealGolden)) + nextBtn);
      ogPaintRevealChips(r, ci, e.kind === "bluff");
      var joined = ogJoined().length;
      var hk = winners.length === 0 ? "allMiss" : (winners.length === joined ? "allHit" : "someHit");
      ogRevealSay(hk, { name: winners.length && OG.players[winners[0]] ? OG.players[winners[0]].name : "" }, winners);
    }
    Snd.play(winners.length ? "correct" : "wrong");
    /* Visual stage 5: lit first beat, as at the table — a snapshot
       resync (fromSnap) repaints it settled, slip already printed */
    revealTheatre(fromSnap, e.kind === "num");
    /* Pass P: lean-in, the nod for a fat bank, coins to the winners */
    stClass("st-lean", 1000);
    /* Visual stage 2: point at the first seat that actually BANKED
       (a correct-but-unpaid seat is not the story; an all-miss
       reveal fires nothing) */
    var ogBankers = (r.results || []).filter(function (res) { return res.banked > 0; }).map(function (res) { return res.seat; });
    if (ogBankers.length) stPoint(ogBankers[0]);
    /* a decider banks nobody, but its winner still earns the point */
    if (r.decider && r.deciderWinner != null) stPoint(r.deciderWinner);
    var ogMax = 0;
    (r.results || []).forEach(function (res) { if (res.banked > ogMax) ogMax = res.banked; });
    if (ogMax >= 300) { stClass("st-nod", 600); flashLights(); }
    /* Pass 7: live reveals only — a snapshot resync (fromSnap)
       repaints the desks as they stand, coinless; each banker's
       flight is sized by what the room says they banked */
    if (!fromSnap) queueRevealCoins(function () {
      if (!OG) return; /* same live-stage measurement rule as the table's flights */
      var flyK = 0;
      (r.results || []).forEach(function (res) { if (res.banked > 0) bankFx(res.seat, flyK++ * 0.12, res.banked); });
      /* Dynamics pass D1: what the room failed to bank flies
         into the pot in the same beat */
      if (rPotFed > 0) potFeedFx(rPotFed);
    });
    /* The Ten, pass 2: a live num reveal sweeps the spread dial;
       a snapshot resync's dial was born settled in the markup */
    if (e.kind === "num" && !fromSnap) { var sdEl = document.querySelector(".dial.spread"); if (sdEl) runSpreadDial(sdEl); }
    $("ogNext").addEventListener("click", function () { OG.idx++; ogAdvance(); });
  }
  function ogAdvance() {
    if (!OG || !OG.script) {
      stage('<div class="round-title">This screen can\'t drive the show</div><p class="round-text">It rejoined without the script. Start a new room for the next show.</p><button class="btn-gold" id="ogWatchLobby2">BACK TO THE TITLE</button>');
      var b = $("ogWatchLobby2"); if (b) b.addEventListener("click", function () { ogTeardown(); showScreen("scr-title"); });
      return;
    }
    ogSaveHostShow(); /* every advance re-pins the saved plan's position */
    /* Pass 6 (the decade vote): the script is dealt in two
       sittings — an unbuilt tail at the end of Round 1 is not
       the end of the show, it is the first break, where the
       vote stands and the call deals the rest */
    if (OG.idx >= OG.script.length && !OG.tailBuilt) { ogIntermission(2); return; }
    if (OG.idx >= OG.script.length) {
      /* the script is spent. A resolved decider goes to the finale;
         a dead-level one deals another; a FRESH tie at the top
         opens the Decider; anything else is the finale the show
         always had */
      if (OG.decider) {
        if (OG.decider.winner != null) { ogFinish(); return; }
        ogDealAnotherDecider();
        return;
      }
      var tied = ogTopTied();
      if (tied.length > 1) { ogStartDecider(tied); return; }
      ogFinish(); return;
    }
    var e = OG.script[OG.idx];
    if (e.round !== OG.curRound) { ogIntermission(e.round); return; }
    ogServe();
  }
  function ogBreakSeats() {
    var out = [];
    /* Pass N2: the count, as the table's seats carry it — the
       shared breakView and windSeatsFor read one shape */
    OG.players.forEach(function (p, i) { if (p) out.push({ seat: i, name: p.name, score: p.score, cut: snapCutN(p) }); });
    return out;
  }
  /* ================= New programme pass 2 — the Intermission (online) =================
     The host rests the room between rounds: it tells the server
     the phase and the round that follows (the one protocol
     addition of this pass — a pad cannot otherwise tell a break
     from the host still reading a reveal, and its card must
     survive a refresh), then paints the same story card the table
     shows, composed from the facts ogOnReveal recorded. BEGIN is
     the host's alone: the pads rest on their break cards through
     the round intro and move when the next question lands, as
     they always have. */
  function ogIntermission(nextRound) {
    OG.phase = "intermission"; stagePhase("intermission");
    audDecider(false); /* V4: the break rests — no hush survives into it */
    seatsVisible(false);
    /* Dynamics pass D2 — Second Wind: the ROOM grants when this
       message lands (the token state lives there, and the grant
       is the referee's). This screen predicts it from the
       standings it already holds — scores and cut states both
       arrived from the room — so the card paints granted at
       once, the granted desks flip back to CUT TWO with the
       seats' next render, and the snapshot that follows confirms
       the identical state (and would correct the telling via
       ogOnState if it ever disagreed). */
    /* Pass N2: the prediction measures counts against the room's
       starting count, and the mirror grant is the same top-up by
       one the referee performs — never past the start */
    var grantedOg = windSeatsFor(ogBreakSeats(), cutStartOf(OG.rules));
    OG.breakWind = null;
    if (grantedOg.length) {
      grantedOg.forEach(function (si) {
        var pl = OG.players[si];
        if (pl) { var topped = Math.min(snapCutN(pl) + 1, cutStartOf(OG.rules)); pl.cutTwo = topped > 0; pl.cutCount = topped; }
      });
      var ogWindNames = grantedOg.map(function (si) { return OG.players[si].name; });
      OG.breakWind = { names: ogWindNames, line: authoredLine("wind", { name: joinNames(ogWindNames) }) };
    }
    ogSend({ t: "intermission", nextRound: nextRound });
    $("roundLabel").textContent = { 2: "ROUND 2 · DOUBLE MONEY", 3: "ROUND 3 · THE BIG FINISH" }[nextRound] || "";
    $("qCounter").textContent = "THE INTERMISSION";
    ogPaintIntermission(nextRound);
    ogSaveHostShow();
  }
  function ogPaintIntermission(nextRound) {
    setPlot("house"); /* Graphics Pass 2: the break rests at house light */
    curtainClose(); /* Graphics Pass 1: the curtain falls over the finished round */
    var view = breakView(ogBreakSeats(), OG.facts, nextRound - 1, OG.pot || 0, OG.breakWind ? OG.breakWind.names : null, OG.rules,
      tonightBreakFrag(OG.tonight, nextRound - 1));
    stage(breakCardHTML(view, "ogBreakGo"));
    $("hostLine").textContent = view.recap + (OG.breakWind && OG.breakWind.line ? " " + OG.breakWind.line : "");
    /* Pass 7 (Sterling series memory): the same renewal at the
       online last break — the series book is the host's, and the
       composer reads it exactly as the table's break does. */
    if (nextRound === 3 && OG.seriesCtx) {
      var stakesO = composeSeriesStakes(liveSeriesFor(OG.seriesCtx), OG.seriesCtx);
      if (stakesO) $("hostLine").textContent += " " + stakesO;
    }
    var b = $("ogBreakGo");
    if (b) b.addEventListener("click", function () { ogIntro(); });
    /* (Subtraction Pass II: the online last break also rested
       longer for the Declaration; both breaks rest the same
       standard breath again, as at the table) */
    autoGo("ogBreakGo", "ogbreak:" + nextRound, (paceCfg() ? paceCfg().reveal : 6000) * 2, function () { return !!OG && OG.phase === "intermission"; });
    /* Pass 8: the online break's second breath, same midpoint */
    var pulseOgBreak = nextRound;
    pulseArm(Math.round(((paceCfg() ? paceCfg().reveal : 6000) * 2) * 0.55),
      function () { return !!OG && OG.phase === "intermission"; },
      function () { return pulseStandings(OG.players, pulseOgBreak === 2 ? 9 : 3); });
  }
  /* Design pass 4: an online show's id for the record guard — the
     room code plus the script's first qid. A new room is a new code;
     a rejoined host driving the same show holds the same script, so
     a finale reached twice still records once. */
  function ogShowId() {
    if (!OG) return null;
    var q = (OG.script && OG.script.length && OG.script[0]) ? OG.script[0].qid : null;
    return "og-" + OG.code + "-" + (q || "show");
  }
  function ogFinish() {
    OG.phase = "finishing";
    ogSend({ t: "end_show" });
    setTimeout(function () { if (OG && OG.phase === "finishing") ogWinner(); }, 700);
  }
  function ogOnEnded(m) {
    if (!OG) return;
    (m.scores || []).forEach(function (sc, i) { if (OG.players[i] && sc != null) OG.players[i].score = sc; });
    /* Pass N1: the card is dealt with this broadcast — the finale
       below reads it from the mirror */
    if (m.report) OG.report = m.report;
    ogWinner();
  }
  function ogWinner() {
    if (!OG || OG.phase === "over") return;
    /* Graphics Pass 5: the online crowning takes the envelope
       too — the same verdict computation ogWinner is about to
       run, read early so the card can carry the name; a drawn
       show has no name to seal and goes straight through */
    if (!OG._envDone) {
      var eIdxs = [];
      OG.players.forEach(function (p, i) { if (p) eIdxs.push(i); });
      if (eIdxs.length) {
        var eBest = Math.max.apply(null, eIdxs.map(function (i) { return OG.players[i].score; }));
        var eTied = eIdxs.filter(function (i) { return OG.players[i].score === eBest; });
        var eDec = (OG.decider && OG.decider.winner != null && OG.players[OG.decider.winner]) ? OG.decider.winner : null;
        if (eDec != null || eTied.length === 1) {
          var eSeat = eDec != null ? eDec : eTied[0];
          OG._envDone = "pending";
          setCam(1);
          setPlot("house");
          stage(envelopeHTML(OG.players[eSeat].name, money(OG.players[eSeat].score)));
          envelopeWire(function () { OG._envDone = true; ogWinner(); });
          return;
        }
      }
      OG._envDone = true;
    }
    setCam(1); /* Graphics Pass 3: the crowning pulls back wide */
    setPlot("house"); /* Graphics Pass 2: the room comes back up for the crowning */
    OG.phase = "over"; stagePhase("over");
    setMood("delight");
    ogClearHostSave(); /* the show ended — its save retires with it */
    clock.running = false;
    seatsVisible(false);
    var idxs = [];
    OG.players.forEach(function (p, i) { if (p) idxs.push(i); });
    if (!idxs.length) { ogTeardown(); showScreen("scr-title"); return; }
    var best = Math.max.apply(null, idxs.map(function (i) { return OG.players[i].score; }));
    var tied = idxs.filter(function (i) { return OG.players[i].score === best; });
    /* the Decider's winner outranks the tied scores it was frozen
       beside: when it resolved, its seat IS the champion and the
       show records a win, not a draw */
    var decWin = (OG.decider && OG.decider.winner != null && OG.players[OG.decider.winner]) ? OG.decider.winner : null;
    var winSeat = decWin != null ? decWin : tied[0], p = OG.players[winSeat];
    /* Design pass 4: the host screen keeps the record for the room
       it hosted (the pads record nothing) — same guard, same rules
       as the table: a drawn show crowns nobody */
    var prevChampO = loadRecords().champion;
    var hasWinner = decWin != null || tied.length === 1;
    /* Pass 4: the room's pot (mirrored on OG from the snapshots
       and reveals) answers to the last question, not the crown —
       its bankers split it as their own figure beside their
       frozen scores, and a drawn show changes none of that: the
       pot had a verdict even when the crown didn't */
    var potAmtO = OG.pot || 0;
    var potAwardO = potAwardOf(potAmtO, OG.potWinners, OG.players);
    /* Designer pass 5: the room's honours ride into the record
       too — from the referee's card when one was dealt */
    var awardsO = OG.report ? reportAwardsOf(idxs.map(function (ii) { return { name: OG.players[ii].name, d: reportView(OG.report[ii]) }; })) : null;
    var potEntryO = potAwardEntry(potAwardO, OG.players);
    if (potEntryO) { if (!awardsO) awardsO = []; awardsO.push(potEntryO); }
    recordShow(ogShowId(), idxs.map(function (ii) { return { name: OG.players[ii].name, score: OG.players[ii].score, pot: (potAwardO && potAwardO.shares[ii]) || 0 }; }), hasWinner ? winSeat : -1, awardsO);
    var seasonWonO = takeSeasonResult();
    /* Programme pass 4 — Rematch Night: the night advances at the
       same guarded moment, on the finale's own verdict — a crown
       the Decider chose is the series point, exactly as at the
       table (one definition of the winner, reused) */
    var sAdvO = advanceSeries(ogShowId(), OG.seriesCtx, hasWinner ? recNameKey(p.name) : null);
    var sNightWonO = !!(sAdvO && sAdvO.nightWon);
    var sFinaleLineO = composeSeriesFinale(sAdvO, OG.seriesCtx, sNightWonO, p.name);
    var titleSubO = champSubline(prevChampO, hasWinner ? recNameKey(p.name) : null, loadRecords().champion);
    var ogStand = idxs.map(function (ii) { return { name: OG.players[ii].name, score: OG.players[ii].score }; })
      .sort(function (a, b) { return b.score - a.score; });
    if (sNightWonO) sayWinnerAuthored(authoredLine("winnernight", { name: p.name }));
    /* Pass 4: the Decider's crown is authored-only here too —
       this is the screen whose herald once read "joint
       champions" over a settled Decider (room GKDC, Pass 1) */
    else if (decWin != null) sayWinnerAuthored(authoredLine("deciderwin", { name: p.name }));
    else sayWinner({ winner: p.name, standings: ogStand, topScore: best }, authoredLine("winner", { name: p.name }),
      function () { return !!OG && OG.phase === "over"; });
    var order = idxs.slice().sort(function (a, b) { return OG.players[b].score - OG.players[a].score; });
    var ranks = {}; order.forEach(function (pi, pos) { ranks[pi] = pos; });
    var disp = order.slice();
    if (disp.length > 1) { var t = disp[0]; disp[0] = disp[1]; disp[1] = t; }
    var pods = disp.map(function (ii) {
      var pp = OG.players[ii], pos = ranks[ii];
      var badgeCls = pos === 1 ? "silver" : pos === 2 ? "bronze" : "plain";
      var top = ii === winSeat
        ? ""
        : '<span class="rank-badge ' + badgeCls + '">' + (pos + 1) + "</span>";
      return '<div class="podium pod' + ii + " big rank" + (pos + 1) + (ii === winSeat ? " winner-podium lit" : "") + '">' + top + (ii === winSeat ? laurelBadge() : "") +
        medallionSVG(pp.name, ii) +
        '<div class="desk"><div class="pname">' + esc(pp.name) + '</div><div class="pmoney">' + money(pp.score) + "</div>" +
        (ii === winSeat && decWin != null ? '<div class="decider-marker">★ WON THE DECIDER</div>' : "") + "</div></div>";
    }).join("");
    var tieNote = "";
    if (decWin == null && tied.length > 1) {
      var names = tied.map(function (ii) { return OG.players[ii].name; }).join(" and ");
      tieNote = '<p class="round-text tie-note">Dead level at the top — ' + esc(names) + " matched at " + money(best) +
        ". The crown goes to the earliest seat, and the rematch is now legally mandatory.</p>";
    }
    /* Pass N1 — the Report Card panel: the referee's card, in
       standing order, under the podium. No card was dealt (a room
       older than the pass) — no panel; the finale stands as it
       always has rather than inventing one. */
    var reportRowsO = OG.report ? order.map(function (ii) { return { name: OG.players[ii].name, d: reportView(OG.report[ii]) }; }) : null;
    var reportHTMLO = reportRowsO ? reportPanelHTML(reportRowsO, reportSayFor(p.name, reportView(OG.report[winSeat]), reportRowsO, decWin === winSeat, tonightFinaleFrag(OG.tonight), guestDuelFrag(OG.guest, p.name)), potEntryO) : "";
    /* Pass N3: the share card's data model, from this same verdict */
    shareNight = shareDataHost(winSeat, hasWinner, potAmtO, sFinaleLineO, potAwardO);
    stage('<div class="finale-wrap' + (reportHTMLO ? " has-report" : "") + (sFinaleLineO ? " has-series" : "") + '"><div class="spot-cone" aria-hidden="true"></div><div class="finale-main">' +
      '<div class="marquee finale-marquee"><div class="kicker">THE GILDED HOUR · FINAL RESULT</div>' +
      '<div class="winner-word">WINNER</div>' +
      '<div class="winner-name">' + esc(p.name) + '<span class="champ-tag">★ CHAMPION</span></div>' +
      '<div class="winner-total">' + money(p.score) + "</div>" +
      (potAwardO ? '<div class="winner-sub pot-line">' + esc(potAwardLine(potAwardO)) + "</div>" : "") +
      (titleSubO ? '<div class="winner-sub">' + titleSubO + "</div>" : "") +
      (seasonWonO ? '<div class="winner-sub season-line">AND WITH IT, THE SEASON — ' + esc(seasonWonO.champion.toUpperCase()) + " TAKES THE GILDED CUP · " + esc(seasonWonO.name) + "</div>" : "") +
      (sFinaleLineO ? '<div class="winner-sub series-line' + (sNightWonO ? " night-won" : "") + '">' + esc(sFinaleLineO) + "</div>" : "") +
      '<span class="gold-seal" aria-hidden="true"><svg class="wheel-emblem emblem-seal" viewBox="0 0 120 120"><use href="#emblem"></use></svg></span></div>' +
      '<div class="sterling-zone"><div class="bubble bubble-finale">Sealed with a kiss of confetti — the hour is yours, ' + esc(p.name) + ".</div>" +
      sterlingSVG("present", "sterling sterling-lg") + "</div></div>" +
      tieNote +
      '<div class="podium-row finale-row">' + pods + "</div>" +
      reportHTMLO +
      /* Surfacing pass (2026-11-13): the online finale says who
         settled it — the room's referee, from the server's own
         ledger. The table finale needs no such line: its host
         tapped every verdict in by hand, in the open. */
      '<div class="og-ref-note">Settled by the room\u2019s referee \u2014 every figure on this card comes from the server\u2019s own ledger.</div>' +
      '<div class="finale-btns"><button class="btn-gold" id="ogAgain">REMATCH</button>' +
      '<button class="btn-ghost" id="ogShareNight">SHARE THE NIGHT</button>' +
      '<button class="btn-ghost" id="ogLobby">BACK TO LOBBY</button></div></div>');
    Snd.play("finale");
    startLeaves();
    buildBulbs(document.querySelector(".finale-marquee"));
    finaleCeremony();
    $("ogShareNight").addEventListener("click", function () { openShareNight(); });
    $("ogAgain").addEventListener("click", function () { ogRematch(); });
    $("ogLobby").addEventListener("click", function () { stopLeaves(); ogTeardown(); showScreen("scr-title"); });
  }
  /* Programme pass 4 — the online rematch. The room stays
     together: the host asks the referee for a new show in the
     SAME room ({t:'new_show'} — this pass's one room-level
     addition; the server resets its per-show state and advances
     the room's show counter), and this screen deals a fresh show
     over the same seats. Nobody rejoins and nobody re-enters a
     code: the pads learn from their snapshots that the room is at
     a new show and flow on with it. With no player
     still CONNECTED there is no table to rematch with — the room
     still resets (its phase must leave 'ended' before the lobby
     can run another show at all), and the host returns to the
     room's own lobby with Sterling's explanation, to gather
     whoever is coming. */
  function ogRematch() {
    if (!OG || OG.phase !== "over") return;
    stopLeaves();
    ogSend({ t: "new_show" });
    var connected = OG.players.filter(function (p) { return p && p.connected; });
    if (connected.length < 1) {
      OG.started = false; OG.script = null; OG.decider = null;
      OG.seriesCtx = null; OG.seriesLine = null; OG.goldTease = null;
      ogLobbyNote = authoredLine("scattered");
      ogShowLobby();
      ogSaveHostShow(); /* the save now describes a lobby, not a finale */
      return;
    }
    ogCastOverride = connected.map(function (p) { return p.name; });
    ogBeginShow();
  }
  $("btnCreateRoom").addEventListener("click", function () { Snd.ensure(); ogCreate(); });
  $("btnRejoinRoom").addEventListener("click", function () {
    var sv = ogSavedHost();
    if (sv) { Snd.ensure(); ogJoinRoom(sv.code, sv.hostToken, sv); }
  });

  /* ================= player (online podium) ================= */
  var JP = null;
  function jpSaved() { try { return JSON.parse(localStorage.getItem("gh_player") || "null"); } catch (e) { return null; } }
  /* THE FACE PASS: the pad's mark is the medallion of its own
     name and seat — nothing to pick, nothing to send */
  function jpOwnMedallion() {
    var me = jpMe();
    var nm = (me && me.name) || (JP && JP.name) || "?";
    return medallionSVG(nm, JP && JP.seat != null ? JP.seat : 0);
  }
  /* the room a deep link (?room= / ?code=) prefilled, if any — when
     it differs from the saved seat's room, the two doors on the join
     screen must say they lead to different rooms (fix #10) */
  var jpDeepRoom = null;
  function paintJoinPanel() {
    var sv = jpSaved(), b = $("btnResumePlayer");
    if (!b) return;
    b.classList.toggle("hidden", !sv);
    if (sv) {
      b.textContent = "REJOIN AS " + (sv.name || "PLAYER") + " · ROOM " + sv.code +
        (jpDeepRoom && jpDeepRoom !== sv.code ? " — A DIFFERENT ROOM" : "");
    }
  }
  function jpSetConn(txt, warn) {
    var c = $("jpConn"); if (!c) return;
    c.textContent = txt; c.classList.toggle("warn", !!warn);
  }
  function jpToast(msg) {
    var t = $("jpToast"); if (!t) return;
    t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(jpToast._t);
    jpToast._t = setTimeout(function () { t.classList.add("hidden"); }, 2600);
  }
  function jpSend(o) { if (JP && JP.ws && JP.ws.readyState === 1) { try { JP.ws.send(JSON.stringify(o)); return true; } catch (e) {} } return false; }
  function jpConnect(code, name, reclaimToken) {
    jpTeardown();
    JP = {
      code: code, name: name || "", seat: null, reclaimToken: reclaimToken || null,
      ws: null, snap: null, offset: 0, dead: false, welcomed: false,
      backoff: 1000, tickInt: null, betSel: 1, sentNum: null, sentBet: null,
      factAbout: null // Pass 13: the fact card's chosen subject seat (null until tapped; the snapshot's yourFact is the fallback)
    };
    showScreen("scr-join");
    $("jpRoom").textContent = "ROOM " + code;
    jpSetConn("JOINING…", true);
    $("jpMain").innerHTML = '<div class="jp-card"><div class="jp-phaseword" id="jpPhaseWord">JOINING</div><div class="jp-hi">Joining the room…</div><p class="jp-sub">Finding your podium.</p></div>';
    jpPaintClock();
    JP.tickInt = setInterval(jpTick, 250);
    jpOpenSocket();
    WakeLock.sync(); /* joined a room (waiting + playing): stay awake */
  }
  function jpOpenSocket() {
    if (!JP || JP.dead) return;
    var ws;
    try { ws = new WebSocket(wsBase() + "/room/" + JP.code); } catch (e) { jpScheduleReconnect(); return; }
    JP.ws = ws;
    ws.onopen = function () {
      var hello = JP.reclaimToken
        ? { t: "hello", role: "player", reclaimToken: JP.reclaimToken, name: JP.name || undefined }
        : { t: "hello", role: "player", name: JP.name };
      jpSend(hello);
    };
    ws.onmessage = function (ev) { var m; try { m = JSON.parse(ev.data); } catch (e) { return; } jpOnMsg(m); };
    ws.onclose = function () {
      if (!JP || JP.dead) return;
      JP.welcomed = false;
      jpSetConn("REJOINING…", true);
      jpScheduleReconnect();
    };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }
  function jpScheduleReconnect() {
    if (!JP || JP.dead) return;
    var d = JP.backoff; JP.backoff = Math.min(JP.backoff * 2, 5000);
    setTimeout(function () { if (JP && !JP.dead) jpOpenSocket(); }, d);
  }
  function jpTeardown() {
    if (!JP) return;
    JP.dead = true;
    if (JP.tickInt) clearInterval(JP.tickInt);
    if (JP.ws) { try { JP.ws.close(); } catch (e) {} }
    JP = null;
    WakeLock.sync(); /* left the room: release the screen */
  }
  /* G6 — Cut Two, Previewed, on the pad. Holding the pad's CUT
     TWO asks the room for the pair its spend would cut — committed
     server-side at publish, answered to this pad alone — and the
     ghost lives only on this pad's own answer list: the big screen
     ghosts nothing, other pads ghost nothing, and the hold itself
     broadcasts nothing (one unicast question, one unicast answer).
     The reply is honoured only while the hold that asked is still
     down on the same question; a late answer is read and dropped. */
  function jpCutGhostApply() {
    if (!JP || !JP._cutHold || !JP._cutPreview) return;
    if (JP._cutPreview.qid !== JP._cutHold.qid) return;
    document.querySelectorAll(".jp-ans").forEach(function (b) {
      var i = parseInt(b.getAttribute("data-pick"), 10);
      b.classList.toggle("cutghost", JP._cutPreview.indices.indexOf(i) >= 0);
    });
  }
  function jpCutGhostClear() {
    if (JP) { JP._cutHold = null; JP._cutPreview = null; }
    document.querySelectorAll(".jp-ans.cutghost").forEach(function (b) { b.classList.remove("cutghost"); });
  }
  function jpWirePadCut(btn, qid) {
    wireCutHold(btn, {
      show: function () {
        if (!JP) return;
        JP._cutHold = { qid: qid };
        jpSend({ t: "cut_preview", qid: qid });
      },
      hide: jpCutGhostClear,
      spend: function () {
        Snd.ensure();
        JP._cutSentQid = qid;
        jpSend({ t: "cuttwo", qid: qid });
      }
    });
  }
  function jpOnMsg(m) {
    if (!JP) return;
    if (m.t === "cut_preview") {
      if (JP._cutHold && JP._cutHold.qid === m.qid && Array.isArray(m.indices)) {
        JP._cutPreview = { qid: m.qid, indices: m.indices.slice() };
        jpCutGhostApply();
      }
      return;
    }
    if (m.t === "welcome") {
      JP.seat = m.seat;
      if (m.reclaimToken) JP.reclaimToken = m.reclaimToken;
      JP.welcomed = true; JP.backoff = 1000;
      try { localStorage.setItem("gh_player", JSON.stringify({ code: JP.code, reclaimToken: JP.reclaimToken, name: JP.name })); } catch (e) {}
      /* the remembered name: a successful join keeps just the name
         on the device so the join screen can prefill it next time
         (the room code is never stored here — gh_player above is
         the separate seat-reclaim record) */
      if (JP.name) { try { localStorage.setItem("gh_name", JP.name); } catch (e) {} }
      jpSetConn("IN THE ROOM", false);
      paintJoinPanel();
      return;
    }
    if (m.t === "error") {
      if (!JP.welcomed && /Seat is taken/.test(m.msg || "")) {
        /* Pass 7: the room still holds this seat's earlier
           connection (an older room build, or the zombie hasn't
           cleared) — never dead-end on the podium card. Close
           and let the reconnect loop re-hello until it lands;
           on a current room the rebind seats the first retry. */
        jpToast("That seat is still held by your earlier connection — rejoining…");
        try { JP.ws.close(); } catch (e) {}
        return;
      }
      if (!JP.welcomed && /Seat not found|Room is full/.test(m.msg || "")) {
        try { localStorage.removeItem("gh_player"); } catch (e) {}
        jpTeardown();
        showScreen("scr-title");
        setMode("join");
        var st = $("joinStatus");
        st.classList.add("err");
        st.textContent = (m.msg || "Couldn't join.") + " Check the code with your host.";
        paintJoinPanel();
        return;
      }
      jpToast(m.msg || "That didn't land.");
      return;
    }
    if (m.t === "counts") {
      if (!JP.snap) return;
      if (JP.snap.question && m.qid === JP.snap.question.qid) JP.snap.question.answersIn = m.answersIn;
      if (JP.snap.bet && m.qid === JP.snap.bet.qid) JP.snap.bet.betsIn = m.betsIn;
      var c = $("jpCount");
      if (c) {
        var q = JP.snap.question;
        var denom = (q && q.decider) ? (q.eligible || []).length : JP.snap.players.filter(Boolean).length;
        c.textContent = (m.answersIn || 0) + " / " + denom + " IN";
      }
      return;
    }
    if (m.t === "state") {
      var prevQid = JP.snap && JP.snap.question ? JP.snap.question.qid : null;
      JP.snap = m.state;
      /* G4: a state snapshot that carries this pad's own standing
         answer is the one moment the room's count provably
         includes it — jpToYouCtx may subtract one from that
         question's count, and from no other */
      if (m.state.question && (m.state.yourPick != null || m.state.yourNum != null)) JP._toyouCountedQid = m.state.question.qid;
      /* the clock offset anchors when a question first appears and is
         HELD while that question runs: a state snapshot re-sent mid-
         question (above all the reconnect/resync snapshot) must not
         restart the pad's clocks at a full window */
      if (m.state.question && m.state.question.qid !== prevQid) JP.offset = m.state.question.openedAt - Date.now();
      jpRender();
      return;
    }
    /* counts / accepted / cut / reveal / ended: the state snapshot that
       follows carries everything the podium needs */
  }
  /* a category the pad genuinely can't place (a fallback pad whose
     question never resolved) degrades to neutral gold, never to
     another category's colours */
  var JP_GOLD = { hi: "#F6EBCB", mid: "#E2B76B", lo: "#DFAF63", sh: "#A5853F", rgb: "255,185,58", tx: "#431A04" };
  function jpApplyCat(cat) {
    var known = !!CATSTYLE[cat];
    var cs = known ? catStyle(cat) : JP_GOLD, g = $("scr-join");
    if (!g) return;
    g.style.setProperty("--cat", cs.mid);
    g.style.setProperty("--cat-hi", cs.hi);
    g.style.setProperty("--cat-lo", cs.lo);
    g.style.setProperty("--cat-sh", cs.sh);
    g.style.setProperty("--cat-rgb", cs.rgb);
    g.style.setProperty("--cat-shi", cs.shi || cs.hi);
    g.style.setProperty("--cat-smid", cs.smid || cs.mid);
    g.style.setProperty("--cat-tx", known ? (CATTX[cat] || "#FFF6E8") : JP_GOLD.tx);
    g.classList.add("cat-on");
  }
  /* Design pass item 2 — the pad clock. The drain line and the phase
     word are DERIVED from the snapshot and the server's timestamps on
     every paint, never accumulated, so a reconnect or a resync lands
     on the true fraction and the true word at once.
     Timing source: the state snapshot's question {openedAt, deadline,
     windowMs}; JP.offset maps pad time onto server time — anchored
     when a question first appears and held while it runs (jpOnMsg),
     the same arithmetic jpTick has always used for the in-pad bar and
     the seconds pill. The bet snapshot
     carries NO deadline — the host closes betting by publishing the
     question, and the server stamps nothing for the bet window — so
     the bet phase is never drained: the line rests full and dim and
     the word carries the moment instead. */
  function jpPhaseWord() {
    if (!JP) return "";
    var s = JP.snap;
    if (!s || JP.seat == null) return "JOINING";
    if (s.phase === "lobby") return "IN THE LOBBY";
    if (s.phase === "bet") return "YOUR BET";
    if (s.phase === "invent") return "INVENT A LIE";
    if (s.phase === "answer") {
      var q = s.question;
      if (!q || JP._blind) return "WATCH THE SCREEN";
      /* the Decider owns its word on every pad it touches */
      if (q.decider && (q.eligible || []).indexOf(JP.seat) < 0) return "THE DECIDER";
      var answered = q.kind === "num"
        ? (s.yourNum != null || (JP.sentNum && JP.sentNum.qid === q.qid))
        : s.yourPick != null;
      if (answered) return "LOCKED IN";
      return q.kind === "num" ? "YOUR NUMBER" : "ANSWER";
    }
    if (s.phase === "intermission") return "THE INTERMISSION";
    if (s.phase === "reveal") return (s.lastReveal && s.lastReveal.decider) ? "THE DECIDER" : "THE VERDICT";
    if (s.phase === "ended") return "ENDED";
    return "";
  }
  function jpClockState() {
    if (!JP || !JP.snap) return null;
    var s = JP.snap;
    if (s.phase !== "answer" || !s.question) return null;
    var q = s.question;
    if (!q.windowMs || q.deadline == null) return null;
    var rem = q.deadline - (Date.now() + JP.offset);
    if (rem < 0) rem = 0;
    return { frac: Math.min(1, rem / q.windowMs), rem: rem };
  }
  function jpPaintClock() {
    if (!JP) return;
    var fill = $("jpClockFill");
    if (fill) {
      var cs = jpClockState();
      if (!cs) { fill.style.width = "100%"; fill.classList.add("idle"); fill.classList.remove("low"); }
      else {
        fill.style.width = (cs.frac * 100) + "%";
        fill.classList.remove("idle");
        /* Pass N2 — Calm Table: the pad's bar keeps draining on
           the room's real window but never takes its danger
           colour — the room's rules, read off this pad's own
           snapshot, are the manner of the whole room */
        fill.classList.toggle("low", cs.rem < 5000 && !(JP.snap && JP.snap.rules && JP.snap.rules.calmTable));
      }
    }
    var w = $("jpPhaseWord");
    if (w) { var t = jpPhaseWord(); if (t && w.textContent !== t) w.textContent = t; }
  }
  function jpMe() { return JP && JP.snap && JP.seat != null ? JP.snap.players[JP.seat] : null; }
  /* tonight's special is not in the bank: for a "nightly." qid the pad
     fetches the same served question from the nightly worker (its
     answer order is date-seeded, identical on every phone). Until the
     fetch lands — or if it never does — the pad falls back to four
     numbered buttons and the show screen carries the wording, so the
     pad is never dead and a pick always works. */
  var jpNightly = { qid: null, data: null };
  function jpNightlyFor(qid) {
    if (jpNightly.qid !== qid) {
      jpNightly = { qid: qid, data: null };
      if (!LIVE_OK) return null;
      fetchJSON(NIGHTLY_URL + "/tonight", null, 2500).then(function (j) {
        if (jpNightly.qid !== qid) return;
        if (validServed(j)) jpNightly.data = j.question;
        if (JP && !JP.dead) jpRender();
      });
    }
    return jpNightly.data;
  }
  function jpQuestionData() {
    var q = JP.snap && JP.snap.question;
    if (!q) return null;
    var p = ogParseQid(q.qid);
    if (!p) {
      if (/^nightly\.\d{4}-\d{2}-\d{2}\.[0-9a-z]+$/.test(String(q.qid || ""))) {
        var sv = jpNightlyFor(q.qid);
        if (sv) return { q: q, bank: { q: sv.q, why: sv.why || "", cat: sv.cat }, opts: { answers: sv.a.slice(), correctIdx: sv.correct, cutIndices: [] } };
        return {
          q: q,
          bank: { q: "Tonight's Gilded Question — eyes on the show screen", why: "", cat: q.category },
          opts: { answers: ["Answer 1", "Answer 2", "Answer 3", "Answer 4"], correctIdx: -1, cutIndices: [] },
          nightlyPad: true
        };
      }
      if (/^roomq\./.test(String(q.qid || ""))) {
        /* Pass 13: a planted question's face rides the snapshot
           — the room carries it on the record because no bank
           holds it. The correctIdx is never among it */
        if (q.roomText && Array.isArray(q.roomAnswers) && q.roomAnswers.length) {
          return { q: q, bank: { q: q.roomText, why: "", cat: q.category, diff: "medium" }, opts: { answers: q.roomAnswers.slice(), correctIdx: -1, cutIndices: [] } };
        }
        return {
          q: q,
          bank: { q: "A question from this room — eyes on the show screen", why: "", cat: q.category },
          opts: { answers: ["Answer 1", "Answer 2", "Answer 3", "Answer 4"], correctIdx: -1, cutIndices: [] },
          nightlyPad: true
        };
      }
      return null;
    }
    if (!BANK[p.bankId]) return null;
    var bank = BANK[p.bankId];
    var d = { q: q, bank: bank, opts: null };
    if (q.kind === "bluff") {
      /* THE BLUFF: the pad cannot rebuild these answers from the
         bank — the room invented them. The snapshot carries the
         dealt texts; authorship arrives only with the reveal */
      d.opts = { answers: (q.options || []).slice(), correctIdx: -1, cutIndices: [] };
    }
    else if (q.kind !== "num") d.opts = ogOptsFor(bank, p.seed);
    return d;
  }
  /* G2: the pad's stakes context, computed from what this pad
     already holds — the snapshot's PUBLIC scores, and an award
     rebuilt from public facts only: the bank entry's own base
     value, the round's multiplier, and the Headline's public
     double. The snapshot's effective figures are never used for
     this: on a golden question they carry the secret double, and
     a ribbon priced at double would leak the gold to the one
     screen that must never know. A pad whose question carries no
     bank difficulty (the nightly special's blind fallback) prices
     at zero and wears nothing — the big screen remains the shared
     truth. The Big Finish's remaining money is counted at each
     seat's Long Shot cap from the same public scores; the pad's
     place in the round is read off its qid's sequence number */
  function jpStakeCtx(d, s) {
    var scores = s.players.map(function (p) { return p ? p.score : null; });
    var round = (d.q && d.q.round) || 0;
    if (d.q && d.q.decider) return { scores: scores, round: round, decider: true };
    if (round === 3) {
      var pr = ogParseQid(d.q.qid);
      var qi = pr ? Math.max(0, Math.min(R3_COUNT - 1, pr.seq - (R1_COUNT + R2_COUNT + 1))) : 0;
      var left = R3_COUNT - qi;
      var san = s.players.map(function (pl) { return pl ? { score: pl.score } : { score: 0 }; });
      return { scores: scores, round: 3, bigFinish: true,
        remaining: s.players.map(function (pl, i) { return pl ? left * longShotCap(san, i) * 100 : 0; }) };
    }
    if (!d.bank || !BASE_VALUES[d.bank.diff]) return { scores: scores, round: round, award: 0 };
    var award = BASE_VALUES[d.bank.diff] * (round === 2 ? 2 : 1) * (d.q.headline ? 2 : 1);
    return { scores: scores, round: round, award: award };
  }
  /* G4: YOUR NUMBER, PERSONALLY — the pad's question card prices
     the question to its holder: TO YOU is what THIS player banks
     if they lock in correctly at this moment, composed from the
     settlement's own rules and only public facts. The full value
     is rebuilt exactly as jpStakeCtx rebuilds it — the bank
     entry's own base, the round multiplier, the Headline's public
     double — and NEVER from the snapshot's effective figures,
     which carry the Golden double: a masked Golden prices at its
     public figure here, as everywhere. The drain is the
     settlement's own: Math.round(full x (1 - 0.5 x elapsed)),
     the figure the referee stops the clock on. The flat extras
     ride as segments, each faithful to its rule: the streak's
     bonus (base $25 x the round) when this player's own run
     (the snapshot's per-player
     streak) makes their next bank the one that reaches three —
     MCQ only, guess kinds are neutral and never earn it; the
     quick-draw's bonus (base $50 x the round) as FIRST IN, shown only while it is still
     this pad's to take — the pad learns lock-ins as counts, never
     correctness or order, so the moment another seat's answer is
     in, FIRST IN can no longer be promised and the segment
     leaves. A Big Finish question prices at the player's own bet
     x $100 (an unplaced bet is settlement's default one chip).
     A guess question prices the pot figure the closest number
     takes, with no segments. The Decider banks $0 by design, so
     it wears no price at all; a question this pad cannot price
     from public facts (the nightly special, whose served shape
     carries no bank difficulty) wears none either — the big
     screen remains its truth, as with the stakes ribbon. */
  function jpToYou(ctx, frac) {
    if (!ctx || ctx.decider) return null;
    var guess = ctx.kind === "num";
    var base;
    if (ctx.betted) {
      base = (ctx.myBet != null ? ctx.myBet : 1) * 100;
    } else {
      if (!BASE_VALUES[ctx.diff]) return null;
      var full = BASE_VALUES[ctx.diff] * (ctx.round === 2 ? 2 : 1) * (ctx.headline ? 2 : 1);
      var f = Math.max(0, Math.min(1, frac || 0));
      base = Math.round(full * (1 - 0.5 * f));
    }
    var qd = !guess && (ctx.othersIn || 0) === 0;
    var qdAmt = QUICK_DRAW_BONUS * (ctx.round || 1);
    /* Subtraction Pass I (2026-11-23): the price once carried a
       streak segment — streaks no longer pay, so the ticker names
       the base and the quick-draw only */
    return { base: base, qd: qd, guess: guess, qdAmt: qdAmt,
      total: base + (qd ? qdAmt : 0) };
  }
  function jpToYouFormat(comp) {
    var t = "TO YOU: " + money(comp.total);
    if (comp.qd) t += " · FIRST IN " + mplus(comp.qdAmt || QUICK_DRAW_BONUS);
    return t;
  }
  /* the composition's inputs, read off what this pad already
     holds: the question view and this player's own snapshot
     fields. myIn is this pad's own lock-in (its standing pick or
     sent number). othersIn is every OTHER seat's standing
     answer, and getting it right turns on one subtlety: the
     room's count and this pad's own pick are only a consistent
     pair inside a server state snapshot — the tap handler echoes
     the pick locally at once, tens of milliseconds before the
     room's count can include it, so a pad that subtracted its
     own pick from a count that never contained it would keep
     promising FIRST IN to a second locker. JP._toyouCountedQid
     names the question whose count, as last confirmed by a
     state snapshot carrying this pad's own answer, already
     includes it; only then is one subtracted. */
  function jpToYouCtx(d, s) {
    var q = d.q, me = jpMe();
    var myIn = q.kind === "num"
      ? (s.yourNum != null || (JP.sentNum && JP.sentNum.qid === q.qid))
      : s.yourPick != null;
    return { qid: q.qid, kind: q.kind, round: q.round || 0, headline: !!q.headline,
      decider: !!q.decider, betted: !!q.betted, diff: d.bank ? d.bank.diff : null,
      myStreak: me ? (me.streak || 0) : 0,
      myBet: s.yourBet != null ? s.yourBet : null,
      myIn: myIn, othersIn: Math.max(0, (q.answersIn || 0) - (JP._toyouCountedQid === q.qid ? 1 : 0)) };
  }
  /* the elapsed fraction on the snapshot's own window, the same
     arithmetic jpTick drains the bar by */
  function jpToYouFrac(q) {
    if (!q || !q.windowMs || q.deadline == null) return 0;
    var rem = q.deadline - (Date.now() + JP.offset);
    if (rem < 0) rem = 0;
    return Math.min(1, Math.max(0, 1 - rem / q.windowMs));
  }
  /* the line for a render: a frozen line (this pad locked in on
     this question) stands exactly as it froze; a live line is
     composed fresh, and the paint that first finds this pad
     locked in freezes it — the price at the lock-in instant is
     the locked truth the reveal will prove. */
  function jpToYouText(d, s) {
    var q = d.q;
    if (JP._toyouFrozen && JP._toyouFrozen.qid === q.qid) return JP._toyouFrozen.text;
    var ctx = jpToYouCtx(d, s);
    JP._toyouCtx = ctx;
    var comp = jpToYou(ctx, jpToYouFrac(q));
    if (!comp) return null;
    var text = jpToYouFormat(comp);
    if (ctx.myIn) JP._toyouFrozen = { qid: q.qid, text: text };
    return text;
  }
  /* the tick's repaint: rides jpTick, no new timer. The cached
     ctx's static facts stand; only the volatile fields are
     refreshed from the snapshot this pad already holds, so the
     tick allocates nothing per pass. */
  function jpToYouTick() {
    var el = $("jpToYou");
    if (!el || !JP || !JP.snap || JP.snap.phase !== "answer" || !JP.snap.question) return;
    var s = JP.snap, q = s.question;
    if (JP._toyouFrozen && JP._toyouFrozen.qid === q.qid) {
      if (el.textContent !== JP._toyouFrozen.text) el.textContent = JP._toyouFrozen.text;
      return;
    }
    var ctx = JP._toyouCtx;
    if (!ctx || ctx.qid !== q.qid) return;
    var me = jpMe();
    var myIn = q.kind === "num"
      ? (s.yourNum != null || (JP.sentNum && JP.sentNum.qid === q.qid))
      : s.yourPick != null;
    ctx.myIn = myIn;
    ctx.othersIn = Math.max(0, (q.answersIn || 0) - (JP._toyouCountedQid === q.qid ? 1 : 0));
    ctx.myStreak = me ? (me.streak || 0) : 0;
    ctx.myBet = s.yourBet != null ? s.yourBet : null;
    var comp = jpToYou(ctx, jpToYouFrac(q));
    if (!comp) return;
    var text = jpToYouFormat(comp);
    if (myIn) JP._toyouFrozen = { qid: q.qid, text: text };
    if (el.textContent !== text) el.textContent = text;
  }
  /* the identity bar rides every control phase: your face, your
     colour, your name, your money — this pad belongs to one person */
  function jpIdBar(secs) {
    var me = jpMe();
    /* the identity bar as a mini podium: medallion, name, standing
       place on a medal disc, your money, the clock */
    var place = 1;
    if (me && JP.snap) JP.snap.players.forEach(function (p) { if (p && p.score > me.score) place++; });
    var ord = ["1ST", "2ND", "3RD", "4TH"][place - 1] || (place + "TH");
    return '<div class="jp-id" style="--me:' + PCOLORS[JP.seat] + '">' +
      '<span class="jp-id-ava">' + jpOwnMedallion() + "</span>" +
      '<span class="jp-id-idcol"><span class="jp-id-name">' + esc(me ? me.name : (JP.name || "Player")) + '</span>' +
      '<span class="jp-phaseword" id="jpPhaseWord">' + jpPhaseWord() + "</span></span>" +
      '<span class="jp-id-place p' + Math.min(place, 4) + '">' + ord + "</span>" +
      '<span class="jp-id-score">' + money(me ? me.score : 0) + "</span>" +
      (secs ? '<span class="jp-id-secs" id="jpSecs"></span>' : "") + "</div>";
  }
  /* ---------- Finding F2 (2026-11-20): the pad's name fit ----------
     The identity bar rides every pad phase, but only the answering
     phases carry the countdown pill — and the pill's ~86px comes
     straight out of the name's column, so on the answer and bet
     screens a long name ellipsized in its own bar (drive-padscreens:
     a 14-char name cut on exactly those two screens, whole on the
     lobby, reveal and ended screens). fitPadName steps the name
     down until its ink fits the column; a name still too wide at
     the floor is marked .wrapped and stratum 12 breaks it to two
     lines inside the column. jpRender is wrapped so the fit runs
     after EVERY render, whichever phase branch painted the bar. */
  function fitPadName() {
    var nm = document.querySelector("#scr-join .jp-id-name");
    if (!nm) return;
    nm.style.fontSize = ""; nm.classList.remove("wrapped");
    var size = parseFloat(getComputedStyle(nm).fontSize) || 0, guard = 0;
    /* Defect 12 (2026-12-02 audit, V10): the floor drops from 12
       to 9 — on the portrait answering screens the countdown pill
       and a full-size score leave the name column only ~60px, so
       even the 12px floor left a max-length (14-char) name to the
       .wrapped two-line break, mid-word ("Alexandri / naMax").
       Stratum 10's Defect 12 block reclaims the bar's dead space
       (gaps 12->6, side padding 14/10->8/6) for a ~94px column,
       and at that width the step-down lands a 14-char name whole
       on one line at ~10px; .wrapped survives only as the last
       resort for pathological all-wide-glyph names. The guard
       rises to 40 steps so the wider start sizes can reach the
       new floor. The old +1 tolerance goes too: this span carries
       text-overflow:ellipsis, so ANY scrollWidth past clientWidth
       paints the ellipsis — at the tolerance's edge the fitted
       name read "AlexandrinaM..." (and the bet bar's name, one
       pixel over, ellipsised the same way). The fit now steps
       until the ink is truly inside the column. */
    while (nm.scrollWidth > nm.clientWidth && size > 9 && guard++ < 40) { size -= 0.5; nm.style.fontSize = size + "px"; }
    if (nm.scrollWidth > nm.clientWidth) nm.classList.add("wrapped");
  }
  function jpRender() { jpRenderInner(); fitPadName(); }
  function jpRenderInner() {
    if (!JP) return;
    /* pass 7: a render that leaves the reveal lands the hop's
       coins with the card they belonged to */
    if (!JP.snap || JP.snap.phase !== "reveal") jpClearCoins();
    var main = $("jpMain");
    var numKeep = null, numFocus = false;
    var oldNum = $("jpNum");
    if (oldNum) { numKeep = oldNum.value; numFocus = document.activeElement === oldNum; }
    var s = JP.snap;
    if (!s || JP.seat == null) {
      main.innerHTML = '<div class="jp-card"><div class="jp-phaseword" id="jpPhaseWord">JOINING</div><div class="jp-hi">Joining the room…</div><p class="jp-sub">Finding your podium.</p></div>';
      jpPaintClock();
      return;
    }
    JP._blind = false;
    var me = jpMe();
    /* G6: a hold belongs to one question in its answer phase — a
       snapshot for any other question (or none) retires it whole */
    if (JP._cutHold && (!s || s.phase !== "answer" || !s.question || s.question.qid !== JP._cutHold.qid)) jpCutGhostClear();
    var myName = me ? me.name : (JP.name || "Player");
    if (s.phase === "lobby" || s.phase === "bet" || s.phase === "ended" || s.phase === "intermission") $("scr-join").classList.remove("cat-on");
    if (s.phase === "lobby") {
      /* The minimal pad (Jimmy's word, 2026-11-11): the phone is a
         controller, the TV is the show. The lobby hero is identity
         only — your face, your name, your colour — plus the one
         state line a returning pad needs (a rematch means a later
         show in this same room, no rejoin). The rules card and the
         room's roster live on the big screen's lobby now. */
      main.innerHTML = '<div class="jp-hero" style="--me:' + PCOLORS[JP.seat] + '">' +
        '<div class="jp-hero-ava">' + jpOwnMedallion() + "</div>" +
        '<div class="jp-herotag">THAT\'S YOU</div>' +
        '<div class="jp-heroname">' + esc(myName) + "</div>" +
        '<div class="jp-colorband"></div>' +
        /* Pass 7: one quiet roster line under the hero — who
           else is at the table and whether they're ready. The
           minimal pad keeps its identity hero; the full roster
           still lives on the big screen. */
        '<div class="jp-roster">' + (function () {
          var others = (s.players || []).map(function (p, i) { return p && i !== JP.seat ? { p: p, i: i } : null; }).filter(Boolean);
          if (!others.length) return '<span class="jp-roster-wait">You\'re the first here — the table fills as phones join.</span>';
          return others.map(function (o) {
            return '<span class="jp-roster-p' + (o.p.connected ? "" : " away") + '"><span class="jp-roster-dot" style="--c:' + PCOLORS[o.i] + '">' + esc((o.p.name || "?").charAt(0).toUpperCase()) + '</span>' + esc(o.p.name) + (o.p.ready ? " ✓" : "") + '</span>';
          }).join("");
        })() + '</div>' +
        '<div class="jp-phaseword" id="jpPhaseWord">IN THE LOBBY</div>' +
        (s.showSeq >= 2 ? '<div class="jp-rematch">★ REMATCH — SHOW ' + s.showSeq + '<span>THE TABLE STAYS TOGETHER</span></div>' : "") +
        '<p class="jp-sub">Watch the big screen — when a question lands,<br>this pad becomes your answer buttons.</p>' +
        /* Pass 8: the pad's lobby word — when every phone in the
           room is ready, Sterling starts the show himself */
        '<button class="btn-gold jp-ready" id="jpReady">' + (me && me.ready ? "READY ✓ — TAP TO TAKE IT BACK" : "I'M READY") + "</button>" +
        '<p class="jp-sub">' + (me && me.ready ? "You're in. The show starts when every phone is ready." : "Tap when you're set — the show starts when every phone is ready.") + "</p>" +
        /* Pass 13: the fact card — one true thing about somebody
           here, written on this phone, for Sterling to plant in
           Round 2. Optional; one per player, replaceable while
           the lobby stands; the chips name the seated players */
        '<div class="jp-factcard">' +
        '<div class="jp-factlabel">ABOUT THIS ROOM</div>' +
        '<p class="jp-sub">One true thing about somebody here. Sterling may deal it in Round 2 — and the room guesses who it&rsquo;s about.</p>' +
        '<input id="jpFactIn" class="jp-num" type="text" maxlength="90" autocomplete="off" placeholder="Finish the sentence: has&hellip; once&hellip; can&hellip;" value="' + (s.yourFact ? esc(s.yourFact.text) : "") + '">' +
        '<div class="jp-factwho" id="jpFactWho">' + (s.players || []).map(function (pp, ii) {
          if (!pp) return "";
          var selF = JP.factAbout != null ? JP.factAbout === ii : !!(s.yourFact && s.yourFact.subject === ii);
          return '<button class="jp-factchip' + (selF ? " sel" : "") + '" data-seat="' + ii + '">' + esc(pp.name) + (ii === JP.seat ? " (you)" : "") + "</button>";
        }).join("") + "</div>" +
        '<div class="jp-numstate" id="jpFactState">' + (s.yourFact ? "STERLING HAS IT · <b>" + esc(s.yourFact.text) + "</b> — send again to change it" : "NOTHING FROM YOU YET — IT&rsquo;S OPTIONAL") + "</div>" +
        '<button class="btn-gold jp-sendbig" id="jpFactSend">' + (s.yourFact ? "UPDATE YOUR FACT" : "GIVE IT TO STERLING") + "</button></div>" +
        '<button class="btn-ghost jp-leave" id="jpLeave">LEAVE ROOM</button></div>';
    } else if (s.phase === "bet") {
      var effBet = s.yourBet != null ? s.yourBet : (JP.sentBet && s.bet && JP.sentBet.qid === s.bet.qid ? JP.sentBet.chips : null);
      var betCap = s.bet && Number.isInteger(s.bet.yourCap) ? Math.max(1, Math.min(5, s.bet.yourCap)) : 3;
      var cur = effBet != null ? effBet : JP.betSel;
      JP.betSel = Math.max(1, Math.min(betCap, cur || 1));
      main.innerHTML = '<div class="jp-pad">' + jpIdBar(false) +
        '<div class="jp-betmid"><div class="jp-betlabel">THE BIG FINISH · YOUR BET</div>' +
        (betCap > 3 ? '<div class="jp-longshot">LONG SHOT · RIDE UP TO ' + betCap + ' CHIPS</div>' : "") +
        '<div class="jp-chipstack" id="jpChipStack"></div>' +
        '<div class="jp-betamt" id="jpBetAmt"></div>' +
        /* GAME PAD PASS (2026-12-04): one-tap chip buttons for the
           standard bets; the steppers stay for long-shot caps */
        '<div class="jp-betchips" id="jpBetChips">' + [1, 2, 3].filter(function (n) { return n <= betCap; }).map(function (n) { return '<button class="jp-betchip" data-chips="' + n + '">' + n + (n === 1 ? " CHIP" : " CHIPS") + "</button>"; }).join("") + "</div>" +
        '<div class="jp-betrow"><button class="jp-step" id="jpBetMinus" aria-label="One chip less">−</button>' +
        '<button class="jp-step" id="jpBetPlus" aria-label="One chip more">+</button></div></div>' +
        '<button class="btn-gold jp-lockbtn" id="jpBetLock">' + (effBet != null ? "CHANGE MY BET" : "LOCK IN MY BET") + "</button>" +
        (effBet != null ? '<div class="jp-betstate">BET IN · <b>' + effBet + (effBet === 1 ? " CHIP" : " CHIPS") + "</b> — change it any time before the question</div>" : '<div class="jp-betstate">SECRET UNTIL THE REVEAL · A CHIP IS $100</div>') +
        "</div>";
      var paintBet = function () {
        var stack = $("jpChipStack"), amt = $("jpBetAmt");
        if (stack) {
          var discs = "";
          for (var k = 0; k < JP.betSel; k++) discs += '<span class="jp-chipdisc">$100</span>';
          stack.innerHTML = discs;
          stack.classList.toggle("many", JP.betSel >= 4);
        }
        if (amt) amt.textContent = JP.betSel + (JP.betSel === 1 ? " CHIP" : " CHIPS") + " · " + money(JP.betSel * 100);
        main.querySelectorAll(".jp-betchip").forEach(function (b) {
          b.classList.toggle("sel", parseInt(b.getAttribute("data-chips"), 10) === JP.betSel);
        });
        /* The minimal pad: no projection line here any more — the
           standings story is the big screen's to tell (the G3 model
           jpProjLine stays in the file, unrendered on the pad). */
      };
      paintBet();
      main.querySelectorAll(".jp-betchip").forEach(function (b) {
        b.addEventListener("click", function () { Snd.ensure(); JP.betSel = parseInt(b.getAttribute("data-chips"), 10); paintBet(); });
      });
      $("jpBetMinus").addEventListener("click", function () { JP.betSel = Math.max(1, JP.betSel - 1); paintBet(); });
      $("jpBetPlus").addEventListener("click", function () { JP.betSel = Math.min(betCap, JP.betSel + 1); paintBet(); });
      $("jpBetLock").addEventListener("click", function () {
        Snd.ensure();
        JP.sentBet = { qid: s.bet.qid, chips: JP.betSel };
        jpSend({ t: "bet", qid: s.bet.qid, chips: JP.betSel });
        jpRender(); // the server confirms by counts, not snapshot — echo the lock now
      });
    } else if (s.phase === "invent") {
      /* THE BLUFF, collecting (pad): invent your lie. The card is
         painted once per question — snapshots land as the other
         lies arrive, and a repaint must never eat a half-typed
         lie; only the count refreshes. The room deals when the
         last lie lands, the host deals, or the clock does. */
      var qB = s.question || {};
      var dB = jpQuestionData();
      if (JP._bluffQid !== qB.qid) {
        JP._bluffQid = qB.qid;
        main.innerHTML = '<div class="jp-card"><div class="jp-phaseword" id="jpPhaseWord">★ THE BLUFF ★</div>' +
          '<div class="jp-hi">Invent a lie</div>' +
          '<p class="jp-sub">' + (dB && dB.bank ? esc(dB.bank.q) : "The question is on the big screen.") + '</p>' +
          '<p class="jp-sub">One of the answers is true. Yours mustn\'t be — but it has to sound true. $25 for every player it fools.</p>' +
          '<input id="jpBluffIn" class="jp-num" type="text" maxlength="42" autocomplete="off" placeholder="Your lie" value="' + (s.yourFake ? esc(s.yourFake) : "") + '">' +
          '<div class="jp-numstate" id="jpBluffState">' + (s.yourFake ? "LIE IN · <b>" + esc(s.yourFake) + "</b> — send a new one to change it" : 'LIES IN · <span id="jpFakesIn">' + (qB.fakesIn || 0) + "</span> / " + s.players.filter(Boolean).length) + '</div>' +
          '<button class="btn-gold jp-sendbig" id="jpBluffSend">' + (s.yourFake ? "UPDATE YOUR LIE" : "SEND YOUR LIE") + '</button></div>';
        $("jpBluffSend").addEventListener("click", function () {
          var v = ($("jpBluffIn").value || "").replace(/\s+/g, " ").trim();
          if (!v) { jpToast("Write a lie first."); return; }
          Snd.ensure();
          jpSend({ t: "bluff", qid: qB.qid, text: v });
          var bs = $("jpBluffState");
          if (bs) bs.innerHTML = "LIE IN · <b>" + esc(v) + "</b> — send a new one to change it";
          var sb = $("jpBluffSend");
          if (sb) sb.textContent = "UPDATE YOUR LIE";
        });
      } else {
        var fi = $("jpFakesIn");
        if (fi) fi.textContent = String(qB.fakesIn || 0);
      }
      jpPaintClock();
    } else if (s.phase === "answer") {
      var d = jpQuestionData();
      if (!d) { JP._blind = true; main.innerHTML = '<div class="jp-card"><div class="jp-phaseword" id="jpPhaseWord">WATCH THE SCREEN</div><div class="jp-hi">Question on the big screen</div><p class="jp-sub">This pad couldn\'t load the question — watch the screen and sit this one out.</p></div>'; jpPaintClock(); return; }
      var padEnt = entOnce("jp:" + JP.code + ":" + d.q.qid) ? entSlug(d.q.category) : null;
      jpApplyCat(d.q.category);
      /* The minimal pad: the answer phase is the identity bar
         (your face, name, phase word, place, money) and the drain
         bar — then the controls themselves. The question text, the
         band, the pot, the stake callouts, the streak line and the
         G4 price ticker all live on the big screen now; the pad's
         buttons carry the answer texts, which are the input. */
      var padTop = jpIdBar(true) +
        '<div class="jp-barwrap" id="jpBarWrap"><div class="jp-bar" id="jpBar" style="width:100%"></div></div>';
      if (d.q.kind === "num" && d.q.decider && (d.q.eligible || []).indexOf(JP.seat) < 0) {
        /* the spectator's pad: a watch screen, not a dead one — the
           pairing, the stakes, and the count as the numbers land.
           No input exists here, and the server would refuse one */
        var vsNames = (d.q.eligible || []).map(function (i) { return s.players[i] ? esc(s.players[i].name) : ""; }).filter(Boolean).join(" vs ");
        main.innerHTML = '<div class="jp-card"><div class="jp-phaseword" id="jpPhaseWord">THE DECIDER</div>' +
          '<div class="jp-hi">★ THE DECIDER</div>' +
          '<div class="jp-decider-vs">' + vsNames + "</div>" +
          '<p class="jp-sub">Dead level at the top — closest number takes the crown.<br>You\'re watching this one: it is settled between them.</p>' +
          '<div class="jp-numstate"><span id="jpCount">' + (d.q.answersIn || 0) + " / " + (d.q.eligible || []).length + " IN</span></div></div>";
        entPadApply(main, padEnt);
      } else if (d.q.kind === "num") {
        if (JP.sentNum && JP.sentNum.qid !== d.q.qid) JP.sentNum = null;
        var effNum = s.yourNum != null ? s.yourNum : (JP.sentNum ? JP.sentNum.num : null);
        /* GAME PAD PASS (2026-12-04): the number question gets a
           real game-pad keypad — big keys on the glass, no system
           keyboard. The entry lives on JP (not in a DOM input), so
           a repaint mid-entry can never eat it. */
        if (JP._numQid !== d.q.qid) { JP._numQid = d.q.qid; JP._numEntry = effNum != null ? String(effNum) : ""; }
        var jpKeys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"];
        main.innerHTML = '<div class="jp-pad">' + padTop +
          '<div class="jp-numpad">' +
          '<div class="jp-numdisp" id="jpNumDisp">' + (JP._numEntry ? esc(JP._numEntry) : '<span class="jp-numhint">YOUR NUMBER</span>') + "</div>" +
          '<div class="jp-numstate" id="jpNumState">' + (effNum != null ? "SENT · <b>" + effNum + "</b> — send a new one to change it" : "CLOSEST NUMBER TAKES IT · <span id=\"jpCount\">" + (d.q.answersIn || 0) + " / " + s.players.filter(Boolean).length + " IN</span>") + "</div>" +
          '<div class="jp-keypad">' + jpKeys.map(function (k) { return '<button class="jp-key" data-k="' + k + '">' + k + "</button>"; }).join("") + "</div>" +
          '<button class="btn-gold jp-sendbig" id="jpNumSend">SEND NUMBER</button>' + "</div></div>";
        entPadApply(main, padEnt);
        main.querySelectorAll(".jp-key").forEach(function (b) {
          b.addEventListener("click", function () {
            Snd.ensure();
            var k = b.getAttribute("data-k");
            if (k === "⌫") JP._numEntry = JP._numEntry.slice(0, -1);
            else if (k === ".") { if (JP._numEntry.indexOf(".") < 0) JP._numEntry += "."; }
            else if (JP._numEntry.replace(".", "").length < 9) JP._numEntry += k;
            var disp = $("jpNumDisp");
            if (disp) disp.innerHTML = JP._numEntry ? esc(JP._numEntry) : '<span class="jp-numhint">YOUR NUMBER</span>';
          });
        });
        $("jpNumSend").addEventListener("click", function () {
          var v = parseFloat(JP._numEntry);
          if (!isFinite(v)) { jpToast("Give a number first."); return; }
          Snd.ensure();
          JP.sentNum = { qid: d.q.qid, num: v };
          jpPaintClock(); // the word flips to LOCKED IN on the tap, not on the next tick
          jpToYouTick(); // G4: the price freezes in the tap's own task, at the tap's own instant
          jpSend({ t: "answer", qid: d.q.qid, num: v });
          var ns = $("jpNumState");
          if (ns) ns.innerHTML = "SENT · <b>" + v + "</b> — send a new one to change it";
        });
      } else {
        /* The Private Cut (2026-11-23): my snapshot carries the
           fallen pair only when the cut is MINE — another seat's
           cut arrives as seats alone, and strikes nothing here */
        var cutIdx = (d.q.cut && d.q.cut.indices) ? d.q.cut.indices : [];
        var myCut = cutIdx.length > 0;
        var cutSeats = (d.q.cut && d.q.cut.seats) ? d.q.cut.seats : [];
        /* G6: a live hold's ghost repaints with the render — but
           only while my own cut has not landed: once it has, the
           settled cut above is the whole truth and the ghost
           stands down */
        var ghostIdx = (!myCut && JP._cutHold && JP._cutPreview && JP._cutPreview.qid === d.q.qid) ? JP._cutPreview.indices : [];
        var btns = d.opts.answers.map(function (t, i) {
          return '<button class="jp-ans' + (s.yourPick === i ? " sel" : "") + (cutIdx.indexOf(i) >= 0 ? " cut" : "") + (ghostIdx.indexOf(i) >= 0 ? " cutghost" : "") + '" data-pick="' + i + '"><span class="jp-numb">' + (i + 1) + '</span><span class="jp-ans-tx">' + esc(t) + '</span><span class="jp-ans-tag">✓ YOUR PICK</span></button>';
        }).join("");
        var cutBtn = "";
        /* Pass N2: the button offers while a blade remains, and
           says how many when the pocket holds two */
        if (me && snapCutN(me) > 0 && !myCut && d.q.kind !== "bluff") cutBtn = '<button class="jp-cut" id="jpCut">✂ CUT TWO — KILL TWO WRONG ANSWERS' + (snapCutN(me) > 1 ? " · " + snapCutN(me) + " IN HAND" : "") + "</button>";
        else if (myCut) cutBtn = '<div class="jp-cutnote">YOUR CUT IS IN — TWO ANSWERS ARE GONE FROM YOUR SCREEN</div>';
        /* another seat's cut is announced on its own line, beside
           whatever this pad still holds — it never costs the
           bystander their own button */
        var cutNote = (!myCut && cutSeats.length) ? '<div class="jp-cutnote">✂ ' + cutSeats.map(function (sn) { var pl = s.players[sn]; return pl ? esc(pl.name).toUpperCase() : "A PLAYER"; }).join(" AND ") + " CUT TWO</div>" : "";
        main.innerHTML = '<div class="jp-pad">' + padTop +
          '<div class="jp-answers">' + btns + "</div>" +
          '<div class="jp-pickstate" id="jpPickState">' + (s.yourPick != null ? "✓ <b>PICK " + (s.yourPick + 1) + " IS IN</b> — TAP ANOTHER TO CHANGE IT" : "TAP YOUR ANSWER · <span id=\"jpCount\">" + (d.q.answersIn || 0) + " / " + s.players.filter(Boolean).length + " IN</span>") + "</div>" +
          cutNote + cutBtn + "</div>";
        entPadApply(main, padEnt);
        main.querySelectorAll(".jp-ans").forEach(function (b) {
          b.addEventListener("click", function () {
            Snd.ensure();
            var i = parseInt(b.getAttribute("data-pick"), 10);
            if (JP.snap) JP.snap.yourPick = i;
            main.querySelectorAll(".jp-ans").forEach(function (x) { x.classList.toggle("sel", parseInt(x.getAttribute("data-pick"), 10) === i); });
            var ps = $("jpPickState");
            if (ps) ps.innerHTML = "✓ <b>PICK " + (i + 1) + " IS IN</b> — TAP ANOTHER TO CHANGE IT";
            jpPaintClock(); // the word flips to LOCKED IN on the tap, not on the next tick
            jpToYouTick(); // G4: the price freezes in the tap's own task, at the tap's own instant
            jpSend({ t: "answer", qid: d.q.qid, pick: i });
          });
        });
        var cb = $("jpCut");
        if (cb) jpWirePadCut(cb, d.q.qid);
        /* Design pass 6: the spender's pad plays the moment when its
           own cut lands — the two slabs shear under the fresh-cut
           animation and the snip sounds. It is keyed to THIS pad's
           tap this session (_cutSentQid), so a repaint, a later
           snapshot or a rejoined pad paints the cut settled and
           never replays the slash. Other pads never see the pair
           at all — their snapshots carry only the seats that cut. */
        if (myCut && JP._cutSentQid === d.q.qid && JP._cutMomentQid !== d.q.qid) {
          JP._cutMomentQid = d.q.qid;
          main.querySelectorAll(".jp-ans.cut").forEach(function (b) { b.classList.add("cutfresh"); });
          Snd.play("snip");
        }
      }
    } else if (s.phase === "intermission") {
      /* The minimal pad: the break card is your own standing and
         your own blade state, nothing else — the gap story, the
         room's Second Wind news and the next round's promise are
         the big screen's break card to carry. A Second Wind grant
         still names itself here, because it changes what THIS
         pad's holder carries into the next round. */
      var seated = s.players.filter(Boolean);
      var myScore = me ? me.score : 0;
      var myPlace = 1 + seated.filter(function (p) { return p.score > myScore; }).length;
      var placeWord = ["", "1ST", "2ND", "3RD", "4TH"][myPlace] || (myPlace + "TH");
      var windSeatsP = (s.intermission && Array.isArray(s.intermission.wind)) ? s.intermission.wind : [];
      var windMine = windSeatsP.indexOf(JP.seat) >= 0;
      main.innerHTML = '<div class="jp-card"><div class="jp-phaseword" id="jpPhaseWord">THE INTERMISSION</div>' +
        '<div class="jp-hi">YOU\'RE ' + placeWord + " · " + money(myScore) + "</div>" +
        '<p class="jp-sub">' + (windMine
          ? "SECOND WIND — YOUR CUT TWO IS BACK"
          : "CUT TWO — " + (snapCutN(me) >= 2 ? "TWO IN HAND" : snapCutN(me) === 1 ? "IN HAND" : "SPENT")) + "</p>" +
        '<p class="jp-sub">The show resumes from the big screen.</p></div>';
    } else if (s.phase === "reveal") {
      /* The minimal pad: the reveal on the phone is ONE line — what
         your own input earned — over your own score. The answer,
         the spread, the band, the pot, the photo-finish order and
         the celebration all play on the big screen, where the
         whole room can see them. */
      var lr = s.lastReveal;
      var d2 = jpQuestionData();
      if (d2 && d2.bank && d2.bank.cat) jpApplyCat(d2.bank.cat);
      if (!lr) { main.innerHTML = '<div class="jp-card"><div class="jp-phaseword" id="jpPhaseWord">THE VERDICT</div><div class="jp-hi">The reveal…</div><p class="jp-sub">Eyes on the big screen.</p></div>'; jpPaintClock(); return; }
      var mine = null;
      (lr.results || []).forEach(function (r) { if (r.seat === JP.seat) mine = r; });
      var vWord, vMiss = false;
      if (lr.decider) {
        var dWinner = lr.deciderWinner != null ? s.players[lr.deciderWinner] : null;
        if (lr.deciderWinner === JP.seat) vWord = "★ YOU TAKE THE CROWN";
        else if (dWinner) { vWord = esc(dWinner.name).toUpperCase() + " TAKES THE DECIDER"; vMiss = true; }
        else { vWord = "DEAD LEVEL — IT GOES AGAIN"; vMiss = true; }
      } else if (mine && mine.correct) {
        vWord = (lr.kind === "num" ? "CLOSEST · " : "BANKED · ") + mplus(mine.banked);
      } else if (mine && mine.lost > 0) {
        /* Jeopardy (Pass 2): the pad names its own loss — the
           deduction the room settled, in the verdict's grammar */
        vMiss = true;
        vWord = "LOST · " + money(-mine.lost);
      } else {
        vMiss = true;
        vWord = (mine && (mine.pick != null || mine.num != null)) ? "NO BANK" : "NO ANSWER";
      }
      main.innerHTML = '<div class="jp-verdict' + (vMiss ? " miss" : "") + '"><div class="jp-plaque"><div class="jp-phaseword" id="jpPhaseWord">' + (lr.decider ? "THE DECIDER" : "THE VERDICT") + '</div>' +
        '<div class="jp-vword">' + vWord + '</div>' +
        (mine && mine.fool ? '<div class="jp-foolline">YOUR LIE FOOLED THE TABLE · +' + money(mine.fool) + "</div>" : "") +
        '<div class="jp-vscore">YOU <b>' + money(me ? me.score : 0) + "</b></div></div></div>";
      /* The minimal pad: no splices ride this card any more — the
         settled dial, the band, the gilt frame, the pot line, the
         photo-finish order and the coin celebration were the big
         screen's reveal told a second time on a smaller glass. */
    } else if (s.phase === "ended") {
      /* The minimal pad: the ended phone is your own result, the
         share (a phone act by nature — the souvenir is built from
         this pad's snapshot, jpShareData unchanged) and the door.
         The champion, the standings rows and the report card are
         the big screen's finale. */
      shareNight = jpShareData();
      var myScoreE = me ? me.score : 0;
      var myPlaceE = 1 + s.players.filter(Boolean).filter(function (p) { return p.score > myScoreE; }).length;
      /* Decider verification pass (2026-11-17): the scores alone
         still show the tie the Decider broke — on a decided
         decider, a tied non-winner's pad read YOU CAME 1ST while
         the big screen crowned the other seat. When the night's
         last reveal was a decided decider, a non-winner level
         with the winner stands one place lower: the crown had
         one head. */
      var lrE = s.lastReveal;
      if (lrE && lrE.decider && lrE.deciderWinner != null && lrE.deciderWinner !== JP.seat) {
        var wE = s.players[lrE.deciderWinner];
        if (wE && myScoreE >= wE.score) myPlaceE += 1;
      }
      var placeWordE = ["", "1ST", "2ND", "3RD", "4TH"][myPlaceE] || (myPlaceE + "TH");
      main.innerHTML = '<div class="jp-card"><div class="jp-phaseword" id="jpPhaseWord">ENDED</div>' +
        '<div class="jp-hi">YOU CAME ' + placeWordE + " · " + money(myScoreE) + "</div>" +
        '<p class="jp-sub">The result is on the big screen.</p>' +
        '<button class="btn-gold jp-share" id="jpShareNight">SHARE THE NIGHT</button>' +
        '<button class="btn-ghost jp-leave" id="jpLeave">LEAVE ROOM</button></div>';
    }
    var lv = $("jpLeave");
    if (lv) lv.addEventListener("click", function () { jpTeardown(); showScreen("scr-title"); setMode("join"); });
    var rdb = $("jpReady");
    if (rdb) rdb.addEventListener("click", function () {
      Snd.ensure();
      var meNow = jpMe();
      jpSend({ t: "ready", ready: !(meNow && meNow.ready) });
    });
    /* Pass 13: the fact card's wiring — chips choose in place
       (a re-render would eat the half-typed fact); the send
       guards name their own missing piece */
    var fsend = $("jpFactSend");
    if (fsend) {
      document.querySelectorAll(".jp-factchip").forEach(function (ch) {
        ch.addEventListener("click", function () {
          JP.factAbout = parseInt(ch.getAttribute("data-seat"), 10);
          document.querySelectorAll(".jp-factchip").forEach(function (c2) { c2.classList.toggle("sel", c2 === ch); });
        });
      });
      fsend.addEventListener("click", function () {
        Snd.ensure();
        var inp = $("jpFactIn"), st = $("jpFactState");
        var subj = JP.factAbout != null ? JP.factAbout : (JP.snap && JP.snap.yourFact ? JP.snap.yourFact.subject : null);
        if (subj == null) { if (st) st.textContent = "PICK WHO IT'S ABOUT FIRST — TAP A NAME ABOVE"; return; }
        var text = inp ? inp.value.replace(/\s+/g, " ").trim() : "";
        if (!text) { if (st) st.textContent = "WRITE THE FACT FIRST — ONE TRUE THING"; return; }
        jpSend({ t: "room_fact", text: text, subject: subj });
        if (st) st.textContent = "SENT — STERLING HAS IT IN HIS POCKET";
      });
    }
    var shb = $("jpShareNight");
    if (shb) shb.addEventListener("click", function () { openShareNight(); });
    jpPaintClock();
  }
  function jpTick() {
    if (!JP) return;
    jpPaintClock(); // the pad clock rides the pad's one existing tick — no second timer
    jpToYouTick(); // G4: the personal price drains on this same tick
    if (!JP.snap || JP.snap.phase !== "answer" || !JP.snap.question) return;
    var q = JP.snap.question;
    var rem = q.deadline - (Date.now() + JP.offset);
    if (rem < 0) rem = 0;
    var bar = $("jpBar");
    if (bar) bar.style.width = (q.windowMs ? (rem / q.windowMs) * 100 : 0) + "%";
    var wrap = $("jpBarWrap");
    if (wrap) wrap.classList.toggle("low", rem < 5000);
    var secs = $("jpSecs");
    if (secs) secs.textContent = Math.ceil(rem / 1000) + "s";
    var cnt = $("jpCount");
    if (cnt) cnt.textContent = (q.answersIn || 0) + " / " + (q.decider ? (q.eligible || []).length : JP.snap.players.filter(Boolean).length) + " IN";
  }
  /* ---------- join letter boxes: four single-character boxes ----------
     auto-uppercase, auto-advance, paste fills the row; the joined
     value is the same 4-letter string the old single input produced */
  var joinBoxEls = Array.prototype.slice.call(document.querySelectorAll("#joinBoxes .code-box"));
  function joinCodeClean(s) { return (s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4); }
  function joinCodeValue() {
    return joinBoxEls.map(function (b) { return b.value || ""; }).join("").toUpperCase();
  }
  function paintJoinBtn() {
    var b = $("btnJoinRoom");
    if (b) b.disabled = joinCodeValue().length !== 4;
  }
  function setJoinCode(str) {
    var clean = joinCodeClean(str);
    joinBoxEls.forEach(function (b, i) { b.value = clean.charAt(i) || ""; });
    paintJoinBtn();
    return clean;
  }
  function joinDistribute(from, clean) {
    for (var k = 0; k < clean.length && from + k < 4; k++) joinBoxEls[from + k].value = clean.charAt(k);
    paintJoinBtn();
    if (joinCodeValue().length === 4) { var nm = $("joinName"); if (nm) { nm.focus(); return; } }
    var next = Math.min(from + clean.length, 3);
    joinBoxEls[next].focus();
  }
  joinBoxEls.forEach(function (box, i) {
    box.addEventListener("input", function () {
      var v = (box.value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (v.length > 1) { box.value = ""; joinDistribute(i, v); return; }
      box.value = v;
      paintJoinBtn();
      if (v && i < 3) joinBoxEls[i + 1].focus();
    });
    box.addEventListener("keydown", function (ev) {
      if (ev.key === "Backspace") {
        if (!box.value && i > 0) {
          ev.preventDefault();
          joinBoxEls[i - 1].value = "";
          paintJoinBtn();
          joinBoxEls[i - 1].focus();
        }
      } else if (ev.key === "ArrowLeft" && i > 0) { ev.preventDefault(); joinBoxEls[i - 1].focus(); }
      else if (ev.key === "ArrowRight" && i < 3) { ev.preventDefault(); joinBoxEls[i + 1].focus(); }
      else if (ev.key === "Home") { ev.preventDefault(); joinBoxEls[0].focus(); }
      else if (ev.key === "End") { ev.preventDefault(); joinBoxEls[3].focus(); }
    });
    box.addEventListener("paste", function (ev) {
      ev.preventDefault();
      var text = "";
      try { text = (ev.clipboardData || window.clipboardData).getData("text") || ""; } catch (e) {}
      var clean = joinCodeClean(text);
      if (clean) joinDistribute(i, clean);
    });
    box.addEventListener("focus", function () { box.select(); });
  });
  $("btnJoinRoom").addEventListener("click", function () {
    Snd.ensure();
    var code = joinCodeValue();
    var name = ($("joinName").value || "").trim();
    var st = $("joinStatus");
    if (code.length !== 4) { st.classList.add("err"); st.textContent = "The code is four letters — check the big screen."; return; }
    st.classList.remove("err");
    var sv = jpSaved();
    if (sv && sv.code === code && sv.reclaimToken) jpConnect(code, name || sv.name, sv.reclaimToken);
    else jpConnect(code, name, null);
  });
  $("btnResumePlayer").addEventListener("click", function () {
    var sv = jpSaved();
    if (sv) { Snd.ensure(); jpConnect(sv.code, sv.name, sv.reclaimToken); }
  });
  /* deep links: ?room=XXXX (the lobby QR's payload) opens the join
     view with the boxes filled and the name field focused — a fresh
     join, never an auto-connect; an invalid value is ignored
     silently. The older ?code=XXXX keeps its meaning: prefill, and
     if it matches the saved seat, walk straight back in (also the
     mid-show refresh path — the server hands seat and score back) */
  try {
    var _qs = new URLSearchParams(location.search);
    var _room = _qs.get("room");
    var _sv = jpSaved();
    if (_room && /^[A-Za-z]{4}$/.test(_room.trim())) {
      setMode("join");
      jpDeepRoom = setJoinCode(_room);
      var _nm = $("joinName");
      if (_nm) _nm.focus();
    } else {
      var _qc = _qs.get("code");
      if (_qc) {
        setMode("join");
        var _clean = setJoinCode(_qc);
        jpDeepRoom = _clean;
        if (_sv && _sv.code === _clean && _clean.length === 4 && _sv.reclaimToken) {
          $("joinName").value = _sv.name || "";
          jpConnect(_sv.code, _sv.name, _sv.reclaimToken);
        }
      }
    }
  } catch (e) {}
  /* remembered name: prefill the join field (deep-link seat reclaim
     above has already filled it in the case that applies there) */
  try {
    var _rn = localStorage.getItem("gh_name");
    if (_rn && !$("joinName").value) $("joinName").value = _rn;
  } catch (e) {}
  paintJoinBtn();
  paintHostPanel();
  paintJoinPanel();
  paintTableResume(); /* improvement 4: offer an unfinished show, if one is saved */
  paintChampion(); /* Design pass 4: the defending champion's plaque, if this device has crowned one */
  paintSeason();

  /* Shrink Pass 4: the host panel's rest state tracks the bubble
     from the first paint onward */
  if (window.MutationObserver) {
    var __hostLineEl = document.getElementById("hostLine");
    if (__hostLineEl) {
      new MutationObserver(hostPanelSync).observe(__hostLineEl, { childList: true, characterData: true, subtree: true });
      hostPanelSync();
    }
  }

  /* ---------- test hooks ---------- */
  window.__game = {
    get G() { return G; }, get clock() { return clock; }, get Snd() { return Snd; },
    startShow: startShow, BANK: BANK, HOST: HOST, CAT_LINES: CAT_LINES, drawRevealLine: drawRevealLine, resetLineBags: resetLineBags,
    /* The Ten, pass 1: the wheel's own mathematics, exposed so
       drive-wheel asserts landings with the very functions the
       runner flies by — never a copy of them */
    wheel: {
      rotationFor: wheelRotationFor, segAtNeedle: wheelSegAtNeedle, seg: WHEEL_SEG, ms: WHEEL_MS,
      cats: function () { return CATS.slice(); }, get rest() { return wheelRest; }
    },
    /* The Ten, pass 2: the dial's geometry, exposed so drive-dial
       asserts pin positions and the needle's stop with the very
       function the painters fly by — never a copy of it */
    dial: { layout: dialLayout },
    /* The Ten, pass 3: the band's wording, exposed so drive-band
       asserts the printed word with the very functions the
       painters fly by — never a copy of them */
    band: { word: bandWord, tag: bandTagHTML },
    /* Research pass 1: the calibration ledger itself, exposed
       so drive-calibration asserts effective bands and the
       recorded samples with the very functions the dealer and
       the reveals fly by — never a copy of them */
    cal: { eff: effBand, record: calRecord, remark: remarkOf, get: function () { return cal; }, min: CAL_MIN },
    /* Research passes 2+3: the Big Finish's own instruments,
       exposed so drive-breath and drive-finalestakes measure
       with the very functions the show flies by — never copies */
    finale: { breathMs: finaleBreathMs, stakes: composeFinaleStakes, stakesEx: composeFinaleStakesEx },
    myth: { record: recordShow, line: composeRivalryLine, cell: h2hCell, load: loadRecords },
    guest: { of: guestNameFor, duel: guestDuelFrag, state: function () { return G ? { guest: G.guest, line: G.guestLine } : null; } },
    pulse: { standings: pulseStandings, bets: pulseBets, betsIn: pulseBetsIn, bluff: pulseBluff },
    roomq: { of: roomQuestionOf, assign: roomAssignRounds, shapeFor: roomShapeFor, whichWrongs: roomWhichWrongs, fromSave: roomQsFromSave, state: function () { return G ? G.roomQs : null; } },
    season: { line: seasonLineFor, plaque: seasonPlaqueText, take: takeSeasonResult, target: SEASON_TARGET, name: seasonName },
    /* Research pass 1: the deck itself, exposed so
       drive-calibration asserts the pools' bucketing against
       the very lists the dealer draws from — never a copy */
    deck: { pools: function () { return pools; } },
    /* The Ten, pass 4: the golden slot list itself, exposed so
       drive-golden asserts the pick against the very list the
       dealer draws from — never a copy of it */
    golden: { slots: function () { return GOLDEN_SLOTS.slice(); }, valid: validGoldenSlot },
    /* The Ten, pass 5: the house itself, exposed so drive-house
       asserts the cast and the brain with the very tables and
       functions the show deals by — never a copy of them */
    house: { profiles: HOUSE_PROFILES, startSolo: startSoloShow, dealCast: dealHouseCast, prob: houseProb, guess: houseGuess },
    /* The Ten, pass 6: the entrances' slug map, exposed so
       drive-entrances asserts the card's class with the very map
       the painters fly by — never a copy of it */
    entrances: { slug: entSlug },
    /* The Ten, pass 7: the flight banding itself, exposed so
       drive-money asserts coin counts with the very function the
       flights are sized by — never a copy of it */
    money: { count: coinsForAward },
    /* Dynamics pass D1: the pot's own arithmetic, exposed so
       drive-pot asserts the feed with the very function the
       settlement runs — never a copy of it */
    pot: { feed: tablePotFeed, moment: potMomentFor, award: potAwardOf, awardLine: potAwardLine },
    /* Road-to-9/10 Pass 5: the Tonight Ledger's trap shape and
       the engines' ledgers, exposed so drive-tonight asserts the
       trap with the very function the commits run — never a
       copy of it */
    tonight: { shape: trapShape, table: function () { return G ? G.tonight : null; }, online: function () { return OG ? OG.tonight : null; }, frag: { brk: tonightBreakFrag, finale: tonightFinaleFrag } },
    /* Gameplay-visuals pass G1: the melt's own mapping, exposed so
       drive-melt asserts levels with the very functions the painters
       fly by — never a copy of them */
    melt: { frac: meltFrac, mult: meltMult, marks: { floor: MELT_FLOOR, full: MELT_FULL, x2: MELT_2X } },
    /* Gameplay-visuals pass G2: the stakes call itself, exposed so
       drive-stakes asserts the matrix with the very function every
       surface consults — never a copy of it */
    stakes: { callout: stakeCallout },
    /* Gameplay-visuals pass G4: the pad's personal price itself,
       exposed so drive-toyou asserts the composition with the very
       function the pad paints by — never a copy of it */
    toyou: { price: jpToYou },
    /* Gameplay-visuals pass G7: the clock-light's own displayed
       fraction and the host's feed, exposed so drive-clocklight
       asserts the rim against the very state the painter flies
       by — never a copy of it */
    clocklight: { f: function () { return rimF; }, feed: rimFeed },
    /* Pass N2: the house rules themselves, exposed so
       drive-houserules asserts the night's bends with the very
       functions the setup, the engines and the cards fly by —
       never a copy of them */
    rules: { prefs: loadRulePrefs, clean: cleanRulesObj, caps: rulesCapsText, prose: rulesProseText, cutStart: cutStartOf, snapCut: snapCutN, calm: calmNow },
    /* Visual pass V1: the planes themselves, exposed so
       drive-planes asserts the rim and the parallax with the
       very builder and pose functions the show flies by —
       never a copy of them */
    planes: { svg: sterlingSVG, applyCat: applyCat, catStyle: catStyle, point: stPoint, sweep: stSweep, stClass: stClass },
    /* Visual pass V3: the card's own grammar, exposed so
       drive-cardobject asserts the gilt and the wear with the
       very functions the painters fly by — never copies of them */
    card: { s: giltS, wear: cardWear },
    /* THE FACE PASS: the medallion itself, exposed so drive-faces
       censuses the marks the desks fly by with the very renderer
       they use — never a copy of it */
    marks: { svg: medallionSVG },
    /* Pass N1: the report card's own derivation, exposed so
       drive-report asserts the finale's card against the very
       function the finale renders from — never a copy of it */
    report: { derive: deriveReport, facts: reportFactsOf, view: reportView },
    /* Pass N3: the share card's own data model, exposed so
       drive-share asserts the composed card against the very
       object the finales built and the canvas drew from — never
       a copy of it */
    share: { get data() { return shareNight; }, open: openShareNight, close: closeShareNight, variant: function () { return shareVariant; }, setVariant: setShareVariant }
  };
  /* Pass P verification hooks: particle censuses for the polish fx */
  window.__fx = { leaves: leaves, coins: coins, jpCoins: jpCoins, motes: motes, laurelState: laurelState };
  window.__online = {
    get OG() { return OG; }, get JP() { return JP; },
    WORKER_URL: WORKER_URL
  };
})();
