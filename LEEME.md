# Cúpula de Hierro Naval · LEEME

Taller Final: simulación de la Cúpula de Hierro Naval (defensa, ataque y ambiente).
**David Stiventh Galvis Vergara** · Estudiante de Ingeniería de Sistemas y Computación · código 202222763 ·
**Simulación de Computadores** · Universidad Pedagógica y Tecnológica de Colombia (UPTC) · docente Juan Camilo González Silva.

Simulación **3D interactiva**. Un destructor con radar de barrido, evaluación de amenazas, control de fuego e interceptores.
Ambiente determinista + estocástico. Motor propio en JavaScript; renderizado Three.js; **sin modelos externos, sin red**.
Informe técnico **PDF** humanizado con `humanizer-mit`. Diapositivas humanizadas. 

## Requisitos

**Ejecutar:** navegador moderno con **WebGL 2** (Chrome / Edge / Firefox / Safari). Nada más. No IDE, no Node, no internet.
Probado en Chrome headless WebGL2. 

**Reconstruir:** Node.js ≥ 18 + npm. (`npm run build`, `npm run mc`, `npm run doc`, `npm run test`.)

**Opcional PDF:** Chrome/Chromium headless para imprimir. Si no, el informe ya viene en PDF.

## Cómo ejecutar (máquina limpia, sin IDE)

### A. Ejecutable único (recomendado)
1. Doble clic en `ENTREGA/CupulaDeHierroNaval.html`, o `app/dist/index.html`. 
2. No necesita servidor; JS/CSS/shaders inline. `vite-plugin-singlefile`.
3. Si `file://` falla, sirve la carpeta: `python3 -m http.server -d dist`.

### B. Paquete de entrega
- `ENTREGA/CupulaDeHierroNaval.html`
- `ENTREGA/documento.pdf`
- `ENTREGA/slides.html` + `ENTREGA/presentacion.pdf`, `ENTREGA/guion.pdf`
- `ENTREGA/LEEME.md`
- `ENTREGA/fuente.zip`
- `ENTREGA/results.json`, `ENTREGA/report.html`
- `ENTREGA/ejecutar.sh` / `ENTREGA/ejecutar.bat`
- `ENTREGA/uptc-logo.png`, `ENTREGA/figura-3d-dia.png`, `ENTREGA/figura-3d-noche.png`

### C. Fuente
- Git: `https://github.com/DavidGV-ux/cupula-hierro-naval`
- Zip: `ENTREGA/fuente.zip` (todo `app/`, sin `node_modules`, sin `.git`)
- Web desplegada: `http://cupula-hierro-naval-863741480111.s3-website-us-east-1.amazonaws.com/` (activo hasta sustentación)

```bash
cd app
npm ci            # o npm install
npm run build     # dist/index.html único, offline
npm run dev       # desarrollo
npm run preview   # http://127.0.0.1:4173
```

## Ejemplo de ejecución (valores por defecto)

1. Abrir ejecutable. **Iniciar simulación** o **Espacio**. 
2. `N_a=10`, `Δt_a=1.6 s`, mezcla 45 % balística, mar `SS=3`, viento `5 m/s`, semilla `2026`, modo estocástico, hora `16.2 h`.
   `N_c=4`, inventario `12`, latencia `1.4 s`, `TTI_max=30 s`, interceptor `900 m/s`, espoleta `18 m`, `σ_k=9 m`, `R=0.92`. 
3. Amenazas cada `Δt_a` s; radar confirma (~T+3 s); letales se enganchan; resultado `Buque a salvo` / `Buque fuera de servicio`. 
4. **Aplicar y reiniciar** tras cambiar parámetros. Misma semilla + misma semilla = corrida idéntica. **Modo estocástico** apagado = sin azar. 
5. **Monte Carlo** `N=100–300` por `N_a=5,10,20`, IC Wilson 95 %, determinista, sensibilidad mar/viento, CSV. 
6. **Validación**, **Modelo** (48 variables, ecuaciones, supuestos, estados, flujo, IA), **Día/noche**, **calidad** `baja/media/alta/ultra`. 

Controles: `Espacio`, `R`, `0.5×–4×`, `⏭`, `⟲`, `M`, `C`, `V`, `1–4`, `Esc`; arrastrar orbita; rueda acerca; **Libre/Puente/Aérea/Cine**.

## CLI offline

```bash
cd app
node tools/test-sim.mjs                                  # pruebas de humo + validación + MC pequeño
node tools/run-mc.mjs 200 2026 docs/results.json         # N/nivel, semilla, salida
SENS_RUNS=50 node tools/run-mc.mjs 200 2026
npm run mc                                               # = node tools/run-mc.mjs
node docs/build.mjs                                      # informe HTML + PDF; CHROME=... opcional
npm run doc
npm run build && node tools/test-sim.mjs                 # reconstruir + test
```

Monte Carlo `N_a=5,10,20`, `N≥100`, semilla base, `hashSeed(baseSeed,level,r,k)`. 

## Qué se entrega (rúbrica)

**Calificación:** 0,50 aplicativo + 0,35 documento + 0,15 sustentación. Entregables obligatorios **juntos** en aula virtual. Sin ejecutable + documento no se califica. 

**Aplicativo A1–A7** (50 %)
- A1 ejecución/despliegue 10 %: único HTML sin IDE; LEEME; fuente; web activa; reconstruible. `ejecutar.sh/.bat`.
- A2 defensa 20 %: buque; radar alcance/horizonte/barrido/capacidad; control fuego latencia + TTI; interceptor guiado + espoleta. 
- A3 ataque/cinemática 15 %: balística + rasante, gravedad, arrastre, `N_a`,`Δt_a`, paso a paso. 
- A4 máquina estados 15 %: No detectada→Rastreada→Evaluada(inocua|letal)→Enganchada→Neutralizada|Impacto; re-enganche; `FALLIDA`. 
- A5 ambiente 15 %: `g`,`ρ`,horizonte; oleaje,viento,clutter; distribuciones; semilla; modo determinista. 
- A6 Monte Carlo 15 %: `N≥100`, `N_a=5,10,20`, supervivencia + IC. 
- A7 visualización 10 %: tiempo sim, estado amenaza, parámetros sin recompilar. 

**Documento D1–D6** (35 %): `ENTREGA/documento.pdf` + `app/docs/cupula-hierro-naval.pdf` + `report.html`
- D1 matriz 25 %: 48 variables símbolo/unidad/rango/naturaleza/regla. 
- D2 modelo 20 %: ecuaciones + supuestos + valores justificados + referencias. 
- D3 estados 15 %: diagrama estados + flujo control fuego. 
- D4 validación 15 %: analítica + error + Δt. 
- D5 Monte Carlo 20 %: tablas/gráficos, N=200, IC, determinista, sensibilidad interpretada. 
- D6 redacción 5 %: claro, figuras, APA, humanizado con `humanizer-mit`. 

**Sustentación S1–S4** (15 %): demo en vivo, dominio, interpretación, 15 min. 

**Diapositivas:** `ENTREGA/slides.html` + `ENTREGA/presentacion.pdf`, `app/docs/slides.html`. 17 láminas. **Guion PDF:** `ENTREGA/guion.pdf` + `app/docs/guion.pdf`, `app/docs/guion.html`. Humanizado. 
**LEEME** este archivo. **Uso IA** declarado. **No plagio**. 

## Estructura de fuente

```
app/
  index.html vite.config.js package.json LEEME.md .gitignore
  src/main.js src/styles.css
  src/data/defaults.js src/data/model.js
  src/sim/{rng,atmosphere,ballistics,threat,radar,firecontrol,environment,engine,montecarlo,mc.worker,math}.js
  src/render/{sky,ocean,ship,effects,world}.js
  tools/{test-sim,run-mc,debug-*}.mjs
  docs/build.mjs docs/slides.html docs/results.json docs/report.html
  docs/cupula-hierro-naval.pdf docs/presentacion.pdf docs/uptc-logo.png
  docs/figura-3d-dia.png docs/figura-3d-noche.png
  dist/index.html
```

## Modelo (resumen)

3-DOF; `dr/dt=v`, `dv/dt=−gĵ−(ρC_dA/2m)|v−w|(v−w)`; RK4 `Δt=0.02/0.05`. `N_a`,`Δt_a`. Balístico + rasante. Señuelos. 
Radar `4.12(√h_r+√h_t)`, Swerling I, barrido, `N_max`, clutter, ruido, α-β, predicción. 
Latencia `L`, `TTI`, `N_c`, `n_int`, `n_max`, PIP, PN3D, espoleta, `P_k=Re^(−(d/σ_k)²)`. 
`g=9.80665`, `ρ` ISA, viento OU, `SS`, clutter. `S=2026`, xorshift, modo determinista. 
Estados y transiciones + re-enganche. 

## Reproducibilidad

Semilla `S`. Todas las aleatorias derivan de `S`. Modo determinista no consume números. MC deriva semilla. `npm run mc`, `docs/results.json`. 

## Uso de inteligencia artificial

Desarrollo asistido por IA; modelo, parámetros, resultados, redacción verificados con pruebas ejecutables. Informe usa `humanizer-mit`. Autor responde por todo. Declarado §11. 

## Offline / licencia

Todo inline. No `fetch`, no modelos, no texturas externas. Web Worker inline. 
Logo UPTC `docs/uptc-logo.png` uso institucional conforme manual; no deformar. 
