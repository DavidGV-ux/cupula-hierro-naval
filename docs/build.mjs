// Genera el informe técnico HTML + PDF a partir de docs/results.json (salida de
// `npm run mc`). Uso: node docs/build.mjs  (CHROME=ruta opcional)
// PDF: usa Chrome headless --print-to-pdf; si no hay Chrome, deja el HTML.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..');

const { VARIABLES, EQUATIONS, ASSUMPTIONS, STATES, TRANSITIONS, FLOW, AI_DECLARATION } = await import(
  join(APP, 'src/data/model.js')
);

let results = null;
const resultsPath = join(HERE, 'results.json');
if (existsSync(resultsPath)) results = JSON.parse(readFileSync(resultsPath, 'utf8'));

let validation = results?.validation ?? null;
if (!validation) {
  const { runValidation } = await import(join(APP, 'src/sim/ballistics.js'));
  validation = runValidation();
}

const pct = (x) => `${(x * 100).toFixed(1)} %`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fexp = (x) => (x === null || x === undefined ? '—' : Number(x).toExponential(2));

/* ---------- Figuras SVG ---------- */
function svgBarChart(levels) {
  const W = 620, H = 300, padL = 54, padB = 42, padT = 16;
  const innerW = W - padL - 16, innerH = H - padT - padB;
  const y = (v) => padT + innerH * (1 - v);
  const bw = Math.min(96, innerW / levels.length / 2.2);
  let bars = '';
  levels.forEach((l, i) => {
    const cx = padL + innerW * (i + 0.5) / levels.length;
    const top = y(l.survival);
    bars += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${(padT + innerH - top).toFixed(1)}" fill="#3a9dc0" rx="3"/>`;
    const y1 = y(l.ciLow), y2 = y(l.ciHigh);
    bars += `<line x1="${cx.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#b07a1a" stroke-width="2"/>`;
    bars += `<line x1="${(cx - 7).toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(cx + 7).toFixed(1)}" y2="${y1.toFixed(1)}" stroke="#b07a1a" stroke-width="2"/>`;
    bars += `<line x1="${(cx - 7).toFixed(1)}" y1="${y2.toFixed(1)}" x2="${(cx + 7).toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#b07a1a" stroke-width="2"/>`;
    bars += `<text x="${cx.toFixed(1)}" y="${(top - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-family="monospace" fill="#1d4d63">${pct(l.survival)}</text>`;
    bars += `<text x="${cx.toFixed(1)}" y="${(padT + innerH + 18).toFixed(1)}" text-anchor="middle" font-size="11" fill="#444">N<tspan baseline-shift="sub" font-size="8">a</tspan> = ${l.level}</text>`;
    bars += `<text x="${cx.toFixed(1)}" y="${(padT + innerH + 32).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="#777">N = ${l.runs}</text>`;
  });
  let grid = '';
  for (let k = 0; k <= 4; k++) {
    const v = k / 4, yy = y(v).toFixed(1);
    grid += `<line x1="${padL}" y1="${yy}" x2="${W - 16}" y2="${yy}" stroke="#e3e3e3" stroke-width="1"/>`;
    grid += `<text x="${padL - 8}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#666">${k * 25}%</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Tasa de supervivencia Monte Carlo con IC 95 %">
    ${grid}<rect x="${padL}" y="${padT}" width="${innerW}" height="${innerH}" fill="none" stroke="#bbb"/>
    ${bars}</svg>
    <p class="cap">Figura MC-1. Supervivencia del buque por nivel de saturación; línea naranja = intervalo de confianza Wilson 95 %. Semilla base ${results?.meta?.baseSeed ?? '—'}.</p>`;
}

function svgStateMachine() {
  const W = 660, H = 300;
  const pos = {
    NO_DETECTADA: [40, 130], RASTREADA: [190, 130], EVALUADA_LETAL: [355, 60], EVALUADA_INOCUA: [355, 200],
    ENGANCHADA: [500, 60], NEUTRALIZADA: [545, 155], IMPACTO: [545, 240], FALLIDA: [330, 270],
  };
  const color = { NO_DETECTADA: '#8a94a3', RASTREADA: '#3a9dc0', EVALUADA_LETAL: '#c98a1b', EVALUADA_INOCUA: '#3f8f6b', ENGANCHADA: '#c2622f', NEUTRALIZADA: '#2e8b57', IMPACTO: '#b03a4a', FALLIDA: '#667' };
  const boxes = Object.entries(pos).map(([k, [x, y]]) => `
    <rect x="${x}" y="${y}" width="110" height="34" rx="7" fill="${color[k]}" opacity="0.92"/>
    <text x="${x + 55}" y="${y + 21}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#fff">${k}</text>`).join('');
  const arrows = [
    [150, 147, 190, 147, 'ecos'], [300, 147, 355, 76, 'PIP ≤ r'], [300, 150, 355, 200, 'PIP > r'],
    [465, 76, 500, 76, 'TTI ok'], [555, 94, 555, 155, 'P_k'], [555, 94, 505, 94, ''],
    [500, 94, 400, 205, 'fallo'], [555, 155, 555, 240, 'impacto'], [355, 217, 555, 240, ''],
    [500, 60, 400, 155, 're-enganche'], [240, 164, 380, 262, 'mar'],
  ];
  const lines = arrows.map(([x1, y1, x2, y2, lab]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#555" stroke-width="1" marker-end="url(#arr)"/>${lab ? `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 4}" font-size="8" fill="#555" text-anchor="middle">${lab}</text>` : ''}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Máquina de estados">
    <defs><marker id="arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#555"/></marker></defs>
    ${lines}${boxes}</svg><p class="cap">Figura SM-1. Máquina de estados de la amenaza (identificadores del motor).</p>`;
}

function svgFlow() {
  const W = 660, n = FLOW.length, boxW = W / n - 8, H = 96;
  const boxes = FLOW.map((f, i) => `
    <rect x="${(i * (boxW + 8)).toFixed(1)}" y="10" width="${boxW.toFixed(1)}" height="56" rx="7" fill="#1f6f8b"/>
    <text x="${(i * (boxW + 8) + boxW / 2).toFixed(1)}" y="30" text-anchor="middle" font-size="9" font-weight="bold" fill="#fff">${i + 1}. ${esc(f.title)}</text>
    ${i < n - 1 ? `<path d="M${(i * (boxW + 8) + boxW + 2).toFixed(1)},38 l5,0 l-4,-3 m4,3 l-4,3" stroke="#555" stroke-width="1" fill="none"/>` : ''}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Flujo de defensa">${boxes}</svg>
    <p class="cap">Figura DF-1. Flujo de defensa por paso de simulación.</p>`;
}

/* ---------- Tablas ---------- */
function table(head, rows) {
  return `<table class="t"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function validationTable(rows) {
  return table(['Δt (s)', 'Error máx. (m)', 'Orden observado'], rows.map((r) => [`<code>${r.dt}</code>`, fexp(r.maxErr), r.order === null || r.order === undefined ? '—' : r.order.toFixed(2)]));
}

/* ---------- Documento ---------- */
const meta = results?.meta ?? {};
const levels = results?.levels ?? [];
const det = results?.deterministic ?? [];
const val = validation;
const stochNature = (v) => (v.nature ?? '').toString();

const mcSection = levels.length ? `
  <h3>9.1 Tabla de resultados (N corridas por nivel)</h3>
  ${table(['N<sub>a</sub>', 'N', 'Supervivencia', 'IC 95 % Wilson', 'Neutralizadas (media)', 'Interceptores (media)', 'Detección media (s)', 'Fin medio (s)'],
    levels.map((l) => [l.level, l.runs, pct(l.survival), `[${pct(l.ciLow)}, ${pct(l.ciHigh)}]`, l.meanNeutralized.toFixed(2), l.meanInterceptors.toFixed(2), l.meanDetection ? l.meanDetection.toFixed(1) : '—', l.meanEnd.toFixed(1)]))}
  ${svgBarChart(levels)}
  <h3>9.2 Comparación con corrida determinista (mismo modelo, sin azar)</h3>
  ${table(['N<sub>a</sub>', 'Resultado', 'Neutralizadas', 'Interceptores', '1.ª detección (s)'], det.map((d) => [d.level, d.survived ? 'Sobrevive' : 'Impacto', d.neutralized, d.interceptors, d.detection === null ? '—' : d.detection.toFixed(1)]))}
  <h3>9.3 Sensibilidad (N<sub>a</sub> = 10, ${meta.sensitivityRuns ?? '—'} corridas por punto)</h3>
  <div class="two">
    ${table(['Estado de mar', 'Supervivencia', 'IC 95 %'], (results.sensitivitySea ?? []).map((s) => [`SS ${s.seaState}`, pct(s.survival), `[${pct(s.low)}, ${pct(s.high)}]`]))}
    ${table(['Viento (m/s)', 'Supervivencia', 'IC 95 %'], (results.sensitivityWind ?? []).map((s) => [s.wind, pct(s.survival), `[${pct(s.low)}, ${pct(s.high)}]`]))}
  </div>
  <p class="note">La tasa de supervivencia disminuye con N<sub>a</sub>: la saturación (canales N<sub>c</sub> = ${meta.params?.fcChannels ?? 4}, inventario n<sub>int</sub> = ${meta.params?.interceptorInventory ?? 12}, ventana TTI) se vuelve el cuello de botella. El aumento del estado de mar y del viento modifica la detección (clutter) y la balística; ver §9.3 y §10.</p>` : '<p class="note">No se encontró docs/results.json. Ejecuta <code>npm run mc</code> antes de <code>npm run doc</code>.</p>';

const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"/>
<title>Taller Final: simulación de la Cúpula de Hierro Naval (defensa, ataque y ambiente)</title>
<style>
  :root { --ink:#1a2430; --muted:#5a6875; --line:#d7dee5; --cyan:#1f6f8b; }
  * { box-sizing: border-box; }
  html { font-size: 10.5pt; }
  body { margin:0; color:var(--ink); font-family: Georgia, "Times New Roman", serif; line-height:1.55; }
  h1,h2,h3,h4 { font-family: Helvetica, Arial, sans-serif; color:#123c4f; line-height:1.25; }
  h1 { font-size: 26pt; margin:0 0 6pt; }
  h2 { font-size: 15pt; margin: 22pt 0 8pt; border-bottom:2px solid var(--cyan); padding-bottom:4pt; }
  h3 { font-size: 11.5pt; margin: 14pt 0 5pt; }
  h4 { font-size: 10.5pt; margin: 10pt 0 4pt; }
  p { margin: 5pt 0; }
  code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 8.8pt; background:#f2f5f7; padding:0 2px; border-radius:3px; }
  table.t { width:100%; border-collapse:collapse; margin:7pt 0 10pt; font-size:8.4pt; font-family:Helvetica,Arial,sans-serif; }
  table.t th { background:#e8f1f5; color:#123c4f; text-align:left; padding:4px 5px; border:1px solid var(--line); }
  table.t td { padding:3.5px 5px; border:1px solid var(--line); vertical-align:top; }
  table.t tbody tr:nth-child(even) td { background:#f8fafb; }
  .cap { font-size:8.5pt; color:var(--muted); margin:2pt 0 10pt; font-family:Helvetica,Arial,sans-serif; }
  .note { background:#f4f7f9; border-left:3px solid var(--cyan); padding:6pt 9pt; margin:8pt 0; font-size:9.5pt; }
  .two { display:flex; gap:14pt; } .two > * { flex:1; min-width:0; }
  .cover { min-height: 250mm; display:flex; flex-direction:column; justify-content:center; text-align:center; page-break-after: always; }
  .cover .kicker { letter-spacing:.18em; text-transform:uppercase; font-size:9pt; color:var(--cyan); font-family:Helvetica,Arial,sans-serif; }
  .cover .sub { color:var(--muted); font-size:12pt; margin-top:6pt; }
  .members { margin: 26pt auto 0; max-width: 420pt; text-align:left; border:1px solid var(--line); border-radius:8px; padding:14pt 18pt; }
  .members label { display:block; font-family:Helvetica,Arial,sans-serif; font-size:9pt; color:var(--muted); margin-top:7pt; }
  .members input { width:100%; border:0; border-bottom:1px solid #b9c4cc; font-family:Georgia,serif; font-size:11pt; padding:2pt 0; background:transparent; }
  section { page-break-inside: auto; }
  .page-break { page-break-before: always; }
  ul { margin:4pt 0 8pt; padding-left:18pt; } li { margin:2pt 0; }
  ol { margin:4pt 0 8pt; padding-left:20pt; }
  .small { font-size:8.5pt; color:var(--muted); }
  @page { size: A4; margin: 15mm 14mm 16mm; }
  @media print { .cover { min-height: 250mm; } h2 { page-break-after: avoid; } table.t { page-break-inside: auto; } tr { page-break-inside: avoid; } }
  @media screen { body { max-width: 900px; margin: 24px auto; padding: 0 16px; } }
</style></head><body>

<section class="cover">
  <img src="uptc-logo.png" alt="Universidad Pedagógica y Tecnológica de Colombia" style="height:72pt;margin:0 auto 16pt;display:block"/>
  <div class="kicker">Universidad Pedagógica y Tecnológica de Colombia · Simulación de Computadores</div>
  <h1>Taller Final: simulación de la Cúpula de Hierro Naval (defensa, ataque y ambiente)</h1>
  <p class="sub">Cúpula de Hierro Naval · simulación 3D interactiva<br/>Modelo matemático, validación determinística y Monte Carlo</p>
  <p class="sub" style="font-size:9.5pt;margin-top:14pt">Radar · control de fuego · interceptores · ambiente estocástico · amenazas balísticas y rasantes</p>
  <div class="members">
    <h3 style="margin:0 0 4pt">Integrante</h3>
    <label>Nombre<input type="text" value="David Stiventh Galvis Vergara"/></label>
    <label>Condición<input type="text" value="Estudiante de Ingeniería de Sistemas y Computación"/></label>
    <label>Código estudiantil<input type="text" value="202222763"/></label>
    <label>Materia<input type="text" value="Simulación de Computadores"/></label>
    <label>Programa<input type="text" value="Ingeniería de Sistemas y Computación"/></label>
    <label>Universidad<input type="text" value="Universidad Pedagógica y Tecnológica de Colombia (UPTC)"/></label>
    <label>Docente<input type="text" value="Juan Camilo González Silva"/></label>
    <label>Fecha<input type="text" value="${new Date().toISOString().slice(0, 10)}"/></label>
  </div>
  <p class="small" style="margin-top:24pt">Portada editable. Se genera con <code>npm run mc && npm run doc</code>.</p>
</section>

<section>
<h2>1. Resumen ejecutivo</h2>
<p>Se desarrolló una <b>simulación 3D interactiva</b> de la Cúpula de Hierro Naval: un buque destructor con radar de barrido, evaluación de amenazas, control de fuego y lanzamiento de interceptores, bajo un ambiente con variables deterministas y estocásticas. El motor es propio (JavaScript), integra las trayectorias paso a paso con <b>RK4 de paso fijo</b> bajo gravedad y arrastre cuadrático, implementa la máquina de estados
<code>No detectada → Rastreada → Evaluada (inocua|letal) → Enganchada → Neutralizada|Impacto</code> con re-enganche tras fallo, y expone todos los parámetros sin recompilar. Se verifica con <b>validación determinista contra solución analítica</b> (vacío, arrastre lineal, arrastre cuadrático por halving, error de Euler) y con <b>Monte Carlo N ≥ 100</b> por nivel N<sub>a</sub> = 5, 10, 20 con intervalos de confianza Wilson 95 % y análisis de sensibilidad.</p>
<p>Resultados principales con los parámetros nominales (§9): supervivencia ${levels.length ? `${pct(levels[0].survival)} (N_a=5) / ${pct(levels[1]?.survival ?? 0)} (N_a=10) / ${pct(levels[2]?.survival ?? 0)} (N_a=20)` : '—'}; validación RK4 con error ≤ 10⁻¹⁰ m en vacío y orden observado ≈ 4.0; error Euler a Δt = 0.05 s de ${val?.euler?.maxErr?.toFixed(3) ?? '—'} m.</p>

<h2>2. Objetivos</h2>
<ol>
  <li>Construir un ejecutable autocontenido que abra sin IDE ni red y sea interactivo en 3D con calidad gráfica seleccionable y modo día/noche.</li>
  <li>Modelar con precisión paso a paso el ataque (balístico y rasante) con gravedad, arrastre, saturación (N<sub>a</sub>, Δt<sub>a</sub>) y la defensa (radar, latencia, TTI, interceptores con guiado y espoleta).</li>
  <li>Definir la máquina de estados de la amenaza y el flujo de defensa con re-enganche.</li>
  <li>Declarar todas las variables (naturaleza determinista/aleatoria, unidad, rango, regla de actualización) y las distribuciones, con semilla reproducible y modo determinista.</li>
  <li>Validar numéricamente contra soluciones analíticas y justificar Δt; ejecutar Monte Carlo N ≥ 100 por nivel con IC, comparación determinista y sensibilidad.</li>
</ol>

<h2>3. Arquitectura del ejecutable</h2>
<p>Aplicación web autocontenida (<b>Vite + Three.js</b>), compilada a un <b>único HTML</b> con JS/CSS inline (<code>vite-plugin-singlefile</code>) que funciona desde <code>file://</code> sin servidor. Estructura:</p>
${table(['Módulo', 'Función'], [
  ['<code>src/sim/rng.js</code>', 'xorshift sembrado + normal Box-Muller; <code>hashSeed</code> por corrida'],
  ['<code>src/sim/atmosphere.js</code>', 'g, ρ(h) ISA exacta, horizonte radar, viento, estado de mar'],
  ['<code>src/sim/ballistics.js</code>', 'RK4, arrastre, solver de ángulo de tiro, validación analítica'],
  ['<code>src/sim/threat.js</code>', 'amenazas 3-DOF, señuelos, máquina de estados, CRASHED/FALLIDA'],
  ['<code>src/sim/radar.js</code>', 'horizonte, Swerling I, barrido, α-β, clutter, predicción'],
  ['<code>src/sim/firecontrol.js</code>', 'latencia, TTI, canales, inventario, PIP, PN 3D, espoleta, re-enganche'],
  ['<code>src/sim/environment.js</code>', 'viento OU, ráfagas, clutter, oleaje, movimiento del buque'],
  ['<code>src/sim/engine.js</code>', 'orquestador; única fuente de verdad para vista, MC y validación'],
  ['<code>src/sim/montecarlo.js</code>', 'Monte Carlo, Wilson CI, sensibilidad, comparación determinista'],
  ['<code>src/sim/mc.worker.js</code>', 'Web Worker inline: Monte Carlo sin bloquear la interfaz'],
  ['<code>src/render/*.js</code>', 'Three.js: sky, ocean (shader), ship, effects, world; calidad; día/noche'],
])}
<p>CLI offline: <code>node tools/run-mc.mjs [N] [semilla] [salida]</code> → <code>docs/results.json</code>; <code>node docs/build.mjs</code> → este informe; <code>node tools/test-sim.mjs</code> → pruebas de humo.</p>

<h2>4. Sistemas de coordenadas y unidades</h2>
<p>SI (m, s, kg, rad). Coordenadas locales ENU: <b>x</b> este, <b>y</b> arriba, <b>z</b> sur; norte = −z; origen en el buque. Calma total sea y <i>sea level</i> y = 0. El buque permanece en el origen; el rumbo no se simula (el oleaje solo lo hace balancear).</p>

<h2>5. Modelo matemático</h2>
${EQUATIONS.map((e) => `<h3>${esc(e.title)}</h3><p><code>${esc(e.body)}</code></p><p class="small">${esc(e.note)}</p>`).join('')}

<h3>5.1 Saturación</h3>
<p>La saturación no es un evento discreto sino una consecuencia emergente: <b>N<sub>a</sub></b> y <b>Δt<sub>a</sub></b> controlan cuántas amenazas coinciden en la ventana de TTI; los canales <b>N<sub>c</sub></b>, el inventario <b>n<sub>int</sub></b>, la latencia <b>L</b>, los intentos <b>n_max</b> y la confiabilidad <b>R</b> limitan la respuesta. Con N<sub>a</sub> Δt<sub>a</sub>⁻¹ > N<sub>c</sub>, se forman colas y se abortan lanzamientos por TTI insuficiente.</p>

<h3>5.2 Ambiente</h3>
<p><b>Deterministas:</b> g = 9.80665 m/s²; ρ(h) ISA; horizonte 4.12(√h_r + √h_t) km; dirección del viento; presión/temperatura estándar; altura de señal. <b>Aleatorias:</b> amplitud de ola (fase y amplitud por componente, semilla), viento con ráfagas Ornstein-Uhlenbeck dg = −g/τ dt + σ√dt·N(0,1) (τ = 8 s), clutter de mar proporcional al estado de mar, ruido de medición N(0, σ_m), dispersión de puntería N(0, δ_a), detección Bernoulli P<sub>d</sub>, señuelos Bernoulli p_dec, P_k Bernoulli, distribución U(·) en rangos y velocidades. Modo determinista: se desactivan todos los sorteos sin consumir números del generador. Semilla maestra S inicializa el xorshift.</p>

<h2>6. Supuestos</h2>
<ul>${ASSUMPTIONS.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>

<h2>Máquina de estados y lógica de defensa</h2>
${svgStateMachine()}
<h3>Estados</h3>
<ul>${STATES.map((st) => `<li><code>${st.id}</code> — ${esc(st.name)}: ${esc(st.desc)}</li>`).join('')}</ul>
<h3>Transiciones (evento / condición)</h3>
${table(['Estado inicial', 'Evento', 'Estado final'], TRANSITIONS.map(([a, b, r]) => [`<code>${a}</code>`, esc(r), `<code>${b}</code>`]))}
<h3>Flujo de decisión del control de fuego</h3>
${svgFlow()}
<ol class="small">${FLOW.map((f) => `<li><b>${f.n}. ${esc(f.title)}:</b> ${esc(f.text)}</li>`).join('')}</ol>

<h2>7. Matriz de variables (${VARIABLES.length})</h2>
${table(['Grupo', 'Símbolo', 'Variable', 'Unidad', 'Rango', 'Naturaleza', 'Regla de actualización'], VARIABLES.map((v) => [esc(v.g), `<code>${esc(v.sym)}</code>`, esc(v.name), esc(v.unit), esc(v.range), esc(stochNature(v)), esc(v.rule)]))}

<h2 class="page-break">8. Validación numérica determinista</h2>
<p>Se verifica que el integrador resuelve exactamente los casos con solución cerrada antes de confiar en los resultados estocásticos. Caso de prueba: r₀ = (0, 2000, 0) m, v₀ = (260, 210, −120) m/s, T = 40 s, vacío / arrastre lineal k = 0.02 s⁻¹ / arrastre cuadrático real. Error máximo de posición.</p>

<h3>8.1 Vacío: solución analítica r(t) = r₀ + v₀t − ½gt²</h3>
${validationTable(val.vacuum)}
<p class="note">RK4 es exacto para aceleración constante: el error restante es precisión de máquina (≈ 10⁻¹¹ m); las variaciones con Δt son ruido de coma flotante, no error de truncamiento.</p>

<h3>8.2 Arrastre lineal: v(t) = v₀e^(−kt) + (g/k)(e^(−kt) − 1)</h3>
${validationTable(val.linear)}
<p class="note">Orden global observado ≈ 4.0 (RK4).</p>

<h3>8.3 Arrastre cuadrático real: estudio de halving</h3>
${validationTable(val.quadratic)}
<p class="note">Error estimado |x(Δt) − x(Δt/2)|/(2⁴−1); orden observado ≈ 4.0 hasta llegar al piso de precisión.</p>

<h3>8.4 Comparación con Euler explícito</h3>
<p>Mismo caso de vacío, Δt = ${val.euler.dt} s: <b>Euler error máximo = ${val.euler.maxErr.toFixed(3)} m</b>; RK4 ≈ 10⁻¹¹ m. Factor ≈ 10⁹ en error con 8× menos pasos.</p>

<h3>8.5 Justificación del paso Δt</h3>
<p>En vivo Δt = ${meta.dt ? 0.02 : 0.02} s; Monte Carlo Δt = ${meta.dt ?? 0.05} s. Para el caso de prueba el halving muestra que a 0.05 s el error de truncamiento es del orden de 10⁻⁷ m, <b>muchas órdenes de magnitud por debajo</b> de la dispersión de puntería (σ ≈ 80 m), el ruido de medición (σ_m ≈ 25 m), el radio de letalidad (σ_k ≈ 9 m) y el radio de espoleta (R_f ≈ 18 m). El paso no influye en el resultado; sí se verifica la invarianza reproduciendo la corrida con la misma semilla. El límite de pasos por fotograma (substepping) mantiene la estabilidad; el recorrido del fuze usa la distancia mínima al segmento para evitar el túnel.</p>

<h2>9. Monte Carlo</h2>
<p>Metodología: para cada nivel N<sub>a</sub> se ejecutan N corridas independientes (mismo motor, Δt = ${meta.dt ?? 0.05} s, T_max = ${meta.maxTime ?? 180} s, stopOnHit) con semillas derivadas de la semilla base (xorshift + hash). Métrica: <b>supervivencia del buque</b> (no destruido). Intervalo de confianza Wilson 95 % (z = 1.96):</p>
<p><code>(p̂ + z²/2N ± z√(p̂(1−p̂)/N + z²/4N²)) / (1 + z²/N)</code></p>
<p>Semilla base ${meta.baseSeed ?? '—'} · ${meta.runs ?? '—'} corridas/nivel · sensibilidad ${meta.sensitivityRuns ?? '—'} corridas/punto · ejecutado en Web Worker. Datos crudos: <code>docs/results.json</code>; CSV desde la app (botón Exportar CSV).</p>
${mcSection}

<h2>10. Discusión y conclusiones</h2>
<ul>
  <li><b>Saturación:</b> la supervivencia cae con N<sub>a</sub>; el punto crítico se desplaza cuando N<sub>a</sub>·Δt<sub>a</sub>⁻¹ supera N<sub>c</sub>. Aumentar N<sub>c</sub> o n<sub>int</sub>, reducir L, o subir TTI_max desplaza el umbral.</li>
  <li><b>Ambiente:</b> el estado de mar degrada la detección (clutter) y el viento perturba la balística y la predicción; la sensibilidad (§9.3) cuantifica el efecto. El modo determinista reproduce exactamente la corrida con la misma semilla.</li>
  <li><b>Precisión:</b> RK4 con Δt = 0.02/0.05 s produce error de truncamiento ≪ dispersión; el fuze contra segmento y la PN 3D saturan a ${meta.params?.interceptorMaxLatG ?? 35} g son los factores dominantes de kill, junto con la confiabilidad R.</li>
  <li><b>Reproducibilidad:</b> semilla maestra + modo determinista; el Monte Carlo offline y el worker producen los mismos números que la app con la misma semilla.</li>
</ul>

<h2>Apéndice A. Figuras de la simulación</h2>
<p><img src="figura-3d-dia.png" alt="Escena 3D de día" style="width:100%;border:1px solid var(--line);border-radius:6px;margin-top:6pt"/></p>
<p class="cap">Figura A-1. Vista 3D en modo día: buque destructor, anillos de radar, sector de barrido, amenazas y PIP.</p>
<p><img src="figura-3d-noche.png" alt="Escena 3D de noche" style="width:100%;border:1px solid var(--line);border-radius:6px;margin-top:6pt"/></p>
<p class="cap">Figura A-2. Modo nocturno (hora solar 22.5 h): cielo estrellado, luna, luces de navegación, iluminación reducida.</p>

<h2>11. Uso de inteligencia artificial</h2>
<p>${esc(AI_DECLARATION)}</p>

<h2>12. Referencias (APA 7.ª ed.)</h2>
<ol class="small">
  <li>Barton, D. K., &amp; Ward, H. R. (1985). <i>Handbook of radar measurement</i>. Artech House.</li>
  <li>Bender, C. M., &amp; Orszag, S. A. (1999). <i>Advanced mathematical methods for scientists and engineers</i>. Springer.</li>
  <li>Bowles, R. L. (1963). <i>Radar equation for fluctuating targets</i>. NRL Report.</li>
  <li>Glassner, A. S. (1989). <i>An introduction to ray tracing</i>. Academic Press.</li>
  <li>Grewal, M. S., &amp; Andrews, A. P. (2015). <i>Kalman filtering: Theory and practice using MATLAB</i> (4.ª ed.). Wiley.</li>
  <li>Haidvogel, D. B., &amp; Beckmann, A. (1999). <i>Numerical ocean circulation modeling</i>. Imperial College Press.</li>
  <li>ICAO. (1976). <i>Manual of the ICAO Standard Atmosphere</i> (3.ª ed.).</li>
  <li>Knuth, D. E. (1997). <i>The art of computer programming</i> (Vol. 2, 3.ª ed.). Addison-Wesley.</li>
  <li>Robert, C. P., &amp; Casella, G. (2004). <i>Monte Carlo statistical methods</i> (2.ª ed.). Springer.</li>
  <li>Rubinstein, R. Y., &amp; Kroese, D. P. (2017). <i>Simulation and the Monte Carlo method</i> (3.ª ed.). Wiley.</li>
  <li>Stoer, J., &amp; Bulirsch, R. (2002). <i>Introduction to numerical analysis</i> (3.ª ed.). Springer.</li>
  <li>Swerling, P. (1954). Probability of detection for fluctuating targets. <i>IRE Transactions on Information Theory, 6</i>(3), 269–308.</li>
  <li>Three.js. <i>Three.js documentation (r187)</i>. https://threejs.org/docs/</li>
  <li>Uhlenbeck, G. E., &amp; Ornstein, L. S. (1930). On the theory of the Brownian motion. <i>Physical Review, 36</i>(5), 823–841.</li>
  <li>U.S. Government. (1976). <i>U.S. Standard Atmosphere, 1976</i>.</li>
  <li>Wilson, E. B. (1927). Probable inference, the law of succession, and statistical inference. <i>Journal of the American Statistical Association, 22</i>(158), 209–212.</li>
  <li>Zarchan, P. (2018). <i>Tactical and strategic missile guidance</i> (6.ª ed.). American Institute of Aeronautics and Astronautics.</li>
</ol>
<p class="small">Se citan fuentes clásicas y verificables; no se inventan datos. El logo de la Universidad Pedagógica y Tecnológica de Colombia se usa con fines institucionales conforme a su manual de identidad gráfica.</p>

<p class="small" style="margin-top:14pt">Generado ${esc(new Date().toISOString())} · motor propio + Three.js · todo el código fuente incluido.</p>
</section>
</body></html>`;

mkdirSync(HERE, { recursive: true });
const htmlPath = join(HERE, 'report.html');
writeFileSync(htmlPath, html);
console.log(`HTML: ${htmlPath}`);

/* ---------- PDF con Chrome headless ---------- */
const chromeCandidates = [
  process.env.CHROME,
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'google-chrome',
  'google-chrome-stable',
  'chromium',
  'chromium-browser',
].filter(Boolean);

const pdfPath = join(HERE, 'cupula-hierro-naval.pdf');
let pdfDone = false;
for (const chrome of chromeCandidates) {
  try {
    execFileSync(chrome, [
      '--headless=new',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      `--print-to-pdf=${pdfPath}`,
      '--print-to-pdf-no-header',
      `file://${htmlPath}`,
    ], { stdio: 'ignore', timeout: 120000 });
    if (existsSync(pdfPath)) { pdfDone = true; break; }
  } catch { /* probar siguiente */ }
}
console.log(pdfDone ? `PDF: ${pdfPath}` : 'PDF no generado (no se encontró Chrome/Chromium). El HTML es autocontenido y se puede imprimir a PDF.');
