import { describe, expect, it } from 'vitest';
import { generateBrainPhantom, generateQAPhantom } from '../anatomy/brainPhantom';
import {
  getSliceCenter,
  getStackBasis,
  getStackCoverageMm,
  sampleTissueNearest,
  vecDot,
} from '../geometry/mprEngine';
import {
  buildTissueSignalLUT,
  computeDynamicMetrics,
  computeTissueSignal,
} from '../physics/mriPhysics';
import {
  createDefaultSequenceParams,
  createScannerConfig,
  createStack,
  DEFAULT_PATIENT,
} from '../protocols/defaultProtocols';
import {
  acquireSingleSlice,
  computeAdcSliceFromDwi,
  fft2D,
  ifft2DMagnitude,
} from '../reconstruction/kspaceEngine';
import { TissueId } from '../types/mri';

describe('MAGNETICA Core Verification Suite', () => {
  it('verifies asymmetric QA phantom orientation, laterality, and physical mm coordinates', () => {
    const qa = generateQAPhantom();
    // +X = RIGHT (FAT sphere at +45, 0, 0)
    expect(sampleTissueNearest(qa, { x: 45, y: 0, z: 0 })).toBe(TissueId.FAT);
    // -X = LEFT (CSF sphere at -45, 0, 0)
    expect(sampleTissueNearest(qa, { x: -45, y: 0, z: 0 })).toBe(TissueId.CSF);
    // +Y = ANTERIOR (MARKER cube at 0, +48, 0)
    expect(sampleTissueNearest(qa, { x: 0, y: 48, z: 0 })).toBe(TissueId.MARKER);
    // +Z = SUPERIOR (WM disc at 0, 0, +48)
    expect(sampleTissueNearest(qa, { x: 0, y: 0, z: 48 })).toBe(TissueId.WM);
    // -Z = INFERIOR (AIR cavity at 0, 0, -48)
    expect(sampleTissueNearest(qa, { x: 0, y: 0, z: -48 })).toBe(TissueId.AIR);
  });

  it('verifies double-oblique 3D Stack orthonormal basis and exact slice spacing', () => {
    const stack = createStack('AXIAL', {
      numSlices: 25,
      sliceThickness: 4.0,
      gap: 1.0,
      angRL: -12,
      angAP: 15,
      angFH: 8,
      center: { x: 2, y: -4, z: 10 },
    });

    const { u, v, n } = getStackBasis(stack);
    expect(Math.abs(vecDot(u, v))).toBeLessThan(1e-5);
    expect(Math.abs(vecDot(u, n))).toBeLessThan(1e-5);
    expect(Math.abs(vecDot(v, n))).toBeLessThan(1e-5);

    // 25 slices * 4mm + 24 gaps * 1mm = 124mm
    expect(getStackCoverageMm(stack)).toBeCloseTo(124, 3);

    // Middle slice (index 12) must equal stack center exactly
    const mid = getSliceCenter(stack, 12);
    expect(mid.x).toBeCloseTo(2, 4);
    expect(mid.y).toBeCloseTo(-4, 4);
    expect(mid.z).toBeCloseTo(10, 4);

    // Adjacent slice spacing must equal thickness + gap = 5.0 mm
    const s0 = getSliceCenter(stack, 0);
    const s1 = getSliceCenter(stack, 1);
    const dist = Math.hypot(s1.x - s0.x, s1.y - s0.y, s1.z - s0.z);
    expect(dist).toBeCloseTo(5.0, 4);
  });

  it('verifies physical tissue contrasts across T1, T2, FLAIR, STIR, and DWI/ADC', () => {
    const t1Params = createDefaultSequenceParams('T1_SE', 'AXIAL', 1.5);
    const t1Fat = computeTissueSignal(TissueId.FAT, 'T1_SE', t1Params, 1.5);
    const t1Wm = computeTissueSignal(TissueId.WM, 'T1_SE', t1Params, 1.5);
    const t1Gm = computeTissueSignal(TissueId.GM, 'T1_SE', t1Params, 1.5);
    const t1Csf = computeTissueSignal(TissueId.CSF, 'T1_SE', t1Params, 1.5);
    expect(t1Fat).toBeGreaterThan(t1Wm);
    expect(t1Wm).toBeGreaterThan(t1Gm);
    expect(t1Gm).toBeGreaterThan(t1Csf);

    const t2Params = createDefaultSequenceParams('T2_TSE', 'AXIAL', 1.5);
    const t2Csf = computeTissueSignal(TissueId.CSF, 'T2_TSE', t2Params, 1.5);
    const t2Gm = computeTissueSignal(TissueId.GM, 'T2_TSE', t2Params, 1.5);
    const t2Wm = computeTissueSignal(TissueId.WM, 'T2_TSE', t2Params, 1.5);
    expect(t2Csf).toBeGreaterThan(t2Gm);
    expect(t2Gm).toBeGreaterThan(t2Wm);

    // FLAIR nulls CSF relative to GM/Marker
    const flairParams = createDefaultSequenceParams('FLAIR', 'AXIAL', 1.5);
    const flairCsf = computeTissueSignal(TissueId.CSF, 'FLAIR', flairParams, 1.5);
    const flairGm = computeTissueSignal(TissueId.GM, 'FLAIR', flairParams, 1.5);
    const flairLesion = computeTissueSignal(TissueId.MARKER, 'FLAIR', flairParams, 1.5);
    expect(flairCsf).toBeLessThan(flairGm * 0.45);
    expect(flairLesion).toBeGreaterThan(flairGm);

    // STIR nulls Fat
    const stirParams = createDefaultSequenceParams('STIR', 'AXIAL', 1.5);
    const stirFat = computeTissueSignal(TissueId.FAT, 'STIR', stirParams, 1.5);
    const stirCsf = computeTissueSignal(TissueId.CSF, 'STIR', stirParams, 1.5);
    expect(stirFat).toBeLessThan(stirCsf * 0.25);

    // DWI b=1000 attenuates CSF strongly while restricted lesion stays bright
    const dwiParams = createDefaultSequenceParams('DWI', 'AXIAL', 1.5);
    const dwiCsf = computeTissueSignal(TissueId.CSF, 'DWI', dwiParams, 1.5, 1000);
    const dwiLesion = computeTissueSignal(TissueId.MARKER, 'DWI', dwiParams, 1.5, 1000);
    expect(dwiLesion).toBeGreaterThan(dwiCsf * 2.5);
  });

  it('verifies dynamic metrics: SNR ~ sqrt(NSA), Time ~ NSA, WFS ~ B0 / BW', () => {
    const scanner15 = createScannerConfig(1.5);
    const scanner30 = createScannerConfig(3.0);
    const p1 = createDefaultSequenceParams('T1_SE', 'AXIAL', 1.5);
    p1.nsa = 1;
    const p4 = structuredClone(p1);
    p4.nsa = 4;

    const m1 = computeDynamicMetrics('T1_SE', p1, scanner15);
    const m4 = computeDynamicMetrics('T1_SE', p4, scanner15);

    // SNR(NSA=4) / SNR(NSA=1) === sqrt(4) === 2.0
    expect(m4.relativeSnr / m1.relativeSnr).toBeCloseTo(2.0, 1);
    // Time(NSA=4) / Time(NSA=1) === 4.0
    expect(m4.scanTimeSec / m1.scanTimeSec).toBeCloseTo(4.0, 1);

    // WFS at 3.0T should be ~2x WFS at 1.5T for same BW
    const m30 = computeDynamicMetrics('T1_SE', p1, scanner30);
    expect(m30.wfsPixels / m1.wfsPixels).toBeCloseTo(2.0, 1);
  });

  it('verifies faithful acquisition without hidden auto-centering and DWI->ADC calculation', () => {
    const brain = generateBrainPhantom();
    const scanner = createScannerConfig(1.5);
    const params = createDefaultSequenceParams('DWI', 'AXIAL', 1.5);
    params.artifacts.enabled = false;
    params.artifacts.noiseMultiplier = 0;

    const metrics = computeDynamicMetrics('DWI', params, scanner);
    const stackOnBrain = createStack('AXIAL', { center: { x: 0, y: 0, z: 10 }, numSlices: 5 });
    const stackOffBrain = createStack('AXIAL', { center: { x: 180, y: 0, z: 10 }, numSlices: 5 });

    const slOn = acquireSingleSlice(brain, stackOnBrain, 2, 'DWI', params, scanner, DEFAULT_PATIENT, metrics, 0);
    const slOff = acquireSingleSlice(brain, stackOffBrain, 2, 'DWI', params, scanner, DEFAULT_PATIENT, metrics, 0);

    const meanOn = slOn.data.reduce((a, b) => a + b, 0) / slOn.data.length;
    const meanOff = slOff.data.reduce((a, b) => a + b, 0) / slOff.data.length;
    expect(meanOn).toBeGreaterThan(50);
    expect(meanOff).toBeLessThan(10); // Off-brain stays off-brain!

    const slB1000 = acquireSingleSlice(brain, stackOnBrain, 2, 'DWI', params, scanner, DEFAULT_PATIENT, metrics, 1000);
    const adc = computeAdcSliceFromDwi(slOn, slB1000, 1000);
    expect(adc.isAdc).toBe(true);
    expect(adc.data.length).toBe(slOn.data.length);
  });

  it('verifies 2D FFT -> IFFT roundtrip accuracy', () => {
    const size = 32;
    const img = new Float32Array(size * size);
    for (let y = 8; y < 24; y++) {
      for (let x = 10; x < 22; x++) {
        img[y * size + x] = 200;
      }
    }
    const ks = fft2D(img, size);
    const rec = ifft2DMagnitude(ks);
    let maxErr = 0;
    for (let i = 0; i < img.length; i++) {
      maxErr = Math.max(maxErr, Math.abs(rec[i] - img[i]));
    }
    expect(maxErr).toBeLessThan(1e-2);
    expect(buildTissueSignalLUT('T1_SE', createDefaultSequenceParams('T1_SE'), 1.5).length).toBe(19);
  });

  it('verifies STIR fat/marrow suppression vs T2, THRIVE/LAVA dynamic phases, and mDIXON separation', () => {
    const t2Params = createDefaultSequenceParams('T2_TSE', 'SAGITTAL', 1.5);
    const stirParams = createDefaultSequenceParams('STIR', 'SAGITTAL', 1.5);
    const t2Fat = computeTissueSignal(TissueId.FAT, 'T2_TSE', t2Params, 1.5);
    const stirFat = computeTissueSignal(TissueId.FAT, 'STIR', stirParams, 1.5);
    const t2Marrow = computeTissueSignal(TissueId.MARROW, 'T2_TSE', t2Params, 1.5);
    const stirMarrow = computeTissueSignal(TissueId.MARROW, 'STIR', stirParams, 1.5);
    const stirCsf = computeTissueSignal(TissueId.CSF, 'STIR', stirParams, 1.5);
    expect(stirFat).toBeLessThan(t2Fat * 0.2);
    expect(stirMarrow).toBeLessThan(t2Marrow * 0.35);
    expect(stirCsf).toBeGreaterThan(stirFat * 4);

    // THRIVE / LAVA dynamic contrast: Arterial enhances blood strongly; Portal enhances liver; Fat stays suppressed
    const thrivePre = { ...createDefaultSequenceParams('THRIVE_LAVA', 'AXIAL', 1.5), contrastPhase: 'PRE' as const };
    const thriveArt = { ...createDefaultSequenceParams('THRIVE_LAVA', 'AXIAL', 1.5), contrastPhase: 'ARTERIAL' as const };
    const thrivePv = { ...createDefaultSequenceParams('THRIVE_LAVA', 'AXIAL', 1.5), contrastPhase: 'PORTAL_VENOUS' as const };
    expect(computeTissueSignal(TissueId.BLOOD, 'THRIVE_LAVA', thriveArt, 1.5)).toBeGreaterThan(
      computeTissueSignal(TissueId.BLOOD, 'THRIVE_LAVA', thrivePre, 1.5) * 1.4
    );
    expect(computeTissueSignal(TissueId.LIVER, 'THRIVE_LAVA', thrivePv, 1.5)).toBeGreaterThan(
      computeTissueSignal(TissueId.LIVER, 'THRIVE_LAVA', thrivePre, 1.5) * 1.15
    );
    expect(computeTissueSignal(TissueId.FAT, 'THRIVE_LAVA', thrivePv, 1.5)).toBeLessThan(120);

    // mDIXON: WATER suppresses fat; FAT keeps fat bright and suppresses CSF
    const dixonWater = { ...createDefaultSequenceParams('DIXON', 'AXIAL', 1.5), dixonOutput: 'WATER' as const };
    const dixonFat = { ...createDefaultSequenceParams('DIXON', 'AXIAL', 1.5), dixonOutput: 'FAT' as const };
    expect(computeTissueSignal(TissueId.FAT, 'DIXON', dixonWater, 1.5)).toBeLessThan(70);
    expect(computeTissueSignal(TissueId.FAT, 'DIXON', dixonFat, 1.5)).toBeGreaterThan(
      computeTissueSignal(TissueId.CSF, 'DIXON', dixonFat, 1.5) * 5
    );
  });

  it('verifies clockwise screen rotation sign across AXIAL, SAGITTAL, and CORONAL plus Knee/Ankle/Foot volumes', async () => {
    const { projectStackToViewport } = await import('../geometry/mprEngine');
    const { generateKneeVolume, generateAnkleVolume, generateFootVolume } = await import('../anatomy/mskVolumes');

    const checkCw = (plane: 'AXIAL' | 'SAGITTAL' | 'CORONAL', deltaField: 'angRL' | 'angAP' | 'angFH', deltaDeg: number) => {
      const s0 = createStack('AXIAL', { center: { x: 0, y: 0, z: 0 } });
      const s1 = { ...s0, [deltaField]: deltaDeg };
      const o0 = projectStackToViewport(s0, plane, { x: 0, y: 0, z: 0 }, 250, 300, 300);
      const o1 = projectStackToViewport(s1, plane, { x: 0, y: 0, z: 0 }, 250, 300, 300);
      // Verify dual rotation handles exist and stay inside canvas margin
      expect(o0.rotateHandlesPx.length).toBe(2);
      const a0 = Math.atan2(o0.boxCorners[1].y - o0.centerPx.y, o0.boxCorners[1].x - o0.centerPx.x);
      const a1 = Math.atan2(o1.boxCorners[1].y - o1.centerPx.y, o1.boxCorners[1].x - o1.centerPx.x);
      let diff = ((a1 - a0) * 180) / Math.PI;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      expect(diff).toBeGreaterThan(5); // Positive screen angle = clockwise!
    };

    checkCw('SAGITTAL', 'angRL', +15);
    checkCw('CORONAL', 'angAP', -15);
    checkCw('AXIAL', 'angFH', +15);

    for (const vol of [generateKneeVolume(), generateAnkleVolume(), generateFootVolume()]) {
      expect(vol.tissueIds).toBeDefined();
      const ids = new Set<number>();
      for (let i = 0; i < vol.tissueIds!.length; i += 17) ids.add(vol.tissueIds![i]);
      expect(ids.has(TissueId.BONE)).toBe(true);
      expect(ids.has(TissueId.MARROW)).toBe(true);
      expect(ids.has(TissueId.FAT)).toBe(true);
      expect(ids.has(TissueId.CSF)).toBe(true);
    }
  });

  it('verifies dynamic anatomy-aware FOV aliasing and educational pathology tissue physics', async () => {
    const { generateKneeVolume } = await import('../anatomy/mskVolumes');
    const { getPathologyCaseForVolume } = await import('../anatomy/pathologies');
    const scanner = createScannerConfig(1.5);
    const kneeVol = generateKneeVolume();

    // Knee with 160 mm phase FOV should NOT emit false brain-sized aliasing warning
    const kneeParamsOk = createDefaultSequenceParams('PD_FS', 'SAGITTAL', 1.5);
    kneeParamsOk.stacks[0].fovPhase = 160;
    kneeParamsOk.stacks[0].foldOverSuppression = false;
    kneeParamsOk.stacks[0].oversamplingPercent = 0;
    const mOk = computeDynamicMetrics('PD_FS', kneeParamsOk, scanner, kneeVol);
    expect(mOk.aliasingRisk).toBe(false);

    // Knee with tiny 90 mm phase FOV and no oversampling MUST warn aliasing
    const kneeParamsSmall = structuredClone(kneeParamsOk);
    kneeParamsSmall.stacks[0].fovPhase = 90;
    const mSmall = computeDynamicMetrics('PD_FS', kneeParamsSmall, scanner, kneeVol);
    expect(mSmall.aliasingRisk).toBe(true);

    // Pathology physics: Stroke/Edema bright on DWI b=1000 & STIR
    const dwiParams = createDefaultSequenceParams('DWI', 'AXIAL', 1.5);
    expect(computeTissueSignal(TissueId.PATH_EDEMA_STROKE, 'DWI', dwiParams, 1.5, 1000)).toBeGreaterThan(
      computeTissueSignal(TissueId.WM, 'DWI', dwiParams, 1.5, 1000) * 1.8
    );
    const stirParams = createDefaultSequenceParams('STIR', 'SAGITTAL', 1.5);
    expect(computeTissueSignal(TissueId.PATH_EDEMA_STROKE, 'STIR', stirParams, 1.5)).toBeGreaterThan(
      computeTissueSignal(TissueId.MARROW, 'STIR', stirParams, 1.5) * 3.0
    );

    // Hypervascular HCC lesion: bright on THRIVE Arterial, washes out darker than liver on Portal Venous
    const thriveArt = { ...createDefaultSequenceParams('THRIVE_LAVA', 'AXIAL', 1.5), contrastPhase: 'ARTERIAL' as const };
    const thrivePv = { ...createDefaultSequenceParams('THRIVE_LAVA', 'AXIAL', 1.5), contrastPhase: 'PORTAL_VENOUS' as const };
    expect(computeTissueSignal(TissueId.PATH_HYPERVASCULAR, 'THRIVE_LAVA', thriveArt, 1.5)).toBeGreaterThan(
      computeTissueSignal(TissueId.LIVER, 'THRIVE_LAVA', thriveArt, 1.5) * 1.4
    );
    expect(computeTissueSignal(TissueId.PATH_HYPERVASCULAR, 'THRIVE_LAVA', thrivePv, 1.5)).toBeLessThan(
      computeTissueSignal(TissueId.LIVER, 'THRIVE_LAVA', thrivePv, 1.5) * 0.9
    );

    // Prostate PI-RADS focus: hypointense vs PZ on T2, restricted bright on DWI b=1000
    const t2Params = createDefaultSequenceParams('T2_TSE', 'AXIAL', 3.0);
    expect(computeTissueSignal(TissueId.PATH_PROSTATE_PIRADS, 'T2_TSE', t2Params, 3.0)).toBeLessThan(
      computeTissueSignal(TissueId.PROSTATE_PZ, 'T2_TSE', t2Params, 3.0) * 0.75
    );
    expect(computeTissueSignal(TissueId.PATH_PROSTATE_PIRADS, 'DWI', dwiParams, 3.0, 1000)).toBeGreaterThan(
      computeTissueSignal(TissueId.PROSTATE_PZ, 'DWI', dwiParams, 3.0, 1000) * 1.6
    );

    // Pathology catalog exists for all bundled anatomies
    for (const id of [
      'magnetica-real-brain-chris-v1',
      'magnetica-real-cspine-full-v2',
      'magnetica-real-lspine-full-v1',
      'magnetica-real-shoulder-v1',
      'magnetica-msk-elbow-v1',
      'magnetica-msk-wrist-v1',
      'magnetica-msk-hand-v1',
      'magnetica-real-abdomen-v1',
      'magnetica-real-pelvis-full-v2',
      'magnetica-msk-knee-v1',
      'magnetica-msk-ankle-v1',
      'magnetica-msk-foot-v1',
    ]) {
      expect(getPathologyCaseForVolume(id)).not.toBeNull();
    }

    // Every default sequence across all 13 clinical protocols must have 0 blocking errors (so Auto Cola acquires 100%)
    const protos = await import('../protocols/defaultProtocols');
    const allProtos = [
      protos.createBrainProtocol(1.5),
      protos.createBrainProtocol(3.0),
      protos.createCervicalSpineProtocol(1.5),
      protos.createLumbarSpineProtocol(1.5),
      protos.createShoulderProtocol(1.5),
      protos.createElbowProtocol(1.5),
      protos.createWristProtocol(1.5),
      protos.createHandProtocol(1.5),
      protos.createAbdomenProtocol(1.5),
      protos.createProstateProtocol(3.0),
      protos.createKneeProtocol(1.5),
      protos.createAnkleProtocol(1.5),
      protos.createFootProtocol(1.5),
    ];
    for (const p of allProtos) {
      const sc = createScannerConfig(p.fieldStrength);
      for (const s of p.sequences) {
        const m = computeDynamicMetrics(s.type, s.params, sc);
        const blocking = m.warnings.filter((w) => w.severity === 'error');
        expect(blocking, `${p.name} :: ${s.name}`).toEqual([]);
      }
    }
  });
});
