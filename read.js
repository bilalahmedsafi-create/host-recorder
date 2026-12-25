"use strict";
/* READING ON: press record once and read a whole part, with no key between the lines. One long take, and the page finds out where each line sits in it.
   To start again somewhere he clicks that line (or presses the key) and simply goes on reading. The join is found by sound: the page looks for the
   words he now begins with in the older reading, and cuts there. Loaded before app.js and uses its helpers. */
const beats = (t) => (String(t).match(/[\p{L}\p{N}'\u2019.,]+/gu) || []).reduce((n, w) => { const d = (w.match(/\d/g) || []).length; if (d) return n + (d === 4 && !/[,.]\d/.test(w) ? 5 : d * 2 + (/\d,\d/.test(w) ? 2 : 0)) + (/[a-z]/i.test(w) ? 1 : 0); const c = w.replace(/[^\p{L}]/gu, ""); if (!c) return n; if (c.length > 1 && c.length < 5 && c === c.toUpperCase()) return n + c.length; return n + Math.max(1, (c.toLowerCase().replace(/(?:[^laeiouy]es|[^td]ed|[^l]e)$/, (m) => m[0]).match(/[aeiouy\u00e0-\u00ff]+/g) || []).length); }, 0);
const HOP = 480; // 10 ms at 48 kHz

/* 10 ms loudness frames, and the pauses in them: [from, to] in frames */
function levels(x) { const H = 480, n = Math.floor(x.length / H), e = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = i * H; k < (i + 1) * H; k++) s += x[k] * x[k]; e[i] = db(Math.sqrt(s / H)); } return e; }
function pauses(e, t, min = 12) { const o = []; for (let i = 0, a = -1; i <= e.length; i++) { const q = i < e.length && e[i] <= t; if (q && a < 0) a = i; if (!q && a >= 0) { if (i - a >= min) o.push([a, i]); a = -1; } } return o; }
/* where each line ends in one long read: every end sits in a pause; the lines' own lengths and the longer pauses decide which.
   len = how long each line is to say, rate = his own speed when only a part of the lines was read (else it follows from the sound). Returns { ends: [pause index per line], cost } */
function fit(e, ps, t, len, rate) {
  const n = len.length, P = ps.length, sum = new Float32Array(e.length + 1); for (let i = 0; i < e.length; i++) sum[i + 1] = sum[i] + (e[i] > t ? 1 : 0);
  const at = [0, ...ps.map((p) => (p[0] + p[1]) >> 1)], said = at.map((k) => sum[k]), all = len.reduce((a, b) => a + b, 0), r = rate || all / Math.max(1, said[P]), long = ps.map((p) => Math.min(80, p[1] - p[0])), mid = median(long) || 1;
  const gain = long.map((d) => 1.1 * Math.log2(Math.max(d, 6) / mid)), best = [new Float64Array(P + 1).fill(Infinity)], from = []; best[0][0] = 0;
  for (let i = 0; i < n; i++) { const b = new Float64Array(P + 1).fill(Infinity), f = new Int32Array(P + 1).fill(-1), want = len[i] / r, sd = 0.16 * want + 14; for (let q = i + 1; q <= P; q++) for (let p = q - 1; p >= i; p--) { if (best[i][p] === Infinity) continue; const d = (said[q] - said[p] - want) / sd; if (d > 6) break; const c = best[i][p] + d * d - (q < P || rate ? gain[q - 1] : 0); if (c < b[q]) { b[q] = c; f[q] = p; } } best.push(b); from.push(f); }
  const back = (m, q) => { const o = []; for (let i = m; i > 0; i--) { o.unshift(q - 1); q = from[i - 1][q]; if (q < 0) return null; } return o; };
  return { best, back, P };
}

/* the sound of speech as numbers, 100 a second (mel cepstrum), to find the same words said a second time */
const MEL = (() => { const N = 512, fb = [], m = (f) => 2595 * Math.log10(1 + f / 700), h = (x) => 700 * (10 ** (x / 2595) - 1), a = m(120), b = m(7000), K = 26; const p = Array.from({ length: K + 2 }, (_, i) => (h(a + ((b - a) * i) / (K + 1)) * N) / 16000); for (let k = 0; k < K; k++) { const w = []; for (let i = Math.ceil(p[k]); i < p[k + 2]; i++) w.push([i, i < p[k + 1] ? (i - p[k]) / (p[k + 1] - p[k]) : (p[k + 2] - i) / (p[k + 2] - p[k + 1])]); fb.push(w); } return { N, K, fb, C: 12 }; })();
function voiceprint(x) {
  const { N, K, fb, C } = MEL, y = new Float32Array(Math.floor(x.length / 3)); for (let i = 0; i < y.length; i++) y[i] = (x[3 * i] + x[3 * i + 1] + x[3 * i + 2]) / 3; const n = Math.max(0, Math.floor((y.length - 400) / 160)), o = Array(n), re = new Float64Array(N), im = new Float64Array(N), mel = new Float64Array(K), avg = new Float64Array(C);
  for (let f = 0; f < n; f++) {
    re.fill(0); im.fill(0); for (let i = 0; i < 400; i++) { const k = f * 160 + i; re[i] = (y[k] - 0.97 * (k ? y[k - 1] : 0)) * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / 399)); }
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
    for (let L = 2; L <= N; L <<= 1) { const an = (-2 * Math.PI) / L, wr = Math.cos(an), wi = Math.sin(an); for (let i = 0; i < N; i += L) { let c = 1, s = 0; for (let k = 0; k < L / 2; k++) { const a = i + k, b = a + L / 2, tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const q = c * wr - s * wi; s = c * wi + s * wr; c = q; } } }
    for (let k = 0; k < K; k++) { let s = 1e-9; for (const [i, w] of fb[k]) s += w * (re[i] * re[i] + im[i] * im[i]); mel[k] = Math.log(s); }
    const v = new Float32Array(C); for (let c = 0; c < C; c++) { let s = 0; for (let k = 0; k < K; k++) s += mel[k] * Math.cos((Math.PI * (c + 1) * (k + 0.5)) / K); v[c] = s * (1 + 5 * Math.sin((Math.PI * (c + 1)) / 22)) / 8; avg[c] += v[c]; } o[f] = v;
  }
  for (const v of o) for (let c = 0; c < C; c++) v[c] -= avg[c] / n; return o;
}
/* finds q inside t: { from, to, cost } in frames, best first */
function findSame(q, t, top = 2) {
  const n = q.length, m = t.length, C = MEL.C; let c0 = new Float64Array(m + 1), s0 = new Int32Array(m + 1), l0 = new Int32Array(m + 1); for (let j = 0; j <= m; j++) s0[j] = j;
  for (let i = 1; i <= n; i++) { const c1 = new Float64Array(m + 1).fill(Infinity), s1 = new Int32Array(m + 1), l1 = new Int32Array(m + 1), a = q[i - 1]; for (let j = 1; j <= m; j++) { const b = t[j - 1]; let d = 0; for (let k = 0; k < C; k++) { const z = a[k] - b[k]; d += z * z; } d = Math.sqrt(d); let c = c0[j - 1] + d, s = s0[j - 1], l = l0[j - 1]; if (i > 1) { const up = c0[j] + d * 1.3, le = c1[j - 1] + d * 0.6; if (up < c) { c = up; s = s0[j]; l = l0[j]; } if (le < c) { c = le; s = s1[j - 1]; l = l1[j - 1]; } } c1[j] = c; s1[j] = s; l1[j] = l + 1; } c0 = c1; s0 = s1; l0 = l1; }
  const all = []; for (let j = 1; j <= m; j++) if (j - s0[j] > n * 0.5 && j - s0[j] < n * 2) all.push({ from: s0[j], to: j, cost: c0[j] / n }); all.sort((x, y) => x.cost - y.cost); const o = []; for (const a of all) { if (o.every((b) => Math.abs(a.from - b.from) > 30)) o.push(a); if (o.length >= top) break; } return o;
}

/* the lines of one piece, laid over its sound between a0 and b0 (samples) */
function layout(pcm, lens, a0, b0, t) {
  const n = lens.length, e = levels(pcm.subarray(a0, b0)), N = e.length, span = (a, b) => { let v = 0, s = 0, pk = 0; for (let i = Math.max(0, Math.floor((a - a0) / HOP)); i < Math.min(N, Math.ceil((b - a0) / HOP)); i++) if (e[i] > t) { v++; s += 10 ** (e[i] / 10); } for (let i = a; i < b; i++) { const q = Math.abs(pcm[i]); if (q > pk) pk = q; } return { a: Math.round(a), b: Math.round(b), voiced: v / 100, rms: v ? 10 * Math.log10(s / v) : -90, peak: pk }; };
  if (n === 1) return [span(a0, b0)];
  const ps = pauses(e, t, 8).filter((p) => p[0] > 0 && p[1] < N); ps.push([N - 1, N]); let cut = null;
  if (ps.length >= n) { const f = fit(e, ps, t, lens), r = f.best[n][f.P] < Infinity && f.back(n, f.P); if (r) cut = r.slice(0, -1).map((k) => ps[k]); }
  if (!cut) { const all = lens.reduce((x, y) => x + y, 0); let s = 0; cut = lens.slice(0, -1).map((l) => { s += l; const m = Math.round((s / all) * N); let best = m; for (let k = Math.max(1, m - 40); k < Math.min(N - 1, m + 40); k++) if (e[k] < e[best]) best = k; return [best, best]; }); for (let i = 1; i < cut.length; i++) if (cut[i][0] <= cut[i - 1][0]) cut[i] = [cut[i - 1][0] + 1, cut[i - 1][0] + 1]; }
  const out = []; let a = a0; for (const [p, q] of cut) { const mid = a0 + ((p + q) / 2) * HOP; out.push(span(a, Math.min(mid, a0 + p * HOP + 0.2 * SR))); a = Math.max(mid, a0 + q * HOP - 0.09 * SR); } out.push(span(a, b0)); return out;
}
/* where in pcm (between lo and hi) the words of q are said: the sample just before them, in the pause if there is one. null = they are not in there. */
function cutBefore(q, pcm, lo, hi, t, end) {
  lo = Math.max(0, Math.round(lo)); hi = Math.min(pcm.length, Math.round(hi)); if (!q || q.length < 45 || hi - lo < q.length * HOP * 0.6) return null;
  const x = pcm.subarray(lo, hi), r = findSame(q, voiceprint(x), 4); if (!r.length) return null; const far = r.find((o) => o.cost > r[0].cost * 1.25), sure = r[0].cost < 11.5 || (r[0].cost < 13.5 && (!far || far.cost > r[0].cost * 1.12) && r.length > 1); if (!sure) return null;
  const same = r.filter((o) => o.cost <= r[0].cost * 1.25 && o.cost < 11.5), hit = (same.length ? same : [r[0]]).sort((u, v) => (end ? v.to - u.to : u.from - v.from))[0], e = levels(x), f = end ? hit.to : hit.from;
  if (end) { for (let k = Math.max(0, f - 12); k < Math.min(e.length, f + 60); k++) if (e[k] <= t && e[k + 1] <= t && e[k + 2] <= t && e[k + 3] <= t) { let z = k; while (z < e.length && e[z] <= t) z++; return lo + Math.round(((k + z) / 2) * HOP); } return lo + (f + 2) * HOP; }
  for (let k = Math.min(e.length - 1, f + 12); k > Math.max(3, f - 60); k--) if (e[k] <= t && e[k - 1] <= t && e[k - 2] <= t && e[k - 3] <= t) { let z = k; while (z > 0 && e[z] <= t) z--; return lo + Math.round(((k + z) / 2) * HOP); } return lo + Math.max(0, f - 2) * HOP;
}
const head = (pcm, a, b = pcm.length) => (b - a > 0.6 * SR ? voiceprint(pcm.subarray(a, Math.min(b, a + 1.7 * SR))) : null), tail = (pcm, a, b) => (b - a > 0.6 * SR ? voiceprint(pcm.subarray(Math.max(a, b - 1.7 * SR), b)) : null);

// ---------------------------------------------------------------- while he reads
/* a part = the lines up to the next camera part */
const isLine = (i) => P.items[i]?.t === "line", partEnd = (i) => { let m = i; for (let k = i; k < P.items.length && P.items[k].t !== "cam"; k++) if (isLine(k)) m = k; return m; };
const linesOf = (a, b) => { const o = []; for (let k = a; k <= b; k++) if (isLine(k)) o.push(k); return o; }, lineBefore = (i) => { for (let k = i - 1; k >= 0 && P.items[k].t !== "cam"; k--) if (isLine(k)) return k; return -1; }, lineAfter = (i) => { for (let k = i + 1; k < P.items.length && P.items[k].t !== "cam"; k++) if (isLine(k)) return k; return -1; };
const knownRate = () => (P.items.reduce((n, x) => n + (take(x)?.voiced ? beats(x.text) : 0), 0) > 150 ? voicePace() : 0);
function track(s) { V.ls = linesOf(s, partEnd(s)); V.f = follower(V.ls.map((i) => P.items[i].text), beats, knownRate()); V.k = V.tick = V.votes = 0; V.want = -1; V.rested = false; V.sp = vad.speech; }
function goLine(i) { if (i === cur) return; const o = cur; cur = P.pos = i; redraw(o); redraw(i); follow(false); }
function startRun(s) { V.run = true; V.pieces = [{ s, a: V.a }]; V.base = V.safe = V.a; V.chunks = 0; V.id = Math.random().toString(36).slice(2, 7); track(s); note(); }
/* the marked line follows his voice (follow.js). It is a guess that is corrected all the time: what counts is found afterwards, from the sound. */
function runTick(ms) {
  V.f.push(vad.on ? ms : 0, vad.quiet); let p = null; if (vad.on) { V.rested = false; if (++V.tick % 12 === 0) p = V.f.place(); } else if (!V.rested && vad.quiet >= 300) { V.rested = true; p = V.f.rest(vad.quiet); }
  if (p) { if (p.line === V.k) V.votes = 0; else if (p.line === V.k + 1 || p.sure > 1.5 || (V.want === p.line && ++V.votes >= 2)) { V.k = p.line; V.votes = 0; goLine(V.ls[V.k]); } else { if (V.want !== p.line) V.votes = 0; V.want = p.line; } }
  if (frames - V.safe > 15 * SR) keepSafe();
}
/* every 15 seconds the running take is put on the disk, so a crash or an empty battery loses no more than that */
let safeChain = Promise.resolve();
function note() { P.live = { id: V.id, n: V.chunks, day: today(), pieces: V.pieces.map((p) => [p.s, p.a - V.base, p.b == null ? null : p.b - V.base]) }; }
function keepSafe() { const a = V.safe, b = frames, dir = takesDir, name = `unsaved-${V.id}-${pad(V.chunks++, 4)}.wav`, x = sliceOf(keep, a, b); V.safe = b; safeChain = safeChain.then(() => writeFile(dir, name, new Blob([wavHead(x.length), pcm24(x)]))).catch(fail); note(); save(); }
async function dropSafe(dir, id, n, proj) { await safeChain; for (let k = 0; k < n; k++) await dir.removeEntry(`unsaved-${id}-${pad(k, 4)}.wav`).catch(() => {}); if (proj.live?.id === id) delete proj.live; }
async function rescue() {
  const l = P.live; if (!l) return; const K = []; let at = 0; for (let k = 0; k < l.n; k++) try { const x = await readWav(`unsaved-${l.id}-${pad(k, 4)}.wav`); K.push({ at, b: x }); at += x.length; } catch { break; } lastWav = null;
  const ps = l.pieces.filter((p) => p[1] < at).map(([s, a, b]) => ({ s, a, b: Math.min(b ?? at, at) })); if (at > SR && ps.length) { const r = await storeRun(K, ps, { id: l.id, n: l.n, day: l.day }); if (r) toast(`The page was closed while you were reading. I saved ${mins(at / SR)} of it.`); } else { await dropSafe(takesDir, l.id, l.n, P); save(); }
}
/* start again from line j, without stopping: what was said from j on is thrown away, what came before stays */
function restartAt(j) {
  if (!V.run || !isLine(j)) return; const now = frames, s0 = V.pieces[0].s; if (partEnd(j) !== partEnd(s0)) return toast("That line is in another part. Finish this one first.");
  V.pieces[V.pieces.length - 1].b = now; while (V.pieces.length && V.pieces[V.pieces.length - 1].s >= j) V.pieces.pop(); V.pieces.push({ s: j, a: now }); keep.from = V.pieces[0].a - 1024; vad.heard = 0; track(j); goLine(j); redraw(j); note(); save(); state(); toast("Go on from the marked line.");
}
/* how: "end" = the part is read to its end, "stop" = he stops somewhere in it, "drop" = stop, and forget what was said since the last start */
async function finishRun(how) {
  if (!V.run) return; const ps = V.pieces, l = ps[ps.length - 1], z = partEnd(l.s), K = keep, job = { id: V.id, n: V.chunks }, quiet = vad.heard < 160, said = vad.speech - V.sp; l.b = frames; if (how === "drop" || quiet) l.drop = true;
  job.at = quiet || l.drop ? null : V.f.end(); if (how === "end" && !quiet && !P.practice) { const q = said / ((V.ls.reduce((n, i) => n + beats(P.items[i].text), 0) / job.at.rate) * 1000); const left = V.ls.length - 1 - job.at.line; if (hasTake(P.items[z]) || !(left === 0 ? q > 0.4 : left === 1 ? job.at.sure < 4 && q > 0.75 && q < 1.35 : false)) how = "stop"; } if (how === "end" && !l.drop) job.to = z;
  if (quiet && ps.length === 1) { stopVoice(); await dropSafe(takesDir, job.id, job.n, P); save(); return toast(how === "drop" ? "Stopped. Nothing was kept." : "I heard nothing, so nothing was saved."); }
  const next = job.to != null ? nextIdx(z) : -1; stopVoice(); const work = storeRun(K, ps, job);
  if (job.to != null) { // straight on: the camera part, or the next part of the voice
    if (next >= 0 && !P.practice) { if (P.items[next].t === "cam") { select(next); return openPart(next); } if (!hasTake(P.items[next])) { select(next); return startVoice(); } }
    const m = await work; if (m < 0) return; const o = firstOpen(z); select(o >= 0 ? o : z); setJust(z); return P.practice ? 0 : toast(o >= 0 ? "Saved. This is your next open line." : "Everything is recorded. Press Finish.");
  }
  state("Saving", ""); const m = await work; if (m == null || m < 0 || V.on || C.step) return state(); const n = nextIdx(m), open = n >= 0 && P.items[n].t === "line" && !hasTake(P.items[n]) ? n : firstOpen(m + 1); select(open >= 0 ? open : m); setJust(m);
  if (P.practice) return; if (P.open && !job.found && job.sure < ASK && linesOf(ps[ps.length - 1].s, z).length > 1) return stopAsk(m); toast(open < 0 ? "Saved. Everything is recorded." : "Saved. The next open line is marked.");
}

// ---------------------------------------------------------------- from one long read to lines
function putTakes(proj, name, ls, sp, meta) { ls.forEach((i, q) => { const x = proj.items[i], s = sp[q], t = { f: name, a: s.a, b: s.b, n: meta.n, run: 1, q, e1: meta.e1, heard: +((s.b - s.a) / SR).toFixed(2), voiced: +s.voiced.toFixed(2), rms: +s.rms.toFixed(1), peak: +s.peak.toFixed(3), day: meta.day, g: meta.g, warn: s.peak > 0.985 ? "Too loud, it crackles" : "" }; if (!q && meta.warn) t.warn ||= meta.warn; x.takes.push(t); x.pick = x.takes.length - 1; delete x.old; }); }
const lensOf = (ls) => ls.map((i) => Math.max(1, beats(P.items[i].text)));
/* at which line did he stop? His own older reading knows it best (the last words, found in there), else his speed does. */
async function whereStopped(ls, pcm, a0, b0, t, at) {
  at ||= followed(ls, pcm, a0, b0, t); if (at.sure >= ASK) return { m: Math.min(at.line, ls.length - 1), found: false, sure: at.sure }; const fits = (m) => { const v = share(ls.slice(0, m + 1), pcm, a0, b0, t); return v > 0.7 && v < 1.5; };
  const q = tail(pcm, a0, b0), old = ls.map((i) => take(P.items[i])); if (q && old[0]) { const f = old[0].f; let k = 0; while (k + 1 < ls.length && old[k + 1]?.f === f) k++; if (old[0].run && k > 0) { const w = await readWav(f), c = cutBefore(q, w, old[0].a, Math.min(w.length, old[0].a + (b0 - a0) * 1.6 + 6 * SR), t, true); if (c != null) { let best = 0; for (let j = 0; j <= k; j++) if (Math.abs(old[j].b - c) < Math.abs(old[best].b - c)) best = j; if (fits(best)) return { m: best, found: true }; } }
    for (let j = 0; j < Math.min(5, ls.length); j++) if (old[j]) { const w = await readWav(old[j].f); if (cutBefore(q, w, old[j].a, old[j].b + 0.3 * SR, t, true) != null && fits(j)) return { m: j, found: true }; } }
  return { m: Math.min(at.line, ls.length - 1), found: false, sure: at.sure };
}
async function storeRun(K, ps, job) {
  const proj = P, dir = takesDir, z = partEnd(ps[ps.length - 1].s), hold = linesOf(ps[0].s, job.to ?? cur).map((i) => proj.items[i]), t = thr(), day = job.day || today(), g = S.gain; pendingSaves++; for (const x of hold) saving.add(x); let last = -1;
  try {
    await reached(ps[ps.length - 1].b + 0.17 * SR + 1024); const part = ps.map((p, k) => { const pcm = sliceOf(K, p.a, p.b + (k === ps.length - 1 ? Math.round(0.15 * SR) : 0)), m = measure(pcm, p.b - p.a); return { ...p, to: ps[k + 1]?.s, pcm, m }; }).filter((p) => p.m.heard > 0.25); if (!part.length) return -1;
    await closeOpen(part[0], proj, t);
    for (let k = 0; k < part.length; k++) {
      const p = part[k], nx = part[k + 1]; if (p.drop) continue; const a0 = Math.round(p.m.a); let b0 = Math.round(p.m.b), ls, sure = true;
      if (p.to != null) { ls = linesOf(p.s, lineBefore(p.to)); const c = nx && cutBefore(head(nx.pcm, Math.round(nx.m.a), Math.round(nx.m.b)), p.pcm, a0, b0, t); if (c != null && c > a0 + 0.2 * SR && holds(ls, p.pcm, a0, c, t)) b0 = Math.min(b0, c); else sure = !nx || !hears(p, ls, a0, b0, t); }
      else if (job.to != null) ls = linesOf(p.s, job.to); else { const all = linesOf(p.s, z), w = await whereStopped(all, p.pcm, a0, b0, t, job.at); ls = all.slice(0, w.m + 1); job.found = w.found; job.sure = w.found ? 99 : w.sure; if (!w.found) job.open = true; }
      if (!ls.length) continue; const first = proj.items[ls[0]], name = `read-${pad(ls[0] + 1, 4)}-${first.id}-take${(first.n = (first.n || first.takes.length) + 1)}.wav`, sp = layout(p.pcm, lensOf(ls), a0, b0, t), said = sp.reduce((n, s) => n + s.voiced, 0), q = said / (lensOf(ls).reduce((x, y) => x + y, 0) / voicePace()), known = proj.items.reduce((n, y) => n + (hasTake(y) ? words(y.text) : 0), 0) > 150;
      const warn = known && ls.length > 1 && q < 0.68 ? "Read much faster than usual. Was a line skipped?" : known && ls.length > 1 && q > 1.55 ? "Much longer than the words. Is something said twice?" : "";
      await writeFile(dir, name, new Blob([wavHead(p.pcm.length), pcm24(p.pcm)])); putTakes(proj, name, ls, sp, { n: p.pcm.length, e1: b0, day, g, warn }); last = ls[ls.length - 1]; if (nx && !sure) p.unsure = nx.s; if (job.open) proj.open = { f: name, s: ls[0], m: last };
    }
    for (const p of part) if (p.unsure != null) { const x = take(proj.items[p.unsure]); if (x) x.warn ||= JOIN_WARN; }
    if (P === proj) { const a = lineBefore(part[0].s); if (a >= 0) await tie(a, part[0].s, t); const b = last >= 0 ? lineAfter(last) : -1; if (b >= 0) await tie(last, b, t); }
    await dropSafe(dir, job.id, job.n, proj); if (P === proj) { await save(true); redrawAll(); renderNav(); } return last;
  } catch (e) { fail(e); return -1; } finally { pendingSaves--; for (const x of hold) saving.delete(x); if (P === proj) for (const x of hold) redraw(P.items.indexOf(x)); }
}
const JOIN_WARN = "Listen to how this line joins the one before it";
/* the words he starts with now were not in the piece before. Fine when he stopped right there, a question when the piece is much longer than its lines. */
const ASK = 3; // under this the sound left it open which line was the last
let picking = false; const stopShut = () => { picking = false; document.body.classList.remove("picking"); $("stopq").hidden = true; };
/* the sound did not settle where he stopped: he is asked, once, with the line on screen */
function stopAsk(m) { const b = (t, f, c = "") => el("button", { textContent: t, className: c, onclick: f }); $("stopq").hidden = false; $("stopq-t").textContent = `Saved. Was this the last line you read? “${P.items[m].text.replace(/\n/g, " ").slice(0, 90)}”`;
  $("stopq-b").replaceChildren(b("Yes", () => { if (P.open) P.open.ok = 1; save(); stopShut(); $("doc").focus(); }, "primary"), b("No, let me click it", () => { picking = true; document.body.classList.add("picking"); $("stopq-t").textContent = "Click the last line you read."; $("stopq-b").replaceChildren(b("Never mind", stopShut)); $("stopq-b").firstChild.blur(); })); }
async function lastLineIs(m) {
  const o = P.open; stopShut(); if (!o || !isLine(m) || m < o.s || partEnd(m) !== partEnd(o.s)) return toast("That line is not in what you just read."); const pcm = await readWav(o.f), old = P.items.flatMap((x) => (x.takes || []).filter((k) => k.f === o.f)); if (!old.length) return; delete P.open;
  relay(P, o.f, linesOf(o.s, m), pcm, old, old[0].a, old[old.length - 1].e1, thr()); P.open = { f: o.f, s: o.s, m, ok: 1 }; await save(true); redrawAll(); renderNav(); const n = nextIdx(m), k = n >= 0 && !hasTake(P.items[n]) ? n : firstOpen(m + 1); select(k >= 0 ? k : m); setJust(m); toast("Got it. The next open line is marked.");
}
/* lays one long read over other lines than first thought */
function relay(proj, f, ls, pcm, old, a0, b0, t) { const meta = { n: old[0].n, e1: b0, day: old[0].day, g: old[0].g, warn: "" }; for (const x of proj.items) if (x.takes) { const was = take(x); x.takes = x.takes.filter((k) => k.f !== f); x.pick = was && x.takes.includes(was) ? x.takes.indexOf(was) : x.takes.length - 1; } putTakes(proj, f, ls, layout(pcm, lensOf(ls), a0, b0, t), meta); }
/* The same words can be said in two places. A place found by its sound alone once threw away a minute of good voice, so it only counts when the sound before it
   holds about as much speech as its lines have, and the follower ends on the same line. */
const spokenSecs = (pcm, a, b, t) => levels(pcm.subarray(Math.max(0, Math.round(a)), Math.max(0, Math.round(b)))).reduce((n, v) => n + (v > t), 0) / 100, beatsOf = (ls) => lensOf(ls).reduce((x, y) => x + y, 0);
function followed(ls, pcm, a, b, t) { const f = follower(ls.map((i) => P.items[i].text), beats, knownRate()), e = levels(pcm.subarray(Math.round(a), Math.round(b))); let q = 0; for (let i = 0; i < e.length; i++) { const on = e[i] > t; q = on ? 0 : q + 10; f.push(on ? 10 : 0, q); } return f.end(); }
const share = (ls, pcm, a, b, t, pace = voicePace()) => (spokenSecs(pcm, a, b, t) * pace) / beatsOf(ls);
function holds(ls, pcm, a, c, t) { if (c == null || !ls.length) return false; const q = share(ls, pcm, a, c, t, knownRate() || (ls.length > 1 ? followed(ls, pcm, a, c, t).rate : 0) || voicePace()); if (q < 0.78 || q > 1.5) return false; if (ls.length < 2) return true;
  const z = partEnd(ls[0]), all = linesOf(ls[0], z), w = followed(all, pcm, a, c, t); return w.line === ls.length - 1 || (w.sure < ASK && q > 0.9 && q < 1.15); }
const hears = (p, ls, a0, b0, t) => { const e = levels(p.pcm.subarray(a0, b0)); return e.reduce((n, v) => n + (v > t), 0) / 100 > (lensOf(ls).reduce((x, y) => x + y, 0) / voicePace()) * 1.25 + 0.8; };
const redrawAll = () => P.items.forEach((x, i) => spoken(x) && redraw(i));
/* after a stop only a guess says which line was the last (ok = he said so himself). The line he goes on from settles it, and a half line he had begun before the stop goes. */
async function closeOpen(p, proj, t) {
  const o = proj.open; if (!o) return; delete proj.open; const j = p.s; if (j <= o.s || partEnd(j) !== partEnd(o.s) || !proj.items.some((x) => x.takes?.some((k) => k.f === o.f))) return; const ls = linesOf(o.s, lineBefore(j)); if (ls.some((i) => i > o.m && proj.items[i].takes.length)) return;
  const pcm = await readWav(o.f), old = proj.items.flatMap((x) => (x.takes || []).filter((k) => k.f === o.f)), a0 = old[0].a, end = old[old.length - 1].e1, hit = cutBefore(head(p.pcm, Math.round(p.m.a), Math.round(p.m.b)), pcm, a0, end, t), c = holds(ls, pcm, a0, hit, t) ? hit : null, off = (l) => Math.abs(Math.log(share(l, pcm, a0, end, t)));
  if (c == null && (o.ok || j === o.m + 1 || off(ls) > 0.47 || off(ls) > off(linesOf(o.s, o.m)) - 0.1)) return; relay(proj, o.f, ls, pcm, old, a0, c ?? end, t);
}
/* two lines that are used from two different readings: the same word must end the one and start the other */
async function tie(i, j, t = thr()) {
  const A = take(P.items[i]), B = take(P.items[j]); if (!A || !B || A.f === B.f || (!A.run && !B.run)) return; const more = A.run && A.e1 - A.b > 0.3 * SR, before = B.run && B.q > 0; if (B.warn === JOIN_WARN) B.warn = ""; if (!more && !before) return;
  const a = await readWav(A.f), b = await readWav(B.f); if (more) { const c = cutBefore(head(b, B.a, B.run ? b.length : B.b), a, A.b - 12 * SR, Math.min(A.e1, A.b + 12 * SR), t); if (c != null && c > A.a + 0.1 * SR && holds([i], a, A.a, Math.min(c, A.e1), t)) { A.b = Math.min(c, A.e1); return; } }
  if (before) { const c = cutBefore(tail(a, A.a, A.b), b, Math.max(0, B.a - 12 * SR), B.a + 12 * SR, t, true); if (c != null && c < B.b - 0.1 * SR && holds([j], b, c, B.b, t)) { B.a = c; return; } } if (more || before) B.warn ||= JOIN_WARN;
}
const tieBoth = async (i) => { if (!isLine(i)) return; const a = lineBefore(i), b = lineAfter(i); if (a >= 0) await tie(a, i); if (b >= 0) await tie(i, b); save(); for (const k of [a, i, b]) if (k >= 0) redraw(k); };
/* one long pause (he read ahead) becomes a short one; everything else in a long read stays exactly as he said it */
function squeeze(x, t, most = 1.1, to = 0.8) {
  const e = levels(x), cut = pauses(e, t, Math.round(most * 100)); if (!cut.length) return x; const out = []; let from = 0, F = 480; for (const [a, b] of cut) { const h = (to / 2) * SR; out.push([from, a * HOP + h + F]); from = b * HOP - h; } out.push([from, x.length]);
  const o = new Float32Array(out.reduce((n, [a, b]) => n + b - a, 0) - F * cut.length); let p = 0; out.forEach(([a, b], k) => { for (let i = a; i < b; i++) { const j = i - a, w = b - i, g = (k && j < F ? j / F : 1) * (k < out.length - 1 && w <= F ? (w - 1) / F : 1); o[p + j] += x[i] * g; } p += b - a - F; }); return o;
}
