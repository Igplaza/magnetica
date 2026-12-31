# FUENTES Y LICENCIAS | MAGNETICA

## Volúmenes anatómicos y fantomas incluidos
1. **Cerebro Volumétrico 3D (`magnetica-brain-3d-v1`)**:
   - **Tipo**: Fantoma volumétrico digital 3D segmentado proceduralmente en memoria (identificado explícitamente como fantoma en la interfaz).
   - **Especificación**: `128 × 144 × 128` vóxeles, `1,5 mm` isotrópico, coordenadas físicas RAS en milímetros, con 9 etiquetas tisulares (Aire, LCR, Sustancia Gris, Sustancia Blanca, Grasa, Músculo, Hueso Cortical, Sangre, Foco educativo) y asimetría anatómica natural.
   - **Licencia**: Generado íntegramente dentro del proyecto (sin datos de pacientes reales ni restricciones de redistribución).
2. **Fantoma QA Asimétrico (`magnetica-qa-phantom-v1`)**:
   - **Tipo**: Fantoma geométrico de calibración y control de calidad inspirado en principios educativos de control de geometría/contraste.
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
