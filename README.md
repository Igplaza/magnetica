# MAGNETICA | MRI Simulation Workstation

Simulador educativo profesional de Resonancia Magnética diseñado para técnicos radiólogos, licenciados en bioimágenes y estudiantes. Inspirado en el flujo operativo de consolas clínicas modernas (1,5 T y 3,0 T) con identidad visual propia y funcionamiento 100 % local y sin conexión.

> **Aviso importante:** MAGNETICA es una herramienta **exclusivamente educativa**. Sus cálculos físicos, imágenes sintéticas y estimaciones de SAR/PNS **no tienen validez clínica** y no deben utilizarse para diagnóstico, planificación clínica ni decisiones reales de seguridad.

## Cómo abrir la aplicación

### En Windows (doble clic)
1. Asegúrese de tener instalado **Node.js 20+** (LTS).
2. Ejecute `INSTALAR_DEPENDENCIAS.bat` la primera vez (o ejecute directamente `INICIAR_SIMULADOR.bat`, que instala dependencias si faltan).
3. Haga doble clic en `INICIAR_SIMULADOR.bat`: se iniciará el servidor local y se abrirá automáticamente el navegador en `http://localhost:5173`.

### En Linux / macOS / Terminal
```bash
cd magnetica
npm install
npm run dev -- --port 5173
```
Luego abra `http://localhost:5173` en un navegador moderno (Chrome, Edge, Firefox).

## Funcionalidades principales
- **Consola profesional 1,5 T / 3,0 T**: barra superior con datos de paciente, estudio, campo, bobina, tiempo restante y seguridad educativa; cola editable de secuencias; 3 visores MPR sincronizados (Axial, Sagital, Coronal) + 4.º visor avanzado de series adquiridas; panel de parámetros por pestañas con métricas dinámicas en tiempo real y barra inferior de adquisición.
- **Anatomía volumétrica 3D real**: fantoma cerebral 3D segmentado (`128 × 144 × 128`, 1,5 mm isotrópico, coordenadas físicas RAS en mm), fantoma QA asimétrico de calibración geométrica e importación local sin conexión de archivos **NIfTI (`.nii`, `.nii.gz`)** y **DICOM (`.dcm`)**.
- **Planificación multiplanar interactiva**: modelo 3D único con matrices de rotación, doble angulación (RL/AP/FH), arrastre de centro, rotación gráfica, cambio de FOV y cobertura, múltiples Stacks independientes, bandas de saturación (REST), copia de geometría e inversión del sentido de cortes. La adquisición reconstruye estrictamente sobre la geometría planificada sin autocorrecciones ocultas.
- **Motor de secuencias y física tisular**: `Survey`, `T1 SE`, `T2 TSE`, `PD TSE`, `FLAIR`, `STIR`, `DWI` (con mapa `ADC` automático), `GRE / FFE`, `Balanced SSFP` y `T1 3D`.
- **Laboratorio interactivo de Espacio K (FFT 2D)**: visualización simultánea de Original, Espacio K (magnitud logarítmica) y Reconstrucción (IFFT 2D) con llenado progresivo lineal/céntrico, Partial Fourier, submuestreo, zero-filling, filtros centro/periferia, eliminación de líneas e inyección de Spike.
- **Simulador de artefactos**: Movimiento/Ghosting, Aliasing (Fold-over), Desplazamiento Químico tipo 1, Gibbs, Susceptibilidad/EPI, ruido ligado a SNR, Cross-talk, inhomogeneidad B0/B1, falla de supresión grasa, metal, Zipper, Spike y ruido SENSE.
- **Modo Docente**: ejercicios guiados evaluables (planificación AC-PC con error angular en grados y desplazamiento en mm, corrección de Aliasing, supresión de LCR en FLAIR, optimización Tiempo/SNR/WFS) y explicaciones educativas al pasar el mouse sobre parámetros.
- **Persistencia local**: IndexedDB en el navegador para conservar paciente y series adquiridas (cada una con copia inmutable de sus parámetros).

## Pruebas automatizadas
```bash
npm test
npm run build
```

## Documentación técnica del proyecto
- `ESTADO_PROYECTO.md`: estado detallado de fases, verificaciones y resultados del caso de aceptación.
- `ARQUITECTURA.md`: estructura de módulos y flujo de datos.
- `MODELO_FISICO.md`: ecuaciones de señal, tablas tisulares 1,5 T / 3,0 T y fórmulas dinámicas.
- `FUENTES_Y_LICENCIAS.md`: procedencia de volúmenes, librerías y licencias.
- `PENDIENTES.md`: ampliaciones futuras planificadas.
