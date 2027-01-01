import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Contrast,
  Download,
  Layers,
  RotateCcw,
  Save,
} from 'lucide-react';
import type {
  AcquiredSeries,
  AcquiredSlice,
  FieldStrength,
  PatientRecord,
  ScannerConfig,
  SequenceType,
  Vec3,
  VolumeData,
} from '../types/mri';
import {
  applyPatientPositionToRAS,
  getStackBasis,
  rotateEulerRAS,
  sampleVolumeTrilinear,
  vecAdd,
  vecDot,
  vecNorm,
  vecScale,
  vecSub,
} from '../geometry/mprEngine';
import { buildTissueSignalLUT, computeDynamicMetrics } from '../physics/mriPhysics';
import { createDefaultSequenceParams, createStack } from '../protocols/defaultProtocols';

type ProjectionMode = 'MPR' | 'MIP' | 'MINIP' | 'AVG';
type PlaneKey = 'AXIAL' | 'SAGITTAL' | 'CORONAL';

interface VolumeViewProps {
  volume: VolumeData;
  acquiredSeries: AcquiredSeries[];
  patient: PatientRecord;
  scanner: ScannerConfig;
  onSaveReformattedSeries: (series: AcquiredSeries) => void;
  onGoToConsole: () => void;
}

const PLANE_META: Record<
  PlaneKey,
  { title: string; color: string; hColor: string; vColor: string; hAxisLabel: string; vAxisLabel: string }
> = {
  AXIAL: {
    title: 'AXIAL OBLICUO',
    color: '#00a8e8',
    hColor: '#10b981', // Coronal intersection line
    vColor: '#ffc600', // Sagittal intersection line
    hAxisLabel: 'COR',
    vAxisLabel: 'SAG',
  },
  SAGITTAL: {
    title: 'SAGITAL OBLICUO',
    color: '#ffc600',
    hColor: '#00a8e8', // Axial intersection line
    vColor: '#10b981', // Coronal intersection line
    hAxisLabel: 'AX',
    vAxisLabel: 'COR',
  },
  CORONAL: {
    title: 'CORONAL OBLICUO',
    color: '#10b981',
    hColor: '#00a8e8', // Axial intersection line
    vColor: '#ffc600', // Sagittal intersection line
    hAxisLabel: 'AX',
    vAxisLabel: 'SAG',
  },
};

const CONTRAST_PRESETS: { id: string; label: string; type: SequenceType; phase?: 'ARTERIAL' | 'PORTAL_VENOUS'; dixon?: 'OUT_PHASE' | 'WATER' }[] = [
  { id: 'T1_SE', label: 'T1 Spin Echo', type: 'T1_SE' },
  { id: 'T2_TSE', label: 'T2 Turbo Spin Echo', type: 'T2_TSE' },
  { id: 'STIR', label: 'STIR (Supresión Grasa)', type: 'STIR' },
  { id: 'PD_FS', label: 'PD FatSat (MSK)', type: 'PD_FS' },
  { id: 'FLAIR', label: 'T2 FLAIR', type: 'FLAIR' },
  { id: 'THRIVE_ART', label: 'THRIVE / LAVA Arterial (+Gd)', type: 'THRIVE_LAVA', phase: 'ARTERIAL' },
  { id: 'DIXON_OUT', label: 'mDIXON Out-of-Phase', type: 'DIXON', dixon: 'OUT_PHASE' },
  { id: 'TOF_MRA', label: '3D TOF Angio-RM (MIP)', type: 'TOF_MRA' },
];

/**
 * Samples an AcquiredSeries at any 3D RAS coordinate via trilinear interpolation across its acquired slices.
 */
function sampleAcquiredSeriesAt(series: AcquiredSeries, p: Vec3): number {
  if (series.slices.length === 0) return 0;
  const stack =
    series.paramsSnapshot.stacks[series.paramsSnapshot.activeStackIndex] ??
    series.paramsSnapshot.stacks[0];
  const { u, v, n } = getStackBasis(stack);
  const first = series.slices[0];
  const last = series.slices[series.slices.length - 1];
  const step = Math.max(0.5, stack.sliceThickness + stack.gap);

  // Project point onto stack normal relative to first slice
  const rel0 = vecSub(p, first.centerMm);
  const normalDir =
    series.slices.length > 1
      ? vecNorm(vecSub(last.centerMm, first.centerMm))
      : n;
  const sFloat = vecDot(rel0, normalDir) / step;
  if (sFloat < -0.5 || sFloat > series.slices.length - 0.5) return 0;

  const s0 = Math.max(0, Math.min(series.slices.length - 1, Math.floor(sFloat)));
  const s1 = Math.max(0, Math.min(series.slices.length - 1, s0 + 1));
  const ts = Math.max(0, Math.min(1, sFloat - s0));

  const sampleOneSlice = (sl: AcquiredSlice): number => {
    const rel = vecSub(p, sl.centerMm);
    const uMm = vecDot(rel, u);
    const vMm = vecDot(rel, v);
    const fx = (uMm / stack.fovRead + 0.5) * (sl.width - 1);
    const fy = (vMm / stack.fovPhase + 0.5) * (sl.height - 1);
    if (fx < 0 || fy < 0 || fx >= sl.width - 1 || fy >= sl.height - 1) return 0;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const i00 = y0 * sl.width + x0;
    const v00 = sl.data[i00];
    const v10 = sl.data[i00 + 1];
    const v01 = sl.data[i00 + sl.width];
    const v11 = sl.data[i00 + sl.width + 1];
    return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
  };

  if (s0 === s1) return sampleOneSlice(series.slices[s0]);
  return sampleOneSlice(series.slices[s0]) * (1 - ts) + sampleOneSlice(series.slices[s1]) * ts;
}

/**
 * Reconstructs a 2D oblique MPR / MIP / MinIP / AVG slab slice from either the 3D anatomy VolumeData
 * or a multi-slice AcquiredSeries.
 */
function reconstructVolumeViewSlice(
  source: { kind: 'VOLUME'; volume: VolumeData; lut: Float32Array; position: PatientRecord['position']; isoMm: number } | { kind: 'SERIES'; series: AcquiredSeries },
  centerMm: Vec3,
  right: Vec3,
  down: Vec3,
  normal: Vec3,
  fovMm: number,
  dim: number,
  mode: ProjectionMode,
  slabThicknessMm: number
): Float32Array {
  const out = new Float32Array(dim * dim);
  const useSlab = mode !== 'MPR' && slabThicknessMm > 1.5;
  const numSteps = useSlab ? Math.max(3, Math.min(13, Math.round(slabThicknessMm / 3.0) + 1)) : 1;
  const halfSlab = useSlab ? slabThicknessMm / 2 : 0;

  const sampleAt = (pt: Vec3): number => {
    if (source.kind === 'VOLUME') {
      const pPos = applyPatientPositionToRAS(pt, source.position, source.isoMm);
      return sampleVolumeTrilinear(source.volume, pPos, source.lut);
    }
    return sampleAcquiredSeriesAt(source.series, pt);
  };

  const stepMm = fovMm / dim;
  const halfIdx = (dim - 1) / 2;

  for (let y = 0; y < dim; y++) {
    const dyMm = (y - halfIdx) * stepMm;
    const baseY_x = centerMm.x + down.x * dyMm;
    const baseY_y = centerMm.y + down.y * dyMm;
    const baseY_z = centerMm.z + down.z * dyMm;

    for (let x = 0; x < dim; x++) {
      const dxMm = (x - halfIdx) * stepMm;
      const px = baseY_x + right.x * dxMm;
      const py = baseY_y + right.y * dxMm;
      const pz = baseY_z + right.z * dxMm;

      if (numSteps === 1) {
        out[y * dim + x] = sampleAt({ x: px, y: py, z: pz });
      } else if (mode === 'MIP') {
        let best = 0;
        for (let s = 0; s < numSteps; s++) {
          const off = -halfSlab + (s / (numSteps - 1)) * slabThicknessMm;
          const v = sampleAt({
            x: px + normal.x * off,
            y: py + normal.y * off,
            z: pz + normal.z * off,
          });
          if (v > best) best = v;
        }
        out[y * dim + x] = best;
      } else if (mode === 'MINIP') {
        let best = 1e9;
        let hasSignal = false;
        for (let s = 0; s < numSteps; s++) {
          const off = -halfSlab + (s / (numSteps - 1)) * slabThicknessMm;
          const v = sampleAt({
            x: px + normal.x * off,
            y: py + normal.y * off,
            z: pz + normal.z * off,
          });
          if (v > 8) hasSignal = true;
          if (v < best) best = v;
        }
        out[y * dim + x] = hasSignal ? best : 0;
      } else {
        let sum = 0;
        for (let s = 0; s < numSteps; s++) {
          const off = -halfSlab + (s / (numSteps - 1)) * slabThicknessMm;
          sum += sampleAt({
            x: px + normal.x * off,
            y: py + normal.y * off,
            z: pz + normal.z * off,
          });
        }
        out[y * dim + x] = sum / numSteps;
      }
    }
  }
  return out;
}

export const VolumeView: React.FC<VolumeViewProps> = ({
  volume,
  acquiredSeries,
  patient,
  scanner,
  onSaveReformattedSeries,
  onGoToConsole,
}) => {
  const [sourceId, setSourceId] = useState<string>('ACTIVE_VOLUME');
  const [contrastPresetId, setContrastPresetId] = useState<string>('T2_TSE');
  const [projMode, setProjMode] = useState<ProjectionMode>('MPR');
  const [slabMm, setSlabMm] = useState<number>(8);
  const [centerMm, setCenterMm] = useState<Vec3>({ x: 0, y: 0, z: 0 });
  const [rot, setRot] = useState<{ rx: number; ry: number; rz: number }>({ rx: 0, ry: 0, rz: 0 });
  const [wl, setWl] = useState<{ width: number; level: number }>({ width: 760, level: 360 });
  const [invert, setInvert] = useState<boolean>(false);
  const [showCrosshairs, setShowCrosshairs] = useState<boolean>(true);
  const [cam3D, setCam3D] = useState<{ yaw: number; pitch: number }>({ yaw: -32, pitch: 22 });
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const selectedSeries = useMemo(
    () => (sourceId === 'ACTIVE_VOLUME' ? null : acquiredSeries.find((s) => s.id === sourceId) ?? null),
    [sourceId, acquiredSeries]
  );

  // Reset center when volume changes
  useEffect(() => {
    setCenterMm({ x: 0, y: 0, z: 0 });
  }, [volume.id]);

  // Build tissue LUT for active volume contrast preset
  const activeLut = useMemo(() => {
    const preset = CONTRAST_PRESETS.find((p) => p.id === contrastPresetId) ?? CONTRAST_PRESETS[1];
    const params = createDefaultSequenceParams(preset.type, 'AXIAL', scanner.fieldStrength as FieldStrength);
    if (preset.phase) params.contrastPhase = preset.phase;
    if (preset.dixon) params.dixonOutput = preset.dixon;
    return buildTissueSignalLUT(preset.type, params, scanner.fieldStrength);
  }, [contrastPresetId, scanner.fieldStrength]);

  const volExtentMm = useMemo(() => {
    if (selectedSeries) {
      const st =
        selectedSeries.paramsSnapshot.stacks[selectedSeries.paramsSnapshot.activeStackIndex] ??
        selectedSeries.paramsSnapshot.stacks[0];
      return Math.max(st.fovRead, st.fovPhase, st.numSlices * (st.sliceThickness + st.gap));
    }
    return Math.max(
      volume.dims[0] * volume.spacingMm[0],
      volume.dims[1] * volume.spacingMm[1],
      volume.dims[2] * volume.spacingMm[2]
    );
  }, [volume, selectedSeries]);

  const viewFovMm = Math.max(130, Math.min(410, Math.ceil(volExtentMm * 1.1)));

  // Compute the 3 mutually-orthogonal oblique basis frames from (rx, ry, rz)
  const frames = useMemo(() => {
    const axisR = vecNorm(rotateEulerRAS({ x: -1, y: 0, z: 0 }, rot.rx, rot.ry, rot.rz)); // Left on screen right
    const axisP = vecNorm(rotateEulerRAS({ x: 0, y: -1, z: 0 }, rot.rx, rot.ry, rot.rz)); // Posterior
    const axisI = vecNorm(rotateEulerRAS({ x: 0, y: 0, z: -1 }, rot.rx, rot.ry, rot.rz)); // Inferior
    return {
      AXIAL: { right: axisR, down: axisP, normal: vecScale(axisI, -1) },
      SAGITTAL: { right: axisP, down: axisI, normal: vecScale(axisR, -1) },
      CORONAL: { right: axisR, down: axisI, normal: vecScale(axisP, -1) },
    };
  }, [rot.rx, rot.ry, rot.rz]);

  const sourceDescriptor = useMemo(() => {
    if (selectedSeries) {
      return { kind: 'SERIES' as const, series: selectedSeries };
    }
    return {
      kind: 'VOLUME' as const,
      volume,
      lut: activeLut,
      position: patient.position,
      isoMm: patient.isocenterOffsetMm,
    };
  }, [selectedSeries, volume, activeLut, patient.position, patient.isocenterOffsetMm]);

  const handleResetAll = () => {
    setCenterMm({ x: 0, y: 0, z: 0 });
    setRot({ rx: 0, ry: 0, rz: 0 });
    setWl({ width: 760, level: 360 });
    setSlabMm(8);
    setProjMode('MPR');
  };

  const handleSaveObliqueSeries = (plane: PlaneKey) => {
    const basis = frames[plane];
    const numSlices = 19;
    const thickness = projMode === 'MPR' ? 3.0 : Math.max(3.0, Math.min(12.0, slabMm));
    const gap = 0.5;
    const step = thickness + gap;
    const dim = 192;
    const slices: AcquiredSlice[] = [];
    let maxV = 120;

    for (let i = 0; i < numSlices; i++) {
      const offset = (i - (numSlices - 1) / 2) * step;
      const sc = vecAdd(centerMm, vecScale(basis.normal, offset));
      const data = reconstructVolumeViewSlice(
        sourceDescriptor,
        sc,
        basis.right,
        basis.down,
        basis.normal,
        Math.min(360, viewFovMm),
        dim,
        projMode,
        slabMm
      );
      for (let k = 0; k < data.length; k++) {
        if (data[k] > maxV) maxV = data[k];
      }
      slices.push({
        index: i,
        width: dim,
        height: dim,
        data,
        centerMm: sc,
        sliceLocationMm: Math.round(offset * 10) / 10,
      });
    }

    const preset = CONTRAST_PRESETS.find((p) => p.id === contrastPresetId) ?? CONTRAST_PRESETS[1];
    const seqType = selectedSeries ? selectedSeries.sequenceType : preset.type;
    const params = createDefaultSequenceParams(seqType, plane, scanner.fieldStrength);
    params.stacks = [
      createStack(plane, {
        center: { ...centerMm },
        angRL: rot.rx,
        angAP: rot.ry,
        angFH: rot.rz,
        fovRead: Math.min(360, viewFovMm),
        fovPhase: Math.min(360, viewFovMm),
        numSlices,
        sliceThickness: thickness,
        gap,
      }),
    ];
    const metrics = computeDynamicMetrics(seqType, params, scanner);
    const label = `VolumeView ${projMode} ${plane === 'AXIAL' ? 'Axial' : plane === 'SAGITTAL' ? 'Sagital' : 'Coronal'} Obl.`;

    const newSeries: AcquiredSeries = {
      id: `series-vv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      sequenceId: `vv-${Date.now()}`,
      sequenceName: label,
      sequenceType: seqType,
      timestamp: new Date().toISOString(),
      scannerSnapshot: structuredClone(scanner),
      patientSnapshot: structuredClone(patient),
      paramsSnapshot: params,
      metricsSnapshot: metrics,
      slices,
      defaultWindowWidth: Math.round(maxV * 0.95),
      defaultWindowLevel: Math.round(maxV * 0.45),
    };

    onSaveReformattedSeries(newSeries);
    setSaveToast(`✓ Guardado "${label}" (${numSlices} cortes) en Series Adquiridas`);
    window.setTimeout(() => setSaveToast(null), 4000);
  };

  return (
    <main className="workspace-main" data-testid="volume-view-workspace">
      {/* Left Philips VolumeView Control Panel */}
      <aside className="sidebar-left" style={{ width: 268 }}>
        <div className="panel-header">
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Box size={13} color="#00a8e8" />
            Philips VolumeView 3D
          </span>
          <button
            className="btn-icon"
            title="Restablecer orientación 3D y centro"
            onClick={handleResetAll}
            data-testid="vv-reset-btn"
          >
            <RotateCcw size={12} />
          </button>
        </div>

        <div className="param-body" style={{ gap: 10 }}>
          {/* Source Selection */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="info-chip-label">Volumen / Serie de Origen</span>
            <select
              className="select"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              data-testid="vv-source-select"
            >
              <option value="ACTIVE_VOLUME">Volumen 3D Activo: {volume.name.slice(0, 32)}</option>
              {acquiredSeries
                .filter((s) => s.slices.length >= 3)
                .map((s, idx) => (
                  <option key={s.id} value={s.id}>
                    Serie S{idx + 1}: {s.sequenceName} ({s.slices.length}c)
                  </option>
                ))}
            </select>
          </div>

          {/* Contrast Preset when exploring active 3D anatomy directly */}
          {sourceId === 'ACTIVE_VOLUME' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="info-chip-label">Contraste 3D en Vivo</span>
              <select
                className="select"
                value={contrastPresetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setContrastPresetId(id);
                  if (id === 'TOF_MRA' || id === 'THRIVE_ART') {
                    setProjMode('MIP');
                    setSlabMm(18);
                  }
                }}
                data-testid="vv-contrast-select"
              >
                {CONTRAST_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Projection Mode (MPR / MIP / MinIP / AVG) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="info-chip-label">Modo de Proyección (Slab)</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 3 }}>
              {(
                [
                  ['MPR', 'MPR'],
                  ['MIP', 'MIP'],
                  ['MINIP', 'MinIP'],
                  ['AVG', 'AVG'],
                ] as [ProjectionMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  className={`btn ${projMode === m ? 'btn-primary' : ''}`}
                  style={{ padding: '4px 2px', fontSize: 10.5 }}
                  onClick={() => setProjMode(m)}
                  data-testid={`vv-mode-${m.toLowerCase()}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Slab Thickness */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
              <span style={{ color: '#9aa5b4' }}>Espesor de Slab</span>
              <span className="mono" style={{ color: '#00a8e8' }}>
                {projMode === 'MPR' ? '1.0 mm (Fino)' : `${slabMm.toFixed(0)} mm`}
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={40}
              step={2}
              value={slabMm}
              disabled={projMode === 'MPR'}
              onChange={(e) => setSlabMm(Number(e.target.value))}
              style={{ width: '100%', accentColor: '#00a8e8' }}
              data-testid="vv-slab-slider"
            />
          </div>

          {/* Oblique 3-Plane Rotation Sliders */}
          <div
            style={{
              padding: 8,
              borderRadius: 5,
              background: '#12161c',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, color: '#ffc600' }}>
                Rotación 3D Sincronizada
              </span>
              <button
                className="btn"
                style={{ padding: '1px 6px', fontSize: 9.5 }}
                onClick={() => setRot({ rx: 0, ry: 0, rz: 0 })}
              >
                0°
              </button>
            </div>

            {(
              [
                ['rx', 'Sagital (RL / Pitch)', '#ffc600'],
                ['ry', 'Coronal (AP / Roll)', '#10b981'],
                ['rz', 'Axial (FH / Yaw)', '#00a8e8'],
              ] as ['rx' | 'ry' | 'rz', string, string][]
            ).map(([key, label, color]) => (
              <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
                  <span style={{ color: '#9aa5b4' }}>{label}</span>
                  <span className="mono" style={{ color }}>
                    {rot[key] >= 0 ? '+' : ''}
                    {rot[key].toFixed(1)}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-80}
                  max={80}
                  step={1}
                  value={rot[key]}
                  onChange={(e) => setRot((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                  style={{ width: '100%', accentColor: color }}
                  data-testid={`vv-rot-${key}`}
                />
              </div>
            ))}
          </div>

          {/* Display controls */}
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              className={`btn ${showCrosshairs ? 'btn-primary' : ''}`}
              style={{ flex: 1, fontSize: 10, padding: '4px 6px' }}
              onClick={() => setShowCrosshairs((v) => !v)}
            >
              <Layers size={11} /> Líneas Ref.
            </button>
            <button
              className={`btn ${invert ? 'btn-primary' : ''}`}
              style={{ flex: 1, fontSize: 10, padding: '4px 6px' }}
              onClick={() => setInvert((v) => !v)}
            >
              <Contrast size={11} /> Invertir
            </button>
          </div>

          {/* Save Reformatted Oblique Stack into ExamCard Acquired Series */}
          <div
            style={{
              padding: 8,
              borderRadius: 5,
              background: '#12161c',
              border: '1px solid rgba(0, 168, 232, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <span style={{ fontSize: 10.5, fontWeight: 700, color: '#00a8e8' }}>
              Guardar Reconstrucción (19 cortes)
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 4 }}>
              <button
                className="btn"
                style={{ fontSize: 10, padding: '4px 4px', borderColor: '#00a8e8', color: '#00a8e8' }}
                onClick={() => handleSaveObliqueSeries('AXIAL')}
                data-testid="vv-save-axial"
              >
                <Save size={10} /> Axial
              </button>
              <button
                className="btn"
                style={{ fontSize: 10, padding: '4px 4px', borderColor: '#ffc600', color: '#ffc600' }}
                onClick={() => handleSaveObliqueSeries('SAGITTAL')}
                data-testid="vv-save-sagittal"
              >
                <Save size={10} /> Sagital
              </button>
              <button
                className="btn"
                style={{ fontSize: 10, padding: '4px 4px', borderColor: '#10b981', color: '#10b981' }}
                onClick={() => handleSaveObliqueSeries('CORONAL')}
                data-testid="vv-save-coronal"
              >
                <Save size={10} /> Coronal
              </button>
            </div>
            {saveToast && (
              <div style={{ fontSize: 10, color: '#10b981', marginTop: 2 }}>{saveToast}</div>
            )}
          </div>

          <div style={{ fontSize: 10, color: '#9aa5b4', lineHeight: 1.4 }}>
            <strong style={{ color: '#e2e8f0' }}>Uso rápido:</strong>
            <br />• <strong>Clic / arrastrar centro</strong>: mover los 3 planos.
            <br />• <strong>Arrastrar ● en líneas de color</strong>: rotar oblicuamente el volumen en 3D.
            <br />• <strong>Rueda</strong>: recorrer cortes · <strong>Clic derecho</strong>: W/L.
          </div>

          <button className="btn btn-primary" onClick={onGoToConsole} style={{ marginTop: 'auto' }}>
            Volver a Consola
          </button>
        </div>
      </aside>

      {/* 4-Quadrant Philips VolumeView Grid: 3 Oblique MPR/MIP Planes + 3D Orbit MIP Cube */}
      <section className="viewport-area">
        {(['AXIAL', 'SAGITTAL', 'CORONAL'] as PlaneKey[]).map((plane) => (
          <VolumePlanePane
            key={plane}
            plane={plane}
            source={sourceDescriptor}
            centerMm={centerMm}
            onCenterChange={setCenterMm}
            basis={frames[plane]}
            fovMm={viewFovMm}
            projMode={projMode}
            slabMm={slabMm}
            wl={wl}
            onWlChange={setWl}
            invert={invert}
            showCrosshairs={showCrosshairs}
            rot={rot}
            onRotateDelta={(cwDeg) => {
              setRot((prev) => {
                const clamp = (v: number) => Math.max(-80, Math.min(80, Math.round(v * 2) / 2));
                if (plane === 'SAGITTAL') return { ...prev, rx: clamp(prev.rx + cwDeg) };
                if (plane === 'CORONAL') return { ...prev, ry: clamp(prev.ry - cwDeg) };
                return { ...prev, rz: clamp(prev.rz + cwDeg) };
              });
            }}
          />
        ))}

        {/* 4th Quadrant: Interactive 3D Orbit MIP + 3-Plane Intersection Reference */}
        <Volume3DOrbitPane
          source={sourceDescriptor}
          centerMm={centerMm}
          frames={frames}
          fovMm={viewFovMm}
          cam={cam3D}
          onCamChange={setCam3D}
          wl={wl}
          invert={invert}
        />
      </section>
    </main>
  );
};

interface VolumePlanePaneProps {
  plane: PlaneKey;
  source:
    | { kind: 'VOLUME'; volume: VolumeData; lut: Float32Array; position: PatientRecord['position']; isoMm: number }
    | { kind: 'SERIES'; series: AcquiredSeries };
  centerMm: Vec3;
  onCenterChange: (next: Vec3) => void;
  basis: { right: Vec3; down: Vec3; normal: Vec3 };
  fovMm: number;
  projMode: ProjectionMode;
  slabMm: number;
  wl: { width: number; level: number };
  onWlChange: (next: { width: number; level: number }) => void;
  invert: boolean;
  showCrosshairs: boolean;
  rot: { rx: number; ry: number; rz: number };
  onRotateDelta: (cwDeg: number) => void;
}

const VolumePlanePane: React.FC<VolumePlanePaneProps> = ({
  plane,
  source,
  centerMm,
  onCenterChange,
  basis,
  fovMm,
  projMode,
  slabMm,
  wl,
  onWlChange,
  invert,
  showCrosshairs,
  rot,
  onRotateDelta,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 320, h: 280 });
  const [hoverRotate, setHoverRotate] = useState(false);
  const dragRef = useRef<{
    mode: 'NONE' | 'PAN' | 'ROTATE' | 'WL';
    sx: number;
    sy: number;
    lastAngle: number;
    startCenter: Vec3;
    startWl: { width: number; level: number };
  }>({
    mode: 'NONE',
    sx: 0,
    sy: 0,
    lastAngle: 0,
    startCenter: centerMm,
    startWl: wl,
  });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setSize({
          w: Math.max(120, Math.floor(entry.contentRect.width)),
          h: Math.max(120, Math.floor(entry.contentRect.height)),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const renderDim = projMode === 'MPR' ? 192 : 144;
  const rawPixels = useMemo(
    () =>
      reconstructVolumeViewSlice(
        source,
        centerMm,
        basis.right,
        basis.down,
        basis.normal,
        fovMm,
        renderDim,
        projMode,
        slabMm
      ),
    [source, centerMm.x, centerMm.y, centerMm.z, basis, fovMm, renderDim, projMode, slabMm]
  );

  const meta = PLANE_META[plane];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#040609';
    ctx.fillRect(0, 0, size.w, size.h);

    const off = document.createElement('canvas');
    off.width = renderDim;
    off.height = renderDim;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(renderDim, renderDim);
      const minW = wl.level - wl.width / 2;
      const invW = 255 / Math.max(1, wl.width);
      for (let i = 0; i < rawPixels.length; i++) {
        let v = Math.max(0, Math.min(255, Math.round((rawPixels[i] - minW) * invW)));
        if (invert) v = 255 - v;
        const p = i * 4;
        img.data[p] = v;
        img.data[p + 1] = v;
        img.data[p + 2] = v;
        img.data[p + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      const drawSize = Math.min(size.w, size.h);
      const ox = (size.w - drawSize) / 2;
      const oy = (size.h - drawSize) / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, ox, oy, drawSize, drawSize);
    }

    // Draw interactive 3-plane orthogonal intersection lines + rotation knobs
    if (showCrosshairs) {
      const cx = size.w / 2;
      const cy = size.h / 2;
      const drawSize = Math.min(size.w, size.h);
      const knobR = Math.min(drawSize * 0.36, 90);
      const slabHalfPx =
        projMode !== 'MPR' ? (slabMm / 2) * (drawSize / fovMm) : 0;

      ctx.save();
      // Horizontal plane intersection line (with gap around center)
      ctx.strokeStyle = meta.hColor;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(cx - 12, cy);
      ctx.moveTo(cx + 12, cy);
      ctx.lineTo(size.w, cy);
      ctx.stroke();

      // Vertical plane intersection line
      ctx.strokeStyle = meta.vColor;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, cy - 12);
      ctx.moveTo(cx, cy + 12);
      ctx.lineTo(cx, size.h);
      ctx.stroke();

      // Slab thickness dashed reference boundaries when MIP/MinIP/AVG active
      if (slabHalfPx > 2) {
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255, 198, 0, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, cy - slabHalfPx);
        ctx.lineTo(size.w, cy - slabHalfPx);
        ctx.moveTo(0, cy + slabHalfPx);
        ctx.lineTo(size.w, cy + slabHalfPx);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 4 Rotation Knobs on the colored crosshair arms
      const knobs = [
        { x: cx + knobR, y: cy, color: meta.hColor },
        { x: cx - knobR, y: cy, color: meta.hColor },
        { x: cx, y: cy - knobR, color: meta.vColor },
        { x: cx, y: cy + knobR, color: meta.vColor },
      ];
      knobs.forEach((k) => {
        ctx.fillStyle = hoverRotate ? '#ffffff' : k.color;
        ctx.strokeStyle = '#070a0f';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(k.x, k.y, hoverRotate ? 6.5 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Center pivot dot
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }, [rawPixels, renderDim, size, wl, invert, showCrosshairs, meta, projMode, slabMm, fovMm, hoverRotate]);

  const isNearRotateKnob = (x: number, y: number): boolean => {
    const cx = size.w / 2;
    const cy = size.h / 2;
    const knobR = Math.min(Math.min(size.w, size.h) * 0.36, 90);
    return (
      Math.hypot(x - (cx + knobR), y - cy) <= 15 ||
      Math.hypot(x - (cx - knobR), y - cy) <= 15 ||
      Math.hypot(x - cx, y - (cy - knobR)) <= 15 ||
      Math.hypot(x - cx, y - (cy + knobR)) <= 15
    );
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (e.button === 2) {
      dragRef.current = { mode: 'WL', sx: x, sy: y, lastAngle: 0, startCenter: centerMm, startWl: { ...wl } };
      return;
    }

    if (showCrosshairs && isNearRotateKnob(x, y)) {
      const ang = Math.atan2(y - size.h / 2, x - size.w / 2);
      dragRef.current = { mode: 'ROTATE', sx: x, sy: y, lastAngle: ang, startCenter: centerMm, startWl: wl };
      return;
    }

    // Move 3D crosshair pivot to clicked position in this oblique plane
    dragRef.current = { mode: 'PAN', sx: x, sy: y, lastAngle: 0, startCenter: centerMm, startWl: wl };
    const mmPerPx = fovMm / Math.min(size.w, size.h);
    const dxMm = (x - size.w / 2) * mmPerPx;
    const dyMm = (y - size.h / 2) * mmPerPx;
    const next = vecAdd(centerMm, vecAdd(vecScale(basis.right, dxMm), vecScale(basis.down, dyMm)));
    onCenterChange({
      x: Math.round(next.x * 10) / 10,
      y: Math.round(next.y * 10) / 10,
      z: Math.round(next.z * 10) / 10,
    });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const d = dragRef.current;

    if (d.mode === 'NONE') {
      setHoverRotate(showCrosshairs && isNearRotateKnob(x, y));
      return;
    }

    if (d.mode === 'WL') {
      onWlChange({
        width: Math.max(40, Math.round(d.startWl.width + (x - d.sx) * 2.4)),
        level: Math.max(10, Math.round(d.startWl.level - (y - d.sy) * 1.8)),
      });
    } else if (d.mode === 'ROTATE') {
      if (Math.hypot(x - size.w / 2, y - size.h / 2) < 10) return;
      const cur = Math.atan2(y - size.h / 2, x - size.w / 2);
      let step = cur - d.lastAngle;
      if (step > Math.PI) step -= Math.PI * 2;
      if (step < -Math.PI) step += Math.PI * 2;
      d.lastAngle = cur;
      onRotateDelta((step * 180) / Math.PI);
    } else if (d.mode === 'PAN') {
      const mmPerPx = fovMm / Math.min(size.w, size.h);
      const dxMm = (x - d.sx) * mmPerPx;
      const dyMm = (y - d.sy) * mmPerPx;
      const next = vecAdd(d.startCenter, vecAdd(vecScale(basis.right, dxMm), vecScale(basis.down, dyMm)));
      onCenterChange({
        x: Math.round(next.x * 10) / 10,
        y: Math.round(next.y * 10) / 10,
        z: Math.round(next.z * 10) / 10,
      });
    }
  };

  const handleMouseUp = () => {
    dragRef.current.mode = 'NONE';
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const stepMm = e.deltaY > 0 ? -2.5 : 2.5;
    const next = vecAdd(centerMm, vecScale(basis.normal, stepMm));
    const lim = fovMm * 0.55;
    onCenterChange({
      x: Math.max(-lim, Math.min(lim, Math.round(next.x * 10) / 10)),
      y: Math.max(-lim, Math.min(lim, Math.round(next.y * 10) / 10)),
      z: Math.max(-lim, Math.min(lim, Math.round(next.z * 10) / 10)),
    });
  };

  const exportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `MAGNETICA_VolumeView_${plane}_${projMode}.png`;
    a.click();
  };

  const planeAngle = plane === 'SAGITTAL' ? rot.rx : plane === 'CORONAL' ? rot.ry : rot.rz;

  return (
    <div className="viewport-card" style={{ borderColor: `${meta.color}55` }} data-testid={`vv-pane-${plane.toLowerCase()}`}>
      <div className="viewport-toolbar">
        <div className="viewport-title">
          <span className="plane-badge" style={{ background: `${meta.color}25`, color: meta.color }}>
            {meta.title}
          </span>
          <span className="mono" style={{ fontSize: 10, color: '#9aa5b4' }}>
            {projMode} {projMode !== 'MPR' ? `${slabMm}mm` : ''} · {planeAngle >= 0 ? '+' : ''}
            {planeAngle.toFixed(0)}°
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <button
            className="btn-icon mono"
            style={{ fontSize: 9.5, color: meta.color, padding: '1px 4px' }}
            onClick={() => onRotateDelta(-5)}
            title="Rotar plano -5°"
          >
            -5°
          </button>
          <button
            className="btn-icon mono"
            style={{ fontSize: 9.5, color: meta.color, padding: '1px 4px' }}
            onClick={() => onRotateDelta(5)}
            title="Rotar plano +5°"
          >
            +5°
          </button>
          <button className="btn-icon" onClick={exportPng} title="Exportar PNG de este plano">
            <Download size={11} />
          </button>
        </div>
      </div>

      <div className="viewport-canvas-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          style={{ cursor: hoverRotate ? 'alias' : 'crosshair' }}
        />
        <div className="vp-overlay-bl">
          <div>
            Ctr ({centerMm.x.toFixed(0)}, {centerMm.y.toFixed(0)}, {centerMm.z.toFixed(0)}) mm
          </div>
        </div>
        <div className="vp-overlay-br">
          <div>
            W:{wl.width} L:{wl.level}
          </div>
        </div>
      </div>
    </div>
  );
};

interface Volume3DOrbitPaneProps {
  source:
    | { kind: 'VOLUME'; volume: VolumeData; lut: Float32Array; position: PatientRecord['position']; isoMm: number }
    | { kind: 'SERIES'; series: AcquiredSeries };
  centerMm: Vec3;
  frames: Record<PlaneKey, { right: Vec3; down: Vec3; normal: Vec3 }>;
  fovMm: number;
  cam: { yaw: number; pitch: number };
  onCamChange: (next: { yaw: number; pitch: number }) => void;
  wl: { width: number; level: number };
  invert: boolean;
}

const Volume3DOrbitPane: React.FC<Volume3DOrbitPaneProps> = ({
  source,
  centerMm,
  frames,
  fovMm,
  cam,
  onCamChange,
  wl,
  invert,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 320, h: 280 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; syaw: number; spitch: number }>({
    active: false,
    sx: 0,
    sy: 0,
    syaw: cam.yaw,
    spitch: cam.pitch,
  });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setSize({
          w: Math.max(120, Math.floor(entry.contentRect.width)),
          h: Math.max(120, Math.floor(entry.contentRect.height)),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute 3D camera basis from (yaw, pitch)
  const camBasis = useMemo(() => {
    const right = vecNorm(rotateEulerRAS({ x: -1, y: 0, z: 0 }, cam.pitch, 0, cam.yaw));
    const down = vecNorm(rotateEulerRAS({ x: 0, y: 0, z: -1 }, cam.pitch, 0, cam.yaw));
    const viewDir = vecNorm(rotateEulerRAS({ x: 0, y: 1, z: 0 }, cam.pitch, 0, cam.yaw));
    return { right, down, viewDir };
  }, [cam.yaw, cam.pitch]);

  // Real-time 3D Volume MIP render from orbiting camera!
  const mipDim = 96;
  const mip3d = useMemo(
    () =>
      reconstructVolumeViewSlice(
        source,
        { x: 0, y: 0, z: 0 },
        camBasis.right,
        camBasis.down,
        camBasis.viewDir,
        fovMm * 1.15,
        mipDim,
        'MIP',
        fovMm * 0.85
      ),
    [source, camBasis, fovMm]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#05080d';
    ctx.fillRect(0, 0, size.w, size.h);

    const drawSize = Math.min(size.w, size.h);
    const ox = (size.w - drawSize) / 2;
    const oy = (size.h - drawSize) / 2;

    // Draw subtle 3D MIP volume rendering in background
    const off = document.createElement('canvas');
    off.width = mipDim;
    off.height = mipDim;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(mipDim, mipDim);
      const minW = wl.level - wl.width / 2;
      const invW = 255 / Math.max(1, wl.width);
      for (let i = 0; i < mip3d.length; i++) {
        let v = Math.max(0, Math.min(255, Math.round((mip3d[i] - minW) * invW)));
        if (invert) v = 255 - v;
        const p = i * 4;
        // Subtle clinical blue-tinted 3D MIP rendering
        img.data[p] = Math.round(v * 0.82);
        img.data[p + 1] = Math.round(v * 0.92);
        img.data[p + 2] = v;
        img.data[p + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, ox, oy, drawSize, drawSize);
    }

    // Orthographic 3D projection of the 3 intersecting oblique planes + wireframe cube
    const scale = drawSize / (fovMm * 1.15);
    const proj3D = (pt: Vec3) => ({
      x: size.w / 2 + vecDot(pt, camBasis.right) * scale,
      y: size.h / 2 + vecDot(pt, camBasis.down) * scale,
    });

    // Draw 3 color-coded oblique plane frames intersecting at centerMm
    const halfPlane = fovMm * 0.42;
    (['AXIAL', 'SAGITTAL', 'CORONAL'] as PlaneKey[]).forEach((pk) => {
      const b = frames[pk];
      const col = PLANE_META[pk].color;
      const c1 = proj3D(vecAdd(centerMm, vecAdd(vecScale(b.right, -halfPlane), vecScale(b.down, -halfPlane))));
      const c2 = proj3D(vecAdd(centerMm, vecAdd(vecScale(b.right, halfPlane), vecScale(b.down, -halfPlane))));
      const c3 = proj3D(vecAdd(centerMm, vecAdd(vecScale(b.right, halfPlane), vecScale(b.down, halfPlane))));
      const c4 = proj3D(vecAdd(centerMm, vecAdd(vecScale(b.right, -halfPlane), vecScale(b.down, halfPlane))));
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(c3.x, c3.y);
      ctx.lineTo(c4.x, c4.y);
      ctx.closePath();
      ctx.fillStyle = `${col}16`;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    });

    // 3D pivot marker
    const piv = proj3D(centerMm);
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(piv.x, piv.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }, [mip3d, size, camBasis, frames, centerMm, fovMm, wl, invert]);

  return (
    <div className="viewport-card" data-testid="vv-pane-3d">
      <div className="viewport-toolbar">
        <div className="viewport-title">
          <span className="plane-badge" style={{ background: '#26203a', color: '#c084fc' }}>
            3D MIP + PLANOS
          </span>
          <span className="mono" style={{ fontSize: 10, color: '#9aa5b4' }}>
            Orbit ({cam.yaw.toFixed(0)}°, {cam.pitch.toFixed(0)}°)
          </span>
        </div>
        <button
          className="btn-icon"
          title="Restablecer vista 3D"
          onClick={() => onCamChange({ yaw: -32, pitch: 22 })}
        >
          <RotateCcw size={11} />
        </button>
      </div>
      <div className="viewport-canvas-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          onMouseDown={(e) => {
            dragRef.current = {
              active: true,
              sx: e.clientX,
              sy: e.clientY,
              syaw: cam.yaw,
              spitch: cam.pitch,
            };
          }}
          onMouseMove={(e) => {
            if (!dragRef.current.active) return;
            onCamChange({
              yaw: dragRef.current.syaw + (e.clientX - dragRef.current.sx) * 0.55,
              pitch: Math.max(-80, Math.min(80, dragRef.current.spitch + (e.clientY - dragRef.current.sy) * 0.55)),
            });
          }}
          onMouseUp={() => {
            dragRef.current.active = false;
          }}
          onMouseLeave={() => {
            dragRef.current.active = false;
          }}
          style={{ cursor: 'grab' }}
        />
        <div className="vp-overlay-bl">
          <div>Arrastrá para orbitar el volumen 3D</div>
        </div>
        <div className="vp-overlay-br">
          <div style={{ color: '#00a8e8' }}>■ Axial · <span style={{ color: '#ffc600' }}>■ Sag</span> · <span style={{ color: '#10b981' }}>■ Cor</span></div>
        </div>
      </div>
    </div>
  );
};
