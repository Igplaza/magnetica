# FUENTES Y LICENCIAS | MAGNETICA

## Volúmenes anatómicos y fantomas incluidos
1. **Cerebro Humano Real 3D (`magnetica-real-brain-chris-v1`, volumen por defecto)**:
   - **Origen**: `chris_t1.nii.gz` y `chris_t2.nii.gz` (co-registrados en espacio RAS) provenientes del repositorio abierto `niivue/niivue-demo-images`, adquiridos por **Chris Rorden** en el **McCausland Center for Brain Imaging** (University of South Carolina).
   - **Anonimización y licencia**: Volumen humano real completamente anonimizado, distribuido bajo licencia **CC BY-NC 4.0** (uso educativo y no comercial).
   - **Procesamiento local**: Remuestreado trilinealmente a `128 × 168 × 128` (~1,3 mm isotrópico, RAS) y empaquetado como `public/volumes/real_brain_t1_t2.bin.gz` (2,53 MB) para síntesis física continua de contrastes (T1, T2, PD, FLAIR, STIR, DWI/ADC, GRE, bSSFP) directamente en el navegador.
2. **Fantoma Cerebral Volumétrico 3D (`magnetica-brain-3d-v1`, alternativo)**:
   - **Tipo**: Fantoma volumétrico digital 3D segmentado proceduralmente en memoria (identificado explícitamente como fantoma en la interfaz).
   - **Especificación**: `128 × 144 × 128` vóxeles, `1,5 mm` isotrópico, coordenadas físicas RAS en milímetros, con 9 etiquetas tisulares.
3. **Fantoma QA Asimétrico (`magnetica-qa-phantom-v1`, calibración)**:
   - **Tipo**: Fantoma geométrico de calibración y control de calidad.
   - **Propósito**: Verificación matemática y visual de ausencia de inversiones R/L, A/P y S/I, exactitud de escala en mm y contraste tisular.
3. **Importación de datos externos por el usuario (NIfTI / DICOM)**:
   - Compatible con volúmenes abiertos anonimizados como **BrainWeb**, **IXI Dataset** u **OpenNeuro** en formato NIfTI (`.nii`, `.nii.gz`) o series DICOM sin compresión (`.dcm`).
   - Los archivos importados se procesan exclusivamente en la memoria local del navegador del usuario y nunca se suben a servidores externos.

## Referencias científicas consultadas para el modelo físico
- Stanisz GJ, Odrobina EE, Pun J, et al. *T1, T2 relaxation and magnetization transfer in tissue at 3T*. Magnetic Resonance in Medicine, 2005.
- Bottomley PA, Foster TH, Argersinger RE, Pfeifer LM. *A review of normal tissue hydrogen NMR relaxation times and relaxation mechanisms from 1–100 MHz*. Medical Physics, 1984.
- Wansapura JP, Holland SK, Dunn RS, Ball WS Jr. *NMR relaxation times in the human brain at 3.0 tesla*. JMRI, 1999.

## Dependencias de software de código abierto
- **React & React DOM** (MIT License)
- **Vite** (MIT License)
- **TypeScript** (Apache-2.0 License)
- **lucide-react** (ISC License)
- **Vitest** (MIT License)
- **Tipografías**: Inter (SIL Open Font License 1.1) y JetBrains Mono (SIL Open Font License 1.1).
