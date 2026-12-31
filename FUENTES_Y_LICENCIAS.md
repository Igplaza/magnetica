# FUENTES Y LICENCIAS | MAGNETICA

## Volúmenes anatómicos y fantomas incluidos
1. **Cerebro Humano Real 3D (`magnetica-real-brain-chris-v1`, volumen por defecto)**:
   - **Origen**: `chris_t1.nii.gz` y `chris_t2.nii.gz` (co-registrados en espacio RAS) provenientes del repositorio abierto `niivue/niivue-demo-images`, adquiridos por **Chris Rorden** en el **McCausland Center for Brain Imaging** (University of South Carolina).
   - **Anonimización y licencia**: Volumen humano real completamente anonimizado, distribuido bajo licencia **CC BY-NC 4.0** (uso educativo y no comercial).
   - **Procesamiento local**: Remuestreado trilinealmente a `168 × 216 × 168` (~1,0 mm isotrópico, RAS) y empaquetado como `public/volumes/real_brain_t1_t2.bin.gz`.
2. **Columna Cervical Completa Real 3D (`magnetica-real-cspine-full-v2`)**:
   - **Origen**: RM cervical humana real de FOV completo (`t1.nii.gz` 1,0 mm y `t2.nii.gz` 0,8 mm co-registrados mediante su matriz afín `sform` NIfTI) de **Spinal Cord Toolbox** (`spinalcordtoolbox/sct_example_data`, release `r20180525`). Incluye cuello completo, base de cráneo, C1–T2, tráquea y grasa subcutánea posterior.
   - **Anonimización y licencia**: Volumen humano real completamente anonimizado, licencia abierta MIT / CC.
   - **Procesamiento local**: Co-registrado y reorientado a RAS puro (`136 × 176 × 192`, `160 × 220 × 255 mm`) en `public/volumes/real_cspine_t1_t2.bin.gz`.
3. **Abdomen Completo, Pelvis Completa + Próstata, Columna Lumbar y Hombro Reales 3D (`MBV2`)**:
   - **Origen**: Anatomía humana real de cuerpo entero anonimizada con segmentación multiorgánica **TotalSegmentator** (`CT_WholeBody.nii.gz` + `CT_WholeBody_labels.nii.gz`, sujeto `s1749`, Wasserthal et al., *Radiology: Artificial Intelligence* 2023; distribuido vía `niivue/niivue-demo-images`).
   - **Anonimización y licencia**: Volumen humano real completamente anonimizado bajo licencia abierta **CC BY 4.0**.
   - **Procesamiento local**: Cada región anatómica mapea sus etiquetas anatómicas reales a la tabla de 16 tejidos RM (con T1/T2/PD reales a 1.5 T y 3.0 T más textura tisular de alta resolución) en:
     - `public/volumes/real_abdomen.bin.gz` (`357 × 265 × 234 mm`: hígado, bazo, riñones, vesícula, páncreas, estómago, aorta, VCI, vena porta, psoas, L1–L4, grasa subcutánea y visceral).
     - `public/volumes/real_pelvis_t2.bin.gz` (`357 × 265 × 246 mm`: pelvis humana completa con sacro, crestas ilíacas, caderas/cabezas femorales, glúteos, vejiga, recto, grasa subcutánea y próstata zonal PZ/TZ + vesículas seminales).
     - `public/volumes/real_lspine.bin.gz` (`262 × 240 × 275 mm`: T11–S1, discos intervertebrales, saco tecal con LCR, médula/cauda equina, músculos paravertebrales y grasa subcutánea posterior).
     - `public/volumes/real_shoulder.bin.gz` (`177 × 240 × 234 mm`: húmero, escápula/glena/acromion, clavícula, cartílago, manguito rotador, deltoides y grasa subcutánea).
4. **Codo, Muñeca y Mano 3D (`magnetica-msk-elbow-v1`, `magnetica-msk-wrist-v1`, `magnetica-msk-hand-v1`)**:
   - Modelos anatómicos volumétricos 3D segmentados en 16 tejidos (hueso cortical, médula grasa, cartílago articular, líquido sinovial, tendones/ligamentos, vasos, músculo y grasa subcutánea) generados localmente en `src/anatomy/mskVolumes.ts`.
5. **Fantoma Cerebral Volumétrico 3D (`magnetica-brain-3d-v1`) y Fantoma QA Asimétrico (`magnetica-qa-phantom-v1`)**:
   - Generados proceduralmente en memoria para pruebas de calibración geométrica y verificación de lateralidad R/L, A/P y S/I.
6. **Importación de datos externos por el usuario (NIfTI / DICOM)**:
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
