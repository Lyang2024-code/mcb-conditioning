{
const $ = id => document.getElementById(id), DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const pad = n => String(n).padStart(2, "0"), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const shift = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const dow = s => (parse(s).getDay() + 6) % 7, monday = s => shift(s, -dow(s)), today = () => iso(new Date());
const pretty = s => parse(s).toLocaleDateString(undefined, {month: "short", day: "numeric"});
const inClaude = !!self.claude?.use, isApk = location.hostname === "app.mcb.local";
const installed = isApk || matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const ls = {get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }};

// ---- Saved state: one record per day, plus settings. Everything read back is checked. ----
const ids = a => Array.isArray(a) ? ORDER.filter(x => a.includes(x)) : [];
const cleanOpt = o => { const r = {}; for (const id of ORDER) { const v = o?.[id]; if (BLOCKS[id].opts?.some(x => x[0] === v)) r[id] = v; } return r; };
const cleanDay = d => ({done: ids(d?.done), skip: ids(d?.skip), add: ids(d?.add), opt: cleanOpt(d?.opt)});
const cleanSet = s => ({light: DAYS.map((_, i) => s?.light?.[i] === true), opt: cleanOpt(s?.opt), mute: s?.mute === true});
const isDate = k => /^\d{4}-\d\d-\d\d$/.test(k);
let days = {}, set = cleanSet(), store = "loading", col = null, installEvt = null;
let tab = "today", week = monday(today()), openIds = new Set(), shownDay = today(), ropeAt = {};
const day = k => days[k] || cleanDay();
const queue = {};
function save(key) {
  const val = JSON.parse(JSON.stringify(key === "settings" ? set : days[key]));
  if (store === "local") { if (!ls.set("mcb", {days, set})) toast("Could not save. Your browser is blocking storage."); }
  else if (store === "db") queue[key] = (queue[key] || Promise.resolve()).then(() => col.doc(key).set(val)).catch(() => toast("That change did not save. Check your connection and try again."));
}
const ready = () => store === "local" || store === "db" || (toast(store === "loading" ? "Still loading your log. Try again in a moment." : "Your saved log is unavailable. Reload to try again."), false);
function edit(k, fn) { if (!ready()) return false; const d = cleanDay(day(k)); fn(d); days[k] = d; save(k); render(); return true; }
function editSet(fn) { if (!ready()) return; fn(set); save("settings"); render(); }
const flip = (a, id, on) => { const i = a.indexOf(id); if (on && i < 0) a.push(id); if (!on && i >= 0) a.splice(i, 1); };
function loadLocal() {
  const s = ls.get("mcb") || {}; days = {};
  for (const k in s.days || {}) if (isDate(k)) days[k] = cleanDay(s.days[k]);
  set = cleanSet(s.set); store = "local"; render();
}
async function boot() {
  render();
  if (!inClaude) { loadLocal(); navigator.storage?.persist?.().catch(() => {}); return; }
  const late = setTimeout(() => { if (store === "loading") { store = "error"; render(); } }, 15000);
  try {
    const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
    const uid = db && user && await user.id();
    if (!uid) { clearTimeout(late); loadLocal(); return; }
    col = db.collection("data/users/" + uid);
    col.onSnapshot(snap => {
      if (snap.metadata?.fromCache && store !== "db") return;
      const next = {};
      for (const d of snap.docs) if (d.id === "settings") set = cleanSet(d.data()); else if (isDate(d.id)) next[d.id] = cleanDay(d.data());
      days = next; store = "db"; clearTimeout(late); render();
    }, () => { if (store !== "db") { store = "error"; render(); } });
  } catch { clearTimeout(late); store = "error"; render(); }
}

// ---- Planning helpers ----
function weekPlan(mon) {
  const t = today(), keys = DAYS.map((_, i) => shift(mon, i)), rec = keys.map(day);
  const from = mon < monday(t) ? 7 : mon > monday(t) ? 0 : dow(t);
  const p = planWeek({done: rec.map(r => r.done), skip: rec.map(r => r.skip), add: rec.map(r => r.add), light: set.light, from,
    zoneMin: rec.map(r => r.done.includes("zone") ? +(r.opt.zone || 30) : 0)});
  return {...p, keys, rec, from};
}
const count = (p, id) => p.rec.filter(r => r.done.includes(id)).length;
const optFor = (id, k, p) => day(k).opt[id] || (id === "zone" ? p.zone[dow(k)] || "30" : set.opt[id] || BLOCKS[id].opts?.[0][0]);
const seedOf = k => Math.round(parse(k).getTime() / 864e5) % 40;
const stepsFor = (id, k, p) => BLOCKS[id].steps(optFor(id, k, p), seedOf(k));
const listFor = (k, p) => { const i = dow(k); return ORDER.filter(id => p.days[i].includes(id) || day(k).done.includes(id)); };
function mark(k, id, on, opt) {
  return edit(k, d => { flip(d.done, id, on); if (on) flip(d.skip, id, false); if (id === "zone") { if (on) d.opt.zone = opt || d.opt.zone || "30"; } });
}

// ---- Views ----
const btn = (a, v, label, pressed, id) => `<button id="${id || a + "-" + v}" data-a="${a}" data-v="${v}"${pressed == null ? "" : ` aria-pressed="${pressed}"`}>${label}</button>`;
const ropeD = s => `M0 4Q150 ${4 + s * 2} 300 4`;
function ropes(p) {
  return `<div class="ring">${TARGETS.map(id => {
    const n = count(p, id), T = BLOCKS[id].target, f = Math.min(1, n / T);
    return `<div class="rope${n >= T ? " met" : ""}" data-r="${id}" data-f="${f}"><span>${BLOCKS[id].short}</span><b>${n} of ${id === "core" ? "2–3" : T}</b>
<svg viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true"><path class="bg"/><path class="fg" pathLength="100"/></svg></div>`; }).join("")}</div>`;
}
function drawRopes() {
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches, t0 = performance.now();
  const list = [...document.querySelectorAll(".rope")].map(el => { const to = +el.dataset.f, from = ropeAt[el.dataset.r] ?? to; ropeAt[el.dataset.r] = to; return {el, to, from}; });
  const paint = now => {
    const q = calm ? 1 : Math.min(1, (now - t0) / 550), e = 1 - (1 - q) ** 3;
    for (const {el, to, from} of list) {
      const f = from + (to - from) * e, wob = to !== from && q < 1 ? Math.sin(q * 22) * (1 - q) * 4 : 0, d = ropeD((1 - f) * 9 + wob), [a, b] = el.querySelectorAll("path");
      a.setAttribute("d", d); b.setAttribute("d", d); b.style.strokeDasharray = `${f * 100} 200`; b.style.visibility = f ? "" : "hidden";
    }
    if (q < 1 && list.some(x => x.to !== x.from)) requestAnimationFrame(paint);
  };
  paint(t0);
}
const summarize = steps => {
  const out = [];
  for (const s of steps) { const x = `${s.t}${s.d ? ", " + (s.d % 60 ? s.d + " sec" : s.d / 60 + " min") : ""}`; const l = out.find(o => o.x === x); if (l) l.n++; else out.push({x, n: 1}); }
  return `<ul>${out.map(o => `<li>${o.x}${o.n > 1 ? ` (${o.n} times)` : ""}</li>`).join("")}</ul>`;
};
const coreList = `<ol>${CORE_SETS.map(s => `<li>${s.join(", then ")}</li>`).join("")}</ol>`;
const DETAIL = {jump: o => o === "steady" ? "Loosen up, then 20 minutes of rope" : "Loosen up, then 3 × 3 min of rope", shadow: o => `5 × 3 min, ${o} sec rest`, hiit: o => ({norwegian: "4 × 4 min hard, 4 min recovery", sprints: "15 sec hard, 45 sec easy, 10–12 rounds", suicides: "5, 10 and 15 m, 10 times"})[o],
  body: () => "6 rounds of 5 moves, 60 sec rest", weights: () => "Shoulder circuit, then 3 lifts", core: () => "10 sets", zone: () => "Steady, 3–4 out of 10", mob: () => "5 slow stretches", cool: () => "5 stretches, 1 min each"};
function blockRow(id, k, p) {
  const B = BLOCKS[id], done = day(k).done.includes(id), o = optFor(id, k, p), st = stepsFor(id, k, p), w = B.where && (B.where[o] || B.where);
  return `<div class="block${done ? " done" : ""}"><button class="tick" id="tick-${id}" data-a="tick" data-v="${id}" aria-pressed="${done}" aria-label="${B.name} done"><i></i></button>
<details id="det-${id}"${openIds.has("det-" + id) ? " open" : ""}><summary><span><strong>${B.name}</strong><small>${DETAIL[id](o)}</small></span><em>${mins(st)} min</em></summary>
<div class="body">${B.opts ? `<div class="chips">${B.opts.map(x => btn("opt", id + ":" + x[0], x[1], x[0] === o, `opt-${id}-${x[0]}`)).join("")}</div>` : ""}
${typeof w === "string" ? `<p>${w}</p>` : ""}${id === "core" ? coreList : summarize(st)}
<div class="acts">${done ? "" : btn("start", id, "Start this only")}${done ? "" : btn("skip", id, ["body", "zone", "hiit", "core"].includes(id) ? "Move to another day" : "Skip today")}</div></div></details></div>`;
}
const notice = () => store === "error" ? `<p class="note">Your saved log did not load, so changes are off. Reload to try again. The timer still works.</p>`
  : store === "local" && inClaude ? `<p class="note">Sign in to Claude to keep your log on every device. For now it is saved in this browser only.</p>` : "";
function viewToday() {
  const k = today(), p = weekPlan(monday(k)), list = listFor(k, p), left = list.filter(id => !day(k).done.includes(id));
  const total = left.reduce((a, id) => a + mins(stepsFor(id, k, p)), 0), ses = ls.get("mcb-session"), res = ses?.date === k && ses.i < ses.steps?.length;
  const what = left.filter(id => !["jump", "cool"].includes(id)).map(id => BLOCKS[id].short.toLowerCase());
  if (!what.length) what.push(...left.map(id => BLOCKS[id].short.toLowerCase()));
  const extra = ORDER.filter(id => !list.includes(id)), say = what.length > 1 ? what.slice(0, -1).join(", ") + " and " + what.at(-1) : what[0];
  return `<div class="today"><div class="in"><h1>${DAYS[dow(k)]}</h1><p class="lead">${left.length ? `${total} min left: ${say}.` : "Everything on today's list is done."}</p>
${res ? `<button class="go" id="resume" data-a="resume">Resume workout</button>` : left.length ? `<button class="go" id="go" data-a="start" data-v="all">Start workout</button>` : ""}
${ropes(p)}${notice()}</div>
<div class="sheet"><div class="in"><h2>Today's workout</h2>${list.map(id => blockRow(id, k, p)).join("")}
${extra.length ? `<h3 style="margin-top:22px">Add to today</h3><div class="chips">${extra.map(id => btn("add", id, BLOCKS[id].short)).join("")}</div>` : ""}</div></div></div>`;
}
function viewWeek() {
  const t = today(), cur = monday(t), p = weekPlan(week), sh = Object.entries(p.short);
  return `<div class="in wk"><div style="display:block"><h1>${week === cur ? "This week" : "Week of " + pretty(week)}</h1><p class="lead">${pretty(week)} to ${pretty(shift(week, 6))}</p></div>
<div><button id="wk-prev" data-a="week" data-v="-7" aria-label="Previous week">‹</button><button id="wk-next" data-a="week" data-v="7" aria-label="Next week"${week >= cur ? " disabled" : ""}>›</button></div></div>
<div class="in">${ropes(p)}${notice()}</div><div class="sheet"><div class="in">
${sh.length && week === cur ? `<p class="note">Not enough days left for ${sh.map(([id, n]) => `${n} ${BLOCKS[id].short.toLowerCase()} session${n > 1 ? "s" : ""}`).join(" and ")}. The rest of the week still fits.</p>` : ""}
${p.keys.map((k, i) => {
    const done = p.rec[i].done, next = p.days[i], past = k <= t;
    return `<div class="day${k === t ? " now" : ""}"><h3>${k === t ? "Today" : DAYS[i]}<span>${pretty(k)}</span></h3>
<div class="chips">${ORDER.filter(id => done.includes(id) || next.includes(id)).map(id => `<span class="mark${done.includes(id) ? " y" : ""}">${BLOCKS[id].short}${id === "zone" ? " " + optFor(id, k, p) + " min" : ""}</span>`).join("") || "<p>Nothing logged.</p>"}</div>
${past ? `<details id="log-${i}"${openIds.has("log-" + i) ? " open" : ""}><summary>Edit log</summary><div class="chips">${ORDER.map(id => btn("log", k + ":" + id, BLOCKS[id].short, done.includes(id))).join("")}</div></details>` : ""}</div>`; }).join("")}
<p style="margin-top:16px;font-size:15px">Filled means done. Dashed means planned. Miss a day and the rest of the week rearranges itself.</p></div></div>`;
}
function viewPlan() {
  const sec = (h, b) => `<section class="sec"><h2>${h}</h2>${b}</section>`, ul = a => `<ul>${a.map(x => `<li>${x}</li>`).join("")}</ul>`;
  const inst = inClaude || installed ? "" : sec("Install on your phone", installEvt ? `<div class="acts">${btn("install", "", "Install app")}</div>` : ul(["iPhone: open this page in Safari, tap Share, then Add to Home Screen.", "Android: open this page in Chrome, tap the menu, then Install app."]));
  return `<div class="in" style="padding-bottom:24px"><h1>The plan</h1><p class="lead">Everything the club asks for each week.</p></div><div class="sheet"><div class="in cols">${inst}
${sec("Light days", `<p>The planner keeps these to jump rope, shadowboxing and stretching when the week allows.</p><div class="chips">${DAYS.map((d, i) => btn("light", i, d.slice(0, 3), set.light[i])).join("")}</div>`)}
${sec("Shadowboxing", `<p>Daily. 5 × 3-minute rounds with 45–60 seconds of rest. Give each round a purpose: power, speed, combinations or technique. Vary the intensity.</p>`)}
${sec("Jump rope", `<p>Before every workout, or 3 times a week. Either 3 × 3 minutes with 1 minute of rest, or 20 minutes nonstop.</p>`)}
${sec("Bodyweight conditioning", `<p>Twice a week, 6 rounds, 60 seconds of rest after each. Builds the endurance to keep punching, moving and defending.</p>${ul(BODY.map(b => b[0] + ", 30 sec"))}`)}
${sec("Zone 2 cardio", `<p>3 times a week: two sessions of 30 minutes and one of 40. Effort 3–4 out of 10, still able to speak in full sentences. ${BLOCKS.zone.where}</p>`)}
${sec("High-intensity cardio", `<p>Once a week. Pick one.</p>${ul(["Norwegian 4×4: 4 minutes hard, 4 minutes active recovery, 4 intervals, then a 5-minute cooldown. " + HARD, "Repeated sprints: 15 seconds very hard, 45 seconds easy, 10–12 rounds.", "Suicides: sprint to 5, 10 and 15 meters and back, 10 times."])}`)}
${sec("Core workout", `<p>2 to 3 times a week, 10 sets. Do your core. Fr.</p>${coreList}`)}
${sec("Weights", `<p>Optional, no weekly target. Shoulder circuit with 3 lb weights: 3 rounds of lateral raises, skull crushers and 1-2 nonstop, 1 minute each. These lifts build overall strength:</p>${ul(STRENGTH)}`)}
${sec("Warm-up and recovery", `<p>Warm up before and stretch after every workout, and give some time each week to mobility. The club plan leaves the exact moves open, so the warm-up, mobility and cooldown moves here are suggestions, and so are the sets for lifts. If you are hurt or unsure, talk to your mentor or a board member.</p>`)}
${sec("Move your log", `<p>Copy your log here, then paste it into the app on another phone.</p><div class="acts">${btn("copy", "", "Copy log")}</div><textarea id="backup" aria-label="Paste a copied log" placeholder="Paste a copied log"></textarea><div class="acts">${btn("restore", "", "Add pasted log")}</div>`)}</div></div>`;
}
function render() {
  const foc = document.activeElement?.id, draft = $("backup")?.value;
  if (shownDay !== today()) { if (week === monday(shownDay)) week = monday(today()); shownDay = today(); }
  $("view").innerHTML = {today: viewToday, week: viewWeek, plan: viewPlan}[tab]();
  for (const t of ["today", "week", "plan"]) t === tab ? $("nav-" + t).setAttribute("aria-current", "page") : $("nav-" + t).removeAttribute("aria-current");
  if (draft && $("backup")) $("backup").value = draft;
  drawRopes();
  if (foc && document.activeElement?.id !== foc) $(foc)?.focus({preventScroll: true});
}
let toastT; function toast(m) { $("toast").textContent = m; $("toast").classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("on"), 3600); }

// ---- Timer ----
let S = null, ac = null, wake = null, lastTick = 0, tickT = 0;
function tone(f, at, len, vol, type = "sine") { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g).connect(ac.destination); o.start(at); o.stop(at + len); }
function bell(n) { if (!ac || set.mute) return; for (let i = 0; i < n; i++) { const t = ac.currentTime + i * .32; [[620, .3], [1240, .16], [1705, .12], [2660, .07]].forEach(([f, v]) => tone(f, t, 1.4, v)); } }
function clack() { if (!ac || set.mute) return; for (let i = 0; i < 3; i++) tone(1100, ac.currentTime + i * .16, .06, .25, "square"); }
function wakeOn() { navigator.wakeLock?.request("screen").then(w => { if (S?.on) wake = w; else w.release(); }).catch(() => {}); }
function audioOn() { try { ac ||= new (self.AudioContext || self.webkitAudioContext)(); ac.resume(); } catch { ac = null; } }
function begin(which) {
  const k = today(), p = weekPlan(monday(k)), list = which === "all" ? p.days[dow(k)] : [which];
  const steps = list.flatMap(id => stepsFor(id, k, p).map(x => ({...x, b: id})));
  if (!steps.length) return;
  audioOn(); S = {date: k, steps, i: 0, left: steps[0].d, on: true, end: 0, cut: {}, zone: optFor("zone", k, p)}; enter(Date.now(), true); openPlayer();
}
function resume() { const s = ls.get("mcb-session"); if (!s) return; audioOn(); S = {...s, on: false}; openPlayer(); toggle(true); }
function openPlayer() { $("player").hidden = false; document.querySelector("main").inert = document.querySelector("nav").inert = true; clearInterval(tickT); lastTick = Date.now(); tickT = setInterval(tick, 200); wakeOn(); paint(); $("p-main")?.focus({preventScroll: true}); }
function closePlayer(finished) { clearInterval(tickT); if (S && !finished) { S.on = false; keep(); } S = null; if (finished) ls.set("mcb-session", null); wake?.release().catch(() => {}); wake = null; $("player").hidden = true; document.querySelector("main").inert = document.querySelector("nav").inert = false; render(); $("view").focus({preventScroll: true}); }
const keep = () => ls.set("mcb-session", S);
function enter(at, first) { const c = S.steps[S.i]; S.left = c.d; S.end = S.on ? at + c.d * 1000 : 0; S.warned = c.d < 30; if (!first || c.k === "work") bell(c.k === "work" ? (c.d >= 60 || first ? 3 : 1) : 1); keep(); }
function next(at, cut) {
  const c = S.steps[S.i], n = S.steps[S.i + 1], b = c.b;
  if (cut && !c.r.startsWith("Bonus")) S.cut[b] = (S.cut[b] || 0) + 1;
  if (!n || n.b !== b) {
    const all = S.steps.filter(x => x.b === b).length;
    if ((S.cut[b] || 0) <= all / 2 && !(all === 1 && S.cut[b])) mark(S.date, b, true, S.zone);
    else toast(`${BLOCKS[b].name} was mostly skipped, so it is not logged. Tick it yourself if you did it.`);
  }
  if (!n) { bell(3); const t = S.date; closePlayer(true); if (!$("toast").classList.contains("on")) toast(weekPlan(monday(t)).days[dow(t)].length ? "Logged. More is waiting on today's list." : "Workout done and logged."); return false; }
  S.i++; enter(at); return true;
}
function tick() {
  if (!S) return; const now = Date.now(), gap = now - lastTick; lastTick = now;
  if (!S.on || !S.steps[S.i].d) return;
  if (gap > 6e5) { S.left = Math.max(1, Math.ceil((S.end - (now - gap)) / 1000)); S.on = false; keep(); paint(); return; }
  while (S && S.on && S.steps[S.i].d && now >= S.end) if (!next(S.end)) return;
  if (!S) return;
  const l = S.steps[S.i].d ? Math.ceil((S.end - now) / 1000) : 0;
  if (l !== S.left) { S.left = l; if (l === 10 && !S.warned) { S.warned = true; clack(); } if (l % 5 === 0) keep(); }
  paint();
}
function toggle(on) { const now = Date.now(); if (on) { S.end = now + S.left * 1000; S.on = true; lastTick = now; wakeOn(); } else { S.left = Math.max(1, Math.ceil((S.end - now) / 1000)); S.on = false; wake?.release().catch(() => {}); wake = null; } keep(); paint(); }
let shell = "";
function paint() {
  if (!S) return; const c = S.steps[S.i], n = S.steps[S.i + 1], el = $("player"), sig = [S.i, S.on, set.mute, S.date].join();
  if (sig !== shell || !el.firstChild) {
    shell = sig; const foc = document.activeElement?.id; el.className = c.k;
    el.innerHTML = `<div class="top">${btn("p-close", "", "Close", null, "p-close")}<span style="align-self:center">${BLOCKS[c.b].name}</span>${btn("p-mute", "", set.mute ? "Sound off" : "Sound on", null, "p-mute")}</div>
<div class="mid"><p style="margin:0 auto 6px;font-weight:700">${c.r || "&nbsp;"}</p><h2>${c.t}</h2><div class="clock${c.d ? "" : " word"}" id="p-clock"></div><div class="bar"><i id="p-bar"></i></div><p>${c.s}</p><p><b>Next:</b> ${n ? n.t : "finished"}</p></div>
<div class="ctl">${btn("p-back", "", "Back", null, "p-back")}<button class="main" id="p-main" data-a="${c.d ? "p-toggle" : "p-done"}">${c.d ? (S.on ? "Pause" : "Resume") : "Done"}</button>${btn("p-next", "", "Skip", null, "p-next")}</div>`;
    if (foc) $(foc)?.focus({preventScroll: true});
  }
  $("p-clock").textContent = c.d ? `${Math.floor(S.left / 60)}:${pad(S.left % 60)}` : "Go";
  $("p-bar").style.width = (c.d ? 100 * (1 - S.left / c.d) : 0) + "%";
}

// ---- Actions ----
const act = {
  tab(v) { tab = v; week = monday(today()); openIds.clear(); render(); scrollTo(0, 0); },
  tick(v) { const k = today(), o = optFor("zone", k, weekPlan(monday(k))); mark(k, v, !day(k).done.includes(v), o); },
  log(v) { const [k, id] = v.split(":"), was = day(k).done.includes(id), o = optFor("zone", k, weekPlan(monday(k))); mark(k, id, !was, o); },
  opt(v) { const [id, o] = v.split(":"); if (id !== "zone" && ready()) { set.opt[id] = o; save("settings"); } edit(today(), d => d.opt[id] = o); },
  skip(v) { if (edit(today(), d => { flip(d.skip, v, true); flip(d.add, v, false); })) {
    const p = weekPlan(monday(today())), i = p.days.findIndex((x, j) => j > dow(today()) && x.includes(v));
    toast(!["body", "zone", "hiit", "core"].includes(v) ? "Skipped for today." : p.short[v] ? "Moved off today. There is no free day left for it this week." : i > 0 ? `Moved. Next one is ${DAYS[i]}.` : "Moved off today."); } },
  add(v) { edit(today(), d => { flip(d.add, v, true); flip(d.skip, v, false); }); },
  start: begin, resume,
  week(v) { week = shift(week, +v); openIds.clear(); render(); },
  light(v) { editSet(s => s.light[v] = !s.light[v]); },
  install() { installEvt?.prompt(); installEvt = null; },
  copy() { const t = JSON.stringify({days, set}); (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => toast("Log copied."), () => { $("backup").value = t; $("backup").select(); toast("Copy the text in the box."); }); },
  restore() {
    if (!ready()) return; let s; try { s = JSON.parse($("backup").value); } catch { s = null; }
    const keys = s && typeof s.days === "object" && s.days ? Object.keys(s.days).filter(isDate) : [];
    if (!keys.length) return toast("That is not a copied log. Copy it again from the other app.");
    for (const k of keys) { const n = cleanDay(s.days[k]), d = day(k); days[k] = {...d, opt: {...n.opt, ...d.opt}, done: ids([...d.done, ...n.done])}; save(k); }
    $("backup").value = ""; render(); toast(`Added ${keys.length} day${keys.length > 1 ? "s" : ""}.`);
  },
  "p-close"() { closePlayer(false); }, "p-mute"() { set.mute = !set.mute; if (store === "local" || store === "db") save("settings"); paint(); },
  "p-toggle"() { audioOn(); toggle(!S.on); }, "p-done"() { S.on = true; if (next(Date.now())) paint(); },
  "p-next"() { const c = S.steps[S.i], cut = !c.d || S.left > c.d * .2; if (next(Date.now(), cut)) paint(); },
  "p-back"() { const c = S.steps[S.i]; if (S.i && (!c.d || c.d - S.left < 3)) { S.i--; const b = S.steps[S.i].b; if (S.cut[b]) S.cut[b]--; } enter(Date.now()); paint(); },
};
document.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b && !b.disabled) act[b.dataset.a](b.dataset.v); });
document.addEventListener("toggle", e => { if (e.target.id && e.target.isConnected) e.target.open ? openIds.add(e.target.id) : openIds.delete(e.target.id); }, true);
document.addEventListener("keydown", e => { if (S && e.key === "Escape") closePlayer(false); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (S) keep(); return; } if (S?.on) { wakeOn(); ac?.resume(); } else if (shownDay !== today()) render(); });
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; if (tab === "plan") render(); });
if (!inClaude && !isApk && "serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
boot();
}
