'use strict'
// ============================================================================
// lib/sheep-audio.js - the game's sound, shared by every page.
//
//   Sounds are played by their audio key (Shepherd.Command.ComeBy, ...);
//   the files live in web/sheep/audio/ named by key. A key with no file is
//   silent, never an error.
//
//   Audio rule (Jason 2026-11-19, Vision v_vhqc2 / vdc_01a1f608748f7166bd30bf161cd9770f):
//   every sound with a source in the world (dog, sheep, shepherd, gate, ...)
//   is mono and pans left/right with where its source is on screen, following
//   it as it moves. Ambience, music and stings are not positioned.
//
//   1 The shepherd speaks every command given (Jason 2026-11-19, v_bya97):
//     PadUI calls SheepAudio.command(label) with the pad's own words.
//   2 When the dog is really messing up - a strike (a sheep injured, the
//     flock panicked, sheep slammed into the fence), or bolting far out from
//     the flock - the shepherd swears at him (Shepherd.MessUp.*). Smaller slips (the
//     flock splitting, a sheep straying, a sheep pushed hard, a bonus goal lost) get a
//     short mutter now and then: a 40% chance each, at most one every 25 s. The swearing
//     can be switched off: the "swearing" button by the settings button, saved in
//     this browser.
//
//   3 The flock and the dog (Jason 2026-11-19, from the Sheep Sound Board; files in
//     audio/sfx, sources and licence in audio/sfx/SOURCES.md):
//     - bleats follow how worked up the flock is: next to none while it stands (one
//       every 30-70 s), some here and there while it moves (4-10 s apart), more when
//       the dog presses it (1.5-3.5 s) and most when it panics (down to 0.4 s apart,
//       three at once, more alarmed baas, the more sheep panic the closer together);
//       pressed bleats are 1 dB louder, panicked ones 2-3 dB;
//       the moving or pressed sheep do the bleating; each sheep has its own pitch; distance makes a bleat quieter, duller
//       and more reverberant; sheep far off use the bleats cut from a distant field
//       recording; a pressed or panicking sheep may give the long alarmed baa.
//     - the chewing rustle is the flock moving, one voice per moving sheep (up to ten,
//       the fastest): each from its own point in the recording and a shade higher or
//       lower than the next, placed where its sheep is, louder and played faster (pitch
//       kept: a grain player) the faster that sheep goes; a sheep standing still is silent.
//     - panting follows how hard the dog has been working: in within about a second
//       of him running, out over about five seconds once he stops; it plays faster
//       the faster he runs (0.75x to 1.6x, pitch kept) and slows as he slows.
//     - a whine from the dog after each mess-up the shepherd notices.
//     - the field background loops under everything (not positioned).
//     Distance: from the camera on the 3D pages (setDistance), from the dog on the 2D page.
//
//   A page calls, once `sim` exists:   SheepAudio.init(sim)
//   A 3D page also gives the screen side of a field point (-1 left .. 1 right) and its
//   distance from the camera:
//     SheepAudio.setProjector((x, y) => ...)   SheepAudio.setDistance((x, y) => ...)
//   Browsers only allow sound after the first tap or key press; until then
//   nothing plays.
// ============================================================================
const SheepAudio = (() => {
  const BASE = new URL('../../audio-proto/', document.currentScript.src).href
  const FILES = {
    'Shepherd.Command.ComeBy': ['shepherd/Command.ComeBy.mp3'],
    'Shepherd.Command.ComeEasy': ['shepherd/Command.ComeEasy.mp3'],
    'Shepherd.Command.Away': ['shepherd/Command.Away.mp3'],
    'Shepherd.Command.AwayEasy': ['shepherd/Command.AwayEasy.mp3'],
    'Shepherd.Command.WalkOn': ['shepherd/Command.WalkOn.mp3'],
    'Shepherd.Command.Easy': ['shepherd/Command.Easy.mp3'],
    'Shepherd.Command.LieDown': ['shepherd/Command.LieDown.mp3'],
    'Shepherd.Command.LeftDown': ['shepherd/Command.LeftDown.mp3'],
    'Shepherd.Command.RightDown': ['shepherd/Command.RightDown.mp3'],
    'Shepherd.Command.ThatllDo': ['shepherd/Command.ThatllDo.mp3'],
    'Shepherd.Command.Shove': ['shepherd/Command.Shove.mp3'],
    'Shepherd.Command.Bark': ['shepherd/Command.Bark.mp3'],
    'Shepherd.Command.Lean': ['shepherd/Command.Lean.mp3'],
    'Shepherd.Command.HumpAway': ['shepherd/Command.HumpAway.mp3'],
    'Shepherd.MessUp.FuckingMutt': ['shepherd/MessUp.FuckingMutt.mp3'],
    'Shepherd.MessUp.WhereIsHeGoing': ['shepherd/MessUp.WhereIsHeGoing.mp3', 'shepherd/MessUp.WhereIsHeGoing-2.mp3'],
    'Shepherd.MessUp.MyCat': ['shepherd/MessUp.MyCat.mp3'],
    'Shepherd.MessUp.WhatsWrong': ['shepherd/MessUp.WhatsWrong.mp3'],
    'Shepherd.MessUp.FuckingDog': ['shepherd/MessUp.FuckingDog.mp3'],
    'Shepherd.MessUp.GetOverHere': ['shepherd/MessUp.GetOverHere.mp3'],
  }
  // the pad's words (PadUI's label()) -> the line the shepherd says
  const COMMAND_LINES = {
    'COME BY': 'ComeBy', 'COME EASY': 'ComeEasy', 'AWAY': 'Away', 'AWAY EASY': 'AwayEasy',
    'WALK ON': 'WalkOn', 'EASY': 'Easy', 'LIE DOWN': 'LieDown', 'LEFT DOWN': 'LeftDown',
    'RIGHT DOWN': 'RightDown', "THAT'LL DO": 'ThatllDo', 'SHOVE': 'Shove', 'BARK': 'Bark',
    'LEAN': 'Lean', 'HUMP AWAY': 'HumpAway',
  }
  const MESS_UP = ['FuckingMutt', 'WhereIsHeGoing', 'MyCat', 'WhatsWrong', 'FuckingDog', 'GetOverHere'].map((k) => 'Shepherd.MessUp.' + k)
  // the smaller slips get the short mutters, not the big rants
  const SLIP = ['WhatsWrong', 'WhereIsHeGoing', 'FuckingMutt', 'FuckingDog'].map((k) => 'Shepherd.MessUp.' + k)
  // 3 world sound effects: key -> how many takes (sfx/<key>-<n>.mp3), each already leveled to its target
  const SFX = { 'Sheep.BleatCalm': 3, 'Sheep.BleatAlarm': 1, 'Sheep.BleatFar': 11, 'Sheep.Move': 1, 'Dog.Pant': 1, 'Dog.Whine': 3, 'Pasture.Bed': 1 }
  for (const [k, n] of Object.entries(SFX)) FILES[k] = Array.from({ length: n }, (_, i) => 'sfx/' + k + '-' + (i + 1) + '.mp3')

  // Mess-up trigger, tunable from the console (SheepAudio.tune.*)
  const tune = {
    farFrac: 0.3,      // "way away": the dog is this share of the field's short side out from the flock's edge ...
    farMinPx: 220,     // ... and at least this far
    holdSecs: 1.0,     // ... still heading away for this long
    cooldownSecs: 12,  // then the shepherd keeps quiet about it for this long
    // Slips (Jason 2026-11-19): not a strike, just not perfect - the flock splitting, a sheep
    // straying, a sheep pushed hard, a bonus goal lost. Each has this chance of a mutter,
    // at most one per slipGapSecs, none in a run's first slipFromSecs.
    slipChance: 0.4, slipGapSecs: 25, slipFromSecs: 8, slipStress: 0.6,
    slipWhineChance: 0.5, slipWhineGapSecs: 15, // ... and this chance of a whine from the dog, at most one per this long (swearing or not)
    panWidth: 0.85,    // a source at the screen's edge pans this far (1 = hard left / right)
    // 3 the flock and the dog
    // Bleats follow how worked up the flock is (Jason 2026-11-19): next to none while it
    // stands, some here and there while it moves, more the more it panics. Per mood:
    // s between two bleats anywhere in the flock (a fresh random gap each time), how
    // many at once, s a sheep then stays quiet, the chance of the long alarmed baa, and
    // a little more level (dB) the more worked up it is (Jason: "a bit, but not a lot").
    bleatMood: {
      still:   { gap: [30, 70], max: 1, wait: [20, 60], alarm: 0, db: 0 },
      moving:  { gap: [4, 10],  max: 2, wait: [8, 20],  alarm: 0, db: 0 },
      pressed: { gap: [1.5, 3.5], max: 2, wait: [4, 10], alarm: 0.25, db: 1 },
      panic:   { gap: [0.4, 1.2], max: 3, wait: [1.5, 4], alarm: 0.6, db: 2 }, // gap shrinks toward 0.4 s and level rises up to 1 dB more as more sheep panic
    },
    movingAt: 0.45,                     // a sheep is moving above this share of walking pace (27 px/s: above grazing and the idle cap)
    pressed: 0.3,                       // sheep.stress above this counts as pressed
    pressedFlock: 2,                    // this many pressed sheep make the flock "pressed"
    movingFlock: 0.1,                   // this share of the flock moving makes it "moving"
    bleatDb: -4,                        // the sheep sit this far under their leveled files
    farFrom: 0.6,                       // distance share beyond which a sheep uses the far recordings
    near3d: 1.2, span3d: 0.8,           // 3D: camera distance (the home view puts the flock 1.3-1.8 short sides away) (x the field's short side) that is "near", and how much further is "far"
    span2d: 0.9,                        // 2D: distance from the dog (x the field's short side) that is "far"
    chewVoices: 10, chewDb: 3,          // the rustle: how many moving sheep get their own voice, each one's level at walking pace
    chewFrom: 0.12,                     // a group rustles once its faster half moves at this share of walking pace
    pantDb: 0, pantSlow: 0.75, pantFast: 1.6, bedDb: 0, whineDelay: 1.6,
    // a sheep the dog rushes (Jason 2026-11-19): the dog within startleNear of the field's short
    // side and the sheep's speed jumping by startleJump to startleSpeed of walking pace or more
    // (sheep top out near 1) gives a louder (startleDb), scared bleat; up to startleMax sheep,
    // then none for startleGapSecs
    startleNear: 0.1, startleSpeed: 0.65, startleJump: 0.35, startleGapSecs: 2.5, startleMax: 2, startleDb: 4,
  }

  const PREF = 'sheep.swearing'
  let swearOn = true
  try { swearOn = localStorage.getItem(PREF) !== 'off' } catch (e) { /* private mode: default on */ }

  let ctx = null, out = null, verb = null, sim = null, project = null, distance = null
  const buffers = {}           // url -> Promise<AudioBuffer | null>
  const lastPick = {}          // key -> index of the take played last (no repeats when there are two)
  let speaking = null          // the shepherd's line now playing (a new command cuts it off)
  const following = new Set()  // playing voices whose pan follows a moving source

  function load(url) {
    if (!buffers[url]) {
      buffers[url] = fetch(BASE + url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
        .then((b) => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))
        .catch(() => null)     // a missing or bad file is silent
    }
    return buffers[url]
  }

  // The audio is built as the page loads, so every file is decoded before the first tap
  // and the field background starts the moment the browser allows sound. Browsers keep a
  // page silent until its first tap, click or key press; where one already allows sound
  // (a site played often, a kiosk setting) it starts straight away.
  function boot() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return
      ctx = new AC()
      out = ctx.createGain(); out.connect(ctx.destination)
      // a small synthetic room for distance: far sounds get more of it
      verb = ctx.createConvolver()
      const n = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, n, ctx.sampleRate)
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3) }
      verb.buffer = ir
      const vg = ctx.createGain(); vg.gain.value = 0.5; verb.connect(vg); vg.connect(out)
      for (const urls of Object.values(FILES)) urls.forEach(load) // about 3 MB in all: load everything up front
      requestAnimationFrame(follow)
    }
  }
  function unlock() {
    boot()
    if (ctx && ctx.state === 'suspended' && !held()) ctx.resume()
  }

  // Pause (Jason 2026-11-19): the page's pause, or the tab going to the background, holds
  // every sound where it is (the audio clock stops); resume carries on from there.
  let pagePaused = false
  const held = () => pagePaused || document.hidden
  function hold() {
    if (!ctx) return
    if (held()) { if (ctx.state === 'running') ctx.suspend() }
    else if (ctx.state === 'suspended') ctx.resume()
  }
  function setPaused(p) { pagePaused = !!p; hold() }
  document.addEventListener('visibilitychange', hold)

  // The screen side of a field point: -1 left .. 1 right. 2D pages draw the field
  // straight onto the canvas, so it is the point's share of the field's width;
  // 3D pages set a projector through their camera.
  function sideOf(pt) {
    if (!pt) return 0
    const s = project ? project(pt.x, pt.y) : (pt.x / sim.p.canvasW) * 2 - 1
    return Math.max(-1, Math.min(1, Number.isFinite(s) ? s : 0)) * tune.panWidth
  }

  // Play a key. `at` is the source's position, or a function returning it while
  // the sound plays (a moving source); leave it out for an unpositioned sound.
  function play(key, at) {
    if (!ctx || ctx.state !== 'running') return null
    const urls = FILES[key]
    if (!urls) return null
    let i = Math.floor(Math.random() * urls.length)
    if (urls.length > 1 && i === lastPick[key]) i = (i + 1) % urls.length
    lastPick[key] = i
    const v = { src: null, pan: null, at, stopped: false }
    load(urls[i]).then((buf) => {
      if (!buf || v.stopped) return
      v.src = ctx.createBufferSource(); v.src.buffer = buf
      let node = v.src
      if (at && ctx.createStereoPanner) {
        v.pan = ctx.createStereoPanner()
        v.pan.pan.value = sideOf(typeof at === 'function' ? at() : at)
        node.connect(v.pan); node = v.pan
        if (typeof at === 'function') following.add(v)
      }
      node.connect(out)
      v.src.onended = () => { following.delete(v); if (speaking === v) speaking = null }
      v.src.start()
    })
    return v
  }

  function stop(v) {
    if (!v) return
    v.stopped = true; following.delete(v)
    try { if (v.src) v.src.stop() } catch (e) { /* already ended */ }
  }

  function follow() {
    for (const v of following) if (v.pan) v.pan.pan.setTargetAtTime(sideOf(v.at()), ctx.currentTime, 0.05)
    requestAnimationFrame(follow)
  }

  // ---- 3 the flock and the dog ----
  const rand = (a, b) => a + Math.random() * (b - a)
  const pickOf = (a) => a[Math.floor(Math.random() * a.length)]
  const dbg = (db) => (db <= -100 ? 0 : Math.pow(10, db / 20))
  const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0))
  const distDb = (d) => -20 * Math.log10(1 + 7 * d)        // 0 .. -18 dB
  const cutoff = (d) => 18000 * Math.pow(0.1, d)          // 18 kHz .. 1.8 kHz
  const wet = (d) => 0.04 + 0.5 * d

  // how far a field point is: 0 beside the camera (3D) or the dog (2D) .. 1 across the field
  function distOf(pt) {
    if (!pt || !sim) return 0
    const S = Math.min(sim.p.canvasW, sim.p.canvasH)
    if (distance) return clamp01((distance(pt.x, pt.y) - tune.near3d * S) / (tune.span3d * S))
    const dg = sim.dog && sim.dog.pos
    return dg ? clamp01(Math.hypot(pt.x - dg.x, pt.y - dg.y) / (tune.span2d * S)) : 0
  }

  // level -> treble cut -> pan -> out, plus a reverb send
  function chain(positioned) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(), send = ctx.createGain()
    lp.type = 'lowpass'; lp.Q.value = 0.5; g.connect(lp)
    let o = lp, pn = null
    if (positioned && ctx.createStereoPanner) { pn = ctx.createStereoPanner(); lp.connect(pn); o = pn }
    o.connect(out); o.connect(send); send.connect(verb)
    return { g, lp, send, pn, stopped: false }
  }
  // set a voice's level and place; `at` null = not positioned (the background)
  function place(v, gainDb, at, o) {
    const opt = o || {}, d = at ? distOf(at) * (opt.distScale || 1) : 0
    const gain = dbg(gainDb + (at ? distDb(d) : 0)), f = at ? cutoff(d) : 20000, w = at ? wet(d) : 0.02, pan = at ? sideOf(at) : 0
    if (opt.now) { v.g.gain.value = gain; v.lp.frequency.value = f; v.send.gain.value = w; if (v.pn) v.pn.pan.value = pan; return }
    const t = ctx.currentTime, k = opt.tau || 0.08
    v.g.gain.setTargetAtTime(gain, t, k); v.lp.frequency.setTargetAtTime(f, t, 0.08); v.send.gain.setTargetAtTime(w, t, 0.08)
    if (v.pn) v.pn.pan.setTargetAtTime(pan, t, 0.08)
  }
  function stopV(v, tau) {
    if (!v) return
    const k = tau || 0.08
    v.stopped = true
    v.g.gain.setTargetAtTime(0, ctx.currentTime, k)
    if (v.timer) setTimeout(() => clearInterval(v.timer), k * 6000)
    if (v.src) try { v.src.stop(ctx.currentTime + k * 6) } catch (e) { /* already ended */ }
  }
  function takeOf(key) {
    const urls = FILES[key]
    let i = Math.floor(Math.random() * urls.length)
    if (urls.length > 1 && i === lastPick[key]) i = (i + 1) % urls.length
    lastPick[key] = i
    return urls[i]
  }
  // a one-shot from a point in the field; v.onend runs once when it is over
  function oneShot(key, at, o) {
    if (!ctx || ctx.state !== 'running' || !FILES[key]) return null
    const v = chain(!!at), opt = o || {}
    place(v, opt.gainDb || 0, at, { now: true, distScale: opt.distScale })
    let ended = false
    const end = () => { if (!ended) { ended = true; if (v.onend) v.onend() } }
    load(takeOf(key)).then((buf) => {
      if (!buf || v.stopped) return end()
      v.src = ctx.createBufferSource(); v.src.buffer = buf; v.src.playbackRate.value = opt.rate || 1
      v.src.connect(v.g); v.src.onended = end; v.src.start(opt.delay ? ctx.currentTime + opt.delay : 0)
    })
    return v
  }
  function loopVoice(key, positioned) {
    const v = chain(positioned); v.g.gain.value = 0
    load(FILES[key][0]).then((buf) => {
      if (!buf || v.stopped) return
      v.src = ctx.createBufferSource(); v.src.buffer = buf; v.src.loop = true
      v.src.connect(v.g); v.src.start(0, positioned ? Math.random() * buf.duration : 0)
    })
    return v
  }
  // A loop that can play faster without its pitch going up: rebuilt from 0.1 s grains,
  // half overlapped with triangle fades (they sum to a steady level). Each grain plays
  // at normal speed; only how far it steps through the recording follows v.tempo.
  const GRAIN = 0.1, HOP = 0.05
  function grainVoice(buf, start) {
    const v = chain(true); v.g.gain.value = 0; v.tempo = 1
    const end = buf.duration - GRAIN - 0.02, wrap = (p) => ((p % end) + end) % end
    let pos = wrap(start), next = ctx.currentTime + 0.03
    v.timer = setInterval(() => {
      const now = ctx.currentTime
      if (next < now) next = now + 0.02 // the page was busy or hidden: carry on from now
      while (next < now + 0.12) {
        const src = ctx.createBufferSource(), env = ctx.createGain()
        src.buffer = buf; src.playbackRate.value = v.rate || 1; src.connect(env); env.connect(v.g) // v.rate: a fixed shade of pitch (a sheep's own), not the speed
        env.gain.setValueAtTime(0, next); env.gain.linearRampToValueAtTime(1, next + GRAIN / 2); env.gain.linearRampToValueAtTime(0, next + GRAIN)
        src.start(next, wrap(pos + rand(-0.008, 0.008)), GRAIN)
        pos = wrap(pos + HOP * v.tempo); next += HOP
      }
    }, 25)
    return v
  }

  const sheepVoice = new WeakMap()  // sheep -> { next bleat (run time), pitch }
  const live = new Set()            // bleats playing, re-placed as their sheep move
  let bleating = 0, bleats = 0, lastBleat = -9, nextGap = 12, sfxT = -1, dogWork = 0, chewBuf = null, chewM = 0
  const rustle = new Map()          // sheep -> its rustle voice
  let pantV = null, pantBuf = null, dogPace = 0, bedV = null
  const wasMoving = new WeakMap()           // sheep -> what it was doing a moment ago (for startles)
  let startleQuiet = -1, startles = 0

  // a sheep's own state: 3 panicking, 2 pressed by the dog, 1 moving, 0 standing
  function moodOf(s, walk) {
    if (s.panic) return 3
    if (s.stress > tune.pressed) return 2
    return Math.hypot(s.vel.x, s.vel.y) > tune.movingAt * walk ? 1 : 0
  }
  function bleatFrom(s, mood) {
    const sv = sheepVoice.get(s), mine = moodOf(s, sim.p.walkSpeed || 60)
    let key = 'Sheep.BleatCalm', distScale = 1
    if (mine >= 2 && Math.random() < mood.alarm) key = 'Sheep.BleatAlarm'
    else if (distOf(s.pos) > tune.farFrom) { key = 'Sheep.BleatFar'; distScale = 0.5 } // already distant: half the treatment
    const gainDb = tune.bleatDb + mood.db + (mood === tune.bleatMood.panic ? panicShare : 0) + rand(-2, 2)
    const v = oneShot(key, s.pos, { gainDb, rate: Math.pow(2, sv.semi / 12), distScale })
    if (!v) return
    v.follow = () => place(v, gainDb, s.pos, { distScale })
    live.add(v); bleating++; bleats++
    v.onend = () => { live.delete(v); bleating = Math.max(0, bleating - 1) }
    sv.next = sim.run.t + rand(mood.wait[0], mood.wait[1])
    lastBleat = ctx.currentTime
    nextGap = rand(mood.gap[0], mood.gap[1])
    if (mood === tune.bleatMood.panic) nextGap *= 1 - 0.6 * panicShare // more panicking sheep, closer together
  }
  let flockMood = 'still', panicShare = 0

  // a sheep the dog just rushed: a louder bleat, a touch higher (scared), outside the mood's spacing
  function startle(s) {
    let sv = sheepVoice.get(s)
    if (!sv) { sv = { next: 0, semi: rand(-2, 2) }; sheepVoice.set(s, sv) }
    const gainDb = tune.bleatDb + tune.startleDb + rand(-1, 1)
    const key = FILES['Sheep.Squeal'] ? 'Sheep.Squeal' : 'Sheep.BleatAlarm'
    const v = oneShot(key, s.pos, { gainDb, rate: Math.pow(2, (sv.semi + rand(0.5, 1.5)) / 12) })
    if (!v) return
    v.follow = () => place(v, gainDb, s.pos, {})
    live.add(v); bleating++; bleats++; startles++
    v.onend = () => { live.delete(v); bleating = Math.max(0, bleating - 1) }
    lastBleat = ctx.currentTime
  }

  function sfxTick() {
    if (!ctx || ctx.state !== 'running' || !sim || !sim.run || !verb) return
    const t = sim.run.t, dt = t - sfxT
    sfxT = t
    const playing = dt > 0 && dt < 1 // not paused, not the first tick of a new run
    if (!bedV) bedV = loopVoice('Pasture.Bed', false)
    place(bedV, tune.bedDb, null, { tau: 0.6 })
    for (const v of live) v.follow()
    if (playing && sim.sheep) watchSlips()

    const flock = (sim.sheep || []).filter((s) => !s.down)
    // bleats: the flock's mood sets how often; the sheep that are moving or pressed do the bleating
    if (playing && flock.length) {
      const walk = sim.p.walkSpeed || 60, moods = flock.map((s) => moodOf(s, walk))
      const count = (k) => moods.filter((m) => m >= k).length
      panicShare = count(3) / flock.length
      const prev = flockMood
      flockMood = count(3) ? 'panic' : count(2) >= tune.pressedFlock ? 'pressed' : count(1) / flock.length > tune.movingFlock ? 'moving' : 'still'
      const mood = tune.bleatMood[flockMood]
      // the flock just got more worked up: the next bleat comes on the new mood's gap, not the old long one
      if (flockMood !== prev) nextGap = Math.min(nextGap, rand(mood.gap[0], mood.gap[1]))
      const top = flockMood === 'still' ? 0 : flockMood === 'moving' ? 1 : flockMood === 'pressed' ? 2 : 3
      const ready = []
      flock.forEach((s, i) => {
        let sv = sheepVoice.get(s)
        if (!sv) { sv = { next: t + rand(0, 8), semi: rand(-2, 2) }; sheepVoice.set(s, sv) }
        if (sv.next <= t && moods[i] >= Math.min(top, 1)) ready.push({ s, m: moods[i] })
      })
      // the most worked-up sheep are the likeliest to bleat
      const best = ready.length ? Math.max(...ready.map((r) => r.m)) : 0
      const pool = ready.filter((r) => r.m >= best - 1)
      if (pool.length && bleating < mood.max && ctx.currentTime - lastBleat > nextGap) bleatFrom(pickOf(pool).s, mood)
    }

    // a sheep the dog rushes: it jumps from a walk to a run with him close
    if (sim.dog) {
      const walk = sim.p.walkSpeed || 60, S = Math.min(sim.p.canvasW, sim.p.canvasH), hit = []
      for (const s of sim.sheep || []) {
        const m = Math.hypot(s.vel.x, s.vel.y) / walk, before = wasMoving.has(s) ? wasMoving.get(s) : m
        wasMoving.set(s, Math.min(before * 0.6 + m * 0.4, m)) // drops at once, rises slowly
        if (!playing || s.down || m - before < tune.startleJump || m < tune.startleSpeed) continue
        if (Math.hypot(s.pos.x - sim.dog.pos.x, s.pos.y - sim.dog.pos.y) <= tune.startleNear * S) hit.push(s)
      }
      if (hit.length && t >= startleQuiet) { startleQuiet = t + tune.startleGapSecs; hit.slice(0, tune.startleMax).forEach(startle) }
    }

    // the rustle of the flock moving (Jason 2026-11-19: "each sheep gets its own sound"):
    // the sheep moving fastest each get their own voice of the chewing recording, from their
    // own point in it and a shade higher or lower each, placed where that sheep is and played
    // faster (pitch kept) and louder the faster it goes. A sheep that slows fades out and its
    // voice goes to the next one moving.
    if (!chewBuf && FILES['Sheep.Move']) load(FILES['Sheep.Move'][0]).then((b) => { chewBuf = b })
    const walk = sim.p.walkSpeed || 60
    const speedOf = (sh) => (playing && !sh.down && !sh.through ? Math.hypot(sh.vel.x, sh.vel.y) / walk : 0)
    const movers = flock.map((sh) => ({ sh, m: Math.min(1.6, speedOf(sh)) })).filter((r) => r.m >= tune.chewFrom).sort((a, b) => b.m - a.m)
    chewM = movers.length ? movers[0].m : 0
    const keep = new Set(movers.slice(0, tune.chewVoices + 3).map((r) => r.sh)) // a sheep with a voice keeps it while it is near the top
    for (const [sh, V] of rustle) if (!keep.has(sh) || speedOf(sh) < tune.chewFrom * 0.7) { stopV(V, 0.4); rustle.delete(sh) }
    for (const r of movers) {
      if (rustle.size >= tune.chewVoices) break
      if (!rustle.has(r.sh) && chewBuf) { const V = grainVoice(chewBuf, rand(0, chewBuf.duration)); V.shade = rand(-1, 1); V.rate = Math.pow(2, (60 * V.shade) / 1200); rustle.set(r.sh, V) }
    }
    const nv = rustle.size
    for (const [sh, V] of rustle) {
      const m = Math.min(1.6, speedOf(sh))
      V.tempo = (0.8 + 0.7 * m) * (1 + 0.06 * V.shade) // walking 1.5x, running up to about 2x, pitch kept
      place(V, tune.chewDb + 12 * Math.log10(Math.max(0.15, Math.min(m, 1.3))) - 4 * Math.log10(Math.max(1, nv)), sh.pos, { tau: 0.2 })
    }

    // panting: louder as the dog works (rises fast while he runs, falls slowly once he stops),
    // and faster or slower with how fast he is running right now (pitch kept: the grain player)
    if (sim.dog) {
      const run = playing ? Math.hypot(sim.dog.vel.x, sim.dog.vel.y) / (sim.p.dogVMax || 110) : 0
      dogWork += (run - dogWork) * (run > dogWork ? 0.1 / 0.8 : 0.1 / 5)
      dogPace += (run - dogPace) * 0.1 / 0.5
      if (!pantV && pantBuf) pantV = grainVoice(pantBuf, rand(0, pantBuf.duration))
      if (!pantBuf && FILES['Dog.Pant']) load(FILES['Dog.Pant'][0]).then((b) => { pantBuf = b })
      if (pantV) {
        pantV.tempo = tune.pantSlow + (tune.pantFast - tune.pantSlow) * Math.min(1, dogPace)
        place(pantV, dogWork < 0.05 ? -120 : tune.pantDb + 20 * Math.log10(Math.min(1, dogWork * 1.3)), sim.dog.pos, { tau: 0.25 })
      }
    }
  }

  const shepherdAt = () => (sim && sim.dog && sim.dog.owner) || (sim && sim.home)

  function say(key) {
    stop(speaking)               // the shepherd says one thing at a time: the newest wins
    speaking = play(key, shepherdAt())
  }

  // 1 every command given - the pad's words
  function command(label) {
    const line = COMMAND_LINES[label]
    if (line) say('Shepherd.Command.' + line)
  }

  // 2 the dog bolting far out from the flock
  let awayFor = 0, lastDist = 0, lastT = -1, quietUntil = 0, lastMess = null
  let slipWhineUntil = 0
  let slipUntil = 0, slipSplitT = 0, slipStrays = 0, slipPressed = 0, slipLastT = -1, wasSplit = false, splitEnd = 0
  function whine() {
    setTimeout(() => { if (sim && sim.dog) oneShot('Dog.Whine', sim.dog.pos, { gainDb: 0 }) }, tune.whineDelay * 1000)
  }
  // a slip: maybe a whine from the dog, maybe a muttered swear (with swearing on, never over the shepherd's own lines)
  function slip(why) {
    const t = sim.run.t
    if (t < tune.slipFromSecs) return
    if (t >= slipWhineUntil && t >= quietUntil && Math.random() < tune.slipWhineChance) {
      slipWhineUntil = t + tune.slipWhineGapSecs
      console.info('[sheep-audio] slip (' + why + '): whine')
      whine()
    }
    if (!swearOn || t < slipUntil || t < quietUntil || speaking) return
    if (Math.random() > tune.slipChance) return
    slipUntil = t + tune.slipGapSecs
    let pick
    do { pick = SLIP[Math.floor(Math.random() * SLIP.length)] } while (pick === lastMess && SLIP.length > 1)
    lastMess = pick
    console.info('[sheep-audio] slip (' + why + '): ' + pick)
    setTimeout(() => { if (!speaking) speaking = play(pick, shepherdAt()) }, 500)
  }
  // watched every tick while playing: only the moment a slip starts counts, not how long it lasts
  function watchSlips() {
    const run = sim.run, t = run.t
    if (t < slipLastT) { slipSplitT = 0; slipStrays = 0; slipPressed = 0; wasSplit = false; splitEnd = 0 } // a new run
    slipLastT = t
    if (run.finished) return
    // the flock split in two (the sim adds to run.split while it is): a new split after 2 s whole
    const splitting = run.split > slipSplitT
    slipSplitT = run.split
    if (splitting && !wasSplit && t - splitEnd > 2) slip('flock split')
    if (!splitting && wasSplit) splitEnd = t
    wasSplit = splitting
    let strays = 0, pressed = 0
    for (const sh of sim.sheep) {
      if (sh.down || sh.through) continue
      if (sh.stragTime > (sim.p.T_straggle || 3)) strays++
      if (!sh.panic && sh.stress > tune.slipStress) pressed++
    }
    if (strays > slipStrays) slip('a sheep strayed')
    if (pressed > 0 && slipPressed === 0) slip('a sheep pushed hard')
    slipStrays = strays; slipPressed = pressed
  }
  function watchDog() {
    if (!sim || !sim.dog || !sim.run) return
    const t = sim.run.t
    const dt = t - lastT
    lastT = t
    if (!(dt > 0) || dt > 1 || sim.run.finished || t < 3) { awayFor = 0; return } // paused, a new run, or over
    const d = sim.dog
    if (d.command === 'that_ll_do' || d.command === 'lie_down' || !sim.hull || sim.hull.length === 0) { awayFor = 0; return }
    const dist = sim.distToHull(d.pos)
    const far = Math.max(tune.farMinPx, tune.farFrac * Math.min(sim.p.canvasW, sim.p.canvasH))
    awayFor = dist > far && dist > lastDist ? awayFor + dt : dist > far ? awayFor : 0
    lastDist = dist
    if (awayFor >= tune.holdSecs) { awayFor = 0; messUp() }
  }

  function messUp() {
    const t = sim.run.t
    if (t < quietUntil) return
    quietUntil = t + tune.cooldownSecs
    slipUntil = Math.max(slipUntil, t + tune.slipGapSecs)
    slipWhineUntil = Math.max(slipWhineUntil, t + tune.slipWhineGapSecs)
    whine() // the dog knows: a whine a moment later, swearing or not
    if (!swearOn) return
    let pick
    do { pick = MESS_UP[Math.floor(Math.random() * MESS_UP.length)] } while (pick === lastMess && MESS_UP.length > 1)
    lastMess = pick
    // a beat after the mistake, and never over a command
    setTimeout(() => { if (!speaking) speaking = play(pick, shepherdAt()) }, 350)
  }

  // the swearing on / off button, next to the settings button (or in the pad's reseed row on the 2D page)
  function addSwearButton() {
    const b = document.createElement('button')
    b.id = 'swear-btn'
    b.title = 'whether the shepherd swears at the dog when it messes up'
    b.style.width = 'auto'; b.style.flex = '0 0 auto'; b.style.whiteSpace = 'nowrap' // the row's buttons are a fixed width; this label is longer
    const paint = () => { b.textContent = swearOn ? 'swearing: on' : 'swearing: off' }
    paint()
    b.addEventListener('click', () => {
      swearOn = !swearOn
      try { localStorage.setItem(PREF, swearOn ? 'on' : 'off') } catch (e) { /* not saved */ }
      paint()
    })
    const settings = document.getElementById('drawer-btn')
    const aux = document.querySelector('#controls .aux')
    if (settings && settings.parentNode) settings.parentNode.insertBefore(b, settings.nextSibling)
    else if (aux) aux.appendChild(b)
    else document.body.appendChild(b)
  }

  function init(s) {
    sim = s
    for (const ev of ['pointerdown', 'pointerup', 'click', 'keydown', 'touchstart', 'touchend']) window.addEventListener(ev, unlock, { capture: true, passive: true }) // Safari on iPhone unlocks only on the end of a touch
    try { boot(); if (ctx && ctx.state === 'suspended' && !held()) ctx.resume().catch(() => {}) } catch (e) { /* no Web Audio: silent */ }
    setInterval(watchDog, 100)
    setInterval(sfxTick, 100)
    // the dog's own mistakes the sim already counts as strikes: a sheep injured, the flock
    // panicked, sheep slammed into the fence (a mortar hit in Assault mode is not his fault)
    // a bonus goal lost is a slip too (a strike already loses `spotless`; the cooldown covers that)
    if (sim.note) { const note0 = sim.note.bind(sim); sim.note = (kind, label, x, y, extra) => { if (kind === 'objective' && extra && extra.state === 'lost') slip('goal lost'); return note0(kind, label, x, y, extra) } }
    const strike0 = sim.strike.bind(sim)
    sim.strike = (reason, x, y) => {
      const counted = strike0(reason, x, y)
      if (counted && reason !== 'mortar') messUp()
      return counted
    }
    addSwearButton()
  }

  return {
    setPaused,
    init, command, play, say,
    setProjector: (fn) => { project = fn },
    setDistance: (fn) => { distance = fn },
    get swearing() { return swearOn },
    tune,
    // what the flock sounds are doing now (for checking from the console)
    state: () => ({ audio: ctx ? ctx.state : "none", bed: bedV ? (bedV.src ? +bedV.g.gain.value.toFixed(3) : "loading") : "none", bleating, bleats, mood: flockMood, rustling: rustle.size, startles, dogPace: +dogPace.toFixed(2), flockSpeed: +chewM.toFixed(2), dogWork: +dogWork.toFixed(2),
      dist: sim ? (sim.sheep || []).map((s) => +distOf(s.pos).toFixed(2)) : [] }),
  }
})()
