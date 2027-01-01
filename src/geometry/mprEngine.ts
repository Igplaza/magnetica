import {
  TissueId,
  type PatientPosition,
  type PlaneOrientation,
  type StackGeometry,
  type Vec3,
  type VolumeData,
} from '../types/mri';

export interface StackBasis {
  /** Unit vector along Frequency (Readout) axis in RAS mm */
  u: Vec3;
  /** Unit vector along Phase encoding axis in RAS mm */
  v: Vec3;
  /** Unit normal vector perpendicular to slices (Slice-select direction) in RAS mm */
  n: Vec3;
}

const DEG2RAD = Math.PI / 180;

export function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function vecSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function vecScale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

export function vecDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function vecCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function vecNorm(a: Vec3): Vec3 {
  const len = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

/**
 * Rotate vector v around X (RL), Y (AP), Z (FH) axes in RAS space.
 * Order: Rz(angFH) * Ry(angAP) * Rx(angRL)
 */
export function rotateEulerRAS(v: Vec3, angRLDeg: number, angAPDeg: number, angFHDeg: number): Vec3 {
  const rx = angRLDeg * DEG2RAD;
  const ry = angAPDeg * DEG2RAD;
  const rz = angFHDeg * DEG2RAD;

  // Rotate around X (Right-Left axis) -> tilts seen in Sagittal view
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const x1 = v.x;
  const y1 = v.y * cx - v.z * sx;
  const z1 = v.y * sx + v.z * cx;

  // Rotate around Y (Anterior-Posterior axis) -> tilts seen in Coronal view
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x2 = x1 * cy + z1 * sy;
  const y2 = y1;
  const z2 = -x1 * sy + z1 * cy;

  // Rotate around Z (Foot-Head axis) -> tilts seen in Axial view
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  return {
    x: x2 * cz - y2 * sz,
    y: x2 * sz + y2 * cz,
    z: z2,
  };
}

/**
 * Computes orthonormal basis (u = Read/Right-on-image, v = Phase/Down-on-image, n = Slice normal)
 * for any StackGeometry in 3D physical RAS coordinates (mm).
 * Radiological display conventions:
 * - AXIAL: image right = Patient Left (-X), image down = Posterior (-Y), normal = Superior (+Z)
 * - SAGITTAL: image right = Posterior (-Y), image down = Inferior (-Z), normal = Right (+X)
 * - CORONAL: image right = Patient Left (-X), image down = Inferior (-Z), normal = Anterior (+Y)
 */
export function getStackBasis(stack: StackGeometry): StackBasis {
  let baseU: Vec3;
  let baseV: Vec3;
  let baseN: Vec3;

  switch (stack.orientation) {
    case 'SAGITTAL':
      baseU = { x: 0, y: -1, z: 0 };
      baseV = { x: 0, y: 0, z: -1 };
      baseN = { x: 1, y: 0, z: 0 };
      break;
    case 'CORONAL':
      baseU = { x: -1, y: 0, z: 0 };
      baseV = { x: 0, y: 0, z: -1 };
      baseN = { x: 0, y: 1, z: 0 };
      break;
    case 'AXIAL':
    case 'OBLIQUE':
    default:
      baseU = { x: -1, y: 0, z: 0 };
      baseV = { x: 0, y: -1, z: 0 };
      baseN = { x: 0, y: 0, z: 1 };
      break;
  }

  const u = vecNorm(rotateEulerRAS(baseU, stack.angRL, stack.angAP, stack.angFH));
  const v = vecNorm(rotateEulerRAS(baseV, stack.angRL, stack.angAP, stack.angFH));
  const n = vecNorm(rotateEulerRAS(baseN, stack.angRL, stack.angAP, stack.angFH));
  return { u, v, n };
}

/**
 * Computes the physical center of slice `sliceIndex` (0..numSlices-1) along stack normal.
 */
export function getSliceCenter(stack: StackGeometry, sliceIndex: number): Vec3 {
  const { n } = getStackBasis(stack);
  const step = stack.sliceThickness + stack.gap;
  const effectiveIdx = stack.invertOrder ? stack.numSlices - 1 - sliceIndex : sliceIndex;
  const offset = (effectiveIdx - (stack.numSlices - 1) / 2) * step;
  return vecAdd(stack.center, vecScale(n, offset));
}

export function getStackCoverageMm(stack: StackGeometry): number {
  if (stack.numSlices <= 0) return 0;
  return stack.numSlices * stack.sliceThickness + Math.max(0, stack.numSlices - 1) * stack.gap;
}

/**
 * Returns the 2D radiological viewing basis for an orthogonal MPR planning viewport.
 * Screen +X is `right`, Screen +Y (down) is `down`, out-of-plane normal is `normal`.
 */
export function getViewportBasis(plane: 'AXIAL' | 'SAGITTAL' | 'CORONAL'): {
  right: Vec3;
  down: Vec3;
  normal: Vec3;
  labels: { top: string; bottom: string; left: string; right: string };
} {
  switch (plane) {
    case 'AXIAL':
      return {
        right: { x: -1, y: 0, z: 0 }, // Patient Left on screen right
        down: { x: 0, y: -1, z: 0 }, // Patient Posterior on screen bottom
        normal: { x: 0, y: 0, z: 1 },
        labels: { top: 'A', bottom: 'P', left: 'R', right: 'L' },
      };
    case 'SAGITTAL':
      return {
        right: { x: 0, y: -1, z: 0 }, // Posterior on screen right, Anterior on screen left
        down: { x: 0, y: 0, z: -1 }, // Inferior on screen bottom, Superior on screen top
        normal: { x: 1, y: 0, z: 0 },
        labels: { top: 'S', bottom: 'I', left: 'A', right: 'P' },
      };
    case 'CORONAL':
      return {
        right: { x: -1, y: 0, z: 0 }, // Patient Left on screen right
        down: { x: 0, y: 0, z: -1 }, // Inferior on screen bottom
        normal: { x: 0, y: 1, z: 0 },
        labels: { top: 'S', bottom: 'I', left: 'R', right: 'L' },
      };
  }
}

/**
 * Adjusts physical RAS coordinates for patient positioning (HFS, HFP, FFS, FFP).
 */
export function applyPatientPositionToRAS(p: Vec3, position: PatientPosition, isocenterOffsetMm = 0): Vec3 {
  let x = p.x;
  let y = p.y;
  let z = p.z - isocenterOffsetMm;

  if (position === 'HFP') {
    x = -x;
    y = -y;
  } else if (position === 'FFS') {
    x = -x;
    z = -z;
  } else if (position === 'FFP') {
    y = -y;
    z = -z;
  }
  return { x, y, z };
}

/**
 * Samples the 3D volume at physical RAS point (x, y, z) using trilinear interpolation.
 * For segmented volumes, computes interpolated tissue signal from a provided tissueSignalLUT
 * (which already incorporates T1/T2/TE/TR/TI/FA/b-value/fat-suppression physics!).
 * This naturally models partial volume effects at tissue boundaries!
 */
export function sampleVolumeTrilinear(
  volume: VolumeData,
  p: Vec3,
  tissueSignalLUT: Float32Array
): number {
  const [nx, ny, nz] = volume.dims;
  const [dx, dy, dz] = volume.spacingMm;
  const [ox, oy, oz] = volume.originMm;

  const fx = (p.x - ox) / dx;
  const fy = (p.y - oy) / dy;
  const fz = (p.z - oz) / dz;

  if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) {
    return 0;
  }

  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const z0 = Math.floor(fz);
  const tx = fx - x0;
  const ty = fy - y0;
  const tz = fz - z0;

  const strideY = nx;
  const strideZ = nx * ny;
  const i000 = x0 + y0 * strideY + z0 * strideZ;
  const i100 = i000 + 1;
  const i010 = i000 + strideY;
  const i110 = i010 + 1;
  const i001 = i000 + strideZ;
  const i101 = i001 + 1;
  const i011 = i001 + strideY;
  const i111 = i011 + 1;

  // Fast continuous physical tissue synthesis for real co-registered T1w + T2w human MRI volumes (Brain & Full Cervical)
  if (volume.t1Real && volume.t2Real) {
    const r1 = volume.t1Real;
    const r2 = volume.t2Real;

    const c00_1 = r1[i000] * (1 - tx) + r1[i100] * tx;
    const c10_1 = r1[i010] * (1 - tx) + r1[i110] * tx;
    const c01_1 = r1[i001] * (1 - tx) + r1[i101] * tx;
    const c11_1 = r1[i011] * (1 - tx) + r1[i111] * tx;
    const n1 = ((c00_1 * (1 - ty) + c10_1 * ty) * (1 - tz) + (c01_1 * (1 - ty) + c11_1 * ty) * tz) / 255;

    const c00_2 = r2[i000] * (1 - tx) + r2[i100] * tx;
    const c10_2 = r2[i010] * (1 - tx) + r2[i110] * tx;
    const c01_2 = r2[i001] * (1 - tx) + r2[i101] * tx;
    const c11_2 = r2[i011] * (1 - tx) + r2[i111] * tx;
    const n2 = ((c00_2 * (1 - ty) + c10_2 * ty) * (1 - tz) + (c01_2 * (1 - ty) + c11_2 * ty) * tz) / 255;

    if (n1 < 0.045 && n2 < 0.045) return 0;

    // Sharp tissue membership from co-registered (T1w, T2w) intensities:
    // - Fat (scalp, retro-orbital, posterior neck fat, marrow): VERY bright T1 (n1 > 0.65) + moderate-bright T2 (n2 > 0.35)
    // - CSF (ventricles, spinal subarachnoid): dark T1 (n1 < 0.32) + bright T2 (n2 > 0.55)
    const wFat = Math.exp(-(((n1 - 0.84) / 0.16) ** 2) - (((n2 - 0.58) / 0.22) ** 2)) * (n1 > 0.58 ? 2.4 : 0.2);
    const wCsf = Math.exp(-(((n1 - 0.16) / 0.14) ** 2) - (((n2 - 0.82) / 0.24) ** 2)) * (n2 > n1 + 0.14 ? 2.0 : 0.25);
    const wWm = Math.exp(-(((n1 - 0.58) / 0.14) ** 2) - (((n2 - 0.25) / 0.13) ** 2));
    const wGm = Math.exp(-(((n1 - 0.40) / 0.14) ** 2) - (((n2 - 0.44) / 0.15) ** 2));
    const wMus = Math.exp(-(((n1 - 0.26) / 0.14) ** 2) - (((n2 - 0.16) / 0.12) ** 2));
    const wBone = Math.exp(-(((n1 - 0.07) / 0.08) ** 2) - (((n2 - 0.07) / 0.08) ** 2));

    const sumW = wCsf + wFat + wWm + wGm + wMus + wBone + 1e-6;
    const fatProb = wFat / sumW;

    let physSig =
      (wCsf * tissueSignalLUT[TissueId.CSF] +
        wFat * tissueSignalLUT[TissueId.FAT] +
        wWm * tissueSignalLUT[TissueId.WM] +
        wGm * tissueSignalLUT[TissueId.GM] +
        wMus * tissueSignalLUT[TissueId.MUSCLE] +
        wBone * tissueSignalLUT[TissueId.BONE]) /
      sumW;

    // When Fat is strongly suppressed (STIR / SPAIR / SPIR / THRIVE / PD-FS / Dixon-Water),
    // cleanly suppress fat-dominant voxels so STIR looks unmistakably distinct from T2 TSE!
    if (tissueSignalLUT[TissueId.FAT] < 90 && fatProb > 0.32) {
      const suppressMix = Math.min(1, (fatProb - 0.32) / 0.38);
      physSig = physSig * (1 - suppressMix) + tissueSignalLUT[TissueId.FAT] * suppressMix;
    }

    const edgeFade = Math.min(1, Math.max(n1, n2) / 0.13);
    const detailMod = 0.76 + 0.42 * Math.max(n1, n2);
    const baseSig = physSig * edgeFade * detailMod;
    return applyPathologyOverlay(volume, p, baseSig, tissueSignalLUT);
  }

  const getVal = (index: number): number => {
    if (volume.isSegmented && volume.tissueIds && volume.textureMod) {
      const tid = volume.tissueIds[index];
      return tissueSignalLUT[tid] * volume.textureMod[index];
    }
    if (volume.scalarData) {
      return volume.scalarData[index] * 600;
    }
    return 0;
  };

  const c00 = getVal(i000) * (1 - tx) + getVal(i100) * tx;
  const c10 = getVal(i010) * (1 - tx) + getVal(i110) * tx;
  const c01 = getVal(i001) * (1 - tx) + getVal(i101) * tx;
  const c11 = getVal(i011) * (1 - tx) + getVal(i111) * tx;

  const c0 = c00 * (1 - ty) + c10 * ty;
  const c1 = c01 * (1 - ty) + c11 * ty;
  const baseSig = c0 * (1 - tz) + c1 * tz;

  return applyPathologyOverlay(volume, p, baseSig, tissueSignalLUT);
}

/**
 * Smoothly blends any active educational pathology lesions into the sampled MRI signal
 * using an organic 3D ellipsoid falloff with subtle micro-texture modulation.
 */
function applyPathologyOverlay(
  volume: VolumeData,
  p: Vec3,
  baseSig: number,
  tissueSignalLUT: Float32Array
): number {
  const pathCase = volume.activePathology;
  if (!pathCase || baseSig < 6) return baseSig;

  let sig = baseSig;
  for (let i = 0; i < pathCase.lesions.length; i++) {
    const les = pathCase.lesions[i];
    const dx = (p.x - les.centerMm.x) / les.radiiMm.x;
    const dy = (p.y - les.centerMm.y) / les.radiiMm.y;
    const dz = (p.z - les.centerMm.z) / les.radiiMm.z;
    const rSq = dx * dx + dy * dy + dz * dz;
    if (rSq < 1.35) {
      // Smooth flat-top organic lesion blend
      const w = rSq < 0.45 ? 1.0 : Math.exp(-((rSq - 0.45) * 3.4));
      const alpha = Math.min(1, w * (les.strength ?? 0.92));
      const tex = 0.94 + 0.06 * Math.sin(p.x * 0.5 + p.y * 0.4) * Math.cos(p.z * 0.5);
      const targetSig = (tissueSignalLUT[les.tissueId] ?? baseSig) * tex;
      sig = sig * (1 - alpha) + targetSig * alpha;
    }
  }
  return sig;
}

/**
 * Samples the discrete tissue ID at a physical point (nearest neighbor), used for
 * chemical shift fat mask, susceptibility air/bone boundaries, and coverage evaluation.
 */
export function sampleTissueNearest(volume: VolumeData, p: Vec3): number {
  const [nx, ny, nz] = volume.dims;
  const [dx, dy, dz] = volume.spacingMm;
  const [ox, oy, oz] = volume.originMm;
  const ix = Math.round((p.x - ox) / dx);
  const iy = Math.round((p.y - oy) / dy);
  const iz = Math.round((p.z - oz) / dz);
  if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) return TissueId.AIR;
  const idx = ix + iy * nx + iz * nx * ny;

  if (volume.t1Real && volume.t2Real) {
    const n1 = volume.t1Real[idx] / 255;
    const n2 = volume.t2Real[idx] / 255;
    if (n1 < 0.05 && n2 < 0.05) return TissueId.AIR;
    if (n1 > 0.72 && n2 > 0.42) return TissueId.FAT;
    if (n2 > 0.62 && n1 < 0.35) return TissueId.CSF;
    if (n1 > 0.55) return TissueId.WM;
    return TissueId.GM;
  }

  if (!volume.isSegmented || !volume.tissueIds) return TissueId.GM;
  return volume.tissueIds[idx];
}

/**
 * Renders an arbitrary oblique or orthogonal 2D slice from the 3D volume using
 * trilinear interpolation + multi-sample partial volume averaging across slice thickness.
 */
export function reconstructSliceFromVolume(
  volume: VolumeData,
  centerMm: Vec3,
  uVec: Vec3,
  vVec: Vec3,
  nVec: Vec3,
  fovUMm: number,
  fovVMm: number,
  sliceThicknessMm: number,
  widthPx: number,
  heightPx: number,
  tissueSignalLUT: Float32Array,
  patientPosition: PatientPosition = 'HFS',
  isocenterOffsetMm = 0,
  satBands: StackGeometry['satBands'] = []
): Float32Array {
  const out = new Float32Array(widthPx * heightPx);
  const stepU = fovUMm / widthPx;
  const stepV = fovVMm / heightPx;

  // Multi-sample across slice thickness to model true partial volume effect
  const subSamples = sliceThicknessMm >= 4.0 ? 3 : sliceThicknessMm >= 2.0 ? 2 : 1;
  const subOffsets: number[] = [];
  if (subSamples === 1) {
    subOffsets.push(0);
  } else if (subSamples === 2) {
    subOffsets.push(-sliceThicknessMm * 0.25, sliceThicknessMm * 0.25);
  } else {
    subOffsets.push(-sliceThicknessMm * 0.33, 0, sliceThicknessMm * 0.33);
  }

  const activeSatBands = satBands.filter((b) => b.enabled);

  for (let row = 0; row < heightPx; row++) {
    const dv = (row - (heightPx - 1) / 2) * stepV;
    const baseRowX = centerMm.x + vVec.x * dv;
    const baseRowY = centerMm.y + vVec.y * dv;
    const baseRowZ = centerMm.z + vVec.z * dv;

    for (let col = 0; col < widthPx; col++) {
      const du = (col - (widthPx - 1) / 2) * stepU;
      const px = baseRowX + uVec.x * du;
      const py = baseRowY + uVec.y * du;
      const pz = baseRowZ + uVec.z * du;

      // Check saturation bands (suppress signal inside sat slab)
      let suppressed = false;
      for (let s = 0; s < activeSatBands.length; s++) {
        const sb = activeSatBands[s];
        const dist = Math.abs(
          (px - sb.center.x) * sb.normal.x +
            (py - sb.center.y) * sb.normal.y +
            (pz - sb.center.z) * sb.normal.z
        );
        if (dist <= sb.thicknessMm * 0.5) {
          suppressed = true;
          break;
        }
      }

      if (suppressed) {
        out[row * widthPx + col] = 0;
        continue;
      }

      let acc = 0;
      for (let s = 0; s < subOffsets.length; s++) {
        const dn = subOffsets[s];
        const worldP: Vec3 = {
          x: px + nVec.x * dn,
          y: py + nVec.y * dn,
          z: pz + nVec.z * dn,
        };
        const volP = applyPatientPositionToRAS(worldP, patientPosition, isocenterOffsetMm);
        acc += sampleVolumeTrilinear(volume, volP, tissueSignalLUT);
      }

      out[row * widthPx + col] = acc / subOffsets.length;
    }
  }

  return out;
}

/**
 * Projects a 3D physical RAS point onto a 2D MPR viewport canvas coordinate.
 */
export function project3DToViewport(
  point: Vec3,
  plane: 'AXIAL' | 'SAGITTAL' | 'CORONAL',
  viewCenterMm: Vec3,
  viewFovMm: number,
  canvasWidth: number,
  canvasHeight: number
): { x: number; y: number } {
  const { right, down } = getViewportBasis(plane);
  const rel = vecSub(point, viewCenterMm);
  const uMm = vecDot(rel, right);
  const vMm = vecDot(rel, down);
  const pxPerMm = Math.min(canvasWidth, canvasHeight) / viewFovMm;
  return {
    x: canvasWidth / 2 + uMm * pxPerMm,
    y: canvasHeight / 2 + vMm * pxPerMm,
  };
}

/**
 * Converts a 2D viewport canvas delta (dx, dy in px) to a 3D physical RAS translation delta (mm).
 */
export function unprojectViewportDelta(
  dxPx: number,
  dyPx: number,
  plane: 'AXIAL' | 'SAGITTAL' | 'CORONAL',
  viewFovMm: number,
  canvasWidth: number,
  canvasHeight: number
): Vec3 {
  const { right, down } = getViewportBasis(plane);
  const mmPerPx = viewFovMm / Math.min(canvasWidth, canvasHeight);
  return vecAdd(vecScale(right, dxPx * mmPerPx), vecScale(down, dyPx * mmPerPx));
}

/**
 * Computes the 2D projected rectangle corners (in canvas px) of a Stack on a given MPR viewport.
 * For viewports roughly perpendicular to the stack slices, shows the stack thickness (coverage)
 * vs in-plane FOV; for the viewport roughly parallel to the slices, shows the in-plane FOV box.
 */
export interface ProjectedStackOverlay {
  isInPlaneView: boolean;
  centerPx: { x: number; y: number };
  /** 4 corners of the outer Stack/FOV box in canvas px */
  boxCorners: { x: number; y: number }[];
  /** Individual slice lines (for cross-section views) */
  sliceLines: {
    index: number;
    isFirst: boolean;
    isMiddle: boolean;
    isLast: boolean;
    p1: { x: number; y: number };
    p2: { x: number; y: number };
  }[];
  /** Primary rotation handle point in canvas px */
  rotateHandlePx: { x: number; y: number };
  /** Dual opposite rotation handles (clamped inside viewport margin so always reachable!) */
  rotateHandlesPx: { x: number; y: number }[];
  /** FOV / coverage resize handles (both sides of each visible axis) */
  fovHandlesPx: { x: number; y: number; axis: 'u' | 'v' | 'n' }[];
  /** Phase and Frequency direction indicator arrows */
  phaseArrow: { from: { x: number; y: number }; to: { x: number; y: number } };
  freqArrow: { from: { x: number; y: number }; to: { x: number; y: number } };
}

export function projectStackToViewport(
  stack: StackGeometry,
  plane: 'AXIAL' | 'SAGITTAL' | 'CORONAL',
  viewCenterMm: Vec3,
  viewFovMm: number,
  canvasWidth: number,
  canvasHeight: number
): ProjectedStackOverlay {
  const { u, v, n } = getStackBasis(stack);
  const vp = getViewportBasis(plane);

  // Determine whether this viewport is mostly parallel (in-plane) or perpendicular (cross-section) to stack slices
  const alignmentWithNormal = Math.abs(vecDot(n, vp.normal));
  const isInPlaneView = alignmentWithNormal > 0.707;

  const proj = (pt: Vec3) => project3DToViewport(pt, plane, viewCenterMm, viewFovMm, canvasWidth, canvasHeight);
  const centerPx = proj(stack.center);

  const halfU = stack.fovRead / 2;
  const halfV = stack.fovPhase / 2;
  const halfCov = getStackCoverageMm(stack) / 2;

  let boxCorners: { x: number; y: number }[];
  const sliceLines: ProjectedStackOverlay['sliceLines'] = [];
  let rotateHandle3D_A: Vec3;
  let rotateHandle3D_B: Vec3;
  const fovHandlesPx: ProjectedStackOverlay['fovHandlesPx'] = [];

  if (isInPlaneView) {
    // Show FOV rectangle (u x v)
    const c1 = vecAdd(stack.center, vecAdd(vecScale(u, -halfU), vecScale(v, -halfV)));
    const c2 = vecAdd(stack.center, vecAdd(vecScale(u, halfU), vecScale(v, -halfV)));
    const c3 = vecAdd(stack.center, vecAdd(vecScale(u, halfU), vecScale(v, halfV)));
    const c4 = vecAdd(stack.center, vecAdd(vecScale(u, -halfU), vecScale(v, halfV)));
    boxCorners = [proj(c1), proj(c2), proj(c3), proj(c4)];
    rotateHandle3D_A = vecAdd(stack.center, vecScale(v, -halfV - 14));
    rotateHandle3D_B = vecAdd(stack.center, vecScale(v, halfV + 14));
    fovHandlesPx.push(
      { ...proj(vecAdd(stack.center, vecScale(u, halfU))), axis: 'u' },
      { ...proj(vecAdd(stack.center, vecScale(u, -halfU))), axis: 'u' },
      { ...proj(vecAdd(stack.center, vecScale(v, halfV))), axis: 'v' },
      { ...proj(vecAdd(stack.center, vecScale(v, -halfV))), axis: 'v' }
    );
  } else {
    // Cross-section view: find the in-plane vector most parallel to this viewport (either u or v)
    const uInView = Math.hypot(vecDot(u, vp.right), vecDot(u, vp.down));
    const vInView = Math.hypot(vecDot(v, vp.right), vecDot(v, vp.down));
    const spanVec = uInView >= vInView ? u : v;
    const halfSpan = uInView >= vInView ? halfU : halfV;
    const spanAxis: 'u' | 'v' = uInView >= vInView ? 'u' : 'v';

    const c1 = vecAdd(stack.center, vecAdd(vecScale(spanVec, -halfSpan), vecScale(n, -halfCov)));
    const c2 = vecAdd(stack.center, vecAdd(vecScale(spanVec, halfSpan), vecScale(n, -halfCov)));
    const c3 = vecAdd(stack.center, vecAdd(vecScale(spanVec, halfSpan), vecScale(n, halfCov)));
    const c4 = vecAdd(stack.center, vecAdd(vecScale(spanVec, -halfSpan), vecScale(n, halfCov)));
    boxCorners = [proj(c1), proj(c2), proj(c3), proj(c4)];
    rotateHandle3D_A = vecAdd(stack.center, vecScale(spanVec, halfSpan + 16));
    rotateHandle3D_B = vecAdd(stack.center, vecScale(spanVec, -halfSpan - 16));
    fovHandlesPx.push(
      { ...proj(vecAdd(stack.center, vecScale(spanVec, halfSpan))), axis: spanAxis },
      { ...proj(vecAdd(stack.center, vecScale(spanVec, -halfSpan))), axis: spanAxis },
      { ...proj(vecAdd(stack.center, vecScale(n, halfCov))), axis: 'n' },
      { ...proj(vecAdd(stack.center, vecScale(n, -halfCov))), axis: 'n' }
    );

    const midIdx = Math.floor(stack.numSlices / 2);
    for (let s = 0; s < stack.numSlices; s++) {
      const sc = getSliceCenter(stack, s);
      const p1 = vecAdd(sc, vecScale(spanVec, -halfSpan));
      const p2 = vecAdd(sc, vecScale(spanVec, halfSpan));
      sliceLines.push({
        index: s,
        isFirst: s === 0,
        isMiddle: s === midIdx,
        isLast: s === stack.numSlices - 1,
        p1: proj(p1),
        p2: proj(p2),
      });
    }
  }

  // Keep rotation handles always reachable inside the canvas frame even on large FOVs
  const clampHandle = (pt: { x: number; y: number }) => {
    const pad = 18;
    if (
      pt.x >= pad &&
      pt.x <= canvasWidth - pad &&
      pt.y >= pad &&
      pt.y <= canvasHeight - pad
    ) {
      return pt;
    }
    const dx = pt.x - centerPx.x;
    const dy = pt.y - centerPx.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    let maxT = len;
    if (ux > 1e-4) maxT = Math.min(maxT, (canvasWidth - pad - centerPx.x) / ux);
    if (ux < -1e-4) maxT = Math.min(maxT, (pad - centerPx.x) / ux);
    if (uy > 1e-4) maxT = Math.min(maxT, (canvasHeight - pad - centerPx.y) / uy);
    if (uy < -1e-4) maxT = Math.min(maxT, (pad - centerPx.y) / uy);
    const t = Math.max(24, maxT);
    return { x: centerPx.x + ux * t, y: centerPx.y + uy * t };
  };

  const rotA = clampHandle(proj(rotateHandle3D_A));
  const rotB = clampHandle(proj(rotateHandle3D_B));

  // Phase and Frequency direction arrows
  const freqDir = u;
  const phaseDir = v;
  const arrowLen = 28;
  const phaseArrow = {
    from: proj(vecSub(stack.center, vecScale(phaseDir, arrowLen * 0.5))),
    to: proj(vecAdd(stack.center, vecScale(phaseDir, arrowLen * 0.5))),
  };
  const freqArrow = {
    from: proj(vecSub(stack.center, vecScale(freqDir, arrowLen * 0.5))),
    to: proj(vecAdd(stack.center, vecScale(freqDir, arrowLen * 0.5))),
  };

  return {
    isInPlaneView,
    centerPx,
    boxCorners,
    sliceLines,
    rotateHandlePx: rotA,
    rotateHandlesPx: [rotA, rotB],
    fovHandlesPx,
    phaseArrow,
    freqArrow,
  };
}

/**
 * Helper to determine if a stack has non-zero oblique angulation.
 */
export function isStackOblique(stack: StackGeometry): boolean {
  return Math.abs(stack.angRL) > 0.5 || Math.abs(stack.angAP) > 0.5 || Math.abs(stack.angFH) > 0.5;
}

export function getEffectiveOrientationLabel(stack: StackGeometry): PlaneOrientation | string {
  if (isStackOblique(stack)) {
    return `${stack.orientation} OBL`;
  }
  return stack.orientation;
}
