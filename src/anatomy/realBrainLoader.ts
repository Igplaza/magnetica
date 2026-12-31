import type { VolumeData } from '../types/mri';

export type BundledAnatomyKey = 'BRAIN' | 'CSPINE' | 'TSPINE' | 'PROSTATE';

interface BundledVolumeMeta {
  id: string;
  url: string;
  name: string;
  sourceLabel: string;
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
    id: 'magnetica-real-cspine-pam50-v1',
    url: './volumes/real_cspine_t1_t2.bin.gz',
    name: 'Columna Cervical Real 3D (C1–T2, T1 + T2)',
    sourceLabel:
      'Atlas humano real PAM50 co-registrado T1+T2 (Spinal Cord Toolbox, De Leener et al. — CC BY-SA 4.0, RAS)',
  },
  TSPINE: {
    id: 'magnetica-real-tspine-pam50-v1',
    url: './volumes/real_tspine_t1_t2.bin.gz',
    name: 'Columna Dorsal Real 3D (T1–T12, T1 + T2)',
    sourceLabel:
      'Atlas humano real PAM50 co-registrado T1+T2 (Spinal Cord Toolbox, De Leener et al. — CC BY-SA 4.0, RAS)',
  },
  PROSTATE: {
    id: 'magnetica-real-pelvis-prostate-v1',
    url: './volumes/real_pelvis_prostate.bin.gz',
    name: 'Pelvis / Próstata Real 3D (RM T2 TSE)',
    sourceLabel:
      'RM pélvica/prostática humana real anonimizada (TCIA PROSTATEx / MONAI — CC BY 3.0, RAS)',
  },
};

const volumeCache = new Map<BundledAnatomyKey, VolumeData>();

/**
 * Loads and caches any bundled real anonymized human 3D MRI volume (MBV1 gzipped binary).
 */
export async function loadBundledAnatomyVolume(key: BundledAnatomyKey): Promise<VolumeData> {
  const cached = volumeCache.get(key);
  if (cached) return cached;

  const meta = BUNDLED_VOLUMES[key];
  const res = await fetch(meta.url);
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
  if (magic !== 'MBV1') {
    throw new Error('Formato de volumen MBV1 no reconocido.');
  }

  const nx = view.getUint16(4, true);
  const ny = view.getUint16(6, true);
  const nz = view.getUint16(8, true);
  const dx = view.getFloat32(10, true);
  const dy = view.getFloat32(14, true);
  const dz = view.getFloat32(18, true);

  const count = nx * ny * nz;
  const t1Real = new Uint8Array(buffer, 22, count);
  const t2Real = new Uint8Array(buffer, 22 + count, count);

  const volume: VolumeData = {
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

  volumeCache.set(key, volume);
  return volume;
}

export async function loadRealBrainVolume(): Promise<VolumeData> {
  return loadBundledAnatomyVolume('BRAIN');
}
