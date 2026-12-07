// The painted pitch window during deterministic register changes and real audio transport.
import {launch, assert, url} from './lib.mjs';

const viewport = {width: 1657, height: 607};
const b = await launch(['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']);
const zooms = [['1', 8], ['2', 4], ['0.5', 10]];
const bounds = ({lo, hi}) => [lo, hi];
const same = (a, b) => a.lo === b.lo && a.hi === b.hi;
const fits = ({lo, hi, target, time}, span) => Number.isFinite(time) && hi - lo === span &&
  (target === null || (target >= lo + .5 && target <= hi - .5));

function fixture(id, rows) {
  const duration = 36;
  const notes = rows.map(([a, b, m], i) => ({id: i + 1, a, b, m, n: Math.round(m), ok: true}));
  const points = Array.from({length: duration * 50}, (_, i) => {
    const t = i / 50;
    const m = notes.findLast(n => n.a <= t && t < n.b)?.m ?? null;
    return [t, m, m === null ? 0 : 1, m !== null];
  });
  return {schema: 'luma.song.v1', id, title: id, method: 'Synthetic', notes, points,
    duration, hop: .02, lyrics: [], phrases: [], initialTime: 0};
}

const wide = fixture('scale-wide', [[0, 2, 60], [8.8, 12, 84], [13, 14, 86], [30, 34, 67]]);
const fast = fixture('scale-fast', [[0, 1, 60], [1, 2, 61], [2, 3, 60], [3, 4, 84], [4, 5, 60]]);
async function open(song) {
  const page = await b.newPage({viewport});
  const logs = [];
  page.on('pageerror', e => logs.push(e.message));
  await page.route('**/scale-fixture.html', async route => {
    const response = await route.fetch({url});
    const body = (await response.text()).replace(/(?<=window\.LUMA_SONG=)[\s\S]+?(?=;window\.LUMA_ASSETS=)/,
      () => JSON.stringify(song));
    await route.fulfill({contentType: 'text/html; charset=utf-8', body});
  });
  await page.goto(new URL('scale-fixture.html', url).href);
  await page.waitForFunction(() => Number.isFinite(window.Luma?.test.scale().time));
  return {page, logs};
}
const controls = (page, view, zoom) => page.evaluate(([view, zoom]) => {
  document.querySelector('[data-view="' + view + '"]').click();
  const select = document.getElementById('scaleSelect');
  select.value = zoom;
  select.dispatchEvent(new Event('change'));
}, [view, zoom]);

try {
  for (const view of ['notes', 'contour']) for (const [zoom, span] of zooms) {
    const label = view + ' / ' + span;
    const {page: p, logs} = await open(wide);
    await controls(p, view, zoom);
    const w = await p.evaluate(() => {
      const T = window.Luma.test;
      const seek = t => { T.seek(t); T.draw(); return T.scale(); };
      const low = seek(.5);
      const distant = T.viewWindow(low.time).b < 8.8;
      const high = seek(8.8);
      const labels = T.noteBoxes().filter(b => b.label).map(b => b.id);
      const tail = seek(35);
      const back = seek(.5);
      const tailFromLow = seek(35);
      const highFromTail = seek(8.8);
      T.seek(0);
      const {when} = T.fakeSing({a: 0, b: 36});
      const frames = [.5, 1.98, 2.02, 8.42, 8.46, 8.8, 9.5, 12.5, 13, 14.1, 24, 30, 34.1]
        .map(t => { T.fakeTick(when + t); return T.scale(); });
      T.fakeFinish();
      T.closeTrace(); T.seek(8.4);
      const short = T.fakeSing({a: 8.4, b: 8.7});
      T.fakeTick(short.when + .2);
      return {low, high, tail, back, tailFromLow, highFromTail, frames, distant, labels, beforeCut: T.scale()};
    });
    assert(w.frames.every(r => fits(r, span)) && [w.low, w.high, w.tail].every(r => fits(r, span)),
      label + ' keeps the painted span and half-semitone target margin');
    assert(w.distant && w.low.target === 60 && w.high.target === 84 && same(w.low, w.back) &&
      same(w.high, w.highFromTail) && same(w.tail, w.tailFromLow) &&
      w.tail.target === null && (w.tail.lo + w.tail.hi) / 2 === 60,
      label + ' frames forward, reverse and empty seeks from the destination alone');
    const [low, , rest, beforeLead, lead, onset, high, shortRest, , , longRest] = w.frames;
    assert(same(low, rest) && same(low, beforeLead) && same(lead, onset) && same(lead, high) &&
      same(high, shortRest) && longRest.lo > low.hi && onset.target === 84,
      label + ' holds through rests and prepares for the high onset within 0.35 s ' + JSON.stringify(w.frames.map(bounds)));
    assert(same(w.beforeCut, low) && w.beforeCut.target === null, label + ' ignores an entry beyond the playback segment');
    if (view === 'notes' && span === 4) assert(w.labels.includes(2) && !w.labels.includes(3),
      'Detail paints the active label and omits the future label at the plot edge');
    assert(logs.length === 0, label + ' has no page errors ' + JSON.stringify(logs));
    await p.close();

    const {page: q, logs: fastLogs} = await open(fast);
    await controls(q, view, zoom);
    const f = await q.evaluate(() => {
      const T = window.Luma.test;
      const {when} = T.fakeSing({a: 0, b: 5});
      return [0, .98, 1, 1.98, 2, 2.98, 3, 3.02, 3.98, 4, 4.02].map(t => {
        T.fakeTick(when + t);
        return T.scale();
      });
    });
    assert(f.every(r => fits(r, span)) && f.slice(0, 6).every(r => same(r, f[0])) &&
      f.slice(6, 9).every(r => same(r, f[6])) && f.slice(9).every(r => same(r, f[0])) &&
      f[6].target === 84 && f[9].target === 60, label + ' holds through steps and moves once at each contiguous leap');
    assert(fastLogs.length === 0, label + ' has no page errors through fast changes');
    await q.close();
  }

  // The newest overlapping note supplies the anchor, and the contour shares its manual correction.
  const overlap = fixture('scale-overlap', [[0, 3, 60], [1, 2, 90], [9, 11, 76]]);
  Object.assign(overlap.notes[1], {m: 89.6, originalM: 90, manual: true});
  overlap.lyrics = [{a: 0, b: 2, words: [{a: 0, b: 2, w: 'ла', c: 1}]}];
  const {page: o} = await open(overlap);
  for (const view of ['notes', 'contour']) {
    await controls(o, view, '0.5');
    const [overlapping, wordless, scored] = await o.evaluate(() => {
      const T = window.Luma.test;
      T.seek(1.5); T.draw(); const overlapping = T.scale();
      T.seek(10); T.draw();
      return [overlapping, T.scale(), window.Luma.targetAt(10)];
    });
    assert(Math.abs(overlapping.target - 89.6) < 1e-6 && overlapping.lo > 60 && fits(overlapping, 10),
      view + ' centers on the overlapping target selected by the drawn view');
    assert(wordless.target === 76 && fits(wordless, 10) && scored === null,
      view + ' follows the drawn wordless target');
  }
  await o.close();

  // The same samples through the live message path, with the 25th sample replaced by a two-octave jump.
  const {page: p} = await open(fixture('scale-mic', [[0, 1, 60]]));
  const mic = await p.evaluate(() => {
    const T = window.Luma.test;
    T.setLevel('strict');
    return [60, 84].map(last => {
      T.closeTrace(); T.seek(0);
      const {when} = T.fakeSing({a: 0, b: 2});
      for (let i = 0; i < 25; i++) {
        const m = i === 24 ? last : 60;
        T.livePush({t: when + i / 50, f: 440 * 2 ** ((m - 69) / 12), confidence: .99, db: -20});
        T.fakeTick(when + i / 50);
      }
      const live = T.scale();
      T.fakeTick(when + .66);
      const score = T.state().liveScore;
      T.fakeTick(when + 1.25);
      const rest = T.scale();
      const take = T.fakeFinish();
      T.selectTake(take.id); T.seek(.48); T.draw();
      return {live, rest, review: T.scale(), score, trace: T.state().trace};
    });
  });
  assert(same(mic[0].live, mic[1].live) && same(mic[0].review, mic[1].review) &&
    mic.every(r => fits(r.live, 8) && fits(r.review, 8) && r.rest.target === null && same(r.rest, r.live) && r.trace.points === 25) &&
    mic[1].score.sung === 25 && mic[1].score.hit === 25 && mic[1].review.target === 60,
    'a single two-octave jump stays in the trace and scores with identical live and review bounds ' + JSON.stringify(mic));
  await p.close();

  for (const view of ['notes', 'contour']) {
    const {page: guide} = await open(fast);
    await controls(guide, view, '0.5');
    const f = await guide.evaluate(view => {
      const T = window.Luma.test;
      T.seek(0); T.draw();
      const {when} = T.fakeSing({a: 0, b: 10});
      const push = (a, b, m, confidence = .99) => {
        for (let i = a; i <= b; i++) {
          const t = when + i / 50;
          T.livePush({t, f: 440 * 2 ** ((m - 69) / 12), confidence, db: -20});
          T.fakeTick(t);
        }
        return T.scale();
      };
      const initial = push(0, 8, 60);
      const spike = push(9, 9, 72);
      const wrong = push(10, 19, 73);
      const quiet = push(20, 29, 72, .5);
      const selected = push(30, 39, 72);
      const inks = [], Canvas = CanvasRenderingContext2D.prototype, stroke = Canvas.stroke;
      const color = document.createElement('canvas').getContext('2d');
      const targetStyles = (view === 'notes' ? ['#c9baf4', '#c8fbee', '#d8fff4'] : ['#a1eed8d8', '#b4a2ebc4'])
        .map(style => { color.strokeStyle = style; return color.strokeStyle; });
      Canvas.stroke = function(...args) {
        if (this.canvas.id === 'chart' && targetStyles.includes(this.strokeStyle)) inks.push(this.globalAlpha);
        return stroke.apply(this,args);
      };
      try { T.draw(); } finally { Canvas.stroke = stroke; }
      T.fakeTick(when + 2.98);
      const beforeLeap = T.scale();
      T.fakeTick(when + 3);
      const leap = T.scale();
      const returned = push(151, 160, 84);
      push(210, 219, 72);
      T.fakeTick(when + 5.2); const rest = T.scale();
      const take = T.fakeFinish();
      T.selectTake(take.id); T.seek(4.38); T.draw(); const reviewed = T.scale();
      T.seek(8); T.draw(); const empty = T.scale();
      T.closeTrace();
      const option = document.getElementById('octave');
      option.value = '-12'; option.dispatchEvent(new Event('change'));
      T.seek(.4); T.draw(); const transposed = T.scale();
      return {initial, spike, wrong, quiet, selected, beforeLeap, leap, returned, rest, reviewed, empty, transposed, inks};
    }, view);
    assert([f.initial, f.spike, f.wrong, f.quiet].every(r => same(r, f.initial) && r.shift === 0),
      view + ' a spike, wrong pitch class and low confidence leave both bounds and octave unchanged');
    assert(f.selected.shift === 12 && f.selected.target === 72 && fits(f.selected, 10) &&
      f.beforeLeap.target === 72 && f.leap.shift === 12 && f.leap.target === 96 && fits(f.leap, 10) &&
      f.returned.shift === 0 && f.returned.target === 84 && fits(f.returned, 10),
      view + ' sustained pitch selects the adjacent guide, carries it across a leap and restores the center on a sustained return');
    assert(f.rest.shift === 12 && f.rest.target === null &&
      f.reviewed.shift === 12 && f.reviewed.target === 72 && fits(f.reviewed, 10) &&
      f.empty.shift === 0 && f.empty.target === null && (f.empty.lo+f.empty.hi)/2 === 60 &&
      f.transposed.shift === 0 && f.transposed.target === 48 && fits(f.transposed, 10),
      view + ' holds the guide in a rest, reconstructs it on review and honors explicit octave choice after an empty seek');
    assert(f.inks.some(opacity => opacity > .40 && opacity < .44),
      view + ' paints the audible guide with reduced opacity');
    await guide.close();
  }

  const {page: q, logs} = await open(fast);
  const sample = () => q.evaluate(() => window.Luma.test.scale());
  const seekLive = async t => {
    await q.evaluate(t => window.Luma.test.applySeek(t), t);
    await q.waitForFunction(t => Math.abs(window.Luma.test.scale().time - t) < .2, t);
    return sample();
  };
  await q.evaluate(() => {
    const T = window.Luma.test;
    T.setRange(2.6, 3.55); T.seek(2.6);
    document.getElementById('loopBtn').click();
    const frames = window.scaleFrames = [];
    const step = () => { frames.push(T.scale()); window.scaleRaf = requestAnimationFrame(step); };
    window.scaleRaf = requestAnimationFrame(step);
    document.getElementById('listenBtn').click();
  });
  await q.waitForFunction(() => window.scaleFrames.some((r, i, rs) => i > 0 && rs[i - 1].time > 3.4 && r.time < 2.85));
  const loop = await q.evaluate(() => { cancelAnimationFrame(window.scaleRaf); return window.scaleFrames; });
  const wrapped = loop.find((r, i) => i > 0 && loop[i - 1].time > 3.4 && r.time < 2.85);
  assert(loop.every(r => fits(r, 8)) && wrapped.target === 60 && (wrapped.lo + wrapped.hi) / 2 === 60,
    'Listen keeps every painted target visible and resets on the first painted A–B wrap frame');
  const high = await seekLive(3.2);
  const low = await seekLive(.2);
  assert(high.target === 84 && low.target === 60 && [high, low].every(r => fits(r, 8)), 'live Listen seeks between registers');
  await q.locator('#stopBtn').click();
  await q.evaluate(() => {
    const T = window.Luma.test;
    T.clearRange();
    T.injectTake({a: 0, b: 5, points: [], octave: -12, view: 'contour'});
    document.querySelector('#takesList .play').click();
  });
  await q.waitForFunction(() => window.Luma.test.state().mode === 'review');
  const reviewHigh = await seekLive(3.2);
  const reviewLow = await seekLive(.2);
  assert(reviewHigh.target === 72 && reviewLow.target === 48 && [reviewHigh, reviewLow].every(r => fits(r, 8)),
    'live Review seeks use the recorded view and octave');
  await q.locator('#stopBtn').click();
  await q.evaluate(() => {
    const T = window.Luma.test;
    T.closeTrace(); T.setRange(2.6, 3.55); T.seek(3.55);
    document.getElementById('listenBtn').click();
  });
  await q.waitForFunction(() => window.Luma.test.state().mode === 'listen' && window.Luma.test.scale().time < 2.95);
  const restart = await sample();
  assert(restart.time < 2.95 && restart.target === 60 && fits(restart, 8), 'Listen restart immediately frames A from the high endpoint');
  await q.locator('#stopBtn').click();
  await q.evaluate(() => { const T=window.Luma.test; T.clearRange(); T.seek(.2); });
  await q.locator('#singBtn').click();
  await q.waitForFunction(() => window.Luma.test.state().mode === 'singing');
  const resumed = await seekLive(3.2);
  await q.waitForFunction(() => window.Luma.test.state().mode === 'singing');
  assert(resumed.target === 84 && fits(resumed, 8), 'seeking during Sing frames the destination and resumes there');
  await q.locator('#stopBtn').click();
  assert(logs.length === 0, 'real audio transport has no page errors ' + JSON.stringify(logs));
} finally {
  await b.close();
}
