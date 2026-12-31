import React, { useState } from 'react';
import { HelpCircle, Plus, RotateCcw } from 'lucide-react';
import type {
  DynamicMetrics,
  FatSuppressionType,
  PhaseDirection,
  PlaneOrientation,
  ScannerConfig,
  SequenceItem,
  SequenceParams,
  StackGeometry,
} from '../types/mri';
import { computeDynamicMetrics, formatDuration } from '../physics/mriPhysics';
import { createStack, PARAM_TOOLTIPS } from '../protocols/defaultProtocols';

type ParamTab =
  | 'GEOMETRY'
  | 'CONTRAST'
  | 'RESOLUTION'
  | 'ACCELERATION'
  | 'DIFFUSION'
  | 'PHYSIOLOGY'
  | 'SAFETY'
  | 'ARTIFACTS';

interface ParameterPanelProps {
  sequence: SequenceItem | null;
  metrics: DynamicMetrics | null;
  scanner: ScannerConfig;
  onUpdateParams: (updater: (prev: SequenceParams) => SequenceParams) => void;
  onRenameSequence: (name: string) => void;
  disabled: boolean;
}

export const ParameterPanel: React.FC<ParameterPanelProps> = ({
  sequence,
  metrics,
  scanner,
  onUpdateParams,
  onRenameSequence,
  disabled,
}) => {
  const [tab, setTab] = useState<ParamTab>('GEOMETRY');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  if (!sequence || !metrics) {
    return (
      <aside className="sidebar-right">
        <div className="panel-header">Parámetros</div>
        <div style={{ padding: 14, color: '#64748b' }}>Seleccione una secuencia de la cola.</div>
      </aside>
    );
  }

  const p = sequence.params;
  const stack = p.stacks[p.activeStackIndex] ?? p.stacks[0];
  const baseMetrics = sequence.baselineParams
    ? computeDynamicMetrics(sequence.type, sequence.baselineParams, scanner)
    : null;

  const updateActiveStack = (updater: (s: StackGeometry) => StackGeometry) => {
    onUpdateParams((prev) => ({
      ...prev,
      stacks: prev.stacks.map((s, i) => (i === prev.activeStackIndex ? updater(s) : s)),
    }));
  };

  const isIR = sequence.type === 'FLAIR' || sequence.type === 'STIR';
  const isTSE =
    sequence.type === 'T2_TSE' ||
    sequence.type === 'PD_TSE' ||
    sequence.type === 'FLAIR' ||
    sequence.type === 'STIR';
  const isDWI = sequence.type === 'DWI' || sequence.type === 'ADC';
  const isGRE =
    sequence.type === 'SURVEY' ||
    sequence.type === 'GRE_FFE' ||
    sequence.type === 'BSSFP' ||
    sequence.type === 'T1_3D';

  const renderDelta = (curr: number, base: number | undefined, invertGood = false, suffix = '') => {
    if (base === undefined || Math.abs(curr - base) < 0.05) return null;
    const diff = curr - base;
    const sign = diff > 0 ? '+' : '';
    const isGood = invertGood ? diff < 0 : diff > 0;
    return (
      <span className={isGood ? 'delta-pos' : 'delta-neg'}>
        {sign}
        {diff.toFixed(Math.abs(diff) < 10 ? 1 : 0)}
        {suffix}
      </span>
    );
  };

  const tooltip = hoveredKey ? PARAM_TOOLTIPS[hoveredKey] : null;

  return (
    <aside className="sidebar-right">
      <div className="panel-header">
        <span>Parámetros · {sequence.type}</span>
        <input
          className="input"
          style={{ width: 150, padding: '2px 5px', fontSize: 10.5 }}
          value={sequence.name}
          onChange={(e) => onRenameSequence(e.target.value)}
          disabled={disabled}
        />
      </div>

      {/* Real-time Dynamic Metrics with Before/After Delta */}
      <div className="metrics-grid" data-testid="dynamic-metrics">
        <div className="metric-box">
          <div className="metric-box-label">Duración</div>
          <div className="metric-box-val" data-testid="metric-scantime">
            <span>{formatDuration(metrics.scanTimeSec)}</span>
            {renderDelta(metrics.scanTimeSec, baseMetrics?.scanTimeSec, true, 's')}
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-box-label">SNR Rel.</div>
          <div className="metric-box-val" data-testid="metric-snr">
            <span>{metrics.relativeSnr.toFixed(1)}</span>
            {renderDelta(metrics.relativeSnr, baseMetrics?.relativeSnr, false)}
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-box-label">Vóxel (mm)</div>
          <div className="metric-box-val" style={{ fontSize: 10.5 }}>
            <span>
              {metrics.voxelReadMm}×{metrics.voxelPhaseMm}×{metrics.voxelSliceMm}
            </span>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-box-label">Cobertura</div>
          <div className="metric-box-val">
            <span>{metrics.coverageMm} mm</span>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-box-label">WFS (Quím.)</div>
          <div className="metric-box-val">
            <span>{metrics.wfsPixels} px</span>
            <span style={{ fontSize: 9.5, color: '#64748b' }}>{metrics.wfsMm}mm</span>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-box-label">CNR SG/SB</div>
          <div className="metric-box-val">
            <span>{metrics.relativeCnrWmGm.toFixed(1)}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="param-tabs">
        {(
          [
            ['GEOMETRY', 'Geometry'],
            ['CONTRAST', 'Contrast'],
            ['RESOLUTION', 'Resolution'],
            ['ACCELERATION', 'Accel'],
            ['DIFFUSION', 'Diffusion'],
            ['PHYSIOLOGY', 'Physio'],
            ['SAFETY', 'Safety'],
            ['ARTIFACTS', 'Artefactos'],
          ] as [ParamTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            className={`param-tab ${tab === key ? 'active' : ''}`}
            onClick={() => setTab(key)}
            data-testid={`param-tab-${key.toLowerCase()}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="param-body">
        {tab === 'GEOMETRY' && (
          <>
            {/* Multi-Stack bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 2 }}>
              <select
                className="select"
                value={p.activeStackIndex}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, activeStackIndex: Number(e.target.value) }))
                }
                disabled={disabled}
              >
                {p.stacks.map((s, idx) => (
                  <option key={s.id} value={idx}>
                    {s.name} ({s.orientation}, {s.numSlices}c)
                  </option>
                ))}
              </select>
              <button
                className="btn"
                style={{ padding: '4px 7px' }}
                title="Agregar Stack independiente"
                disabled={disabled}
                onClick={() =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    stacks: [
                      ...prev.stacks,
                      createStack(stack.orientation, {
                        name: `Stack ${prev.stacks.length + 1}`,
                        center: { x: stack.center.x, y: stack.center.y, z: stack.center.z - 25 },
                      }),
                    ],
                    activeStackIndex: prev.stacks.length,
                  }))
                }
              >
                <Plus size={12} />
              </button>
              <button
                className="btn"
                style={{ padding: '4px 7px' }}
                title="Restablecer orientación y centro del Stack"
                disabled={disabled}
                onClick={() =>
                  updateActiveStack((s) => ({
                    ...s,
                    angRL: 0,
                    angAP: 0,
                    angFH: 0,
                    center: { x: 0, y: 0, z: 6 },
                  }))
                }
              >
                <RotateCcw size={12} />
              </button>
            </div>

            <div className="param-row">
              <span className="param-label">Modo adquisición</span>
              <select
                className="select"
                value={p.mode}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, mode: e.target.value as '2D' | '3D' }))
                }
                disabled={disabled || sequence.type === 'SURVEY'}
              >
                <option value="2D">2D Multislice</option>
                <option value="3D">3D Volumétrico</option>
              </select>
            </div>

            <div className="param-row">
              <span className="param-label">Orientación base</span>
              <select
                className="select"
                value={stack.orientation}
                onChange={(e) =>
                  updateActiveStack((s) => ({
                    ...s,
                    orientation: e.target.value as PlaneOrientation,
                  }))
                }
                disabled={disabled}
                data-testid="param-orientation"
              >
                <option value="AXIAL">Axial</option>
                <option value="SAGITTAL">Sagital</option>
                <option value="CORONAL">Coronal</option>
                <option value="OBLIQUE">Oblicuo</option>
              </select>
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('fovRead')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">
                FOV Frecuencia <span className="param-unit">(mm)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={80}
                max={350}
                step={5}
                value={stack.fovRead}
                onChange={(e) => updateActiveStack((s) => ({ ...s, fovRead: Number(e.target.value) || 230 }))}
                disabled={disabled}
                data-testid="param-fov-read"
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('fovRead')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">
                FOV Fase <span className="param-unit">(mm)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={80}
                max={350}
                step={5}
                value={stack.fovPhase}
                onChange={(e) => updateActiveStack((s) => ({ ...s, fovPhase: Number(e.target.value) || 210 }))}
                disabled={disabled}
                data-testid="param-fov-phase"
              />
            </div>

            <div className="param-row">
              <span className="param-label">Número de cortes</span>
              <input
                type="number"
                className="input input-mono"
                min={1}
                max={64}
                value={stack.numSlices}
                onChange={(e) =>
                  updateActiveStack((s) => ({
                    ...s,
                    numSlices: Math.max(1, Math.min(64, Number(e.target.value) || 1)),
                  }))
                }
                disabled={disabled}
                data-testid="param-num-slices"
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('sliceThickness')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">
                Espesor de corte <span className="param-unit">(mm)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={1}
                max={12}
                step={0.5}
                value={stack.sliceThickness}
                onChange={(e) =>
                  updateActiveStack((s) => ({
                    ...s,
                    sliceThickness: Math.max(1, Math.min(12, Number(e.target.value) || 5)),
                  }))
                }
                disabled={disabled}
                data-testid="param-thickness"
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('gap')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">
                GAP <span className="param-unit">(mm)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={0}
                max={10}
                step={0.2}
                value={stack.gap}
                onChange={(e) =>
                  updateActiveStack((s) => ({
                    ...s,
                    gap: Math.max(0, Math.min(10, Number(e.target.value))),
                  }))
                }
                disabled={disabled || p.mode === '3D'}
                data-testid="param-gap"
              />
            </div>

            <div className="param-row">
              <span className="param-label">
                Angulación RL (Sagital) <span className="param-unit">(°)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={-60}
                max={60}
                step={1}
                value={stack.angRL}
                onChange={(e) => updateActiveStack((s) => ({ ...s, angRL: Number(e.target.value) || 0 }))}
                disabled={disabled}
                data-testid="param-ang-rl"
              />
            </div>

            <div className="param-row">
              <span className="param-label">
                Angulación AP (Coronal) <span className="param-unit">(°)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={-60}
                max={60}
                step={1}
                value={stack.angAP}
                onChange={(e) => updateActiveStack((s) => ({ ...s, angAP: Number(e.target.value) || 0 }))}
                disabled={disabled}
                data-testid="param-ang-ap"
              />
            </div>

            <div className="param-row">
              <span className="param-label">
                Angulación FH (Axial) <span className="param-unit">(°)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={-60}
                max={60}
                step={1}
                value={stack.angFH}
                onChange={(e) => updateActiveStack((s) => ({ ...s, angFH: Number(e.target.value) || 0 }))}
                disabled={disabled}
                data-testid="param-ang-fh"
              />
            </div>

            <div className="param-row">
              <span className="param-label">Dirección de Fase</span>
              <select
                className="select"
                value={stack.phaseDirection}
                onChange={(e) =>
                  updateActiveStack((s) => ({ ...s, phaseDirection: e.target.value as PhaseDirection }))
                }
                disabled={disabled}
              >
                <option value="RL">R/L (Derecha-Izquierda)</option>
                <option value="AP">A/P (Anterior-Posterior)</option>
                <option value="FH">F/H (Pies-Cabeza)</option>
              </select>
            </div>

            <div className="param-row">
              <span className="param-label">Fold-over Suppression</span>
              <input
                type="checkbox"
                checked={stack.foldOverSuppression}
                onChange={(e) =>
                  updateActiveStack((s) => ({ ...s, foldOverSuppression: e.target.checked }))
                }
                disabled={disabled}
              />
            </div>

            <div className="param-row">
              <span className="param-label">
                Oversampling <span className="param-unit">(%)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={0}
                max={100}
                step={5}
                value={stack.oversamplingPercent}
                onChange={(e) =>
                  updateActiveStack((s) => ({
                    ...s,
                    oversamplingPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  }))
                }
                disabled={disabled}
              />
            </div>

            <div className="param-row">
              <span className="param-label">Invertir orden de cortes</span>
              <input
                type="checkbox"
                checked={stack.invertOrder}
                onChange={(e) => updateActiveStack((s) => ({ ...s, invertOrder: e.target.checked }))}
                disabled={disabled}
              />
            </div>

            <div className="param-row">
              <span className="param-label">Banda de saturación (Inferior)</span>
              <button
                className="btn"
                style={{ padding: '3px 7px', fontSize: 10.5 }}
                disabled={disabled}
                onClick={() =>
                  updateActiveStack((s) => ({
                    ...s,
                    satBands:
                      s.satBands.length > 0
                        ? []
                        : [
                            {
                              id: 'sat-inf',
                              label: 'REST Inferior',
                              enabled: true,
                              center: { x: 0, y: 0, z: -56 },
                              normal: { x: 0, y: 0, z: 1 },
                              thicknessMm: 30,
                            },
                          ],
                  }))
                }
              >
                {stack.satBands.length > 0 ? 'Quitar Banda' : '+ Agregar REST'}
              </button>
            </div>
          </>
        )}

        {tab === 'CONTRAST' && (
          <>
            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('tr')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">
                TR <span className="param-unit">(ms · min {metrics.minTrMs})</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={3}
                max={15000}
                step={isGRE ? 1 : 50}
                value={p.tr}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, tr: Math.max(3, Number(e.target.value) || 100) }))}
                disabled={disabled}
                data-testid="param-tr"
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('te')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">
                TE <span className="param-unit">(ms · min {metrics.minTeMs})</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={1}
                max={250}
                step={isGRE ? 0.5 : 2}
                value={p.te}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, te: Math.max(1, Number(e.target.value) || 10) }))}
                disabled={disabled}
                data-testid="param-te"
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('ti')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">
                TI (Inversión) <span className="param-unit">(ms)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={0}
                max={4000}
                step={25}
                value={p.ti}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, ti: Math.max(0, Number(e.target.value) || 0) }))}
                disabled={disabled || !isIR}
                data-testid="param-ti"
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('flipAngle')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">
                Flip Angle <span className="param-unit">(°)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={5}
                max={180}
                value={p.flipAngle}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, flipAngle: Math.max(5, Math.min(180, Number(e.target.value) || 90)) }))
                }
                disabled={disabled}
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('turboFactor')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">Turbo Factor (ETL)</span>
              <input
                type="number"
                className="input input-mono"
                min={1}
                max={48}
                value={p.turboFactor}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, turboFactor: Math.max(1, Math.min(48, Number(e.target.value) || 1)) }))
                }
                disabled={disabled || !isTSE}
              />
            </div>

            <div className="param-row">
              <span className="param-label">
                Echo Spacing <span className="param-unit">(ms)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={4}
                max={25}
                step={0.5}
                value={p.echoSpacing}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, echoSpacing: Number(e.target.value) || 10 }))}
                disabled={disabled || !isTSE}
              />
            </div>

            <div className="param-row">
              <span className="param-label">
                Refocusing Angle <span className="param-unit">(°)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={90}
                max={180}
                step={5}
                value={p.refocusingAngle}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, refocusingAngle: Number(e.target.value) || 180 }))}
                disabled={disabled || !isTSE}
              />
            </div>

            <div className="param-row">
              <span className="param-label">Supresión Grasa</span>
              <select
                className="select"
                value={p.fatSuppression}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, fatSuppression: e.target.value as FatSuppressionType }))
                }
                disabled={disabled}
              >
                <option value="NONE">Ninguna (OFF)</option>
                <option value="SPIR">SPIR</option>
                <option value="SPAIR">SPAIR</option>
                <option value="STIR">STIR</option>
                <option value="WATER_EXCITATION">Water Excitation</option>
                <option value="DIXON">Dixon (Aprox. Agua)</option>
              </select>
            </div>
          </>
        )}

        {tab === 'RESOLUTION' && (
          <>
            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('matrixFreq')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">Matriz Frecuencia</span>
              <input
                type="number"
                className="input input-mono"
                min={64}
                max={512}
                step={16}
                value={p.matrixFreq}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, matrixFreq: Math.max(64, Math.min(512, Number(e.target.value) || 256)) }))
                }
                disabled={disabled}
                data-testid="param-matrix-freq"
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('matrixFreq')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">Matriz Fase</span>
              <input
                type="number"
                className="input input-mono"
                min={64}
                max={512}
                step={16}
                value={p.matrixPhase}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, matrixPhase: Math.max(64, Math.min(512, Number(e.target.value) || 224)) }))
                }
                disabled={disabled}
                data-testid="param-matrix-phase"
              />
            </div>

            <div className="param-row">
              <span className="param-label">Matriz Reconstrucción</span>
              <select
                className="select"
                value={p.reconMatrix}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, reconMatrix: Number(e.target.value) }))}
                disabled={disabled}
              >
                <option value={128}>128 × 128</option>
                <option value={256}>256 × 256</option>
                <option value={512}>512 × 512 (Zero-fill)</option>
              </select>
            </div>

            <div className="param-row">
              <span className="param-label">
                Scan Percentage <span className="param-unit">(%)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={50}
                max={100}
                step={5}
                value={p.scanPercentage}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, scanPercentage: Number(e.target.value) || 85 }))}
                disabled={disabled}
              />
            </div>

            <div className="param-row">
              <span className="param-label">Halfscan (Partial Fourier)</span>
              <input
                type="number"
                className="input input-mono"
                min={0.6}
                max={1.0}
                step={0.05}
                value={p.halfscan}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, halfscan: Math.max(0.6, Math.min(1.0, Number(e.target.value) || 1)) }))
                }
                disabled={disabled}
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('bandwidthHzPx')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">
                Bandwidth <span className="param-unit">(Hz/px)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={80}
                max={2000}
                step={20}
                value={p.bandwidthHzPx}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, bandwidthHzPx: Math.max(80, Number(e.target.value) || 220) }))
                }
                disabled={disabled}
              />
            </div>
          </>
        )}

        {tab === 'ACCELERATION' && (
          <>
            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('senseFactor')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">SENSE (Aprox. educativa)</span>
              <input
                type="number"
                className="input input-mono"
                min={1.0}
                max={4.0}
                step={0.2}
                value={p.senseFactor}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, senseFactor: Math.max(1, Math.min(4, Number(e.target.value) || 1)) }))
                }
                disabled={disabled}
              />
            </div>

            <div className="param-row">
              <span className="param-label">Compressed SENSE (Aprox.)</span>
              <input
                type="checkbox"
                checked={p.compressedSense}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, compressedSense: e.target.checked }))}
                disabled={disabled}
              />
            </div>

            <div
              className="param-row"
              onMouseEnter={() => setHoveredKey('nsa')}
              onMouseLeave={() => setHoveredKey(null)}
            >
              <span className="param-label">NSA / NEX</span>
              <input
                type="number"
                className="input input-mono"
                min={1}
                max={8}
                step={1}
                value={p.nsa}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, nsa: Math.max(1, Math.min(8, Number(e.target.value) || 1)) }))
                }
                disabled={disabled}
                data-testid="param-nsa"
              />
            </div>
          </>
        )}

        {tab === 'DIFFUSION' && (
          <>
            <div className="param-row">
              <span className="param-label">Valores b (s/mm²)</span>
              <select
                className="select"
                value={p.bValues.join(',')}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    bValues: e.target.value.split(',').map(Number),
                  }))
                }
                disabled={disabled || !isDWI}
              >
                <option value="0,500">0, 500</option>
                <option value="0,1000">0, 1000 (Estándar)</option>
                <option value="0,500,1000">0, 500, 1000</option>
                <option value="0,1000,2000">0, 1000, 2000</option>
              </select>
            </div>
            <div className="param-row">
              <span className="param-label">Direcciones difusión</span>
              <select
                className="select"
                value={p.diffusionDirections}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, diffusionDirections: Number(e.target.value) }))}
                disabled={disabled || !isDWI}
              >
                <option value={3}>3 (Traza isotrópica)</option>
                <option value={6}>6</option>
                <option value={12}>12</option>
              </select>
            </div>
            <div className="param-row">
              <span className="param-label">EPI Factor</span>
              <input
                type="number"
                className="input input-mono"
                min={15}
                max={95}
                value={p.epiFactor}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, epiFactor: Number(e.target.value) || 45 }))}
                disabled={disabled || !isDWI}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Calcular mapa ADC automático</span>
              <input
                type="checkbox"
                checked={p.computeAdc}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, computeAdc: e.target.checked }))}
                disabled={disabled || !isDWI}
              />
            </div>
          </>
        )}

        {tab === 'PHYSIOLOGY' && (
          <>
            <div className="param-row">
              <span className="param-label">Sincronización Cardíaca</span>
              <input
                type="checkbox"
                checked={p.cardiacGating}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, cardiacGating: e.target.checked }))}
                disabled={disabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">
                Frecuencia Cardíaca <span className="param-unit">(lpm)</span>
              </span>
              <input
                type="number"
                className="input input-mono"
                min={40}
                max={140}
                value={p.heartRateBpm}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, heartRateBpm: Number(e.target.value) || 70 }))}
                disabled={disabled || !p.cardiacGating}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Trigger Respiratorio</span>
              <input
                type="checkbox"
                checked={p.respiratoryTrigger}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, respiratoryTrigger: e.target.checked }))}
                disabled={disabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Apnea (Breath-hold)</span>
              <input
                type="checkbox"
                checked={p.breathHold}
                onChange={(e) => onUpdateParams((prev) => ({ ...prev, breathHold: e.target.checked }))}
                disabled={disabled}
              />
            </div>
          </>
        )}

        {tab === 'SAFETY' && (
          <>
            <div className="tooltip-card" style={{ borderColor: 'rgba(245, 158, 11, 0.45)' }}>
              <strong>Aviso de Seguridad Educativa</strong>
              Todas las estimaciones de SAR y PNS son modelos simplificados con fines docentes. No tienen validez clínica ni reemplazan la consola real.
            </div>
            <div className="param-row">
              <span className="param-label">Modo de Operación SAR</span>
              <select
                className="select"
                value={p.sarMode}
                onChange={(e) =>
                  onUpdateParams((prev) => ({ ...prev, sarMode: e.target.value as 'NORMAL' | 'FIRST_LEVEL' }))
                }
                disabled={disabled}
              >
                <option value="NORMAL">Normal (≤ {scanner.sarLimitNormalWkg} W/kg)</option>
                <option value="FIRST_LEVEL">Primer Nivel (≤ {scanner.sarLimitFirstLevelWkg} W/kg)</option>
              </select>
            </div>
            <div className="param-row">
              <span className="param-label">SAR Estimado</span>
              <span className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                {metrics.sarWkg.toFixed(2)} W/kg
              </span>
            </div>
            <div className="param-row">
              <span className="param-label">PNS Estimado</span>
              <span className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                {metrics.pnsPercent} %
              </span>
            </div>
            <div className="param-row">
              <span className="param-label">Gradiente Máximo Equipo</span>
              <span className="mono" style={{ textAlign: 'right' }}>
                {scanner.maxGradientMTm} mT/m · {scanner.maxSlewRateTmS} T/m/s
              </span>
            </div>
          </>
        )}

        {tab === 'ARTIFACTS' && (
          <>
            <div className="param-row">
              <span className="param-label">Simulación de Artefactos</span>
              <input
                type="checkbox"
                checked={p.artifacts.enabled}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    artifacts: { ...prev.artifacts, enabled: e.target.checked },
                  }))
                }
                disabled={disabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Movimiento / Ghosting ({p.artifacts.motionLevel}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={p.artifacts.motionLevel}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    artifacts: { ...prev.artifacts, motionLevel: Number(e.target.value) },
                  }))
                }
                disabled={disabled || !p.artifacts.enabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Gibbs / Truncación ({p.artifacts.gibbsLevel}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={p.artifacts.gibbsLevel}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    artifacts: { ...prev.artifacts, gibbsLevel: Number(e.target.value) },
                  }))
                }
                disabled={disabled || !p.artifacts.enabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Susceptibilidad / EPI ({p.artifacts.susceptibilityLevel}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={p.artifacts.susceptibilityLevel}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    artifacts: { ...prev.artifacts, susceptibilityLevel: Number(e.target.value) },
                  }))
                }
                disabled={disabled || !p.artifacts.enabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Inhomogeneidad B0/B1 ({p.artifacts.b0Inhomogeneity}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={p.artifacts.b0Inhomogeneity}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    artifacts: { ...prev.artifacts, b0Inhomogeneity: Number(e.target.value) },
                  }))
                }
                disabled={disabled || !p.artifacts.enabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Falla Supresión Grasa ({p.artifacts.fatSatFailure}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={p.artifacts.fatSatFailure}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    artifacts: { ...prev.artifacts, fatSatFailure: Number(e.target.value) },
                  }))
                }
                disabled={disabled || !p.artifacts.enabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Desplazamiento Químico (Tipo 1)</span>
              <input
                type="checkbox"
                checked={p.artifacts.chemicalShiftEnabled}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    artifacts: { ...prev.artifacts, chemicalShiftEnabled: e.target.checked },
                  }))
                }
                disabled={disabled || !p.artifacts.enabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Forzar Aliasing (Fold-over)</span>
              <input
                type="checkbox"
                checked={p.artifacts.aliasingEnabled}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    artifacts: { ...prev.artifacts, aliasingEnabled: e.target.checked },
                  }))
                }
                disabled={disabled || !p.artifacts.enabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Artefacto Metálico</span>
              <input
                type="checkbox"
                checked={p.artifacts.metalArtifact}
                onChange={(e) =>
                  onUpdateParams((prev) => ({
                    ...prev,
                    artifacts: { ...prev.artifacts, metalArtifact: e.target.checked },
                  }))
                }
                disabled={disabled || !p.artifacts.enabled}
              />
            </div>
            <div className="param-row">
              <span className="param-label">Zipper RF / Spike (Espacio K)</span>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input
                    type="checkbox"
                    checked={p.artifacts.zipperArtifact}
                    onChange={(e) =>
                      onUpdateParams((prev) => ({
                        ...prev,
                        artifacts: { ...prev.artifacts, zipperArtifact: e.target.checked },
                      }))
                    }
                    disabled={disabled || !p.artifacts.enabled}
                  />
                  Zipper
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input
                    type="checkbox"
                    checked={p.artifacts.spikeArtifact}
                    onChange={(e) =>
                      onUpdateParams((prev) => ({
                        ...prev,
                        artifacts: { ...prev.artifacts, spikeArtifact: e.target.checked },
                      }))
                    }
                    disabled={disabled || !p.artifacts.enabled}
                  />
                  Spike
                </label>
              </div>
            </div>
          </>
        )}

        {/* Educational Hover Tooltip Card */}
        {tooltip && (
          <div className="tooltip-card" style={{ marginTop: 6 }}>
            <strong>
              <HelpCircle size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {tooltip.title}
            </strong>
            <div style={{ marginBottom: 3 }}>{tooltip.meaning}</div>
            <div>
              <span style={{ color: '#38bdf8' }}>↑ Aumentar:</span> {tooltip.increaseEffect}
            </div>
            <div>
              <span style={{ color: '#fbbf24' }}>↓ Disminuir:</span> {tooltip.decreaseEffect}
            </div>
          </div>
        )}
      </div>

      {/* Warnings & Constraints Panel */}
      <div className="warnings-box" data-testid="warnings-panel">
        {metrics.warnings.length === 0 ? (
          <div style={{ fontSize: 10.5, color: '#22c55e' }}>
            ✓ Parámetros y restricciones dentro de límites operativos simulados.
          </div>
        ) : (
          metrics.warnings.map((w) => (
            <div key={w.code} className={`warning-item ${w.severity}`}>
              {w.message}
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
