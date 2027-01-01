import { TissueId, type PathologyCase } from '../types/mri';

/**
 * Educational clinical pathology cases mapped to each bundled 3D anatomy volume.
 * Coordinates are calibrated in physical RAS mm so lesions sit accurately inside
 * target organs/bones across Axial, Sagittal, Coronal, and VolumeView 3D reconstructions.
 * Strictly for educational simulation — non-clinical.
 */
const PATHOLOGY_BY_VOLUME_ID: Record<string, PathologyCase> = {
  'magnetica-real-brain-chris-v1': {
    id: 'path-brain-mca-stroke',
    title: 'ACV Isquémico Agudo (Territorio ACM Izquierda)',
    shortLabel: 'ACV Agudo ACM Izq.',
    clinicalHint:
      'Lesión córtico-subcortical frontoparietal izquierda con restricción a la difusión: hiperintensa en DWI (b=1000), hipointensa en mapa ADC y brillante en FLAIR/T2.',
    recommendedSequences: 'DWI (+ADC) · T2 FLAIR · T2 TSE',
    lesions: [
      {
        centerMm: { x: -34, y: 8, z: 16 },
        radiiMm: { x: 14, y: 20, z: 15 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.94,
      },
    ],
  },
  'magnetica-brain-3d-v1': {
    id: 'path-brain-phantom-stroke',
    title: 'ACV Isquémico Agudo (Territorio ACM Izquierda)',
    shortLabel: 'ACV Agudo ACM Izq.',
    clinicalHint:
      'Foco agudo con restricción a la difusión (hiperintenso DWI, hipointenso ADC, hiperintenso FLAIR).',
    recommendedSequences: 'DWI (+ADC) · FLAIR',
    lesions: [
      {
        centerMm: { x: -32, y: 6, z: 14 },
        radiiMm: { x: 13, y: 18, z: 13 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.94,
      },
    ],
  },
  'magnetica-real-cspine-full-v2': {
    id: 'path-cspine-edema',
    title: 'Edema Óseo Vertebral C5 + Mielopatía Focal',
    shortLabel: 'Edema C5 (STIR+)',
    clinicalHint:
      'Edema medular óseo en cuerpo vertebral C5 y foco inflamatorio adyacente: se destaca intensamente brillante en STIR mientras se suprime la grasa posterior del cuello.',
    recommendedSequences: 'STIR Sagital · T2 TSE · T1 SE',
    lesions: [
      {
        centerMm: { x: 0, y: 12, z: -18 },
        radiiMm: { x: 10, y: 9, z: 8 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.92,
      },
    ],
  },
  'magnetica-real-lspine-full-v1': {
    id: 'path-lspine-modic',
    title: 'Edema Óseo Modic I (L4) + Inflamación Discal L4–L5',
    shortLabel: 'Modic I L4–L5 (STIR+)',
    clinicalHint:
      'Edema de médula ósea en platillo vertebral L4: hipointenso en T1 y marcadamente hiperintenso en STIR con supresión grasa posterior.',
    recommendedSequences: 'STIR Sagital · T1 SE · T2 TSE',
    lesions: [
      {
        centerMm: { x: 2, y: 0, z: -24 },
        radiiMm: { x: 14, y: 11, z: 9 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.92,
      },
    ],
  },
  'magnetica-real-abdomen-v1': {
    id: 'path-abdomen-hcc',
    title: 'Lesión Hepática Hipervascular (Lóbulo Derecho)',
    shortLabel: 'Lesión Hepática (+Gd Art.)',
    clinicalHint:
      'Nódulo focal de ~28 mm en lóbulo hepático derecho: realce intenso en THRIVE / LAVA Fase Arterial, lavado (washout) en Fase Venosa Portal y restricción en DWI.',
    recommendedSequences: 'THRIVE Pre / Arterial / Portal · DWI · T2',
    lesions: [
      {
        centerMm: { x: 66, y: -4, z: 32 },
        radiiMm: { x: 15, y: 14, z: 14 },
        tissueId: TissueId.PATH_HYPERVASCULAR,
        strength: 0.95,
      },
    ],
  },
  'magnetica-real-pelvis-full-v2': {
    id: 'path-prostate-pirads',
    title: 'Foco Sospechoso PI-RADS (Zona Periférica Derecha)',
    shortLabel: 'Foco PI-RADS PZ Der.',
    clinicalHint:
      'Nódulo focal en zona periférica posterolateral derecha: hipointenso en T2 alta resolución (contrasta con PZ brillante), hiperintenso en DWI (b=1000/2000), hipointenso en ADC y realce precoz en THRIVE.',
    recommendedSequences: 'T2 Axial Alta Res · DWI (+ADC) · THRIVE',
    lesions: [
      {
        centerMm: { x: 17, y: -3, z: -69 },
        radiiMm: { x: 6.5, y: 6.0, z: 6.5 },
        tissueId: TissueId.PATH_PROSTATE_PIRADS,
        strength: 0.96,
      },
    ],
  },
  'magnetica-real-shoulder-v1': {
    id: 'path-shoulder-bursitis',
    title: 'Bursitis Subacromial + Edema Cabeza Humeral',
    shortLabel: 'Bursitis + Edema',
    clinicalHint:
      'Colección líquida subacromial-subdeltoidea y edema óseo en troquíter humeral: muy brillantes en PD FatSat (SPAIR) y STIR Coronal Oblicuo.',
    recommendedSequences: 'PD_FS Coronal Oblicuo · STIR · T1 SE',
    lesions: [
      {
        centerMm: { x: -8, y: -26, z: 22 },
        radiiMm: { x: 12, y: 11, z: 10 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.92,
      },
    ],
  },
  'magnetica-msk-knee-v1': {
    id: 'path-knee-edema-effusion',
    title: 'Edema Óseo Cóndilo Lateral + Derrame Articular',
    shortLabel: 'Edema Cóndilo + Derrame',
    clinicalHint:
      'Contusión ósea trabecular en cóndilo femoral lateral (oscura en T1, brillante en PD FatSat y STIR) asociada a aumento de líquido en receso suprarrotuliano.',
    recommendedSequences: 'PD_FS Sagital/Coronal · STIR · T1 SE',
    lesions: [
      {
        centerMm: { x: 19, y: -2, z: 14 },
        radiiMm: { x: 11, y: 12, z: 10 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.92,
      },
      {
        centerMm: { x: 0, y: 22, z: 42 },
        radiiMm: { x: 24, y: 8.5, z: 19 },
        tissueId: TissueId.CSF,
        strength: 0.95,
      },
    ],
  },
  'magnetica-msk-ankle-v1': {
    id: 'path-ankle-talus-edema',
    title: 'Lesión Osteocondral / Edema Astragalino + Derrame',
    shortLabel: 'Edema Astrágalo (STIR+)',
    clinicalHint:
      'Edema óseo subcondral en cúpula astragalina y líquido articular tibiotalar: se visualizan brillantes en STIR Sagital y PD FatSat Coronal.',
    recommendedSequences: 'STIR Sagital · PD_FS Coronal · T1 SE',
    lesions: [
      {
        centerMm: { x: -4, y: -6, z: 1 },
        radiiMm: { x: 9, y: 9, z: 6.5 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.94,
      },
    ],
  },
  'magnetica-msk-foot-v1': {
    id: 'path-foot-stress-fx',
    title: 'Edema Óseo 2.º Metatarsiano (Fractura por Estrés)',
    shortLabel: 'Fractura Estrés 2.º MT',
    clinicalHint:
      'Intenso edema medular en diáfisis distal del 2.º metatarsiano: hipointenso en T1 y fuertemente hiperintenso en STIR / PD FatSat.',
    recommendedSequences: 'STIR Sagital · PD_FS Axial · T1 SE',
    lesions: [
      {
        centerMm: { x: -10, y: 28, z: -14 },
        radiiMm: { x: 7, y: 14, z: 7 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.94,
      },
    ],
  },
  'magnetica-msk-elbow-v1': {
    id: 'path-elbow-epicondylitis',
    title: 'Edema Epicóndilo Lateral + Derrame Articular',
    shortLabel: 'Epicondilitis + Edema',
    clinicalHint:
      'Edema óseo focal en epicóndilo lateral y aumento de líquido articular (hiperintenso en PD FatSat y STIR).',
    recommendedSequences: 'PD_FS Coronal · STIR Sagital',
    lesions: [
      {
        centerMm: { x: 18, y: 1, z: 8 },
        radiiMm: { x: 8, y: 8, z: 8 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.92,
      },
    ],
  },
  'magnetica-msk-wrist-v1': {
    id: 'path-wrist-scaphoid',
    title: 'Edema Óseo de Escafoides (Fractura Oculta)',
    shortLabel: 'Edema Escafoides',
    clinicalHint:
      'Edema medular focal en escafoides carpiano: oscuro en T1 Coronal y marcadamente brillante en STIR / PD FatSat Coronal.',
    recommendedSequences: 'STIR Coronal · PD_FS Coronal · T1 SE',
    lesions: [
      {
        centerMm: { x: -16, y: 1, z: 2 },
        radiiMm: { x: 7.5, y: 6.5, z: 7.5 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.95,
      },
    ],
  },
  'magnetica-msk-hand-v1': {
    id: 'path-hand-synovitis',
    title: 'Sinovitis / Edema Óseo 2.ª Articulación MCF',
    shortLabel: 'Sinovitis 2.ª MCF',
    clinicalHint:
      'Hiperintensidad inflamatoria periarticular en 2.ª articulación metacarpofalángica visible en STIR Coronal y THRIVE Post-contraste.',
    recommendedSequences: 'STIR Coronal · PD_FS Axial · THRIVE (+Gd)',
    lesions: [
      {
        centerMm: { x: -20, y: 0, z: 6 },
        radiiMm: { x: 7.5, y: 6.5, z: 7.5 },
        tissueId: TissueId.PATH_EDEMA_STROKE,
        strength: 0.94,
      },
    ],
  },
};

export function getPathologyCaseForVolume(volumeId: string): PathologyCase | null {
  return PATHOLOGY_BY_VOLUME_ID[volumeId] ?? null;
}
