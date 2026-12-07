// Pure scoring engine + trace persistence + lyrics, on any trainer (default: the synthetic demo).
import {launch, open, window_, assert, url} from './lib.mjs';
const b = await launch(); const {page: p, logs} = await open(b);
const r = await p.evaluate((winSrc) => {
  const L = window.Luma, T = L.test, win = eval(winSrc), out = {win};
  const meta = {a: win.a, b: win.b, speed: 1, octave: 0, view: 'notes', tolerance: 35, slack: .05, ratio: .5, octaveFree: false, level: 'custom'};
  const midiF = m => 440 * Math.pow(2, (m - 69) / 12);
  const mk = (f, t) => ({t, songT: win.a + t, f, confidence: .95, m: f ? 69 + 12 * Math.log2(f / 440) : null, db: -20});
  const correct = []; for (let t = 0; t < win.b - win.a; t += .02) { const ref = L.targetAt(win.a + t); correct.push(mk(ref ? midiF(ref.m) : null, t)); }
  const shift = (pts, semis) => pts.map(q => ({...q, f: q.f ? q.f * 2 ** (semis / 12) : null, m: q.m !== null ? q.m + semis : null}));
  const pick = s => ({target: s.target, hit: s.hit, sung: s.sung, pct: s.pct});
  out.correct = pick(T.score(correct, meta, win.b)); out.wrong = pick(T.score(shift(correct, 3), meta, win.b));
  out.uncertain = pick(T.score(correct.map(q => ({...q, confidence: .5})), meta, win.b)); out.silence = pick(T.score(correct.map(q => ({...q, f: null, m: null})), meta, win.b));
  out.notarget = pick(T.score(correct.map(q => ({...q, songT: q.t})), {...meta, a: 0, b: 1}, 1));
  const partial = T.score(correct, meta, win.a + 1), full = T.score(correct, meta, win.b);
  out.frames = {partial: partial.frames.length, full: full.frames.length, expected: Math.floor((win.b - win.a) / .02) + 1};
  const half = correct.map((q, i) => i < correct.length / 2 ? q : shift([q], 3)[0]); out.half = pick(T.score(half, meta, win.b));
  const inj = T.injectTake({a: win.a, b: win.b, tolerance: 35, points: half.map(q => ({t: q.t, f: q.f, confidence: q.confidence, db: -20, rms: .1, peak: .3}))}); out.inject = inj;
  T.draw(); out.afterInject = {trace: T.state().trace?.id, matchText: T.state().matchText, reviewHidden: T.state().reviewHidden};
  T.seek(win.a + 1.6); T.draw(); out.afterSeek = {pos: T.state().pos, trace: !!T.state().trace, deviation: T.state().deviation};
  T.jumpMiss(1); out.afterJump = {pos: T.state().pos, missCount: T.state().missCount};
  T.closeTrace(); T.draw(); out.afterClose = {trace: T.state().trace, matchText: T.state().matchText}; T.selectTake(inj.id); T.draw(); out.afterReselect = {trace: T.state().trace?.id};
  const ly = window.LUMA_SONG.lyrics; if (ly.length) { T.closeTrace(); T.seek(ly[0].words[0].a + .05); T.draw(); out.lyric = T.state().lyric.trim(); }
  return out;
}, window_());
assert(r.correct.pct === 100, 'correct pitch scores 100 %');
assert(r.wrong.pct === 0 && r.wrong.sung === r.wrong.target, 'wrong pitch scores 0 % with every frame sung');
assert(r.uncertain.pct === 0 && r.uncertain.sung === 0, 'low-confidence pitch counts as silence');
assert(r.silence.pct === 0, 'silence under a target is a miss');
assert(r.notarget.pct === null && r.notarget.target === 0, 'no target → excluded, no NaN');
assert(r.frames.full === r.frames.expected && r.frames.partial < r.frames.full, 'one frame per grid step, no double counting');
assert(r.half.pct > 40 && r.half.pct < 60, `half right ≈ 50 % (got ${r.half.pct})`);
assert(r.afterInject.trace === r.inject.id && !r.afterInject.reviewHidden, 'attempt trace shown after recording');
assert(r.afterSeek.trace && r.afterSeek.pos > r.win.a, 'trace survives seeking');
assert(/промах/.test(r.afterJump.missCount), 'miss navigation reports a miss');
assert(r.afterClose.trace === null && r.afterClose.matchText === '—', 'closing the trace clears the readout');
assert(r.afterReselect.trace === r.inject.id, 'attempt can be re-selected');
if (r.lyric !== undefined) assert(r.lyric.length > 0, 'current lyric line rendered: ' + r.lyric);
assert(logs.length === 0, 'console clean ' + JSON.stringify(logs));
await p.screenshot({path: process.env.LUMA_SHOT || 'shot_scoring.png'});
await p.close();

// A sustained C4 makes the chromatic distance known in both views, including the exact corridor edges.
try {
  for (const view of ['notes', 'contour']) {
    const q = await b.newPage({viewport: {width: 1657, height: 607}});
    await q.addInitScript(() => {
      let song;
      Object.defineProperty(window, 'LUMA_SONG', {get: () => song, set: data => {
        data.notes = [{id: 1, a: 0, b: 2, m: 60, n: 60, ok: true}];
        data.hop = .02;
        data.points = Array.from({length: 100}, (_, i) => [i / 50, 60, 1, true]);
        data.lyrics = [];
        data.phrases = [];
        localStorage.setItem('luma.target.' + data.id, JSON.stringify({notes: data.notes, verified: [{a: 0, b: 2}]}));
        song = data;
      }});
    });
    await q.goto(url);
    const results = await q.evaluate(view => {
      const T = window.Luma.test;
      document.querySelector('[data-view="' + view + '"]').click();
      return ['easy', 'normal', 'strict'].map(level => {
        const opt = T.setLevel(level), edge = opt.tolerance / 100;
        const offsets = [0, -12, 12, 24, -edge, edge, 12-edge, 12+edge,
          -edge-.01, edge+.01, 12+edge+.01, 13];
        const match = offsets.map(d => T.score([{songT: .2, m: 60 + d, confidence: .99}],
          {...opt, a: .2, octave: 0, view}, .2).hit);
        T.closeTrace(); T.seek(0); T.draw();
        const before = T.scale(), {when} = T.fakeSing({a: 0, b: 2});
        const shift = view === 'notes' ? 12 : -12, f = 440 * 2 ** ((60 + shift - 69) / 12);
        for (let i = 0; i < 60; i++) T.livePush({t: when + i / 50, f, confidence: .99, db: -20});
        T.fakeTick(when + 1.2);
        const live = T.state(), during = T.scale(), take = T.fakeFinish();
        T.selectTake(take.id); T.seek(.5);
        const labels = [], proto = CanvasRenderingContext2D.prototype, write = proto.fillText;
        proto.fillText = function(label, ...args) {
          if (this.canvas.id === 'chart') labels.push(label);
          return write.call(this, label, ...args);
        };
        try { T.draw(); } finally { proto.fillText = write; }
        return {opt, match, before, during, live, labels, review: T.state(), reviewScale: T.scale(),
          run: T.history.takeJSON(take.id).runs[0]};
      });
    }, view);
    const presets = [[80, .12, .35], [50, .06, .5], [35, .05, .65]];
    for (const [i, result] of results.entries()) {
      const [tolerance, slack, ratio] = presets[i], shift = view === 'notes' ? 12 : -12;
      const label = view + ' / ' + result.opt.level;
      assert(result.opt.tolerance === tolerance && result.opt.slack === slack && result.opt.ratio === ratio &&
        result.match.join() === '1,1,1,1,1,1,1,1,0,0,0,0', label + ' accepts octave equivalents through both exact corridor edges');
      assert(result.live.liveScore.pct === 100 && /0 ¢ · інша октава/.test(result.live.deviation) &&
        result.review.trace.pct === 100 && result.run.octaveFree === true &&
        result.run.strict.compared > 0 && result.run.strict.inside === result.run.strict.compared && result.run.strict.median === 0 &&
        result.labels.some(x => x === '✓' || x.startsWith('✓ ')) &&
        result.during.lo - result.before.lo === shift && result.during.hi - result.during.lo === 8 &&
        result.during.target === 60 + shift && result.reviewScale.shift === shift,
        label + ' live and review show a hit on the chosen guide with consistent verified accuracy');
    }

    await q.waitForFunction(() => window.Luma.test.history.runs().length === 3);
    const level = view === 'notes' ? 'normal' : 'strict';
    const imported = await q.evaluate(async ({view, level}) => {
      const H = window.Luma.test.history, file = await H.exportPayload(false);
      const run = file.runs.find(r => r.level === level), trace = file.traces.find(t => t.runId === run.id);
      const id = 'legacy-' + level;
      if (view === 'notes') delete run.octaveFree;
      else run.octaveFree = false;
      Object.assign(run, {id, match: 0, hit: 0, cmpKey: run.cmpKey.replace(':octave-free', '')});
      trace.runId = id;
      return H.importPayload({...file, runs:[run], traces:[trace]});
    }, {view, level});
    assert(imported.imported === 1, view + ' imports a legacy ' + level + ' record');
    await q.reload();
    await q.waitForFunction(() => window.Luma.test.takes().filter(t => t.restored).length === 4);
    const restored = await q.evaluate(async level => {
      const T = window.Luma.test, old = T.takes().find(t => t.runId === 'legacy-' + level), H = T.history;
      T.setLevel(level); T.selectTake(old.id); T.seek(.5); T.draw();
      return {old, deviation:T.state().deviation, legacy:await H.rescore(old.runId),
        stored:H.runs().find(r => r.id === old.runId), key:H.key()};
    }, level);
    assert(restored.old.pct === 100 && /0 ¢ · інша октава/.test(restored.deviation) &&
      restored.legacy.hit === restored.legacy.target && restored.legacy.stored.hit === 0 &&
      restored.stored.match === 0 && restored.stored.cmpKey !== restored.key,
      view + ' legacy ' + level + ' replay uses the fixed rule and retains the saved aggregate');
    await q.close();
  }
} finally {
  await b.close();
}
