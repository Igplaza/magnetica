import {
  TissueId,
  type AcquiredSlice,
  type DynamicMetrics,
  type PatientRecord,
  type ScannerConfig,
  type SequenceParams,
  type SequenceType,
  type StackGeometry,
  type VolumeData,
} from '../types/mri';
import {
  applyPatientPositionToRAS,
  getSliceCenter,
  getStackBasis,
  reconstructSliceFromVolume,
  sampleTissueNearest,
} from '../geometry/mprEngine';
import { buildTissueSignalLUT } from '../physics/mriPhysics';

export interface Complex2D {
  size: number; // Power of 2 (e.g., 128 or 256)
  re: Float32Array;
  im: Float32Array;
}

/**
 * In-place 1D radix-2 Cooley-Tukey FFT.
 * inverse = false -> forward FFT; inverse = true -> inverse FFT (scaled by 1/N).
 */
export function fft1D(re: Float32Array, im: Float32Array, inverse: boolean): void {
  const n = re.length;
  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (sign * 2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }

  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}

/**
 * 2D FFT (rows then columns) with optional fftshift to center DC component (k=0,0).
 */
export function fft2D(realImage: Float32Array, size: number): Complex2D {
  const re = new Float32Array(size * size);
  const im = new Float32Array(size * size);

  // Pre-shift image by (-1)^(x+y) so output K-space has DC centered!
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const s = (x + y) % 2 === 0 ? 1 : -1;
      re[idx] = realImage[idx] * s;
    }
  }

  const rowRe = new Float32Array(size);
  const rowIm = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    const off = y * size;
    rowRe.set(re.subarray(off, off + size));
    rowIm.fill(0);
    fft1D(rowRe, rowIm, false);
    re.set(rowRe, off);
    im.set(rowIm, off);
  }

  const colRe = new Float32Array(size);
  const colIm = new Float32Array(size);
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      colRe[y] = re[y * size + x];
      colIm[y] = im[y * size + x];
    }
    fft1D(colRe, colIm, false);
    for (let y = 0; y < size; y++) {
      re[y * size + x] = colRe[y];
      im[y * size + x] = colIm[y];
    }
  }

  return { size, re, im };
}

/**
 * Inverse 2D FFT returning magnitude image.
 */
export function ifft2DMagnitude(kspace: Complex2D): Float32Array {
  const { size } = kspace;
  const re = new Float32Array(kspace.re);
  const im = new Float32Array(kspace.im);

  const rowRe = new Float32Array(size);
  const rowIm = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    const off = y * size;
    rowRe.set(re.subarray(off, off + size));
    rowIm.set(im.subarray(off, off + size));
    fft1D(rowRe, rowIm, true);
    re.set(rowRe, off);
    im.set(rowIm, off);
  }

  const colRe = new Float32Array(size);
  const colIm = new Float32Array(size);
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      colRe[y] = re[y * size + x];
      colIm[y] = im[y * size + x];
    }
    fft1D(colRe, colIm, true);
    for (let y = 0; y < size; y++) {
      re[y * size + x] = colRe[y];
      im[y * size + x] = colIm[y];
    }
  }

  const mag = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    mag[i] = Math.hypot(re[i], im[i]);
  }
  return mag;
}

/**
 * Computes log-magnitude display image of K-space normalized to [0..255].
 */
export function kspaceLogMagnitude(kspace: Complex2D): Float32Array {
  const n = kspace.size * kspace.size;
  const out = new Float32Array(n);
  let maxLog = 1e-6;
  for (let i = 0; i < n; i++) {
    const v = Math.log1p(Math.hypot(kspace.re[i], kspace.im[i]));
    out[i] = v;
    if (v > maxLog) maxLog = v;
  }
  const scale = 255 / maxLog;
  for (let i = 0; i < n; i++) {
    out[i] *= scale;
  }
  return out;
}

export interface KSpaceFilterOptions {
  fillOrder: 'LINEAR' | 'CENTRIC';
  fillPercent: number; // 1..100
  partialFourier: number; // 0.5..1.0
  subsampleStep: number; // 1, 2, 3, 4
  lowPassRadius: number; // 0..1 (1 = keep all)
  highPassRadius: number; // 0..1 (0 = keep all)
  zeroFillPercent: number; // 0..75% border zeroing
  removeLineIndex: number | null;
  spikeCoord: { kx: number; ky: number; amplitude: number } | null;
}

export function applyKSpaceManipulations(src: Complex2D, opts: KSpaceFilterOptions): Complex2D {
  const { size } = src;
  const re = new Float32Array(src.re);
  const im = new Float32Array(src.im);
  const half = size / 2;

  // Determine active phase-encoding lines based on fillOrder & fillPercent
  const linesToKeep = Math.max(1, Math.round((size * opts.fillPercent) / 100));
  const keepLine = new Uint8Array(size);
  if (opts.fillOrder === 'LINEAR') {
    for (let y = 0; y < linesToKeep; y++) keepLine[y] = 1;
  } else {
    // Centric: start at center (half) and alternate outward
    let placed = 0;
    for (let d = 0; d <= half && placed < linesToKeep; d++) {
      const y1 = Math.floor(half + d);
      if (y1 < size && placed < linesToKeep) {
        keepLine[y1] = 1;
        placed++;
      }
      if (d > 0) {
        const y2 = Math.floor(half - d);
        if (y2 >= 0 && placed < linesToKeep) {
          keepLine[y2] = 1;
          placed++;
        }
      }
    }
  }

  const pfLimit = Math.round(size * opts.partialFourier);
  const zfMargin = Math.round((size * opts.zeroFillPercent) / 200);

  for (let y = 0; y < size; y++) {
    const dy = (y - half) / half;
    const lineBlocked =
      !keepLine[y] ||
      y >= pfLimit ||
      (opts.subsampleStep > 1 && y % opts.subsampleStep !== 0) ||
      (opts.removeLineIndex !== null && Math.abs(y - opts.removeLineIndex) <= 1);

    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const dx = (x - half) / half;
      const r = Math.hypot(dx, dy);

      const outsideZeroFill =
        zfMargin > 0 &&
        (x < zfMargin || x >= size - zfMargin || y < zfMargin || y >= size - zfMargin);

      if (
        lineBlocked ||
        outsideZeroFill ||
        r > opts.lowPassRadius ||
        r < opts.highPassRadius
      ) {
        re[idx] = 0;
        im[idx] = 0;
      }
    }
  }

  if (opts.spikeCoord) {
    const sx = Math.max(0, Math.min(size - 1, Math.round(opts.spikeCoord.kx)));
    const sy = Math.max(0, Math.min(size - 1, Math.round(opts.spikeCoord.ky)));
    const sIdx = sy * size + sx;
    re[sIdx] += opts.spikeCoord.amplitude * size * 18;
    im[sIdx] += opts.spikeCoord.amplitude * size * 10;
  }

  return { size, re, im };
}

/**
 * Deterministic PRNG (Mulberry32) for reproducible Gaussian noise per slice.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianRand(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/**
 * Resamples a Float32Array image from (w, h) to (size, size) bilinearly.
 */
export function resampleToSquare(src: Float32Array, w: number, h: number, size: number): Float32Array {
  if (w === size && h === size) return new Float32Array(src);
  const dst = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const sy = (y / (size - 1)) * (h - 1);
    const y0 = Math.floor(sy);
    const y1 = Math.min(h - 1, y0 + 1);
    const ty = sy - y0;
    for (let x = 0; x < size; x++) {
      const sx = (x / (size - 1)) * (w - 1);
      const x0 = Math.floor(sx);
      const x1 = Math.min(w - 1, x0 + 1);
      const tx = sx - x0;
      const v00 = src[y0 * w + x0];
      const v10 = src[y0 * w + x1];
      const v01 = src[y1 * w + x0];
      const v11 = src[y1 * w + x1];
      dst[y * size + x] =
        (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
    }
  }
  return dst;
}

/**
 * Applies physically coherent MRI artifacts to a reconstructed 2D slice:
 * - Aliasing (wrap-around along phase axis when FOV < anatomy & no fold-over suppression)
 * - Chemical shift type 1 (fat shifted along frequency axis proportional to WFS)
 * - Motion / Ghosting (periodic phase-encode ghosts)
 * - Gibbs ringing (k-space truncation effect)
 * - Susceptibility / EPI distortion (geometric warp & signal dropout near sinuses)
 * - B0/B1 inhomogeneity (smooth shading)
 * - Cross-talk (signal attenuation when GAP < 10% thickness)
 * - Metal artifact (focal signal void + bright pile-up halo)
 * - Zipper (RF interference line along phase)
 * - Spike (herringbone diagonal stripes via K-space)
 * - SENSE g-factor noise & residual fold-over
 * - SNR-linked Rician/Gaussian noise
 */
export function applyMriArtifacts(
  rawSlice: Float32Array,
  width: number,
  height: number,
  volume: VolumeData,
  stack: StackGeometry,
  sliceIndex: number,
  seqType: SequenceType,
  params: SequenceParams,
  metrics: DynamicMetrics,
  patient: PatientRecord
): Float32Array {
  const art = params.artifacts;
  let img: Float32Array = new Float32Array(rawSlice);
  const rng = mulberry32(1337 + sliceIndex * 7919 + Math.round(params.tr + params.te * 10));

  // 1. Cross-talk attenuation if GAP is very small in 2D multislice
  if (art.enabled && art.crossTalkEnabled && metrics.crossTalkRisk) {
    const atten = 0.86;
    for (let i = 0; i < img.length; i++) img[i] *= atten;
  }

  // 2. Chemical shift type 1 (shift fat pixels along Frequency axis = horizontal/col)
  if (art.enabled && art.chemicalShiftEnabled && metrics.wfsPixels >= 0.4 && volume.isSegmented) {
    const shiftPx = Math.min(8, Math.round(metrics.wfsPixels));
    if (shiftPx > 0) {
      const shifted = new Float32Array(img);
      const { u, v } = getStackBasis(stack);
      const sc = getSliceCenter(stack, sliceIndex);
      const stepU = stack.fovRead / width;
      const stepV = stack.fovPhase / height;
      for (let r = 0; r < height; r++) {
        const dv = (r - (height - 1) / 2) * stepV;
        for (let c = 0; c < width; c++) {
          const du = (c - (width - 1) / 2) * stepU;
          const p = applyPatientPositionToRAS(
            {
              x: sc.x + u.x * du + v.x * dv,
              y: sc.y + u.y * du + v.y * dv,
              z: sc.z + u.z * du + v.z * dv,
            },
            patient.position,
            patient.isocenterOffsetMm
          );
          if (sampleTissueNearest(volume, p) === TissueId.FAT) {
            const targetC = Math.min(width - 1, c + shiftPx);
            const val = img[r * width + c];
            shifted[r * width + c] = Math.max(0, shifted[r * width + c] - val * 0.45);
            shifted[r * width + targetC] = Math.min(1000, shifted[r * width + targetC] + val * 0.45);
          }
        }
      }
      img = shifted;
    }
  }

  // 2b. Chemical Shift Type 2 (India-Ink black boundary rim on mDIXON Out-of-Phase)
  if (seqType === 'DIXON' && params.dixonOutput === 'OUT_PHASE' && volume.isSegmented) {
    const inked = new Float32Array(img);
    const { u, v } = getStackBasis(stack);
    const sc = getSliceCenter(stack, sliceIndex);
    const stepU = stack.fovRead / width;
    const stepV = stack.fovPhase / height;
    const isFatMask = new Uint8Array(width * height);
    for (let r = 0; r < height; r++) {
      const dv = (r - (height - 1) / 2) * stepV;
      for (let c = 0; c < width; c++) {
        const du = (c - (width - 1) / 2) * stepU;
        const p = applyPatientPositionToRAS(
          {
            x: sc.x + u.x * du + v.x * dv,
            y: sc.y + u.y * du + v.y * dv,
            z: sc.z + u.z * du + v.z * dv,
          },
          patient.position,
          patient.isocenterOffsetMm
        );
        const tid = sampleTissueNearest(volume, p);
        isFatMask[r * width + c] = tid === TissueId.FAT || tid === TissueId.MARROW ? 1 : 0;
      }
    }
    for (let r = 1; r < height - 1; r++) {
      for (let c = 1; c < width - 1; c++) {
        const idx = r * width + c;
        const f = isFatMask[idx];
        const diffNeighbor =
          isFatMask[idx - 1] !== f ||
          isFatMask[idx + 1] !== f ||
          isFatMask[idx - width] !== f ||
          isFatMask[idx + width] !== f;
        if (diffNeighbor && img[idx] > 40) {
          inked[idx] *= 0.14; // Characteristic black India-ink cancellation rim!
        }
      }
    }
    img = inked;
  }

  // 3. Aliasing / Wrap-around along Phase axis (vertical/row) when FOV_phase < anatomy
  if (art.enabled && (art.aliasingEnabled || metrics.aliasingRisk)) {
    const wrapped = new Float32Array(img);
    const wrapAmount = metrics.aliasingRisk ? Math.round(height * 0.22) : Math.round(height * 0.16);
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        if (r < wrapAmount) {
          const srcR = height - wrapAmount + r;
          wrapped[r * width + c] += img[srcR * width + c] * 0.65;
        } else if (r >= height - wrapAmount) {
          const srcR = r - (height - wrapAmount);
          wrapped[r * width + c] += img[srcR * width + c] * 0.65;
        }
      }
    }
    img = wrapped;
  }

  // 4. Motion / Ghosting along Phase axis (MultiVane reduces motion ghosting by 75%)
  if (art.enabled && art.motionLevel > 0) {
    const m = (art.motionLevel / 100) * (params.multiVane ? 0.25 : 1.0);
    const ghosted = new Float32Array(img);
    const shifts = [-18, -9, 9, 18];
    const weights = [0.16 * m, 0.28 * m, 0.28 * m, 0.16 * m];
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        let g = img[r * width + c] * (1 - 0.35 * m);
        for (let k = 0; k < shifts.length; k++) {
          const sr = (r + shifts[k] + height) % height;
          g += img[sr * width + c] * weights[k];
        }
        ghosted[r * width + c] = g;
      }
    }
    img = ghosted;
  }

  // 5. Susceptibility / EPI distortion (stronger on DWI/GRE)
  if (art.enabled && (art.susceptibilityLevel > 0 || seqType === 'DWI')) {
    const level = Math.max(art.susceptibilityLevel / 100, seqType === 'DWI' ? 0.22 : 0);
    if (level > 0.02) {
      const warped = new Float32Array(img.length);
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          const dy = (r - height * 0.3) / (height * 0.25);
          const dx = (c - width * 0.5) / (width * 0.25);
          const gauss = Math.exp(-(dx * dx + dy * dy));
          const shiftR = Math.round(gauss * level * 7);
          const sr = Math.max(0, Math.min(height - 1, r + shiftR));
          warped[r * width + c] = img[sr * width + c] * (1 - gauss * level * 0.35);
        }
      }
      img = warped;
    }
  }

  // 6. B0/B1 inhomogeneity shading (Philips CLEAR reduces B1 shading by 70%)
  if (art.enabled && art.b0Inhomogeneity > 0) {
    const strength = (art.b0Inhomogeneity / 100) * 0.45 * (params.clearHomogeneity ? 0.3 : 1.0);
    for (let r = 0; r < height; r++) {
      const ny = (r / height) * 2 - 1;
      for (let c = 0; c < width; c++) {
        const nx = (c / width) * 2 - 1;
        const shading = 1 - strength * (0.55 * nx + 0.35 * ny * ny);
        img[r * width + c] *= Math.max(0.35, shading);
      }
    }
  }

  // 7. Metal artifact (focal susceptibility void + bright rim)
  if (art.enabled && art.metalArtifact) {
    const cx = width * 0.34;
    const cy = height * 0.42;
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const d = Math.hypot(c - cx, r - cy);
        if (d < width * 0.07) {
          img[r * width + c] = 0;
        } else if (d < width * 0.11) {
          img[r * width + c] = Math.min(980, img[r * width + c] + 340 * (1 - (d - width * 0.07) / (width * 0.04)));
        }
      }
    }
  }

  // 8. K-space artifacts (Gibbs truncation or Spike herringbone)
  if (art.enabled && (art.gibbsLevel > 0 || art.spikeArtifact)) {
    const fftSize = 128;
    const sq = resampleToSquare(img, width, height, fftSize);
    const ks = fft2D(sq, fftSize);
    const lowPass = art.gibbsLevel > 0 ? Math.max(0.28, 1 - (art.gibbsLevel / 100) * 0.65) : 1.0;
    const modKs = applyKSpaceManipulations(ks, {
      fillOrder: 'LINEAR',
      fillPercent: 100,
      partialFourier: 1.0,
      subsampleStep: 1,
      lowPassRadius: lowPass,
      highPassRadius: 0,
      zeroFillPercent: 0,
      removeLineIndex: null,
      spikeCoord: art.spikeArtifact ? { kx: fftSize * 0.62, ky: fftSize * 0.58, amplitude: 0.9 } : null,
    });
    const rec = ifft2DMagnitude(modKs);
    img = resampleToSquare(rec, fftSize, fftSize, width);
  }

  // 9. Zipper RF interference artifact (bright line along phase axis)
  if (art.enabled && art.zipperArtifact) {
    const zCol = Math.round(width * 0.64);
    for (let r = 0; r < height; r++) {
      img[r * width + zCol] = 520 + 180 * Math.sin(r * 0.9);
    }
  }

  // 10. SENSE residual fold-over & central g-factor noise band
  if (art.enabled && art.senseArtifact > 0 && params.senseFactor > 1.0) {
    const sLevel = art.senseArtifact / 100;
    for (let r = 0; r < height; r++) {
      const centerBand = Math.exp(-Math.pow((r - height / 2) / (height * 0.14), 2));
      for (let c = 0; c < width; c++) {
        img[r * width + c] += gaussianRand(rng) * 48 * sLevel * centerBand * params.senseFactor;
      }
    }
  }

  // 11. Authentic Rician Magnitude Noise strongly coupled to physical SNR (matrix / voxel / NSA / BW / SENSE)
  // At SNR=75 -> subtle clinical grain (sigma ~15); at SNR=20 (small voxel/high matrix) -> strong visible noise (sigma ~68)
  const noiseMult = art.enabled ? art.noiseMultiplier : Math.min(0.85, art.noiseMultiplier);
  if (noiseMult > 0) {
    const sigma = Math.min(185, (1150 / Math.max(5, metrics.relativeSnr)) * noiseMult);
    for (let i = 0; i < img.length; i++) {
      const nRe = gaussianRand(rng) * sigma;
      const nIm = gaussianRand(rng) * sigma;
      // Rician magnitude: sqrt((S + nRe)^2 + nIm^2) -> realistic positive noise floor in air + Gaussian in tissue
      img[i] = Math.hypot(img[i] + nRe, nIm);
    }
  }

  return img;
}

/**
 * Acquires a single slice strictly on the planned 3D Stack geometry (zero hidden auto-corrections).
 * Samples at the true acquisition resolution (matrixFreq x effectivePhaseMatrix) so changing voxel size
 * or matrix visibly changes BOTH spatial sharpness AND Rician SNR noise!
 */
export function acquireSingleSlice(
  volume: VolumeData,
  stack: StackGeometry,
  sliceIndex: number,
  seqType: SequenceType,
  params: SequenceParams,
  scanner: ScannerConfig,
  patient: PatientRecord,
  metrics: DynamicMetrics,
  bValueOverride?: number
): AcquiredSlice {
  const { u, v, n } = getStackBasis(stack);
  const centerMm = getSliceCenter(stack, sliceIndex);

  // True acquisition grid (clamped to [48..288] for crisp real-time performance)
  const acqW = Math.min(288, Math.max(48, Math.round(params.matrixFreq)));
  const acqH = Math.min(288, Math.max(48, Math.round(metrics.effectivePhaseMatrix)));
  const displayDim = Math.min(288, Math.max(192, Math.max(acqW, acqH)));
  const lut = buildTissueSignalLUT(seqType, params, scanner.fieldStrength, bValueOverride);

  const rawAcq = reconstructSliceFromVolume(
    volume,
    centerMm,
    u,
    v,
    n,
    stack.fovRead,
    stack.fovPhase,
    stack.sliceThickness,
    acqW,
    acqH,
    lut,
    patient.position,
    patient.isocenterOffsetMm,
    stack.satBands
  );

  // Upsample/zero-fill to displayDim if acquired at coarse/anisotropic matrix so blur/anisotropy is authentic
  const rawDisplay =
    acqW === displayDim && acqH === displayDim
      ? rawAcq
      : resampleToSquare(rawAcq, acqW, acqH, displayDim);

  const finalData = applyMriArtifacts(
    rawDisplay,
    displayDim,
    displayDim,
    volume,
    stack,
    sliceIndex,
    seqType,
    params,
    metrics,
    patient
  );

  const step = stack.sliceThickness + stack.gap;
  const effectiveIdx = stack.invertOrder ? stack.numSlices - 1 - sliceIndex : sliceIndex;
  const sliceLocationMm = Math.round(((effectiveIdx - (stack.numSlices - 1) / 2) * step) * 10) / 10;

  return {
    index: sliceIndex,
    width: displayDim,
    height: displayDim,
    data: finalData,
    centerMm,
    sliceLocationMm,
    bValue: bValueOverride,
    isAdc: seqType === 'ADC',
  };
}

/**
 * Computes an ADC map slice from a b=0 and b=1000 DWI slice pair:
 * ADC = -ln(S_b / S_0) / b
 */
export function computeAdcSliceFromDwi(s0: AcquiredSlice, sb: AcquiredSlice, bVal: number): AcquiredSlice {
  const out = new Float32Array(s0.data.length);
  const invB = 1000 / Math.max(100, bVal); // returns ADC in 10^-3 mm^2/s
  for (let i = 0; i < out.length; i++) {
    const v0 = s0.data[i];
    const vb = sb.data[i];
    if (v0 < 18) {
      out[i] = 0;
    } else {
      const ratio = Math.max(0.01, Math.min(1.0, vb / v0));
      const adc = -Math.log(ratio) * invB; // 0..3.5
      out[i] = Math.min(950, adc * 280);
    }
  }
  return {
    ...sb,
    data: out,
    isAdc: true,
    bValue: undefined,
  };
}
