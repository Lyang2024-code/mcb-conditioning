// The conditioning plan: targets, options and timed steps for every block.
// Step: {t: title, s: cue, d: seconds (0 = tap when done), k: "work" | "rest", r: position label}
const step = (t, d, s = "", k = "work", r = "") => ({t, d, s, k, r});
const rounds = (n, make, rest, restCue = "Shake it out and breathe.") => {
  const out = [];
  for (let i = 1; i <= n; i++) {
    out.push(...[].concat(make(i)).map(x => ({...x, r: `Round ${i} of ${n}`})));
    if (i < n && rest) out.push(step("Rest", rest, restCue, "rest", `Round ${i + 1} of ${n} is next`));
  }
  return out;
};
const FOCUS = [
  ["Technique", "Easy pace. Clean stance, guard back to your chin after every punch."],
  ["Speed", "Light and fast. Snap each punch back quicker than you throw it."],
  ["Combinations", "Moderate pace. Three to five punches, then move your head or feet."],
  ["Power", "Hard single shots and pairs. Drive from the floor, then reset."],
  ["Fight pace", "Mix all four. Push the last 30 seconds."],
];
const STRENGTH = ["Inclined dumbbell press", "Pull-ups", "Explosive push-ups", "Tricep extensions", "Hexbar deadlifts with jump", "Back rows", "Lunges", "Barbell pushouts"];
const BODY = [
  ["Burpees", "Chest down, then jump tall."], ["Mountain climbers", "Hips low, knees fast."],
  ["Squat jumps", "Land soft and sit back."], ["Push-ups", "Straight line from head to heel."],
  ["Plank shoulder taps", "Keep your hips still."]];
const CORE = ["1-minute six-inch hold", "20 dead bugs (10 per side)", "20 crunches", "20 leg raises", "20 bicycle crunches", "20 vertical leg crunches", "15–25 alternating leg lifts", "25 heel touches each side", "15 around the worlds each direction"];
const CORE_SETS = Array.from({length: 10}, (_, i) => CORE.slice(Math.max(0, i - 1), i + 1));
const HARD = "8–9 out of 10. Build toward 85–95% of your max heart rate.";

const BLOCKS = {
  jump: {name: "Warm-up and jump rope", short: "Jump rope", target: 3, opts: [["rounds", "3 × 3 min"], ["steady", "20 min nonstop"]],
    steps: o => [step("Loosen up", 120, "Arm circles, hip circles, leg swings, torso twists."),
      ...(o === "steady" ? [step("Jump rope", 1200, "Continuous. Settle into a rhythm you can hold.")]
        : rounds(3, () => step("Jump rope", 180, "Light on your toes, wrists doing the work."), 60))]},
  shadow: {name: "Shadowboxing", short: "Shadowboxing", target: 7, opts: [["60", "60 sec rest"], ["45", "45 sec rest"]],
    steps: (o, n) => rounds(5, i => { const f = FOCUS[(i - 1 + n) % 5]; return step(f[0], 180, f[1]); }, +o)},
  hiit: {name: "High-intensity cardio", short: "High intensity", target: 1, opts: [["norwegian", "Norwegian 4×4"], ["sprints", "Repeated sprints"], ["suicides", "Suicides"]],
    where: {norwegian: "Run outdoors, on a treadmill or on an incline, or use a stationary or assault bike.", sprints: "Use a hill, an assault bike or a stationary bike.", suicides: "Set marks at 5, 10 and 15 meters."},
    steps: o => o === "sprints" ? Array.from({length: 12}, (_, i) => [
        step("Sprint", 15, "Very hard.", "work", i < 10 ? `Round ${i + 1} of 10` : `Bonus round ${i + 1}. End here if you are done.`),
        step("Easy", 45, "Keep moving.", "rest", `Round ${i + 1} recovery`)]).flat()
      : o === "suicides" ? Array.from({length: 10}, (_, i) => step("Suicide", 0, "Sprint to 5 m and back, 10 m and back, 15 m and back. Rest as you need before the next.", "work", `Rep ${i + 1} of 10`))
      : [...Array.from({length: 4}, (_, i) => [step("Hard", 240, HARD, "work", `Interval ${i + 1} of 4`), step("Active recovery", 240, "Keep moving at an easy pace.", "rest", `Interval ${i + 1} of 4`)]).flat(), step("Cooldown", 300, "Bring your breathing all the way down.", "rest")]},
  body: {name: "Bodyweight conditioning", short: "Bodyweight", target: 2, steps: () => rounds(6, () => BODY.map(b => step(b[0], 30, b[1])), 60)},
  weights: {name: "Weights", short: "Weights", steps: (o, n) => [
      ...rounds(3, () => [step("Lateral raises", 60, "3 lb weights."), step("Skull crushers", 60, "3 lb weights. Keep your elbows in."), step("1-2 nonstop", 60, "3 lb weights. Keep your hands up.")], 0),
      ...[0, 3, 6].map(i => step(STRENGTH[(n + i) % 8], 0, "Suggested: 3 sets of 6 to 8 at a weight you control."))]},
  core: {name: "Core workout", short: "Core", target: 2, steps: () => CORE_SETS.flatMap((set, i) => set.map(x => step(x, x.startsWith("1-minute") ? 60 : 0, x.startsWith("1-minute") ? "Heels six inches off the floor, lower back pressed down." : "Slow and controlled.", "work", `Set ${i + 1} of 10`)))},
  zone: {name: "Zone 2 cardio", short: "Zone 2", target: 3, opts: [["30", "30 min"], ["40", "40 min"]],
    where: "Run outdoors or on a treadmill, jog an incline, or use a stationary bike, assault bike, elliptical or StairMaster.",
    steps: o => [step("Zone 2", o * 60, "3–4 out of 10. You should be able to speak in full sentences.")]},
  mob: {name: "Mobility", short: "Mobility", steps: () => [["Hip openers", "Deep lunge, switch sides halfway."], ["Shoulder circles", "Slow, through your full range."], ["Upper-back rotations", "On hands and knees, switch sides halfway."], ["Ankle rocks", "Knee over toes, switch sides halfway."], ["Deep squat hold", "Heels down, chest up."]].map(x => step(x[0], 120, x[1]))},
  cool: {name: "Cooldown and stretch", short: "Cooldown", steps: () => [["Shoulders and chest", "Switch sides halfway."], ["Hip flexors", "Switch sides halfway."], ["Hamstrings", "Switch legs halfway."], ["Calves", "Switch legs halfway."], ["Slow breathing", "In for 4, out for 6."]].map(x => step(x[0], 60, x[1], "rest"))},
};
const ORDER = Object.keys(BLOCKS);
const TARGETS = ["shadow", "zone", "body", "core", "jump", "hiit"];
const mins = steps => Math.round(steps.reduce((a, x) => a + (x.d || (x.t === "Suicide" ? 75 : x.s.startsWith("Suggested") ? 420 : 40)), 0) / 60);

// ---- Planner: spreads what is left this week over the days that are left ----
const combos = (a, k) => k === 0 ? [[]] : a.length < k ? [] : [...combos(a.slice(1), k - 1).map(c => [a[0], ...c]), ...combos(a.slice(1), k)];
const planCache = new Map();
/* done/skip/add: 7 arrays of block ids, zoneMin: 7 logged zone 2 lengths, from: first open day (0 = Monday), light: 7 booleans.
   Returns {days: 7 arrays of planned ids, zone: {day: "30" | "40"}, short: {id: sessions that do not fit}} */
function planWeek({done, skip, add, zoneMin, from, light}) {
  const key = JSON.stringify([done, skip, add, zoneMin, from, light]);
  if (planCache.has(key)) return planCache.get(key);
  const short = {}, sets = {}, open = [];
  for (let d = from; d < 7; d++) open.push(d);
  for (const id of ["body", "zone", "hiit", "core"]) {
    const left = Math.max(0, BLOCKS[id].target - done.filter(x => x.includes(id)).length);
    const can = open.filter(d => !done[d].includes(id) && !skip[d].includes(id));
    const forced = can.filter(d => add[d].includes(id)), k = Math.max(Math.min(left, can.length), forced.length);
    if (left > can.length) short[id] = left - can.length;
    sets[id] = combos(can, k).filter(c => forced.every(f => c.includes(f)));
  }
  const load = {body: 24, hiit: 34, zone: 30, core: 18};
  const has = {}; for (const id in load) has[id] = done.map(x => x.includes(id));
  let best = Infinity, pick;
  for (const b of sets.body) for (const h of sets.hiit) for (const z of sets.zone) for (const c of sets.core) {
    let cost = 0, pb = false, ph = false, pc = false;
    for (let d = 0; d < 7; d++) {
      const B = has.body[d] || b.includes(d), H = has.hiit[d] || h.includes(d), Z = has.zone[d] || z.includes(d), C = has.core[d] || c.includes(d);
      const l = (B ? load.body : 0) + (H ? load.hiit : 0) + (Z ? load.zone : 0) + (C ? load.core : 0);
      cost += l * l / 100;
      if (B && H) cost += 100; if (H && Z) cost += 30;
      if (B && pb) cost += 30; if ((B && ph) || (H && pb)) cost += 6; if (C && pc) cost += 8;
      if (light[d] && l) cost += l * 12;
      pb = B; ph = H; pc = C;
    }
    if (cost < best - 1e-9) { best = cost; pick = {body: b, hiit: h, zone: z, core: c}; }
  }
  const days = Array.from({length: 7}, (_, d) => {
    if (d < from) return [];
    const p = Object.keys(pick).filter(id => pick[id].includes(d));
    for (const id of ["jump", "shadow", "cool"]) if (!skip[d].includes(id)) p.push(id);
    for (const id of ["weights", "mob"]) if (add[d].includes(id)) p.push(id);
    if (!skip[d].includes("mob") && !["body", "hiit", "zone", "core"].some(id => p.includes(id) || done[d].includes(id))) p.push("mob");
    return ORDER.filter(id => p.includes(id) && !done[d].includes(id));
  });
  // The 40-minute zone 2 goes last, unless one is already logged.
  const zone = {}, long = zoneMin.some(m => m >= 40);
  pick.zone.forEach((d, i) => zone[d] = !long && i === pick.zone.length - 1 ? "40" : "30");
  const out = {days, zone, short};
  planCache.set(key, out);
  return out;
}
if (typeof module !== "undefined") module.exports = {planWeek, BLOCKS, ORDER, TARGETS, mins};
