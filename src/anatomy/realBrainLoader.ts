import type { VolumeData } from '../types/mri';

/**
 * Loads the bundled real anonymized human brain 3D MRI volume (co-registered T1w + T2w,
 * 128 x 168 x 128 @ ~1.3 mm isotropic, pure RAS coordinates in mm).
 * Source: chris_t1.nii.gz & chris_t2.nii.gz (niivue-demo-images), acquired by Chris Rorden
 * at the McCausland Center for Brain Imaging — License: CC BY-NC 4.0 (educational use).
 */
export async function loadRealBrainVolume(): Promise<VolumeData> {
  const res = await fetch('./volumes/real_brain_t1_t2.bin.gz');
  if (!res.ok) {
    throw new Error(`No se pudo cargar el volumen cerebral real (HTTP ${res.status})`);
  }

  let buffer: ArrayBuffer;
  const rawBuf = await res.arrayBuffer();
  const magicBytes = new Uint8Array(rawBuf, 0, 2);
  // Check gzip magic header (0x1f 0x8b); servers/proxies may already auto-decompress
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
  const magic =
    String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== 'MBV1') {
    throw new Error('Formato de volumen cerebral no reconocido.');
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

  return {
    id: 'magnetica-real-brain-chris-v1',
    name: 'Cerebro Humano Real 3D (RM T1 + T2 co-registrada)',
    sourceLabel:
      'RM cerebral humana real anonimizada (Chris Rorden, McCausland Center — CC BY-NC 4.0, 1.3 mm RAS)',
    isPhantom: false,
    isSegmented: true,
    dims: [nx, ny, nz],
    spacingMm: [dx, dy, dz],
    originMm: [-((nx - 1) * dx) / 2, -((ny - 1) * dy) / 2, -((nz - 1) * dz) / 2],
    t1Real,
    t2Real,
  };
}
