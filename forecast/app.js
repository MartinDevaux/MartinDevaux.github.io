/* France 2027 forecast — client-side recompute for any candidate subset. */
const fmtPct = p => (p == null ? "—" : (p * 100 < 1 && p > 0 ? "<1%" : Math.round(p * 100) + "%"));
const fmtDate = s => new Date(s + "T00:00").toLocaleDateString(LANG === "fr" ? "fr-FR" : "en-GB",
  { day: "numeric", month: "short", year: "numeric" });
// surname, keeping French particles (so "Marine Le Pen" -> "Le Pen")
const PARTICLES = ["le", "la", "de", "du", "des", "van", "von", "del", "da"];
function shortName(n) {
  const w = n.split(" ");
  return (w.length >= 2 && PARTICLES.includes(w[w.length - 2].toLowerCase()))
    ? w.slice(-2).join(" ") : w[w.length - 1];
}
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const colorOf = n => COLOR[n] || (NAMES.indexOf(n) >= 0 ? UNIV[NAMES.indexOf(n)].color : null) || "#888";

// =====================================================================
// Internationalisation (EN / FR). Static prose lives as .lang-en/.lang-fr
// twins in index.html (toggled by a class on #app); this dictionary covers
// the strings D3 renders at runtime (axis labels, legends, tooltips, …).
// =====================================================================
const I18N = {
  en: {
    title_method: "Methodology &amp; model details",
    title_params: "Parameters &amp; assumptions",
    title_howto: "How to read this forecast",
    loadError: "Could not load data/model.json — run R/08_export_draws.R first. ",
    sliderRunoff: "Runoff uncertainty  ×σ₂  (scales the calibrated runoff spread)",
    updatedPrefix: "Updated ", updatedSuffix: ".",
    axisPolls: "polls", axisForecast: "forecast", axisElection: "election",
    infTitle: "No head-to-head runoff polls — strength inferred from bloc",
    infNote: "* runoff strength inferred (no head-to-head polls)",
    ofSimulations: "of simulations", wins: "wins", vs: "vs",
    winPresidency: "Win presidency", reachRunoff: "Reach runoff",
    firstRound: "First round", range80: "80% range",
    oneSimElection: "One simulated election", oneSimRunoff: "One simulated runoff",
    runoffResult: "Runoff result", runoffLabel: "runoff",
    predicted: "predicted", kindForecast: "forecast", kindEstimate: "estimate",
    pwinLabel: "P(win)",
    lineupNote: "Hypothetical: both centre nominees (Attal and Philippe) run. Centre levels are set by the polls that test both; the rest of the field is borrowed from the main fit.",
  },
  fr: {
    // Methodology & Parameters panels stay in English in both languages (user preference).
    title_method: "Methodology &amp; model details",
    title_params: "Parameters &amp; assumptions",
    title_howto: "Comment lire cette prévision",
    loadError: "Impossible de charger data/model.json — exécutez d'abord R/08_export_draws.R. ",
    // slider lives in the English-only Parameters panel
    sliderRunoff: "Runoff uncertainty  ×σ₂  (scales the calibrated runoff spread)",
    updatedPrefix: "Mis à jour le ", updatedSuffix: ".",
    axisPolls: "sondages", axisForecast: "prévision", axisElection: "élection",
    infTitle: "Aucun sondage de 2ᵉ tour en duel — force déduite du bloc",
    infNote: "* force au 2ᵉ tour déduite (aucun sondage en duel)",
    ofSimulations: "des simulations", wins: "l'emporte", vs: "contre",
    winPresidency: "Gagne la présidence", reachRunoff: "Atteint le 2ᵉ tour",
    firstRound: "Premier tour", range80: "intervalle 80 %",
    oneSimElection: "Une élection simulée", oneSimRunoff: "Un 2ᵉ tour simulé",
    runoffResult: "Résultat du 2ᵉ tour", runoffLabel: "2ᵉ tour",
    predicted: "prédit", kindForecast: "prévision", kindEstimate: "estimation",
    pwinLabel: "P(victoire)",
    lineupNote: "Hypothèse : les deux candidats du centre (Attal et Philippe) se présentent. Les niveaux du centre sont fixés par les sondages qui les testent tous les deux ; le reste du champ est repris de l'estimation principale.",
  },
};
const D3_TIME = {
  en: { dateTime: "%x, %X", date: "%-m/%-d/%Y", time: "%-I:%M:%S %p", periods: ["AM", "PM"],
    days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    shortDays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    shortMonths: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] },
  fr: { dateTime: "%A %e %B %Y à %X", date: "%d/%m/%Y", time: "%H:%M:%S", periods: ["AM", "PM"],
    days: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
    shortDays: ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."],
    months: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
    shortMonths: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."] },
};
let LANG = (() => {
  const saved = localStorage.getItem("forecastLang");
  if (saved === "en" || saved === "fr") return saved;
  return (navigator.language || "").toLowerCase().startsWith("fr") ? "fr" : "en";
})();
const tr = k => (I18N[LANG] && I18N[LANG][k] != null) ? I18N[LANG][k] : I18N.en[k];
function applyLangClass() {
  const app = document.getElementById("app");
  app.classList.remove("lang-en", "lang-fr");
  app.classList.add("lang-" + LANG);
  document.querySelectorAll(".lang-switch button[data-lang]").forEach(b =>
    b.classList.toggle("active", b.dataset.lang === LANG));
}
function applyTimeLocale() { d3.timeFormatDefaultLocale(D3_TIME[LANG]); }
function setLang(lang) {
  if (lang !== "en" && lang !== "fr") return;
  LANG = lang;
  localStorage.setItem("forecastLang", lang);
  applyLangClass();
  applyTimeLocale();
  applyToggleLabels();
  if (DATA) renderAll(DATA);     // redraw so axis labels / legends / tooltips re-render
}
applyLangClass();
applyTimeLocale();
document.querySelectorAll(".lang-switch button[data-lang]").forEach(b =>
  b.addEventListener("click", () => setLang(b.dataset.lang)));

// stop the first/last x-axis tick labels from spilling past the SVG edges
function insetAxisEdgeLabels(axisG) {
  const t = axisG.selectAll(".tick text"), n = t.size();
  t.attr("text-anchor", (_, i) => i === 0 ? "start" : i === n - 1 ? "end" : "middle");
}
// stack overlapping end-labels upward from the axis so a low-share cluster stays
// readable and never spills below the chart. Mutates each label's .y in place.
function decollideUp(labels, bottomY, LH = 11) {
  labels.sort((a, b) => b.y - a.y);                 // bottom-most first
  let limit = bottomY;
  labels.forEach(d => { if (d.y > limit) d.y = limit; limit = d.y - LH; });
}

// collapsible-section toggles (work independently of data load)
const TOGGLES = [
  ["method-toggle", "method-body", "title_method"],
  ["params-toggle", "params-body", "title_params"],
  ["howto-toggle", "howto-body", "title_howto"],
];
const toggleLabel = btn =>
  (document.getElementById(btn.dataset.body).hidden ? "&#9656;" : "&#9662;") + "&nbsp; " + tr(btn.dataset.key);
function wireToggle(btnId, bodyId, key) {
  const btn = document.getElementById(btnId);
  btn.dataset.body = bodyId; btn.dataset.key = key;
  btn.innerHTML = toggleLabel(btn);
  btn.addEventListener("click", function () {
    const body = document.getElementById(bodyId);
    body.hidden = !body.hidden;
    this.setAttribute("aria-expanded", String(!body.hidden));
    this.innerHTML = toggleLabel(this);
  });
}
function applyToggleLabels() {
  TOGGLES.forEach(([id]) => { const b = document.getElementById(id); b.innerHTML = toggleLabel(b); });
}
TOGGLES.forEach(([id, body, key]) => wireToggle(id, body, key));

const tip = d3.select("body").append("div").attr("class", "tooltip");
const showTip = html => tip.html(html).style("opacity", 1);
const moveTip = ev => tip.style("left", (ev.pageX + 14) + "px").style("top", (ev.pageY + 16) + "px");
const hideTip = () => tip.style("opacity", 0);

let COLOR = {}, STATS = {}, DATA = null;      // current rendered view
let MODEL = null, UNIV = [], NAMES = [], SELECTED = new Set();
let PWIN = null;                              // P(win)-over-time history (data/pwin_history.json)
const PWIN_SINCE = "2026-09-01";              // P(win) chart shows dates on/after this
let INFERRED = {};        // candidate -> runoff strength inferred (no head-to-head polls)
let BOTH_CENTRE = true;   // both ens nominees (Attal + Philippe) always run; no toggle
let RUNOFF_MULT = 1.0;    // multiplier on the per-draw runoff sigma2 (slider; base is calibration-driven)
let RW = [], PE = [], INFL = [];  // per-calibration-draw arrays: drift sd, election-day error sd, runoff sigma2

// ---- seeded RNG (stable results across re-renders) ----
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let _rng = mulberry32(20270411), _spare = null;
function seedReset() { _rng = mulberry32(20270411); _spare = null; }
function randn() {
  if (_spare !== null) { const s = _spare; _spare = null; return s; }
  let u, v, s; do { u = 2 * _rng() - 1; v = 2 * _rng() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
  const m = Math.sqrt(-2 * Math.log(s) / s); _spare = v * m; return u * m;
}
function softmax(lat) {
  let mx = -Infinity; for (const v of lat) if (v > mx) mx = v;
  let sum = 0; const e = lat.map(v => { const x = Math.exp(v - mx); sum += x; return x; });
  return e.map(x => x / sum);
}
function quantiles(arr, ps) {
  const a = Float64Array.from(arr).sort();
  return ps.map(p => { const i = (a.length - 1) * p, lo = Math.floor(i); return a[lo] + (a[lo + 1] - a[lo] || 0) * (i - lo); });
}

// =====================================================================
Promise.all([
  d3.json("data/model.json"),
  d3.json("data/pwin_history.json").catch(() => null)   // optional: chart self-hides if absent
]).then(([model, pwin]) => { PWIN = pwin; initModel(model); }).catch(err =>
  d3.select("#app").append("p").style("color", "crimson")
    .text(tr("loadError") + err));

function initModel(model) {
  MODEL = model; UNIV = model.candidates; NAMES = UNIV.map(c => c.name);
  UNIV.forEach(c => { INFERRED[c.name] = !!c.runoff_inferred; });
  applyDefault();
  RW = model.forward.rw_week_sd; PE = model.forward.poll_error; INFL = model.runoff.infl;
  buildParams();
  update(true);
}
// The field is fixed: every "fixed" candidate (incl. Le Pen) plus both ens
// nominees (Attal + Philippe) always run, applying the model.both_centre
// offsets. No candidate can be dropped, so there is no vote redistribution.
function applyDefault() {
  SELECTED = new Set(fixedNames());
  const dc = defaultCentrist(); if (dc) SELECTED.add(dc);
  CENTRE().forEach(c => SELECTED.add(c.name));
}

const CENTRE = () => UNIV.filter(c => c.role === "centre");           // Attal, Philippe
const fixedNames = () => UNIV.filter(c => c.role === "fixed").map(c => c.name);
// the headline/default centrist (Philippe): the centre nominee in default_lineup
const defaultCentrist = () =>
  (MODEL.default_lineup || []).find(n => CENTRE().some(c => c.name === n))
  || (CENTRE()[0] && CENTRE()[0].name);

// ---- parameters panel: runoff-uncertainty knob ----
function buildParams() {
  const recompute = debounce(() => update(false), 130);
  const slider = (host, label, min, max, step, get, set) => {
    const row = host.append("div").attr("class", "posrow");
    row.append("span").attr("class", "posname wide").text(label);
    const val = row.append("span").attr("class", "posval").text(get());
    row.append("input").attr("type", "range").attr("min", min).attr("max", max).attr("step", step)
      .property("value", get())
      .on("input", function () { set(+this.value); val.text(this.value); recompute(); });
    return val;
  };

  const g = d3.select("#param-globals").html("");
  slider(g, tr("sliderRunoff"), 0, 2.5, 0.1, () => RUNOFF_MULT, v => RUNOFF_MULT = v);

  d3.selectAll(".params-reset").on("click", () => {
    RUNOFF_MULT = 1.0;
    buildParams(); update(false);
  });
}

function update(first) {
  const sel = NAMES.filter(n => SELECTED.has(n));
  if (sel.length < 2) {
    d3.select("#pick-warning").style("display", null);
    clearCharts();
    return;
  }
  d3.select("#pick-warning").style("display", "none");
  const view = computeView(sel);
  first ? render(view) : renderAll(view);
}
function clearCharts() {
  d3.select("#matchups").html("");
  ["#windots", "#fan", "#pwin", "#sim"].forEach(s => d3.select(s).select("svg").remove());
}

// =====================================================================
// Compute engine: reproduce 06_forecast.R for an arbitrary subset.
// =====================================================================
function computeView(sel) {
  seedReset();
  const beta = MODEL.latent.beta, Dt = MODEL.latent.n_draws;
  const lw = MODEL.forward.last_week, W = MODEL.forward.election_week;
  // per-draw calibration (integrate over calibration-parameter uncertainty)
  const rwOf = d => RW[d % RW.length], peOf = d => PE[d % PE.length];
  const inflOf = d => INFL[d % INFL.length] * RUNOFF_MULT;
  const L = sel.length;
  const meta = n => UNIV[NAMES.indexOf(n)];
  // per-draw runoff strengths: every candidate ships draws now -- own posterior
  // where we have head-to-head data, else a wide bloc-anchored fallback (flagged
  // runoff_inferred). Uncertainty propagates either way.
  const SDR = {}; UNIV.forEach(c => { SDR[c.name] = c.sdraws; });
  const strengthAt = (n, d) => { const a = SDR[n]; return a ? a[d % a.length] : 0; };
  // both-centrists mode: shift each ens nominee's latent by its measured both-world
  // offset (model.both_centre) so the shared centre isn't double-counted.
  const BC = MODEL.both_centre || {};
  const centreOff = (n, d) => (BOTH_CENTRE && BC[n]) ? BC[n][d % BC[n].length] : 0;

  // ---- field R = the selected line-up ----
  // The field is fixed (every selected candidate runs; none can be dropped), so
  // the softmax over the selection already gives the shares -- no redistribution.
  const R = sel.slice();
  const Ridx = R.map(n => NAMES.indexOf(n)), LR = R.length;

  // ---- trajectory: shared forward shock per (draw, field-cand) => smooth fan ----
  // first_week: a candidate only polled partway through (e.g. a late declaration)
  // enters the field at their first observed week. Before that they are excluded
  // from the week's softmax -- so the rest of the field keeps its pre-entry levels
  // -- and their own line is left null (broken) until they appear.
  const fwR = R.map(n => Math.max(1, meta(n).first_week || 1));
  const zf = Array.from({ length: Dt }, () => Float64Array.from({ length: LR }, randn));
  const traj = {}; sel.forEach(n => traj[n] = { p10: [], p50: [], p90: [] });
  for (let w = 1; w <= W; w++) {
    const inW = [];                       // field indices present by week w (all, once forecasting)
    for (let i = 0; i < LR; i++) if (w > lw || fwR[i] <= w) inW.push(i);
    const col = sel.map(() => null);
    inW.forEach(i => col[i] = new Float64Array(Dt));
    for (let d = 0; d < Dt; d++) {
      const latR = new Array(inW.length);
      for (let j = 0; j < inW.length; j++) {
        const i = inW[j], c = Ridx[i], off = centreOff(R[i], d);
        latR[j] = (w <= lw ? beta[d][c][w - 1] : beta[d][c][lw - 1] + rwOf(d) * Math.sqrt(w - lw) * zf[d][i]) + off;
      }
      const sh = softmax(latR);
      for (let j = 0; j < inW.length; j++) col[inW[j]][d] = sh[j] * 100;
    }
    for (let s = 0; s < L; s++) {
      if (col[s] === null) { traj[sel[s]].p10.push(null); traj[sel[s]].p50.push(null); traj[sel[s]].p90.push(null); continue; }
      const q = quantiles(col[s], [.1, .5, .9]);
      traj[sel[s]].p10.push(r2(q[0])); traj[sel[s]].p50.push(r2(q[1])); traj[sel[s]].p90.push(r2(q[2]));
    }
  }

  // ---- election day: latent drift to W + poll-error term ----
  // Each simulation samples a discrete winner so we can show individual outcomes.
  const REPS = 4, nE = Dt * REPS;
  const sims = new Array(nE);
  const pRunoff = new Float64Array(L), pWin = new Float64Array(L);
  const perCand = sel.map(() => new Float64Array(nE));
  const pairCount = {};
  let e = 0;
  for (let d = 0; d < Dt; d++) {
    for (let rep = 0; rep < REPS; rep++) {
      const latR = new Array(LR);
      for (let i = 0; i < LR; i++)
        latR[i] = beta[d][Ridx[i]][lw - 1] + rwOf(d) * Math.sqrt(W - lw) * randn() + peOf(d) * randn() + centreOff(R[i], d);
      const sh = softmax(latR);
      for (let s = 0; s < L; s++) perCand[s][e] = sh[s] * 100;
      let i1 = 0, i2 = 1; if (sh[i2] > sh[i1]) { i1 = 1; i2 = 0; }
      for (let i = 2; i < L; i++) { if (sh[i] > sh[i1]) { i2 = i1; i1 = i; } else if (sh[i] > sh[i2]) i2 = i; }
      pRunoff[i1]++; pRunoff[i2]++;
      const A = sel[i1], B = sel[i2];
      // pA is this simulation's runoff share for A (Bradley-Terry + horizon
      // noise); the winner is simply whoever clears 50%, so a dot's position and
      // its colour always agree.
      const pA = 1 / (1 + Math.exp(-((strengthAt(A, d) - strengthAt(B, d)) + inflOf(d) * randn())));
      const win = pA > 0.5 ? i1 : i2;
      pWin[win] += 1;
      sims[e] = { s: Array.from(sh, v => r2(v * 100)), a: A, b: B, pa: r3(pA), w: sel[win] };
      const key = [A, B].sort().join(" || "); pairCount[key] = (pairCount[key] || 0) + 1;
      e++;
    }
  }

  const rows = sel.map((n, i) => {
    const q = quantiles(perCand[i], [.1, .9]);
    let s = 0; for (let k = 0; k < nE; k++) s += perCand[i][k];
    return { candidate: n, mean_share: r2(s / nE), share_lo: r2(q[0]), share_hi: r2(q[1]),
             p_runoff: r3(pRunoff[i] / nE), p_win: r3(pWin[i] / nE) };
  }).sort((a, b) => b.mean_share - a.mean_share);

  // ---- sim draws (sample up to 1000 election draws) ----
  const nSim = Math.min(1000, nE), step = nE / nSim, draws = [];
  for (let k = 0; k < nSim; k++) draws.push(sims[Math.floor(k * step)].s);

  // ---- poll dots: every candidate's actual reported share, exactly as
  // published (no renormalisation), independent of the selected line-up. The
  // selection drives only the predicted lines; the data dots always show what
  // pollsters found -- so a Bardella-nominee poll shows Bardella, nothing is
  // inflated by dropping the RN, and the dots match the source tables. The
  // legend and lines stay limited to the selection.
  const polls = MODEL.round1.polls.map(p => ({
    date: p.date, pollster: p.pollster, n: p.n,
    scores: p.scores.map(s => ({ name: s.name, pct: s.pct }))
  }));

  const cands = rows.map(r => { const m = meta(r.candidate); return { name: r.candidate, party: m.party, color: m.color }; });
  return {
    updated: MODEL.updated, election_date_r1: MODEL.election_date_r1,
    lineup_note: `${L} candidates in this scenario.`,
    candidates: cands, sims,
    round1: { dates: MODEL.weeks.dates, trajectory: traj, draw_candidates: sel, draws,
              polls, last_poll_date: MODEL.weeks.dates[lw - 1] },
    p_runoff: Object.fromEntries(rows.map(r => [r.candidate, r.p_runoff])),
    p_win: Object.fromEntries(rows.map(r => [r.candidate, r.p_win])),
    summary: rows
  };
}

// =====================================================================
// Rendering (charts unchanged; fed by the computed view)
// =====================================================================
function prep(data) {
  COLOR = {}; STATS = {}; DATA = data;
  MODEL.candidates.forEach(c => { COLOR[c.name] = c.color; });  // all candidates -> dots for any polled name
  data.candidates.forEach(c => { COLOR[c.name] = c.color; });   // selected (legend/lines)
  (data.summary || []).forEach(s => { STATS[s.candidate] = s; });
  d3.select("#updated").text(tr("updatedPrefix") + data.updated + tr("updatedSuffix"));
  d3.selectAll(".lineup-note").text(LANG === "fr" ? tr("lineupNote") : (data.lineup_note || tr("lineupNote")));
}
function render(data) {                 // first load: scroll-triggered animation
  prep(data);
  wire("#windots", () => winDots(DATA));
  wire("#fan", () => fanChart(DATA));
  wire("#pwin", () => pwinChart());
  wire("#sim", () => simDots(DATA));
  wire("#matchups", () => matchups(DATA));
}
function renderAll(data) {               // recompute: redraw all now
  prep(data);
  clearCharts();
  winDots(DATA); fanChart(DATA); pwinChart(); simDots(DATA); matchups(DATA);
}
let lastW = window.innerWidth;
window.addEventListener("resize", debounce(() => {
  // only reflow on WIDTH change — ignore height-only resizes (e.g. the mobile
  // address bar showing/hiding while scrolling). Charts self-clear, so no dupes.
  if (!DATA || window.innerWidth === lastW) return;
  lastW = window.innerWidth;
  winDots(DATA, false); fanChart(DATA, false); pwinChart(false); simDots(DATA, false); matchups(DATA, false);
}, 200));
function inView(node, cb) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.disconnect(); cb(); } }),
    { threshold: 0.18, rootMargin: "0px 0px -8% 0px" });
  io.observe(node);
}
function wire(sel, draw) { inView(document.querySelector(sel).closest(".panel"), draw); }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

function candStats(name) {
  const s = STATS[name] || {};
  return `<div class="tt-row">${tr("winPresidency")}<b>${fmtPct(s.p_win)}</b></div>` +
    `<div class="tt-row">${tr("reachRunoff")}<b>${fmtPct(s.p_runoff)}</b></div>` +
    `<div class="tt-row">${tr("firstRound")}<b>${s.mean_share != null ? s.mean_share.toFixed(1) + "%" : "—"}</b></div>` +
    (s.share_lo != null ? `<div class="tt-row tt-sub">${tr("range80")}<b>${s.share_lo.toFixed(1)}–${s.share_hi.toFixed(1)}%</b></div>` : "");
}

/* ---- 1. who wins — one dot per simulation the candidate won ---- */
function winDots(data, animate = true) {
  const sims = data.sims, nS = sims.length;
  const cnt = {}; data.round1.draw_candidates.forEach(n => cnt[n] = 0);
  sims.forEach(s => cnt[s.w]++);
  const rows = Object.keys(cnt).map(n => ({ name: n, count: cnt[n], p: cnt[n] / nS }))
    .filter(r => r.count > 0).sort((a, b) => b.count - a.count);

  const el = document.getElementById("windots");
  const Wd = el.clientWidth || 860, rowH = 30, m = { top: 10, right: 54, bottom: 10, left: 168 };
  const H = m.top + m.bottom + rows.length * rowH;
  const x0 = m.left + 10, maxW = Wd - m.right - x0;
  d3.select("#windots").selectAll("svg").remove();      // idempotent: never duplicate
  const svg = d3.select("#windots").append("svg").attr("width", Wd).attr("height", H);
  const per = 1100 / Math.max(nS, 1);     // dots pop in, in simulation order
  let winHi = null;
  const resetWinDot = () => { if (winHi) { d3.select(winHi).attr("r", 2).attr("opacity", 0.5).attr("stroke", null); winHi = null; } };

  rows.forEach((r, i) => {
    const cy = m.top + i * rowH + rowH / 2, col = COLOR[r.name] || "#888";
    const w = Math.max(r.p * maxW, 3);
    svg.append("text").attr("x", m.left - 10).attr("y", cy + 4).attr("text-anchor", "end")
      .attr("font-size", 12.5).attr("font-weight", 600).text(r.name);
    const cols = data.round1.draw_candidates;
    const mine = [];
    sims.forEach((s, gi) => { if (s.w === r.name) mine.push({ s, gi }); });
    const jy = () => cy + (Math.random() - 0.5) * (rowH - 8);
    const jx = () => x0 + Math.random() * w;
    const dots = svg.append("g").selectAll("circle").data(mine).join("circle")
      .attr("class", "windot").attr("cy", jy).attr("cx", jx).attr("fill", col)
      .attr("r", animate ? 0 : 2).attr("opacity", animate ? 0 : 0.5)
      .on("mouseenter", function (ev, o) {
        resetWinDot(); winHi = this;
        d3.select(this).attr("r", 4).attr("opacity", 1).attr("stroke", "#fff").attr("stroke-width", 0.8);
        showTip(winHtml(o.s, cols)); moveTip(ev);
      }).on("mousemove", moveTip).on("mouseleave", function () { resetWinDot(); hideTip(); });
    if (animate) dots.transition().delay(o => o.gi * per).duration(120).attr("r", 2).attr("opacity", 0.5);
    svg.append("text").attr("x", Wd - m.right + 8).attr("y", cy + 4).attr("font-size", 12.5)
      .attr("font-weight", 700).attr("fill", "#333").text(Math.round(r.p * 100) + "%");
  });
}
function winHtml(s, cols) {
  const sw = n => `<span class="tt-sw" style="background:${COLOR[n] || "#888"}"></span>`;
  const inf = n => INFERRED[n] ? `<span class="tt-inf" title="${tr("infTitle")}">*</span>` : "";
  const other = s.w === s.a ? s.b : s.a;
  const pW = Math.round((s.w === s.a ? s.pa : 1 - s.pa) * 100);
  const note = (INFERRED[s.a] || INFERRED[s.b])
    ? `<div class="tt-note">${tr("infNote")}</div>` : "";
  const runoff =
    `<div class="tt-line">${sw(s.a)} ${s.a}${inf(s.a)} <span class="tt-vs">${tr("vs")}</span> ${sw(s.b)} ${s.b}${inf(s.b)}</div>` +
    `<div class="tt-win">&rarr; ${sw(s.w)} <b>${s.w}</b> ${tr("wins")}</div>` +
    `<div class="tt-odds">${tr("runoffLabel")}: ${s.w} ${pW}% &middot; ${other} ${100 - pW}%</div>` + note;
  const r1 = cols.map((n, j) => ({ n, v: s.s[j] })).sort((a, b) => b.v - a.v).map((o, rank) =>
    `<div class="tt-row${o.n === s.w ? " tt-hi" : ""}">${sw(o.n)}${o.n}` +
    `${rank < 2 ? ` <span class="tt-run">${tr("runoffLabel")}</span>` : ""}<b>${o.v.toFixed(1)}%</b></div>`).join("");
  return `<div class="tt-h">${tr("oneSimElection")}</div>` +
    `<div class="tt-sec">${tr("runoffResult")}</div>${runoff}<div class="tt-sec">${tr("firstRound")}</div>${r1}`;
}

/* ---- 2. trajectory fan chart + poll dots + crosshair ---- */
// --- poll adjustment --------------------------------------------------
// A poll's reported shares are conditional on the line-up it tested, which is
// usually not the selected scenario (e.g. it tested Philippe alone, not both
// centrists). Plotting raw shares against the scenario trajectory is apples-to-
// oranges and produces a systematic gap. Instead we re-express each poll in the
// selected line-up R: take the poll's deviation from the model on its OWN
// line-up, fill any scenario candidate the poll didn't test from the model, and
// renormalise over R. Dots then scatter around the line (cf. FiveThirtyEight /
// Economist "adjusted polls"). The raw share stays in the hover tooltip.
function meanBetaTable() {
  if (MODEL._mb) return MODEL._mb;
  const beta = MODEL.latent.beta, Dt = beta.length, C = beta[0].length, Wn = beta[0][0].length;
  const mb = Array.from({ length: C }, () => new Float64Array(Wn));
  for (let c = 0; c < C; c++) for (let w = 0; w < Wn; w++) {
    let s = 0; for (let d = 0; d < Dt; d++) s += beta[d][c][w];
    mb[c][w] = s / Dt;
  }
  return (MODEL._mb = mb);
}
function pollWeekIdx(date) {
  const ds = MODEL.weeks.dates, lw = MODEL.forward.last_week;
  let w = 0; for (let i = 0; i < ds.length; i++) { if (ds[i] <= date) w = i; else break; }
  return Math.min(w, lw - 1);
}
// returns { name: adjustedPct } for the modelled candidates the poll tested
// that are part of the selected line-up R
function adjustPollToLineup(poll, R) {
  const mb = meanBetaTable(), wi = pollWeekIdx(poll.date);
  const meta = n => UNIV[NAMES.indexOf(n)];
  const centreMean = n => (BOTH_CENTRE && MODEL.both_centre && MODEL.both_centre[n])
    ? d3.mean(MODEL.both_centre[n]) : 0;
  const S = poll.scores.filter(s => NAMES.indexOf(s.name) >= 0 && s.pct != null);
  if (!S.length) return {};
  const sumS = d3.sum(S, s => Math.max(s.pct, 1e-4));
  const phat = softmax(S.map(s => mb[NAMES.indexOf(s.name)][wi]));   // model fit on the poll's own line-up
  const res = {};                                                    // per-candidate residual (log scale)
  S.forEach((s, k) => { res[s.name] = Math.log(Math.max(s.pct, 1e-4) / sumS) - Math.log(phat[k]); });
  const Rw = R.filter(n => (meta(n).first_week || 1) <= wi + 1);     // scenario field at this week (same gating as the line)
  const sh = softmax(Rw.map(n => mb[NAMES.indexOf(n)][wi] + centreMean(n) + (res[n] || 0)));
  const out = {};
  Rw.forEach((n, k) => { if (n in res) out[n] = sh[k] * 100; });
  return out;
}

function fanChart(data, animate = true) {
  const el = document.getElementById("fan");
  const W = el.clientWidth || 860, H = 380;
  const m = { top: 16, right: 88, bottom: 26, left: 34 };   // right margin holds the end labels (longest: "Dupont-Aignan")
  const parse = d3.timeParse("%Y-%m-%d");
  const dates = data.round1.dates.map(parse);
  const elec = parse(data.election_date_r1);
  const gen = parse(data.updated);
  const names = data.candidates.map(c => c.name);

  const x = d3.scaleTime().domain(d3.extent(dates.concat([elec]))).range([m.left, W - m.right]);
  // adjust each poll onto the selected line-up so dots are comparable to the line
  const adjAll = (data.round1.polls || []).map(p => adjustPollToLineup(p, names));
  let ymax = 0; names.forEach(n => ymax = Math.max(ymax, d3.max(data.round1.trajectory[n].p90)));
  adjAll.forEach(a => { for (const n in a) if (n in COLOR) ymax = Math.max(ymax, a[n]); });
  const y = d3.scaleLinear().domain([0, Math.ceil(ymax / 5) * 5 + 2]).range([H - m.bottom, m.top]);

  d3.select("#fan").selectAll("svg").remove();          // idempotent: never duplicate
  const svg = d3.select("#fan").append("svg").attr("width", W).attr("height", H);
  const gx = Math.max(m.left, Math.min(W - m.right, x(gen)));
  svg.append("rect").attr("x", gx).attr("y", m.top).attr("width", (W - m.right) - gx)
    .attr("height", H - m.bottom - m.top).attr("fill", "#3b5bdb").attr("opacity", 0.05);
  svg.append("text").attr("x", gx - 5).attr("y", m.top - 4).attr("text-anchor", "end")
    .attr("font-size", 10).attr("fill", "#aaa").text(tr("axisPolls"));
  svg.append("text").attr("x", gx + 5).attr("y", m.top - 4).attr("font-size", 10).attr("fill", "#8a97c9").text(tr("axisForecast"));

  insetAxisEdgeLabels(svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).ticks(6).tickFormat(d3.timeFormat("%b %Y"))));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.left},0)`)
    .call(d3.axisLeft(y).ticks(6).tickFormat(d => d + "%"));
  y.ticks(6).forEach(t => svg.append("line").attr("class", "gridline")
    .attr("x1", m.left).attr("x2", W - m.right).attr("y1", y(t)).attr("y2", y(t)));
  svg.append("line").attr("x1", gx).attr("x2", gx).attr("y1", m.top).attr("y2", H - m.bottom)
    .attr("stroke", "#8a97c9").attr("stroke-width", 1);
  svg.append("line").attr("class", "elec-line").attr("x1", x(elec)).attr("x2", x(elec)).attr("y1", m.top).attr("y2", H - m.bottom);
  svg.append("text").attr("x", x(elec)).attr("y", m.top - 4).attr("text-anchor", "middle").attr("font-size", 10).attr("fill", "#999").text(tr("axisElection"));

  const area = d3.area().defined(d => d[0] != null).x((_, i) => x(dates[i])).y0(d => y(d[0])).y1(d => y(d[1])).curve(d3.curveMonotoneX);
  const line = d3.line().defined(d => d != null).x((_, i) => x(dates[i])).y(d => y(d)).curve(d3.curveMonotoneX);
  // small/noisy candidates keep their line + legend entry but drop the right-side
  // end label, which otherwise clutters the low cluster
  const NO_LABEL = new Set(["Marine Tondelier", "Fabien Roussel", "Nicolas Dupont-Aignan", "Nathalie Arthaud"]);
  const labels = [];
  names.forEach((n, k) => {
    const tr = data.round1.trajectory[n], col = COLOR[n] || "#888";
    const band = tr.p10.map((lo, i) => [lo, tr.p90[i]]);
    const ribbon = svg.append("path").datum(band).attr("fill", col).attr("opacity", animate ? 0 : 0.1).attr("d", area).style("pointer-events", "none");
    const path = svg.append("path").datum(tr.p50).attr("fill", "none").attr("stroke", col).attr("stroke-width", 1.8).attr("d", line).style("pointer-events", "none");
    let li = tr.p50.length - 1; while (li > 0 && tr.p50[li] == null) li--;
    if (tr.p50[li] != null && !NO_LABEL.has(n)) labels.push({ col, x: x(dates[li]) + 4, y: y(tr.p50[li]) + 3, txt: shortName(n) });
    if (animate) {
      const Ln = path.node().getTotalLength();
      path.attr("stroke-dasharray", `${Ln} ${Ln}`).attr("stroke-dashoffset", Ln).transition().delay(200).duration(1400).ease(d3.easeCubicInOut).attr("stroke-dashoffset", 0);
      ribbon.transition().delay(200 + k * 30).duration(900).attr("opacity", 0.1);
    }
  });
  decollideUp(labels, H - m.bottom - 1);   // keep the bottom-most label just clear of the x-axis
  labels.forEach(d => {
    const t = svg.append("text").attr("x", d.x).attr("y", d.y).attr("font-size", 10)
      .attr("fill", d.col).attr("opacity", animate ? 0 : 1).style("pointer-events", "none").text(d.txt);
    if (animate) t.transition().delay(1500).duration(500).attr("opacity", 1);
  });

  const focus = svg.append("g").style("display", "none");
  focus.append("line").attr("class", "crosshair").attr("y1", m.top).attr("y2", H - m.bottom);
  const fdots = names.map(n => focus.append("circle").attr("r", 3).attr("fill", COLOR[n] || "#888").attr("stroke", "#fff").attr("stroke-width", 1));
  const bisect = d3.bisector(d => d).left;
  svg.append("rect").attr("x", m.left).attr("y", m.top).attr("width", W - m.right - m.left).attr("height", H - m.bottom - m.top)
    .attr("fill", "transparent")
    .on("mouseenter", () => focus.style("display", null))
    .on("mouseleave", () => { focus.style("display", "none"); hideTip(); })
    .on("mousemove", function (ev) {
      const px = d3.pointer(ev, svg.node())[0];
      let i = bisect(dates, x.invert(px));
      i = i <= 0 ? 0 : i >= dates.length ? dates.length - 1 : (x.invert(px) - dates[i - 1] < dates[i] - x.invert(px) ? i - 1 : i);
      const sx = x(dates[i]);
      focus.select("line.crosshair").attr("x1", sx).attr("x2", sx);
      names.forEach((n, k) => { const v = data.round1.trajectory[n].p50[i];
        fdots[k].style("display", v == null ? "none" : null).attr("cx", sx).attr("cy", v == null ? 0 : y(v)); });
      const rows = names.map(n => ({ n, v: data.round1.trajectory[n].p50[i] })).filter(o => o.v != null).sort((a, b) => b.v - a.v)
        .map(o => `<div class="tt-row"><span class="tt-sw" style="background:${COLOR[o.n]}"></span>${o.n}<b>${o.v.toFixed(1)}%</b></div>`).join("");
      const kind = dates[i] > gen ? tr("kindForecast") : tr("kindEstimate");
      showTip(`<div class="tt-h">${fmtDate(data.round1.dates[i])} <span class="tt-sub">· ${tr("predicted")} (${kind})</span></div>${rows}`);
      moveTip(ev);
    });

  const dotG = svg.append("g");
  (data.round1.polls || []).forEach((poll, pi) => {
    const px = x(parse(poll.date));
    const adj = adjAll[pi];
    poll.scores.forEach(s => {
      if (!(s.name in COLOR)) return;
      if (!(s.name in adj)) return;         // only candidates that are in the selected line-up
      dotG.append("circle").attr("class", "dot").attr("cx", px).attr("cy", y(adj[s.name]))
        .attr("r", animate ? 0 : 2.6).attr("fill", COLOR[s.name]).attr("opacity", 0.55)
        .on("mouseenter", function (ev) {
          focus.style("display", "none");
          d3.select(this).attr("r", 4.5).attr("opacity", 1).attr("stroke", "#fff").attr("stroke-width", 0.9).raise();
          showTip(pollHtml(poll, s.name)); moveTip(ev);
        })
        .on("mousemove", moveTip)
        .on("mouseleave", function () {
          d3.select(this).attr("r", 2.6).attr("opacity", 0.55).attr("stroke", null); hideTip();
        });
    });
  });
  if (animate) dotG.selectAll("circle").transition().delay(1600).duration(500).attr("r", 2.6);

  const leg = d3.select("#fan-legend").html("");
  names.forEach(n => { const it = leg.append("span").attr("class", "item");
    it.append("span").attr("class", "swatch").style("background", COLOR[n]); it.append("span").text(n); });
}
function pollHtml(poll, highlight) {
  const rows = poll.scores.slice().sort((a, b) => b.pct - a.pct).map(s =>
    `<div class="tt-row${s.name === highlight ? " tt-hi" : ""}"><span class="tt-sw" style="background:${COLOR[s.name] || "#888"}"></span>${s.name}<b>${s.pct}%</b></div>`).join("");
  return `<div class="tt-h">${fmtDate(poll.date)} <span class="tt-sub">· ${poll.pollster}${poll.n ? " · n=" + poll.n : ""}</span></div>${rows}`;
}

/* ---- 2b. P(win) over time (precomputed replay; switches on the centre toggle) ---- */
function pwinChart(animate = true) {
  const host = document.getElementById("pwin");
  if (!host) return;
  const panel = host.closest(".panel");
  d3.select("#pwin").selectAll("svg").remove();
  // precomputed history is optional: hide the whole panel if it is missing
  if (!PWIN || !PWIN.scenarios) { if (panel) panel.style.display = "none"; return; }
  if (panel) panel.style.display = "";
  const sc = PWIN.scenarios["both"];
  if (!sc) return;

  const parse = d3.timeParse("%Y-%m-%d");
  const keepIdx = sc.dates.map((_, i) => i).filter(i => sc.dates[i] >= PWIN_SINCE);
  const dates = keepIdx.map(i => parse(sc.dates[i]));
  // S[name] = that candidate's P(win)% series aligned to `dates` (null where absent)
  const S = {};
  PWIN.candidates.forEach(n => { S[n] = keepIdx.map(i => {
    const v = sc.pwin[n] ? sc.pwin[n][i] : null; return v == null ? null : v * 100; }); });
  const cands = PWIN.candidates.filter(n => S[n].some(v => v != null));

  const W = host.clientWidth || 860, H = 320;
  const m = { top: 16, right: 70, bottom: 26, left: 34 };
  // x runs all the way to election day; the lines themselves stop at the last poll date
  const elec = d3.timeParse("%Y-%m-%d")(MODEL.election_date_r1);
  const x = d3.scaleTime().domain([dates[0], elec]).range([m.left, W - m.right]);
  const y = d3.scaleLinear().domain([0, 100]).range([H - m.bottom, m.top]);   // fixed 0–100%

  const svg = d3.select("#pwin").append("svg").attr("width", W).attr("height", H);
  insetAxisEdgeLabels(svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.bottom})`)
    .call(d3.axisBottom(x).ticks(6).tickFormat(d3.timeFormat("%-d %b %Y"))));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.left},0)`)
    .call(d3.axisLeft(y).ticks(6).tickFormat(d => d + "%"));
  y.ticks(6).forEach(t => svg.append("line").attr("class", "gridline")
    .attr("x1", m.left).attr("x2", W - m.right).attr("y1", y(t)).attr("y2", y(t)));
  svg.append("line").attr("class", "elec-line").attr("x1", x(elec)).attr("x2", x(elec)).attr("y1", m.top).attr("y2", H - m.bottom);
  svg.append("text").attr("x", x(elec)).attr("y", m.top - 4).attr("text-anchor", "end").attr("font-size", 10).attr("fill", "#999").text(tr("axisElection"));

  // these keep their line + legend entry but drop the right-side end label
  const NO_LABEL = new Set(["Gabriel Attal", "Bruno Retailleau"]);
  const line = d3.line().defined(d => d != null).x((_, i) => x(dates[i])).y(d => y(d)).curve(d3.curveMonotoneX);
  const labels = [];                      // collect end labels, then de-collide vertically
  cands.forEach(n => {
    const col = colorOf(n);
    const path = svg.append("path").datum(S[n]).attr("fill", "none").attr("stroke", col)
      .attr("stroke-width", 1.8).attr("d", line).style("pointer-events", "none");
    let li = -1; for (let i = S[n].length - 1; i >= 0; i--) if (S[n][i] != null) { li = i; break; }
    if (li >= 0 && !NO_LABEL.has(n)) labels.push({ n, col, x: x(dates[li]) + 4, y: y(S[n][li]) + 3, txt: `${shortName(n)} ${Math.round(S[n][li])}%` });
    if (animate) { const Ln = path.node().getTotalLength();
      path.attr("stroke-dasharray", `${Ln} ${Ln}`).attr("stroke-dashoffset", Ln)
        .transition().delay(150).duration(1300).ease(d3.easeCubicInOut).attr("stroke-dashoffset", 0); }
  });
  decollideUp(labels, H - m.bottom - 1);   // spread the cluster, bottom-most just clear of the x-axis
  labels.forEach(d => {
    const t = svg.append("text").attr("x", d.x).attr("y", d.y).attr("font-size", 10)
      .attr("fill", d.col).style("pointer-events", "none").text(d.txt).attr("opacity", animate ? 0 : 1);
    if (animate) t.transition().delay(1400).duration(500).attr("opacity", 1);
  });
  const leg = d3.select("#pwin-legend").html("");
  cands.forEach(n => { const it = leg.append("span").attr("class", "item");
    it.append("span").attr("class", "swatch").style("background", colorOf(n)); it.append("span").text(n); });

  const focus = svg.append("g").style("display", "none");
  focus.append("line").attr("class", "crosshair").attr("y1", m.top).attr("y2", H - m.bottom);
  const fdots = cands.map(n => focus.append("circle").attr("r", 3).attr("fill", colorOf(n)).attr("stroke", "#fff").attr("stroke-width", 1));
  const bisect = d3.bisector(d => d).left;
  svg.append("rect").attr("x", m.left).attr("y", m.top).attr("width", W - m.right - m.left).attr("height", H - m.bottom - m.top)
    .attr("fill", "transparent")
    .on("mouseenter", () => focus.style("display", null))
    .on("mouseleave", () => { focus.style("display", "none"); hideTip(); })
    .on("mousemove", function (ev) {
      const px = d3.pointer(ev, svg.node())[0];
      let i = bisect(dates, x.invert(px));
      i = i <= 0 ? 0 : i >= dates.length ? dates.length - 1 : (x.invert(px) - dates[i - 1] < dates[i] - x.invert(px) ? i - 1 : i);
      const sx = x(dates[i]);
      focus.select("line.crosshair").attr("x1", sx).attr("x2", sx);
      cands.forEach((n, k) => { const v = S[n][i];
        fdots[k].style("display", v == null ? "none" : null).attr("cx", sx).attr("cy", v == null ? 0 : y(v)); });
      const rows = cands.map(n => ({ n, v: S[n][i] })).filter(o => o.v != null).sort((a, b) => b.v - a.v)
        .map(o => `<div class="tt-row"><span class="tt-sw" style="background:${colorOf(o.n)}"></span>${o.n}<b>${o.v.toFixed(0)}%</b></div>`).join("");
      showTip(`<div class="tt-h">${fmtDate(sc.dates[keepIdx[i]])} <span class="tt-sub">· ${tr("pwinLabel")}</span></div>${rows}`);
      moveTip(ev);
    });
}

/* ---- 3. 1,000 simulated elections (each dot hoverable = one draw) ---- */
function simDots(data, animate = true) {
  const cols = data.round1.draw_candidates, draws = data.round1.draws;
  const means = cols.map((n, j) => ({ name: n, mean: d3.mean(draws, r => r[j]), j })).sort((a, b) => b.mean - a.mean);
  const el = document.getElementById("sim");
  const W = el.clientWidth || 860, rowH = 40, m = { top: 8, right: 16, bottom: 26, left: 168 };
  const H = m.top + m.bottom + means.length * rowH;
  const x = d3.scaleLinear().domain([0, Math.ceil(d3.max(draws.flat()) / 5) * 5]).range([m.left, W - m.right]);
  d3.select("#sim").selectAll("svg").remove();          // idempotent: never duplicate
  const svg = d3.select("#sim").append("svg").attr("width", W).attr("height", H);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(6).tickFormat(d => d + "%"));
  x.ticks(6).forEach(t => svg.append("line").attr("class", "gridline").attr("x1", x(t)).attr("x2", x(t)).attr("y1", m.top).attr("y2", H - m.bottom));

  const bound = draws.map((d, k) => ({ d, k }));
  const per = 1100 / Math.max(draws.length, 1);   // dots pop in, in draw order
  let hiK = null;
  const unhi = () => { if (hiK !== null) { svg.selectAll(`circle.simdot[data-k='${hiK}']`).attr("r", 3).attr("opacity", 0.32).attr("stroke", null); hiK = null; } };

  means.forEach((mn, i) => {
    const cy = m.top + i * rowH + rowH / 2, col = COLOR[mn.name] || "#888";
    svg.append("text").attr("x", m.left - 10).attr("y", cy + 4).attr("text-anchor", "end").attr("font-size", 12.5).attr("font-weight", 600).text(mn.name);
    // row strip (behind dots): hover the gaps for this candidate's summary stats
    svg.append("rect").attr("x", m.left).attr("y", cy - rowH / 2).attr("width", W - m.right - m.left).attr("height", rowH).attr("fill", "transparent")
      .on("mouseenter", () => showTip(`<div class="tt-h">${mn.name}</div>${candStats(mn.name)}`)).on("mousemove", moveTip).on("mouseleave", hideTip);
    const jit = () => (Math.random() - 0.5) * (rowH - 10);
    const dots = svg.append("g").selectAll("circle").data(bound).join("circle")
      .attr("class", "simdot").attr("data-k", o => o.k)
      .attr("cy", () => cy + jit()).attr("fill", col).attr("cx", o => x(o.d[mn.j]))
      .attr("r", animate ? 0 : 3).attr("opacity", animate ? 0 : 0.32)
      .on("mouseenter", function (ev, o) {
        unhi(); hiK = o.k;
        svg.selectAll(`circle.simdot[data-k='${o.k}']`).attr("r", 5).attr("opacity", 1).attr("stroke", "#fff").attr("stroke-width", 0.7);
        showTip(simHtml(o.d, cols, mn.name)); moveTip(ev);
      }).on("mousemove", moveTip).on("mouseleave", function () { unhi(); hideTip(); });
    if (animate) dots.transition().delay(o => o.k * per).duration(120).attr("r", 3).attr("opacity", 0.32);
    const mk = svg.append("line").attr("x1", x(mn.mean)).attr("x2", x(mn.mean)).attr("y1", cy).attr("y2", cy)
      .attr("stroke", "#222").attr("stroke-width", 1.4).style("pointer-events", "none");
    (animate ? mk.transition().delay(i * 70 + 300).duration(500) : mk).attr("y1", cy - rowH / 2 + 3).attr("y2", cy + rowH / 2 - 3);
  });
}
function simHtml(draw, cols, hiName) {
  const rows = cols.map((n, j) => ({ n, v: draw[j] })).sort((a, b) => b.v - a.v);
  const body = rows.map((o, rank) =>
    `<div class="tt-row${o.n === hiName ? " tt-hi" : ""}"><span class="tt-sw" style="background:${COLOR[o.n] || "#888"}"></span>${o.n}` +
    `${rank < 2 ? ` <span class="tt-run">${tr("runoffLabel")}</span>` : ""}<b>${o.v.toFixed(1)}%</b></div>`).join("");
  return `<div class="tt-h">${tr("oneSimElection")}</div>${body}`;
}

/* ---- 4. runoff match-ups: one dot per simulated runoff ---- */
function matchups(data, animate = true) {
  const box = d3.select("#matchups").html("");
  const isRN = n => (UNIV[NAMES.indexOf(n)] || {}).party === "RN";
  const nTot = data.sims.length;
  const groups = {};
  data.sims.forEach(s => { const k = [s.a, s.b].sort().join(" || "); (groups[k] = groups[k] || []).push(s); });
  const pairs = Object.entries(groups).map(([key, ss]) => {
    let [x, y] = key.split(" || "), a = x, b = y;
    if (isRN(x) && !isRN(y)) { a = y; b = x; }          // RN candidate on the right
    const dots = ss.map(s => {
      const bShare = (s.a === b ? s.pa : 1 - s.pa) * 100;
      return { x: bShare, s, bWins: bShare > 50 };
    });
    return { a, b, dots, count: ss.length, bFrac: d3.mean(dots, d => d.bWins ? 1 : 0) };
  }).filter(p => p.count >= Math.max(5, nTot * 0.01)).sort((A, B) => B.count - A.count).slice(0, 5);

  const sw = n => `<span class="tt-sw" style="background:${COLOR[n] || "#888"}"></span>`;
  const inf = n => INFERRED[n] ? `<span class="tt-inf" title="${tr("infTitle")}">*</span>` : "";
  const last = shortName;
  const Wm = document.getElementById("matchups").clientWidth || 700;
  const H = 60, m = { l: 8, r: 8, t: 6, b: 16 };
  const x = d3.scaleLinear().domain([30, 70]).range([m.l, Wm - m.r]);

  pairs.forEach(mu => {
    const c = box.append("div").attr("class", "matchup");
    const head = c.append("div").attr("class", "mu-head");
    head.append("span").html(`${sw(mu.a)} ${mu.a}${inf(mu.a)}`);
    head.append("span").attr("class", "freq").text(`${Math.round(100 * mu.count / nTot)}% ${tr("ofSimulations")}`);
    head.append("span").html(`${mu.b}${inf(mu.b)} ${sw(mu.b)}`);

    const svg = c.append("svg").attr("width", Wm).attr("height", H);
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`)
      .call(d3.axisBottom(x).tickValues([30, 40, 50, 60, 70]).tickFormat(d => d + "%").tickSize(3));
    svg.append("line").attr("x1", x(50)).attr("x2", x(50)).attr("y1", m.t).attr("y2", H - m.b)
      .attr("stroke", "#bbb").attr("stroke-dasharray", "3 2");
    const cy = (m.t + H - m.b) / 2, jit = () => (Math.random() - 0.5) * (H - m.b - m.t - 4);
    const per = 900 / Math.max(mu.dots.length, 1);
    let hi = null;
    const reset = () => { if (hi) { d3.select(hi).attr("r", 4).attr("opacity", 0.5).attr("stroke", null); hi = null; } };
    svg.append("g").selectAll("circle").data(mu.dots).join("circle")
      .attr("class", "mudot").attr("cx", d => x(Math.max(30, Math.min(70, d.x)))).attr("cy", () => cy + jit())
      .attr("fill", d => d.bWins ? COLOR[mu.b] : COLOR[mu.a])
      .attr("r", animate ? 0 : 4).attr("opacity", animate ? 0 : 0.5)
      .on("mouseenter", function (ev, d) {
        reset(); hi = this;
        d3.select(this).attr("r", 7).attr("opacity", 1).attr("stroke", "#fff").attr("stroke-width", 0.8);
        const winner = d.bWins ? mu.b : mu.a, ws = Math.round(Math.max(d.x, 100 - d.x));
        showTip(`<div class="tt-h">${tr("oneSimRunoff")}</div>` +
          `<div class="tt-line">${sw(mu.a)} ${mu.a} <span class="tt-vs">${tr("vs")}</span> ${sw(mu.b)} ${mu.b}</div>` +
          `<div class="tt-win">&rarr; ${sw(winner)} <b>${winner}</b> ${tr("wins")} ${ws}&ndash;${100 - ws}</div>`);
        moveTip(ev);
      }).on("mousemove", moveTip).on("mouseleave", function () { reset(); hideTip(); });
    if (animate) svg.selectAll("circle.mudot").transition().delay((d, i) => i * per).duration(120)
      .attr("r", 4).attr("opacity", 0.5);

    const foot = c.append("div").attr("class", "mu-foot");
    foot.append("span").style("color", COLOR[mu.a]).text(`${last(mu.a)} ${tr("wins")} ${Math.round(100 * (1 - mu.bFrac))}%`);
    foot.append("span").style("color", COLOR[mu.b]).text(`${last(mu.b)} ${tr("wins")} ${Math.round(100 * mu.bFrac)}%`);
  });
}
