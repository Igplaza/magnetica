# FUENTES Y LICENCIAS | MAGNETICA

## Volúmenes anatómicos y fantomas incluidos
1. **Cerebro Humano Real 3D (`magnetica-real-brain-chris-v1`, volumen por defecto)**:
   - **Origen**: `chris_t1.nii.gz` y `chris_t2.nii.gz` (co-registrados en espacio RAS) provenientes del repositorio abierto `niivue/niivue-demo-images`, adquiridos por **Chris Rorden** en el **McCausland Center for Brain Imaging** (University of South Carolina).
   - **Anonimización y licencia**: Volumen humano real completamente anonimizado, distribuido bajo licencia **CC BY-NC 4.0** (uso educativo y no comercial).
   - **Procesamiento local**: Remuestreado trilinealmente a `168 × 216 × 168` (~1,0 mm isotrópico, RAS) y empaquetado como `public/volumes/real_brain_t1_t2.bin.gz`.
2. **Columna Cervical Real 3D (`magnetica-real-cspine-pam50-v1`) y Columna Dorsal Real 3D (`magnetica-real-tspine-pam50-v1`)**:
   - **Origen**: Atlas **PAM50** (`PAM50_t1.nii.gz` y `PAM50_t2.nii.gz`, co-registrados T1+T2) de **Spinal Cord Toolbox** (De Leener et al., *NeuroImage* 2018; `spinalcordtoolbox/PAM50`).
   - **Anonimización y licencia**: Atlas poblacional humano real completamente anonimizado, licencia abierta **CC BY-SA 4.0** / MIT.
   - **Procesamiento local**: Reorientados a RAS puro y empaquetados como `public/volumes/real_cspine_t1_t2.bin.gz` (C1–T2) y `public/volumes/real_tspine_t1_t2.bin.gz` (T1–T12).
3. **Pelvis / Próstata Real 3D (`magnetica-real-pelvis-prostate-v1`)**:
   - **Origen**: `ProstateX-0000_t2_tse_tra_4.nii.gz` de **TCIA PROSTATEx** (distribuido vía `Project-MONAI/MONAI-extra-test-data`).
   - **Anonimización y licencia**: RM pélvica/prostática humana real anonimizada, licencia abierta **CC BY 3.0**.
   - **Procesamiento local**: Reorientado a RAS puro (`192 × 192 × 64`, ~1,0 mm) y empaquetado como `public/volumes/real_pelvis_prostate.bin.gz`.
4. **Fantoma Cerebral Volumétrico 3D (`magnetica-brain-3d-v1`, alternativo)** y **Fantoma QA Asimétrico (`magnetica-qa-phantom-v1`, calibración)**:
   - Generados proceduralmente en memoria para pruebas de calibración geométrica y verificación de lateralidad R/L, A/P y S/I.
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
