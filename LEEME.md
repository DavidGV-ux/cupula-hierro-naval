# Cúpula de Hierro Naval — LEEME

Simulación **3D interactiva** de defensa antimisil para el Taller Final de Simulación de Computadores.
Un destructor con radar de barrido, evaluación de amenazas, control de fuego e interceptores, bajo ambiente
determinista + estocástico. Motor propio en JavaScript; renderizado con Three.js; **sin modelos externos, sin red**.

## Requisitos

**Para ejecutar el ejecutable autocontenido:** un navegador moderno con WebGL 2
(Chrome / Edge / Firefox / Safari). Nada más. No se necesita IDE, Node ni conexión a internet.
Probado en Chrome 158 headless (WebGL2) y navegadores de escritorio.

**Para reconstruir desde el código fuente:** Node.js ≥ 18 y npm. (Solo para `npm run build`, `npm run mc`, `npm run doc`.)

## Ejecución (máquina limpia, sin IDE)

### Opción A — ejecutable único (recomendada)

1. Abre `dist/index.html` con doble clic (o arrastra al navegador).
2. No requiere servidor local; el JavaScript, el CSS y los shaders van inline (`vite-plugin-singlefile`).
3. Si el navegador restringe `file://`, sirve la carpeta: `npx serve dist` o `python3 -m http.server -d dist`.

### Opción B — paquete de entrega

Abre `ENTREGA/CupulaDeHierroNaval.html`. Documento técnico: `ENTREGA/documento.pdf`. Fuente: `ENTREGA/fuente.zip`.

### Opción C — reconstruir desde fuente

```bash
cd app
npm ci                 # o: npm install
npm run build          # genera dist/index.html (único archivo, offline)
npm run preview        # opcional: http://127.0.0.1:4173
# desarrollo:
npm run dev            # http://127.0.0.1:5173
```

## Ejemplo de ejecución (valores por defecto)

1. Abrir el ejecutable. Aparece la pantalla de introducción.
2. Pulsar **Iniciar simulación** (o **Espacio**).
3. Por defecto: `N_a = 10`, `Δt_a = 1.6 s`, mezcla 45 % balística, mar `SS=3`, viento `5 m/s`, semilla `2026`,
   modo estocástico, hora solar `16.2 h`, `N_c = 4`, inventario `12`, latencia `1.4 s`, `TTI_max = 30 s`,
   interceptor `900 m/s`, espoleta `18 m`, `σ_k = 9 m`, `R = 0.92`.
4. Se lanzan amenazas cada `Δt_a` s; el radar confirma pistas (~T+3 s); las letales se enganchan; el resultado
   se muestra al final (`Buque a salvo` / `Buque fuera de servicio`).
5. Cambiar parámetros en **Escenario** y pulsar **Aplicar y reiniciar**. La misma semilla + misma semilla =
   corrida idéntica. Desactivar **Modo estocástico** → sin azar.
6. **Monte Carlo**: `N = 100–300` corridas por nivel `N_a = 5, 10, 20`, IC Wilson 95 %, comparación
   determinista, sensibilidad a mar y viento; **Exportar CSV**.
7. **Validación**: vacío / arrastre lineal / arrastre cuadrático vs solución analítica + Euler, con orden observado.
8. **Modelo**: supuestos, ecuaciones, máquina de estados, flujo, matriz de 48 variables, uso de IA.

## Línea de comandos (offline, sin navegador)

```bash
cd app
node tools/test-sim.mjs                 # pruebas de humo + validación + MC pequeño
node tools/run-mc.mjs 200 2026 docs/results.json   # N corridas/nivel, semilla, salida
SENS_RUNS=50 node tools/run-mc.mjs 200 2026
node docs/build.mjs                     # docs/report.html + docs/cupula-hierro-naval.pdf (usa Chrome headless si existe)
CHROME="/ruta/a/chrome" node docs/build.mjs
```

### Informe técnico (PDF)

`npm run mc && npm run doc` → `docs/cupula-hierro-naval.pdf` (11 páginas) y `docs/report.html`.
El PDF usa `Chrome headless --print-to-pdf` si se encuentra Chrome/Chromium; si no, queda el HTML autocontenido.
Portada con campos editables de integrantes.

## Controles

- **Escenario:** `N_a`, `Δt_a`, mezcla balística, mar `SS`, viento, hora solar, semilla, modo estocástico, avanzados
  (radar, barrido, mástil, canales, inventario, latencia, TTI, intentos, velocidad interceptor, confiabilidad,
  radios, señuelos, rangos, velocidad rasante). **Aplicar y reiniciar**.
- **Reproducción:** Espacio pausa, `R` reinicia, `0.5×–4×`, `⏭` paso de 0.5 s, `⟲`.
- **Cámara:** arrastrar orbita, rueda acerca; **Libre / Puente / Aérea / Cine** (`1–4`).
- **Amenazas:** clic en fila o etiqueta → inspector; **centrar cámara**.
- **Día/noche**, **calidad gráfica** (`baja/media/alta/ultra`), **`M`** modelo, **`C`** Monte Carlo, **`V`** validación, `Esc`.
- **CSV:** bitácora de eventos, Monte Carlo.

## Estructura de la fuente

```
app/
  index.html  vite.config.js  package.json
  src/main.js               UI + bucle + paneles + MC + validación + modelo
  src/data/defaults.js      parámetros + presets
  src/data/model.js         48 variables, ecuaciones, supuestos, estados, flujo, declaración IA
  src/sim/rng.js            xorshift sembrado + normal + hashSeed
  src/sim/atmosphere.js     g, ρ ISA, horizonte, viento, mar
  src/sim/ballistics.js     RK4 + arrastre + solver de tiro + validación analítica
  src/sim/threat.js         amenazas + máquina de estados + señuelos
  src/sim/radar.js          horizonte + Swerling I + barrido + α-β + clutter + PIP
  src/sim/firecontrol.js    latencia + TTI + canales + inventario + PN 3D + espoleta + re-enganche
  src/sim/environment.js    viento OU + clutter + oleaje + buque
  src/sim/engine.js         orquestador (única fuente de verdad)
  src/sim/montecarlo.js     Monte Carlo + Wilson + sensibilidad + determinista
  src/sim/mc.worker.js      Web Worker inline
  src/render/sky.js         cielo procedural + día/noche
  src/render/ocean.js       malla radial + shader de olas + espuma + estela + niebla
  src/render/ship.js        destructor procedural
  src/render/effects.js     partículas + explosiones + estelas
  src/render/world.js       escena + cámara + luces + radar + etiquetas + calidad
  tools/*.mjs               test-sim, run-mc, debug-*
  docs/build.mjs            informe HTML + PDF
  docs/results.json         resultados MC (generado)
  docs/report.html          informe HTML (generado)
  dist/index.html           ejecutable único (generado)
```

## Modelo (resumen)

- 3-DOF puntual; `dr/dt = v`, `dv/dt = −gĵ − (ρ C_d A / 2m)|v−w|(v−w)`; RK4 paso fijo `Δt=0.02 s` (vivo) / `0.05 s` (MC).
- Amenazas: `N_a`, `Δt_a`; balístico no guiado con solver de ángulo de tiro; rasante `8–18 m` a `285–320 m/s`;
  señuelos; `lethalRadius`.
- Radar: horizonte `4.12(√h_r+√h_t)` km; Swerling I `P_d = P_fa^{1/(1+SNR)}`; barrido; α-β + predicción; clutter; ruido.
- Control de fuego: latencia `L`; ventana `TTI_min ≤ TTI ≤ TTI_max`; `N_c` canales; `n_int`; `n_max`; PIP (shooting);
  PN 3D `a = N V_c ω×r̂`; saturación lateral; espoleta segmento; `P_k = R e^{−(d/σ_k)²}`.
- Máquina de estados: `NO_DETECTADA → RASTREADA → EVALUADA_INOCUA|EVALUADA_LETAL → ENGANCHADA → NEUTRALIZADA|IMPACTO`, `FALLIDA`,
  re-enganche `ENGANCHADA → EVALUADA_LETAL`.
- Ambiente: `g=9.80665`, `ρ(h)` ISA; viento OU; mar Douglas `H_s=0.05+0.32·SS^{1.35}`; clutter; **semilla**; modo determinista.

Ver `app/docs/cupula-hierro-naval.pdf` para la matriz completa de 48 variables, ecuaciones, supuestos, validación y MC.

## Reproducibilidad

Semilla maestra `S` (default 2026). Generador xorshift. Todas las aleatorias (dispersión, señuelos, detección,
clutter, viento OU, P_k, fases de ola) derivan de `S`. Modo determinista no consume números. Monte Carlo deriva
semillas por corrida (`hashSeed(baseSeed, level, r, k)`).

## Uso de inteligencia artificial

Ver `src/data/model.js` (`AI_DECLARATION`) y §11 del informe PDF. Desarrollo asistido por IA (OpenCode + modelos
de lenguaje); el modelo, los parámetros, los resultados y la redacción se verifican con pruebas ejecutables
(validación analítica, halving, Monte Carlo). Los autores son responsables del contenido.

## Calidad gráfica y día/noche

`baja / media / alta / ultra`: resolución, malla de océano, sombras, partículas, estrellas. Día/noche por hora
solar (`setTime`): sol/luna, color, `toneMappingExposure`, luces de navegación.

## Sin red / offline

Todo está inline. No hay `fetch`, ni modelos, ni texturas externas, ni fuentes remotas. Monte Carlo usa Web Worker
inline (`?worker&inline`).
