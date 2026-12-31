import { TissueId, type VolumeData } from '../types/mri';

function distToSegment(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): { dist: number; t: number } {
  const vx = bx - ax;
  const vy = by - ay;
  const vz = bz - az;
  const wx = px - ax;
  const wy = py - ay;
  const wz = pz - az;
  const lenSq = vx * vx + vy * vy + vz * vz || 1e-6;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy + wz * vz) / lenSq));
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  const cz = az + vz * t;
  return { dist: Math.hypot(px - cx, py - cy, pz - cz), t };
}

function noiseTex(x: number, y: number, z: number): number {
  return (
    1.0 +
    0.05 * Math.sin(x * 0.45 + Math.cos(y * 0.35)) * Math.cos(z * 0.4) +
    0.03 * Math.sin((x + z) * 0.9)
  );
}

/**
 * Generates a high-detail 3D segmented anatomical Elbow (Codo) volume:
 * Distal humerus (trochlea, capitellum, medial/lateral epicondyles), proximal ulna (olecranon, coronoid),
 * radial head & neck, joint articular cartilage & synovial fluid recess, biceps/brachialis/triceps/forearm muscles,
 * brachial vessels, and circumferential subcutaneous fat.
 */
export function generateElbowVolume(): VolumeData {
  const nx = 128, ny = 128, nz = 144;
  const dx = 1.0, dy = 1.0, dz = 1.1;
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
        let t: number = TissueId.AIR;

        // Outer arm/forearm contour (slightly tapered inferiorly)
        const armRx = 42 - z * 0.04;
        const armRy = 38 + Math.exp(-((z / 28) ** 2)) * 5;
        const dSkin = Math.hypot(x / armRx, y / armRy);

        if (dSkin <= 1.0) {
          t = dSkin > 0.82 ? TissueId.FAT : TissueId.MUSCLE;

          // Anterior cubital fat pad & posterior olecranon fat pad
          const dAntFat = Math.hypot(x / 16, (y - 12) / 7, (z - 12) / 9);
          const dPostFat = Math.hypot(x / 14, (y + 11) / 6, (z - 13) / 8);
          if (dAntFat <= 1.0 || dPostFat <= 1.0) t = TissueId.FAT;

          // Joint synovial fluid & articular cartilage space (z in [-5..+3])
          const dJoint = Math.hypot(x / 23, (y - 1) / 14, (z + 1) / 5.5);
          if (dJoint <= 1.0) {
            t = Math.abs(z + 1) < 2.2 ? TissueId.CSF : TissueId.CARTILAGE;
          }

          // Distal Humerus (shaft + flared medial/lateral epicondyles + trochlea/capitellum)
          const hShaft = distToSegment(x, y, z, 0, 1, 10, 0, 2, 78);
          const hRadius = 11.5 + (1 - hShaft.t) * 5;
          const dMedEpi = Math.hypot((x + 19) / 9, (y - 1) / 9, (z - 8) / 9);
          const dLatEpi = Math.hypot((x - 19) / 8.5, (y - 1) / 8.5, (z - 8) / 8.5);
          const dTroch = Math.hypot((x + 7) / 10, (y - 2) / 9, (z - 3) / 7);
          const dCapit = Math.hypot((x - 10) / 9, (y - 3) / 9, (z - 3) / 7);
          const hMin = Math.min(hShaft.dist / hRadius, dMedEpi, dLatEpi, dTroch, dCapit);
          if (hMin <= 1.0) {
            t = hMin > 0.78 ? TissueId.BONE : TissueId.MARROW;
          }

          // Proximal Ulna (olecranon curving posteriorly around trochlea + ulnar shaft)
          const uShaft = distToSegment(x, y, z, -8, -4, -76, -8, -7, -6);
          const dOlec = Math.hypot((x + 7) / 10, (y + 12) / 9, (z - 4) / 14);
          const uMin = Math.min(uShaft.dist / 9.2, dOlec);
          if (uMin <= 1.0) {
            t = uMin > 0.76 ? TissueId.BONE : TissueId.MARROW;
          }

          // Radial Head + Neck + Shaft (lateral, +X)
          const rShaft = distToSegment(x, y, z, 11, 2, -76, 11, 3, -10);
          const dRadHead = Math.hypot((x - 11) / 9.5, (y - 3) / 9.5, (z + 8) / 5.5);
          const rMin = Math.min(rShaft.dist / 7.5, dRadHead);
          if (rMin <= 1.0) {
            t = rMin > 0.75 ? TissueId.BONE : TissueId.MARROW;
          }

          // Distal biceps tendon & brachial artery anteriorly
          const dVessel = distToSegment(x, y, z, -3, 19, -65, -2, 18, 65).dist;
          if (dVessel < 2.3) t = TissueId.BLOOD;
          const dBiceps = distToSegment(x, y, z, 4, 15, -14, 2, 19, 48).dist;
          if (dBiceps < 2.6) t = TissueId.BONE; // Low-signal collagen tendon
        }

        tissueIds[idx] = t;
        textureMod[idx] = noiseTex(x, y, z);
        idx++;
      }
    }
  }

  return {
    id: 'magnetica-msk-elbow-v1',
    name: 'Codo Anatómico 3D (Modelo Volumétrico Segmentado)',
    sourceLabel: 'Modelo anatómico volumétrico 3D de Codo (Húmero distal, Cúbito/Olécranon, Radio, cartílago, grasa, 1.0 mm RAS)',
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
 * Generates a high-detail 3D segmented anatomical Wrist (Muñeca) volume:
 * Distal radius & ulna, TFCC (triangular fibrocartilage), proximal & distal carpal rows
 * (Scaphoid, Lunate, Triquetrum, Pisiform, Trapezium, Trapezoid, Capitate, Hamate),
 * metacarpal bases, flexor/extensor tendons, median nerve in carpal tunnel, joint fluid, and subcutaneous fat.
 */
export function generateWristVolume(): VolumeData {
  const nx = 128, ny = 96, nz = 128;
  const dx = 0.85, dy = 0.85, dz = 0.95;
  const ox = -((nx - 1) * dx) / 2;
  const oy = -((ny - 1) * dy) / 2;
  const oz = -((nz - 1) * dz) / 2;
  const total = nx * ny * nz;
  const tissueIds = new Uint8Array(total);
  const textureMod = new Float32Array(total);

  // Carpal bone definitions (cx, cy, cz, rx, ry, rz) in mm
  const carpals: [number, number, number, number, number, number][] = [
    // Proximal row (z ~ -2..+4)
    [-16, 1, 2, 7.2, 6.2, 7.5], // Scaphoid (radial)
    [-3, 0, 2, 6.5, 6.2, 5.8],  // Lunate
    [10, -1, 1, 6.2, 5.6, 5.5], // Triquetrum (ulnar)
    [13, 8, 2, 4.5, 4.2, 4.5],  // Pisiform (volar)
    // Distal row (z ~ +14..+18)
    [-19, 3, 15, 6.2, 6.0, 5.8], // Trapezium
    [-10, 0, 15, 5.2, 5.5, 5.2], // Trapezoid
    [0, 0, 16, 7.2, 6.8, 9.2],   // Capitate (largest central)
    [12, 1, 15, 6.8, 6.5, 7.5],  // Hamate
  ];

  let idx = 0;
  for (let k = 0; k < nz; k++) {
    const z = oz + k * dz;
    for (let j = 0; j < ny; j++) {
      const y = oy + j * dy;
      for (let i = 0; i < nx; i++) {
        const x = ox + i * dx;
        let t: number = TissueId.AIR;

        const wRx = 34 + (z > 15 ? (z - 15) * 0.16 : 0);
        const wRy = 22 - (z > 20 ? (z - 20) * 0.08 : 0);
        const dSkin = Math.hypot(x / wRx, y / wRy);

        if (dSkin <= 1.0) {
          t = dSkin > 0.78 ? TissueId.FAT : TissueId.MUSCLE;

          // Radiocarpal & midcarpal joint fluid / cartilage clefts
          if (Math.abs(z + 5.5) < 2.2 && Math.abs(x) < 22 && Math.abs(y) < 10) {
            t = Math.abs(z + 5.5) < 1.1 ? TissueId.CSF : TissueId.CARTILAGE;
          }
          // TFCC (ulnar side between ulna and triquetrum)
          if (x > 5 && x < 21 && Math.abs(y) < 7 && z > -10 && z < -4) {
            t = TissueId.CARTILAGE;
          }

          // Distal Radius (-X radial side, z < -7)
          if (z <= -6) {
            const rFlare = z > -24 ? 1 + (z + 24) / 36 : 1;
            const dRad = Math.hypot((x + 11) / (10.5 * rFlare), y / (8.5 * rFlare));
            if (dRad <= 1.0) {
              t = dRad > 0.78 || z > -8 ? TissueId.BONE : TissueId.MARROW;
            }
            // Distal Ulna (+X ulnar side, z < -9)
            if (z <= -9) {
              const dUln = Math.hypot((x - 14) / 7.5, (y + 1) / 7.2);
              if (dUln <= 1.0) {
                t = dUln > 0.76 || z > -11 ? TissueId.BONE : TissueId.MARROW;
              }
            }
          }

          // 8 Carpal bones (cortical rim + fatty marrow)
          for (const [cx, cy, cz, rx, ry, rz] of carpals) {
            const d = Math.hypot((x - cx) / rx, (y - cy) / ry, (z - cz) / rz);
            if (d <= 1.0) {
              t = d > 0.76 ? TissueId.BONE : TissueId.MARROW;
            }
          }

          // 5 Metacarpal bases (z > 24)
          if (z >= 23) {
            const mcXs = [-24, -12, -1, 9, 19];
            for (const mx of mcXs) {
              const dMc = Math.hypot((x - mx) / 4.4, y / 4.6);
              if (dMc <= 1.0) {
                t = dMc > 0.72 ? TissueId.BONE : TissueId.MARROW;
              }
            }
          }

          // Carpal tunnel (volar = +Y): flexor tendons (dark) + median nerve (intermediate-bright)
          if (y > 7 && y < 15 && Math.abs(x) < 13 && z > -15 && z < 35) {
            const dNerve = Math.hypot((x + 1) / 3.2, (y - 12.2) / 1.8);
            if (dNerve <= 1.0) {
              t = TissueId.WM; // Median nerve
            } else {
              const txIdx = Math.round((x + 10) / 5);
              const tDist = Math.hypot(x - (txIdx * 5 - 10), y - 9.2);
              if (tDist < 1.7) t = TissueId.BONE; // Flexor tendons (dark signal)
            }
          }

          // Radial artery
          if (Math.hypot(x + 22, y - 9) < 1.8) t = TissueId.BLOOD;
        }

        tissueIds[idx] = t;
        textureMod[idx] = noiseTex(x, y, z);
        idx++;
      }
    }
  }

  return {
    id: 'magnetica-msk-wrist-v1',
    name: 'Muñeca Anatómica 3D (Modelo Volumétrico Segmentado)',
    sourceLabel: 'Modelo anatómico volumétrico 3D de Muñeca (Radio/Cúbito, 8 huesos del carpo, TFCC, túnel carpiano, 0.85 mm RAS)',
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
 * Generates a high-detail 3D segmented anatomical Hand (Mano) volume:
 * Carpus, 5 metacarpals, proximal/middle/distal phalanges of all 5 digits (including abducted thumb),
 * MCP/PIP/DIP joints with cartilage/fluid, thenar/hypothenar/interossei muscles, tendons, and subcutaneous fat.
 */
export function generateHandVolume(): VolumeData {
  const nx = 136, ny = 72, nz = 160;
  const dx = 1.0, dy = 1.0, dz = 1.15;
  const ox = -((nx - 1) * dx) / 2;
  const oy = -((ny - 1) * dy) / 2;
  const oz = -((nz - 1) * dz) / 2;
  const total = nx * ny * nz;
  const tissueIds = new Uint8Array(total);
  const textureMod = new Float32Array(total);

  // 5 rays: [baseX, baseZ, mcpX, mcpZ, tipX, tipZ, boneRadius]
  const rays: [number, number, number, number, number, number, number][] = [
    [-20, -45, -42, -8, -56, 28, 4.6],  // Thumb (abducted radial)
    [-12, -45, -20, 6, -24, 68, 4.2],   // Index
    [-2, -45, -3, 10, -4, 78, 4.4],     // Middle
    [8, -45, 13, 6, 15, 70, 4.1],       // Ring
    [18, -45, 28, -2, 33, 52, 3.6],     // Pinky
  ];

  let idx = 0;
  for (let k = 0; k < nz; k++) {
    const z = oz + k * dz;
    for (let j = 0; j < ny; j++) {
      const y = oy + j * dy;
      for (let i = 0; i < nx; i++) {
        const x = ox + i * dx;
        let t: number = TissueId.AIR;

        // Palm envelope (z in [-68..+12])
        const palmRx = z < -45 ? 30 : 38;
        const palmRy = 16;
        const inPalm =
          z >= -70 &&
          z <= 14 &&
          Math.hypot((x - 2) / palmRx, y / palmRy) <= 1.0;

        // Check finger envelopes along each ray
        let minRaySkin = 2.0;
        let activeBone = 2.0;
        let atJoint = false;

        for (const [bx, bz, mx, mz, tx, tz, bRad] of rays) {
          const mc = distToSegment(x, y, z, bx, 0, bz, mx, 0, mz);
          const ph = distToSegment(x, y, z, mx, 0, mz, tx, 0, tz);
          const skinR = bRad * 2.05;
          const dSkinRay = Math.min(mc.dist / (skinR * 1.15), ph.dist / skinR);
          if (dSkinRay < minRaySkin) minRaySkin = dSkinRay;

          // Joint clefts at MCP (mc.t~1) and PIP (ph.t~0.45) and DIP (ph.t~0.76)
          const nearMcp = Math.hypot(x - mx, y, z - mz) < bRad * 1.15 && Math.abs(z - mz) < 1.8;
          const pipX = mx + (tx - mx) * 0.45;
          const pipZ = mz + (tz - mz) * 0.45;
          const dipX = mx + (tx - mx) * 0.76;
          const dipZ = mz + (tz - mz) * 0.76;
          const nearPip = Math.hypot(x - pipX, y, z - pipZ) < bRad * 1.0 && Math.abs(z - pipZ) < 1.5;
          const nearDip = Math.hypot(x - dipX, y, z - dipZ) < bRad * 0.9 && Math.abs(z - dipZ) < 1.4;
          if (nearMcp || nearPip || nearDip) {
            atJoint = true;
          } else {
            const bDist = Math.min(mc.dist / bRad, ph.dist / (bRad * (1 - ph.t * 0.32)));
            if (bDist < activeBone) activeBone = bDist;
          }
        }

        if (inPalm || minRaySkin <= 1.0) {
          const palmNorm = Math.hypot((x - 2) / palmRx, y / palmRy);
          const edgeRatio = inPalm ? Math.min(palmNorm, minRaySkin) : minRaySkin;
          t = edgeRatio > 0.76 ? TissueId.FAT : TissueId.MUSCLE;

          // Thenar eminence muscle (+Y volar radial) & hypothenar (+Y volar ulnar)
          if (Math.hypot((x + 22) / 14, (y - 6) / 8, (z + 25) / 22) <= 1.0) t = TissueId.MUSCLE;
          if (Math.hypot((x - 22) / 10, (y - 5) / 7, (z + 28) / 22) <= 1.0) t = TissueId.MUSCLE;

          // Carpus at proximal wrist (z in [-68..-46])
          if (z >= -68 && z <= -46 && Math.hypot(x / 23, y / 9) <= 1.0) {
            const cD = Math.hypot(x / 23, y / 9);
            t = cD > 0.78 ? TissueId.BONE : TissueId.MARROW;
          }

          if (atJoint) {
            t = TissueId.CSF; // Bright synovial fluid/cartilage in MCP/PIP/DIP joints!
          } else if (activeBone <= 1.0) {
            t = activeBone > 0.72 ? TissueId.BONE : TissueId.MARROW;
          }
        }

        tissueIds[idx] = t;
        textureMod[idx] = noiseTex(x, y, z);
        idx++;
      }
    }
  }

  return {
    id: 'magnetica-msk-hand-v1',
    name: 'Mano Anatómica 3D (Modelo Volumétrico Segmentado)',
    sourceLabel: 'Modelo anatómico volumétrico 3D de Mano (Carpo, 5 metacarpianos, falanges, articulaciones MCP/PIP/DIP, 1.0 mm RAS)',
    isPhantom: true,
    isSegmented: true,
    dims: [nx, ny, nz],
    spacingMm: [dx, dy, dz],
    originMm: [ox, oy, oz],
    tissueIds,
    textureMod,
  };
}
