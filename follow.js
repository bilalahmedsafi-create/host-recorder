"use strict";
/* WHERE IS HE IN THE SCRIPT? It listens to nothing but sound and pauses. The script says how long each piece between two punctuation marks is to say; his pauses
   say where pieces end. Every pause is weighed against every place it could be, at many reading speeds at once, so his own speed is found while he reads and a
   wrong guess is taken back a sentence later. No page code in here: tests/host-follow.mjs runs it in node. */
const FOLLOW = {
  rates: Array.from({ length: 19 }, (_, i) => 3 * 1.08 ** i), // syllables per second of sound
  rate: [5.6, 0.23], // what he most likely reads at, before anything is known
  /* [chance of a pause there, its usual length in ms, spread] after a comma, a sentence, a line, . mid = how often a second of sound holds a pause where the script has no mark */
  c: [0.55, 210, 0.6], s: [0.95, 490, 0.6], l: [0.97, 440, 0.64], mid: [0.15, 180, 0.6],
  sd: 0.1, sd0: 108, min: 110, back: 14, keep: 30, ahead: 9, again: 6.2, over: 10.5, // saying a piece again costs 6, leaving a line out 10
  long: [0.035, 6000], // any pause may also be a long one: he drinks, thinks, looks something up
};
function followUnits(lines, beats) {
  const u = []; lines.forEach((text, line) => { const p = String(text).match(/[^.!?,;:\u2014\u2013\n]+(?:[.!?,;:\u2014\u2013\n](?=\S)[^.!?,;:\u2014\u2013\n]+)*[.!?,;:\u2014\u2013\n]*["'\u201d\u2019)]*\s*/g) || [String(text)];
    p.forEach((t, k) => { const n = Math.max(0.5, beats(t)), last = k === p.length - 1, end = last ? "l" : /[.!?\n]["'\u201d\u2019)]*\s*$/.test(t) ? "s" : "c", b = u[u.length - 1]; if (b && b.line === line && n < 2 && !last) { b.n += n; b.end = end; } else u.push({ line, n, end }); }); });
  let at = 0; for (const x of u) { x.from = at; x.to = at += x.n; } return u;
}
/* lines = the texts he is about to read, beats = syllables of a text, rate = his speed when it is known. push(voiced ms, quiet ms so far) after every bit of sound. */
function follower(lines, beats, rate, F = FOLLOW) {
  const U = followUnits(lines, beats), N = U.length, L2 = Math.log(2 * Math.PI) / 2, lead = (u) => (u < 0 ? 0 : U[u].to);
  const lg = (d, [, m, s]) => { const z = Math.log(Math.max(d, 40) / m) / s; return Math.min(z * z / 2 + Math.log(s * Math.max(d, 40)) + L2, -Math.log(F.long[0] / F.long[1])); }; // cost of a pause of d ms at such a place
  const no = {}; for (const k of ["c", "s", "l"]) no[k] = -Math.log(1 - F[k][0]); const gap = [0]; for (const x of U) gap.push(gap[gap.length - 1] + no[x.end]);
  /* before[u]: the boundaries he goes back to after a slip (start of this sentence, start of this line). next[u]: the end of the line he is in */
  const before = U.map((x, i) => { const o = new Set(); let a = i, b = i; while (a > 0 && U[a - 1].end === "c") a--; while (b > 0 && U[b - 1].line === x.line) b--; o.add(a - 1).add(b - 1); return [...o]; }), next = U.map((x, i) => { let b = i; while (U[b].end !== "l") b++; return b; });
  let said = 0, quiet = 0, live = false;
  const R = F.rates.map((r) => ({ r, cost: rate ? (Math.log(r / rate) / 0.12) ** 2 / 2 : (Math.log(r / F.rate[0]) / F.rate[1]) ** 2 / 2, P: [{ said: 0, m: new Map([[-1, 0]]), skip: 0 }] }));
  /* all the ways to end at a pause of d ms, now */
  const step = (A, d, final) => {
    const o = new Map(), put = (w, c) => { if (c < (o.get(w) ?? Infinity)) o.set(w, c); }; let skipped = 0;
    for (let k = A.P.length - 1; k >= 0; k--) {
      const p = A.P[k], dur = said - p.said; if (dur > 15000 && k < A.P.length - 1) break;
      for (const [u, c0] of p.m) for (const [v, more] of u < N - 1 ? [[u, 0], [next[u + 1], F.over]] : [[u, 0]]) ways(u, v, c0 + more, dur, p, skipped);
      skipped += p.skip;
    }
    return o;
    function ways(from, u, c0, dur, p, skipped) {
        for (let w = u + 1; w < Math.min(N, u + 1 + F.ahead); w++) { const want = ((lead(w) - lead(u)) / A.r) * 1000, sd = F.sd * want + F.sd0, z = (dur - want) / sd; if (z < -4.5) break; if (z > 4.5 && w < u + F.ahead) continue; const e = U[w].end; put(w, c0 + skipped + z * z / 2 + Math.log(sd) + L2 + gap[w] - gap[u + 1] - Math.log(F[e][0]) + (final ? 0 : lg(d, F[e]))); }
        if (dur > 250 && from === u) { const c = c0 + skipped + F.again + 7.5 + (final ? 0 : lg(d, F.s)); put(u, c); if (u >= 0) for (const b of before[Math.min(N - 1, u + (U[u].end === "l" ? 0 : 1))]) if (b < u) put(b, c + 0.7); } // said something that is not in the script, or said it again
    }
  };
  const prune = (o) => { const a = [...o].sort((x, y) => x[1] - y[1]), lim = a.length ? a[0][1] + 25 : 0; return new Map(a.slice(0, F.keep).filter((x) => x[1] <= lim)); };
  const commit = (d) => { for (const A of R) { const m = prune(step(A, d)); A.P.push({ said, m, skip: -Math.log(F.mid[0] / 1000) + lg(d, F.mid) }); if (A.P.length > F.back) A.P.shift(); } };
  /* the best place right now: { unit he is in, line, sure } */
  const place = () => {
    let best = null; const by = new Map();
    for (const A of R) { let sk = 0; for (let k = A.P.length - 1; k >= 0; k--) { const p = A.P[k], dur = said - p.said; for (const [u, c0] of p.m) { const x = lead(u) + (dur / 1000) * A.r; let w = u + 1; while (w < N - 1 && U[w].to < x) w++; if (w >= N) w = N - 1; const over = w > u + 1 ? gap[w] - gap[u + 1] : 0, late = Math.max(0, (dur / 1000) * A.r - (lead(N - 1) - lead(u))) / A.r, c = A.cost + c0 + sk + over + late * 2; if (!best || c < best.c) best = { c, w, u, r: A.r, x }; const l = U[w].line; if (c < (by.get(l) ?? Infinity)) by.set(l, c); } sk += p.skip; } }
    let other = Infinity; for (const [l, c] of by) if (l !== U[best.w].line && c < other) other = c; return { line: U[best.w].line, rate: best.r, sure: other - best.c };
  };
  return {
    push(voiced, q) { if (voiced) { if (!live && quiet >= F.min && said) commit(quiet); live = true; quiet = 0; said += voiced; } else { live = false; quiet = q; } },
    place,
    /* resting: he is in a pause of this many ms. Is a line just over? Then the next one is his. */
    rest(q = quiet) { let best = null; const by = new Map(); for (const A of R) for (const [w, c0] of step(A, q)) { const c = A.cost + c0, l = w >= 0 && U[w].end === "l" ? Math.min(U[N - 1].line, U[w].line + 1) : U[Math.min(N - 1, w + 1)].line; if (!best || c < best.c) best = { c, l, r: A.r }; if (c < (by.get(l) ?? Infinity)) by.set(l, c); } for (const A of R) { let sk = 0; for (let k = A.P.length - 1; k >= 0; k--) { const p = A.P[k]; for (const [u, c0] of p.m) { const x = lead(u) + ((said - p.said) / 1000) * A.r; let w = u + 1; while (w < N - 1 && U[w].to < x) w++; w = Math.min(w, N - 1); const c = A.cost + c0 + sk - Math.log(F.mid[0] / 1000) + lg(q, F.mid) + (gap[w] - gap[Math.min(w, u + 1)]), l = U[w].line; if (!best || c < best.c) best = { c, l, r: A.r }; if (c < (by.get(l) ?? Infinity)) by.set(l, c); } sk += p.skip; } } let other = Infinity; for (const [l, c] of by) if (l !== best.l && c < other) other = c; return { line: best.l, rate: best.r, sure: other - best.c }; },
    /* he has stopped: which line did he finish last? */
    end() { const by = new Map(); let best = null; for (const A of R) for (const [w, c0] of step(A, 0, true)) { if (w < 0) continue; const c = A.cost + c0 + (U[w].end === "l" ? 0 : 3), l = U[w].line; if (!best || c < best.c) best = { c, l, r: A.r }; if (c < (by.get(l) ?? Infinity)) by.set(l, c); } if (!best) { const p = place(); return { line: p.line, rate: p.rate, sure: 0 }; } let other = Infinity; for (const [l, c] of by) if (l !== best.l && c < other) other = c; return { line: best.l, rate: best.r, sure: other - best.c }; },
    get said() { return said; },
  };
}
if (typeof module !== "undefined") module.exports = { FOLLOW, followUnits, follower };
