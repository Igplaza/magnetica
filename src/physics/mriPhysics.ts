import {
  TissueId,
  type DynamicMetrics,
  type FieldStrength,
  type MetricWarning,
  type ScannerConfig,
  type SequenceParams,
  type SequenceType,
  type VolumeData,
} from '../types/mri';
import { getStackCoverageMm } from '../geometry/mprEngine';

export interface TissueProperties {
  id: number;
  name: string;
  t1_15T: number; // ms
  t1_30T: number; // ms
  t2: number; // ms (weakly B0-dependent, slightly shorter at 3T)
  t2Star_15T: number; // ms
  t2Star_30T: number; // ms
  pd: number; // Relative proton density [0..1]
  adc: number; // Apparent diffusion coefficient (10^-3 mm^2/s)
  fatFraction: number; // [0..1]
}

/**
 * Reference tissue relaxation values at 1.5 T and 3.0 T based on published MRI literature
 * (Stanisz et al. 2005, Bottomley et al. 1984, Wansapura et al. 1999).
 * Educational simulation values — not for clinical diagnostic use.
 */
export const TISSUE_TABLE: Record<number, TissueProperties> = {
  [TissueId.AIR]: {
    id: TissueId.AIR,
    name: 'Aire',
    t1_15T: 1,
    t1_30T: 1,
    t2: 0.1,
    t2Star_15T: 0.1,
    t2Star_30T: 0.1,
    pd: 0.0,
    adc: 0.0,
    fatFraction: 0.0,
  },
  [TissueId.CSF]: {
    id: TissueId.CSF,
    name: 'LCR (Líquido Cefalorraquídeo)',
    t1_15T: 4000,
    t1_30T: 4300,
    t2: 2000,
    t2Star_15T: 1200,
    t2Star_30T: 900,
    pd: 1.0,
    adc: 3.0,
    fatFraction: 0.0,
  },
  [TissueId.GM]: {
    id: TissueId.GM,
    name: 'Sustancia Gris (SG)',
    t1_15T: 1120,
    t1_30T: 1330,
    t2: 95,
    t2Star_15T: 66,
    t2Star_30T: 48,
    pd: 0.86,
    adc: 0.85,
    fatFraction: 0.0,
  },
  [TissueId.WM]: {
    id: TissueId.WM,
    name: 'Sustancia Blanca (SB)',
    t1_15T: 780,
    t1_30T: 830,
    t2: 72,
    t2Star_15T: 53,
    t2Star_30T: 42,
    pd: 0.77,
    adc: 0.72,
    fatFraction: 0.0,
  },
  [TissueId.FAT]: {
    id: TissueId.FAT,
    name: 'Grasa / Tejido Adiposo',
    t1_15T: 260,
    t1_30T: 360,
    t2: 85,
    t2Star_15T: 55,
    t2Star_30T: 35,
    pd: 0.98,
    adc: 0.15,
    fatFraction: 1.0,
  },
  [TissueId.MUSCLE]: {
    id: TissueId.MUSCLE,
    name: 'Músculo / Tejido Blando',
    t1_15T: 1000,
    t1_30T: 1410,
    t2: 45,
    t2Star_15T: 32,
    t2Star_30T: 24,
    pd: 0.8,
    adc: 1.2,
    fatFraction: 0.05,
  },
  [TissueId.BONE]: {
    id: TissueId.BONE,
    name: 'Hueso Cortical',
    t1_15T: 500,
    t1_30T: 600,
    t2: 1.0,
    t2Star_15T: 0.5,
    t2Star_30T: 0.4,
    pd: 0.08,
    adc: 0.0,
    fatFraction: 0.0,
  },
  [TissueId.BLOOD]: {
    id: TissueId.BLOOD,
    name: 'Sangre (Flujo)',
    t1_15T: 1440,
    t1_30T: 1930,
    t2: 180,
    t2Star_15T: 90,
    t2Star_30T: 55,
    pd: 0.9,
    adc: 1.8,
    fatFraction: 0.0,
  },
  [TissueId.MARKER]: {
    id: TissueId.MARKER,
    name: 'Foco Hiperintenso / Lesión Educativa',
    t1_15T: 1480,
    t1_30T: 1750,
    t2: 165,
    t2Star_15T: 110,
    t2Star_30T: 80,
    pd: 0.94,
    adc: 0.45, // Restricted diffusion (bright on DWI, dark on ADC)
    fatFraction: 0.0,
  },
  [TissueId.LIVER]: {
    id: TissueId.LIVER,
    name: 'Hígado (Parénquima Hepático)',
    t1_15T: 580,
    t1_30T: 810,
    t2: 46,
    t2Star_15T: 30,
    t2Star_30T: 22,
    pd: 0.82,
    adc: 1.15,
    fatFraction: 0.06,
  },
  [TissueId.SPLEEN]: {
    id: TissueId.SPLEEN,
    name: 'Bazo',
    t1_15T: 1050,
    t1_30T: 1330,
    t2: 75,
    t2Star_15T: 48,
    t2Star_30T: 34,
    pd: 0.88,
    adc: 0.85,
    fatFraction: 0.0,
  },
  [TissueId.KIDNEY]: {
    id: TissueId.KIDNEY,
    name: 'Riñón (Parénquima Renal)',
    t1_15T: 960,
    t1_30T: 1190,
    t2: 88,
    t2Star_15T: 56,
    t2Star_30T: 40,
    pd: 0.9,
    adc: 1.85,
    fatFraction: 0.0,
  },
  [TissueId.MARROW]: {
    id: TissueId.MARROW,
    name: 'Médula Ósea (Trabecular)',
    t1_15T: 310,
    t1_30T: 400,
    t2: 72,
    t2Star_15T: 38,
    t2Star_30T: 26,
    pd: 0.86,
    adc: 0.35,
    fatFraction: 0.82, // High fat fraction -> bright on T1/T2 TSE, DARK on STIR & PD-FS!
  },
  [TissueId.CARTILAGE]: {
    id: TissueId.CARTILAGE,
    name: 'Cartílago Articular / Disco Intervertebral',
    t1_15T: 1020,
    t1_30T: 1240,
    t2: 52,
    t2Star_15T: 35,
    t2Star_30T: 25,
    pd: 0.84,
    adc: 1.35,
    fatFraction: 0.0,
  },
  [TissueId.PROSTATE_PZ]: {
    id: TissueId.PROSTATE_PZ,
    name: 'Próstata — Zona Periférica',
    t1_15T: 1320,
    t1_30T: 1580,
    t2: 138,
    t2Star_15T: 78,
    t2Star_30T: 55,
    pd: 0.92,
    adc: 1.65,
    fatFraction: 0.0,
  },
  [TissueId.PROSTATE_TZ]: {
    id: TissueId.PROSTATE_TZ,
    name: 'Próstata — Zona Transicional / Pared Visceral',
    t1_15T: 1180,
    t1_30T: 1420,
    t2: 68,
    t2Star_15T: 46,
    t2Star_30T: 34,
    pd: 0.82,
    adc: 1.1,
    fatFraction: 0.04,
  },
  [TissueId.PATH_EDEMA_STROKE]: {
    id: TissueId.PATH_EDEMA_STROKE,
    name: 'Patología Educativa — Edema / ACV Agudo',
    t1_15T: 1420,
    t1_30T: 1680,
    t2: 185,
    t2Star_15T: 120,
    t2Star_30T: 88,
    pd: 0.96,
    adc: 0.40, // Strong diffusion restriction (blazing bright DWI, dark ADC) & bright STIR/FLAIR/T2!
    fatFraction: 0.0,
  },
  [TissueId.PATH_HYPERVASCULAR]: {
    id: TissueId.PATH_HYPERVASCULAR,
    name: 'Patología Educativa — Lesión Hipervascular (Hígado)',
    t1_15T: 1120,
    t1_30T: 1380,
    t2: 96,
    t2Star_15T: 62,
    t2Star_30T: 45,
    pd: 0.90,
    adc: 0.68, // Mild diffusion restriction + arterial hyperenhancement & portal washout!
    fatFraction: 0.0,
  },
  [TissueId.PATH_PROSTATE_PIRADS]: {
    id: TissueId.PATH_PROSTATE_PIRADS,
    name: 'Patología Educativa — Foco PI-RADS (Próstata PZ)',
    t1_15T: 1160,
    t1_30T: 1390,
    t2: 68, // Clearly hypointense on T2 against bright PZ (138 ms) without excessive T2 decay on DWI
    t2Star_15T: 42,
    t2Star_30T: 30,
    pd: 0.90,
    adc: 0.38, // Strongly restricted on DWI b=1000/1500 & markedly dark on ADC!
    fatFraction: 0.0,
  },
};

export function getTissueT1(t: TissueProperties, field: FieldStrength): number {
  return field === 3.0 ? t.t1_30T : t.t1_15T;
}

export function getTissueT2(t: TissueProperties, field: FieldStrength): number {
  return field === 3.0 && t.id !== TissueId.CSF ? t.t2 * 0.9 : t.t2;
}

export function getTissueT2Star(t: TissueProperties, field: FieldStrength): number {
  return field === 3.0 ? t.t2Star_30T : t.t2Star_15T;
}

/**
 * Computes analytical MRI signal intensity (0..1000 scale) for a specific tissue
 * under a given sequence, acquisition parameters, and magnetic field strength.
 */
export function computeTissueSignal(
  tissueId: number,
  seqType: SequenceType,
  params: SequenceParams,
  field: FieldStrength,
  bValueOverride?: number
): number {
  const t = TISSUE_TABLE[tissueId];
  if (!t || t.pd <= 0) return 0;

  let t1 = getTissueT1(t, field);
  const t2 = getTissueT2(t, field);
  const t2s = getTissueT2Star(t, field);
  const tr = Math.max(2, params.tr);
  const te = Math.max(0.5, params.te);
  const ti = Math.max(0, params.ti);
  const faRad = (Math.max(1, Math.min(180, params.flipAngle)) * Math.PI) / 180;

  // Dynamic Gadolinium T1-shortening effect for THRIVE / LAVA post-contrast phases
  if (seqType === 'THRIVE_LAVA' && params.contrastPhase !== 'PRE') {
    if (params.contrastPhase === 'ARTERIAL') {
      if (tissueId === TissueId.BLOOD) t1 *= 0.07;
      else if (tissueId === TissueId.PATH_HYPERVASCULAR) t1 *= 0.08; // Early hyperenhancement!
      else if (tissueId === TissueId.PATH_PROSTATE_PIRADS) t1 *= 0.14; // Early focal DCE!
      else if (tissueId === TissueId.KIDNEY || tissueId === TissueId.SPLEEN) t1 *= 0.35;
      else if (tissueId === TissueId.LIVER) t1 *= 0.72;
    } else if (params.contrastPhase === 'PORTAL_VENOUS') {
      if (tissueId === TissueId.BLOOD) t1 *= 0.16;
      else if (tissueId === TissueId.PATH_HYPERVASCULAR) t1 *= 0.88; // Classic portal washout (darker than liver!)
      else if (tissueId === TissueId.PATH_PROSTATE_PIRADS) t1 *= 0.24;
      else if (tissueId === TissueId.PATH_EDEMA_STROKE) t1 *= 0.28; // Synovitis / inflammatory enhancement
      else if (tissueId === TissueId.LIVER) t1 *= 0.36;
      else if (tissueId === TissueId.KIDNEY || tissueId === TissueId.SPLEEN || tissueId === TissueId.PROSTATE_PZ) t1 *= 0.32;
    } else if (params.contrastPhase === 'DELAYED') {
      if (tissueId === TissueId.BLOOD) t1 *= 0.32;
      else if (tissueId === TissueId.PATH_HYPERVASCULAR) t1 *= 0.94; // Persistent delayed washout
      else if (tissueId === TissueId.LIVER || tissueId === TissueId.KIDNEY || tissueId === TissueId.SPLEEN) t1 *= 0.48;
      else if (tissueId === TissueId.CSF) t1 *= 0.65; // Excretory phase hint
    }
  }

  // Blood flow void on Spin Echo / TSE sequences
  let flowFactor = 1.0;
  if (
    tissueId === TissueId.BLOOD &&
    (seqType === 'T1_SE' ||
      seqType === 'T2_TSE' ||
      seqType === 'PD_TSE' ||
      seqType === 'PD_FS' ||
      seqType === 'FLAIR' ||
      seqType === 'STIR')
  ) {
    flowFactor = 0.12;
  }

  let rawSignal = 0;

  switch (seqType) {
    case 'SURVEY':
    case 'GRE_FFE':
    case 'T1_3D':
    case 'THRIVE_LAVA': {
      // Spoiled Gradient Echo (Ernst equation)
      const e1 = Math.exp(-tr / t1);
      const e2s = Math.exp(-te / t2s);
      const denom = 1 - Math.cos(faRad) * e1;
      rawSignal = t.pd * ((Math.sin(faRad) * (1 - e1)) / Math.max(1e-6, denom)) * e2s;
      // Boost display gain for ultra-short TR 3D GRE (THRIVE / LAVA / T1 3D)
      if (tr < 20) rawSignal *= 2.8;
      break;
    }

    case 'TOF_MRA': {
      // 3D Time-of-Flight Angiography: saturated background, fresh inflowing blood maximally bright
      if (tissueId === TissueId.BLOOD) {
        rawSignal = 0.96 * Math.exp(-te / t2s);
      } else {
        const e1 = Math.exp(-tr / t1);
        const denom = 1 - Math.cos(faRad) * e1;
        rawSignal = t.pd * ((Math.sin(faRad) * (1 - e1)) / Math.max(1e-6, denom)) * Math.exp(-te / t2s) * 0.42;
      }
      break;
    }

    case 'SWI': {
      // Susceptibility-Weighted Imaging: strong T2* decay, venous blood/hemorrhage markedly hypointense
      const e1 = Math.exp(-tr / t1);
      const e2s = Math.exp(-te / (tissueId === TissueId.BLOOD ? t2s * 0.18 : t2s));
      const denom = 1 - Math.cos(faRad) * e1;
      rawSignal = t.pd * ((Math.sin(faRad) * (1 - e1)) / Math.max(1e-6, denom)) * e2s * 2.2;
      break;
    }

    case 'DIXON': {
      // mDIXON / LAVA-Flex: exact separation of Water, Fat, In-Phase, and Out-of-Phase
      const e1 = Math.exp(-tr / t1);
      const denom = 1 - Math.cos(faRad) * e1;
      const baseSig = t.pd * ((Math.sin(faRad) * (1 - e1)) / Math.max(1e-6, denom)) * (tr < 20 ? 2.6 : 1.0);
      const f = t.fatFraction;
      const w = 1 - f;
      if (params.dixonOutput === 'WATER') {
        rawSignal = baseSig * w * Math.exp(-te / t2s);
      } else if (params.dixonOutput === 'FAT') {
        rawSignal = baseSig * f * 1.45;
      } else if (params.dixonOutput === 'OUT_PHASE') {
        rawSignal = baseSig * Math.abs(w - f) * Math.exp(-te / t2s);
      } else {
        // IN_PHASE
        rawSignal = baseSig * (w + f) * Math.exp(-te / t2s);
      }
      break;
    }

    case 'BSSFP': {
      // Balanced SSFP (TrueFISP / bFFE): bright fluid AND bright blood
      const denom = 1 + Math.cos(faRad) + (1 - Math.cos(faRad)) * (t1 / Math.max(1, t2));
      rawSignal = t.pd * (Math.sin(faRad) / Math.max(1e-6, denom)) * Math.exp(-te / t2) * 1.35;
      break;
    }

    case 'FLAIR': {
      const inv = Math.abs(1 - 2 * Math.exp(-ti / t1) + Math.exp(-tr / t1));
      rawSignal = t.pd * inv * Math.exp(-te / t2);
      break;
    }

    case 'STIR': {
      // Short-Tau Inversion Recovery: strong T1 nulling of fat & fatty marrow, additive T1+T2 fluid contrast
      const inv = Math.abs(1 - 2 * Math.exp(-ti / t1) + Math.exp(-tr / t1));
      rawSignal = t.pd * inv * Math.exp(-te / t2);
      // Account for residual non-fat-nulling precision: near TI_null of fat (~0.693*T1_fat), fat & marrow drop sharply
      const nullTiFat = 0.693 * getTissueT1(TISSUE_TABLE[TissueId.FAT], field);
      const tiMatch = Math.exp(-(((ti - nullTiFat) / 55) ** 2));
      if (t.fatFraction > 0.4) {
        rawSignal *= 1 - t.fatFraction * 0.92 * tiMatch;
      }
      break;
    }

    case 'DWI': {
      const bVal = bValueOverride ?? params.bValues[params.bValues.length - 1] ?? 1000;
      const e1 = Math.exp(-tr / t1);
      const e2 = Math.exp(-te / t2);
      rawSignal = t.pd * (1 - e1) * e2 * Math.exp(-bVal * t.adc * 1e-3);
      break;
    }

    case 'ADC': {
      return t.adc * 280;
    }

    case 'T1_SE':
    case 'T2_TSE':
    case 'PD_TSE':
    case 'PD_FS':
    default: {
      const refocFactor =
        seqType === 'T2_TSE' || seqType === 'PD_TSE' || seqType === 'PD_FS'
          ? 0.65 + 0.35 * Math.sin(((params.refocusingAngle / 2) * Math.PI) / 180)
          : 1.0;
      rawSignal = t.pd * (1 - Math.exp(-tr / t1)) * Math.exp(-te / t2) * refocFactor;
      break;
    }
  }

  // Philips DRIVE (Driven Equilibrium): accelerates longitudinal recovery of CSF on T2 TSE
  if (params.driveEquilibrium && seqType === 'T2_TSE' && tissueId === TissueId.CSF) {
    rawSignal = Math.min(1.0, rawSignal * 1.28);
  }

  // Magnetization Transfer Contrast (MTC)
  if (
    params.mtc &&
    (tissueId === TissueId.WM || tissueId === TissueId.GM || tissueId === TissueId.MUSCLE)
  ) {
    rawSignal *= tissueId === TissueId.WM ? 0.78 : 0.85;
  }

  // Fat suppression (SPIR, SPAIR, Water Excitation, Dixon Water, THRIVE/LAVA, PD_FS)
  const effectiveFatSat =
    seqType === 'THRIVE_LAVA' || seqType === 'PD_FS'
      ? params.fatSuppression === 'NONE'
        ? 'SPAIR'
        : params.fatSuppression
      : params.fatSuppression;

  if (t.fatFraction > 0.2 && effectiveFatSat !== 'NONE' && seqType !== 'STIR' && seqType !== 'DIXON') {
    const failure = params.artifacts.enabled ? params.artifacts.fatSatFailure / 100 : 0;
    let suppressionEff = 0.88;
    if (effectiveFatSat === 'SPAIR') suppressionEff = 0.94;
    else if (effectiveFatSat === 'DIXON') suppressionEff = 0.96;
    else if (effectiveFatSat === 'WATER_EXCITATION') suppressionEff = 0.90;
    else if (effectiveFatSat === 'SPIR') suppressionEff = 0.85;

    const effectiveSuppress = suppressionEff * (1 - failure * 0.85);
    rawSignal *= 1 - t.fatFraction * effectiveSuppress;
  }

  // Scale to clinical display range [0..960]
  return Math.max(0, Math.min(960, rawSignal * flowFactor * 950));
}

/**
 * Builds a fast 19-entry LUT of signal intensity indexed by TissueId (0..18).
 */
export function buildTissueSignalLUT(
  seqType: SequenceType,
  params: SequenceParams,
  field: FieldStrength,
  bValueOverride?: number
): Float32Array {
  const lut = new Float32Array(19);
  for (let id = 0; id <= 18; id++) {
    lut[id] = computeTissueSignal(id, seqType, params, field, bValueOverride);
  }
  return lut;
}

/**
 * Computes all real-time dynamic acquisition indicators, constraints, and warnings.
 * Explicitly models 2D, 3D, TSE (Turbo Factor), GRE, EPI (DWI), SENSE/Compressed SENSE,
 * NSA, Scan Percentage, Halfscan, Bandwidth, WFS, MultiVane, DRIVE, MTC, B1+rms, and SAR/PNS.
 */
export function computeDynamicMetrics(
  seqType: SequenceType,
  params: SequenceParams,
  scanner: ScannerConfig,
  volume?: VolumeData
): DynamicMetrics {
  const stack = params.stacks[params.activeStackIndex] ?? params.stacks[0];
  const warnings: MetricWarning[] = [];

  const fovRead = Math.max(40, stack.fovRead);
  const fovPhase = Math.max(40, stack.fovPhase);
  const matFreq = Math.max(32, params.matrixFreq);
  const matPhase = Math.max(32, params.matrixPhase);
  const reconMat = Math.max(matFreq, params.reconMatrix);
  const scanPct = Math.max(0.5, Math.min(1.0, params.scanPercentage / 100));
  const halfscan = Math.max(0.6, Math.min(1.0, params.halfscan));
  const effectiveAccel = params.compressedSense
    ? Math.max(1.0, params.csSenseFactor || 2.0)
    : Math.max(1.0, params.senseFactor);
  const nsa = Math.max(1, params.nsa);
  const bw = Math.max(50, params.bandwidthHzPx);
  const etl =
    seqType === 'T2_TSE' ||
    seqType === 'PD_TSE' ||
    seqType === 'PD_FS' ||
    seqType === 'FLAIR' ||
    seqType === 'STIR'
      ? Math.max(1, params.turboFactor)
      : seqType === 'DWI' || seqType === 'ADC'
        ? Math.max(1, params.epiFactor)
        : 1;

  // Spatial resolution & voxel volume
  const effectivePhaseLines = Math.max(16, Math.round(matPhase * scanPct));
  const voxelReadMm = fovRead / matFreq;
  const voxelPhaseMm = fovPhase / effectivePhaseLines;
  const voxelSliceMm = stack.sliceThickness;
  const voxelVolumeMm3 = voxelReadMm * voxelPhaseMm * voxelSliceMm;
  const reconPixelMm = Math.min(fovRead, fovPhase) / reconMat;
  const coverageMm = getStackCoverageMm(stack);
  const tseShotDurationMs = etl > 1 ? Math.round(etl * params.echoSpacing) : 0;

  // Minimum TE and TR constraints (PNS mode affects gradient slew ceiling)
  const pnsSpeedFactor = params.pnsMode === 'HIGH' ? 0.85 : params.pnsMode === 'MODERATE' ? 0.93 : 1.0;
  const readoutDurationMs = (1000 / bw) * 0.5 * pnsSpeedFactor;
  const isFastGre =
    seqType === 'GRE_FFE' ||
    seqType === 'T1_3D' ||
    seqType === 'THRIVE_LAVA' ||
    seqType === 'DIXON' ||
    seqType === 'TOF_MRA' ||
    seqType === 'SWI' ||
    seqType === 'BSSFP' ||
    seqType === 'SURVEY';
  const minTeMs = isFastGre
    ? Math.max(1.2, Math.round((1.1 + readoutDurationMs * 0.7) * 10) / 10)
    : seqType === 'DWI' || seqType === 'ADC'
      ? Math.max(50, Math.round((42 + params.epiFactor * 0.55) * pnsSpeedFactor))
      : Math.max(5.5, Math.round(params.echoSpacing * (seqType === 'T1_SE' ? 1.0 : 1.4) * pnsSpeedFactor));

  const perSliceTimeMs =
    seqType === 'FLAIR' || seqType === 'STIR'
      ? params.ti + params.te + etl * params.echoSpacing + 25
      : seqType === 'DWI' || seqType === 'ADC'
        ? params.te + 45
        : isFastGre
          ? params.te + 2.2
          : params.te + etl * params.echoSpacing + 18;

  const is3DSeq =
    params.mode === '3D' ||
    seqType === 'T1_3D' ||
    seqType === 'THRIVE_LAVA' ||
    seqType === 'TOF_MRA' ||
    seqType === 'SWI' ||
    seqType === 'BSSFP';

  const minTrMs = is3DSeq
    ? Math.round(perSliceTimeMs * 10) / 10
    : isFastGre
      ? Math.round(perSliceTimeMs * Math.min(stack.numSlices, 3))
      : Math.round(Math.min(12000, perSliceTimeMs * Math.max(1, Math.ceil(stack.numSlices / 2.2))));

  // Acquisition time (seconds)
  const oversamplingMult =
    1 + (stack.foldOverSuppression ? Math.max(0.25, stack.oversamplingPercent / 100) : stack.oversamplingPercent / 100);
  const multiVaneMult = params.multiVane ? 1.35 : 1.0;
  const effectivePeSteps = (effectivePhaseLines * oversamplingMult * halfscan * multiVaneMult) / effectiveAccel;
  const totalStacks = Math.max(1, params.stacks.length);

  let scanTimeSec = 0;
  if (seqType === 'SURVEY') {
    scanTimeSec = Math.max(8, (params.tr / 1000) * (effectivePeSteps / 2) * 3 * nsa);
  } else if (is3DSeq) {
    scanTimeSec = (params.tr / 1000) * effectivePeSteps * stack.numSlices * nsa * totalStacks;
  } else if (seqType === 'DWI' || seqType === 'ADC') {
    const numB = Math.max(1, params.bValues.length);
    const dirs = Math.max(1, params.diffusionDirections);
    const bFactorSteps = 1 + (numB - 1) * dirs;
    scanTimeSec = (params.tr / 1000) * Math.max(1, effectivePeSteps / etl) * nsa * bFactorSteps * totalStacks;
  } else {
    const packages = params.tr < minTrMs ? Math.ceil(minTrMs / Math.max(10, params.tr)) : 1;
    scanTimeSec = (params.tr / 1000) * (effectivePeSteps / etl) * nsa * packages * totalStacks;
  }

  if (params.respiratoryTrigger) scanTimeSec *= 1.65;
  if (params.cardiacGating) {
    const rrSec = 60 / Math.max(40, params.heartRateBpm);
    scanTimeSec = Math.max(scanTimeSec, rrSec * (effectivePeSteps / etl) * nsa);
  }

  scanTimeSec = Math.max(2, Math.round(scanTimeSec * 10) / 10);

  // Relative SNR model:
  // SNR ~ B0 * V_voxel * sqrt(NSA * N_pe_eff * halfscan / (BW * R)) / g_factor
  // Compressed SENSE has lower g-factor penalty than pure SENSE due to wavelet denoising regularization
  const b0Factor = scanner.fieldStrength === 3.0 ? 1.85 : 1.0;
  const gFactorPenalty =
    effectiveAccel > 1.0
      ? params.compressedSense
        ? 1 + 0.06 * (effectiveAccel - 1) ** 1.6
        : 1 + 0.14 * (effectiveAccel - 1) ** 2
      : 1.0;
  const rawSnr =
    b0Factor *
    voxelVolumeMm3 *
    Math.sqrt((nsa * effectivePhaseLines * halfscan) / (bw * effectiveAccel)) /
    gFactorPenalty;
  const relativeSnr = Math.round(rawSnr * 16.5 * 10) / 10;

  // Relative CNR
  const lut = buildTissueSignalLUT(seqType, params, scanner.fieldStrength);
  const sigWm = lut[TissueId.WM];
  const sigGm = lut[TissueId.GM];
  const sigCsf = lut[TissueId.CSF];
  const noiseFloor = Math.max(2.0, 260 / Math.max(5, relativeSnr));
  const relativeCnrWmGm = Math.round((Math.abs(sigWm - sigGm) / noiseFloor) * 10) / 10;
  const relativeCnrCsfGm = Math.round((Math.abs(sigCsf - sigGm) / noiseFloor) * 10) / 10;

  // Water-Fat Shift (Chemical Shift Type 1)
  const fatWaterFreqHz = scanner.fieldStrength === 3.0 ? 447 : 224;
  const wfsPixels = Math.round((fatWaterFreqHz / bw) * 100) / 100;
  const wfsMm = Math.round(wfsPixels * voxelReadMm * 100) / 100;

  // Educational SAR (W/kg) & B1+rms (uT)
  // Note: Single-shot SE-EPI (DWI/ADC) uses 1 RF 180° refocusing pulse per slice (gradient echoes deposit zero RF SAR).
  const b0Sq = (scanner.fieldStrength / 1.5) ** 2;
  const faRatio = (params.flipAngle / 90) ** 2;
  const isEpiSeq = seqType === 'DWI' || seqType === 'ADC';
  const refocRatio = isEpiSeq
    ? (params.refocusingAngle / 180) ** 2 * 1.15
    : etl > 1
      ? etl * (params.refocusingAngle / 180) ** 2 * 0.45
      : 0.25;
  const irPenalty = seqType === 'FLAIR' || seqType === 'STIR' ? 1.35 : 1.0;
  const fatSatPenalty = params.fatSuppression !== 'NONE' ? 1.18 : 1.0;
  const mtcPenalty = params.mtc ? 1.25 : 1.0;
  const trDuty = Math.min(3.5, 1000 / Math.max(10, params.tr));
  const sarWkg =
    Math.round(
      Math.min(
        4.8,
        0.18 *
          b0Sq *
          (faRatio + refocRatio) *
          irPenalty *
          fatSatPenalty *
          mtcPenalty *
          Math.sqrt(trDuty) *
          (stack.numSlices / 20)
      ) * 100
    ) / 100;
  const b1RmsUt = Math.round(Math.sqrt(Math.max(0.05, sarWkg) / b0Sq) * 2.15 * 100) / 100;

  // Educational PNS (%)
  const pnsCap = params.pnsMode === 'HIGH' ? 100 : params.pnsMode === 'MODERATE' ? 88 : 80;
  const pnsPercent = Math.round(
    Math.min(pnsCap, 18 + (bw / 600) * 28 + (seqType === 'DWI' ? 32 : 0) + (params.tr < 20 ? 18 : 0))
  );

  const anatomyExtentPhase = volume
    ? Math.round(
        (stack.phaseDirection === 'RL'
          ? volume.dims[0] * volume.spacingMm[0]
          : stack.phaseDirection === 'AP'
            ? volume.dims[1] * volume.spacingMm[1]
            : volume.dims[2] * volume.spacingMm[2]) * 0.80
      )
    : stack.phaseDirection === 'AP'
      ? 195
      : 165;
  const effectivePhaseFov = fovPhase * (1 + (stack.foldOverSuppression ? 0.35 : stack.oversamplingPercent / 100));
  const aliasingRisk = effectivePhaseFov < anatomyExtentPhase - 5;

  // Interleaved slice order mitigates cross-talk even at smaller gaps
  const crossTalkThreshold = params.sliceScanOrder === 'INTERLEAVED' ? 0.03 : 0.1;
  const crossTalkRisk =
    params.mode === '2D' && stack.numSlices > 1 && stack.gap < stack.sliceThickness * crossTalkThreshold;

  if (params.te < minTeMs) {
    warnings.push({
      severity: 'error',
      code: 'TE_TOO_LOW',
      message: `TE (${params.te} ms) es menor que el TE mínimo físico (${minTeMs} ms).`,
    });
  }
  if (params.tr < minTrMs && seqType !== 'SURVEY' && seqType !== 'GRE_FFE' && seqType !== 'T1_3D' && seqType !== 'BSSFP') {
    warnings.push({
      severity: 'warning',
      code: 'TR_MULTI_PACKAGE',
      message: `TR (${params.tr} ms) < TR mínimo (${minTrMs} ms) para ${stack.numSlices} cortes: requiere paquetes múltiples (aumenta tiempo).`,
    });
  }
  if (aliasingRisk) {
    warnings.push({
      severity: 'warning',
      code: 'ALIASING_RISK',
      message: `Riesgo de Aliasing (Fold-over): FOV de fase (${fovPhase} mm) < anatomía (${anatomyExtentPhase} mm). Active Fold-over suppression o aumente FOV/Oversampling.`,
    });
  }
  if (crossTalkRisk) {
    warnings.push({
      severity: 'info',
      code: 'CROSSTALK_RISK',
      message: `GAP (${stack.gap} mm) muy reducido: riesgo de Cross-talk. Aumente GAP o use Slice scan order: Interleaved.`,
    });
  }
  if (wfsPixels > 2.5) {
    warnings.push({
      severity: 'warning',
      code: 'HIGH_WFS',
      message: `Water-Fat Shift elevado (${wfsPixels} px / ${wfsMm} mm). Reduzca WFS o aumente Bandwidth (Hz/px).`,
    });
  }
  const sarLimit =
    params.sarMode === 'FIRST_LEVEL' ? scanner.sarLimitFirstLevelWkg : scanner.sarLimitNormalWkg;
  if (sarWkg > sarLimit) {
    warnings.push({
      severity: 'error',
      code: 'SAR_LIMIT',
      message: `SAR estimado (${sarWkg} W/kg) supera el límite educativo del modo ${params.sarMode} (${sarLimit} W/kg). Reduzca Turbo Factor, Flip/Refocusing Angle o aumente TR.`,
    });
  }
  if (relativeSnr < 32) {
    warnings.push({
      severity: 'warning',
      code: 'LOW_SNR',
      message: `SNR relativo bajo (${relativeSnr}): ruido visible elevado por tamaño de vóxel pequeño o baja señal. Aumente vóxel, espesor o NSA.`,
    });
  }

  return {
    scanTimeSec,
    minTrMs,
    minTeMs,
    tseShotDurationMs,
    effectivePhaseMatrix: effectivePhaseLines,
    relativeSnr,
    relativeCnrWmGm,
    relativeCnrCsfGm,
    voxelReadMm: Math.round(voxelReadMm * 100) / 100,
    voxelPhaseMm: Math.round(voxelPhaseMm * 100) / 100,
    voxelSliceMm: Math.round(voxelSliceMm * 100) / 100,
    voxelVolumeMm3: Math.round(voxelVolumeMm3 * 100) / 100,
    reconPixelMm: Math.round(reconPixelMm * 100) / 100,
    coverageMm: Math.round(coverageMm * 10) / 10,
    wfsPixels,
    wfsMm,
    sarWkg,
    b1RmsUt,
    pnsPercent,
    aliasingRisk,
    crossTalkRisk,
    warnings,
  };
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
