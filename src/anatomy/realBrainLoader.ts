import type { VolumeData } from '../types/mri';
import {
  generateAnkleVolume,
  generateElbowVolume,
  generateFootVolume,
  generateHandVolume,
  generateKneeVolume,
  generateWristVolume,
} from './mskVolumes';

export type BundledAnatomyKey =
  | 'BRAIN'
  | 'CSPINE'
  | 'LSPINE'
  | 'SHOULDER'
  | 'ELBOW'
  | 'WRIST'
  | 'HAND'
  | 'ABDOMEN'
  | 'PROSTATE'
  | 'KNEE'
  | 'ANKLE'
  | 'FOOT';

interface BundledVolumeMeta {
  id: string;
  url?: string;
  name: string;
  sourceLabel: string;
  generator?: () => VolumeData;
}

const BUNDLED_VOLUMES: Record<BundledAnatomyKey, BundledVolumeMeta> = {
  BRAIN: {
    id: 'magnetica-real-brain-chris-v1',
    url: './volumes/real_brain_t1_t2.bin.gz',
    name: 'Cerebro Humano Real 3D (RM T1 + T2, 1 mm)',
    sourceLabel:
      'RM cerebral humana real anonimizada (Chris Rorden, McCausland Center — CC BY-NC 4.0, ~1.0 mm RAS)',
  },
  CSPINE: {
    id: 'magnetica-real-cspine-full-v2',
    url: './volumes/real_cspine_t1_t2.bin.gz',
    name: 'Columna Cervical Completa Real 3D (Cuello + C1–T2 + Grasa post.)',
    sourceLabel:
      'RM cervical humana real FOV completo T1+T2 co-registrada (Spinal Cord Toolbox sct_example_data — MIT/CC, RAS)',
  },
  LSPINE: {
    id: 'magnetica-real-lspine-full-v1',
    url: './volumes/real_lspine.bin.gz',
    name: 'Columna Lumbar / Dorsal Baja Real 3D (T11–S1 + Grasa post.)',
    sourceLabel:
      'Anatomía humana real segmentada TotalSegmentator s1749 (Wasserthal et al. — CC BY 4.0, RAS)',
  },
  SHOULDER: {
    id: 'magnetica-real-shoulder-v1',
    url: './volumes/real_shoulder.bin.gz',
    name: 'Hombro Humano Real 3D (Húmero, Escápula, Clavícula, Manguito)',
    sourceLabel:
      'Anatomía humana real segmentada TotalSegmentator s1749 (Wasserthal et al. — CC BY 4.0, RAS)',
  },
  ELBOW: {
    id: 'magnetica-msk-elbow-v1',
    name: 'Codo Anatómico 3D (Modelo Volumétrico Segmentado)',
    sourceLabel: 'Modelo anatómico volumétrico 3D de Codo (1.0 mm RAS)',
    generator: generateElbowVolume,
  },
  WRIST: {
    id: 'magnetica-msk-wrist-v1',
    name: 'Muñeca Anatómica 3D (Modelo Volumétrico Segmentado)',
    sourceLabel: 'Modelo anatómico volumétrico 3D de Muñeca (0.85 mm RAS)',
    generator: generateWristVolume,
  },
  HAND: {
    id: 'magnetica-msk-hand-v1',
    name: 'Mano Anatómica 3D (Modelo Volumétrico Segmentado)',
    sourceLabel: 'Modelo anatómico volumétrico 3D de Mano (1.0 mm RAS)',
    generator: generateHandVolume,
  },
  ABDOMEN: {
    id: 'magnetica-real-abdomen-v1',
    url: './volumes/real_abdomen.bin.gz',
    name: 'Abdomen Completo Real 3D (Hígado, Bazo, Riñones, Vesícula, Aorta)',
    sourceLabel:
      'Anatomía abdominal humana real segmentada TotalSegmentator s1749 (Wasserthal et al. — CC BY 4.0, RAS)',
  },
  PROSTATE: {
    id: 'magnetica-real-pelvis-full-v2',
    url: './volumes/real_pelvis_t2.bin.gz',
    name: 'Pelvis Completa + Próstata Real 3D (Sacro, Caderas, Vejiga, Próstata)',
    sourceLabel:
      'Pelvis humana completa real TotalSegmentator s1749 con próstata zonal (CC BY 4.0, RAS)',
  },
  KNEE: {
    id: 'magnetica-msk-knee-v1',
    name: 'Rodilla Anatómica 3D (Meniscos, LCA/LCP, Rótula, Cartílago)',
    sourceLabel: 'Modelo anatómico volumétrico 3D de Rodilla (1.05 mm RAS)',
    generator: generateKneeVolume,
  },
  ANKLE: {
    id: 'magnetica-msk-ankle-v1',
    name: 'Tobillo Anatómico 3D (Maléolos, Astrágalo, Calcáneo, Aquiles)',
    sourceLabel: 'Modelo anatómico volumétrico 3D de Tobillo (1.0 mm RAS)',
    generator: generateAnkleVolume,
  },
  FOOT: {
    id: 'magnetica-msk-foot-v1',
    name: 'Pie Completo Anatómico 3D (Tarso, Metatarsianos, Falanges)',
    sourceLabel: 'Modelo anatómico volumétrico 3D de Pie Completo (1.0 mm RAS)',
    generator: generateFootVolume,
  },
};

const volumeCache = new Map<BundledAnatomyKey, VolumeData>();

/**
 * Loads and caches any bundled 3D anatomical volume (MBV1 dual-contrast MRI, MBV2 labeled human anatomy,
 * or procedural high-detail MSK 3D volumes).
 */
export async function loadBundledAnatomyVolume(key: BundledAnatomyKey): Promise<VolumeData> {
  const cached = volumeCache.get(key);
  if (cached) return cached;

  const meta = BUNDLED_VOLUMES[key];
  if (meta.generator) {
    const vol = meta.generator();
    volumeCache.set(key, vol);
    return vol;
  }

  const res = await fetch(meta.url!);
  if (!res.ok) {
    throw new Error(`No se pudo cargar el volumen ${meta.name} (HTTP ${res.status})`);
  }

  const rawBuf = await res.arrayBuffer();
  let buffer: ArrayBuffer;
  const magicBytes = new Uint8Array(rawBuf, 0, 2);
  if (magicBytes[0] === 0x1f && magicBytes[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('DecompressionStream no disponible en este navegador.');
    }
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([rawBuf]).stream().pipeThrough(ds);
    buffer = await new Response(stream).arrayBuffer();
  } else {
    buffer = rawBuf;
  }

  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );

  const nx = view.getUint16(4, true);
  const ny = view.getUint16(6, true);
  const nz = view.getUint16(8, true);
  const dx = view.getFloat32(10, true);
  const dy = view.getFloat32(14, true);
  const dz = view.getFloat32(18, true);
  const count = nx * ny * nz;

  let volume: VolumeData;

  if (magic === 'MBV1') {
    const t1Real = new Uint8Array(buffer, 22, count);
    const t2Real = new Uint8Array(buffer, 22 + count, count);
    volume = {
      id: meta.id,
      name: meta.name,
      sourceLabel: meta.sourceLabel,
      isPhantom: false,
      isSegmented: true,
      dims: [nx, ny, nz],
      spacingMm: [dx, dy, dz],
      originMm: [-((nx - 1) * dx) / 2, -((ny - 1) * dy) / 2, -((nz - 1) * dz) / 2],
      t1Real,
      t2Real,
    };
  } else if (magic === 'MBV2') {
    const tissueIds = new Uint8Array(buffer, 22, count);
    const texU8 = new Uint8Array(buffer, 22 + count, count);
    const textureMod = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      textureMod[i] = 0.75 + (texU8[i] / 255) * 0.5;
    }
    volume = {
      id: meta.id,
      name: meta.name,
      sourceLabel: meta.sourceLabel,
      isPhantom: false,
      isSegmented: true,
      dims: [nx, ny, nz],
      spacingMm: [dx, dy, dz],
      originMm: [-((nx - 1) * dx) / 2, -((ny - 1) * dy) / 2, -((nz - 1) * dz) / 2],
      tissueIds,
      textureMod,
    };
  } else {
    throw new Error(`Formato de volumen no reconocido: ${magic}`);
  }

  volumeCache.set(key, volume);
  return volume;
}

export async function loadRealBrainVolume(): Promise<VolumeData> {
  return loadBundledAnatomyVolume('BRAIN');
}
