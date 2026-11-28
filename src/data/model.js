// Contenido del modelo: variables, ecuaciones, supuestos, máquina de estados,
// flujo de defensa y declaración de uso de IA. Se usa en la app y en el informe.
export const VARIABLES = [
  { g: 'Atmósfera', sym: 'g', name: 'Gravedad estándar', unit: 'm/s²', range: '9.80665', nature: 'Determinista', rule: 'Constante' },
  { g: 'Atmósfera', sym: 'ρ(h)', name: 'Densidad del aire (ISA)', unit: 'kg/m³', range: '0.018–1.225', nature: 'Determinista', rule: 'Troposfera: ρ₀(1−2.25577·10⁻⁵h)^4.2559; estratosfera: 0.36391e^(−(h−11000)/6341.62)' },
  { g: 'Atmósfera', sym: 'w', name: 'Vector viento', unit: 'm/s', range: '0–20', nature: 'Aleatoria', rule: 'Dirección fija + ráfaga OU: dg = −g/τ dt + σ√dt·N(0,1)' },
  { g: 'Atmósfera', sym: 'H_s', name: 'Altura significativa de ola', unit: 'm', range: '0.05–3.5', nature: 'Determinista (mar)', rule: 'H_s = 0.05 + 0.32·SS^1.35' },
  { g: 'Atmósfera', sym: 'R_h', name: 'Horizonte radar', unit: 'km', range: '10–60', nature: 'Determinista', rule: 'R_h = 4.12(√h_r + √h_t)' },
  { g: 'Ataque', sym: 'N_a', name: 'Número de amenazas', unit: '—', range: '1–24', nature: 'Decisión', rule: 'Parámetro de escenario' },
  { g: 'Ataque', sym: 'Δt_a', name: 'Intervalo entre lanzamientos', unit: 's', range: '0.4–3.0', nature: 'Decisión', rule: 't_k = t_0 + k·Δt_a' },
  { g: 'Ataque', sym: 'f_b', name: 'Fracción balística', unit: '—', range: '0–1', nature: 'Decisión', rule: 'Tipo de amenaza por muestreo Bernoulli' },
  { g: 'Ataque', sym: 'R_b', name: 'Alcance de lanzamiento balístico', unit: 'km', range: '15–24', nature: 'Aleatoria', rule: 'U(R_min, R_max)' },
  { g: 'Ataque', sym: 'R_s', name: 'Alcance de lanzamiento rasante', unit: 'km', range: '26–34', nature: 'Aleatoria', rule: 'U(R_min, R_max)' },
  { g: 'Ataque', sym: 'v_s', name: 'Velocidad del misil rasante', unit: 'm/s', range: '285–320', nature: 'Aleatoria', rule: 'U(v_min, v_max)' },
  { g: 'Ataque', sym: 'h_s', name: 'Altura de crucero rasante', unit: 'm', range: '8–18', nature: 'Aleatoria', rule: 'U(h_min, h_max)' },
  { g: 'Ataque', sym: 'C_d', name: 'Coeficiente de arrastre', unit: '—', range: '0.22–0.28', nature: 'Determinista', rule: 'Por tipo de amenaza' },
  { g: 'Ataque', sym: 'A', name: 'Área de referencia', unit: 'm²', range: '0.055–0.07', nature: 'Determinista', rule: 'Por tipo de amenaza' },
  { g: 'Ataque', sym: 'm', name: 'Masa de la amenaza', unit: 'kg', range: '340–620', nature: 'Determinista', rule: 'Por tipo de amenaza' },
  { g: 'Ataque', sym: 'σ_RCS', name: 'Sección radar', unit: 'm²', range: '0.12–0.5', nature: 'Determinista', rule: 'Por tipo de amenaza' },
  { g: 'Ataque', sym: 'δ_a', name: 'Dispersión de puntería', unit: 'm', range: '70–90', nature: 'Aleatoria', rule: 'N(0, δ_a) por eje' },
  { g: 'Ataque', sym: 'p_dec', name: 'Probabilidad de señuelo', unit: '—', range: '0–0.3', nature: 'Aleatoria', rule: 'Bernoulli(p_dec); desvío U(1.4, 3.2) km' },
  { g: 'Radar', sym: 'R_max', name: 'Alcance nominal del radar', unit: 'km', range: '10–80', nature: 'Decisión', rule: 'Parámetro de diseño' },
  { g: 'Radar', sym: 'h_m', name: 'Altura del mástil', unit: 'm', range: '5–40', nature: 'Decisión', rule: 'Parámetro de diseño' },
  { g: 'Radar', sym: 'ω_s', name: 'Velocidad de barrido', unit: 'rpm', range: '10–120', nature: 'Decisión', rule: 'Periodo T = 60/ω_s' },
  { g: 'Radar', sym: 'θ_b', name: 'Ancho de haz', unit: '°', range: '1–5', nature: 'Determinista', rule: 'Parámetro de antena' },
  { g: 'Radar', sym: 'SNR₀', name: 'SNR a distancia de referencia', unit: 'dB', range: '20–34', nature: 'Determinista', rule: 'SNR(R) = SNR₀ − 40log₁₀(R/R₀)' },
  { g: 'Radar', sym: 'P_fa', name: 'Probabilidad de falsa alarma', unit: '—', range: '10⁻⁸–10⁻⁴', nature: 'Determinista', rule: 'Parámetro del detector' },
  { g: 'Radar', sym: 'P_d', name: 'Probabilidad de detección', unit: '—', range: '0–1', nature: 'Aleatoria', rule: 'Swerling I: P_d = P_fa^(1/(1+SNR))' },
  { g: 'Radar', sym: 'N_max', name: 'Pistas simultáneas', unit: '—', range: '8–64', nature: 'Decisión', rule: 'Límite del trazador' },
  { g: 'Radar', sym: 'σ_m', name: 'Ruido de medición', unit: 'm', range: '0–25', nature: 'Aleatoria', rule: 'N(0, σ_m) por coordenada' },
  { g: 'Defensa', sym: 'N_c', name: 'Canales de control de fuego', unit: '—', range: '1–8', nature: 'Decisión', rule: 'Enganches simultáneos' },
  { g: 'Defensa', sym: 'L', name: 'Latencia de designación', unit: 's', range: '0–5', nature: 'Decisión', rule: 't_lanzamiento = t_designación + L' },
  { g: 'Defensa', sym: 'TTI', name: 'Tiempo hasta impacto', unit: 's', range: '0–120', nature: 'Calculada', rule: 'TTI = t_impacto_previsto − t' },
  { g: 'Defensa', sym: 'TTI_min', name: 'Umbral mínimo de TTI', unit: 's', range: '3–15', nature: 'Decisión', rule: 'No se lanza si TTI < TTI_min' },
  { g: 'Defensa', sym: 'TTI_max', name: 'Umbral máximo de TTI', unit: 's', range: '10–60', nature: 'Decisión', rule: 'No se lanza si TTI > TTI_max' },
  { g: 'Defensa', sym: 'n_int', name: 'Inventario de interceptores', unit: '—', range: '2–40', nature: 'Decisión', rule: 'Se decrementa en cada lanzamiento' },
  { g: 'Defensa', sym: 'n_max', name: 'Intentos por amenaza', unit: '—', range: '1–4', nature: 'Decisión', rule: 'Re-enganche si falla y n < n_max' },
  { g: 'Interceptor', sym: 'v_i', name: 'Velocidad máxima del interceptor', unit: 'm/s', range: '400–1400', nature: 'Decisión', rule: 'Perfil boost + sostenimiento' },
  { g: 'Interceptor', sym: 'a_boost', name: 'Aceleración de boost', unit: 'm/s²', range: '100–300', nature: 'Decisión', rule: 'v(t) = min(v_max, a_boost·t)' },
  { g: 'Interceptor', sym: 'a_lat', name: 'Aceleración lateral máxima', unit: 'g', range: '15–50', nature: 'Decisión', rule: 'Satura el comando PN' },
  { g: 'Interceptor', sym: 'R_f', name: 'Radio de espoleta', unit: 'm', range: '8–40', nature: 'Decisión', rule: 'Detonación si d_min ≤ R_f' },
  { g: 'Interceptor', sym: 'σ_k', name: 'Radio de letalidad', unit: 'm', range: '3–30', nature: 'Decisión', rule: 'P_k = R·exp(−(d/σ_k)²)' },
  { g: 'Interceptor', sym: 'R', name: 'Confiabilidad del misil', unit: '—', range: '0.5–1.0', nature: 'Decisión', rule: 'Factor de P_k' },
  { g: 'Buque', sym: 'r_hit', name: 'Radio de impacto al buque', unit: 'm', range: '40–200', nature: 'Decisión', rule: 'Impacto si d_segmento ≤ r_hit' },
  { g: 'Buque', sym: 'r_let', name: 'Radio de evaluación letal', unit: 'm', range: '50–1000', nature: 'Decisión', rule: 'Letal si |PIP| ≤ r_let' },
  { g: 'Simulación', sym: 'Δt', name: 'Paso de integración', unit: 's', range: '0.005–0.1', nature: 'Decisión', rule: 'RK4 fijo; validado por halving' },
  { g: 'Simulación', sym: 'T_max', name: 'Horizonte de simulación', unit: 's', range: '60–300', nature: 'Decisión', rule: 'Corte por tiempo' },
  { g: 'Simulación', sym: 'S', name: 'Semilla maestra', unit: '—', range: '0–2³²−1', nature: 'Decisión', rule: 'Inicializa el generador xorshift' },
  { g: 'Monte Carlo', sym: 'N', name: 'Corridas por nivel', unit: '—', range: '100–1000', nature: 'Decisión', rule: 'Muestras independientes' },
  { g: 'Monte Carlo', sym: 'p̂', name: 'Tasa de supervivencia', unit: '—', range: '0–1', nature: 'Estimada', rule: 'p̂ = éxitos/N' },
  { g: 'Monte Carlo', sym: 'IC', name: 'Intervalo de confianza Wilson 95 %', unit: '—', range: '0–1', nature: 'Estimada', rule: 'Centro y semi-ancho con z = 1.96' },
];

export const EQUATIONS = [
  {
    title: 'Densidad atmosférica (ISA)',
    body: 'ρ(h) = ρ₀ (1 − 2.25577·10⁻⁵ h)^4.2559  para 0 ≤ h ≤ 11 km;  ρ(h) = 0.36391 e^(−(h−11000)/6341.62) para 11 < h < 30 km.',
    note: 'Se evalúa la expresión exacta (no una tabla interpolada) para conservar la suavidad que exige RK4.',
  },
  {
    title: 'Ecuación de movimiento de la amenaza',
    body: 'dr/dt = v,   dv/dt = −g ĵ − (ρ C_d A / 2m) |v − w| (v − w)',
    note: 'Arrastre cuadrático con viento; el misil rasante añade un piloto automático de rumbo y altura con aceleración lateral limitada a 48 m/s².',
  },
  {
    title: 'Integración RK4',
    body: 's_{n+1} = s_n + (Δt/6)(k₁ + 2k₂ + 2k₃ + k₄),   k_j = f(t + c_j Δt, s_n + Δt Σ a_{ji} k_i)',
    note: 'Paso fijo de 0.02 s en vivo y 0.05 s en Monte Carlo; error global O(Δt⁴) verificado por halving.',
  },
  {
    title: 'Horizonte radar',
    body: 'R_h = 4.12 (√h_radar + √h_blanco)   [km, h en m]',
    note: 'Modelo de tierra de 4/3. Un blanco rasante a 10 m es visible a ~30.5 km con mástil de 18 m.',
  },
  {
    title: 'Detección Swerling I',
    body: 'SNR(R) = SNR₀ − 40 log₁₀(R/R₀);   P_d = P_fa^{1/(1+SNR)}',
    note: 'La probabilidad de detección se evalúa por barrido y se compara con un número aleatorio reproducible.',
  },
  {
    title: 'Seguimiento y predicción',
    body: 'x̂_{k+1} = x̂_k + v̂_k T;   x̂ ← x̂ + α(x_med − x̂);   v̂ ← v̂ + (β/T)(x_med − x̂)',
    note: 'Filtro α-β para rasantes y predicción balística con el mismo integrador para amenazas balísticas.',
  },
  {
    title: 'Solución del punto de intercepción (PIP)',
    body: 'PIP = P_threat(t + t_go);   t_go = |PIP − P_interceptor| / v̄_i;   iterar hasta |Δt_go| < 0.05 s',
    note: 'Método de disparo (shooting method) con perfil de velocidad del interceptor; se rechaza si TTI < TTI_min o el PIP está bajo 15 m.',
  },
  {
    title: 'Navegación proporcional 3D',
    body: 'a = N V_c (ω × r̂),   ω = (r × v_rel)/|r|²,   |a| ≤ a_lat',
    note: 'El interceptor compensa la gravedad y limita la tasa de giro a 0.9 rad/s.',
  },
  {
    title: 'Espoleta y letalidad',
    body: 'detona si d_min(segmento, blanco) ≤ R_f;   P_k = R exp(−(d/σ_k)²)',
    note: 'La distancia se calcula al segmento recorrido en cada paso para evitar el túnel de integración.',
  },
  {
    title: 'Saturación',
    body: 'amenazas activas ≤ N_c + n_int;   lanzamientos ≤ n_int;   intentos ≤ n_max',
    note: 'La saturación emerge de N_a y Δt_a: con más amenazas simultáneas se agotan canales, inventario y ventanas de TTI.',
  },
  {
    title: 'Supervivencia Monte Carlo',
    body: 'p̂ = (1/N) Σ 1{buque no destruido};   IC₉₅ Wilson = (p̂ + z²/2N ± z√(p̂(1−p̂)/N + z²/4N²)) / (1 + z²/N)',
    note: 'z = 1.96. Se reportan N = 100–200 corridas por nivel y análisis de sensibilidad a mar y viento.',
  },
];

export const ASSUMPTIONS = [
  'Tierra esférica con refracción estándar 4/3 para el horizonte radar; el teatro es local (≤ 40 km) y plano para la dinámica.',
  'Atmósfera ISA sin viento vertical; el viento horizontal varía con ráfagas OU de tiempo de correlación 8 s.',
  'Amenazas puntuales 3-DOF sin actitud ni sustentación; el balístico es no guiado y el rasante sigue un piloto automático de rumbo/altura.',
  'El radar entrega mediciones con ruido gaussiano y detecciones Bernoulli; la evaluación de letalidad usa la pista estimada, no la verdad.',
  'El control de fuego tiene latencia fija, canales finitos, inventario finito y ventana de TTI; no hay recarga durante el escenario.',
  'El interceptor es un misil de velocidad creciente con PN 3D, autopiloto idealizado y espoleta de proximidad; no se modela el seeker.',
  'La detonación se evalúa con la distancia mínima al segmento del paso, y el kill es Bernoulli con P_k dependiente de la distancia.',
  'El buque se considera fuera de servicio con el primer impacto; la hidrodinámica del casco no se simula, solo el oleaje visual.',
  'Las olas y el viento afectan la detección (clutter) y el movimiento visual del buque; no modifican la balística del interceptor.',
  'Todas las variables aleatorias usan un generador xorshift sembrado: la misma semilla reproduce exactamente la corrida.',
];

export const STATES = [
  { id: 'NO_DETECTADA', name: 'No detectada', desc: 'La amenaza vuela pero el radar aún no confirmó una pista.' },
  { id: 'RASTREADA', name: 'Rastreada', desc: 'Dos o más ecos confirman la pista; se estima posición y velocidad.' },
  { id: 'EVALUADA_INOCUA', name: 'Evaluada · inocua', desc: 'El impacto previsto cae fuera del radio letal; no se engage.' },
  { id: 'EVALUADA_LETAL', name: 'Evaluada · letal', desc: 'El PIP cae dentro del radio letal; pasa a designación.' },
  { id: 'ENGANCHADA', name: 'Enganchada', desc: 'Interceptor asignado y en vuelo; puede fallar y re-engancharse.' },
  { id: 'NEUTRALIZADA', name: 'Neutralizada', desc: 'La espoleta detona y P_k supera el sorteo; amenaza eliminada.' },
  { id: 'IMPACTO', name: 'Impacto', desc: 'La amenaza alcanza el buque; el buque queda fuera de servicio.' },
  { id: 'FALLIDA', name: 'Fallida (mar)', desc: 'La amenaza cae al mar o sale de la zona sin impacto.' },
];

export const TRANSITIONS = [
  ['NO_DETECTADA', 'RASTREADA', '2 ecos confirmados (Pd acumulada)'],
  ['RASTREADA', 'EVALUADA_LETAL', 'PIP dentro de r_let'],
  ['RASTREADA', 'EVALUADA_INOCUA', 'PIP fuera de r_let'],
  ['EVALUADA_INOCUA', 'EVALUADA_LETAL', 'Re-evaluación con histéresis (2 pistas)'],
  ['EVALUADA_LETAL', 'ENGANCHADA', 'Designación + latencia + TTI en ventana'],
  ['ENGANCHADA', 'NEUTRALIZADA', 'Detonación con d ≤ R_f y sorteo P_k'],
  ['ENGANCHADA', 'EVALUADA_LETAL', 'Fallo de intercepción (re-enganche)'],
  ['EVALUADA_LETAL', 'IMPACTO', 'La amenaza alcanza el buque'],
  ['Cualquiera', 'FALLIDA', 'Caída al mar o fuera de zona'],
];

export const FLOW = [
  { n: 1, title: 'Lanzamiento', text: 'N_a amenazas separadas Δt_a; balísticas con solver de ángulo de tiro y rasantes con crucero a 8–18 m.' },
  { n: 2, title: 'Propagación', text: 'RK4 con gravedad, arrastre cuadrático, viento ISA/OU y piloto automático del rasante.' },
  { n: 3, title: 'Barrido radar', text: 'Cada T = 60/ω_s s se evalúa horizonte, SNR y P_d; se generan ecos con ruido y clutter de mar.' },
  { n: 4, title: 'Seguimiento', text: 'Dos ecos confirman pista; filtro α-β o predicción balística; se estima el PIP y el TTI.' },
  { n: 5, title: 'Evaluación', text: 'Si |PIP| ≤ r_let la amenaza es letal; si no, inocua. La evaluación se revisa con histéresis.' },
  { n: 6, title: 'Designación', text: 'Se elige el TTI más corto, se respeta la latencia L, los canales N_c, el inventario y la ventana TTI.' },
  { n: 7, title: 'Intercepción', text: 'PIP por shooting method, PN 3D, espoleta de proximidad y P_k; si falla, re-enganche hasta n_max.' },
  { n: 8, title: 'Resolución', text: 'Neutralizada, impacto o caída al mar; se actualiza la bitácora y las métricas.' },
];

export const AI_DECLARATION = `Este trabajo se desarrolló con asistencia de inteligencia artificial (OpenCode + modelos de lenguaje) para la generación de código, la revisión de la física, la redacción del informe y la preparación de figuras. Todas las decisiones de modelado, los parámetros, los resultados y las conclusiones fueron verificados por los autores con pruebas ejecutables (validación analítica, halving y Monte Carlo). El código y los datos generados son reproducibles a partir de la semilla incluida. Los autores asumen la responsabilidad total del contenido.`;
