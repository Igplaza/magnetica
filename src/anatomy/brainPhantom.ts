import { TissueId, type VolumeData } from '../types/mri';

/**
 * Deterministic pseudo-noise for realistic cortical gyri/sulci and cerebellar folia.
 */
function smoothNoise3D(x: number, y: number, z: number): number {
  const n1 = Math.sin(x * 0.28 + Math.cos(y * 0.24) * 1.4) * Math.cos(z * 0.26 + Math.sin(x * 0.19));
  const n2 = Math.sin((x + y) * 0.42) * Math.cos((y - z) * 0.39) * 0.5;
  const n3 = Math.cos(x * 0.65 - z * 0.58) * Math.sin(y * 0.61) * 0.25;
  return (n1 + n2 + n3) / 1.75;
}

function ellipsoidDist(
  x: number,
  y: number,
  z: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number
): number {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  const dz = (z - cz) / rz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Generates an anatomically detailed, segmented 3D volumetric digital brain phantom
 * in physical RAS coordinates (mm):
 *   x: Left (-) to Right (+)
 *   y: Posterior (-) to Anterior (+)
 *   z: Inferior (-) to Superior (+)
 *
 * Dimensions: 128 x 144 x 128 @ 1.5 mm isotropic (192 x 216 x 192 mm)
 * AC-PC line: tilted approximately -8 deg (anterior commissure at (0, 6, 4), posterior at (0, -20, 0)).
 * Includes subtle natural hemispheric asymmetry (slightly larger left occipital petalia,
 * right frontal prominence) and an optional small hyperintense WM reference focus in left centrum semiovale
 * for laterality verification.
 */
export function generateBrainPhantom(): VolumeData {
  const nx = 128;
  const ny = 144;
  const nz = 128;
  const dx = 1.5;
  const dy = 1.5;
  const dz = 1.5;

  const ox = -((nx - 1) * dx) / 2;
  const oy = -((ny - 1) * dy) / 2;
  const oz = -((nz - 1) * dz) / 2;

  const total = nx * ny * nz;
  const tissueIds = new Uint8Array(total);
  const textureMod = new Float32Array(total);

  let idx = 0;
  for (let k = 0; k < nz; k++) {
    const z = oz + k * dz;
    for (let j = 0; j < ny; j++) {
      const y = oy + j * dy;
      for (let i = 0; i < nx; i++) {
        const x = ox + i * dx;
        let tissue: number = TissueId.AIR;
        let mod = 1.0;

        // Head outer contour (slightly elongated AP, tapering inferiorly into neck)
        const headShiftY = z < -30 ? (z + 30) * 0.15 : 0;
        const headRx = z < -42 ? 64 - Math.min(18, (-42 - z) * 0.35) : 78;
        const headRy = z < -42 ? 78 - Math.min(20, (-42 - z) * 0.35) : 96;
        const dHead = ellipsoidDist(x, y, z, 0, headShiftY, 4, headRx, headRy, 102);

        // Neck cylinder inferiorly
        const dNeck =
          z < -48
            ? ellipsoidDist(x, y, z, 0, -14, -75, 48, 48, 52)
            : 2.0;

        if (dHead <= 1.0 || dNeck <= 1.0) {
          // Default soft tissue (muscle/subcutaneous)
          tissue = TissueId.MUSCLE;
          mod = 0.96 + 0.08 * smoothNoise3D(x * 0.5, y * 0.5, z * 0.5);

          // Scalp subcutaneous fat ring (outer 4-6 mm of cranium)
          const dScalpInner = ellipsoidDist(x, y, z, 0, headShiftY, 4, headRx - 5.5, headRy - 5.5, 96.5);
          if (dHead <= 1.0 && dScalpInner > 1.0 && z > -42) {
            tissue = TissueId.FAT;
            mod = 0.98 + 0.04 * smoothNoise3D(x, y, z);
          }

          // Cranial vault (cortical bone + diploë marrow)
          const dSkullOuter = ellipsoidDist(x, y, z, 0, 0, 8, 72.5, 89.5, 91.5);
          const dSkullMid = ellipsoidDist(x, y, z, 0, 0, 8, 69.5, 86.5, 88.5);
          const dSkullInner = ellipsoidDist(x, y, z, 0, 0, 8, 66.5, 83.5, 85.5);

          if (dSkullOuter <= 1.0 && z > -38) {
            tissue = TissueId.BONE;
            // Diploic marrow fat layer between outer and inner tables
            if (dSkullMid <= 1.0 && dSkullInner > 0.98 && z > -10) {
              tissue = TissueId.FAT;
              mod = 0.72; // Partial marrow fat
            }
          }

          // Orbits (eyeballs = vitreous CSF-like + retro-orbital fat)
          const dOrbitL = ellipsoidDist(x, y, z, -31, 66, -12, 13.5, 13.5, 12.5);
          const dOrbitR = ellipsoidDist(x, y, z, 31, 66, -12, 13.5, 13.5, 12.5);
          const dOrbitConeL = ellipsoidDist(x, y, z, -28, 52, -12, 15, 22, 13);
          const dOrbitConeR = ellipsoidDist(x, y, z, 28, 52, -12, 15, 22, 13);
          if (dOrbitConeL <= 1.0 || dOrbitConeR <= 1.0) {
            tissue = TissueId.FAT;
            mod = 1.02;
          }
          if (dOrbitL <= 1.0 || dOrbitR <= 1.0) {
            tissue = TissueId.CSF;
            mod = 0.94;
          }

          // Paranasal sinuses & nasal airway (Air)
          const dNasal = ellipsoidDist(x, y, z, 0, 62, -32, 11, 22, 18);
          const dSphenoid = ellipsoidDist(x, y, z, 0, 16, -26, 13, 14, 10);
          const dFrontalSinus = ellipsoidDist(x, y, z, 0, 76, 6, 15, 7, 10);
          const dPharynx = ellipsoidDist(x, y, z, 0, 12, -62, 11, 10, 26);
          if (dNasal <= 1.0 || dSphenoid <= 1.0 || dFrontalSinus <= 1.0 || dPharynx <= 1.0) {
            tissue = TissueId.AIR;
            mod = 1.0;
          }

          // Cervical spine vertebral bodies & spinal canal
          if (z < -42) {
            const dCanal = ellipsoidDist(x, y, z, 0, -16, -70, 9, 8, 42);
            const dCord = ellipsoidDist(x, y, z, 0, -16, -70, 5.2, 4.5, 42);
            const dVert = ellipsoidDist(x, y, z, 0, -2, -70, 15, 11, 40);
            if (dVert <= 1.0) {
              tissue = TissueId.BONE;
              if (Math.abs((z + 55) % 14) < 3.5) {
                tissue = TissueId.GM; // Intervertebral disc
                mod = 0.85;
              }
            }
            if (dCanal <= 1.0) {
              tissue = TissueId.CSF;
            }
            if (dCord <= 1.0) {
              tissue = TissueId.WM;
            }
          }

          // Intracranial cavity (subarachnoid CSF space)
          // Natural subtle petalia asymmetry: left occipital extends slightly further posterior, right frontal slightly wider
          const asymX = x > 0 ? x * 0.985 : x * 1.01;
          const asymY = x < 0 && y < 0 ? y * 0.97 : y;
          const dCavity = ellipsoidDist(asymX, asymY, z, 0, 0, 10, 65.5, 82.0, 81.0);
          const dPostFossa = ellipsoidDist(x, y, z, 0, -34, -36, 48, 36, 28);

          if ((dCavity <= 1.0 && z > -24) || dPostFossa <= 1.0) {
            tissue = TissueId.CSF;
            mod = 1.0;

            // --- CEREBRAL HEMISPHERES ---
            // Subtle gyral/sulcal folding surface modulation
            const gyri = smoothNoise3D(x * 0.55, y * 0.55, z * 0.55);
            const fineGyri = smoothNoise3D(x * 1.05, y * 1.05, z * 1.05);

            // Slight temporal lobe extension inferiorly
            const dTempL = ellipsoidDist(x, y, z, -38, 6, -18, 22, 36, 20);
            const dTempR = ellipsoidDist(x, y, z, 38, 6, -18, 22, 36, 20);
            const dBrainBase = ellipsoidDist(asymX, asymY, z, 0, 2, 16, 61.5, 77.0, 64.0);
            const dCerebrum = Math.min(dBrainBase, dTempL, dTempR);

            // Interhemispheric fissure (falx)
            const inMidlineFissure = Math.abs(x) < 1.8 && (z > 19 || y > 28 || y < -36);

            // Sylvian fissures (lateral sulci)
            const sylvianY = (y - 8) / 26;
            const sylvianZ = (z - (2 - y * 0.25)) / 5.5;
            const inSylvian =
              Math.abs(x) > 30 &&
              Math.abs(x) < 58 &&
              sylvianY * sylvianY + sylvianZ * sylvianZ < 0.7;

            if (dCerebrum <= 1.0 + gyri * 0.045 && z > -26 && !inMidlineFissure && !inSylvian) {
              // Cortical ribbon (Gray Matter, ~4-6mm deep with sulcal invaginations)
              const sulcalDepth = 0.085 + 0.045 * (gyri * 0.65 + fineGyri * 0.35);
              if (dCerebrum > 1.0 - sulcalDepth) {
                tissue = TissueId.GM;
                mod = 0.95 + 0.08 * fineGyri;
              } else {
                tissue = TissueId.WM;
                mod = 0.96 + 0.07 * gyri;
              }

              // Deep sulci dipping CSF into cortex
              if (dCerebrum > 0.91 && gyri < -0.52) {
                tissue = TissueId.CSF;
                mod = 1.0;
              }
            }

            // --- CORPUS CALLOSUM (classic C-shaped sagittal landmark for AC-PC planning) ---
            // Spans x in [-16, 16], curving from genu (y=+26, z=10) through body (y=0, z=22) to splenium (y=-28, z=14)
            if (Math.abs(x) < 15) {
              const ccArcY = y / 28;
              const ccCenterZ = 21 - 11 * ccArcY * ccArcY;
              const ccThick = Math.abs(y) > 22 ? 5.2 : 3.6;
              if (Math.abs(y) <= 29 && Math.abs(z - ccCenterZ) <= ccThick) {
                tissue = TissueId.WM;
                mod = 1.08; // Dense commissural white matter
              }
            }

            // --- DEEP GRAY MATTER NUCLEI ---
            // Thalamus (paired ovoids flanking 3rd ventricle)
            const dThalL = ellipsoidDist(x, y, z, -11, -11, 3, 9.5, 14.5, 9.0);
            const dThalR = ellipsoidDist(x, y, z, 11, -11, 3, 9.5, 14.5, 9.0);
            // Caudate head
            const dCaudL = ellipsoidDist(x, y, z, -11, 14, 10, 5.5, 10.0, 8.5);
            const dCaudR = ellipsoidDist(x, y, z, 11, 14, 10, 5.5, 10.0, 8.5);
            // Lentiform nucleus (Putamen + Globus Pallidus)
            const dLentL = ellipsoidDist(x, y, z, -24, 3, 2, 7.5, 15.0, 9.0);
            const dLentR = ellipsoidDist(x, y, z, 24, 3, 2, 7.5, 15.0, 9.0);
            // Hippocampus (medial temporal)
            const dHippoL = ellipsoidDist(x, y, z, -22, -16, -12, 6.0, 14.0, 5.0);
            const dHippoR = ellipsoidDist(x, y, z, 22, -16, -12, 6.0, 14.0, 5.0);

            if (
              dThalL <= 1.0 ||
              dThalR <= 1.0 ||
              dCaudL <= 1.0 ||
              dCaudR <= 1.0 ||
              dLentL <= 1.0 ||
              dLentR <= 1.0 ||
              dHippoL <= 1.0 ||
              dHippoR <= 1.0
            ) {
              tissue = TissueId.GM;
              mod = 0.94;
            }

            // --- VENTRICULAR SYSTEM (CSF) ---
            // Lateral ventricles: anterior horns, bodies, posterior/occipital horns
            const dAntHornL = ellipsoidDist(x, y, z, -7.5, 22, 11, 5.2, 14.0, 6.5);
            const dAntHornR = ellipsoidDist(x, y, z, 7.0, 22, 11, 4.8, 13.5, 6.2); // Slight natural asymmetry
            const dBodyVentL = ellipsoidDist(x, y, z, -9.5, -2, 15.5, 6.0, 22.0, 5.5);
            const dBodyVentR = ellipsoidDist(x, y, z, 9.0, -2, 15.5, 5.6, 21.5, 5.2);
            const dPostHornL = ellipsoidDist(x, y, z, -14.5, -34, 9, 5.8, 17.0, 6.5);
            const dPostHornR = ellipsoidDist(x, y, z, 14.0, -34, 9, 5.2, 15.5, 6.0);
            // Third ventricle (slit at midline)
            const dThirdVent = ellipsoidDist(x, y, z, 0, -6, 1, 2.3, 11.0, 6.5);
            // Fourth ventricle (posterior to pons)
            const dFourthVent = ellipsoidDist(x, y, z, 0, -24, -32, 5.5, 5.0, 6.5);

            if (
              dAntHornL <= 1.0 ||
              dAntHornR <= 1.0 ||
              dBodyVentL <= 1.0 ||
              dBodyVentR <= 1.0 ||
              dPostHornL <= 1.0 ||
              dPostHornR <= 1.0 ||
              dThirdVent <= 1.0 ||
              dFourthVent <= 1.0
            ) {
              tissue = TissueId.CSF;
              mod = 1.0;
            }

            // --- BRAINSTEM (Midbrain, Pons, Medulla) ---
            const dMidbrain = ellipsoidDist(x, y, z, 0, -13, -14, 11.5, 11.0, 10.5);
            const dPons = ellipsoidDist(x, y, z, 0, -11, -30, 15.0, 13.5, 12.5);
            const dMedulla = ellipsoidDist(x, y, z, 0, -16, -47, 9.5, 9.0, 13.0);
            if (dMidbrain <= 1.0 || dPons <= 1.0 || dMedulla <= 1.0) {
              tissue = TissueId.WM;
              mod = 0.93;
            }

            // --- CEREBELLUM (with horizontal folia striations) ---
            const dCerebL = ellipsoidDist(x, y, z, -21, -40, -36, 23, 22, 19);
            const dCerebR = ellipsoidDist(x, y, z, 21, -40, -36, 23, 22, 19);
            const dVermis = ellipsoidDist(x, y, z, 0, -38, -36, 9, 17, 16);
            if (dCerebL <= 1.0 || dCerebR <= 1.0 || dVermis <= 1.0) {
              const folia = Math.sin(z * 1.45 + y * 0.45);
              const dMin = Math.min(dCerebL, dCerebR, dVermis);
              if (dMin > 0.72 && folia > 0.1) {
                tissue = TissueId.GM;
                mod = 0.92 + 0.08 * folia;
              } else {
                tissue = TissueId.WM;
                mod = 0.95;
              }
            }

            // --- MAJOR VESSELS (Superior sagittal sinus + Basilar artery) ---
            const dBasilar = ellipsoidDist(x, y, z, 0, -1, -28, 2.2, 2.2, 15);
            const dSSS =
              Math.abs(x) < 3.2 &&
              dCavity > 0.93 &&
              dCavity <= 1.0 &&
              z > 10;
            if (dBasilar <= 1.0 || dSSS) {
              tissue = TissueId.BLOOD;
              mod = 1.0;
            }

            // --- SUBTLE EDUCATIONAL FOCAL LESION (Left frontal-parietal WM, x=-24, y=8, z=28) ---
            // Useful for verifying Left/Right orientation (appears on right side of radiological Axial image)
            // and demonstrating T2/FLAIR/DWI hyperintensity vs T1 hypointensity.
            const dFocus = ellipsoidDist(x, y, z, -24, 8, 28, 6.0, 7.0, 5.5);
            if (dFocus <= 1.0) {
              tissue = TissueId.MARKER;
              mod = 1.0;
            }
          }
        }

        tissueIds[idx] = tissue;
        textureMod[idx] = mod;
        idx++;
      }
    }
  }

  return {
    id: 'magnetica-brain-3d-v1',
    name: 'Cerebro Volumétrico 3D (Fantoma Anatómico Segmentado)',
    sourceLabel: 'Fantoma volumétrico digital 3D segmentado (MAGNETICA v1, 1.5 mm isotrópico, RAS)',
    isPhantom: true,
    isSegmented: true,
    dims: [nx, ny, nz],
    spacingMm: [dx, dy, dz],
    originMm: [ox, oy, oz],
    tissueIds,
    textureMod,
  };
}

/**
 * Generates an asymmetric QA & Geometric Calibration Phantom (ACR-inspired educational phantom)
 * with known physical coordinates (mm) to verify:
 * - Zero left/right, anterior/posterior, superior/inferior inversions
 * - Exact millimeter scaling and slice spacing
 * - Multiplanar oblique reconstruction fidelity
 * - Distinct T1/T2/Fat/CSF contrast vials
 *
 * Landmarks (RAS coordinates in mm):
 * - Main cylinder: radius 75 mm, z in [-70, +70] (GM-like background fluid)
 * - RIGHT marker (+X = +45, 0, 0): large FAT sphere (r = 14 mm) -> bright on T1, dark on STIR/SPIR
 * - LEFT marker (-X = -45, 0, 0): small CSF sphere (r = 9 mm) -> bright on T2, nulled on FLAIR
 * - ANTERIOR marker (0, +48, 0): bright MARKER cube (14x14x14 mm)
 * - SUPERIOR marker (0, 0, +48): WM disc (r = 22 mm, h = 10 mm)
 * - INFERIOR marker (0, 0, -48): AIR cavity (r = 12 mm)
 * - Calibrated 10 mm grid bars at z = -15..-5 mm
 */
export function generateQAPhantom(): VolumeData {
  const nx = 128;
  const ny = 128;
  const nz = 128;
  const dx = 1.5;
  const dy = 1.5;
  const dz = 1.5;
  const ox = -((nx - 1) * dx) / 2;
  const oy = -((ny - 1) * dy) / 2;
  const oz = -((nz - 1) * dz) / 2;

  const total = nx * ny * nz;
  const tissueIds = new Uint8Array(total);
  const textureMod = new Float32Array(total);

  let idx = 0;
  for (let k = 0; k < nz; k++) {
    const z = oz + k * dz;
    for (let j = 0; j < ny; j++) {
      const y = oy + j * dy;
      for (let i = 0; i < nx; i++) {
        const x = ox + i * dx;
        let tissue: number = TissueId.AIR;
        const rCyl = Math.sqrt(x * x + y * y);

        if (rCyl <= 75 && Math.abs(z) <= 70) {
          tissue = TissueId.GM; // Uniform tissue-equivalent background

          // Outer plastic shell (Bone/low signal)
          if (rCyl > 71.5 || Math.abs(z) > 66.5) {
            tissue = TissueId.BONE;
          } else {
            // RIGHT (+X) FAT sphere
            if (ellipsoidDist(x, y, z, 45, 0, 0, 14, 14, 14) <= 1.0) {
              tissue = TissueId.FAT;
            }
            // LEFT (-X) CSF sphere
            if (ellipsoidDist(x, y, z, -45, 0, 0, 9, 9, 9) <= 1.0) {
              tissue = TissueId.CSF;
            }
            // ANTERIOR (+Y) MARKER cube
            if (Math.abs(x) <= 7 && Math.abs(y - 48) <= 7 && Math.abs(z) <= 7) {
              tissue = TissueId.MARKER;
            }
            // SUPERIOR (+Z) WM disc
            if (Math.sqrt(x * x + y * y) <= 22 && Math.abs(z - 48) <= 5) {
              tissue = TissueId.WM;
            }
            // INFERIOR (-Z) AIR cavity
            if (ellipsoidDist(x, y, z, 0, 0, -48, 12, 12, 12) <= 1.0) {
              tissue = TissueId.AIR;
            }
            // Calibrated geometric grid slab at z in [-16, -6] (20 mm pitch)
            if (z >= -16 && z <= -6 && rCyl < 60) {
              const gx = Math.abs(((x + 100) % 20) - 10);
              const gy = Math.abs(((y + 100) % 20) - 10);
              if (gx < 1.2 || gy < 1.2) {
                tissue = TissueId.BONE;
              }
            }
          }
        }

        tissueIds[idx] = tissue;
        textureMod[idx] = 1.0;
        idx++;
      }
    }
  }

  return {
    id: 'magnetica-qa-phantom-v1',
    name: 'Fantoma QA Asimétrico (Calibración Geométrica)',
    sourceLabel: 'Fantoma digital asimétrico de control de calidad (MAGNETICA QA, 1.5 mm isotrópico, RAS)',
    isPhantom: true,
    isSegmented: true,
    dims: [nx, ny, nz],
    spacingMm: [dx, dy, dz],
    originMm: [ox, oy, oz],
    tissueIds,
    textureMod,
  };
}
