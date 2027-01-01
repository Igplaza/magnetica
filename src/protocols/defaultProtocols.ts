import type {
  ArtifactConfig,
  FieldStrength,
  PatientRecord,
  PlaneOrientation,
  ProtocolTemplate,
  ScannerConfig,
  SequenceItem,
  SequenceParams,
  SequenceType,
  StackGeometry,
} from '../types/mri';

export const DEFAULT_ARTIFACTS: ArtifactConfig = {
  enabled: true,
  motionLevel: 0,
  aliasingEnabled: false,
  chemicalShiftEnabled: true,
  gibbsLevel: 0,
  susceptibilityLevel: 0,
  noiseMultiplier: 0.85,
  crossTalkEnabled: true,
  b0Inhomogeneity: 0,
  fatSatFailure: 0,
  metalArtifact: false,
  zipperArtifact: false,
  spikeArtifact: false,
  senseArtifact: 0,
};

export function createStack(
  orientation: PlaneOrientation,
  overrides: Partial<StackGeometry> = {}
): StackGeometry {
  return {
    id: `stack-${Math.random().toString(36).slice(2, 8)}`,
    name: 'Stack 1',
    orientation,
    center: { x: 0, y: 0, z: 6 },
    angRL: 0,
    angAP: 0,
    angFH: 0,
    fovRead: 230,
    fovPhase: 230,
    sliceThickness: 5.0,
    gap: 1.0,
    numSlices: 22,
    phaseDirection: orientation === 'AXIAL' ? 'RL' : 'AP',
    foldOverSuppression: false,
    oversamplingPercent: 10,
    invertOrder: false,
    satBands: [],
    ...overrides,
  };
}

export function createDefaultSequenceParams(
  type: SequenceType,
  orientation: PlaneOrientation = 'AXIAL',
  field: FieldStrength = 1.5
): SequenceParams {
  const base: SequenceParams = {
    mode: type === 'T1_3D' ? '3D' : '2D',
    stacks: [createStack(orientation)],
    activeStackIndex: 0,
    sliceScanOrder: 'INTERLEAVED',
    tr: 500,
    te: 12,
    ti: 0,
    flipAngle: 90,
    turboFactor: 1,
    echoSpacing: 9.5,
    refocusingAngle: 180,
    fatSuppression: 'NONE',
    profileOrder: 'LINEAR',
    driveEquilibrium: false,
    mtc: false,
    dixonOutput: 'WATER',
    contrastPhase: 'PRE',
    matrixFreq: 256,
    matrixPhase: 224,
    reconMatrix: 320,
    scanPercentage: 85,
    halfscan: 1.0,
    bandwidthHzPx: 220,
    clearHomogeneity: true,
    senseFactor: 1.0,
    compressedSense: false,
    csSenseFactor: 2.0,
    nsa: 1,
    multiVane: false,
    bValues: [0, 1000],
    diffusionDirections: 3,
    epiFactor: 45,
    computeAdc: true,
    cardiacGating: false,
    respiratoryTrigger: false,
    heartRateBpm: 70,
    triggerDelayMs: 0,
    breathHold: false,
    sarMode: 'NORMAL',
    pnsMode: 'NORMAL',
    artifacts: { ...DEFAULT_ARTIFACTS },
  };

  switch (type) {
    case 'SURVEY':
      return {
        ...base,
        stacks: [createStack('AXIAL', { numSlices: 9, sliceThickness: 8, gap: 6, fovRead: 260, fovPhase: 260 })],
        tr: 12,
        te: 4.6,
        flipAngle: 25,
        matrixFreq: 160,
        matrixPhase: 128,
        bandwidthHzPx: 380,
        nsa: 1,
      };

    case 'T1_SE':
      return {
        ...base,
        tr: field === 3.0 ? 600 : 500,
        te: 12,
        flipAngle: 90,
        turboFactor: 1,
        matrixFreq: 256,
        matrixPhase: 224,
        bandwidthHzPx: 200,
        nsa: 2,
      };

    case 'T2_TSE':
      return {
        ...base,
        tr: field === 3.0 ? 4800 : 4000,
        te: 100,
        flipAngle: 90,
        turboFactor: field === 3.0 ? 14 : 16,
        echoSpacing: 11,
        refocusingAngle: field === 3.0 ? 120 : 145,
        matrixFreq: 288,
        matrixPhase: 240,
        bandwidthHzPx: 220,
        senseFactor: 1.5,
        nsa: 2,
      };

    case 'PD_TSE':
      return {
        ...base,
        tr: 3400,
        te: 28,
        flipAngle: 90,
        turboFactor: 10,
        echoSpacing: 9,
        refocusingAngle: field === 3.0 ? 120 : 145,
        matrixFreq: 288,
        matrixPhase: 240,
        bandwidthHzPx: 210,
        nsa: 1,
      };

    case 'PD_FS':
      return {
        ...base,
        tr: 3600,
        te: 32,
        flipAngle: 90,
        turboFactor: 10,
        echoSpacing: 9.5,
        refocusingAngle: field === 3.0 ? 120 : 135,
        fatSuppression: 'SPAIR',
        matrixFreq: 288,
        matrixPhase: 240,
        bandwidthHzPx: 220,
        senseFactor: 1.5,
        nsa: 2,
      };

    case 'FLAIR':
      return {
        ...base,
        tr: field === 3.0 ? 11000 : 9000,
        te: 120,
        ti: field === 3.0 ? 2800 : 2500,
        flipAngle: 90,
        turboFactor: 22,
        echoSpacing: 10.5,
        refocusingAngle: field === 3.0 ? 120 : 140,
        matrixFreq: 256,
        matrixPhase: 208,
        bandwidthHzPx: 240,
        senseFactor: 1.6,
        nsa: 1,
      };

    case 'STIR':
      return {
        ...base,
        tr: 4500,
        te: 60,
        ti: field === 3.0 ? 210 : 165,
        flipAngle: 90,
        turboFactor: 12,
        echoSpacing: 10,
        refocusingAngle: field === 3.0 ? 120 : 140,
        fatSuppression: 'STIR',
        matrixFreq: 256,
        matrixPhase: 208,
        bandwidthHzPx: 230,
        nsa: 2,
      };

    case 'DWI':
      return {
        ...base,
        tr: 3800,
        te: 84,
        flipAngle: 90,
        epiFactor: 45,
        fatSuppression: 'SPIR',
        matrixFreq: 144,
        matrixPhase: 144,
        bandwidthHzPx: 1450,
        senseFactor: 2.0,
        nsa: 2,
        bValues: [0, 1000],
        diffusionDirections: 3,
        computeAdc: true,
      };

    case 'GRE_FFE':
      return {
        ...base,
        tr: 480,
        te: 18,
        flipAngle: 20,
        matrixFreq: 256,
        matrixPhase: 208,
        bandwidthHzPx: 160,
        nsa: 1,
      };

    case 'BSSFP':
      return {
        ...base,
        tr: 6.2,
        te: 3.1,
        flipAngle: 50,
        matrixFreq: 256,
        matrixPhase: 256,
        bandwidthHzPx: 540,
        nsa: 2,
      };

    case 'T1_3D':
      return {
        ...base,
        mode: '3D',
        stacks: [
          createStack('SAGITTAL', {
            numSlices: 40,
            sliceThickness: 2.5,
            gap: 0,
            fovRead: 240,
            fovPhase: 240,
          }),
        ],
        tr: 8.2,
        te: 3.8,
        flipAngle: 8,
        matrixFreq: 240,
        matrixPhase: 240,
        bandwidthHzPx: 240,
        senseFactor: 2.0,
        compressedSense: true,
        nsa: 1,
      };

    case 'THRIVE_LAVA':
      return {
        ...base,
        mode: '3D',
        stacks: [
          createStack('AXIAL', {
            numSlices: 44,
            sliceThickness: 3.0,
            gap: 0,
            fovRead: 360,
            fovPhase: 280,
            phaseDirection: 'AP',
            center: { x: 0, y: 0, z: 0 },
          }),
        ],
        tr: 4.2,
        te: 2.0,
        flipAngle: 10,
        fatSuppression: 'SPAIR',
        contrastPhase: 'PORTAL_VENOUS',
        matrixFreq: 256,
        matrixPhase: 192,
        bandwidthHzPx: 520,
        senseFactor: 2.2,
        compressedSense: true,
        csSenseFactor: 2.5,
        breathHold: true,
        nsa: 1,
      };

    case 'DIXON':
      return {
        ...base,
        mode: '3D',
        stacks: [
          createStack('AXIAL', {
            numSlices: 40,
            sliceThickness: 3.5,
            gap: 0,
            fovRead: 360,
            fovPhase: 280,
            phaseDirection: 'AP',
            center: { x: 0, y: 0, z: 0 },
          }),
        ],
        tr: 5.8,
        te: 2.3,
        flipAngle: 10,
        fatSuppression: 'DIXON',
        dixonOutput: 'OUT_PHASE',
        matrixFreq: 256,
        matrixPhase: 192,
        bandwidthHzPx: 620,
        senseFactor: 2.0,
        breathHold: true,
        nsa: 1,
      };

    case 'TOF_MRA':
      return {
        ...base,
        mode: '3D',
        stacks: [
          createStack('AXIAL', {
            numSlices: 40,
            sliceThickness: 1.6,
            gap: 0,
            fovRead: 200,
            fovPhase: 180,
            center: { x: 0, y: 0, z: 0 },
          }),
        ],
        tr: 23,
        te: 3.5,
        flipAngle: 18,
        mtc: true,
        matrixFreq: 320,
        matrixPhase: 224,
        bandwidthHzPx: 220,
        senseFactor: 2.0,
        nsa: 1,
      };

    case 'SWI':
      return {
        ...base,
        mode: '3D',
        stacks: [
          createStack('AXIAL', {
            numSlices: 36,
            sliceThickness: 2.0,
            gap: 0,
            fovRead: 230,
            fovPhase: 200,
            center: { x: 0, y: 0, z: 6 },
          }),
        ],
        tr: 31,
        te: 24,
        flipAngle: 15,
        matrixFreq: 288,
        matrixPhase: 224,
        bandwidthHzPx: 140,
        senseFactor: 2.0,
        nsa: 1,
      };

    default:
      return base;
  }
}

export function createBrainProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: `proto-brain-${field}`,
    name: `Cerebro Estándar (${field.toFixed(1)} T)`,
    region: 'Cerebro',
    fieldStrength: field,
    available: true,
    description:
      'Protocolo neurológico completo: Survey localizador, T1 SE sagital, T2 TSE axial, FLAIR axial, DWI/ADC axial, T2 TSE coronal y T1 3D FFE.',
    sequences: [
      {
        name: 'Survey / Localizer 3-Planos',
        type: 'SURVEY',
        params: createDefaultSequenceParams('SURVEY', 'AXIAL', field),
      },
      {
        name: 'T1W_SE Sagital',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'SAGITTAL', field),
          stacks: [
            createStack('SAGITTAL', {
              numSlices: 21,
              sliceThickness: 5.0,
              gap: 1.0,
              fovRead: 240,
              fovPhase: 240,
              phaseDirection: 'AP',
            }),
          ],
        },
      },
      {
        name: 'T2W_TSE Axial',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'AXIAL', field),
          stacks: [
            createStack('AXIAL', {
              numSlices: 25,
              sliceThickness: 5.0,
              gap: 1.0,
              fovRead: 230,
              fovPhase: 210,
              phaseDirection: 'RL',
              angRL: -8,
            }),
          ],
        },
      },
      {
        name: 'T2W_FLAIR Axial',
        type: 'FLAIR',
        params: {
          ...createDefaultSequenceParams('FLAIR', 'AXIAL', field),
          stacks: [
            createStack('AXIAL', {
              numSlices: 25,
              sliceThickness: 5.0,
              gap: 1.0,
              fovRead: 230,
              fovPhase: 210,
              phaseDirection: 'RL',
              angRL: -8,
            }),
          ],
        },
      },
      {
        name: 'DWI_EPI Axial (+ADC)',
        type: 'DWI',
        params: {
          ...createDefaultSequenceParams('DWI', 'AXIAL', field),
          stacks: [
            createStack('AXIAL', {
              numSlices: 25,
              sliceThickness: 5.0,
              gap: 1.0,
              fovRead: 230,
              fovPhase: 230,
              phaseDirection: 'AP',
              angRL: -8,
            }),
          ],
        },
      },
      {
        name: 'T2W_TSE Coronal',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'CORONAL', field),
          stacks: [
            createStack('CORONAL', {
              numSlices: 23,
              sliceThickness: 5.0,
              gap: 1.0,
              fovRead: 230,
              fovPhase: 230,
              phaseDirection: 'RL',
            }),
          ],
        },
      },
      {
        name: 'T1W_3D_FFE Sagital',
        type: 'T1_3D',
        params: createDefaultSequenceParams('T1_3D', 'SAGITTAL', field),
      },
    ],
  };
}

export function createCervicalSpineProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-cspine',
    name: 'Columna Cervical Completa (C1–T2 + Cuello)',
    region: 'Columna Cervical',
    fieldStrength: field,
    available: true,
    description:
      'Columna cervical FOV completo real (C1–T2, base de cráneo, tráquea y grasa posterior): Survey, T2 TSE sagital, T1 SE sagital, STIR sagital (supresión grasa posterior) y T2* FFE axial.',
    sequences: [
      {
        name: 'Survey / Localizer Cervical',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 9, sliceThickness: 6, gap: 3, fovRead: 250, fovPhase: 220, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T2W_TSE Sagital Cervical',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 15, sliceThickness: 3.0, gap: 0.3, fovRead: 240, fovPhase: 220, phaseDirection: 'AP', center: { x: 0, y: 0, z: 0 } })],
          matrixFreq: 320,
          matrixPhase: 240,
        },
      },
      {
        name: 'T1W_SE Sagital Cervical',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 15, sliceThickness: 3.0, gap: 0.3, fovRead: 240, fovPhase: 220, phaseDirection: 'AP', center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'STIR Sagital Cervical (FatSat)',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 15, sliceThickness: 3.5, gap: 0.4, fovRead: 240, fovPhase: 220, phaseDirection: 'AP', center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T2W_FFE (GRE) Axial C3–C7',
        type: 'GRE_FFE',
        params: {
          ...createDefaultSequenceParams('GRE_FFE', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 22, sliceThickness: 3.0, gap: 0.5, fovRead: 180, fovPhase: 180, phaseDirection: 'RL', center: { x: 0, y: 0, z: -15 } })],
        },
      },
    ],
  };
}

export function createLumbarSpineProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-lspine',
    name: 'Columna Lumbar / Dorsal Baja (T11–S1)',
    region: 'Columna Lumbar',
    fieldStrength: field,
    available: true,
    description:
      'Columna lumbar completa real con discos, canal raquídeo, musculatura paravertebral y grasa posterior: Survey, T2 TSE sagital, T1 SE sagital, STIR sagital y T2 TSE axial.',
    sequences: [
      {
        name: 'Survey / Localizer Lumbar',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 9, sliceThickness: 6, gap: 3, fovRead: 280, fovPhase: 260, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T2W_TSE Sagital Lumbar',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 15, sliceThickness: 4.0, gap: 0.4, fovRead: 280, fovPhase: 260, phaseDirection: 'AP', center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T1W_SE Sagital Lumbar',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 15, sliceThickness: 4.0, gap: 0.4, fovRead: 280, fovPhase: 260, phaseDirection: 'AP', center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'STIR Sagital Lumbar (Supresión Grasa)',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 15, sliceThickness: 4.0, gap: 0.4, fovRead: 280, fovPhase: 260, phaseDirection: 'AP', center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T2W_TSE Axial L4–S1',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 18, sliceThickness: 4.0, gap: 0.4, fovRead: 220, fovPhase: 220, phaseDirection: 'RL', center: { x: 0, y: 0, z: -20 } })],
        },
      },
    ],
  };
}

export function createShoulderProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-shoulder',
    name: 'Hombro Real (Manguito Rotador)',
    region: 'Hombro',
    fieldStrength: field,
    available: true,
    description:
      'Protocolo MSK de Hombro real: Survey, PD FatSat Coronal Oblicuo, T1 SE Coronal Oblicuo, PD FatSat Axial, T2 TSE Sagital Oblicuo y STIR Coronal.',
    sequences: [
      {
        name: 'Survey / Localizer Hombro',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 9, sliceThickness: 6, gap: 3, fovRead: 220, fovPhase: 220, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'PD_FS (SPAIR) Coronal Oblicuo',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 19, sliceThickness: 3.5, gap: 0.4, fovRead: 180, fovPhase: 180, angFH: -25, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T1W_SE Coronal Oblicuo',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 19, sliceThickness: 3.5, gap: 0.4, fovRead: 180, fovPhase: 180, angFH: -25, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'PD_FS (SPAIR) Axial Hombro',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 20, sliceThickness: 3.5, gap: 0.4, fovRead: 180, fovPhase: 180, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T2W_TSE Sagital Oblicuo',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 17, sliceThickness: 4.0, gap: 0.4, fovRead: 180, fovPhase: 180, angFH: -25, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'STIR Coronal Hombro',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 17, sliceThickness: 4.0, gap: 0.4, fovRead: 180, fovPhase: 180, angFH: -25, center: { x: 0, y: 0, z: 0 } })],
        },
      },
    ],
  };
}

export function createElbowProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-elbow',
    name: 'Codo Estándar (MSK)',
    region: 'Codo',
    fieldStrength: field,
    available: true,
    description: 'Protocolo MSK de Codo: Survey, PD FatSat Coronal, T1 SE Coronal, PD FatSat Axial y STIR Sagital.',
    sequences: [
      {
        name: 'Survey / Localizer Codo',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 9, sliceThickness: 5, gap: 2, fovRead: 150, fovPhase: 150, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'PD_FS (SPAIR) Coronal Codo',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 18, sliceThickness: 3.0, gap: 0.3, fovRead: 140, fovPhase: 140, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T1W_SE Coronal Codo',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 18, sliceThickness: 3.0, gap: 0.3, fovRead: 140, fovPhase: 140, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'PD_FS Axial Codo',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 20, sliceThickness: 3.5, gap: 0.4, fovRead: 130, fovPhase: 130, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'STIR Sagital Codo',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 17, sliceThickness: 3.5, gap: 0.3, fovRead: 140, fovPhase: 140, center: { x: 0, y: 0, z: 0 } })],
        },
      },
    ],
  };
}

export function createWristProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-wrist',
    name: 'Muñeca Alta Resolución (Carpo / TFCC)',
    region: 'Muñeca',
    fieldStrength: field,
    available: true,
    description: 'Protocolo MSK de Muñeca: Survey, PD FatSat Coronal, T1 SE Coronal, STIR Coronal, PD FatSat Axial (túnel carpiano).',
    sequences: [
      {
        name: 'Survey / Localizer Muñeca',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 9, sliceThickness: 4, gap: 2, fovRead: 120, fovPhase: 120, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'PD_FS Coronal Muñeca (Carpo)',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 16, sliceThickness: 2.5, gap: 0.2, fovRead: 110, fovPhase: 110, center: { x: 0, y: 0, z: 5 } })],
        },
      },
      {
        name: 'T1W_SE Coronal Muñeca',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 16, sliceThickness: 2.5, gap: 0.2, fovRead: 110, fovPhase: 110, center: { x: 0, y: 0, z: 5 } })],
        },
      },
      {
        name: 'STIR Coronal Muñeca',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 16, sliceThickness: 2.5, gap: 0.3, fovRead: 110, fovPhase: 110, center: { x: 0, y: 0, z: 5 } })],
        },
      },
      {
        name: 'PD_FS Axial Túnel Carpiano',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 18, sliceThickness: 3.0, gap: 0.3, fovRead: 100, fovPhase: 100, center: { x: 0, y: 0, z: 8 } })],
        },
      },
    ],
  };
}

export function createHandProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-hand',
    name: 'Mano Completa (MSK / Artritis)',
    region: 'Mano',
    fieldStrength: field,
    available: true,
    description: 'Protocolo de Mano: Survey, T1 SE Coronal, STIR Coronal, PD FatSat Axial y THRIVE / LAVA 3D FatSat Post-contraste.',
    sequences: [
      {
        name: 'Survey / Localizer Mano',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 9, sliceThickness: 4, gap: 2, fovRead: 190, fovPhase: 150, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T1W_SE Coronal Mano',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 16, sliceThickness: 2.5, gap: 0.3, fovRead: 180, fovPhase: 140, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'STIR Coronal Mano',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 16, sliceThickness: 2.5, gap: 0.3, fovRead: 180, fovPhase: 140, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'PD_FS Axial Mano',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 22, sliceThickness: 3.5, gap: 0.5, fovRead: 130, fovPhase: 100, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'THRIVE / LAVA 3D Coronal (+Gd)',
        type: 'THRIVE_LAVA',
        params: {
          ...createDefaultSequenceParams('THRIVE_LAVA', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 28, sliceThickness: 1.5, gap: 0, fovRead: 180, fovPhase: 140, center: { x: 0, y: 0, z: 0 } })],
          contrastPhase: 'PORTAL_VENOUS',
        },
      },
    ],
  };
}

export function createAbdomenProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-abdomen',
    name: 'Abdomen Completo Real (THRIVE / LAVA + mDIXON)',
    region: 'Abdomen',
    fieldStrength: field,
    available: true,
    description:
      'Protocolo hepático/abdominal completo real (Hígado, Bazo, Riñones, Vesícula, Aorta, VCI): Survey, T2 TSE, mDIXON In/Out/Water/Fat, THRIVE/LAVA 3D Dinámico (Pre/Arterial/Portal), STIR y DWI/ADC.',
    sequences: [
      {
        name: 'Survey / Localizer Abdomen',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 9, sliceThickness: 8, gap: 6, fovRead: 380, fovPhase: 300, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T2W_TSE Axial Abdomen',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 26, sliceThickness: 6.0, gap: 1.0, fovRead: 360, fovPhase: 280, phaseDirection: 'AP', center: { x: 0, y: 0, z: 0 } })],
          respiratoryTrigger: true,
        },
      },
      {
        name: 'mDIXON / LAVA-Flex Axial (Out-Phase)',
        type: 'DIXON',
        params: {
          ...createDefaultSequenceParams('DIXON', 'AXIAL', field),
          dixonOutput: 'OUT_PHASE',
        },
      },
      {
        name: 'THRIVE / LAVA 3D Pre-Contraste',
        type: 'THRIVE_LAVA',
        params: {
          ...createDefaultSequenceParams('THRIVE_LAVA', 'AXIAL', field),
          contrastPhase: 'PRE',
        },
      },
      {
        name: 'THRIVE / LAVA 3D Fase Arterial',
        type: 'THRIVE_LAVA',
        params: {
          ...createDefaultSequenceParams('THRIVE_LAVA', 'AXIAL', field),
          contrastPhase: 'ARTERIAL',
        },
      },
      {
        name: 'THRIVE / LAVA 3D Fase Venosa Portal',
        type: 'THRIVE_LAVA',
        params: {
          ...createDefaultSequenceParams('THRIVE_LAVA', 'AXIAL', field),
          contrastPhase: 'PORTAL_VENOUS',
        },
      },
      {
        name: 'STIR Coronal Abdomen (Supresión Grasa)',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 24, sliceThickness: 6.0, gap: 1.0, fovRead: 360, fovPhase: 320, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'DWI_EPI Axial Abdomen (+ADC)',
        type: 'DWI',
        params: {
          ...createDefaultSequenceParams('DWI', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 26, sliceThickness: 6.0, gap: 1.0, fovRead: 360, fovPhase: 280, phaseDirection: 'AP', center: { x: 0, y: 0, z: 0 } })],
          bValues: [0, 500, 1000],
        },
      },
    ],
  };
}

export function createProstateProtocol(field: FieldStrength = 3.0): ProtocolTemplate {
  return {
    id: 'proto-prostate',
    name: 'Pelvis Completa + Próstata mpRM (3.0 T)',
    region: 'Próstata',
    fieldStrength: field,
    available: true,
    description:
      'Pelvis humana completa real (Sacro, Caderas, Vejiga, Recto, Grasa subcutánea) con foco de alta resolución en Próstata: Survey pelvis completa, T2 Sagital, T2 Axial alta resolución, STIR pelvis, THRIVE/LAVA dinámico y DWI/ADC.',
    sequences: [
      {
        name: 'Survey Pelvis Completa',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 9, sliceThickness: 8, gap: 6, fovRead: 360, fovPhase: 280, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'T2W_TSE Sagital Pelvis Completa',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 21, sliceThickness: 4.0, gap: 0.4, fovRead: 260, fovPhase: 260, phaseDirection: 'AP', center: { x: 0, y: 5, z: -20 } })],
        },
      },
      {
        name: 'T2W_TSE Axial Alta Res (Foco Próstata)',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 20, sliceThickness: 3.0, gap: 0.0, fovRead: 200, fovPhase: 200, phaseDirection: 'RL', foldOverSuppression: true, oversamplingPercent: 50, center: { x: 10, y: 3, z: -65 } })],
          matrixFreq: 320,
          matrixPhase: 288,
          nsa: 2,
        },
      },
      {
        name: 'T2W_TSE Coronal Alta Res (Próstata)',
        type: 'T2_TSE',
        params: {
          ...createDefaultSequenceParams('T2_TSE', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 18, sliceThickness: 3.0, gap: 0.3, fovRead: 210, fovPhase: 210, phaseDirection: 'RL', foldOverSuppression: true, oversamplingPercent: 50, center: { x: 10, y: 3, z: -60 } })],
        },
      },
      {
        name: 'STIR Coronal Pelvis Completa',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'CORONAL', field),
          tr: field === 3.0 ? 5200 : 4500,
          turboFactor: field === 3.0 ? 10 : 12,
          refocusingAngle: field === 3.0 ? 115 : 160,
          stacks: [createStack('CORONAL', { numSlices: 22, sliceThickness: 5.0, gap: 0.5, fovRead: 360, fovPhase: 280, phaseDirection: 'RL', center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'THRIVE / LAVA 3D Pelvis Dinámico (+Gd)',
        type: 'THRIVE_LAVA',
        params: {
          ...createDefaultSequenceParams('THRIVE_LAVA', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 32, sliceThickness: 3.0, gap: 0, fovRead: 300, fovPhase: 240, phaseDirection: 'AP', center: { x: 5, y: 3, z: -55 } })],
          contrastPhase: 'PORTAL_VENOUS',
        },
      },
      {
        name: 'DWI_EPI Axial Próstata (+ADC)',
        type: 'DWI',
        params: {
          ...createDefaultSequenceParams('DWI', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 20, sliceThickness: 3.0, gap: 0.0, fovRead: 210, fovPhase: 210, phaseDirection: 'AP', foldOverSuppression: true, oversamplingPercent: 30, center: { x: 10, y: 3, z: -65 } })],
          bValues: [0, 1000, 2000],
        },
      },
    ],
  };
}

export function createKneeProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-knee',
    name: 'Rodilla Completa (Meniscos / LCA / Cartílago)',
    region: 'Rodilla',
    fieldStrength: field,
    available: true,
    description:
      'Protocolo MSK de Rodilla: Survey, PD FatSat Sagital (angulado al LCA), T1 SE Coronal, PD FatSat Coronal, PD FatSat Axial (rótula/cartílago) y STIR Sagital.',
    sequences: [
      {
        name: 'Survey / Localizer Rodilla',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 9, sliceThickness: 6, gap: 3, fovRead: 180, fovPhase: 180, center: { x: 0, y: 0, z: 0 } })],
        },
      },
      {
        name: 'PD_FS (SPAIR) Sagital Rodilla (LCA)',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 22, sliceThickness: 3.0, gap: 0.3, fovRead: 160, fovPhase: 160, angFH: -10, phaseDirection: 'AP', center: { x: 0, y: 0, z: 5 } })],
        },
      },
      {
        name: 'T1W_SE Coronal Rodilla',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 20, sliceThickness: 3.0, gap: 0.3, fovRead: 160, fovPhase: 160, phaseDirection: 'RL', center: { x: 0, y: 0, z: 5 } })],
        },
      },
      {
        name: 'PD_FS (SPAIR) Coronal Rodilla',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 20, sliceThickness: 3.0, gap: 0.3, fovRead: 160, fovPhase: 160, phaseDirection: 'RL', center: { x: 0, y: 0, z: 5 } })],
        },
      },
      {
        name: 'PD_FS Axial Rótula / Cartílago',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 22, sliceThickness: 3.5, gap: 0.4, fovRead: 160, fovPhase: 160, phaseDirection: 'RL', center: { x: 0, y: 4, z: 12 } })],
        },
      },
      {
        name: 'STIR Sagital Rodilla',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 20, sliceThickness: 3.5, gap: 0.4, fovRead: 160, fovPhase: 160, phaseDirection: 'AP', center: { x: 0, y: 0, z: 5 } })],
        },
      },
    ],
  };
}

export function createAnkleProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-ankle',
    name: 'Tobillo Completo (Aquiles / Astrágalo / Ligamentos)',
    region: 'Tobillo',
    fieldStrength: field,
    available: true,
    description:
      'Protocolo MSK de Tobillo: Survey, T1 SE Sagital, STIR Sagital (Aquiles / Kager / fascia plantar), PD FatSat Coronal y PD FatSat Axial (maléolos y tendones).',
    sequences: [
      {
        name: 'Survey / Localizer Tobillo',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 9, sliceThickness: 5, gap: 2, fovRead: 170, fovPhase: 170, center: { x: 0, y: 0, z: -5 } })],
        },
      },
      {
        name: 'T1W_SE Sagital Tobillo',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 19, sliceThickness: 3.0, gap: 0.3, fovRead: 160, fovPhase: 160, phaseDirection: 'AP', center: { x: 0, y: 0, z: -8 } })],
        },
      },
      {
        name: 'STIR Sagital Tobillo (Aquiles/Fascia)',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 19, sliceThickness: 3.0, gap: 0.3, fovRead: 160, fovPhase: 160, phaseDirection: 'AP', center: { x: 0, y: 0, z: -8 } })],
        },
      },
      {
        name: 'PD_FS (SPAIR) Coronal Tobillo',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 20, sliceThickness: 3.0, gap: 0.3, fovRead: 150, fovPhase: 150, phaseDirection: 'RL', center: { x: 0, y: -4, z: -6 } })],
        },
      },
      {
        name: 'PD_FS Axial Maléolos / Tendones',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 22, sliceThickness: 3.5, gap: 0.4, fovRead: 150, fovPhase: 150, phaseDirection: 'RL', center: { x: 0, y: -6, z: -2 } })],
        },
      },
    ],
  };
}

export function createFootProtocol(field: FieldStrength = 1.5): ProtocolTemplate {
  return {
    id: 'proto-foot',
    name: 'Pie Completo (Retropié / Mediopié / Antepié)',
    region: 'Pie',
    fieldStrength: field,
    available: true,
    description:
      'Protocolo MSK de Pie Completo: Survey, T1 SE Sagital, STIR Sagital (fascia plantar / edema óseo), PD FatSat Axial (eje largo metatarsianos) y PD FatSat Coronal (eje corto antepié).',
    sequences: [
      {
        name: 'Survey / Localizer Pie',
        type: 'SURVEY',
        params: {
          ...createDefaultSequenceParams('SURVEY', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 9, sliceThickness: 5, gap: 2, fovRead: 210, fovPhase: 150, center: { x: 0, y: 0, z: -8 } })],
        },
      },
      {
        name: 'T1W_SE Sagital Pie Completo',
        type: 'T1_SE',
        params: {
          ...createDefaultSequenceParams('T1_SE', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 20, sliceThickness: 3.0, gap: 0.3, fovRead: 210, fovPhase: 140, phaseDirection: 'AP', center: { x: 0, y: 0, z: -8 } })],
        },
      },
      {
        name: 'STIR Sagital Pie (Fascia / Médula)',
        type: 'STIR',
        params: {
          ...createDefaultSequenceParams('STIR', 'SAGITTAL', field),
          stacks: [createStack('SAGITTAL', { numSlices: 20, sliceThickness: 3.0, gap: 0.3, fovRead: 210, fovPhase: 140, phaseDirection: 'AP', center: { x: 0, y: 0, z: -8 } })],
        },
      },
      {
        name: 'PD_FS Axial Eje Largo (Metatarsianos)',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'AXIAL', field),
          stacks: [createStack('AXIAL', { numSlices: 18, sliceThickness: 3.0, gap: 0.3, fovRead: 140, fovPhase: 210, phaseDirection: 'RL', center: { x: 0, y: 8, z: -12 } })],
        },
      },
      {
        name: 'PD_FS Coronal Eje Corto (Antepié)',
        type: 'PD_FS',
        params: {
          ...createDefaultSequenceParams('PD_FS', 'CORONAL', field),
          stacks: [createStack('CORONAL', { numSlices: 22, sliceThickness: 3.5, gap: 0.4, fovRead: 130, fovPhase: 110, phaseDirection: 'RL', center: { x: 0, y: 26, z: -14 } })],
        },
      },
    ],
  };
}

export const PENDING_ANATOMY_PROTOCOLS: ProtocolTemplate[] = [
  {
    id: 'proto-more-pending',
    name: 'Mama / CardioRM (Próximamente — o importar NIfTI/DICOM)',
    region: 'Mama',
    fieldStrength: 1.5,
    available: false,
    description: 'Anatomías adicionales planificadas (también podés importar cualquier NIfTI/DICOM local en Paciente / Equipo).',
    sequences: [],
  },
];

export function instantiateProtocolSequences(proto: ProtocolTemplate): SequenceItem[] {
  return proto.sequences.map((s, idx) => ({
    id: `seq-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    name: s.name,
    type: s.type,
    status: 'PENDING',
    params: structuredClone(s.params),
    baselineParams: structuredClone(s.params),
  }));
}

export const DEFAULT_PATIENT: PatientRecord = {
  id: 'pat-default-001',
  name: 'PACIENTE SIMULADO, 01',
  patientId: 'SIM-2026-0001',
  age: 34,
  weightKg: 72,
  heightCm: 174,
  position: 'HFS',
  isocenterOffsetMm: 0,
  studyDescription: 'RM Encéfalo sin contraste (Simulación)',
  anatomyRegion: 'Cerebro',
};

export function createScannerConfig(field: FieldStrength = 1.5): ScannerConfig {
  return field === 3.0
    ? {
        modelName: 'MAGNETICA Nova 3.0T (Simulado)',
        fieldStrength: 3.0,
        maxGradientMTm: 45,
        maxSlewRateTmS: 200,
        coil: 'dStream Head 32ch',
        sarLimitNormalWkg: 2.0,
        sarLimitFirstLevelWkg: 4.0,
      }
    : {
        modelName: 'MAGNETICA Core 1.5T (Simulado)',
        fieldStrength: 1.5,
        maxGradientMTm: 33,
        maxSlewRateTmS: 180,
        coil: 'dStream HeadNeck 20ch',
        sarLimitNormalWkg: 2.0,
        sarLimitFirstLevelWkg: 4.0,
      };
}

export interface ParamTooltipInfo {
  title: string;
  meaning: string;
  increaseEffect: string;
  decreaseEffect: string;
}

export const PARAM_TOOLTIPS: Record<string, ParamTooltipInfo> = {
  tr: {
    title: 'TR (Tiempo de Repetición)',
    meaning: 'Tiempo en ms entre pulsos de excitación sucesivos sobre el mismo corte. Controla la recuperación longitudinal (ponderación T1).',
    increaseEffect: 'Más tiempo de adquisición, mayor SNR, más cortes posibles por TR, menor contraste T1.',
    decreaseEffect: 'Menor tiempo de adquisición, mayor contraste T1, menor SNR y menos cortes por TR.',
  },
  te: {
    title: 'TE (Tiempo de Eco)',
    meaning: 'Tiempo en ms desde el pulso de excitación hasta el pico del eco. Controla el decaimiento transversal (ponderación T2/T2*).',
    increaseEffect: 'Mayor ponderación T2 (LCR y edema más brillantes), menor SNR por mayor decaimiento.',
    decreaseEffect: 'Mayor SNR, menor ponderación T2 (más ponderado a T1 o DP).',
  },
  ti: {
    title: 'TI (Tiempo de Inversión)',
    meaning: 'Tiempo entre el pulso inversor de 180° y el pulso de 90°. Anula un tejido cuando TI ≈ 0.693 × T1.',
    increaseEffect: 'Desplaza el punto de anulación hacia tejidos con T1 más largo (p.ej. LCR ~2500-2800 ms en FLAIR).',
    decreaseEffect: 'Desplaza la anulación hacia tejidos con T1 corto (p.ej. grasa ~165-210 ms en STIR).',
  },
  flipAngle: {
    title: 'Flip Angle (Ángulo de Excitación)',
    meaning: 'Ángulo de inclinación de la magnetización neta respecto al eje B0.',
    increaseEffect: 'En GRE aumenta ponderación T1 y SAR; superar el ángulo de Ernst reduce SNR.',
    decreaseEffect: 'En GRE reduce ponderación T1 (más DP/T2*) y disminuye SAR.',
  },
  turboFactor: {
    title: 'Turbo Factor / ETL (Echo Train Length)',
    meaning: 'Cantidad de ecos adquiridos por cada TR en secuencias Turbo Spin Echo.',
    increaseEffect: 'Reduce fuertemente el tiempo de adquisición, pero aumenta SAR y desenfoque T2 (blurring).',
    decreaseEffect: 'Mejora nitidez y reduce SAR, pero incrementa el tiempo de escaneo.',
  },
  fovRead: {
    title: 'FOV Frecuencia / Fase (Field of View)',
    meaning: 'Tamaño físico en mm del campo de visión reconstruido.',
    increaseEffect: 'Mayor cobertura y mayor tamaño de vóxel (más SNR), pero menor resolución espacial.',
    decreaseEffect: 'Mejor resolución espacial, pero menor SNR y mayor riesgo de Aliasing en dirección de fase.',
  },
  sliceThickness: {
    title: 'Espesor de Corte (Slice Thickness)',
    meaning: 'Grosor físico del corte en mm.',
    increaseEffect: 'Aumenta SNR linealmente y la cobertura total, pero incrementa el efecto de volumen parcial.',
    decreaseEffect: 'Mejor resolución en Z y menos volumen parcial, pero cae el SNR.',
  },
  gap: {
    title: 'GAP (Separación entre cortes)',
    meaning: 'Espacio no excitado entre cortes adyacentes en adquisiciones 2D.',
    increaseEffect: 'Aumenta cobertura total y evita Cross-talk, pero puede omitir lesiones pequeñas entre cortes.',
    decreaseEffect: 'Menor riesgo de omitir anatomía, pero si GAP < 10% del espesor aparece Cross-talk.',
  },
  matrixFreq: {
    title: 'Matriz de Adquisición (Frecuencia × Fase)',
    meaning: 'Número de muestras en frecuencia y pasos de codificación de fase.',
    increaseEffect: 'Mayor resolución espacial, pero cae el SNR y (en fase) aumenta el tiempo de escaneo.',
    decreaseEffect: 'Adquisición más rápida y mayor SNR, pero menor detalle espacial y más artefacto de Gibbs.',
  },
  nsa: {
    title: 'NSA / NEX (Promedios de Señal)',
    meaning: 'Número de veces que se adquiere y promedia cada línea del espacio K.',
    increaseEffect: 'Aumenta SNR proporcionalmente a √NSA y atenúa movimiento, pero multiplica el tiempo linealmente.',
    decreaseEffect: 'Reduce tiempo de escaneo linealmente, pero disminuye el SNR.',
  },
  senseFactor: {
    title: 'SENSE (Aceleración Paralela)',
    meaning: 'Factor de submuestreo en fase reconstruido mediante perfiles de sensibilidad de bobina (aproximación educativa).',
    increaseEffect: 'Reduce tiempo de adquisición (~1/R), pero penaliza SNR por √R y factor geométrico g.',
    decreaseEffect: 'Mayor SNR y menor riesgo de artefactos de reconstrucción paralela, pero más tiempo.',
  },
  bandwidthHzPx: {
    title: 'Bandwidth / WFS (Ancho de Banda y Desplazamiento Agua-Grasa)',
    meaning: 'En consolas Philips se expresa habitualmente como WFS (píxeles) o BW (Hz/px). Están inversamente relacionados.',
    increaseEffect: 'Más BW (menor WFS) reduce el desplazamiento químico y el TE mínimo, pero disminuye el SNR (∝ 1/√BW).',
    decreaseEffect: 'Menor BW (mayor WFS) aumenta el SNR, pero incrementa el desplazamiento agua-grasa y la susceptibilidad.',
  },
  acqVoxel: {
    title: 'ACQ Voxel M × P (Tamaño de Vóxel Adquirido, estilo Philips)',
    meaning: 'Define directamente la resolución espacial física en mm; la consola calcula automáticamente la matriz de adquisición (FOV / vóxel).',
    increaseEffect: 'Vóxel más grande → matriz menor, imagen menos nítida pero SNR mucho mayor (∝ volumen del vóxel) y menor tiempo.',
    decreaseEffect: 'Vóxel más chico → matriz mayor, imagen más nítida pero caída fuerte de SNR (más ruido granular) y mayor tiempo.',
  },
  driveEquilibrium: {
    title: 'DRIVE (Driven Equilibrium)',
    meaning: 'Pulso de restauración longitudinal al final del tren TSE que recupera más rápido la magnetización del LCR.',
    increaseEffect: 'Activado: aumenta la señal del LCR en T2 TSE permitiendo usar TR más cortos sin perder contraste.',
    decreaseEffect: 'Desactivado: comportamiento TSE convencional.',
  },
  mtc: {
    title: 'MTC (Magnetization Transfer Contrast)',
    meaning: 'Pulso fuera de resonancia que satura protones ligados a macromoléculas (mielina/parénquima).',
    increaseEffect: 'Activado: atenúa parénquima cerebral aumentando contraste relativo de fluidos/lesiones, pero eleva SAR.',
    decreaseEffect: 'Desactivado: sin atenuación por transferencia de magnetización.',
  },
  multiVane: {
    title: 'MultiVane XD / PROPELLER (Corrección de Movimiento)',
    meaning: 'Adquisición radial por paletas rotatorias que sobremuestrea el centro del espacio K.',
    increaseEffect: 'Activado: reduce fuertemente el artefacto de movimiento/ghosting, a costa de ~35% más tiempo de escaneo.',
    decreaseEffect: 'Desactivado: trayectoria cartesiana estándar más rápida pero sensible al movimiento.',
  },
};
