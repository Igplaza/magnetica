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

/**
 * Generates a high-detail 3D segmented anatomical Knee (Rodilla) volume:
 * Distal femur (medial & lateral condyles, intercondylar notch, trochlea), proximal tibia (plateaus, spines, shaft),
 * fibular head, patella + retropatellar cartilage, medial & lateral C-shaped menisci, ACL & PCL ligaments,
 * quadriceps & patellar tendons, Hoffa's infrapatellar fat pad, suprapatellar joint fluid recess,
 * popliteal artery/vein, muscles, and circumferential subcutaneous fat.
 */
export function generateKneeVolume(): VolumeData {
  const nx = 112, ny = 112, nz = 128;
  const dx = 1.32, dy = 1.32, dz = 1.35;
  const ox = -((nx - 1) * dx) / 2;
  const oy = -((ny - 1) * dy) / 2;
  const oz = -((nz - 1) * dz) / 2;
  const total = nx * ny * nz;
  const tissueIds = new Uint8Array(total);
  const textureMod = new Float32Array(total);

  let idx = 0;
  for (let k = 0; k < nz; k++) {
    const z = oz + k * dz;
    const legRx = 56 + (z > 0 ? z * 0.08 : z * 0.06);
    const legRy = 54 + Math.exp(-(((z - 16) / 24) ** 2)) * 7;
    const invRx = 1 / legRx;
    const invRy = 1 / legRy;
    for (let j = 0; j < ny; j++) {
      const y = oy + j * dy;
      const yn = (y - 2) * invRy;
      const ynSq = yn * yn;
      for (let i = 0; i < nx; i++) {
        const x = ox + i * dx;
        const xn = x * invRx;
        const dSkinSq = xn * xn + ynSq;
        if (dSkinSq > 1.0) {
          idx++;
          continue;
        }
        const dSkin = Math.sqrt(dSkinSq);
        let t: number = dSkin > 0.80 ? TissueId.FAT : TissueId.MUSCLE;

        // Hoffa's infrapatellar fat pad
        if (y > 14 && z > -20 && z < 16) {
          const dHoffa = Math.hypot(x / 24, (y - 28) / 12, (z + 2) / 16);
          if (dHoffa <= 1.0) t = TissueId.FAT;
        }

        // Suprapatellar synovial fluid recess
        if (z > 20 && z < 60 && y > 14 && y < 30) {
          const dRecess = Math.hypot(x / 22, (y - 22) / 5.5, (z - 40) / 17);
          if (dRecess <= 1.0) t = TissueId.CSF;
        }

        // Articular joint space (fluid + hyaline cartilage layer)
        if (z > -8 && z < 6) {
          const dJointSpace = Math.hypot(x / 36, (y + 2) / 24, (z + 1) / 5.5);
          if (dJointSpace <= 1.0) {
            t = Math.abs(z + 1.5) < 1.9 ? TissueId.CSF : TissueId.CARTILAGE;
          }
          // Medial (-X) & Lateral (+X) C-shaped Menisci
          if (z > -5.5 && z < 1.5) {
            for (const side of [-1, 1]) {
              const mx = x - side * 19;
              const my = y + 2;
              const rMen = Math.hypot(mx, my);
              if (rMen > 9.5 && rMen < 17.5) {
                const towardCenter = mx * (-side) > 4.5 && Math.abs(my) < 8;
                if (!towardCenter) {
                  const wedgeH = ((rMen - 9.5) / 8.0) * 3.4;
                  if (Math.abs(z + 2.0) <= wedgeH) t = TissueId.BONE;
                }
              }
            }
          }
        }

        // Distal Femur
        if (z > -4) {
          const fShaft = distToSegment(x, y, z, 0, -2, 24, 0, -1, 88);
          const fShaftR = 17 + (1 - fShaft.t) * 11;
          const dMedCond = Math.hypot((x + 19) / 17, (y + 3) / 24, (z - 17) / 19);
          const dLatCond = Math.hypot((x - 19) / 16.5, (y + 2) / 24, (z - 17) / 19);
          const dTroch = Math.hypot(x / 20, (y - 12) / 11, (z - 22) / 15);
          const fMin = Math.min(fShaft.dist / fShaftR, dMedCond, dLatCond, dTroch);
          const inNotch = Math.abs(x) < 9.5 && y < 6 && y > -26 && z > -2 && z < 20;
          if (fMin <= 1.0 && !inNotch) {
            t = fMin > 0.90 && z < 12 ? TissueId.CARTILAGE : fMin > 0.80 ? TissueId.BONE : TissueId.MARROW;
          }
        }

        // Proximal Tibia
        if (z <= -3.5) {
          const tShaft = distToSegment(x, y, z, 0, -3, -88, 0, -2, -16);
          const tShaftR = 15 + tShaft.t * 14;
          const dMedPlat = Math.hypot((x + 17) / 18, (y + 2) / 21, (z + 15) / 11);
          const dLatPlat = Math.hypot((x - 17) / 17, (y + 2) / 20, (z + 15) / 11);
          const dSpines = Math.hypot(x / 8, (y + 3) / 7, (z + 6) / 5);
          const tMin = Math.min(tShaft.dist / tShaftR, dMedPlat, dLatPlat, dSpines);
          if (tMin <= 1.0) {
            t = z > -6.5 && tMin < 0.95 ? TissueId.CARTILAGE : tMin > 0.80 || z > -8.5 ? TissueId.BONE : TissueId.MARROW;
          }
        }

        // Fibular Head & Neck
        if (z < -6 && x > 14) {
          const fibShaft = distToSegment(x, y, z, 28, -14, -86, 29, -13, -18);
          const dFibHead = Math.hypot((x - 29) / 8.5, (y + 13) / 8.5, (z + 18) / 9);
          const fibMin = Math.min(fibShaft.dist / 6.2, dFibHead);
          if (fibMin <= 1.0) t = fibMin > 0.74 ? TissueId.BONE : TissueId.MARROW;
        }

        // Patella + retropatellar cartilage
        if (y > 22 && z > 10 && z < 46) {
          const dPat = Math.hypot(x / 17, (y - 34) / 8.5, (z - 28) / 15);
          if (dPat <= 1.0) {
            t = y < 29 && dPat > 0.65 ? TissueId.CARTILAGE : dPat > 0.74 ? TissueId.BONE : TissueId.MARROW;
          }
        }

        // ACL & PCL cruciate ligaments
        if (Math.abs(x) < 13 && y > -22 && y < 14 && z > -10 && z < 22) {
          const dAcl = distToSegment(x, y, z, -2, 8, -4, 7, -11, 17).dist;
          const dPcl = distToSegment(x, y, z, 1, -16, -6, -6, 1, 15).dist;
          if (dAcl < 3.4 || dPcl < 4.2) t = TissueId.BONE;
        }

        // Quadriceps & Patellar tendons
        if (Math.abs(x) < 12 && y > 20) {
          const dQuadT = distToSegment(x, y, z, 0, 32, 40, 0, 29, 76).dist;
          const dPatT = distToSegment(x, y, z, 0, 34, 15, 0, 25, -30).dist;
          if (dQuadT < 4.0 || dPatT < 3.5) t = TissueId.BONE;
        }

        // Popliteal artery & vein
        if (y < -22 && x > -5 && x < 16) {
          const dPopArt = distToSegment(x, y, z, 3, -30, -82, 2, -29, 82).dist;
          const dPopVein = distToSegment(x, y, z, 9, -33, -82, 8, -32, 82).dist;
          if (dPopArt < 3.0 || dPopVein < 3.2) t = TissueId.BLOOD;
        }

        tissueIds[idx] = t;
        textureMod[idx] = noiseTex(x, y, z);
        idx++;
      }
    }
  }

  return {
    id: 'magnetica-msk-knee-v1',
    name: 'Rodilla Anatómica 3D (Meniscos, LCA/LCP, Rótula, Cartílago)',
    sourceLabel:
      'Modelo anatómico volumétrico 3D de Rodilla (Fémur, Tibia, Peroné, Rótula, Meniscos, LCA/LCP, Hoffa, 1.3 mm RAS)',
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
 * Generates a high-detail 3D segmented anatomical Ankle (Tobillo) volume:
 * Distal tibia (plafond + medial malleolus), distal fibula (lateral malleolus), talus dome/neck/head,
 * calcaneus, navicular, cuboid, tibiotalar & subtalar cartilage/fluid, Achilles tendon, Kager's fat pad,
 * plantar fascia, flexor/peroneal tendons, and subcutaneous fat.
 */
export function generateAnkleVolume(): VolumeData {
  const nx = 104, ny = 120, nz = 120;
  const dx = 1.18, dy = 1.2, dz = 1.2;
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

        if (z < -56) {
          idx++;
          continue;
        }
        const dLeg = z > -26 ? Math.hypot(x / 36, (y + 10) / 38) : 2.0;
        const dFoot =
          z <= 12 && y >= -52 && y <= 66
            ? Math.hypot(x / 37, (y - 6) / 60, (z + 24) / 33)
            : 2.0;
        const dHeel = z < 4 ? Math.hypot(x / 32, (y + 26) / 28, (z + 30) / 28) : 2.0;
        const dSkin = Math.min(dLeg, dFoot, dHeel);

        if (dSkin > 1.0) {
          idx++;
          continue;
        }

        let t: number = dSkin > 0.78 ? TissueId.FAT : TissueId.MUSCLE;

        // Kager's pre-Achilles fat pad
        if (y < -14 && z > -16 && z < 44) {
          const dKager = Math.hypot(x / 16, (y + 28) / 11, (z - 14) / 26);
          if (dKager <= 1.0) t = TissueId.FAT;
        }

        // Plantar heel fat pad
        if (z < -42 && y > -48 && y < 38 && Math.abs(x) < 28) {
          t = TissueId.FAT;
        }

        // Tibiotalar & Subtalar joints
        if (z > 3 && z < 12) {
          const dTtJoint = Math.hypot(x / 17, (y + 6) / 16, (z - 7.5) / 3.5);
          if (dTtJoint <= 1.0) t = Math.abs(z - 7.5) < 1.4 ? TissueId.CSF : TissueId.CARTILAGE;
        }
        if (z > -20 && z < -11) {
          const dStJoint = Math.hypot(x / 16, (y + 10) / 18, (z + 15.5) / 3.2);
          if (dStJoint <= 1.0) t = Math.abs(z + 15.5) < 1.3 ? TissueId.CSF : TissueId.CARTILAGE;
        }

        // Distal Tibia
        if (z >= -10 && x < 16) {
          const tibShaft = distToSegment(x, y, z, -3, -6, 14, -3, -6, 72);
          const tibR = 13 + (1 - tibShaft.t) * 5;
          const dMedMall = Math.hypot((x + 19) / 6.5, (y + 6) / 10, (z - 4) / 13);
          const tibMin = Math.min(tibShaft.dist / tibR, dMedMall);
          if (tibMin <= 1.0 && (z >= 9 || x < -12)) {
            t = tibMin > 0.78 || (z < 11.5 && x > -13) ? TissueId.BONE : TissueId.MARROW;
          }
        }

        // Distal Fibula
        if (x > 10 && z > -18) {
          const fibShaft = distToSegment(x, y, z, 20, -11, -3, 19, -10, 72);
          const dLatMall = Math.hypot((x - 20) / 6.2, (y + 11) / 8.5, (z - 1) / 14);
          const fibMin = Math.min(fibShaft.dist / 6.0, dLatMall);
          if (fibMin <= 1.0) t = fibMin > 0.72 ? TissueId.BONE : TissueId.MARROW;
        }

        // Talus
        if (z <= 6.5 && z >= -24 && y > -26 && y < 30) {
          const dTalDome = Math.hypot(x / 15.5, (y + 6) / 15.5, (z + 3) / 11);
          const dTalHead = Math.hypot((x + 4) / 12, (y - 14) / 13, (z + 11) / 9.5);
          const talMin = Math.min(dTalDome, dTalHead);
          if (talMin <= 1.0) t = talMin > 0.78 ? TissueId.BONE : TissueId.MARROW;
        }

        // Calcaneus
        if (z < -12 && y < 22) {
          const dCalc = Math.hypot(x / 16, (y + 13) / 31, (z + 30) / 15);
          if (dCalc <= 1.0) t = dCalc > 0.80 ? TissueId.BONE : TissueId.MARROW;
        }

        // Midfoot bones
        if (y > 10 && z < 4) {
          const dNav = Math.hypot((x + 6) / 12, (y - 29) / 7.5, (z + 13) / 10);
          const dCub = Math.hypot((x - 12) / 11, (y - 24) / 11, (z + 27) / 10);
          const dCun = Math.hypot((x + 7) / 13, (y - 43) / 9.5, (z + 18) / 10);
          const midMin = Math.min(dNav, dCub, dCun);
          if (midMin <= 1.0) t = midMin > 0.75 ? TissueId.BONE : TissueId.MARROW;
        }

        // Achilles Tendon
        if (Math.abs(x) < 9 && y < -30) {
          const dAchilles = distToSegment(x, y, z, 0, -40, -32, 0, -36, 70).dist;
          if (dAchilles < 4.5) t = TissueId.BONE;
        }

        // Plantar Fascia
        if (Math.abs(x) < 11 && z < -38 && z > -50) {
          const dFascia = distToSegment(x, y, z, 0, -28, -45, 0, 56, -42).dist;
          if (dFascia < 2.3) t = TissueId.BONE;
        }

        // Posterior tibial artery
        if (x < -12 && x > -22 && y < -12 && y > -23) {
          const dPtArt = distToSegment(x, y, z, -17, -18, -22, -16, -16, 68).dist;
          if (dPtArt < 2.2) t = TissueId.BLOOD;
        }

        tissueIds[idx] = t;
        textureMod[idx] = noiseTex(x, y, z);
        idx++;
      }
    }
  }

  return {
    id: 'magnetica-msk-ankle-v1',
    name: 'Tobillo Anatómico 3D (Tibia, Astrágalo, Calcáneo, Tendón de Aquiles)',
    sourceLabel:
      'Modelo anatómico volumétrico 3D de Tobillo (Maléolos, Astrágalo, Calcáneo, Aquiles, Kager, Fascia plantar, 1.2 mm RAS)',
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
 * Generates a high-detail 3D segmented anatomical Foot (Pie Completo) volume:
 * Hindfoot (calcaneus, talus), Midfoot (navicular, cuboid, 3 cuneiforms), Forefoot (5 metatarsals + phalanges),
 * MTP/IP joint spaces, plantar fascia, plantar fat pad, flexor/extensor muscles, and subcutaneous fat.
 */
export function generateFootVolume(): VolumeData {
  const nx = 104, ny = 144, nz = 88;
  const dx = 1.18, dy = 1.38, dz = 1.18;
  const ox = -((nx - 1) * dx) / 2;
  const oy = -((ny - 1) * dy) / 2;
  const oz = -((nz - 1) * dz) / 2;
  const total = nx * ny * nz;
  const tissueIds = new Uint8Array(total);
  const textureMod = new Float32Array(total);

  const rays: [number, number, number, number, number, number, number][] = [
    [-22, -6, -24, 52, -25, 86, 6.2],
    [-9, -6, -10, 56, -11, 88, 4.4],
    [3, -8, 4, 53, 5, 82, 4.2],
    [14, -10, 17, 47, 19, 74, 4.0],
    [24, -14, 29, 39, 31, 64, 3.8],
  ];

  let idx = 0;
  for (let k = 0; k < nz; k++) {
    const z = oz + k * dz;
    for (let j = 0; j < ny; j++) {
      const y = oy + j * dy;
      const footRx = y < 0 ? 31 + (y + 85) * 0.08 : 42 - Math.max(0, y - 55) * 0.25;
      const footRz = y < -15 ? 28 + Math.max(0, (-y - 35) * 0.25) : 18 - (y + 15) * 0.05;
      const zCenter = y < -20 ? -2 : -14 + Math.max(0, -y) * 0.15;
      const safeRx = Math.max(12, footRx);
      const safeRz = Math.max(8, footRz);
      const checkRays = y > -18 && z < 4 && z > -36;
      for (let i = 0; i < nx; i++) {
        const x = ox + i * dx;

        const bodyNorm =
          y >= -88 && y <= 60 && z >= -34
            ? Math.hypot((x - 2) / safeRx, (z - zCenter) / safeRz)
            : 2.0;
        const inFootBody = bodyNorm <= 1.0;
        const inAnkleCol = z > 5 && z < 50 && y < -20 && Math.hypot(x / 27, (y + 52) / 26) <= 1.0;

        let minToeSkin = 2.0;
        let minRayBone = 2.0;
        let atJoint = false;

        if (checkRays) {
          for (const [bx, by, mx, my, tx, ty, bRad] of rays) {
            if (x < Math.min(bx, tx) - 14 || x > Math.max(bx, tx) + 14) continue;
            const mt = distToSegment(x, y, z, bx, by, -10, mx, my, -16);
            const ph = distToSegment(x, y, z, mx, my, -16, tx, ty, -18);
            const dToeEnv = ph.dist / (bRad * 1.9);
            if (dToeEnv < minToeSkin) minToeSkin = dToeEnv;

            const nearMtp = Math.abs(y - my) < 2.2 && Math.hypot(x - mx, y - my, z + 16) < bRad * 1.15;
            const ipX = mx + (tx - mx) * 0.55;
            const ipY = my + (ty - my) * 0.55;
            const nearIp = Math.abs(y - ipY) < 1.8 && Math.hypot(x - ipX, y - ipY, z + 17) < bRad * 0.95;
            if (nearMtp || nearIp) {
              atJoint = true;
            } else {
              const bDist = Math.min(mt.dist / bRad, ph.dist / (bRad * (1 - ph.t * 0.25)));
              if (bDist < minRayBone) minRayBone = bDist;
            }
          }
        }

        if (!inFootBody && !inAnkleCol && minToeSkin > 1.0) {
          idx++;
          continue;
        }

        const edgeRatio = inFootBody ? Math.min(bodyNorm, minToeSkin) : minToeSkin;
        let t: number = edgeRatio > 0.78 || z < -25 ? TissueId.FAT : TissueId.MUSCLE;

        if (z > 14 && inAnkleCol) {
          const dTib = Math.hypot((x + 4) / 14, (y + 52) / 14);
          const dFib = Math.hypot((x - 16) / 6.5, (y + 55) / 6.5);
          const aMin = Math.min(dTib, dFib);
          if (aMin <= 1.0) t = aMin > 0.76 ? TissueId.BONE : TissueId.MARROW;
        }

        let tarsalMin = 2.0;
        if (y < 24 && z < 16) {
          const dCalc = Math.hypot(x / 16, (y + 56) / 26, (z + 14) / 14);
          const dTal = Math.hypot((x + 3) / 14, (y + 42) / 18, (z - 4) / 10);
          const dNav = Math.hypot((x + 12) / 13, (y + 22) / 8, (z + 4) / 9);
          const dCub = Math.hypot((x - 14) / 12, (y + 24) / 11, (z + 12) / 9);
          const dCun = Math.hypot((x + 10) / 16, (y + 11) / 8, (z + 6) / 9);
          tarsalMin = Math.min(dCalc, dTal, dNav, dCub, dCun);
        }

        if (atJoint) {
          t = TissueId.CSF;
        } else if (tarsalMin <= 1.0) {
          t = tarsalMin > 0.78 ? TissueId.BONE : TissueId.MARROW;
        } else if (minRayBone <= 1.0) {
          t = minRayBone > 0.74 ? TissueId.BONE : TissueId.MARROW;
        }

        if (Math.abs(x) < 12 && z < -22 && z > -32) {
          const dFascia = distToSegment(x, y, z, 0, -68, -28, 0, 48, -26).dist;
          if (dFascia < 2.3) t = TissueId.BONE;
        }

        tissueIds[idx] = t;
        textureMod[idx] = noiseTex(x, y, z);
        idx++;
      }
    }
  }

  return {
    id: 'magnetica-msk-foot-v1',
    name: 'Pie Completo Anatómico 3D (Tarso, 5 Metatarsianos, Falanges)',
    sourceLabel:
      'Modelo anatómico volumétrico 3D de Pie Completo (Calcáneo, Astrágalo, Tarso, 5 Metatarsianos, Falanges, Fascia plantar, 1.2 mm RAS)',
    isPhantom: true,
    isSegmented: true,
    dims: [nx, ny, nz],
    spacingMm: [dx, dy, dz],
    originMm: [ox, oy, oz],
    tissueIds,
    textureMod,
  };
}
