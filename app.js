"use strict";
/* Host Recorder: one page, no server, nothing uploaded. Sections: helpers, script, storage, audio, camera, studio, camera part, setup, finish. */
const $ = (id) => document.getElementById(id), SR = 48000, TEST = new URLSearchParams(location.search).has("test");
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), db = (x) => 20 * Math.log10(Math.max(x, 1e-7));
const words = (t) => (String(t).match(/[^\s]*[\p{L}\p{N}][^\s]*/gu) || []).length, pad = (n, k = 2) => String(n).padStart(k, "0");
const clock = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600); return (h ? h + ":" + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ":" + pad(s % 60); };
const mins = (s) => s < 90 ? Math.round(s) + " s" : s < 5400 ? Math.round(s / 60) + " min" : (s / 3600).toFixed(1) + " h";
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
const safeName = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().replace(/\.+$/, "").slice(0, 80) || "Script";
const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
let toastT; function toast(msg, err) { const t = $("toast"); t.textContent = msg; t.className = "on" + (err ? " err" : ""); clearTimeout(toastT); toastT = setTimeout(() => (t.className = ""), err ? 7000 : 3200); }
const DEF = { mic: "", cam: "", res: "1080", lock: false, theme: "auto", read: 22, pf: 40, pw: 620, px: 50, pmove: "voice", pstyle: "full", autostop: true, count: 3, mirror: true, flip: false, hideme: false, ghost: true, chapters: false, level: true, gain: 0, grid: false, br: "high", fps: 30, lip: 0, pic: {}, keys: {}, practiced: "", flow: "on", vfx: -14 };
let S = { ...DEF, ...JSON.parse(localStorage.getItem("hr-set") || "{}") };
function applySettings() {
  localStorage.setItem("hr-set", JSON.stringify(S));
  const r = document.documentElement; r.dataset.theme = S.theme === "auto" ? (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light") : S.theme;
  r.style.setProperty("--read", S.read + "px"); r.style.setProperty("--pf", S.pf + "px"); r.style.setProperty("--pw", S.pw + "px");
  $("prompt").style.left = S.px + "%"; $("prompt").classList.toggle("flip", S.flip); for (const v of ["v1", "v2", "ghost"]) $(v).classList.toggle("mir", S.mirror); $("camera").classList.toggle("hideme", S.hideme); $("grid").hidden = !S.grid; $("gain").value = $("gain1").value = S.gain; for (const id of ["gv", "gv1"]) $(id).textContent = (S.gain > 0 ? "+" : "") + S.gain + " dB";
}

// ---------------------------------------------------------------- keys: every one can be changed
const ACTS = { rec: ["Record. While recording: done, go on", " ", "PageDown"], again: ["Say this line again", "r", "PageUp"], back: ["Line up. While recording: again from one line up", "ArrowUp"], down: ["Line down", "ArrowDown"], stop: ["Stop here", "Enter"], drop: ["Stop, and forget what I just said", "Escape"],
  listen: ["Listen to what you just read, or stop it", "l"], listenOn: ["Listen from here on", "Shift+l"], prev: ["Take before", "ArrowLeft"], next: ["Next take", "ArrowRight"], del: ["Delete this take", "Backspace", "Delete"], undo: ["Bring the deleted take back", "z"], watch: ["Watch the camera take", "w"],
  edit: ["Change the words of a line", "e"], note: ["Leave a note for the editor", "f"], open: ["Jump to the next open line", "n"], later: ["Do this camera part later", "s"], pic: ["Picture settings", "p"], zin: ["Bigger text. On camera: zoom in", "="], zout: ["Smaller text. On camera: zoom out", "-"], keys: ["Show the keys", "?"] };
const keysOf = (a) => S.keys[a] || ACTS[a].slice(1), KN = { " ": "Space", Escape: "Esc", ArrowUp: "\u2191", ArrowDown: "\u2193", ArrowLeft: "\u2190", ArrowRight: "\u2192", PageDown: "Page Down", PageUp: "Page Up", "=": "+", "-": "\u2212" };
const keyName = (k) => !k ? "" : k.startsWith("Shift+") ? "Shift " + keyName(k.slice(6)) : KN[k] || (k.length === 1 ? k.toUpperCase() : k), label = (a) => keyName(keysOf(a)[0]);
function keyOf(e) { if (e.metaKey || e.ctrlKey || e.altKey || /^(Shift|Control|Alt|Meta|CapsLock|Dead|Unidentified|Tab)$/.test(e.key)) return null; const k = { "+": "=", _: "-" }[e.key] || e.key; return k.length === 1 ? (e.shiftKey && k.toLowerCase() !== k.toUpperCase() ? "Shift+" : "") + k.toLowerCase() : k; }
const actOf = (e) => { const k = keyOf(e); return k && Object.keys(ACTS).find((a) => keysOf(a).includes(k)); };
/* one key does one thing: a key taken from another action leaves that action */
function bind(a, slot, k) { let from = null; for (const b in ACTS) { const l = [...keysOf(b)]; if (l.includes(k) && !(b === a && l[slot] === k)) { if (b !== a) from = b; S.keys[b] = l.filter((x) => x !== k); } } const l = [...keysOf(a)]; l[slot] = k; S.keys[a] = l.filter(Boolean); applySettings(); return from; }
function show(id) { for (const s of ["start", "setup", "studio"]) $(s).hidden = s !== id; $("camera").hidden = true; }

// ---------------------------------------------------------------- the script
/* a colour -> "cam" (yellow), "note" (pink, green) or "" */
function mark(c) {
  if (!c) return ""; let m, r, g, b;
  if ((m = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i))) { const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1]; [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  else if ((m = c.match(/rgba?\(([^)]+)\)/i))) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); [r, g, b] = p; if (p[3] === 0) return ""; }
  else if (/^yellow$/i.test(c)) return "cam"; else return "";
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 40) return "";
  if (r > 200 && g > 170 && b < Math.min(r, g) - 40 && Math.abs(r - g) < 75) return "cam";
  return "note";
}
function parseHtml(src) {
  const d = new DOMParser().parseFromString(src, "text/html"), css = {};
  for (const s of d.querySelectorAll("style")) for (const m of s.textContent.matchAll(/\.([\w-]+)\s*\{([^}]*)\}/g)) { const b = m[2].match(/background(?:-color)?\s*:\s*([^;]+)/i); if (b) css[m[1]] = b[1].trim(); }
  const own = (n) => { const st = (n.getAttribute("style") || "").match(/background(?:-color)?\s*:\s*([^;]+)/i); if (st) return st[1].trim(); if (n.tagName === "MARK") return "yellow"; for (const c of n.classList) if (css[c]) return css[c]; return null; };
  const out = [];
  const flush = (runs, tag) => {
    const text = runs.map((r) => r.t).join("").replace(/[\s\u00a0]+/g, " ").trim(); if (!text) return;
    let n = { cam: 0, note: 0, "": 0 }; for (const r of runs) n[r.m] += r.t.replace(/[\s\u00a0]/g, "").length;
    const all = n.cam + n.note + n[""]; out.push({ tag, text, cam: n.cam / all > 0.6, note: n.note / all > 0.6, mixed: n.cam > 0 && n.cam / all <= 0.6 });
  };
  const inline = (n, m, runs, tag) => {
    for (const k of n.childNodes) {
      if (k.nodeType === 3) runs.push({ t: k.data, m });
      else if (k.nodeType === 1 && !/^(STYLE|SCRIPT|IMG)$/.test(k.tagName)) {
        if (k.tagName === "BR") { flush(runs.splice(0), tag); continue; }
        const c = own(k), mm = c ? mark(c) : m;
        if (/^(P|DIV|H[1-6]|LI|UL|OL|TABLE|TBODY|TR|TD|SECTION|BLOCKQUOTE)$/.test(k.tagName)) { flush(runs.splice(0), tag); const t2 = /^H[1-6]$/.test(k.tagName) ? "h" : tag, r2 = []; inline(k, mm, r2, t2); flush(r2, t2); }
        else inline(k, mm, runs, tag);
      }
    }
  };
  const top = []; inline(d.body, "", top, "p"); flush(top, "p");
  return build(out);
}
function parseText(src) { // plain text or markdown; [CAM] ... [/CAM] marks a camera part
  const out = []; let cam = false;
  for (let raw of src.replace(/\r/g, "").replace(/<!--[\s\S]*?-->/g, "").split("\n")) {
    let l = raw.trim(); if (!l) continue; const a = /\[CAM\]/i.test(l), z = /\[\/CAM\]/i.test(l); if (a) cam = true;
    const h = l.match(/^#{1,6}\s+(.*)/), t = (h ? h[1] : l).replace(/\[\/?\w+\]/g, " ").replace(/[*_`]+/g, "").replace(/\s+/g, " ").trim();
    if (t) out.push({ tag: h ? "h" : "p", text: t, cam: cam && !h, first: a }); if (z) cam = false;
  }
  return build(out);
}
function build(ps) {
  const r = { title: "", say: [], items: [], full: false }; let spots = 0, begun = !ps.some((p) => p.tag === "h");
  for (const p of ps) {
    const t = p.text;
    if (p.tag === "h") { if (!r.title) { r.title = t.replace(/^VO\s*[-–]\s*/i, ""); continue; } begun = true; r.items.push({ t: "h", text: t }); continue; }
    if (/^say it\s*:/i.test(t)) { for (const x of t.replace(/^say it\s*:/i, "").split("|")) { const [w, ...s] = x.split("="); if (s.length) r.say.push({ w: w.trim(), s: s.join("=").trim() }); } continue; }
    const m = t.match(/\((\d+) spots?\)/i); if (m && /^host\s*:/i.test(t)) spots = +m[1];
    if (/^(voiceover|key|host)\s*:/i.test(t)) continue;
    if (p.note || /^https?:\/\/\S+$/.test(t) || (p.cam && /https?:\/\//.test(t))) { if (p.cam || /https?:/.test(t)) r.full = true; r.items.push({ t: "note", text: t }); continue; }
    if (!begun && !p.cam && words(t) < 4) continue;
    r.items.push({ t: p.cam ? "cam" : "line", text: t, first: p.first });
  }
  /* yellow paragraphs in a row: one part, unless the doc's own number of spots says that they are separate */
  const alone = r.items.filter((x) => x.t === "cam").length, runs = r.items.filter((x, i) => x.t === "cam" && r.items[i - 1]?.t !== "cam").length;
  if (!(spots && spots === alone && spots !== runs)) { const o = []; for (const x of r.items) { const q = o[o.length - 1]; if (x.t === "cam" && q?.t === "cam" && !x.first) q.text += "\n" + x.text; else o.push(x); } r.items = o; }
  number(r.items); r.title ||= "Script"; return r;
}
function number(items) { let c = 0; for (const x of items) { delete x.first; if (x.t === "cam") x.no = ++c; if (spoken(x)) { x.id ||= Math.random().toString(36).slice(2, 9); x.takes ||= []; x.pick ??= -1; } } }
const spoken = (x) => x && (x.t === "line" || x.t === "cam");
const norm = (t) => t.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^\p{L}\p{N}']+/gu, " ").trim();
/* a camera part in short prompts: whole clauses where they fit, long ones split near the middle before a joining word */
const JOIN = /^(and|but|because|that|so|who|which|when|if|to|with|from|in|on|at|or|as|of|where|while|for|by|than|into|about)$/i;
function phrases(text) {
  const out = [];
  for (const para of text.split("\n")) for (const sent of para.match(/[^.!?]+(?:[.!?]+(?=\S)[^.!?]+)*[.!?]*["'\u201d\u2019)]*\s*/g) || [para]) {
    let cl = [[]]; for (const x of sent.trim().split(/\s+/).filter(Boolean)) { cl[cl.length - 1].push(x); if (/[,;:\u2014]["'\u201d]?$/.test(x)) cl.push([]); }
    cl = cl.filter((c) => c.length); const m = []; for (const c of cl) { const p = m[m.length - 1]; if (p && (p.length < 4 || c.length < 3) && p.length + c.length <= 10) p.push(...c); else m.push([...c]); }
    const cut = (c) => { if (c.length <= 9) return out.push(c.join(" ")); const mid = c.length / Math.ceil(c.length / 8); let best = Math.round(mid), bs = 99; for (let k = 3; k <= Math.min(9, c.length - 3); k++) { const v = Math.abs(k - mid) - (JOIN.test(c[k]) ? 2.6 : 0) + (JOIN.test(c[k - 1]) ? 2 : 0); if (v < bs) { bs = v; best = k; } } out.push(c.slice(0, best).join(" ")); cut(c.slice(best)); };
    m.forEach(cut);
  }
  return out;
}
const docId = (u) => (String(u).match(/\/document\/(?:u\/\d+\/)?d\/([\w-]{20,})/) || [])[1];
async function fetchDoc(url) {
  const id = docId(url); if (!id) throw Error("That is not a Google Doc link.");
  let r; try { r = await fetch(`https://docs.google.com/document/d/${id}/export?format=html`, { credentials: "omit" }); } catch { throw Error(location.protocol === "file:" ? "A page opened from a file cannot load the link. Paste the script below instead." : "Google did not let me read it. Set the doc to “Anyone with the link”, or paste the script below."); }
  if (!r.ok) throw Error("Google did not let me read it. Set the doc to “Anyone with the link”, or paste the script below.");
  const p = parseHtml(await r.text()); if (!p.items.some(spoken)) throw Error("I found no lines in that doc."); return p;
}

// ---------------------------------------------------------------- storage: the folder is the truth, the browser only remembers where it is
let P = null, root = null, takesDir = null;
const idb = () => new Promise((ok, no) => { const r = indexedDB.open("host-recorder", 1); r.onupgradeneeded = () => r.result.createObjectStore("p", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function idbDo(mode, fn) { const d = await idb(); return new Promise((ok, no) => { const q = fn(d.transaction("p", mode).objectStore("p")); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); }
async function writeOnce(dir, name, data) { const h = await dir.getFileHandle(name, { create: true }), w = await h.createWritable(); try { await w.write(data); await w.close(); } catch (e) { try { await w.abort(); } catch {} throw e; } return h; }
/* a virus scanner or a Drive folder can hold a file for a moment: try again before he is bothered with it */
async function writeFile(dir, name, data) { for (let n = 0; ; n++) try { return await writeOnce(dir, name, data); } catch (e) { if (n > 3 || /Quota|NotAllowed|Security|NotFound|TypeMismatch/.test(e.name)) throw e; await wait(150 * 2 ** n); } }
const readBlob = async (dir, name) => (await dir.getFileHandle(name)).getFile();
let saveChain = Promise.resolve(), saveT;
function save(now) { clearTimeout(saveT); if (!P || P.practice) return; if (!now) { saveT = setTimeout(() => save(true), 400); return; }
  const snap = JSON.stringify(P, null, 1), p = P, r = root;
  return (saveChain = saveChain.then(async () => { const n = p.items.filter(spoken); await idbDo("readwrite", (s) => s.put({ id: p.id, title: p.title, root: r, at: Date.now(), done: n.filter(hasTake).length, all: n.length, json: r ? null : snap })); if (r) await writeFile(r, "project.json", snap); }).catch(fail)); }
function fail(e) { console.error(e); toast("Could not save: " + (e.name === "QuotaExceededError" ? "the disk is full." : e.message) + " Stop and check the folder.", true); }
async function useFolder(dir) { root = await dir.getDirectoryHandle(safeName(P.title), { create: true });
  try { const old = JSON.parse(await (await readBlob(root, "project.json")).text()); if (old.id !== P.id && old.items.some(hasTake)) { root = null; throw Error("That folder already has recordings of this script. Use “Open a recording folder” on the start page, or choose another folder."); } } catch (e) { if (!root) throw e; }
  takesDir = await root.getDirectoryHandle("takes", { create: true }); P.where = dir.name; await save(true); }
async function pickDir() { if (TEST) return navigator.storage.getDirectory(); return showDirectoryPicker({ mode: "readwrite", id: "host-recorder", startIn: "documents" }); }
async function openProject(rec) {
  if (rec.root) { if (!TEST && (await rec.root.queryPermission({ mode: "readwrite" })) !== "granted" && (await rec.root.requestPermission({ mode: "readwrite" })) !== "granted") return toast("I need your OK to use the folder.", true);
    root = rec.root; P = JSON.parse(await (await readBlob(root, "project.json")).text()); takesDir = await root.getDirectoryHandle("takes", { create: true }); }
  else { root = takesDir = null; P = JSON.parse(rec.json); }
  sweep(); if (P.live) await rescue().catch(fail); openSetup();
}
const hasTake = (x) => spoken(x) && x.pick >= 0 && !!x.takes[x.pick], take = (x) => (hasTake(x) ? x.takes[x.pick] : null);

// ---------------------------------------------------------------- microphone: raw 48 kHz samples, no browser processing
let ac, micStream, micNode, gainNode, lipNode, recDest, frames = 0, keep = null, vad = { speech: 0, quiet: 0, on: false, heard: 0, floor: null, low: [], sum: 0, n: 0 }, peakHold = 0, micErr = "";
const WORKLET = `registerProcessor("tap",class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1024);this.n=0}process(i){const c=i[0];const n=c[0]?c[0].length:128;for(let k=0;k<n;k++){let v=0;for(const h of c)v+=h[k];this.b[this.n++]=c.length?v/c.length:0;if(this.n===1024){this.port.postMessage(this.b);this.n=0}}return true}})`;
/* the device he picked, and only that one ("ideal" is a wish: Chrome then stays on the computer's default). Gone = the default, and he is told. */
async function pickDev(kind, make) {
  const gum = (id) => navigator.mediaDevices.getUserMedia(make(id)); if (!S[kind]) return gum(undefined);
  try { return await gum({ exact: S[kind] }); } catch (e) { if (!["OverconstrainedError", "NotFoundError"].includes(e.name)) throw e; const st = await gum(undefined); S[kind] = ""; applySettings(); toast(`The ${kind === "mic" ? "microphone" : "camera"} you picked is not connected. Using “${st.getTracks()[0].label}”.`, true); return st; }
}
/* The recording runs on a clock of its own (sinkId none), never on the speakers': a speaker that hangs, or is held by another audio program, once stopped the mic while
   the page still said "Recording". Playing back has its own (spk). */
let spk = null; const speaker = async () => { spk ||= new AudioContext({ sampleRate: SR }); await Promise.race([spk.resume(), wait(800)]); return spk; };
/* the speakers may be held by another program: then say so, or he waits for a sound that never comes */
let hushT = 0; function hush(c) { const t0 = c.currentTime; clearTimeout(hushT); hushT = setTimeout(() => { if (c !== spk || c.currentTime - t0 > 0.5 || !playing.length) return; spk = null; const ends = playing.map((s) => s.onended); stopPlay(); for (const f of ends) f?.(); c.close().catch(() => {}); toast("Your speakers do not answer, so I cannot play this. Recording works all the same.", true); }, 1500); }
/* no sound at all for 2 s, not even silence: keep what is there, then open the mic afresh */
let missed = 0, mending = false; setInterval(async () => { if (!micStream || !micNode || mending) return; if (++missed < 5) return; mending = true; const was = V.on || C.live; try { let kept; if (V.run) kept = finishRun("stop"); else if (V.on) stopVoice(false); if (C.live) abortCam(); const c = ac; ac = null; closeMic(); c?.close().catch(() => {}); await openMic(); await kept; toast(was ? "The sound stopped coming in. What you read until then is saved. Check the last line and press record again." : "The microphone was stuck. It works again.", was); } catch (e) { toast(micHelp(e), true); } missed = 0; mending = false; }, 500);
async function openMic() {
  closeMic(); micErr = ""; flat = 0; floorNew();
  micStream = await pickDev("mic", (id) => ({ audio: { deviceId: id, echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: { ideal: SR }, channelCount: { ideal: 1 } } }));
  if (!ac) { const c = new AudioContext({ sampleRate: SR, latencyHint: "interactive", sinkId: { type: "none" } }); await c.audioWorklet.addModule("data:text/javascript," + encodeURIComponent(WORKLET)); ac = c; }
  { const g = micStream.getAudioTracks()[0].getSettings(), on = [["echoCancellation", "echo cancellation"], ["noiseSuppression", "noise suppression"], ["autoGainControl", "auto gain"]].filter(([k]) => g[k]).map((x) => x[1]); const m = $("rawmsg"); m.textContent = on.length ? `The browser does not let me turn off ${on.join(" and ")} for this microphone, so the sound is not raw.` : "Raw sound: 48 kHz, 24 bit. Noise suppression, echo cancellation and auto gain are off."; m.className = on.length ? "hint bad" : "hint ok"; P && (P.raw = !on.length); }
  await ac.resume(); const src = ac.createMediaStreamSource(micStream); gainNode = ac.createGain(); gainNode.gain.value = 10 ** (S.gain / 20); lipNode = ac.createDelay(0.5); lipNode.delayTime.value = S.lip / 1000; recDest = ac.createMediaStreamDestination(); recDest.channelCount = 1; micNode = new AudioWorkletNode(ac, "tap", { numberOfInputs: 1, numberOfOutputs: 1 }); micNode._src = src; src.connect(gainNode).connect(micNode); gainNode.connect(lipNode).connect(recDest);
  const mute = ac.createGain(); mute.gain.value = 0; micNode.connect(mute).connect(ac.destination);
  missed = 0; micNode.port.onmessage = (e) => onChunk(e.data);
  micStream.getAudioTracks()[0].onended = () => { micErr = "The microphone was unplugged."; if (V.run) finishRun("stop"); else if (V.on) stopVoice(false); if (C.live) abortCam(); toast(micErr + " Plug it in and press record again.", true); micStream = null; };
}
function closeMic() { if (micStream) for (const t of micStream.getTracks()) { t.onended = null; t.stop(); } micStream = null; if (micNode) { micNode.port.onmessage = null; micNode._src.disconnect(); gainNode.disconnect(); lipNode.disconnect(); micNode.disconnect(); micNode = null; } }
const micOk = async () => { if (!micStream) await openMic(); if (ac.state !== "running") await ac.resume(); };
const thr = () => clamp((vad.floor ?? P?.room?.db ?? -62) + 11, -56, -24);
/* how loud is it when he says nothing? The quietest tenth of a second of the last 30. It follows a fan that starts, and it mends a room check that he talked through. */
function floorTick(s, n) { vad.sum += s; vad.n += n; if (vad.n < 4800) return; vad.low.push(db(Math.sqrt(vad.sum / vad.n))); vad.sum = vad.n = 0; if (vad.low.length > 300) vad.low.shift(); if (vad.low.length >= 80) vad.floor = Math.min(...vad.low) + 2; }
const floorNew = () => { vad.floor = null; vad.low = []; vad.sum = vad.n = 0; };
/* the mic's volume: the recording, the meter and the camera's own sound all sit behind it. The room's noise goes up and down with it. */
function setGain(v) { v = clamp(Math.round(v), -12, 30); if (P?.room) P.room.db += v - S.gain; floorNew(); S.gain = v; if (gainNode) gainNode.gain.value = 10 ** (v / 20); applySettings(); }
let loudAt = 0, talk = -90, talkT = 0, flat = 0;
const micName = () => micStream?.getAudioTracks()[0]?.label || "this microphone";
/* nothing at all from the mic for 3 s: the wrong one is picked, or it is muted (AirPods in their case, a phone that is not there) */
const deaf = () => flat > 3000 && (!$("setup").hidden || V.on || C.live);
/* listens to every microphone at once while he talks and takes the one that hears him best */
async function findMic() {
  const b = $("findmic"), open = []; b.disabled = true; b.textContent = "Keep talking";
  try {
    await micOk().catch(() => {}); if (!ac) return; const ds = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput" && !["default", "communications"].includes(d.deviceId));
    await Promise.all(ds.map(async (d) => { try { const st = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: d.deviceId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); const an = ac.createAnalyser(); an.fftSize = 8192; const src = ac.createMediaStreamSource(st); src.connect(an); open.push({ d, st, src, an, v: [] }); } catch {} }));
    await wait(1200); const buf = new Float32Array(8192); for (let k = 0; k < 25; k++) { await wait(160); for (const o of open) { o.an.getFloatTimeDomainData(buf); let q = 0; for (const x of buf) q += x * x; o.v.push(db(Math.sqrt(q / buf.length))); } }
    for (const o of open) { o.v.sort((x, y) => x - y); o.top = o.v[Math.floor(o.v.length * 0.85)]; }
    const best = open.sort((x, y) => y.top - x.top)[0]; if (!best || best.top < -58) return toast("No microphone heard you. Speak louder, and check that yours is plugged in and not muted.", true);
    S.mic = best.d.deviceId; P.room = null; $("roommsg").textContent = ""; setGain(0); applySettings(); await openMic(); await fillDevices(); toast(`“${best.d.label}” hears you best. It is picked now.`);
  } catch (e) { toast(micHelp(e), true); } finally { for (const o of open) { o.src.disconnect(); o.st.getTracks().forEach((t) => t.stop()); } b.disabled = false; b.textContent = "Find my mic"; }
}
function loudness(ms) { talkT -= ms; const p = db(peakHold); if (vad.on) { talk = Math.max(p, talk - 0.25); talkT = 1200; } if (frames - loudAt < 4800) return; loudAt = frames;
  const [t, c] = deaf() ? [`I hear nothing from “${micName()}”`, "bad"] : talkT <= 0 ? ["Speak to see your level", ""] : talk > -1.5 ? ["Too loud, turn it down", "bad"] : talk > -19 ? ["Good level", "ok"] : ["Too quiet, turn it up", "bad"]; if (talkT <= 0) talk = -90; $("micmsg").textContent = deaf() ? "Say something. If the bar stays empty, press “Find my mic” and keep talking for 5 seconds." : "Say something at your normal reading volume. The bar should reach the marked zone.";
  for (const id of ["db1", "db2", "db3"]) { const q = Math.min(0, talkT > 0 ? talk : p); $(id).textContent = `${q < -59 ? "\u2212\u221e" : (Math.round(q) || 0).toString().replace("-", "\u2212")} dB \u00b7 ${t}`; $(id).className = "db " + c; } }
async function autoGain() { const b = $("autogain"); b.disabled = true; b.textContent = "Read something out loud"; try { const x = await grab(5000), m = measure(x, x.length); if (m.heard < 1) return toast("I did not hear you. Is this the right microphone?", true); const d = Math.min(-22 - m.rms, -5 - db(m.peak)); setGain(S.gain + d); toast(`Volume set to ${S.gain > 0 ? "+" : ""}${S.gain} dB.${S.gain > 20 ? " That is a lot, sit closer or turn the mic up on the device." : ""}`); } finally { b.disabled = false; b.textContent = "Set it for me"; } }
function onChunk(b) {
  missed = 0;
  let s = 0, p = 0; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); s += b[i] * b[i]; if (a > p) p = a; }
  const d = db(Math.sqrt(s / b.length)), ms = (b.length / SR) * 1000; frames += b.length; flat = d - S.gain < -75 ? flat + ms : 0; floorTick(s, b.length);
  if (keep && !V.on && !C.live && !pendingSaves && C.step !== "saving") keep = null;
  if (keep) { keep.push({ at: frames - b.length, b }); while (keep.length && keep.from != null && keep[0].at + 1024 < keep.from) keep.shift(); }
  if (d > thr()) { vad.speech += ms; vad.heard += ms; vad.quiet = 0; vad.on = true; } else { vad.quiet += ms; vad.on = false; }
  peakHold = Math.max(p, peakHold * 0.93); const x = clamp((db(peakHold) + 60) / 60, 0, 1);
  loudness(ms); for (const id of ["m1", "m2", "m3"]) { const m = $(id); m.style.transform = `scaleX(${x})`; m.classList.toggle("hot", peakHold > 0.97); }
  if (V.on && !C.live && frames % (SR / 2) < b.length) $("st1").textContent = "Recording " + clock((frames - V.t0) / SR); roomTick(b);
  for (const f of listeners) f(b, d, p); if (C.live) prompterTick(); if (V.on && V.run) runTick(ms);
}
const listeners = new Set();
async function grab(ms) { await micOk(); const out = []; let n = 0; const need = (ms / 1000) * SR; await new Promise((r) => { const f = (b) => { out.push(b.slice()); n += b.length; if (n >= need) { listeners.delete(f); r(); } }; listeners.add(f); }); const a = new Float32Array(n); let o = 0; for (const b of out) { a.set(b, o); o += b.length; } return a; }
const slice = (a, b) => sliceOf(keep, a, b);
function sliceOf(K, a, b) { const out = new Float32Array(Math.max(0, b - a)); for (const c of K || []) { const s = Math.max(a, c.at), e = Math.min(b, c.at + c.b.length); if (e > s) out.set(c.b.subarray(s - c.at, e - c.at), s - a); } return out; }
const reached = async (f) => { while (frames < f && micStream) await wait(15); };
/* where the speech starts and ends in a take. The key press that ends one line and starts the next is a short click: it counts as speech only when real speech runs into it. */
function measure(x, mark) {
  const H = 480, n = Math.floor(x.length / H), t = thr(), e = new Float32Array(n); let peak = 0, sum = 0, cnt = 0;
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * H; k < (i + 1) * H; k++) { s += x[k] * x[k]; const a = Math.abs(x[k]); if (a > peak) peak = a; } e[i] = db(Math.sqrt(s / H)); }
  const run = (i, dir, need) => { let c = 0; for (let k = 0; k < need + 3 && i >= 0 && i < n; k++, i += dir) if (e[i] > t) c++; return c >= need; };
  const H0 = 20, HE = Math.max(0, Math.floor(mark / H) - 9); let a = -1, b = -1;
  for (let i = Math.min(H0, n); i < n; i++) if (e[i] > t && run(i, 1, 5)) { a = i; break; }
  if (a < 0) return { a: 0, b: 0, heard: 0, peak, rms: -90 };
  if (a === Math.min(H0, n)) while (a > 0 && e[a - 1] > t) a--; // speech began right at the key press
  for (let i = Math.min(HE, n - 1); i >= a; i--) if (e[i] > t && run(i, -1, 4)) { b = i; break; } if (b < a) b = Math.min(n - 1, a + 5);
  if (b >= HE - 1) { let gap = 0; for (let i = b; i < n; i++) { if (e[i] > t) { b = i; gap = 0; } else if (++gap > 2) break; } } // a word that runs into the key press is kept whole
  for (let i = a; i <= b; i++) if (e[i] > t) { sum += 10 ** (e[i] / 10); cnt++; }
  return { a: Math.max(0, a * H - 0.09 * SR), b: Math.min(x.length, (b + 1) * H + 0.2 * SR), heard: (b - a + 1) / 100, voiced: cnt / 100, peak, rms: cnt ? 10 * Math.log10(sum / cnt) : -90 };
}
function wavHead(n) { const h = new DataView(new ArrayBuffer(44)), s = (o, t) => [...t].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0))); s(0, "RIFF"); h.setUint32(4, 36 + n * 3, true); s(8, "WAVEfmt "); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, SR, true); h.setUint32(28, SR * 3, true); h.setUint16(32, 3, true); h.setUint16(34, 24, true); s(36, "data"); h.setUint32(40, n * 3, true); return h.buffer; }
function pcm24(x) { const o = new Uint8Array(x.length * 3); for (let i = 0, j = 0; i < x.length; i++) { const v = Math.round(clamp(x[i], -1, 1) * 8388607); o[j++] = v & 255; o[j++] = (v >> 8) & 255; o[j++] = (v >> 16) & 255; } return o; }
let lastWav = null; /* a long read holds many lines: its file is read once */
async function readWav(name) { if (lastWav?.name === name && lastWav.dir === takesDir) return lastWav.x; const x = await wavFrom(name); lastWav = { name, dir: takesDir, x }; return x; }
async function wavFrom(name) { const b = new Uint8Array(await (await readBlob(takesDir, name)).arrayBuffer()), n = Math.floor((b.length - 44) / 3), x = new Float32Array(n); for (let i = 0, j = 44; i < n; i++, j += 3) x[i] = ((b[j] | (b[j + 1] << 8) | (b[j + 2] << 16)) << 8 >> 8) / 8388608; return x; }
let playing = [], timers = [], playI = -1;
function stopPlay() { for (const p of playing) try { p.onended = null; p.stop(); } catch {} for (const t of timers) clearTimeout(t); playing = []; timers = []; $("play").pause(); if (playI >= 0) { const i = playI; playI = -1; redraw(i); state(); } }
function playPcm(x, at = 0) { spk ||= new AudioContext({ sampleRate: SR }); spk.resume(); hush(spk); const b = spk.createBuffer(1, Math.max(1, x.length), SR); b.copyToChannel(x, 0); const s = spk.createBufferSource(); s.buffer = b; s.connect(spk.destination); s.start(at); playing.push(s); return s; }

// ---------------------------------------------------------------- camera
let camStream = null;
async function openCam() {
  if (camStream) return; const h = +S.res;
  camStream = await pickDev("cam", (id) => ({ video: { deviceId: id, height: { ideal: h }, width: { ideal: (h * 16) / 9 }, frameRate: { ideal: +S.fps } } }));
  const t = camStream.getVideoTracks()[0]; t.contentHint = "detail"; t.onended = () => { grStop(); camStream = null; if (C.live) abortCam(); toast("The camera was unplugged.", true); };
  applyPic(true); await lockCam(); const g = t.getSettings(), low = g.height && g.height < h; $("cinfo").textContent = g.width ? `Your camera gives ${g.width} \u00d7 ${g.height}${g.frameRate ? ", " + Math.round(g.frameRate) + " pictures a second" : ""}.${low ? " That is less than you asked for: it is the camera's limit, or its USB port." : ""}` : ""; $("cinfo").className = "hint" + (low ? " bad" : ""); drawPic();
}
function closeCam() { grStop(); if (camStream) for (const t of camStream.getTracks()) { t.onended = null; t.stop(); } camStream = null; $("v1").srcObject = $("v2").srcObject = null; }
/* THE PICTURE: zoom, light and colours are worked into the recorded file. With everything at zero the camera's own picture is recorded untouched. */
const PIC = { zoom: ["Zoom", 1, 3, 1, 0.02], x: ["Left and right", -1, 1, 0, 0.02], y: ["Up and down", -1, 1, 0, 0.02], ev: ["Brightness", -2, 2, 0, 0.05], sh: ["Lift the shadows", 0, 1, 0, 0.02], con: ["Contrast", -1, 1, 0, 0.02], warm: ["Cooler or warmer", -1, 1, 0, 0.02], tint: ["Green or pink", -1, 1, 0, 0.02], sat: ["Colour strength", -1, 1, 0, 0.02], sharp: ["Sharpness", 0, 1, 0, 0.02], dn: ["Remove grain", 0, 1, 0, 0.02], vig: ["Darker edges", 0, 1, 0, 0.02] };
const LOOKS = { Off: {}, Clean: { con: 0.12, sat: 0.06, sharp: 0.2, dn: 0.3 }, Warm: { con: 0.14, sat: 0.08, warm: 0.18, sharp: 0.18, dn: 0.3, vig: 0.15 }, Punchy: { con: 0.32, sat: 0.2, sharp: 0.3, dn: 0.3, vig: 0.25 } };
const pv = (k) => S.pic[k] ?? PIC[k][3], picOn = () => Object.keys(PIC).some((k) => k !== "x" && k !== "y" && Math.abs(pv(k) - PIC[k][3]) > 0.004);
const GR = { run: null, track: null, raw: false, gl: null };
const VS = "#version 300 es\nin vec2 a;out vec2 u;void main(){u=a*.5+.5;gl_Position=vec4(a,0.,1.);}", FS1 = "#version 300 es\nprecision highp float;in vec2 u;out vec4 o;uniform sampler2D t,q;uniform float dn;void main(){vec3 c=texture(t,u).rgb,p=texture(q,u).rgb;float d=length(c-p);o=vec4(mix(c,p,dn*.82*(1.-smoothstep(.03,.11,d))),1.);}",
  FS2 = "#version 300 es\nprecision highp float;in vec2 u;out vec4 o;uniform sampler2D t;uniform vec2 px;uniform float zoom,x,y,ev,sh,con,warm,tint,sat,sharp,vig;float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}void main(){vec2 s=vec2(u.x,1.-u.y);float r=.5-.5/zoom;vec2 p=(s-.5)/zoom+.5+vec2(x,y)*r;vec3 c=texture(t,p).rgb;if(sharp>0.){vec3 b=(texture(t,p+vec2(px.x,0.)).rgb+texture(t,p-vec2(px.x,0.)).rgb+texture(t,p+vec2(0.,px.y)).rgb+texture(t,p-vec2(0.,px.y)).rgb)*.25;c+=clamp((c-b)*sharp*2.2,-.12,.12);}c=max(c,0.);vec3 g=vec3(1.+.28*warm+.08*tint,1.-.14*tint,1.-.32*warm+.08*tint);g/=L(g);vec3 n=pow(c,vec3(2.2))*exp2(ev)*g;c=pow(n,vec3(1./2.2));if(ev>0.||sh>0.)c=mix(c,.8+.2*(1.-exp(-(c-.8)/.2)),step(.8,c));float l=L(c);c*=1.+sh*1.3*pow(clamp(1.-l,0.,1.),3.);c=clamp(c,0.,1.);c=con>0.?mix(c,c*c*(3.-2.*c),con):mix(c,.45+(c-.45)*.55,-con);l=L(c);float m=max(c.r,max(c.g,c.b)),k=m-min(c.r,min(c.g,c.b));c=mix(vec3(l),c,1.+(sat>0.?sat*(1.-.6*k):sat));c*=1.-vig*.75*smoothstep(.3,.85,length((s-.5)*vec2(1.15,1.)));c+=(fract(sin(dot(s,vec2(12.9,78.2)))*43758.5)-.5)/255.;o=vec4(clamp(c,0.,1.),1.);}";
function grInit(w, h) {
  const cv = new OffscreenCanvas(w, h), g = cv.getContext("webgl2", { alpha: false, antialias: false }); if (!g) throw Error("no webgl"); const sh = (k, t) => { const s = g.createShader(k); g.shaderSource(s, t); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s)); return s; };
  const prog = (f) => { const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, f)); g.bindAttribLocation(p, 0, "a"); g.linkProgram(p); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); } return { p, u }; };
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  const tex = (sz) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); if (sz) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); return t; };
  const fb = [0, 1].map(() => { const t = tex(1), f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f }; }); g.viewport(0, 0, w, h); return { cv, g, w, h, src: tex(), fb, n: 0, a: prog(FS1), b: prog(FS2) };
}
function grDraw(f) {
  const w = f.displayWidth, h = f.displayHeight; if (!GR.gl || GR.gl.w !== w || GR.gl.h !== h || GR.gl.g.isContextLost()) GR.gl = grInit(w, h); const { cv, g, src, fb, a, b } = GR.gl, to = fb[GR.gl.n % 2], was = fb[(GR.gl.n + 1) % 2], v = (k) => (GR.raw ? PIC[k][3] : pv(k));
  g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, src); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, f); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, was.t);
  g.useProgram(a.p); g.bindFramebuffer(g.FRAMEBUFFER, to.f); g.uniform1i(a.u.t, 0); g.uniform1i(a.u.q, 1); g.uniform1f(a.u.dn, GR.gl.n ? v("dn") : 0); g.drawArrays(g.TRIANGLES, 0, 3);
  g.useProgram(b.p); g.bindFramebuffer(g.FRAMEBUFFER, null); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, to.t); g.uniform1i(b.u.t, 1); g.uniform2f(b.u.px, 1 / w, 1 / h); for (const k in PIC) if (b.u[k]) g.uniform1f(b.u[k], v(k)); g.drawArrays(g.TRIANGLES, 0, 3); GR.gl.n++; return cv;
}
function grStop() { const r = GR.run; GR.run = null; GR.track = null; if (r) { r.stop = true; r.rd.cancel().catch(() => {}); r.wr.close().catch(() => {}); } }
function grStart(track) {
  const run = { stop: false, rd: new MediaStreamTrackProcessor({ track }).readable.getReader() }, gen = new MediaStreamTrackGenerator({ kind: "video" }); run.wr = gen.writable.getWriter(); GR.run = run; GR.track = gen;
  (async () => { while (!run.stop) { const { value: f, done } = await run.rd.read(); if (done || !f) break; let o; try { o = new VideoFrame(grDraw(f), { timestamp: f.timestamp }); } catch (e) { f.close(); if (!run.stop) { console.error(e); S.pic = {}; toast("This computer cannot change the picture. Recording the plain camera.", true); applyPic(true); } return; } f.close(); try { await run.wr.write(o); } catch { o.close(); break; } } })().catch(() => {});
}
const outTrack = () => GR.track || camStream.getVideoTracks()[0], canPic = () => "MediaStreamTrackProcessor" in window && "MediaStreamTrackGenerator" in window;
function applyPic(fresh) { if (!camStream) return; const want = picOn() && canPic(); if (want !== !!GR.run) want ? grStart(camStream.getVideoTracks()[0]) : grStop(); else if (!fresh) return; const ms = new MediaStream([outTrack()]); $("v1").srcObject = $("v2").srcObject = ms; }
function setPic(o, redrawIt) { if (C.live) return; for (const k in o) S.pic[k] = clamp(+o[k], PIC[k][1], PIC[k][2]); applySettings(); applyPic(); if (redrawIt) drawPic(); }
const lookAs = (n) => { const { zoom, x, y } = S.pic; S.pic = {}; setPic({ ...LOOKS[n], ...(zoom ? { zoom, x: x || 0, y: y || 0 } : {}) }, true); };
/* reads the untouched picture: his face to a good brightness, the colour cast of the room half out */
async function autoPic() { if (!camStream) return; const { zoom, x, y } = S.pic; S.pic = {}; setPic(zoom ? { zoom, x: x || 0, y: y || 0 } : {}); await wait(500); const q = look($("setup").hidden ? $("v2") : $("v1")); if (!q) return;
  const ev = clamp(Math.log2((138 / Math.max(8, q.face)) ** 2.2) * 0.85, -1.2, 1.7), warm = clamp((-Math.log(q.cast) * 2.2 * 0.5) / 0.6, -0.4, 0.4); setPic({ ev, warm, sh: ev > 0.5 ? 0.2 : 0.06, con: 0.12, sat: 0.06, sharp: 0.2, dn: ev > 0.5 ? 0.6 : 0.3 }, true); toast(q.face < 45 ? "Set. It is dark there: a lamp in front of you helps more than any setting." : "Picture set. Change anything you like."); }
const HW = { exposureCompensation: "Exposure", exposureTime: "Shutter time", iso: "ISO", brightness: "Brightness", contrast: "Contrast", saturation: "Colour", sharpness: "Sharpness", colorTemperature: "White balance", focusDistance: "Focus", zoom: "Lens zoom" };
function slider(name, min, max, step, val, on, fmt) { const o = el("output", { textContent: fmt(val) }), i = el("input", { type: "range", min, max, step, value: val, ariaLabel: name }); i.oninput = () => { o.textContent = fmt(+i.value); on(+i.value); }; i.onpointerup = () => i.blur(); return el("label", { className: "sl" }, el("span", { textContent: name }), i, o); }
function drawPic() {
  for (const id of ["pic1", "pic2"]) { const d = $(id); if (!canPic()) { d.replaceChildren(el("p", { className: "hint", textContent: "Picture settings need the newest Chrome or Edge." })); continue; }
    const cmp = el("button", { textContent: "Hold for before" }); cmp.onpointerdown = () => (GR.raw = true); cmp.onpointerup = cmp.onpointerleave = () => { GR.raw = false; cmp.blur(); };
    const kids = [el("div", { className: "row" }, el("button", { className: "primary", textContent: "Set it for me", onclick: autoPic }), ...Object.keys(LOOKS).map((n) => el("button", { textContent: n, onclick: () => lookAs(n) })), cmp), ...Object.entries(PIC).filter(([k]) => (k !== "x" && k !== "y") || pv("zoom") > 1.01).map(([k, [n, a, b, , st]]) => slider(n, a, b, st, pv(k), (v) => { const was = pv("zoom") > 1.01; setPic({ [k]: v }); if (k === "zoom" && was !== v > 1.01) drawPicSoon(); }, (v) => (k === "zoom" ? v.toFixed(2) + "\u00d7" : Math.round(v * 100) + "")))];
    const t = camStream?.getVideoTracks()[0], c = t?.getCapabilities?.() || {}, s = t?.getSettings?.() || {}, hw = Object.keys(HW).filter((k) => c[k] && Number.isFinite(c[k].max) && c[k].max > c[k].min);
    if (hw.length) kids.push(el("details", {}, el("summary", { textContent: "The camera\u2019s own controls" }), ...hw.map((k) => slider(HW[k], c[k].min, c[k].max, c[k].step || (c[k].max - c[k].min) / 100, s[k] ?? c[k].min, (v) => { const a = { [k]: v }; if (/exposureTime|iso/.test(k)) a.exposureMode = "manual"; if (k === "colorTemperature") a.whiteBalanceMode = "manual"; if (k === "focusDistance") a.focusMode = "manual"; t.applyConstraints({ advanced: [a] }).catch(() => {}); }, (v) => String(Math.round(v * 100) / 100))), el("button", { textContent: "Back to automatic", onclick: () => { const a = {}; for (const k of ["exposureMode", "whiteBalanceMode", "focusMode"]) if (c[k]?.includes("continuous")) a[k] = "continuous"; S.lock = $("lock").checked = false; applySettings(); t.applyConstraints({ advanced: [a] }).catch(() => {}); } })));
    const open = d.querySelector("details")?.open; d.replaceChildren(...kids); if (open && hw.length) d.querySelector("details").open = true; }
}
let dpT; const drawPicSoon = () => { clearTimeout(dpT); dpT = setTimeout(drawPic, 350); };
const picZoom = (d) => setPic({ zoom: pv("zoom") + d }, true);
async function lockCam() { const t = camStream?.getVideoTracks()[0]; if (!t?.getCapabilities) return; const c = t.getCapabilities(), a = {}; for (const k of ["exposureMode", "whiteBalanceMode"]) if (c[k]?.includes("manual") && c[k]?.includes("continuous")) a[k] = S.lock ? "manual" : "continuous"; $("lock").parentElement.hidden = !Object.keys(a).length; if (Object.keys(a).length) await t.applyConstraints({ advanced: [a] }).catch(() => {}); }
/* the picture in numbers: the middle (a face sits there) against the sides */
const lc = el("canvas", { width: 160, height: 90 });
function look(v) {
  if (!v.videoWidth) return null; const g = lc.getContext("2d", { willReadFrequently: true }); g.drawImage(v, 0, 0, 160, 90); const d = g.getImageData(0, 0, 160, 90).data; let f = [0, 0, 0, 0, 0], b = [0, 0, 0, 0];
  for (let y = 0; y < 90; y += 2) for (let x = 0; x < 160; x += 2) { const i = (y * 160 + x) * 4, l = 0.21 * d[i] + 0.72 * d[i + 1] + 0.07 * d[i + 2]; if (x > 55 && x < 105 && y > 14 && y < 62) { f[0] += l; f[1]++; f[2] += d[i]; f[3] += d[i + 2]; if (l > 248) f[4]++; } else if (x < 36 || x > 124) { b[0] += l; b[1]++; b[2] += d[i]; b[3] += d[i + 2]; } }
  return { face: f[0] / f[1], back: b[0] / b[1], warm: f[2] / Math.max(1, f[3]), blown: f[4] / f[1], cast: (b[2] + 200) / (b[3] + 200) };
}
function lightTips(q, ref) {
  if (!q) return ["Waiting for the camera"]; const o = [];
  if (q.face < 70) o.push("Your face is dark. Move the light in front of you, a bit above the lens."); if (q.blown > 0.06) o.push("Your face is too bright. Move the light back or dim it.");
  if (q.back > q.face * 1.35 && q.back > 90) o.push("The background is brighter than you. Close the curtain or turn away from the window.");
  if (q.warm > 2.6) o.push("The picture is very orange. Mixing lamp light and daylight does that."); if (q.warm < 0.85) o.push("The picture is very blue.");
  if (ref && Math.abs(q.face - ref.face) > 18) o.push(`${q.face < ref.face ? "Darker" : "Brighter"} than your first camera part.`); if (ref && Math.abs(q.warm / ref.warm - 1) > 0.22) o.push("Other colours than in your first camera part.");
  return o.length ? o : ["Light looks good."];
}
setInterval(() => { if (!camStream || C.live) return; const v = $("setup").hidden ? $("v2") : $("v1"), tips = lightTips(look(v), P?.ref); for (const id of ["light", "light2"]) $(id).replaceChildren(...tips.map((t) => el("li", { textContent: t }))); }, 900);

// ---------------------------------------------------------------- the studio: reading and recording lines
let cur = 0; const V = { on: false, a: 0, busy: 0 };
const wanted = (x) => spoken(x) && (P.mode === "all" || (P.mode === "cam" ? x.t === "cam" : x.t === "line"));
const nextIdx = (i, f = wanted) => { for (let k = i + 1; k < P.items.length; k++) if (f(P.items[k])) return k; return -1; }, prevIdx = (i) => { for (let k = i - 1; k >= 0; k--) if (wanted(P.items[k])) return k; return -1; };
const saving = new Set(), firstOpen = (from = 0) => { const g = (x) => wanted(x) && !hasTake(x) && !saving.has(x); const a = nextIdx(from - 1, g); return a >= 0 ? a : nextIdx(-1, g); };
const pace = () => { let w = 0, s = 0; for (const x of P.items) { const t = take(x); if (t) { w += words(x.text); s += t.heard; } } return w > 60 ? clamp(w / s, 1.6, 4.5) : 3.4; };
/* syllables per second of sound alone, pauses not counted: this drives the prompter */
const voicePace = () => { let w = 0, s = 0; for (const x of P.items) { const t = take(x); if (t?.voiced) { w += beats(x.text); s += t.voiced; } } return clamp((w + 20) / (s + 20 / 5.2), 3, 9); };
function sayFor(text) { const n = " " + norm(text) + " "; return P.say.filter((s) => n.includes(" " + norm(s.w)) ); }
function lineNode(x, i) {
  if (x.t === "h") return el("h3", { textContent: x.text, id: "i" + i }); if (x.t === "note") return el("div", { className: "note", textContent: x.text });
  const d = el("div", { id: "i" + i, onclick: () => { if (picking) return lastLineIs(i).catch(fail); if (V.run) restartAt(i); else if (!V.on) select(i); } }); d.dataset.i = i; fillLine(d, x, i); return d;
}
function fillLine(d, x, i) {
  const t = take(x); d.className = "ln" + (x.t === "cam" ? " camera" : "") + (t ? " has" : "") + (i === cur ? " cur" : ""); d.replaceChildren();
  if (t) d.append(el("span", { className: "tick", textContent: "✓", title: "Recorded" })); for (const p of x.text.split("\n")) d.append(el("div", { textContent: p }));
  const m = el("div", { className: "meta" }); if (x.t === "cam") m.append(el("b", { textContent: "Camera part " + x.no })); for (const s of sayFor(x.text)) m.append(el("span", { textContent: s.w + " = " + s.s }));
  if (x.flag) m.append(el("span", { textContent: "Note: " + x.flag })); if (x.old) m.append(el("span", { className: "bad", textContent: "Text changed, record it again" })); if (t?.warn) m.append(el("span", { className: "bad", textContent: t.warn }));
  if (m.childNodes.length) d.append(m);
  if (i !== target() || !x.takes.length || V.on) return; const b = (text, a, f, o = {}) => el("button", { textContent: text, title: `${ACTS[a][0]} (${label(a)})`, onclick: (e) => { e.stopPropagation(); e.currentTarget.blur(); f(); }, ...o }), many = x.takes.length > 1, on = playI === i;
  d.append(el("div", { className: "takes" }, b("\u2039", "prev", () => flip(-1), { disabled: !many, ariaLabel: "Take before" }), el("b", { textContent: `Take ${x.pick + 1} of ${x.takes.length}` }), b("\u203a", "next", () => flip(1), { disabled: !many, ariaLabel: "Next take" }), b(on ? "Stop" : "Listen", "listen", () => listen()), t?.v ? b("Watch", "watch", () => watchLine()) : null, b("Delete take", "del", delTake), el("span", { textContent: t ? clock(t.heard) + (t.day !== today() ? ", " + t.day : "") : "" })));
  if (on && t) { const p = el("i", { className: "pl" }); p.style.animationDuration = (t.b - t.a) / SR + "s"; d.append(p); }
}
/* after a stop the marker is on the next line, but Listen, Again, Delete and the take keys mean the line he just read, until he moves the marker himself */
let just = -1; const target = () => (just >= 0 && spoken(P?.items[just]) ? just : cur);
function setJust(i) { const o = just; just = i === cur ? -1 : i; if (o >= 0 && o !== just) redraw(o); if (just >= 0) redraw(just); redraw(cur); state(); }
const settled = async (x) => { while (saving.has(x)) await wait(30); };
async function redo() { const i = target(); await settled(P.items[i]); select(i); return startVoice(); }
/* going through the takes of a line: the one on screen is the one that is used */
async function flip(d) { const i = target(), x = P.items[i]; if (V.on || !spoken(x) || x.takes.length < 2) return; x.pick = (x.pick + d + x.takes.length) % x.takes.length; save(); stopPlay(); await tieBoth(i); redraw(i); state(); return listen(); }
let gone = null;
async function dropTake(x, t) { const n = x.takes.indexOf(t); if (n < 0) return; stopPlay(); x.takes.splice(n, 1); x.pick = x.takes.length ? Math.min(n, x.takes.length - 1) : -1; (P.trash ||= []).push(t); const g = (gone = { x, t, n, p: P }); await save(true); setTimeout(() => { if (gone === g) gone = null; if (P === g.p) sweep(t); }, 15000); toast(`Take deleted. ${label("undo")} brings it back.`); }
async function delTake() { const i = target(), x = P.items[i], c = cur; if (V.on) return; await settled(x); if (!hasTake(x)) return; await dropTake(x, take(x)); if (gone) gone.c = c; if (i !== cur) select(i); else redraw(i); renderNav(); state(); }
function undoDel() { if (!gone || gone.p !== P) return toast("Nothing to bring back."); const { x, t, n, c } = gone; gone = null; x.takes.splice(n, 0, t); x.pick = n; P.trash = P.trash.filter((k) => k !== t); save(); const i = P.items.indexOf(x); redraw(i); if (c != null && c !== i && $("camera").hidden) { select(c); setJust(i); } renderNav(); state(); toast("The take is back."); if (C.step === "ready" || C.step === "review") C.i === P.items.indexOf(x) && ready(); }
/* the files of deleted takes go 15 seconds later, or the next time the script is opened */
async function sweep(only) { if (!takesDir || !P.trash?.length) return; const used = new Set(P.items.filter(spoken).flatMap((x) => x.takes.flatMap((t) => [t.f, t.v]))); for (const t of [...P.trash]) { if (only && t !== only) continue; for (const f of [t.f, t.v]) if (f && !used.has(f)) await takesDir.removeEntry(f).catch(() => {}); P.trash = P.trash.filter((k) => k !== t); } save(); }
async function watchLine() { const i = target(), x = P.items[i]; if (!take(x)?.v) return toast("There is no camera take on this line."); const t = take(x); select(i); await openPart(i); return review(t); }
const redraw = (i) => { const d = $("i" + i); if (d && spoken(P.items[i])) fillLine(d, P.items[i], i); };
function renderDoc() { $("doc").replaceChildren(...P.items.map(lineNode)); renderNav(); }
function chaptersOf() { const c = []; P.items.forEach((x, i) => { if (x.t === "h" || !c.length) c.push({ i, name: x.t === "h" ? x.text : "Start", idx: [] }); if (spoken(x)) c[c.length - 1].idx.push(i); }); return c.filter((k) => k.idx.length); }
function renderNav() {
  const cs = chaptersOf(); $("chapters").replaceChildren(...cs.map((c) => { const done = c.idx.filter((i) => hasTake(P.items[i])).length, on = cur >= c.idx[0] && cur <= c.idx[c.idx.length - 1]; return el("button", { className: on ? "on" : "", onclick: () => { if (!V.on) select(c.idx.find((i) => !hasTake(P.items[i])) ?? c.idx[0]); } }, el("span", { textContent: c.name }), el("small", { textContent: done === c.idx.length ? "✓" : done + "/" + c.idx.length })); }));
  let w = 0, dw = 0; for (const x of P.items) if (wanted(x)) { const k = words(x.text); w += k; if (hasTake(x)) dw += k; } $("pbar").style.width = (w ? (dw / w) * 100 : 0) + "%";
  const left = (w - dw) / (pace() * 0.86); let plan = ""; if (P.plan?.days > 1 && dw < w) { rollPlan(dw, w); const n = P.plan.goal - dw; plan = n > 0 ? ` · today ${mins(n / (pace() * 0.86))} to go` : " · today is done"; if (n <= 0 && P.plan.told !== today()) { P.plan.told = today(); toast("That was today’s part. Good stop if you want one."); } }
  $("ptext").replaceChildren(dw < w ? "about " + mins(left) + " left" + plan : "All recorded", el("span", { className: "x", textContent: ` · ${dw.toLocaleString("en")} of ${w.toLocaleString("en")} words` }));
}
function rollPlan(dw, w) { if (P.plan.day === today()) return; const used = Math.round((Date.parse(today()) - Date.parse(P.plan.start)) / 864e5), leftDays = Math.max(1, P.plan.days - used); P.plan.day = today(); P.plan.goal = dw + Math.ceil((w - dw) / leftDays); }
function select(i, scroll = true) { if (i < 0) return; const o = cur, k = just; just = -1; cur = i; P.pos = i; redraw(o); if (k >= 0) redraw(k); redraw(i); if (scroll) follow(true); state(); renderNav(); }
/* the doc stays still while a line is read; it only moves between lines, and only when the next line sits low */
function follow(center) { const d = $("i" + cur), b = $("doc"); if (!d) return; const r = d.getBoundingClientRect(), q = b.getBoundingClientRect(); if (center ? r.top < q.top + 20 || r.bottom > q.bottom - 60 : r.bottom > q.top + q.height * 0.68 || r.top < q.top) b.scrollTop += r.top - q.top - q.height * 0.2; }
const KEYS = { idle: [["rec", "record"], ["listen", "listen"], ["again", "read it again"]], rec: [["rec", "next line"], ["again", "say it again"], ["stop", "stop"]], run: [["rec", "stop"], ["again", "marked line again"]] };
function state(a, b) {
  document.body.classList.toggle("rec", V.on || C.live); const x = P?.items[V.on ? cur : target()]; if (!x) return;
  $("st1").textContent = a || (V.on ? "Recording " + clock((frames - V.t0) / SR) : hasTake(x) ? "Recorded" : x.t === "cam" ? "Camera part " + x.no : "Ready"); $("st2").textContent = b || (V.run ? "Just read. Slipped? Click the line and say it again." : V.on ? "Read ahead any time, silence is cut" : hasTake(x) ? clock(take(x).heard) + " long" : x.t === "cam" ? `Press ${label("rec")} to open the camera` : `Press ${label("rec")} and read. Press it again to stop.`);
  $("keys").replaceChildren(...KEYS[V.run ? "run" : V.on ? "rec" : "idle"].filter(([a]) => V.on || hasTake(x) || !/listen|again|prev|del/.test(a)).map((k) => el("span", {}, el("kbd", { textContent: label(k[0]) }), k[2] ? el("kbd", { textContent: label(k[2]) }) : null, " " + k[k.length - 1])));
}
async function startVoice() {
  if (V.on || V.busy) return; const x = P.items[cur]; if (!spoken(x)) return; if (x.t === "cam") return coach.early() || openPart(cur); { const k = just; just = -1; if (k >= 0) redraw(k); } V.last = -1;
  stopPlay(); V.busy = 1; try { await micOk(); } catch (e) { V.busy = 0; return toast(micHelp(e), true); } V.busy = 0;
  if (!takesDir) return toast("Choose a save folder in Settings first.", true);
  stopShut(); V.on = true; V.redo = hasTake(x); keep = []; V.a = V.t0 = frames; keep.from = V.a; vad.heard = 0; if (S.flow === "on") { P.live = null; startRun(cur); } redraw(cur); state(); wake();
}
const lineKey = (stop) => (V.run ? finishRun(stop ? "stop" : "end") : lineDone(stop));
/* the line is finished: b = now. The take keeps 0.15 s past the key press, so a last word is never cut. */
function lineDone(stop) {
  if (!V.on) return; const i = cur, a = V.a, b = frames;
  if (vad.heard < 160) { if (stop) { stopVoice(); return V.last >= 0 && !hasTake(P.items[cur]) ? setJust(V.last) : undefined; } return toast("I heard nothing, so you are still on this line."); }
  V.a = b; vad.heard = 0; storeVoice(i, a, b); V.last = i; const j = nextIdx(i); if (P.practice && P.items[j]?.t === "cam") stop = true;
  if (stop || j < 0) { stopVoice(true); if (j >= 0) select(j); else { const o = firstOpen(); if (o >= 0) { select(o); toast("End of the script. This line is still open."); } else toast("Everything is recorded. Press Finish."); } return setJust(i); }
  if (P.items[j].t === "cam") { stopVoice(true); select(j); return openPart(j); }
  if ((hasTake(P.items[j]) || saving.has(P.items[j])) && !V.redoAll) { stopVoice(true); const o = firstOpen(j); select(o >= 0 ? o : j); setJust(i); return toast(o >= 0 ? "Fixed. This is your next open line." : "Fixed. Everything is recorded."); }
  const o = cur; cur = P.pos = j; redraw(o); redraw(j); follow(false); state();
}
function again() { if (!V.on) return; V.a = frames; keep.from = V.a - SR; vad.heard = 0; toast("Again, from the top of this line."); }
function backOne() { if (!V.on) return; const j = prevIdx(cur); if (j < 0 || P.items[j].t === "cam") return again(); V.a = frames; vad.heard = 0; const o = cur; cur = P.pos = j; redraw(o); redraw(j); follow(false); V.redoAll = true; state(); }
function stopVoice() { V.on = V.run = false; V.redoAll = false; redraw(cur); state(); renderNav(); }
let pendingSaves = 0;
async function storeVoice(i, a, b, extra) {
  const x = P.items[i], K = keep, proj = P, dir = takesDir; pendingSaves++; saving.add(x);
  try {
    await reached(b + 0.17 * SR + 1024); const old = keep; keep = K; const pcm = slice(a, b + Math.round(0.15 * SR)); keep = old; if (keep === K && V.on) keep.from = V.a - SR;
    const m = measure(pcm, b - a), n = (x.n = (x.n || x.takes.length) + 1), base = (x.t === "cam" ? "cam-" + pad(x.no) : "line-" + pad(i + 1, 4)) + "-" + x.id + "-take" + n;
    const t = { f: base + ".wav", a: Math.round(m.a), b: Math.round(m.b), n: pcm.length, heard: +m.heard.toFixed(2), voiced: +(m.voiced || 0).toFixed(2), rms: +m.rms.toFixed(1), peak: +m.peak.toFixed(3), day: today(), g: S.gain, ...(extra || {}) };
    t.warn = warnFor(x, t, proj); await writeFile(dir, t.f, new Blob([wavHead(pcm.length), pcm24(pcm)])); if (extra?.blob) { t.v = base + "." + extra.ext; await writeFile(dir, t.v, extra.blob); delete t.blob; delete t.ext; }
    x.takes.push(t); x.pick = x.takes.length - 1; delete x.old; if (P === proj && x.t === "line" && [lineBefore(i), lineAfter(i)].some((k) => k >= 0 && take(P.items[k])?.run)) await tieBoth(i); if (P === proj) { save(); redraw(i); renderNav(); if (!V.on && !C.live && C.step === "") state(); if (t.warn && x.t === "line") toast(t.warn + " (you can go back to it later)"); } return t;
  } catch (e) { fail(e); if (V.on) stopVoice(); select(i); } finally { pendingSaves--; saving.delete(x); }
}
function warnFor(x, t) {
  if (t.peak > 0.985) return "Too loud, it crackles"; const known = P.items.reduce((n, y) => n + (hasTake(y) ? words(y.text) : 0), 0) > 80; const need = words(x.text) / pace(); if (known && words(x.text) > 5 && t.heard < need * 0.55) return "Very short. Were words skipped?"; if (known && words(x.text) > 5 && t.heard > need * 2.4 + 2) return "Very long. Is there a mistake or a pause in it?";
  const r = P.items.map(take).filter(Boolean).map((k) => k.rms); if (r.length > 8 && Math.abs(t.rms - median(r)) > 6) return t.rms < median(r) ? "Much quieter than usual" : "Much louder than usual"; return "";
}
async function listen(on) {
  if (playing.length) return stopPlay(); const i = target(), x = P.items[i]; await settled(x); if (!hasTake(x)) return toast("Nothing recorded on this line yet."); await micOk().catch(() => {});
  if (!on) { const p = await readWav(take(x).f), s = playPcm(p.subarray(take(x).a, take(x).b)); playI = i; s.onended = stopPlay; redraw(i); return state(); }
  const idx = []; for (let k = i; k < P.items.length && idx.length < 40; k++) if (hasTake(P.items[k])) idx.push(k); else if (spoken(P.items[k])) break;
  await speaker(); let at = spk.currentTime + 0.1, last; for await (const p of assemble(idx, S.level ? dayGains(idx) : {})) { if (P.items[i] !== x || V.on) return stopPlay(); last = playPcm(p.x, at); if (p.i >= 0) { const k = p.i; timers.push(setTimeout(() => { playI = k; select(k); }, Math.max(0, (at - spk.currentTime) * 1000))); } at += p.x.length / SR; } if (last) last.onended = stopPlay;
}
function editLine() { const i = target(), x = P.items[i]; if (!spoken(x)) return; const ta = el("textarea", { value: x.text }); ask("Change the words", [el("p", { className: "hint", textContent: "Say it your way. The change is written in notes.txt, so the edit follows what you said." }), ta], "Save", () => { const v = ta.value.split("\n").map((l) => l.trim()).filter(Boolean).join("\n"); if (!v || v === x.text) return; x.orig ??= x.text; x.text = v; if (x.orig === v) delete x.orig; save(); redraw(i); }); }
function noteLine() { const i = target(), x = P.items[i]; if (!spoken(x)) return; const inp = el("input", { type: "text", value: x.flag || "", style: "width:100%" }); ask("Note for the editor", [inp], "Save", () => { x.flag = inp.value.trim(); if (!x.flag) delete x.flag; save(); redraw(i); }); }
function micHelp(e) { return e.name === "NotAllowedError" ? "The browser may not use it yet. Click the icon left of the address and allow microphone and camera." : e.name === "NotReadableError" ? "Another app is using it. Close OBS or the other app and try again." : e.name === "NotFoundError" ? "None found. Is it plugged in?" : e.message; }
let wl; async function wake() { try { if (!wl || wl.released) wl = await navigator.wakeLock.request("screen"); } catch {} }

// ---------------------------------------------------------------- a camera part
const C = { i: -1, live: false, step: "", ph: [], k: 0 };
const TYPES = ["video/mp4;codecs=avc1.640033,mp4a.40.2", "video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
async function openPart(i) {
  stopPlay(); C.i = i; const x = P.items[i]; $("camera").hidden = false; $("camera").className = S.hideme ? "hideme" : ""; $("c-title").textContent = `Camera part ${x.no} of ${P.items.filter((y) => y.t === "cam").length}`; ready();
  try { await micOk(); await openCam(); } catch (e) { toast("Camera: " + micHelp(e), true); }
}
function bar(msg, ...b) { $("c-msg").replaceChildren(...[].concat(msg)); $("c-btn").replaceChildren(...b.map(([t, a, f, main]) => { const n = el("button", { className: main ? "primary" : "", onclick: (e) => { e.currentTarget.blur(); f(); } }, t, el("kbd", { textContent: label(a) })); n.dataset.a = a; return n; })); }
const picPanel = (on = $("pic2").hidden) => { $("pic2").hidden = !on; $("prompt").hidden = on && (innerWidth * S.px) / 100 + S.pw / 2 > innerWidth - 400; if (on) drawPic(); };
function ready() {
  const x = P.items[C.i]; C.step = "ready"; C.live = false; document.body.classList.remove("rec"); const c = $("camera"); c.classList.remove("live", "play"); $("play").hidden = true; $("play").removeAttribute("src"); $("v2").hidden = false;
  $("prompt").classList.add("whole"); $("p-now").textContent = x.text; $("p-next").textContent = sayFor(x.text).map((s) => s.w + " = " + s.s).join("   ");
  $("ghost").hidden = !(S.ghost && P.ref?.img); if (P.ref?.img) $("ghost").src = P.ref.img;
  bar(P.ref?.img && S.ghost ? "Sit so you match the faded picture of last time." : "Read it once, then look at the arrow.", ["Record", "rec", rollCam, true], ...(hasTake(x) ? [["Watch the last one", "watch", () => review(take(x))], ["Keep it, go on", "stop", goOn]] : [["Later", "later", () => goOn()]]), ["Picture", "pic", () => picPanel()], ["Change words", "edit", () => { cur = C.i; just = -1; editLine(); $("dlg").addEventListener("close", ready, { once: true }); }], ["Back to script", "drop", closePart]);
}
function closePart() { stopPlay(); picPanel(false); C.step = ""; C.live = false; $("camera").hidden = true; const n = nextIdx(cur, (x) => x.t === "cam"); if (P.mode === "voice" || n < 0 || n - cur > 6) closeCam(); select(C.i); $("doc").focus(); }
async function rollCam() {
  if (C.step !== "ready") return; if (!camStream || !micStream) { try { await micOk(); await openCam(); } catch (e) { return toast(micHelp(e), true); } } if (!takesDir) return toast("Choose a save folder in Settings first.", true);
  stopPlay(); picPanel(false); C.step = "count"; wake(); const x = P.items[C.i]; C.ph = phrases(x.text); C.k = 0; { const v = voicePace(); let e = 0; C.end = C.ph.map((p) => (e += (beats(p) / v) * 1000)); C.off = 0; } $("ghost").hidden = true; $("camera").classList.add("live"); $("prompt").classList.remove("whole"); paint(); bar("Look at the arrow", ["Stop", "drop", ready]);
  const token = (C.token = {}); for (let n = S.count; n > 0; n--) { $("count").hidden = false; $("count").textContent = n; await wait(TEST ? 120 : 800); if (C.token !== token || C.step !== "count") return ($("count").hidden = true); } $("count").hidden = true;
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)), h = camStream.getVideoTracks()[0].getSettings().height || 1080, parts = [];
  const ms = new MediaStream([outTrack(), recDest.stream.getAudioTracks()[0]]), mr = new MediaRecorder(ms, { mimeType: type, videoBitsPerSecond: (h > 1200 ? 45e6 : h > 800 ? 20e6 : 10e6) * ({ normal: 0.6, high: 1, max: 1.8 }[S.br] || 1) * (S.fps > 30 ? 1.5 : 1), audioBitsPerSecond: 256000 });
  mr.ondataavailable = (e) => e.data.size && parts.push(e.data); C.mr = mr; C.parts = parts; C.type = type; keep = []; C.a = frames; keep.from = C.a; vad.heard = vad.speech = vad.quiet = 0; mr.start(1000); C.live = true; C.step = "live"; document.body.classList.add("rec");
  bar([el("span", { className: "dot" }), "Recording"], ["Next words", "rec", advance], ["Again", "again", restartCam], ["Done", "stop", () => finishCam()], ["Stop", "drop", abortCam]);
}
const cue = (t) => (S.pstyle === "cue" && words(t) > 4 ? t.split(" ").slice(0, 3).join(" ") + " …" : t);
function paint() { $("p-now").textContent = C.ph[C.k] || ""; $("p-now").textContent = cue($("p-now").textContent); $("p-next").textContent = cue(C.ph[C.k + 1] || ""); }
function advance() { if (!C.live) return; C.off = C.end[C.k] - vad.speech; if (C.k < C.ph.length - 1) { C.k++; paint(); } else finishCam(); }
/* The prompt follows the voice: his own speed says which words he is at, and every breath near the end of a prompt sets it right again.
   It moves a touch early on purpose, and the next words are always on screen. */
function prompterTick() {
  const at = vad.speech + C.off, all = C.end[C.end.length - 1], k = C.k, last = k >= C.ph.length - 1, from = k ? C.end[k - 1] : 0, len = C.end[k] - from;
  if (S.autostop && ((at > all * 0.88 && vad.quiet > 1400) || (last && vad.speech > all * 0.6 && vad.quiet > 2600) || (at > all * 0.62 && vad.quiet > 4000))) return finishCam();
  if (S.pmove !== "voice" || last) return;
  if (vad.quiet > 170 && vad.quiet < 400) { if (at > from + len * 0.62) { C.off = C.end[k] - vad.speech; C.k++; return paint(); } if (k && at > from + 120 && at < from + len * 0.3) C.off = from - vad.speech; }
  else if (at > C.end[k] - 180) { C.k++; paint(); }
}
const stopRec = () => new Promise((r) => { if (!C.mr || C.mr.state === "inactive") return r(); C.mr.onstop = r; C.mr.stop(); });
async function finishCam() {
  if (!C.live) return; C.live = false; C.step = "saving"; document.body.classList.remove("rec"); const b = frames, i = C.i, x = P.items[i], heard = vad.heard; bar("Saving"); await reached(b + 0.2 * SR); await stopRec();
  if (heard < 300) { toast("I heard no voice in that one.", true); return ready(); }
  const ext = /mp4/.test(C.type) ? "mp4" : "webm", q = look($("v2")), t = await storeVoice(i, C.a, b, { blob: new Blob(C.parts, { type: C.type.split(";")[0] }), ext }); C.parts = []; if (!t) return ready();
  if (!P.ref && q) { const cv = el("canvas", { width: 640, height: 360 }); cv.getContext("2d").drawImage($("v2"), 0, 0, 640, 360); P.ref = { ...q, img: cv.toDataURL("image/jpeg", 0.8) }; save(); }
  after(t);
}
function after(t) { C.step = "after"; $("camera").classList.remove("live"); $("prompt").classList.add("whole"); $("p-now").textContent = P.items[C.i].text; $("p-next").textContent = ""; const x = P.items[C.i]; bar([(x.takes.length > 1 ? `Take ${x.pick + 1} saved, ` : "Saved, ") + clock(t.heard) + " long. " + (t.warn || "")], ["Keep, go on", "rec", goOn, true], ["Again", "again", () => { ready(); rollCam(); }], ["Watch it", "watch", () => review(t)], ["Back to script", "drop", closePart]); }
async function review(t) { if (!t?.v) return; C.step = "review"; const v = $("play"), x = P.items[C.i]; $("camera").classList.add("play"); $("camera").classList.remove("live"); $("ghost").hidden = true; picPanel(false); v.hidden = false; $("v2").hidden = true; v.src = URL.createObjectURL(await readBlob(takesDir, t.v)); v.play().catch(() => {});
  bar(`Take ${x.takes.indexOf(t) + 1} of ${x.takes.length}`, ["Keep, go on", "rec", () => { x.pick = x.takes.indexOf(t); save(); goOn(); }, true], ["Again", "again", () => { ready(); rollCam(); }], ...(x.takes.length > 1 ? [["\u2039 Take", "prev", () => review(x.takes[(x.takes.indexOf(t) - 1 + x.takes.length) % x.takes.length])], ["Take \u203a", "next", () => review(x.takes[(x.takes.indexOf(t) + 1) % x.takes.length])]] : []), ["Delete take", "del", async () => { const k = x.takes.indexOf(t); await dropTake(x, t); renderNav(); x.takes.length ? review(x.takes[Math.min(k, x.takes.length - 1)]) : ready(); }], ["Back to script", "drop", closePart]); }
async function restartCam() { if (!C.live) return; C.live = false; await stopRec(); C.parts = []; ready(); rollCam(); }
async function abortCam() { C.live = false; C.token = null; await stopRec(); C.parts = []; ready(); }
function goOn() { const i = C.i; if (P.mode === "cam") { const o = nextIdx(i, (x) => x.t === "cam" && !hasTake(x)); if (o >= 0) return openPart(o); }
  const n = nextIdx(i); $("play").removeAttribute("src"); closePart(); if (n >= 0) { const o = hasTake(P.items[n]) ? firstOpen(n) : n; select(o >= 0 ? o : n); if (P.mode === "all" && P.items[cur].t === "line" && hasTake(P.items[i])) toast(`Press ${label("rec")} to carry on with the voice.`); setJust(i); } else toast("That was the last camera part."); }

// ---------------------------------------------------------------- putting it together
/* yields { i, x } in script order: each take from its first to its last sound, his own pause between lines kept between 0.32 and 0.75 s (0.4 before a camera part, so the cut to his face sits tight), filled with the sound of his room */
async function* assemble(idx, gains = {}) {
  let room = null; try { room = await wavFrom("room.wav"); } catch {} if (room && P.room?.g != null) { const m = median(idx.map((i) => take(P.items[i])).map((t) => (t.g || 0) + db(gains[lv(t)] ?? 1))), k = 10 ** ((m - P.room.g) / 20); if (Math.abs(k - 1) > 0.05) for (let i = 0; i < room.length; i++) room[i] *= k; } let ro = 0, prevTail = null, prev = -1;
  const air = (n) => { const o = new Float32Array(n); if (room) for (let k = 0; k < n; k++) { o[k] = room[ro]; ro = (ro + 1) % room.length; } return o; };
  const fade = (x) => { const n = Math.min(288, x.length >> 1); for (let k = 0; k < n; k++) { x[k] *= k / n; x[x.length - 1 - k] *= k / n; } return x; };
  let was = null; const lim = thr();
  for (const i of idx) {
    const t = take(P.items[i]), w = await readWav(t.f), g = gains[lv(t)] ?? 1, loud = (x) => { if (g !== 1) for (let k = 0; k < x.length; k++) x[k] *= g; return x; }, on = was && t.run && was.f === t.f && t.q === was.q + 1; // the next line of the same long read: nothing is cut between them
    if (on) { const gap = squeeze(w.slice(was.b, Math.max(was.b, t.a)), lim, 0.8, 0.5); if (gap.length) yield { i: -1, x: loud(gap) }; }
    else if (prev >= 0) { const chap = P.items.slice(prev, i).some((x) => x.t === "h"), own = (prevTail + (t.run && t.q ? 0.1 * SR : t.a)) / SR, gap = chap ? clamp(own + 0.29, 0.9, 1.2) : clamp(own + 0.29, 0.32, P.items[i].t === "cam" ? 0.4 : 0.75); yield { i: -1, x: fade(air(Math.round(Math.max(0.03, gap - 0.29) * SR))) }; }
    let x = loud(w.slice(t.a, t.b)); if (t.run) x = squeeze(x, lim); const n = Math.min(288, x.length >> 1), nx = P.items[idx[idx.indexOf(i) + 1]], more = nx && take(nx), stay = t.run && more?.f === t.f && more.q === t.q + 1;
    if (!on) for (let k = 0; k < n; k++) x[k] *= k / n; if (!stay) for (let k = 0; k < n; k++) x[x.length - 1 - k] *= k / n;
    yield { i, x }; prevTail = t.run ? (t.e1 - t.b < 0.3 * SR ? clamp(w.length - t.b - 0.15 * SR, 0, SR) : 0.15 * SR) : Math.max(0, w.length - t.b - 0.15 * SR); prev = i; was = t;
  }
}
/* takes of one day and one mic volume belong together */
const lv = (t) => t.day + "|" + (t.g || 0);
function dayGains(idx) { const by = {}, all = []; for (const i of idx) { const t = take(P.items[i]); (by[lv(t)] ||= []).push(t); all.push(t.rms); } const m = median(all), g = {}; for (const d in by) { const diff = clamp(m - median(by[d].map((t) => t.rms)), -6, 6), top = Math.max(...by[d].map((t) => t.peak)); g[d] = Math.abs(diff) < 1 ? 1 : Math.min(10 ** (diff / 20), 0.97 / top); } return g; }
async function exportAll(from, to, note) {
  const idx = [], miss = []; for (let i = from; i <= to; i++) if (P.mode === "cam" ? P.items[i].t === "cam" : spoken(P.items[i])) (hasTake(P.items[i]) ? idx : miss).push(i); if (!idx.length) throw Error("Nothing is recorded there yet.");
  const cs = chaptersOf(), only = P.mode === "cam", some = from > cs[0].idx[0] || to < cs[cs.length - 1].idx.slice(-1)[0], part = some || only, name = "Send this" + (only ? " - camera parts" : "") + (some ? " - " + safeName(cs.find((c) => c.idx.includes(from))?.name || "part") : ""), out = await root.getDirectoryHandle(name, { create: true }), gains = S.level ? dayGains(idx) : {};
  let old = []; for await (const [n] of out.entries()) if (/^cam-\d+\.(mp4|webm)$/.test(n)) old.push(n);
  const fn = "voice.wav", h = await out.getFileHandle(fn, { create: true }), w = await h.createWritable(); let n = 0, k = 0; const at = {}, ends = {}; await w.write(wavHead(0));
  for await (const p of assemble(idx, gains)) { if (p.i >= 0) { at[p.i] = n / SR; ends[p.i] = (n + p.x.length) / SR; note(`Voice ${++k} of ${idx.length}`); } await w.write(pcm24(p.x)); n += p.x.length; } await w.write({ type: "write", position: 0, data: wavHead(n) }); await w.close();
  const cams = idx.filter((i) => P.items[i].t === "cam"); let c = 0; const made = [];
  for (const i of cams) { const x = P.items[i], t = take(x); note(`Camera ${++c} of ${cams.length}`); if (!t.v) continue; const f = "cam-" + pad(x.no) + t.v.slice(t.v.lastIndexOf(".")); await writeFile(out, f, await readBlob(takesDir, t.v)); made.push(f); }
  for (const f of old) if (!made.includes(f)) await out.removeEntry(f);
  const L = [P.title, "", only ? `voice.wav: the sound of the camera parts, one after the other, ${clock(n / SR)}.` : `voice.wav: the whole read in script order, ${clock(n / SR)}, camera parts included.`, `${made.length} camera files: same microphone and same words as in voice.wav, so they line up by sound.`, ""];
  if (cams.length) L.push("CAMERA PARTS IN voice.wav", ...cams.map((i) => `cam-${pad(P.items[i].no)}  ${clock(at[i])}  ${P.items[i].text.replace(/\n/g, " ").slice(0, 70)}`), "");
  const ed = idx.filter((i) => P.items[i].orig); if (ed.length) L.push("WORDS I CHANGED", ...ed.flatMap((i) => [`${clock(at[i])}  script: ${P.items[i].orig.replace(/\n/g, " ")}`, `         said: ${P.items[i].text.replace(/\n/g, " ")}`]), "");
  const fl = P.items.map((x, i) => i).filter((i) => i >= from && i <= to && P.items[i].flag); if (fl.length) L.push("NOTES", ...fl.map((i) => `${at[i] != null ? clock(at[i]) : "not recorded"}  ${P.items[i].flag}  (${P.items[i].text.slice(0, 60)})`), "");
  if (miss.length) L.push("NOT RECORDED", ...miss.map((i) => (P.items[i].t === "cam" ? `camera part ${P.items[i].no}: ` : "") + P.items[i].text.replace(/\n/g, " ")), ""); await writeFile(out, "notes.txt", L.join("\r\n"));
  /* the same facts for the edit's own tools: which script, where every line sits, which camera file covers which words */
  const f3 = (v) => +v.toFixed(3); let chap = ""; const lines = []; P.items.forEach((x, i) => { if (x.t === "h") chap = x.text; if (!spoken(x) || i < from || i > to || (only && x.t !== "cam")) return; const t = take(x); lines.push({ n: lines.length + 1, chapter: chap, cam: x.no || null, text: (x.orig || x.text).replace(/\n/g, " "), ...(x.orig ? { said: x.text.replace(/\n/g, " ") } : {}), ...(t ? { start: f3(at[i]), end: f3(ends[i]), ...(t.run ? { about: true } : {}), takes: x.takes.length, day: t.day } : { missing: true }), ...(x.flag ? { note: x.flag } : {}), ...(t?.warn ? { warn: t.warn } : {}) }); });
  const hand = { kind: "host-recorder", v: 1, title: P.title, doc: P.url || null, docId: docId(P.url || "") || null, card: P.card || null, drive: P.drive || null, made: new Date().toISOString(), complete: !part && !miss.length, part: part ? name : null, voice: { file: fn, seconds: f3(n / SR), rate: SR, bits: 24, channels: 1, camPartsInside: true, raw: P.raw ?? null, ...(only ? { only: "cam" } : {}) }, cams: cams.filter((i) => take(P.items[i]).v).map((i) => { const x = P.items[i], t = take(x); return { no: x.no, file: "cam-" + pad(x.no) + t.v.slice(t.v.lastIndexOf(".")), voiceStart: f3(at[i]), voiceEnd: f3(ends[i]), clipStart: f3(t.a / SR), clipEnd: f3(t.b / SR), text: x.text.replace(/\n/g, " ") }; }), camsExpected: P.items.filter((x) => x.t === "cam").length, missing: miss.length, changed: ed.length, picture: { height: +S.res, fps: +S.fps, ...S.pic }, micGain: S.gain, lines };
  await writeFile(out, "handin.json", JSON.stringify(hand, null, 1)); return { name, sec: n / SR, cams: made.length, miss: miss.length, at };
}

// ---------------------------------------------------------------- dialogs
function ask(title, body, ok, fn, opts = {}) { const d = $("dlg"), b = el("button", { className: "primary", textContent: ok }), f = async () => { if (opts.stay) { b.disabled = true; try { await fn(b); } catch (e) { toast(e.message, true); } b.disabled = false; } else { d.close(); await fn(); } }; b.onclick = f;
  d.replaceChildren(el("h2", { textContent: title }), ...body, el("div", { className: "end" }, opts.no === false ? null : el("button", { textContent: opts.no || "Cancel", onclick: () => d.close() }), b)); d.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter" && e.target.tagName !== "BUTTON" && (e.target.tagName !== "TEXTAREA" || e.ctrlKey || e.metaKey)) { e.preventDefault(); b.click(); } }; d.showModal(); ((!opts.stay && d.querySelector("textarea,input")) || b).focus(); d.scrollTop = 0; }
function openFinish() {
  if (V.on || C.live) return; const cs = chaptersOf(), opt = (v) => cs.map((c, k) => el("option", { value: k, textContent: c.name, selected: k === v })), f = el("select", {}, ...opt(0)), t = el("select", {}, ...opt(cs.length - 1)), sum = el("div"), go = el("div");
  const range = () => [cs[+f.value].idx[0], cs[Math.max(+f.value, +t.value)].idx.slice(-1)[0]];
  const upd = () => { const [a, b] = range(), it = P.items.slice(a, b + 1).filter((x) => (P.mode === "cam" ? x.t === "cam" : spoken(x))), miss = it.filter((x) => !hasTake(x)), warn = it.filter((x) => take(x)?.warn); sum.replaceChildren(el("p", { className: miss.length ? "bad" : "ok", textContent: miss.length ? P.mode === "cam" ? `${miss.length} of ${it.length} camera parts are not recorded yet.` : `${miss.length} of ${it.length} lines are not recorded yet, ${miss.filter((x) => x.t === "cam").length} of them on camera.` : P.mode === "cam" ? `All ${it.length} camera parts are recorded. Only these are made, without the voice lines.` : `All ${it.length} lines are recorded.` }));
    for (const [label, arr] of [["Go to the first open line", miss], [`Check ${warn.length} line${warn.length === 1 ? "" : "s"} that may need another take`, warn]]) if (arr.length) sum.append(el("p", {}, el("button", { textContent: label, onclick: () => { $("dlg").close(); select(P.items.indexOf(arr[0])); } }))); };
  f.onchange = t.onchange = upd; upd();
  const url = (k, ph) => { const i = el("input", { type: "url", value: P[k] || "", placeholder: ph, onchange: () => { P[k] = /^https:\/\//.test(i.value.trim()) ? i.value.trim() : ""; if (!P[k] && i.value.trim()) toast("That is not a link.", true); save(); } }); return i; };
  const cardI = url("card", "https://..."), send = el("div", { className: "send" }, el("h2", { textContent: "Hand it in" }), el("ol", { className: "steps" }, el("li", { textContent: "Put the folder in Google Drive and let anyone with the link open it." }), el("li", { textContent: "Wait until Drive says the upload is complete." }), el("li", { textContent: "On the video’s Dojo card, press Add link under Attachments, paste the folder’s link, press Add." })), el("p", { className: "hint", textContent: "Were you told something is missing? Fix the folder, take the link off the card, then add it again." }), el("div", { className: "fld" }, "Dojo card link", cardI), el("div", { className: "row" }, el("button", { textContent: "Open the Dojo card", onclick: () => (P.card ? window.open(P.card, "_blank", "noopener") : toast("Paste the card’s link first.")) })));
  const edited = async (file, note) => { if (!file) return; const all = [...$("dlg").querySelectorAll("button,input")]; for (const n of all) n.disabled = true; note.className = "hint"; try { const q = await useEdited(file, (m) => (note.textContent = m)); delete P.last.fx; save(); made(); toast("Your edited sound is in." + (q.hot > 50 ? " It is very loud in places and may crackle." : ""), q.hot > 50); } catch (e) { note.textContent = e.message; note.className = "hint bad"; } for (const n of all) n.disabled = false; };
  /* what he has, where it is, and the way back in for sound that he cleaned up himself */
  const made = (had) => { const l = P.last, note = el("p", { className: "hint", textContent: had ? "These are new files with the raw sound again. Edit the new voice.wav and put it in." : "" }), pick = el("input", { type: "file", accept: ".wav,audio/wav", hidden: true, onchange: () => edited(pick.files[0], note) }), drop = el("div", { className: "drop" + (l.edited ? " done" : "") }, el("b", { textContent: l.fx ? "The voice effects are in the voice file and in every camera file." : l.edited ? "Your edited sound is in the voice file and in every camera file." : "Do you clean up the sound yourself?" }), el("p", { className: "hint", textContent: l.fx ? `${l.fx.lufs} LUFS.${l.fx.moved ? ` Your recording was moved ${l.fx.moved > 0 ? "+" : ""}${l.fx.moved} dB first, so the effects work as they should.` : ""} Do not put your own effects on top of this voice.wav. Your raw voice is voice-raw.wav, next to the folder: edit that one if you do it yourself, and drop it here.` : l.edited ? "Not happy with it? Drop another version here." : `voice.wav is ${P.raw === false ? "the sound as the browser gave it" : "raw"}. Edit it in your own app without cutting or moving anything, save it as WAV, 48 kHz, and drop it here. The camera files get the edited sound too.` }), el("button", { textContent: "Choose the edited file", onclick: () => pick.click() }), pick, note);
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); }; drop.ondragleave = () => drop.classList.remove("over"); drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); edited(e.dataTransfer.files[0], note); };
    send.hidden = false; go.replaceChildren(el("p", { className: "ok", textContent: `Done: ${clock(l.sec)} of voice and ${l.cams} camera files.` }), el("p", { textContent: `Send the folder “${l.name}”. It is in ${P.where} → ${safeName(P.title)}.` }), drop); }; send.hidden = true; if (P.last?.name) made();
  ask("Finish", [sum, fxPick(), cs.length > 1 ? el("details", {}, el("summary", { textContent: "Only some chapters" }), el("div", { className: "fld" }, "From chapter", f), el("div", { className: "fld" }, "To chapter", t)) : null, go, send].filter(Boolean), "Make the files", async (b) => { stopPlay(); while (pendingSaves) await wait(50); await save(true); const say = (m) => (b.textContent = m), r = await exportAll(...range(), say), had = P.last?.edited && !P.last.fx; P.last = { sec: r.sec, cams: r.cams, miss: r.miss, name: r.name }; save();
    let why = ""; if (S.vfx) try { P.last.fx = await addEffects(S.vfx, say); save(); } catch (e) { why = "The voice effects could not be added, so these files have the raw sound. " + e.message; } b.textContent = "Make them again"; made(had && !S.vfx); if (why) toast(why, true); }, { stay: true, no: "Close" }); $("dlg").addEventListener("close", stopPlay, { once: true });
}
/* the voice effects: on or off, how loud, and what they do to his own voice before he makes the files */
function fxPick() {
  const s = el("select", { onchange: () => { S.vfx = +s.value; applySettings(); } }, ...[[-14, "On"], [-12, "On, 2 dB quieter (if it sounds distorted)"], [0, "Off, raw sound"]].map(([v, t]) => el("option", { value: v, textContent: t, selected: S.vfx === v })));
  const hear = async (fx) => { if (playing.length) return stopPlay(); const x = P.items.filter((y) => spoken(y) && hasTake(y)).sort((a, b) => take(b).heard - take(a).heard)[0]; if (!x) return toast("Nothing is recorded yet."); await speaker(); const t = take(x), p = (await readWav(t.f)).slice(t.a, Math.min(t.b, t.a + 12 * SR)); playPcm(fx ? fxWhole(p, S.vfx || VOICE_FX.limit.at) : p).onended = stopPlay; };
  return el("div", {}, el("label", { className: "fld" }, "Voice effects", s), el("div", { className: "row" }, el("button", { textContent: "Hear it raw", onclick: () => hear(false) }), el("button", { textContent: "Hear it with effects", onclick: () => hear(true) })), el("p", { className: "hint", textContent: "EQ, gate, compressor and limiter, in that order. With effects it is much louder than raw. The raw voice is always kept." }));
}
const FLOWS = [["on", "Read on, no key between lines"], ["line", "One line at a time"]], MODES = [["all", "Voice and camera, in order"], ["voice", "Only the voice"], ["cam", "Only the camera parts"]];
/* the same two choices on the setup page, where nobody misses them */
function drawHow() { const s = (o, now, f) => el("select", { onchange: (e) => f(e.target.value) }, ...o.map(([v, t]) => el("option", { value: v, textContent: t, selected: v === now }))), said = el("p", { className: "hint" }), tell = () => { said.textContent = P.mode === "cam" ? "It goes from one camera part to the next. The voice lines are skipped." : S.flow === "on" ? "Press record once and read. Slipped? Click any line and go on from there, without stopping." : "Press a key after every line."; }; tell();
  $("how").replaceChildren(el("label", { className: "fld" }, "I record", s(MODES, P.mode, (v) => { P.mode = v; tell(); save(); })), el("label", { className: "fld" }, "I read", s(FLOWS, S.flow, (v) => { S.flow = v; applySettings(); tell(); })), said); }
function openSettings() {
  const fps0 = S.fps;
  const sel = (k, o) => { const s = el("select", { onchange: () => { S[k] = isNaN(+s.value) || s.value === "" ? s.value : +s.value; applySettings(); } }, ...o.map(([v, t]) => el("option", { value: v, textContent: t, selected: String(S[k]) === String(v) }))); return s; }, chk = (k) => { const c = el("input", { type: "checkbox", checked: S[k], onchange: () => { S[k] = c.checked; applySettings(); } }); return c; }, fld = (t, n) => el("label", { className: "fld check" }, t, n);
  const days = el("select", { onchange: () => { P.plan = +days.value > 1 ? { days: +days.value, start: today() } : null; save(); renderNav(); } }, ...[1, 2, 3, 4, 5, 7].map((n) => el("option", { value: n, textContent: n === 1 ? "No plan" : n + " days", selected: (P.plan?.days || 1) === n })));
  ask("Settings", [fld("Spread the script over", days), fld("How I read", sel("flow", FLOWS)), fld("Look", sel("theme", [["auto", "Like the computer"], ["light", "Light"], ["dark", "Dark"]])), el("h2", { textContent: "On camera", style: "margin-top:22px" }), fld("Words move on", sel("pmove", [["voice", "With my voice"], ["key", "Only when I press Space"]])), fld("Show", sel("pstyle", [["full", "Every word"], ["cue", "Only the first words, I know the rest"]])), fld("Word size", sel("pf", [[30, "Small"], [40, "Normal"], [52, "Large"], [66, "Very large"]])), fld("Width of the words", sel("pw", [[440, "Narrow, eyes stay still"], [620, "Normal"], [860, "Wide"]])), fld("Lines to frame yourself", chk("grid")), fld("Countdown", sel("count", [[0, "None"], [3, "3"], [5, "5"]])), fld("Stop by itself after the last word", chk("autostop")), fld("Hide my own picture while I record", chk("hideme")), fld("Show last time’s picture so I sit the same", chk("ghost")), fld("Mirror my preview (the file is never mirrored)", chk("mirror")), fld("Mirror the words, for teleprompter glass", chk("flip")), el("h2", { textContent: "Files", style: "margin-top:22px" }), fld("Camera file size", sel("br", [["normal", "Smaller files"], ["high", "High quality"], ["max", "Best, big files"]])), fld("Pictures a second", sel("fps", [[24, "24"], [30, "30"], [60, "60"]])), fld("Lips ahead or behind the sound", sel("lip", [[0, "They match"], [40, "Picture a little late"], [80, "Picture late"], [120, "Picture later"], [180, "Picture very late"]])), fld("Even out the volume between days", chk("level"))], "Done", async () => { if (lipNode) lipNode.delayTime.value = S.lip / 1000; if (camStream && S.fps !== fps0) { closeCam(); await openCam().catch(() => {}); } }, { no: false });
  $("dlg").querySelector(".end").prepend(el("button", { textContent: "Change the keys", onclick: () => { $("dlg").close(); openKeys(); } }), el("button", { textContent: "Microphone, camera and folder", onclick: () => { $("dlg").close(); openSetup(); } }));
}
function openKeys() {
  const one = (a, n) => { const b = el("button", { className: "key", textContent: keyName(keysOf(a)[n]) || "+", title: "Click, then press the new key" }); const off = () => { b.classList.remove("wait"); b.textContent = keyName(keysOf(a)[n]) || "+"; }; b.onclick = () => { b.classList.add("wait"); b.textContent = "Press a key"; }; b.onblur = off;
    b.onkeydown = (e) => { if (!b.classList.contains("wait")) return; e.preventDefault(); e.stopPropagation(); const k = keyOf(e); if (!k) return; const from = bind(a, n, k); if (from) toast(`${keyName(k)} was \u201c${ACTS[from][0]}\u201d.${keysOf(from).length ? "" : " That one has no key now."}`); draw(); if (P && !$("studio").hidden) { redraw(cur); state(); } }; return b; };
  const t = el("table"), draw = () => t.replaceChildren(...Object.keys(ACTS).map((a) => el("tr", {}, el("td", { textContent: ACTS[a][0] }), el("td", { className: "ks" }, one(a, 0), one(a, 1))))); draw();
  ask("Keys", [el("p", { className: "hint", textContent: "You only need Space. The rest is for speed. Click a key to change it. The second one is for a pedal or a presentation clicker." }), t], "Done", () => {}, { no: false, stay: false }); $("dlg").scrollTop = 0; $("dlg").querySelector(".end .primary").focus({ preventScroll: true });
  $("dlg").querySelector(".end").prepend(el("button", { textContent: "Put all keys back", onclick: () => { S.keys = {}; applySettings(); draw(); if (P) state(); } }));
}
async function updateScript() {
  if (V.on) return; const run = (n) => { const ch = mergeScript(n); save(true); renderDoc(); select(Math.max(0, firstOpen())); toast(ch.gone + ch.fresh === 0 ? "Nothing changed in the script." : `${ch.kept} recorded lines kept. ${ch.fresh} new or changed lines to read.`); };
  if (P.url) { toast("Loading the doc"); try { return run(await fetchDoc(P.url)); } catch (e) { toast(e.message, true); } }
  const box = el("div", { contentEditable: "true", id: "paste2", style: "min-height:110px;max-height:160px;overflow:auto;border:1px dashed;border-radius:8px;padding:10px" }); let got = null; box.onpaste = (e) => { got = fromClipboard(e); e.preventDefault(); box.textContent = got ? got.title + ", " + got.items.filter(spoken).length + " lines" : "Nothing readable in there"; };
  ask("Paste the new version", [el("p", { className: "hint", textContent: "Lines that did not change keep their recording." }), box], "Update", () => got && run(got));
}
/* the new script takes over; a line whose words are the same keeps its takes, in order */
function mergeScript(n) {
  const pool = new Map(); for (const x of P.items) if (spoken(x)) { const k = norm(x.orig || x.text); (pool.get(k) || pool.set(k, []).get(k)).push(x); } const had = P.items.filter(hasTake).length; let kept = 0, fresh = 0;
  for (const x of n.items) if (spoken(x)) { const o = pool.get(norm(x.text))?.shift(); if (o) { const plain = o.t === "line" && x.t === "cam"; if (!plain) { Object.assign(x, { id: o.id, takes: o.takes, pick: o.pick, n: o.n, ...(o.flag ? { flag: o.flag } : {}), ...(o.orig ? { orig: o.orig, text: o.text } : {}) }); if (hasTake(x)) kept++; } else fresh++; } else { x.old = had > 0; fresh++; } }
  P.items = n.items; P.say = n.say; number(P.items); return { kept, fresh, gone: had - kept };
}

// ---------------------------------------------------------------- the practice round
/* Two lines and one camera part, read for real. A step is over when he has really done it, with whatever key he has set. Nothing is kept. */
/* the practice takes live in memory: a downloaded copy opened as a file has no storage of its own, and nothing is left behind */
const memDir = () => { const m = new Map(), none = () => { throw new DOMException("Not there", "NotFoundError"); };
  return { async getFileHandle(n, o) { if (!m.has(n)) { if (!o?.create) none(); m.set(n, new Blob()); } return { kind: "file", name: n, async getFile() { return m.get(n) ?? none(); }, async createWritable() { const q = []; return { async write(x) { q.push(x); }, async close() { m.set(n, new Blob(q)); }, async abort() {} }; } }; }, async removeEntry(n) { m.delete(n); } }; };
const coach = (() => {
  let n = -1, timer = 0, heard = false; const lines = () => P.items.filter((x) => x.t === "line"), cam = () => P.items.find((x) => x.t === "cam"), key = (a) => el("kbd", { textContent: label(a) });
  const got = () => lines().filter((x) => hasTake(x) || saving.has(x)).length, two = () => lines().find((x) => x.takes.length > 1);
  const flowing = () => S.flow === "on", oneTake = [
    { say: () => ["Press ", key("rec"), ". Then read both lines, one after the other. No key between them."], ok: () => V.on },
    { say: () => V.on ? ["Read both lines. Slipped? Click a line and go on from there. At the end press ", key("rec"), "."] : ["Press ", key("rec"), " and read both lines."], ok: () => got() > 1 && !V.on && !pendingSaves },
  ], perLine = [
    { say: () => ["Press ", key("rec"), " and read the marked line out loud."], ok: () => V.on },
    { say: () => V.on ? ["Finished the line? Press ", key("rec"), ". It is saved and the next line is marked."] : ["Press ", key("rec"), " and read the marked line out loud."], ok: () => got() > 0 },
    { say: () => V.on ? ["Read this one too. Then press ", key("stop"), " to stop."] : ["Press ", key("rec"), " and read the next line, then ", key("stop"), " to stop."], ok: () => got() > 1 && !V.on },
  ], rest = [
    { say: () => ["Press ", key("listen"), " to hear what you just read."], ok: () => heard },
    { say: () => V.on ? ["Read it again, then press ", key("stop"), "."] : ["Not happy with it? Press ", key("again"), " to read it again."], ok: () => !V.on && !!two() },
    { say: () => two() ? ["The new one is used now. Press ", key("prev"), " to go back to your first one."] : ["Press ", key("again"), " to read it again first."], ok: () => { const x = two(); return !!x && x.pick < x.takes.length - 1; } },
    { cam: 1, go: () => { const i = P.items.indexOf(cam()); if (cur !== i || just >= 0) { const w = playing.length; select(i); if (w) redraw(i); } }, say: () => ["Yellow lines are said on camera. Press ", key("rec"), " to open this one."], ok: () => !$("camera").hidden },
    { cam: 1, say: () => C.step === "" ? ["Press ", key("rec"), " to open the camera part."] : ["Drag the yellow arrow under your lens. Press ", key("rec"), ", wait for the count, and talk to the lens. It stops by itself."], ok: () => hasTake(cam()) && /after|review/.test(C.step) },
    { say: () => ["Press ", key("watch"), " to watch it, or ", key("rec"), " to keep it."], ok: () => $("camera").hidden },
  ];
  let shown = "", steps = [];
  const paint = () => {
    const c = $("coach"), s = steps[n]; c.hidden = !s || $("studio").hidden || $("dlg").open || /count|live|saving/.test(C.step); if (c.hidden) return; const t = s.say(), id = n + t.map((x) => x.textContent ?? x).join(""); if (id === shown) return; shown = id;
    $("coach-t").replaceChildren(...t); $("coach-n").textContent = `Practice, ${n + 1} of ${steps.length}`; $("coach-c").hidden = !s.cam;
  };
  const tick = () => { if (!P?.practice) return stop(); if (playI >= 0) heard = true; if ($("dlg").open) return paint(); while (steps[n]?.ok()) { n++; heard = false; steps[n]?.go?.(); } if (n >= steps.length) return done(); paint(); };
  const stop = () => { clearInterval(timer); timer = 0; n = -1; shown = ""; $("coach").hidden = true; };
  const done = () => {
    stop(); if (!$("camera").hidden) closePart(); S.practiced = today(); applySettings(); const k = (a, t) => el("tr", {}, el("td", {}, key(a)), el("td", { textContent: t }));
    ask("You know all of it now", [el("table", {}, k("rec", flowing() ? "record. Again: this part is done" : "record, and on to the next line"), k("stop", flowing() ? "stop in the middle" : "done, and stop"), k("listen", "hear what you just read"), k("again", "read it again"), k("prev", "back to an older take"), k("del", "delete the take"), k("keys", "all keys, and change them")), el("p", { className: "hint", textContent: "The practice recordings are thrown away." })], "Load my script", home, { no: false });
    $("dlg").querySelector(".end").prepend(el("button", { textContent: "Once more", onclick: () => { $("dlg").close(); again(); } }));
  };
  const again = async () => { stopPlay(); if (V.on) stopVoice(); while (pendingSaves) await wait(30); for (const x of P.items) if (spoken(x)) { x.takes = []; x.pick = -1; } P.trash = []; delete P.ref; select(nextIdx(-1)); renderDoc(); state(); begin2(); };
  const begin2 = () => { steps = [...(flowing() ? oneTake : perLine), ...rest]; n = 0; heard = false; shown = ""; clearInterval(timer); timer = setInterval(tick, 100); tick(); };
  $("coach-x").onclick = () => { $("coach-x").blur(); if (C.live) return; if (V.on) stopVoice(); stop(); if (!$("camera").hidden) closePart(); home(); }; $("coach-c").onclick = () => { $("coach-c").blur(); if (!C.live && !/count|saving/.test(C.step)) done(); };
  return {
    async open() {
      const items = parseText("# Practice\nHello. This is my first line in the recorder.\nI just keep on reading, and the marked line follows my voice.\n[CAM]Now I look at the lens. The words move along with my voice, so I can talk the way I always talk. [/CAM]").items;
      await begin({ title: "Practice", items, say: [] }, "", memDir());
    },
    start: begin2, early() { if (!P.practice || n < 0 || steps[n]?.cam || n >= steps.length - 1) return false; toast("Camera comes in a moment. Do the step below first."); return true; },
    async end() { stop(); document.body.classList.remove("practice"); root = takesDir = null; },
  };
})();

// ---------------------------------------------------------------- start and setup
function fromClipboard(e) { const h = e.clipboardData.getData("text/html"), t = e.clipboardData.getData("text/plain"); let p = h ? parseHtml(h) : null; if (!p?.items.some(spoken) && t) p = parseText(t); return p?.items.some(spoken) ? p : null; }
async function begin(p, url, practice) { just = -1; document.body.classList.toggle("practice", !!practice); P = { ...(practice ? { practice: 1 } : {}), v: 1, id: Math.random().toString(36).slice(2, 10), title: p.title, url: url || "", say: p.say, items: p.items, mode: "all", pos: -1 }; root = takesDir = practice || null; navigator.storage?.persist?.(); if (p.full) toast("This looks like the full script with links. The doc for the host is easier to read.", true); await openSetup(); }
async function home() { if (V.on || C.live) return; stopPlay(); while (pendingSaves) await wait(50); if (P && root) await save(true); closeCam(); closeMic(); if (P?.practice) await coach.end(); P = null; show("start"); $("try").className = S.practiced ? "quiet" : "card first";  const all = (await idbDo("readonly", (s) => s.getAll()).catch(() => [])).filter((r) => r.root).sort((a, b) => b.at - a.at).slice(0, 5); $("recent").replaceChildren(...all.map((r) => el("button", { className: "recent", onclick: () => openProject(r).catch((e) => toast("I cannot open that folder any more. " + e.message, true)) }, el("b", { textContent: r.title }), el("span", { textContent: r.done === r.all ? "all recorded" : `${r.done} of ${r.all} lines` })))); }
const many = (n, w) => (n ? n : "no") + " " + w + (n === 1 ? "" : "s");
const startText = () => (P.practice ? "Start the practice" : !takesDir ? "Choose a folder and start" : P.items.some(hasTake) ? "Continue" : "Start recording");
async function openSetup() {
  show("setup"); $("s-title").textContent = P.title; const sp = P.items.filter(spoken), w = sp.reduce((s, x) => s + words(x.text), 0); $("s-stats").textContent = `${w.toLocaleString("en")} words, ${sp.length} lines, ${many(sp.filter((x) => x.t === "cam").length, "camera part")}. About ${mins(w / (pace() * 0.86))} of reading.`; $("s-done").textContent = startText(); $("camcard").hidden = !sp.some((x) => x.t === "cam"); if (P.practice) $("s-stats").textContent = "Check your microphone and camera here first. They stay set for your real script."; $("folder").textContent = root ? "Saving in " + P.where : ""; $("pick").hidden = !!(root && sp.some(hasTake)); $("howcard").hidden = !!P.practice; drawHow(); $("res").value = S.res; $("lock").checked = S.lock; $("roommsg").textContent = P.room ? roomText() : "";
  try { await openMic(); $("micmsg").textContent = "Say something at your normal reading volume. The bar should reach the marked zone."; } catch (e) { $("micmsg").textContent = "Microphone: " + micHelp(e); }
  try { if (P.items.some((x) => x.t === "cam")) await openCam(); } catch (e) { $("light").replaceChildren(el("li", { className: "bad", textContent: "Camera: " + micHelp(e) })); } await fillDevices();
}
async function fillDevices() { const d = await navigator.mediaDevices.enumerateDevices(); for (const [id, kind, st] of [["mic", "audioinput", () => micStream], ["cam", "videoinput", () => camStream]]) { const now = st()?.getTracks()[0]?.getSettings().deviceId; $(id).replaceChildren(...d.filter((x) => x.kind === kind && !(kind === "audioinput" && x.deviceId === "communications")).map((x, i) => el("option", { value: x.deviceId, textContent: x.label || `${kind === "audioinput" ? "Microphone" : "Camera"} ${i + 1}`, selected: x.deviceId === now }))); } }
const roomText = () => P.room.db < -55 ? "Quiet room. Good." : P.room.db < -45 ? "A little noise. Turn off fans if you can." : "Noisy. Fan, PC or window? Move the mic closer to your mouth.";
async function roomCheck() { $("roommsg").textContent = "Stay quiet"; const x = (await grab(3200)).subarray(9600), H = 4800; let best = null; const e = []; for (let i = 0; i + H <= x.length; i += H) { let s = 0; for (let k = i; k < i + H; k++) s += x[k] * x[k]; e.push(db(Math.sqrt(s / H))); }
  P.room = { db: +median(e).toFixed(1), g: S.gain }; const L = 12; for (let i = 0; i + L <= e.length; i++) { const m = Math.max(...e.slice(i, i + L)); if (!best || m < best.m) best = { m, i }; } roomPcm = loopable(x.slice(best.i * H, (best.i + L) * H)); if (takesDir) await writeFile(takesDir, "room.wav", new Blob([wavHead(roomPcm.length), pcm24(roomPcm)])); $("roommsg").textContent = roomText(); save(); }
/* the sound of the empty room fills the joins. It is taken by itself from the first moment he is quiet, so nobody has to sit still for it. */
let roomRing = []; function roomTick(b) { if (!P || P.room || P.practice || !takesDir) { roomRing = []; return; } if (vad.on || C.live) { roomRing = []; return; } roomRing.push(b.slice()); if (roomRing.length < 90) return; const x = new Float32Array(60 * 1024); roomRing.slice(-68, -8).forEach((c, i) => x.set(c, i * 1024)); roomRing = []; const e = Array.from({ length: 12 }, (_, i) => { let s = 0; for (let k = i * 4800; k < (i + 1) * 4800; k++) s += x[k] * x[k]; return db(Math.sqrt(s / 4800)); }); if (Math.max(...e) - Math.min(...e) > 6 || Math.max(...e) < -100) return;
  P.room = { db: +median(e).toFixed(1), g: S.gain }; roomPcm = loopable(x.slice(0, 57600)); writeFile(takesDir, "room.wav", new Blob([wavHead(roomPcm.length), pcm24(roomPcm)])).then(() => save()).catch(fail); }
let roomPcm = null; function loopable(x) { const n = 4800, o = x.slice(0, x.length - n); for (let k = 0; k < n; k++) { const a = k / n; o[k] = x[k] * Math.sqrt(a) + x[x.length - n + k] * Math.sqrt(1 - a); } return o; }
async function toStudio() {
  if (!takesDir) return toast("Choose a save folder first.", true); if (!micStream) return toast("I need a microphone first.", true); show("studio"); $("mode").hidden = !P.items.some((x) => x.t === "cam"); for (const b of $("mode").children) b.classList.toggle("on", b.dataset.m === P.mode); closeCam();
  cur = just = -1; const o = firstOpen(Math.max(0, P.pos)); cur = o >= 0 ? o : nextIdx(-1, spoken); renderDoc(); state(); $("doc").scrollTop = 0; follow(true); $("doc").focus(); await save(true); if (P.practice) return coach.start(); 
}
const click = (id, f) => ($(id).onclick = async () => { try { await f(); } catch (e) { if (e.name !== "AbortError") { console.error(e); toast(e.message, true); } } });
click("load", async () => { const m = $("loadmsg"); $("load").disabled = true; m.className = "hint"; m.textContent = "Loading"; try { const u = $("link").value.trim(), p = await fetchDoc(u); m.textContent = ""; await begin(p, u); } catch (e) { m.textContent = e.message; m.className = "hint bad"; $("pastebox").open = true; } $("load").disabled = false; });
$("link").onkeydown = (e) => e.key === "Enter" && $("load").click(); $("paste").onpaste = (e) => { e.preventDefault(); const p = fromClipboard(e), u = $("link").value.trim(); if (p) begin(p, docId(u) ? u : ""); else toast("I found no lines in that. Select the whole doc and copy again.", true); };
click("openfolder", async () => { const d = await pickDir(); let r = d; try { await d.getFileHandle("project.json"); } catch { r = null; for await (const [, h] of d.entries()) if (h.kind === "directory") try { await h.getFileHandle("project.json"); r = h; break; } catch {} } if (!r) throw Error("There is no recording in that folder."); await openProject({ root: r }); });
const pickFolder = async () => { const d = await pickDir(); await useFolder(d); if (roomPcm && P.room) await writeFile(takesDir, "room.wav", new Blob([wavHead(roomPcm.length), pcm24(roomPcm)])); $("folder").textContent = "Saving in " + d.name; $("s-done").textContent = startText(); };
click("pick", pickFolder);
click("room", roomCheck); click("mictest", async () => { $("mictest").textContent = "Speak now"; const x = await grab(5000); $("mictest").textContent = "Playing"; await new Promise((r) => { const s = playPcm(x); s.onended = r; }); $("mictest").textContent = "Record 5 s and play it"; }); click("s-done", async () => { if (!takesDir) await pickFolder(); await toStudio(); });
$("findmic").onclick = findMic; $("mic").onchange = async () => { S.mic = $("mic").value; P.room = null; $("roommsg").textContent = ""; applySettings(); await openMic().catch((e) => toast(micHelp(e), true)); }; $("cam").onchange = $("res").onchange = async () => { S.cam = $("cam").value; S.res = $("res").value; applySettings(); closeCam(); await openCam().catch((e) => toast(micHelp(e), true)); }; $("lock").onchange = () => { S.lock = $("lock").checked; applySettings(); lockCam(); };
click("try", () => coach.open()); click("home", home); const shut = (f) => () => { $("more").open = false; return f(); }; click("b-set", shut(openSettings)); click("b-help", shut(openKeys)); addEventListener("pointerdown", (e) => { if (!$("more").contains(e.target)) $("more").open = false; }); click("b-fin", openFinish); click("b-update", shut(updateScript)); click("recbtn", () => { $("recbtn").blur(); return V.on ? lineKey(true) : startVoice(); });
for (const b of $("mode").children) b.onclick = () => { if (V.on) return; P.mode = b.dataset.m; for (const c of $("mode").children) c.classList.toggle("on", c === b); b.blur(); const o = firstOpen(); select(o >= 0 ? o : nextIdx(-1)); save(); };
{ const g = $("p-grip"); let on = false; g.onpointerdown = (e) => { on = true; g.setPointerCapture(e.pointerId); }; g.onpointermove = (e) => { if (on) { S.px = +clamp((e.clientX / innerWidth) * 100, 8, 92).toFixed(1); applySettings(); } }; g.onpointerup = () => (on = false); }
const zoomText = (d) => { S.read = clamp(S.read + d, 14, 60); applySettings(); follow(true); };
addEventListener("keydown", (e) => {
  if ($("studio").hidden || $("dlg").open || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.key !== "Escape")) return; const a = actOf(e); if (!a) { if (e.key === " ") e.preventDefault(); return; }
  if (!$("camera").hidden) { e.preventDefault(); if (e.repeat && !/^z(in|out)$/.test(a)) return; const b = [...$("c-btn").children].find((n) => n.dataset.a === a); if (b) return b.click(); if (C.step === "ready" && a === "zin") return picZoom(0.05); if (C.step === "ready" && a === "zout") return picZoom(-0.05); if (a === "undo" && !C.live) undoDel(); return; }
  const go = V.run ? { rec: () => lineKey(false), stop: () => lineKey(true), drop: () => finishRun("drop"), again: () => restartAt(cur), back: () => restartAt(lineBefore(cur) >= 0 ? lineBefore(cur) : cur) }[a] : V.on ? { rec: () => lineDone(false), stop: () => lineDone(true), drop: () => { stopVoice(); if (V.last >= 0 && !hasTake(P.items[cur])) setJust(V.last); toast("Stopped. That line was dropped."); }, again, back: backOne }[a] : { rec: startVoice, again: redo, drop: stopPlay, back: () => select(prevIdx(cur)), down: () => select(nextIdx(cur)), listen: () => listen(), listenOn: () => listen(true), prev: () => flip(-1), next: () => flip(1), del: delTake, undo: undoDel, watch: watchLine, edit: editLine, note: noteLine, open: () => select(firstOpen(cur + 1)), zin: () => zoomText(1), zout: () => zoomText(-1), keys: openKeys }[a];
  if (go || !V.on) e.preventDefault(); if (go && (!e.repeat || /^(back|down|zin|zout)$/.test(a) && !V.on)) go();
});
click("zi", () => zoomText(2)); click("zo", () => zoomText(-2)); click("autogain", autoGain); for (const id of ["gain", "gain1"]) { $(id).oninput = () => setGain(+$(id).value); $(id).onpointerup = () => { $(id).blur(); save(); }; }
$("v2").addEventListener("wheel", (e) => { if (C.step === "ready") { e.preventDefault(); picZoom(e.deltaY < 0 ? 0.04 : -0.04); } }, { passive: false }); { let g = null; $("v2").onpointerdown = (e) => { if (C.step === "ready" && pv("zoom") > 1.01) { g = { x: e.clientX, y: e.clientY, a: pv("x"), b: pv("y") }; $("v2").setPointerCapture(e.pointerId); } }; $("v2").onpointermove = (e) => { if (!g) return; const k = 2 / (pv("zoom") - 1); setPic({ x: g.a - ((e.clientX - g.x) / innerWidth) * k * (S.mirror ? -1 : 1), y: g.b - ((e.clientY - g.y) / innerHeight) * k }); }; $("v2").onpointerup = () => { g = null; drawPic(); }; }
addEventListener("beforeunload", (e) => { if (V.on || C.live || pendingSaves) e.preventDefault(); }); navigator.mediaDevices?.addEventListener?.("devicechange", () => !$("setup").hidden && fillDevices());
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", applySettings); applySettings();
if (!window.showDirectoryPicker || !window.MediaRecorder || !navigator.mediaDevices) { $("nope").hidden = false; $("nope").textContent = "This needs Google Chrome or Microsoft Edge on a computer. Open this page there."; $("load").disabled = true; }
// ---------------------------------------------------------------- on this computer: installed, offline, one version at a time (sw.js)
{ let ask1 = null; const b = $("install"), own = () => matchMedia("(display-mode: standalone)").matches; addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ask1 = e; b.hidden = own(); }); addEventListener("appinstalled", () => { b.hidden = true; toast("Installed. Open it from your apps, like any other program."); }); b.onclick = async () => { if (!ask1) return; await ask1.prompt(); ask1 = null; b.hidden = true; };
  if ("serviceWorker" in navigator && isSecureContext && !TEST) navigator.serviceWorker.register("sw.js").then((reg) => {
    let going = false; const had = !!navigator.serviceWorker.controller, calm = () => !P && !$("start").hidden, go = () => { going = true; reg.waiting?.postMessage("take over"); };
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && going) location.reload(); });
    const ready = () => { if (!reg.waiting || !navigator.serviceWorker.controller) return; if (calm()) return go(); $("newver").hidden = false; }; $("newver-b").onclick = async () => { if (V.on || C.live || pendingSaves) return toast("Stop the recording first."); $("newver").hidden = true; await save(true); go(); };
    ready(); reg.addEventListener("updatefound", () => { const w = reg.installing; w?.addEventListener("statechange", () => w.state === "installed" && ready()); }); setInterval(() => reg.update().catch(() => {}), 30 * 60000);
  }).catch((e) => console.warn("No offline copy: " + e.message)); }
home();
