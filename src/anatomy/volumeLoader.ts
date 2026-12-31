import type { VolumeData } from '../types/mri';

/**
 * Local offline NIfTI-1 (.nii, .nii.gz) and basic uncompressed DICOM (.dcm) volume importer.
 * All data remains strictly local in the user's browser memory.
 */
export async function importLocalVolume(files: FileList | File[]): Promise<VolumeData> {
  const fileArray = Array.from(files);
  if (fileArray.length === 0) {
    throw new Error('No se seleccionó ningún archivo.');
  }

  const first = fileArray[0];
  const lower = first.name.toLowerCase();

  if (lower.endsWith('.nii') || lower.endsWith('.nii.gz')) {
    return parseNiftiFile(first);
  }
  if (lower.endsWith('.dcm') || fileArray.length > 1) {
    return parseDicomSeries(fileArray);
  }

  throw new Error('Formato no soportado. Utilice archivos NIfTI (.nii, .nii.gz) o series DICOM (.dcm).');
}

async function gunzipBuffer(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('El navegador no soporta descompresión gzip nativa (DecompressionStream).');
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([buffer]).stream().pipeThrough(ds);
  return await new Response(stream).arrayBuffer();
}

async function parseNiftiFile(file: File): Promise<VolumeData> {
  let buffer = await file.arrayBuffer();
  if (file.name.toLowerCase().endsWith('.gz')) {
    buffer = await gunzipBuffer(buffer);
  }

  if (buffer.byteLength < 352) {
    throw new Error('Archivo NIfTI inválido: tamaño menor al encabezado mínimo (352 bytes).');
  }

  const view = new DataView(buffer);
  const sizeofHdrLE = view.getInt32(0, true);
  const sizeofHdrBE = view.getInt32(0, false);
  const littleEndian = sizeofHdrLE === 348 ? true : sizeofHdrBE === 348 ? false : true;
  if (sizeofHdrLE !== 348 && sizeofHdrBE !== 348) {
    throw new Error('Encabezado NIfTI-1 no reconocido (sizeof_hdr != 348).');
  }

  const nx = Math.max(1, view.getInt16(42, littleEndian));
  const ny = Math.max(1, view.getInt16(44, littleEndian));
  const nz = Math.max(1, view.getInt16(46, littleEndian));
  const datatype = view.getInt16(70, littleEndian);
  const dx = Math.abs(view.getFloat32(80, littleEndian)) || 1.0;
  const dy = Math.abs(view.getFloat32(84, littleEndian)) || 1.0;
  const dz = Math.abs(view.getFloat32(88, littleEndian)) || 1.0;
  const voxOffset = Math.max(352, Math.floor(view.getFloat32(108, littleEndian)));

  const total = nx * ny * nz;
  const raw = new Float32Array(total);
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let i = 0; i < total; i++) {
    let v = 0;
    const bytePos = voxOffset;
    switch (datatype) {
      case 2: // UINT8
        v = view.getUint8(bytePos + i);
        break;
      case 4: // INT16
        v = view.getInt16(bytePos + i * 2, littleEndian);
        break;
      case 8: // INT32
        v = view.getInt32(bytePos + i * 4, littleEndian);
        break;
      case 16: // FLOAT32
        v = view.getFloat32(bytePos + i * 4, littleEndian);
        break;
      case 64: // FLOAT64
        v = view.getFloat64(bytePos + i * 8, littleEndian);
        break;
      case 512: // UINT16
        v = view.getUint16(bytePos + i * 2, littleEndian);
        break;
      default:
        throw new Error(`Tipo de dato NIfTI no soportado (código ${datatype}).`);
    }
    if (!Number.isFinite(v)) v = 0;
    raw[i] = v;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  const range = maxVal - minVal || 1;
  for (let i = 0; i < total; i++) {
    raw[i] = (raw[i] - minVal) / range;
  }

  return {
    id: `nifti-${Date.now()}`,
    name: file.name,
    sourceLabel: `Volumen local NIfTI importado (${nx}×${ny}×${nz}, ${dx.toFixed(2)}×${dy.toFixed(2)}×${dz.toFixed(2)} mm)`,
    isPhantom: false,
    isSegmented: false,
    dims: [nx, ny, nz],
    spacingMm: [dx, dy, dz],
    originMm: [-((nx - 1) * dx) / 2, -((ny - 1) * dy) / 2, -((nz - 1) * dz) / 2],
    scalarData: raw,
  };
}

interface ParsedDicomSlice {
  rows: number;
  cols: number;
  pixelSpacing: [number, number];
  sliceThickness: number;
  sliceLocation: number;
  pixels: Float32Array;
}

function parseSingleDicom(buffer: ArrayBuffer, fallbackIndex: number): ParsedDicomSlice {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  let offset = 0;
  if (bytes.length > 132 && String.fromCharCode(bytes[128], bytes[129], bytes[130], bytes[131]) === 'DICM') {
    offset = 132;
  }

  let rows = 0;
  let cols = 0;
  let bitsAllocated = 16;
  let pixelRepresentation = 0;
  let sliceThickness = 3.0;
  let sliceLocation = fallbackIndex * 3.0;
  let pixelSpacing: [number, number] = [1.0, 1.0];
  let pixelDataOffset = -1;
  let pixelDataLength = 0;

  const decoder = new TextDecoder('ascii');
  const explicitVRs = new Set(['OB', 'OW', 'OF', 'SQ', 'UT', 'UN']);

  while (offset + 8 <= bytes.length) {
    const group = view.getUint16(offset, true);
    const element = view.getUint16(offset + 2, true);
    offset += 4;

    const vrCandidate = String.fromCharCode(bytes[offset], bytes[offset + 1]);
    const isExplicit = /^[A-Z]{2}$/.test(vrCandidate);
    let length = 0;
    if (isExplicit) {
      offset += 2;
      if (explicitVRs.has(vrCandidate)) {
        offset += 2;
        length = view.getUint32(offset, true);
        offset += 4;
      } else {
        length = view.getUint16(offset, true);
        offset += 2;
      }
    } else {
      length = view.getUint32(offset, true);
      offset += 4;
    }

    if (length === 0xffffffff || offset + length > bytes.length) {
      if (group === 0x7fe0 && element === 0x0010) {
        pixelDataOffset = offset;
        pixelDataLength = bytes.length - offset;
      }
      break;
    }

    if (group === 0x0028 && element === 0x0010) rows = view.getUint16(offset, true);
    else if (group === 0x0028 && element === 0x0011) cols = view.getUint16(offset, true);
    else if (group === 0x0028 && element === 0x0100) bitsAllocated = view.getUint16(offset, true);
    else if (group === 0x0028 && element === 0x0103) pixelRepresentation = view.getUint16(offset, true);
    else if (group === 0x0018 && element === 0x0050) {
      const s = decoder.decode(bytes.subarray(offset, offset + length)).trim();
      const parsed = parseFloat(s);
      if (Number.isFinite(parsed) && parsed > 0) sliceThickness = parsed;
    } else if (group === 0x0020 && element === 0x1041) {
      const s = decoder.decode(bytes.subarray(offset, offset + length)).trim();
      const parsed = parseFloat(s);
      if (Number.isFinite(parsed)) sliceLocation = parsed;
    } else if (group === 0x0028 && element === 0x0030) {
      const s = decoder.decode(bytes.subarray(offset, offset + length)).trim();
      const parts = s.split('\\').map(Number);
      if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        pixelSpacing = [parts[1], parts[0]];
      }
    } else if (group === 0x7fe0 && element === 0x0010) {
      pixelDataOffset = offset;
      pixelDataLength = length;
      break;
    }

    offset += length;
  }

  if (rows <= 0 || cols <= 0 || pixelDataOffset < 0) {
    throw new Error('No se pudo leer PixelData sin compresión del archivo DICOM.');
  }

  const count = rows * cols;
  const pixels = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    if (bitsAllocated === 8 && pixelDataOffset + i < bytes.length) {
      pixels[i] = bytes[pixelDataOffset + i];
    } else if (pixelDataOffset + i * 2 + 1 < pixelDataOffset + pixelDataLength) {
      pixels[i] =
        pixelRepresentation === 1
          ? view.getInt16(pixelDataOffset + i * 2, true)
          : view.getUint16(pixelDataOffset + i * 2, true);
    }
  }

  return { rows, cols, pixelSpacing, sliceThickness, sliceLocation, pixels };
}

async function parseDicomSeries(files: File[]): Promise<VolumeData> {
  const parsed: ParsedDicomSlice[] = [];
  for (let i = 0; i < files.length; i++) {
    const buf = await files[i].arrayBuffer();
    parsed.push(parseSingleDicom(buf, i));
  }
  parsed.sort((a, b) => a.sliceLocation - b.sliceLocation);

  const nx = parsed[0].cols;
  const ny = parsed[0].rows;
  const nz = parsed.length;
  const [dx, dy] = parsed[0].pixelSpacing;
  const dz =
    nz > 1
      ? Math.max(0.5, Math.abs(parsed[1].sliceLocation - parsed[0].sliceLocation) || parsed[0].sliceThickness)
      : parsed[0].sliceThickness;

  const scalarData = new Float32Array(nx * ny * nz);
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let k = 0; k < nz; k++) {
    const sl = parsed[k];
    const base = k * nx * ny;
    for (let i = 0; i < nx * ny && i < sl.pixels.length; i++) {
      const v = sl.pixels[i];
      scalarData[base + i] = v;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
  }

  const range = maxVal - minVal || 1;
  for (let i = 0; i < scalarData.length; i++) {
    scalarData[i] = (scalarData[i] - minVal) / range;
  }

  return {
    id: `dicom-${Date.now()}`,
    name: `Serie DICOM (${nz} cortes)`,
    sourceLabel: `Serie local DICOM importada (${nx}×${ny}×${nz}, ${dx.toFixed(2)}×${dy.toFixed(2)}×${dz.toFixed(2)} mm)`,
    isPhantom: false,
    isSegmented: false,
    dims: [nx, ny, nz],
    spacingMm: [dx, dy, dz],
    originMm: [-((nx - 1) * dx) / 2, -((ny - 1) * dy) / 2, -((nz - 1) * dz) / 2],
    scalarData,
  };
}
