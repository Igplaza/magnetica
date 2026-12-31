# ARQUITECTURA | MAGNETICA

## Stack tecnológico elegido
- **React 19 + TypeScript + Vite 8**: arranque instantáneo, tipado estricto, excelente rendimiento en navegadores modernos y empaquetado local sin dependencias de servidor backend.
- **HTML5 Canvas 2D + TypedArrays (`Float32Array`, `Uint8Array`)**: reconstrucción multiplanar trilineal en tiempo real, superposición vectorial de precisión subpíxel para la geometría del Stack 3D y procesamiento de FFT 2D sin latencia de red.
- **IndexedDB**: persistencia local sin conexión de paciente activo y series adquiridas (incluyendo `Float32Array` de cada corte y copia inmutable de parámetros).
- **Vitest**: pruebas unitarias y de integración de física, geometría 3D, orientaciones y FFT.

## Separación modular (`src/`)
- `src/types/mri.ts`: definiciones de dominio (`PatientRecord`, `ScannerConfig`, `StackGeometry`, `SequenceParams`, `DynamicMetrics`, `AcquiredSeries`, `VolumeData`, `TissueId`).
- `src/anatomy/brainPhantom.ts`: generador volumétrico 3D de cerebro segmentado (`128×144×128`, 1,5 mm, RAS) y fantoma QA asimétrico de calibración geométrica.
- `src/anatomy/volumeLoader.ts`: parser local de NIfTI-1 (`.nii`, `.nii.gz` vía `DecompressionStream`) y series DICOM sin compresión (`.dcm`).
- `src/geometry/mprEngine.ts`: núcleo matemático 3D único (rotación Euler RAS `angRL`, `angAP`, `angFH`, base ortonormal `u/v/n`, proyección 3D→2D a visores Axial/Sagital/Coronal, retroproyección 2D→3D para arrastre/rotación, interpolación trilineal y promediado de volumen parcial según espesor de corte).
- `src/physics/mriPhysics.ts`: tabla tisular 1,5 T y 3,0 T, ecuaciones analíticas por secuencia, supresión grasa y cálculo dinámico en tiempo real (`computeDynamicMetrics`).
- `src/reconstruction/kspaceEngine.ts`: FFT 1D/2D Cooley-Tukey radix-2, IFFT 2D, manipulaciones interactivas del espacio K, simulador de artefactos físicos/k-space y motor de adquisición fiel a la geometría planificada (incluyendo cálculo automático de mapa ADC en DWI).
- `src/protocols/defaultProtocols.ts`: biblioteca editable de protocolos (Cerebro 1,5 T / 3,0 T y catálogo de anatomías pendientes) y diccionario de tooltips educativos (`PARAM_TOOLTIPS`).
- `src/teaching/exercises.ts`: ejercicios guiados con evaluación cuantitativa en tiempo real.
- `src/storage/db.ts`: capa de persistencia en IndexedDB.
- `src/components/`: `TopBar`, `ProtocolSidebar`, `MprViewport`, `AcquiredViewer`, `ParameterPanel`, `ScanControlBar`, `KSpaceLab`, `TeachingPanel`, `PatientEquipmentView`.
