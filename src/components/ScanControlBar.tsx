import React from 'react';
import { FastForward, FileText, Pause, Play, RotateCw, Square } from 'lucide-react';
import type { ScanSpeed } from '../types/mri';
import { formatDuration } from '../physics/mriPhysics';

interface ScanControlBarProps {
  isScanning: boolean;
  isPaused: boolean;
  phaseLabel: string;
  progressPercent: number;
  remainingSec: number;
  speed: ScanSpeed;
  onSpeedChange: (speed: ScanSpeed) => void;
  onStartScan: () => void;
  onRunAllPending: () => void;
  onTogglePause: () => void;
  onStopScan: () => void;
  onRepeatSelected: () => void;
  onExportReport: () => void;
  canStart: boolean;
  pendingCount: number;
  acquiredCount: number;
  hasBlockingError: boolean;
  selectedSeqName: string;
}

const SPEED_OPTIONS: { value: ScanSpeed; label: string }[] = [
  { value: 1, label: '1× Real' },
  { value: 2, label: '2×' },
  { value: 5, label: '5×' },
  { value: 10, label: '10×' },
  { value: 30, label: '30×' },
  { value: 0, label: 'Instantáneo' },
];

export const ScanControlBar: React.FC<ScanControlBarProps> = ({
  isScanning,
  isPaused,
  phaseLabel,
  progressPercent,
  remainingSec,
  speed,
  onSpeedChange,
  onStartScan,
  onRunAllPending,
  onTogglePause,
  onStopScan,
  onRepeatSelected,
  onExportReport,
  canStart,
  pendingCount,
  acquiredCount,
  hasBlockingError,
  selectedSeqName,
}) => {
  return (
    <footer className="bottombar">
      <div className="scan-actions">
        <button
          className="btn btn-success"
          disabled={!canStart || isScanning || hasBlockingError}
          onClick={onStartScan}
          data-testid="start-scan-btn"
          title={hasBlockingError ? 'Corrija errores críticos en parámetros antes de adquirir' : 'Iniciar adquisición de secuencia seleccionada'}
        >
          <Play size={13} />
          Start Scan
        </button>
        <button
          className="btn btn-primary"
          disabled={isScanning || pendingCount === 0}
          onClick={onRunAllPending}
          data-testid="run-all-btn"
          title={`Ejecutar automáticamente las ${pendingCount} secuencias pendientes del ExamCard`}
        >
          <FastForward size={13} />
          Auto Cola ({pendingCount})
        </button>
        <button
          className="btn"
          disabled={!isScanning}
          onClick={onTogglePause}
          data-testid="pause-scan-btn"
        >
          <Pause size={13} />
          {isPaused ? 'Reanudar' : 'Pause'}
        </button>
        <button
          className="btn btn-danger"
          disabled={!isScanning}
          onClick={onStopScan}
          data-testid="stop-scan-btn"
        >
          <Square size={12} />
          Stop
        </button>
        <button
          className="btn"
          disabled={!canStart || isScanning}
          onClick={onRepeatSelected}
          title="Duplicar y preparar repetición de la secuencia seleccionada"
          data-testid="repeat-seq-btn"
        >
          <RotateCw size={12} />
          Repetir
        </button>
      </div>

      <div className="progress-section">
        <div className="progress-meta">
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <strong>{selectedSeqName || 'Sin secuencia'}</strong> · {phaseLabel}
          </span>
          <span className="mono" style={{ flexShrink: 0, marginLeft: 8 }}>
            {Math.round(progressPercent)}% · {formatDuration(remainingSec)}
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }} />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <button
          className="btn"
          disabled={acquiredCount === 0 || isScanning}
          onClick={onExportReport}
          data-testid="export-report-btn"
          title="Exportar informe HTML imprimible con parámetros, métricas y capturas del estudio"
          style={{ padding: '4px 8px', fontSize: 11 }}
        >
          <FileText size={12} /> Informe ({acquiredCount})
        </button>
        <select
          className="select"
          style={{ width: 96 }}
          value={speed}
          onChange={(e) => onSpeedChange(Number(e.target.value) as ScanSpeed)}
          data-testid="scan-speed-select"
          title="Velocidad de simulación"
        >
          {SPEED_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </footer>
  );
};
