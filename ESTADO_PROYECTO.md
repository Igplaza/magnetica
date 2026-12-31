# ESTADO DEL PROYECTO | MAGNETICA

Última actualización: 2026-12-31

## Resumen por fases
- **Fase 1 (Consola, volumen cerebral 3D, 3 visores MPR, Stack interactivo, Survey y adquisición fiel)**: ✅ Terminada y verificada.
- **Fase 2 (Física tisular 1,5 T / 3,0 T, secuencias principales, tiempo, SNR/CNR, restricciones y deltas)**: ✅ Terminada y verificada.
- **Fase 3 (Espacio K con FFT 2D real, llenado lineal/céntrico, artefactos principales y reconstrucción)**: ✅ Terminada y verificada.
- **Fase 4 (Protocolos editables, importar/exportar JSON, pacientes, IndexedDB, comparación de series y visor avanzado)**: ✅ Terminada y verificada.
- **Fase 5 (Modo Docente con ejercicios evaluables y tooltips educativos en parámetros)**: ✅ Terminada y verificada.
- **Fase 6 (Anatomías adicionales, secuencias avanzadas TOF/SWI, 3D WebGL)**: ⏳ Parcial / Pendiente (catálogo de anatomías pendientes identificado, `GRE_FFE`, `BSSFP` y `T1_3D` operativos; ver `PENDIENTES.md`).

## Pruebas automatizadas verificadas (`npm test` & `npm run build`)
- ✅ Fantoma QA asimétrico: verificación de lateralidad R/L, A/P, S/I y coordenadas físicas en mm sin inversiones.
- ✅ Base ortonormal de Stack doblemente oblicuo (`angRL`, `angAP`, `angFH`), cobertura y espaciado exacto entre cortes.
- ✅ Contrastes tisulares diferenciables: T1 SE (`Grasa > SB > SG > LCR`), T2 TSE (`LCR > SG > SB`), FLAIR (anulación de LCR), STIR (anulación de grasa) y DWI/ADC (atenuación de LCR vs foco restringido).
- ✅ Leyes dinámicas: relación $\text{SNR} \propto \sqrt{\text{NSA}}$, tiempo lineal con NSA y WFS proporcional a $B_0 / \text{BW}$.
- ✅ Fidelidad de adquisición sin autocorrecciones ocultas (un Stack desplazado fuera del encéfalo adquiere fondo vacío).
- ✅ Precisión numérica ida y vuelta de FFT 2D → IFFT 2D (`maxErr < 1e-2`).
- ✅ Compilación TypeScript estricta (`tsc -b`) y empaquetado de producción (`vite build`) sin errores.

## Verificación en navegador (Full HD 1920×1080) y Caso de Aceptación (Sección 21)
- ✅ **Paso 1**: Registro de paciente ficticio (`PEREZ, ANA (SIM)` / `SIM-2026-9999`), selección de protocolo cerebral 1,5 T y adquisición de Survey localizador (9 cortes) con renderizado volumétrico en los 3 visores MPR.
- ✅ **Paso 2**: Selección de `T2W_TSE Axial` (25 cortes) y doble angulación (`RL = -10°`, `AP = 6°`) reflejada instantáneamente en los 3 planos sincronizados.
- ✅ **Paso 3**: Modificación de FOV, matriz, espesor, GAP, TR, TE y NSA con recálculo dinámico en tiempo real e indicadores delta (`01:15 → 02:06 (+51s)`, `SNR 72.9 → 83.8 (+11)`).
- ✅ **Paso 4**: Adquisición de 25 cortes fiel a la geometría planificada, recorrido interactivo de cortes (`1..25`) y verificación de parámetros/angulación en overlay.
- ✅ **Paso 5**: Segunda adquisición con parámetros modificados (`TR 3200 / TE 80 / NSA 1`) y comparación lado a lado confirmando que la primera serie preserva intactos sus parámetros e imágenes originales (`TR 4500 / TE 110 / NSA 3`).
- ✅ Verificación adicional de vistas **Espacio K** y **Modo Docente** sin errores de JavaScript en consola. Se corrigieron además el favicon inline (eliminando 404), el espaciado del diagrama SVG en `Paciente / Equipo`, el ancho de selectores en subvistas y la compactación de overlays en modo comparación.

## No probado en este entorno
- Ejecución directa de `INICIAR_SIMULADOR.bat` e `INSTALAR_DEPENDENCIAS.bat` en Windows nativo (el entorno de desarrollo es Linux Ubuntu 24.04).
