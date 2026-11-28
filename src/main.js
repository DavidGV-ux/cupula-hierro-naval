// Punto de entrada: escenario, bucle de simulación, HUD, paneles, Monte Carlo,
// validación y contenido del modelo. La simulación es la única fuente de verdad.
import { DEFAULTS, PRESETS } from './data/defaults.js';
import { Simulation } from './sim/engine.js';
import { runValidation } from './sim/ballistics.js';
import McWorker from './sim/mc.worker.js?worker&inline';
import { World } from './render/world.js';
import { STATE_LABEL, STATE_COLOR } from './sim/threat.js';
import {
  VARIABLES,
  EQUATIONS,
  ASSUMPTIONS,
  STATES as MODEL_STATES,
  TRANSITIONS,
  FLOW,
  AI_DECLARATION,
} from './data/model.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const state = {
  params: { ...DEFAULTS },
  sim: null,
  world: null,
  paused: true,
  speed: 1,
  selected: null,
  resultShown: false,
  introOpen: true,
  lastListAt: 0,
  lastLogAt: 0,
  lastLogRef: null,
  lastInspectorAt: 0,
  threatSig: '',
  mcResult: null,
  mcRunning: false,
  mcWorker: null,
  modelBuilt: false,
  validationBuilt: false,
  acc: 0,
  lastFrame: performance.now(),
};

let toastTimer = 0;
function toast(msg, ms = 2400) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

function pct(x) {
  return `${(x * 100).toFixed(0)} %`;
}

/* ---------------- Escenario ---------------- */
function setInputs(p) {
  $('#in-na').value = p.na;
  $('#in-dta').value = p.deltaTa;
  $('#in-mix').value = Math.round(p.mix * 100);
  $('#in-sea').value = p.seaState;
  $('#in-wind').value = p.windSpeed;
  $('#in-time').value = p.timeOfDay;
  $('#in-seed').value = p.seed;
  $('#in-stochastic').checked = !!p.stochastic;
  $('#in-radar-range').value = Math.round(p.radarRange / 1000);
  $('#in-scan').value = p.scanRpm;
  $('#in-mast').value = p.mastHeight;
  $('#in-channels').value = p.fcChannels;
  $('#in-inventory').value = p.interceptorInventory;
  $('#in-latency').value = p.latency;
  $('#in-tti').value = p.ttiMax;
  $('#in-attempts').value = p.maxAttempts;
  $('#in-int-speed').value = p.interceptorSpeedMax;
  $('#in-reliability').value = Math.round(p.reliability * 100);
  $('#in-kill-radius').value = p.killRadius;
  $('#in-lethal-radius').value = p.lethalRadius;
  $('#in-decoy').value = Math.round(p.decoyChance * 100);
  $('#in-ballistic-min').value = Math.round(p.ballisticRangeMin / 1000);
  $('#in-ballistic-max').value = Math.round(p.ballisticRangeMax / 1000);
  $('#in-skim-min').value = Math.round(p.skimRangeMin / 1000);
  $('#in-skim-max').value = Math.round(p.skimRangeMax / 1000);
  $('#in-skim-speed').value = Math.round((p.skimSpeedMin + p.skimSpeedMax) / 2);
  $('#sel-quality').value = p.quality;
  refreshOutputs();
  updateDayNightButton();
}

function refreshOutputs() {
  $('#out-na').textContent = $('#in-na').value;
  $('#out-dta').textContent = `${Number($('#in-dta').value).toFixed(1)} s`;
  $('#out-mix').textContent = `${$('#in-mix').value} %`;
  $('#out-sea').textContent = $('#in-sea').value;
  $('#out-wind').textContent = `${$('#in-wind').value} m/s`;
  $('#out-time').textContent = `${Number($('#in-time').value).toFixed(1)} h`;
}

function markDirty() {
  const hint = $('#dirty-hint');
  hint.textContent = 'Hay cambios sin aplicar. Pulsa «Aplicar y reiniciar».';
  hint.classList.add('dirty');
}

function clearDirty() {
  const hint = $('#dirty-hint');
  hint.textContent = 'Los cambios se aplican al reiniciar.';
  hint.classList.remove('dirty');
}

function readParams() {
  const p = { ...state.params };
  p.na = clamp(Math.round(+$('#in-na').value || 1), 1, 24);
  p.deltaTa = clamp(+$('#in-dta').value || 1, 0.4, 3);
  p.mix = clamp((+$('#in-mix').value || 0) / 100, 0, 1);
  p.seaState = clamp(Math.round(+$('#in-sea').value || 0), 0, 6);
  p.windSpeed = clamp(+$('#in-wind').value || 0, 0, 20);
  p.seed = clamp(Math.round(+$('#in-seed').value || 0), 0, 4294967295);
  p.stochastic = $('#in-stochastic').checked;
  p.timeOfDay = clamp(+$('#in-time').value || 0, 0, 24);
  p.quality = $('#sel-quality').value;

  p.radarRange = clamp(+$('#in-radar-range').value || 40, 10, 80) * 1000;
  p.scanRpm = clamp(+$('#in-scan').value || 60, 10, 120);
  p.mastHeight = clamp(+$('#in-mast').value || 18, 5, 40);
  p.fcChannels = clamp(Math.round(+$('#in-channels').value || 4), 1, 8);
  p.interceptorInventory = clamp(Math.round(+$('#in-inventory').value || 12), 2, 40);
  p.latency = clamp(+$('#in-latency').value || 1.4, 0, 5);
  p.ttiMax = clamp(+$('#in-tti').value || 30, 5, 60);
  p.maxAttempts = clamp(Math.round(+$('#in-attempts').value || 2), 1, 4);
  p.interceptorSpeedMax = clamp(+$('#in-int-speed').value || 900, 400, 1400);
  p.reliability = clamp((+$('#in-reliability').value || 92) / 100, 0.5, 1);
  p.killRadius = clamp(+$('#in-kill-radius').value || 9, 3, 30);
  p.lethalRadius = clamp(+$('#in-lethal-radius').value || 250, 50, 1000);
  p.decoyChance = clamp((+$('#in-decoy').value || 0) / 100, 0, 0.3);

  let bMin = clamp(+$('#in-ballistic-min').value || 15, 10, 35);
  let bMax = clamp(+$('#in-ballistic-max').value || 24, 10, 35);
  if (bMin > bMax) [bMin, bMax] = [bMax, bMin];
  p.ballisticRangeMin = bMin * 1000;
  p.ballisticRangeMax = bMax * 1000;

  let sMin = clamp(+$('#in-skim-min').value || 26, 15, 45);
  let sMax = clamp(+$('#in-skim-max').value || 34, 15, 45);
  if (sMin > sMax) [sMin, sMax] = [sMax, sMin];
  p.skimRangeMin = sMin * 1000;
  p.skimRangeMax = sMax * 1000;

  const vSkim = clamp(+$('#in-skim-speed').value || 300, 250, 360);
  p.skimSpeedMin = vSkim * 0.95;
  p.skimSpeedMax = vSkim * 1.05;
  return p;
}

function updateDayNightButton() {
  const night = state.params.timeOfDay >= 19 || state.params.timeOfDay < 6;
  $('#btn-daynight').textContent = night ? '☀ Día' : '☾ Noche';
}

function newSimulation(autoplay = true) {
  state.sim = new Simulation(state.params, {
    seed: state.params.seed,
    stochastic: state.params.stochastic,
    dt: state.params.dt,
    maxTime: state.params.maxTime,
    stopOnHit: true,
  });
  state.selected = null;
  state.resultShown = false;
  state.acc = 0;
  state.threatSig = '';
  state.lastLogRef = null;
  state.paused = !autoplay;
  state.world.reset();
  state.world.setTimeOfDay(state.params.timeOfDay);
  $('#tab-inspector').hidden = true;
  setTab('threats');
  $('#modal-result').classList.remove('open');
  updatePlayButton();
  renderAll(true);
}

function applyScenario() {
  state.params = readParams();
  state.world.setQuality(state.params.quality);
  state.world.setTimeOfDay(state.params.timeOfDay);
  if (state.introOpen) {
    state.introOpen = false;
    $('#modal-intro').classList.remove('open');
  }
  newSimulation(true);
  clearDirty();
  toast(`Escenario aplicado · ${state.params.na} amenazas · semilla ${state.params.seed}`);
}

function applyPreset(name) {
  const preset = PRESETS[name];
  if (!preset) return;
  if (name === 'noche') {
    $('#in-time').value = 22.5;
    state.params.timeOfDay = 22.5;
    refreshOutputs();
    updateDayNightButton();
    toast('Hora solar: 22.5 h · modo nocturno');
    return;
  }
  for (const key of ['na', 'deltaTa', 'mix', 'seaState', 'windSpeed', 'seed']) {
    if (preset[key] === undefined) continue;
    const id = { na: '#in-na', deltaTa: '#in-dta', mix: '#in-mix', seaState: '#in-sea', windSpeed: '#in-wind', seed: '#in-seed' }[key];
    $(id).value = key === 'mix' ? Math.round(preset[key] * 100) : preset[key];
  }
  refreshOutputs();
  applyScenario();
}

/* ---------------- Bucle ---------------- */
function updatePlayButton() {
  const btn = $('#btn-play');
  if (!state.sim) return;
  if (state.sim.done) btn.textContent = '↻';
  else btn.textContent = state.paused ? '▶' : '❚❚';
}

function togglePlay() {
  if (!state.sim) return;
  if (state.sim.done) {
    showResult();
    return;
  }
  state.paused = !state.paused;
  if (state.introOpen) {
    state.introOpen = false;
    $('#modal-intro').classList.remove('open');
  }
  updatePlayButton();
}

function stepSim() {
  if (!state.sim || state.sim.done) return;
  state.paused = true;
  const n = 25;
  for (let i = 0; i < n && !state.sim.done; i++) state.sim.update(state.params.dt);
  updatePlayButton();
  renderAll(true);
}

function loop(now) {
  requestAnimationFrame(loop);
  const raw = Math.min(0.1, Math.max(0, (now - state.lastFrame) / 1000));
  state.lastFrame = now;
  const sim = state.sim;
  if (!sim) return;

  if (!state.paused && !sim.done) {
    state.acc += raw * state.speed;
    const dt = state.params.dt;
    let steps = 0;
    while (state.acc >= dt && steps < 40 && !sim.done) {
      sim.update(dt);
      state.acc -= dt;
      steps++;
    }
    if (steps >= 40) state.acc = 0;
  } else {
    state.acc = 0;
  }

  const visualDt = state.paused ? 0 : raw;
  state.world.update(visualDt, sim, state.params);
  updateHUD(now);
  maybeShowResult();
}

/* ---------------- HUD ---------------- */
function updateHUD(now) {
  const sim = state.sim;
  if (!sim) return;
  const alive = sim.threats.filter((t) => t.alive);
  const confirmed = [...sim.radar.tracks.values()].filter((t) => t.confirmed && !t.falseAlarm).length;
  const launched = sim.launched;
  const destroyed = sim.ship.destroyed;

  $('#chip-time').textContent = `${sim.t.toFixed(1)} s`;
  const chipShip = $('#chip-ship');
  chipShip.innerHTML = `<span class="dot ${destroyed ? 'bad' : 'ok'}"></span><b>${destroyed ? 'Buque fuera de servicio' : 'Buque operativo'}</b>`;
  $('#chip-mode').innerHTML = `<span>Semilla</span><b>${sim.seed} · ${sim.stochastic ? 'estocástico' : 'determinista'}</b>`;

  $('#kpi-threats').textContent = `${alive.length} / ${launched}`;
  $('#kpi-threats-sub').textContent = `${sim.params.na} previstas`;
  $('#kpi-tracks').textContent = confirmed;
  $('#kpi-tracks-sub').textContent = `${sim.stats.detectionTimes.length} detectadas`;
  $('#kpi-kills').textContent = sim.stats.neutralized;
  $('#kpi-kills-sub').textContent = `de ${launched}`;
  $('#kpi-ints').textContent = sim.fire.launched;
  $('#kpi-ints-sub').textContent = `${sim.fire.inventory} en inventario`;
  $('#kpi-impacts').textContent = sim.stats.impacts;
  const shipEl = $('#kpi-ship');
  shipEl.textContent = destroyed ? 'FUERA DE SERVICIO' : 'OPERATIVO';
  shipEl.className = destroyed ? 'bad' : 'ok';
  $('#kpi-ship-sub').textContent = destroyed ? 'impacto confirmado' : 'casco intacto';

  const frac = clamp(sim.t / sim.params.maxTime, 0, 1);
  $('#timeline-fill').style.width = `${(frac * 100).toFixed(1)}%`;
  $('#timeline-text').textContent = `${sim.t.toFixed(1)} / ${sim.params.maxTime.toFixed(0)} s`;

  if (now - state.lastListAt > 180) {
    state.lastListAt = now;
    renderThreats();
    if (state.selected !== null) renderInspector();
  }
  if (now - state.lastLogAt > 260) {
    state.lastLogAt = now;
    const ref = sim.events[sim.events.length - 1] || null;
    if (ref !== state.lastLogRef) {
      state.lastLogRef = ref;
      renderLog();
    }
  }
  updatePlayButton();
}

function renderThreats() {
  const sim = state.sim;
  if (!sim) return;
  const list = $('#threat-list');
  const sig = sim.threats.map((t) => `${t.id}:${t.state}:${t.attempts}:${t.alive ? 1 : 0}`).join('|') + `|${state.selected}`;
  if (sig === state.threatSig) return;
  state.threatSig = sig;
  const scroll = list.scrollTop;
  const rank = {
    ENGANCHADA: 0,
    EVALUADA_LETAL: 1,
    RASTREADA: 2,
    NO_DETECTADA: 3,
    EVALUADA_INOCUA: 4,
    NEUTRALIZADA: 5,
    IMPACTO: 6,
    FALLIDA: 7,
  };
  const sorted = [...sim.threats].sort((a, b) => {
    const aliveDiff = (b.alive ? 1 : 0) - (a.alive ? 1 : 0);
    if (aliveDiff) return aliveDiff;
    return (rank[a.state] ?? 9) - (rank[b.state] ?? 9) || a.id - b.id;
  });
  let html = '';
  for (const th of sorted) {
    const color = STATE_COLOR[th.state] ?? '#8fd7f0';
    const label = th.detected ? STATE_LABEL[th.state] : 'No detectada';
    const type = th.type === 'ballistic' ? 'BAL' : 'RAS';
    const decoy = th.isDecoy ? '<span class="decoy" title="Señuelo">◈</span>' : '';
    const att = th.attempts > 0 ? ` · ×${th.attempts}` : '';
    html += `<button class="threat-row ${state.selected === th.id ? 'sel' : ''}" data-id="${th.id}" style="--c:${color}">
      <span class="name">${th.name} <em>${type}</em>${decoy}${att}</span>
      <span class="st">${label}</span>
      <span class="meta"><span>${Math.max(0, th.pos.y).toFixed(0)} m</span><span>${(th.rangeToShip / 1000).toFixed(1)} km</span></span>
    </button>`;
  }
  list.innerHTML = html;
  list.scrollTop = scroll;
  $('#threat-empty').style.display = sorted.length ? 'none' : 'block';
}

function renderLog() {
  const sim = state.sim;
  const list = $('#log-list');
  if (!sim) return;
  const events = sim.events.slice(-120);
  list.innerHTML = events
    .map((e) => `<div class="log-item ${e.type}"><span class="t">${e.t.toFixed(1)}</span><span class="msg">${e.text}</span></div>`)
    .join('');
  list.scrollTop = list.scrollHeight;
}

function selectThreat(th) {
  state.selected = th.id;
  $('#tab-inspector').hidden = false;
  setTab('inspector');
  renderInspector(true);
  state.threatSig = '';
  renderThreats();
}

function renderInspector(force = false) {
  const sim = state.sim;
  const box = $('#inspector');
  if (!sim || state.selected === null) return;
  const th = sim.threats.find((t) => t.id === state.selected);
  if (!th) {
    box.innerHTML = '<div class="empty">Amenaza no disponible.</div>';
    return;
  }
  const color = STATE_COLOR[th.state] ?? '#8fd7f0';
  const tr = sim.radar.tracks.get(th.id);
  const tti = tr?.predicted ? tr.predicted.t - sim.t : null;
  const pip = tr?.predicted ? Math.hypot(tr.predicted.x, tr.predicted.z) : null;
  const hist = [...th.history].reverse().slice(0, 8);
  box.innerHTML = `<div class="inspector">
    <div class="insp-head">
      <h3>${th.name} · ${th.type === 'ballistic' ? 'balístico' : 'rasante'}${th.isDecoy ? ' · señuelo' : ''}</h3>
      <span class="mini-chip" style="--c:${color}">${th.detected ? STATE_LABEL[th.state] : 'No detectada'}</span>
    </div>
    <div class="kv">
      <div><span>Velocidad</span><b>${th.speed.toFixed(0)} m/s</b></div>
      <div><span>Altitud</span><b>${Math.max(0, th.pos.y).toFixed(0)} m</b></div>
      <div><span>Distancia</span><b>${(th.rangeToShip / 1000).toFixed(1)} km</b></div>
      <div><span>Intentos</span><b>${th.attempts} / ${sim.params.maxAttempts}</b></div>
      <div><span>TTI estimado</span><b>${tti === null ? '—' : `${tti.toFixed(1)} s`}</b></div>
      <div><span>PIP</span><b>${pip === null ? '—' : `${pip.toFixed(0)} m`}</b></div>
    </div>
    <div style="display:flex;gap:6px;margin:8px 0">
      <button class="btn tiny" data-focus="${th.id}">Centrar cámara</button>
      <button class="btn tiny" data-close-inspector>Ocultar</button>
    </div>
    <div class="hist">
      ${hist.map((h) => `<div><b>${h.t.toFixed(2)} s</b>${STATE_LABEL[h.state] ?? h.state}<br><span>${h.reason ?? ''}</span></div>`).join('') || '<div><span>Sin transiciones registradas.</span></div>'}
    </div>
  </div>`;
  if (force) box.scrollTop = 0;
}

function setTab(name) {
  $$('.tabs .tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  $('#threats-view').hidden = name !== 'threats';
  $('#log-view').hidden = name !== 'log';
  $('#inspector-view').hidden = name !== 'inspector';
  if (name === 'log') renderLog();
}

function renderAll(force = false) {
  if (force) {
    state.threatSig = '';
    state.lastLogRef = null;
  }
  renderThreats();
  renderLog();
  if (state.selected !== null) renderInspector(force);
  updateHUD(performance.now());
}

/* ---------------- Resultado ---------------- */
function anyModalOpen() {
  return $$('.modal.open').length > 0;
}

function maybeShowResult() {
  const sim = state.sim;
  if (!sim || !sim.done || state.resultShown || state.introOpen) return;
  if (anyModalOpen()) return;
  showResult();
}

function showResult() {
  const sim = state.sim;
  if (!sim) return;
  state.resultShown = true;
  state.paused = true;
  const survived = !sim.ship.destroyed;
  const s = sim.stats;
  $('#result-title').textContent = survived ? 'Buque a salvo' : 'Buque fuera de servicio';
  $('#result-sub').textContent = survived
    ? 'La defensa neutralizó todas las amenazas letales dentro del horizonte de simulación.'
    : 'Al menos una amenaza superó la defensa y alcanzó el buque.';
  $('#result-hero').innerHTML = `<div class="badge">Resultado de la corrida · semilla ${sim.seed}</div>
    <h3 class="${survived ? 'ok' : 'bad'}">${survived ? 'SUPERVIVENCIA' : 'IMPACTO'}</h3>
    <p>${s.launched} amenazas · ${s.neutralized} neutralizadas · ${s.impacts} impactos · ${sim.t.toFixed(1)} s</p>`;
  const rows = [
    ['Tiempo final', `${sim.t.toFixed(1)} s`],
    ['Amenazas lanzadas', `${s.launched} / ${sim.params.na}`],
    ['Pistas confirmadas', s.tracked],
    ['Evaluadas letales', s.lethal],
    ['Neutralizadas', s.neutralized],
    ['Interceptores', `${sim.fire.launched} / ${sim.params.interceptorInventory}`],
    ['Impactos', s.impacts],
    ['Caídas al mar', s.seaCrashes],
    ['1.ª detección', s.firstDetection === null ? '—' : `${s.firstDetection.toFixed(1)} s`],
    ['Clutter', s.clutter],
    ['Semilla', sim.seed],
    ['Modo', sim.stochastic ? 'Estocástico' : 'Determinista'],
  ];
  $('#result-grid').innerHTML = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  openModal('modal-result');
}

/* ---------------- Modales ---------------- */
function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add('open');
  m.setAttribute('aria-hidden', 'false');
}

function closeModal(m) {
  m.classList.remove('open');
  m.setAttribute('aria-hidden', 'true');
}

function closeAllModals() {
  $$('.modal.open').forEach(closeModal);
}

function buildModel() {
  if (state.modelBuilt) return;
  state.modelBuilt = true;
  $('#pane-supuestos').innerHTML = `<h3>Supuestos de modelado</h3><ul>${ASSUMPTIONS.map((a) => `<li>${a}</li>`).join('')}</ul>`;
  $('#pane-ecuaciones').innerHTML = `<h3>Ecuaciones y leyes de actualización</h3>${EQUATIONS.map((e) => `<div class="eq"><h4>${e.title}</h4><code>${e.body}</code><p>${e.note}</p></div>`).join('')}`;
  $('#pane-estados').innerHTML = `<h3>Máquina de estados de la amenaza</h3><div class="state-grid">${MODEL_STATES.map((s) => `<div class="state-row"><b>${s.id}</b><span>${s.desc}</span></div>`).join('')}</div>
    <h3>Transiciones</h3><div class="transitions">${TRANSITIONS.map(([a, b, r]) => `<div><code>${a}</code><span>→</span><code>${b}</code><em>${r}</em></div>`).join('')}</div>`;
  $('#pane-flujo').innerHTML = `<h3>Flujo de defensa</h3><div class="flow-list">${FLOW.map((f) => `<div class="flow-step"><div class="n">${f.n}</div><div><b>${f.title}</b><span>${f.text}</span></div></div>`).join('')}</div>`;
  $('#pane-variables').innerHTML = `<h3>Matriz de variables (${VARIABLES.length})</h3><div class="table-wrap"><table class="data"><thead><tr><th>Grupo</th><th>Símbolo</th><th>Variable</th><th>Unidad</th><th>Rango</th><th>Naturaleza</th><th>Regla de actualización</th></tr></thead><tbody>${VARIABLES.map((v) => `<tr><td>${v.g}</td><td><code>${v.sym}</code></td><td>${v.name}</td><td>${v.unit}</td><td>${v.range}</td><td>${v.nature}</td><td>${v.rule}</td></tr>`).join('')}</tbody></table></div>`;
  $('#pane-ia').innerHTML = `<h3>Declaración de uso de inteligencia artificial</h3><p>${AI_DECLARATION}</p><h3>Reproducibilidad</h3><p>El motor usa un generador xorshift sembrado. La semilla maestra se muestra en la barra superior y en el resultado. Al desactivar el modo estocástico, todas las decisiones aleatorias se sustituyen por valores deterministas (sin consumir números del generador), de modo que la corrida es reproducible sin depender de la semilla.</p>`;
}

function buildValidation() {
  if (state.validationBuilt) return;
  state.validationBuilt = true;
  const v = runValidation();
  const fmt = (x) => (x === null || x === undefined ? '—' : x.toExponential(2));
  const ord = (x) => (x === null || x === undefined ? '—' : x.toFixed(2));
  const table = (rows) => `<div class="table-wrap"><table class="data"><thead><tr><th>Δt (s)</th><th class="num">Error máx. (m)</th><th class="num">Orden observado</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="mono">${r.dt}</td><td class="num">${fmt(r.maxErr)}</td><td class="num">${ord(r.order)}</td></tr>`).join('')}</tbody></table></div>`;
  $('#validation-body').innerHTML = `<div class="val-grid">
      <div class="val-card"><h3>Vacío · solución analítica</h3><p>r(t) = r₀ + v₀t − ½gt². RK4 es exacto para aceleración constante.</p>${table(v.vacuum)}<p class="err">Error máximo ≈ 10⁻¹¹ m (precisión de máquina).</p></div>
      <div class="val-card"><h3>Arrastre lineal · solución analítica</h3><p>v(t) = v₀e^(−kt) + (g/k)(e^(−kt) − 1). Orden esperado 4.</p>${table(v.linear)}</div>
      <div class="val-card"><h3>Arrastre cuadrático · step-halving</h3><p>Modelo real. Error estimado = |x(Δt) − x(Δt/2)| / (2⁴ − 1).</p>${table(v.quadratic)}</div>
      <div class="val-card"><h3>Comparación con Euler explícito</h3><p>Mismo caso de vacío, Δt = ${v.euler.dt} s.</p><div class="err">Error máximo Euler: ${v.euler.maxErr.toFixed(3)} m</div><p style="margin-top:8px">RK4 reduce el error a ~10⁻¹¹ m con un paso 8 veces mayor: la diferencia de orden justifica el integrador elegido.</p></div>
    </div>
    <div class="val-note"><b>Justificación del paso Δt.</b> En la vista interactiva se usa Δt = 0.02 s y en Monte Carlo Δt = 0.05 s. El estudio de halving muestra que, a 0.05 s, el error de truncamiento es del orden de 10⁻⁷ m para el caso de prueba, muchas órdenes de magnitud por debajo de la dispersión de puntería (decenas de metros) y del ruido de medición (decenas de metros). El error de Euler a 0.05 s es de ${v.euler.maxErr.toFixed(2)} m, lo que confirma que RK4 es la opción adecuada. El horizonte de 180 s y el paso fijo garantizan además que la corrida sea reproducible y que el coste de Monte Carlo sea tratable.</div>`;
}

function renderMC() {
  const r = state.mcResult;
  const box = $('#mc-results');
  if (!r) {
    box.innerHTML = '<div class="empty">Ejecuta el Monte Carlo para estimar la tasa de supervivencia y comparar con la corrida determinista.</div>';
    return;
  }
  const cards = r.levels.map((l) => `<div class="mc-card">
      <div class="lvl">N_a = ${l.level}</div>
      <div class="big">${pct(l.survival)}</div>
      <div class="ci">IC 95 %: [${pct(l.ciLow)}, ${pct(l.ciHigh)}]</div>
      <div class="sub">${l.runs} corridas · ${l.meanNeutralized.toFixed(2)} neutralizadas · ${l.meanInterceptors.toFixed(2)} interceptores</div>
    </div>`).join('');

  const bars = r.levels.map((l) => {
    const s = Math.max(l.survival, 0.001);
    const bottom = (l.ciLow / s) * 100;
    const height = ((l.ciHigh - l.ciLow) / s) * 100;
    return `<div class="mc-bar-wrap">
      <div class="val">${pct(l.survival)}</div>
      <div class="mc-bar" style="height:${(l.survival * 100).toFixed(1)}%">
        <div class="whisk" style="bottom:${bottom.toFixed(1)}%;height:${height.toFixed(1)}%"></div>
      </div>
      <div class="lab">N_a = ${l.level}</div>
    </div>`;
  }).join('');

  const detRows = r.deterministic.map((d) => `<tr><td>${d.level}</td><td>${d.survived ? '<span style="color:var(--green)">Sobrevive</span>' : '<span style="color:var(--red)">Impacto</span>'}</td><td class="num">${d.neutralized}</td><td class="num">${d.interceptors}</td><td class="num">${d.detection === null ? '—' : d.detection.toFixed(1)}</td></tr>`).join('');

  const summaryRows = r.levels.map((l) => `<tr><td>${l.level}</td><td class="num">${l.runs}</td><td class="num">${pct(l.survival)}</td><td class="num">[${pct(l.ciLow)}, ${pct(l.ciHigh)}]</td><td class="num">${l.meanNeutralized.toFixed(2)}</td><td class="num">${l.meanInterceptors.toFixed(2)}</td><td class="num">${l.meanDetection === null ? '—' : l.meanDetection.toFixed(1)} s</td><td class="num">${l.meanEnd.toFixed(0)} s</td></tr>`).join('');

  const sens = (rows, label) => rows.length
    ? rows.map((s) => `<div class="sens-row"><span>${label} ${s[label === 'Mar' ? 'seaState' : 'wind']}</span><div class="bar"><div style="width:${(s.survival * 100).toFixed(0)}%"></div></div><span>${pct(s.survival)}</span></div>`).join('')
    : '<div class="empty">Sin datos de sensibilidad.</div>';

  box.innerHTML = `<div class="mc-cards">${cards}</div>
    <div class="mc-chart">${bars}</div>
    <div class="mc-section-title">Resumen estadístico</div>
    <div class="table-wrap"><table class="data"><thead><tr><th>N_a</th><th class="num">N</th><th class="num">Supervivencia</th><th class="num">IC 95 %</th><th class="num">Neutralizadas</th><th class="num">Interceptores</th><th class="num">Detección media</th><th class="num">Fin medio</th></tr></thead><tbody>${summaryRows}</tbody></table></div>
    <div class="mc-section-title">Comparación en modo determinista (sin azar)</div>
    <div class="table-wrap"><table class="data"><thead><tr><th>N_a</th><th>Resultado</th><th class="num">Neutralizadas</th><th class="num">Interceptores</th><th class="num">1.ª detección (s)</th></tr></thead><tbody>${detRows}</tbody></table></div>
    <div class="mc-section-title">Sensibilidad (N_a = 10, ${r.meta.sensitivityRuns} corridas por punto)</div>
    <div class="sens-grid">
      <div><div class="mc-section-title" style="margin-top:0">Estado de mar</div>${sens(r.sensitivitySea, 'Mar')}</div>
      <div><div class="mc-section-title" style="margin-top:0">Viento (m/s)</div>${sens(r.sensitivityWind, 'Viento')}</div>
    </div>
    <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
      <button class="btn primary" id="mc-export">Exportar CSV</button>
      <button class="btn ghost" id="mc-rerun">Volver a ejecutar</button>
      <span class="hint" style="align-self:center">Semilla base ${r.meta.baseSeed} · ${r.meta.runs} corridas/nivel · Δt = ${r.meta.dt} s</span>
    </div>`;
  $('#mc-export')?.addEventListener('click', exportMC);
  $('#mc-rerun')?.addEventListener('click', runMC);
}

function runMC() {
  if (state.mcRunning) return;
  const runs = +$('#mc-runs').value || 200;
  const sensitivity = $('#mc-sens').checked;
  state.mcRunning = true;
  state.mcResult = null;
  $('#mc-run').disabled = true;
  $('#mc-progress-wrap').hidden = false;
  $('#mc-progress').style.width = '0%';
  $('#mc-progress-label').textContent = 'Iniciando worker…';
  $('#mc-results').innerHTML = '<div class="empty">Ejecutando simulaciones…</div>';

  const worker = new McWorker();
  state.mcWorker = worker;
  worker.onmessage = (event) => {
    const data = event.data;
    if (data.type === 'progress') {
      const p = data.progress;
      $('#mc-progress').style.width = `${((p.done / p.total) * 100).toFixed(1)}%`;
      $('#mc-progress-label').textContent = `${p.label} · ${p.done}/${p.total}`;
    } else if (data.type === 'done') {
      state.mcResult = data.result;
      state.mcRunning = false;
      $('#mc-run').disabled = false;
      $('#mc-progress').style.width = '100%';
      $('#mc-progress-label').textContent = `Completado · ${data.result.meta.runs} corridas por nivel`;
      renderMC();
      toast('Monte Carlo completado');
      worker.terminate();
      state.mcWorker = null;
    } else if (data.type === 'error') {
      state.mcRunning = false;
      $('#mc-run').disabled = false;
      $('#mc-progress-label').textContent = 'Error';
      $('#mc-results').innerHTML = `<div class="empty" style="color:var(--red)">Error en Monte Carlo:<br><code>${data.message}</code></div>`;
      worker.terminate();
      state.mcWorker = null;
    }
  };
  worker.onerror = (err) => {
    state.mcRunning = false;
    $('#mc-run').disabled = false;
    $('#mc-results').innerHTML = `<div class="empty" style="color:var(--red)">Error del worker: ${err.message}</div>`;
  };
  worker.postMessage({
    opts: {
      runs,
      levels: [5, 10, 20],
      baseSeed: state.params.seed,
      params: { ...state.params },
      sensitivityRuns: 50,
      dt: state.params.mcDt,
      maxTime: state.params.maxTime,
      sensitivity,
    },
  });
}

function csvEscape(s) {
  const v = String(s ?? '');
  return /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
}

function download(name, text) {
  const blob = new Blob([`\ufeff${text}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportMC() {
  const r = state.mcResult;
  if (!r) return;
  const lines = [];
  lines.push('Monte Carlo · Cupula de Hierro Naval');
  lines.push(`semilla_base,${r.meta.baseSeed}`);
  lines.push(`corridas_por_nivel,${r.meta.runs}`);
  lines.push(`dt,${r.meta.dt}`);
  lines.push(`generado,${r.meta.generatedAt}`);
  lines.push('');
  lines.push('nivel,corridas,supervivencia,ic_bajo,ic_alto,media_neutralizadas,media_interceptores,media_deteccion_s,media_fin_s');
  for (const l of r.levels) {
    lines.push([l.level, l.runs, l.survival.toFixed(4), l.ciLow.toFixed(4), l.ciHigh.toFixed(4), l.meanNeutralized.toFixed(3), l.meanInterceptors.toFixed(3), l.meanDetection === null ? '' : l.meanDetection.toFixed(3), l.meanEnd.toFixed(2)].join(','));
  }
  lines.push('');
  lines.push('nivel,semilla,supervivio,impactos,neutralizadas,interceptores,intentos,deteccion_s,fin_s,fallas_mar');
  for (const l of r.levels) {
    for (const row of l.rows) {
      lines.push([l.level, row.seed, row.survived ? 1 : 0, row.impacts, row.neutralized, row.interceptors, row.attempts, row.detection === null ? '' : row.detection.toFixed(2), row.endTime.toFixed(2), row.seaCrashes].join(','));
    }
  }
  lines.push('');
  lines.push('sensibilidad_mar,estado_mar,supervivencia,ic_bajo,ic_alto,corridas');
  for (const s of r.sensitivitySea) lines.push(['mar', s.seaState, s.survival.toFixed(4), s.low.toFixed(4), s.high.toFixed(4), s.runs].join(','));
  lines.push('sensibilidad_viento,viento_m_s,supervivencia,ic_bajo,ic_alto,corridas');
  for (const s of r.sensitivityWind) lines.push(['viento', s.wind, s.survival.toFixed(4), s.low.toFixed(4), s.high.toFixed(4), s.runs].join(','));
  download(`montecarlo_semilla_${r.meta.baseSeed}.csv`, lines.join('\n'));
  toast('CSV de Monte Carlo descargado');
}

function exportLog() {
  const sim = state.sim;
  if (!sim) return;
  const lines = ['t_s,tipo,evento'];
  for (const e of sim.events) lines.push([e.t.toFixed(3), e.type, csvEscape(e.text)].join(','));
  download(`bitacora_semilla_${sim.seed}.csv`, lines.join('\n'));
  toast('Bitácora exportada');
}

/* ---------------- Enlaces de UI ---------------- */
function bindUI() {
  // Controles de escenario.
  for (const id of ['#in-na', '#in-dta', '#in-mix', '#in-sea', '#in-wind']) {
    $(id).addEventListener('input', () => { refreshOutputs(); markDirty(); });
  }
  for (const el of $$('.adv-grid input')) el.addEventListener('input', markDirty);
  $('#in-seed').addEventListener('input', markDirty);
  $('#in-stochastic').addEventListener('change', markDirty);
  $('#btn-dice').addEventListener('click', () => {
    $('#in-seed').value = Math.floor(Math.random() * 999999);
    markDirty();
    toast('Semilla aleatoria generada');
  });
  $('#btn-apply').addEventListener('click', applyScenario);
  $('#btn-reset').addEventListener('click', () => { newSimulation(true); toast('Escenario reiniciado'); });
  $$('.preset').forEach((b) => b.addEventListener('click', () => applyPreset(b.dataset.preset)));

  // Hora solar: visual inmediata, no requiere reinicio.
  $('#in-time').addEventListener('input', () => {
    state.params.timeOfDay = +$('#in-time').value;
    refreshOutputs();
    updateDayNightButton();
  });
  $('#btn-daynight').addEventListener('click', () => {
    const night = state.params.timeOfDay >= 19 || state.params.timeOfDay < 6;
    const next = night ? 12.5 : 22.5;
    state.params.timeOfDay = next;
    $('#in-time').value = next;
    refreshOutputs();
    updateDayNightButton();
    toast(next > 19 ? 'Modo nocturno · luces de navegación' : 'Modo diurno');
  });

  // Calidad.
  $('#sel-quality').addEventListener('change', () => {
    const q = $('#sel-quality').value;
    state.params.quality = q;
    state.world.setQuality(q);
    toast(`Calidad gráfica: ${q}`);
  });

  // Reproducción.
  $('#btn-play').addEventListener('click', togglePlay);
  $('#btn-step').addEventListener('click', stepSim);
  $('#btn-reset2').addEventListener('click', () => { newSimulation(true); toast('Escenario reiniciado'); });
  $$('#speeds button').forEach((b) => b.addEventListener('click', () => {
    state.speed = +b.dataset.speed;
    $$('#speeds button').forEach((x) => x.classList.toggle('active', x === b));
  }));

  // Vistas.
  $$('[data-view]').forEach((b) => b.addEventListener('click', () => {
    state.world.setView(b.dataset.view);
    toast(`Vista: ${b.textContent}`);
  }));

  // Paneles.
  $('#btn-collapse-left').addEventListener('click', () => $('#left-panel').classList.toggle('collapsed'));
  $('#btn-collapse-right').addEventListener('click', () => $('#right-panel').classList.toggle('collapsed'));
  $('#btn-toggle-left').addEventListener('click', () => $('#left-panel').classList.toggle('open'));
  $('#btn-toggle-right').addEventListener('click', () => $('#right-panel').classList.toggle('open'));

  // Pestañas.
  $$('.tabs .tab').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

  // Lista de amenazas.
  $('#threat-list').addEventListener('click', (e) => {
    const row = e.target.closest('.threat-row');
    if (!row) return;
    const th = state.sim?.threats.find((t) => String(t.id) === row.dataset.id);
    if (th) selectThreat(th);
  });
  $('#inspector').addEventListener('click', (e) => {
    const focus = e.target.closest('[data-focus]');
    if (focus) {
      const th = state.sim?.threats.find((t) => String(t.id) === focus.dataset.focus);
      if (th) state.world.focusOn(th.pos);
    }
    if (e.target.closest('[data-close-inspector]')) {
      state.selected = null;
      $('#tab-inspector').hidden = true;
      setTab('threats');
      state.threatSig = '';
      renderThreats();
    }
  });

  // Modales.
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b.closest('.modal'))));
  $$('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModal(m); }));
  $('#btn-model').addEventListener('click', () => { buildModel(); openModal('modal-model'); });
  $('#btn-help').addEventListener('click', () => openModal('modal-help'));
  $('#btn-validation').addEventListener('click', () => { buildValidation(); openModal('modal-validation'); });
  $('#btn-mc').addEventListener('click', () => openModal('modal-mc'));
  $('#btn-intro-model').addEventListener('click', () => {
    state.introOpen = false;
    state.paused = true;
    $('#modal-intro').classList.remove('open');
    buildModel();
    openModal('modal-model');
  });
  $('#btn-start').addEventListener('click', () => {
    state.introOpen = false;
    state.paused = false;
    $('#modal-intro').classList.remove('open');
    updatePlayButton();
  });
  $('#btn-result').addEventListener('click', () => {
    if (state.sim?.done) showResult();
    else toast('La corrida aún no ha terminado');
  });
  $('#btn-result-replay').addEventListener('click', () => { newSimulation(true); toast('Repitiendo con la misma semilla'); });
  $('#btn-result-new').addEventListener('click', () => {
    closeAllModals();
    newSimulation(true);
    $('#left-panel').classList.add('open');
    toast('Nuevo escenario: ajusta los parámetros y aplica');
  });
  $('#btn-result-mc').addEventListener('click', () => { closeAllModals(); openModal('modal-mc'); });

  // Modelo: pestañas.
  $$('#model-tabs .tab').forEach((b) => b.addEventListener('click', () => {
    $$('#model-tabs .tab').forEach((x) => x.classList.toggle('active', x === b));
    $$('.model-pane').forEach((p) => p.classList.toggle('active', p.dataset.modelPane === b.dataset.modelTab));
  }));

  // Monte Carlo.
  $('#mc-run').addEventListener('click', runMC);
  $('#btn-export-log').addEventListener('click', exportLog);

  // Teclado.
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'r' || e.key === 'R') { newSimulation(true); toast('Escenario reiniciado'); }
    else if (e.key === 'Escape') {
      const open = $$('.modal.open');
      if (open.length) closeModal(open[open.length - 1]);
      else { $('#left-panel').classList.remove('open'); $('#right-panel').classList.remove('open'); }
    } else if (e.key === 'm' || e.key === 'M') { buildModel(); openModal('modal-model'); }
    else if (e.key === 'c' || e.key === 'C') { openModal('modal-mc'); }
    else if (e.key === 'v' || e.key === 'V') { buildValidation(); openModal('modal-validation'); }
    else if (e.key >= '1' && e.key <= '4') {
      const views = ['libre', 'buque', 'aerea', 'cine'];
      state.world.setView(views[+e.key - 1]);
    }
  });

  // Cerrar paneles móviles al tocar el lienzo.
  $('#scene').addEventListener('pointerdown', () => {
    if (window.innerWidth <= 900) {
      $('#left-panel').classList.remove('open');
      $('#right-panel').classList.remove('open');
    }
  });
}

/* ---------------- Arranque ---------------- */
function init() {
  state.params = { ...DEFAULTS };
  setInputs(state.params);
  state.world = new World($('#scene'), $('#labels'), {
    quality: state.params.quality,
    onSelect: (th) => selectThreat(th),
  });
  state.world.setTimeOfDay(state.params.timeOfDay);
  state.world.setView('libre');
  bindUI();
  newSimulation(false);
  openModal('modal-intro');
  window.__cupula = state;
  requestAnimationFrame(loop);
}

init();
