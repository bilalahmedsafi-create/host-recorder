"use strict";
/* THE VOICE EFFECTS: the host's own chain, in his order: EQ, gate, compressor, limiter. His numbers of 25 Dec 2026, from his settings and four
   screenshots of his plug-ins. Everything is worked out here, sample by sample. The browser's own compressor is not used: it adds gain by itself.
   No page code in here, so node can run the same file (tests/host-voice.mjs). What goes in comes out just as long and in the same place. */
const VOICE_FX = {
  /* his raw peaks land between these two. A quieter or louder recording is moved to the nearer one first, or his thresholds would mean something else */
  peaks: [-12, -8],
  /* q and the width of the 250 Hz bell are not in his text: read from the curve on his screenshot, which this follows within 0.1 dB */
  eq: { cut: 80, q: 0.88, bells: [{ f: 250, db: 2, oct: 1.1 }, { f: 2600, db: -3, oct: 1 }] },
  /* pre-open: his text says 53 ms, his screenshot 5 ms. The screenshot is the plug-in itself */
  gate: { open: -52, hyst: -6, pre: 5, attack: 3, hold: 150, release: 300, rms: 15, low: 100, high: 6000, dry: -15 },
  comp: { at: -28, ratio: 3, attack: 10, release: 150, knee: 3, rms: 5, low: 100, out: 3 },
  /* at = -14 is about -15 LUFS, -12 is about -17: the one on his screenshot, and his pick when it distorts */
  limit: { at: -12, top: -1, release: 15, look: 4 },
};
const fxDb = (v) => 20 * Math.log10(Math.max(v, 1e-9)), fxLin = (d) => 10 ** (d / 20);

/* one filter: b0 b1 b2 a1 a2, with its own memory */
function fxFilter([b0, b1, b2, a1, a2]) { let p = 0, q = 0; return (x) => { const y = b0 * x + p; p = b1 * x - a1 * y + q; q = b2 * x - a2 * y; return y; }; }
function fxCut(kind, f, Q, rate) { const w = (2 * Math.PI * f) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * Q), a0 = 1 + al, k = kind === "high" ? 1 + c : 1 - c; return [k / 2 / a0, (kind === "high" ? -k : k) / a0, k / 2 / a0, (-2 * c) / a0, (1 - al) / a0]; }
function fxBell(f, dB, oct, rate) { const w = (2 * Math.PI * f) / rate, c = Math.cos(w), s = Math.sin(w), A = 10 ** (dB / 40), al = s * Math.sinh((Math.LN2 / 2) * oct * (w / s)), a0 = 1 + al / A; return [(1 + al * A) / a0, (-2 * c) / a0, (1 - al * A) / a0, (-2 * c) / a0, (1 - al / A) / a0]; }
/* a line of n samples: what goes in comes out n samples later */
function fxDelay(n) { if (!n) return (x) => x; const b = new Float64Array(n); let i = 0; return (x) => { const y = b[i]; b[i] = x; if (++i === n) i = 0; return y; }; }

/* the points between the samples, for the true peak: 3 of them, from 24 samples */
const FX_N = 24, FX_MID = FX_N / 2 - 1, FX_TAPS = [1, 2, 3].map((k) => { const h = Array.from({ length: FX_N }, (_, i) => { const t = i - FX_MID - k / 4; return (Math.sin(Math.PI * t) / (Math.PI * t)) * (0.5 + 0.5 * Math.cos((Math.PI * t) / (FX_N / 2 + 0.5))); }), s = h.reduce((a, b) => a + b, 0); return Float64Array.from(h, (v) => v / s); });
function fxPeaks() { const b = new Float64Array(2 * FX_N); let i = 0; return (x) => { b[i] = b[i + FX_N] = x; if (++i === FX_N) i = 0; let m = Math.max(Math.abs(b[i + FX_MID]), Math.abs(b[i + FX_MID + 1])); for (const h of FX_TAPS) { let s = 0; for (let k = 0; k < FX_N; k++) s += h[k] * b[i + k]; s = Math.abs(s); if (s > m) m = s; } return m; }; } // speaks about the sample FX_N / 2 back

/* the whole chain. push(samples) gives samples back, end() gives the rest: together exactly as many as went in, at the same places */
function voiceChain({ rate = 48000, trim = 0, fx = VOICE_FX } = {}) {
  const ms = (t) => Math.max(1, Math.round((t / 1000) * rate)), ease = (t) => 1 - Math.exp(-1 / ((t / 1000) * rate)), { eq, gate: G, comp: C, limit: L } = fx, inGain = fxLin(trim);
  const eqs = [fxCut("high", eq.cut, eq.q, rate), ...eq.bells.map((b) => fxBell(b.f, b.db, b.oct, rate))].map(fxFilter);
  const gHi = fxFilter(fxCut("high", G.low, Math.SQRT1_2, rate)), gLo = fxFilter(fxCut("low", G.high, Math.SQRT1_2, rate)), gRms = ease(G.rms / 2), gOpen = fxLin(G.open) ** 2, gShut = fxLin(G.open + G.hyst) ** 2, gUp = ease(G.attack), gDown = ease(G.release), gHold = ms(G.hold), gDry = fxLin(G.dry), gWait = fxDelay(ms(G.pre)); let gp = 0, open = false, held = 0, g = 0;
  const cHi = fxFilter(fxCut("high", C.low, Math.SQRT1_2, rate)), cRms = ease(C.rms / 2), cUp = ease(C.attack), cDown = ease(C.release), cOut = fxLin(C.out), slope = 1 - 1 / C.ratio; let cp = 0, red = 0;
  const look = ms(L.look), lGain = fxLin(L.top - L.at), top = fxLin(L.top - 0.1), up = L.release / rate, peak = fxPeaks(), lWait = fxDelay(look + FX_N / 2), Q = look + 2, mq = new Float64Array(Q), mi = new Float64Array(Q), box = new Float64Array(look); let mh = 0, mt = 0, n = 0, now = 0, bi = 0, bs = 0, most = 0;
  const one = (x) => {
    let y = x * inGain; for (const f of eqs) y = f(y);
    // gate: opens above the threshold, shuts 6 dB lower and only after the hold. The plain sound stays under it at -15 dB, so a gap is never dead
    const d = gLo(gHi(y)); gp += gRms * (d * d - gp); if (gp > gOpen || (open && gp > gShut)) { open = true; held = gHold; } else if (open && --held <= 0) open = false; g += (open ? gUp : gDown) * ((open ? 1 : 0) - g); y = gWait(y) * (g + gDry);
    // compressor
    const e = cHi(y); cp += cRms * (e * e - cp); const over = 10 * Math.log10(cp + 1e-18) - C.at, want = over <= -C.knee / 2 ? 0 : over >= C.knee / 2 ? slope * over : (slope * (over + C.knee / 2) ** 2) / (2 * C.knee); red += (want > red ? cUp : cDown) * (want - red); y *= Math.exp(-red * 0.1151292546) * cOut;
    // limiter: the lowest gain any peak ahead asks for, back up at 15 dB a second, and the step into it made round
    y *= lGain; const p = peak(y), need = p > top ? 20 * Math.log10(top / p) : 0; while (mh !== mt && mq[(mt + Q - 1) % Q] >= need) mt = (mt + Q - 1) % Q; mq[mt] = need; mi[mt] = n; mt = (mt + 1) % Q; if (mi[mh] < n - look) mh = (mh + 1) % Q; n++;
    now = Math.min(mq[mh], now + up); bs += now - box[bi]; box[bi] = now; if (++bi === look) { bi = 0; bs = 0; for (const v of box) bs += v; } if (now < most) most = now; return lWait(y) * Math.exp((bs / look) * 0.1151292546);
  };
  const late = ms(G.pre) + look + FX_N / 2; let skip = late;
  const run = (x, m) => { const o = new Float32Array(m); let k = 0; for (let i = 0; i < m; i++) { const y = one(x ? x[i] : 0); if (skip) skip--; else o[k++] = y; } return o.subarray(0, k); };
  return { push: (x) => run(x, x.length), end: () => run(null, late), most: () => most };
}

/* how loud his peaks are: every second with a voice in it gives one, and the high ones among them count. Then how far to move the recording */
function fxPeakMeter(rate = 48000) { const got = []; let p = 0, s = 0, n = 0; return { push(x) { for (const v of x) { const a = Math.abs(v); if (a > p) p = a; s += v * v; if (++n === rate) { if (10 * Math.log10(s / n + 1e-18) > -48) got.push(fxDb(p)); p = s = n = 0; } } }, peak() { if (n > rate / 4 && 10 * Math.log10(s / n + 1e-18) > -48) got.push(fxDb(p)); const b = got.sort((a, c) => a - c); return b.length ? b[Math.floor(b.length * 0.8)] : null; } }; }
function fxTrim(peak, fx = VOICE_FX) { return peak == null ? 0 : Math.round(Math.max(fx.peaks[0] - peak, Math.min(0, fx.peaks[1] - peak)) * 10) / 10; }

/* loudness as every player counts it (ITU-R BS.1770, 48 kHz) */
function fxLoudness() {
  const a = fxFilter([1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), b = fxFilter([1, -2, 1, -1.99004745483398, 0.99007225036621]), q = []; let s = 0, n = 0;
  return { push(x) { for (const v of x) { const y = b(a(v)); s += y * y; if (++n === 4800) { q.push(s / n); s = n = 0; } } }, lufs() { const w = []; for (let i = 3; i < q.length; i++) w.push((q[i] + q[i - 1] + q[i - 2] + q[i - 3]) / 4); const L = (l) => -0.691 + 10 * Math.log10(l.reduce((m, v) => m + v, 0) / l.length + 1e-18), one = w.filter((v) => -0.691 + 10 * Math.log10(v + 1e-18) > -70); if (!one.length) return null; const gate = L(one) - 10; return L(one.filter((v) => -0.691 + 10 * Math.log10(v + 1e-18) > gate)); } };
}
/* the same numbers with the limiter where he wants it: -12, or -14 for 2 dB more */
const fxWith = (at) => ({ ...VOICE_FX, limit: { ...VOICE_FX.limit, at } });
/* a short piece at once, to listen to */
function fxWhole(x, at = VOICE_FX.limit.at, rate = 48000) { const m = fxPeakMeter(rate); m.push(x); const c = voiceChain({ rate, trim: fxTrim(m.peak()), fx: fxWith(at) }), a = c.push(x), b = c.end(), o = new Float32Array(x.length); o.set(a); o.set(b, a.length); return o; }
if (typeof module !== "undefined") module.exports = { VOICE_FX, voiceChain, fxPeakMeter, fxTrim, fxLoudness, fxWith, fxWhole, fxCut, fxBell };
