import type {
  AcquiredSeries,
  PathologyCase,
  PatientRecord,
  ScannerConfig,
  VolumeData,
} from '../types/mri';
import { formatDuration } from '../physics/mriPhysics';

function renderSliceToDataUrl(series: AcquiredSeries): string {
  const sl = series.slices[Math.floor(series.slices.length / 2)];
  if (!sl) return '';
  const c = document.createElement('canvas');
  c.width = sl.width;
  c.height = sl.height;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(sl.width, sl.height);
  const minW = series.defaultWindowLevel - series.defaultWindowWidth / 2;
  const invW = 255 / Math.max(1, series.defaultWindowWidth);
  for (let i = 0; i < sl.data.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round((sl.data[i] - minW) * invW)));
    const p = i * 4;
    img.data[p] = v;
    img.data[p + 1] = v;
    img.data[p + 2] = v;
    img.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Exports a clean, printable HTML study summary report containing fictitious patient metadata,
 * technical parameter table, educational safety/SNR metrics, and preview thumbnails of every acquired series.
 */
export function exportStudyReportHtml(
  patient: PatientRecord,
  scanner: ScannerConfig,
  volume: VolumeData,
  acquiredSeries: AcquiredSeries[],
  activePathology: PathologyCase | null
): void {
  const totalSec = acquiredSeries.reduce((acc, s) => acc + s.metricsSnapshot.scanTimeSec, 0);
  const maxSar = acquiredSeries.reduce((acc, s) => Math.max(acc, s.metricsSnapshot.sarWkg), 0);

  const rowsHtml = acquiredSeries
    .map((s, idx) => {
      const st = s.paramsSnapshot.stacks[s.paramsSnapshot.activeStackIndex] ?? s.paramsSnapshot.stacks[0];
      const m = s.metricsSnapshot;
      return `<tr>
        <td>S${idx + 1}</td>
        <td><strong>${esc(s.sequenceName)}</strong><br><small>${esc(s.sequenceType)}</small></td>
        <td>${esc(st.orientation)} · ${s.slices.length}c (${st.sliceThickness}/${st.gap} mm)</td>
        <td>TR ${s.paramsSnapshot.tr} / TE ${s.paramsSnapshot.te}${s.paramsSnapshot.ti > 0 ? ` / TI ${s.paramsSnapshot.ti}` : ''} ms</td>
        <td>${st.fovRead}×${st.fovPhase} mm<br><small>${m.voxelReadMm}×${m.voxelPhaseMm}×${m.voxelSliceMm} mm</small></td>
        <td>${s.paramsSnapshot.matrixFreq}×${m.effectivePhaseMatrix} · NSA ${s.paramsSnapshot.nsa}</td>
        <td>${m.relativeSnr.toFixed(1)}</td>
        <td>${m.sarWkg.toFixed(2)} W/kg</td>
        <td>${formatDuration(m.scanTimeSec)}</td>
      </tr>`;
    })
    .join('');

  const cardsHtml = acquiredSeries
    .map((s, idx) => {
      const url = renderSliceToDataUrl(s);
      const st = s.paramsSnapshot.stacks[s.paramsSnapshot.activeStackIndex] ?? s.paramsSnapshot.stacks[0];
      return `<div class="thumb-card">
        <img src="${url}" alt="${esc(s.sequenceName)}" />
        <div class="thumb-meta">
          <div class="thumb-title">S${idx + 1}: ${esc(s.sequenceName)}</div>
          <div>${s.scannerSnapshot.fieldStrength.toFixed(1)}T · TR ${s.paramsSnapshot.tr} / TE ${s.paramsSnapshot.te} ms · ${st.fovRead}×${st.fovPhase} mm</div>
          <div>SNR ${s.metricsSnapshot.relativeSnr} · Vóxel ${s.metricsSnapshot.voxelReadMm}×${s.metricsSnapshot.voxelPhaseMm}×${s.metricsSnapshot.voxelSliceMm} mm · ${formatDuration(s.metricsSnapshot.scanTimeSec)}</div>
        </div>
      </div>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Informe Educativo RM — ${esc(patient.studyDescription)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 24px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0076ce; padding-bottom: 12px; margin-bottom: 16px; }
    .brand { font-size: 20px; font-weight: 800; color: #0076ce; letter-spacing: 0.05em; }
    .disclaimer { background: #fef3c7; border-left: 4px solid #d97706; padding: 8px 12px; font-size: 12px; margin-bottom: 16px; }
    .grid-meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 18px; font-size: 12.5px; }
    .path-box { background: #fff1f2; border: 1px solid #fda4af; border-left: 4px solid #e11d48; border-radius: 6px; padding: 10px 12px; margin-bottom: 18px; font-size: 12.5px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 22px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #0f172a; color: #ffffff; }
    tr:nth-child(even) { background: #f8fafc; }
    .gallery { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .thumb-card { border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; background: #0b0e13; color: #f1f5f9; break-inside: avoid; }
    .thumb-card img { width: 100%; aspect-ratio: 1; object-fit: contain; display: block; background: #000; }
    .thumb-meta { padding: 8px; font-size: 10.5px; color: #cbd5e1; }
    .thumb-title { font-weight: 700; color: #38bdf8; margin-bottom: 2px; font-size: 11.5px; }
    @media print { .no-print { display: none; } body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">MAGNETICA · MR Workspace (Simulación)</div>
      <div style="font-size:13px; color:#475569;">Informe Técnico-Educativo de Estudio Simulado</div>
    </div>
    <div style="text-align:right; font-size:12px;">
      <div><strong>Fecha:</strong> ${new Date().toLocaleString('es-AR')}</div>
      <button class="no-print" onclick="window.print()" style="margin-top:6px; padding:5px 12px; background:#0076ce; color:#fff; border:none; border-radius:4px; cursor:pointer; font-weight:600;">Imprimir / Guardar PDF</button>
    </div>
  </div>

  <div class="disclaimer">
    <strong>AVISO EDUCATIVO:</strong> Este documento corresponde exclusivamente a una simulación docente generada por MAGNETICA. Los valores de SAR, PNS, SNR y las imágenes NO tienen validez clínica ni diagnóstica.
  </div>

  <div class="grid-meta">
    <div><strong>Paciente ficticio:</strong> ${esc(patient.name)} (${patient.age}a)<br><strong>ID:</strong> ${esc(patient.patientId)} · <strong>Posición:</strong> ${patient.position}</div>
    <div><strong>Estudio:</strong> ${esc(patient.studyDescription)}<br><strong>Volumen:</strong> ${esc(volume.name)}</div>
    <div><strong>Equipo:</strong> ${scanner.fieldStrength.toFixed(1)} T · ${esc(scanner.coil)}<br><strong>Series:</strong> ${acquiredSeries.length} · <strong>Tiempo Total:</strong> ${formatDuration(totalSec)} · <strong>SAR Máx:</strong> ${maxSar.toFixed(2)} W/kg</div>
  </div>

  ${
    activePathology
      ? `<div class="path-box"><strong>Caso Patológico Educativo Activo:</strong> ${esc(activePathology.title)}<br>${esc(activePathology.clinicalHint)} <em>(Secuencias sugeridas: ${esc(activePathology.recommendedSequences)})</em></div>`
      : ''
  }

  <h3 style="margin:0 0 8px 0;">Resumen de Secuencias Adquiridas</h3>
  <table>
    <thead>
      <tr><th>#</th><th>Secuencia</th><th>Plano / Cortes</th><th>TR / TE / TI</th><th>FOV / Vóxel</th><th>Matriz / NSA</th><th>SNR Rel.</th><th>SAR Est.</th><th>Duración</th></tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>

  <h3 style="margin:0 0 10px 0;">Galería de Cortes Centrales Adquiridos</h3>
  <div class="gallery">${cardsHtml}</div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `MAGNETICA_Informe_${patient.anatomyRegion.replace(/\s+/g, '_')}_${Date.now()}.html`;
  a.click();
  URL.revokeObjectURL(url);
}
