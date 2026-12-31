import React from 'react';
import { Pause, Play, RotateCw, Square } from 'lucide-react';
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
  onTogglePause: () => void;
  onStopScan: () => void;
  onRepeatSelected: () => void;
  canStart: boolean;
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
  onTogglePause,
  onStopScan,
  onRepeatSelected,
  canStart,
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
          <Play size={14} />
          Start Scan
        </button>
        <button
          className="btn"
          disabled={!isScanning}
          onClick={onTogglePause}
          data-testid="pause-scan-btn"
        >
          <Pause size={14} />
          {isPaused ? 'Reanudar' : 'Pause'}
        </button>
        <button
          className="btn btn-danger"
          disabled={!isScanning}
          onClick={onStopScan}
          data-testid="stop-scan-btn"
        >
          <Square size={13} />
          Stop
        </button>
        <button
          className="btn"
          disabled={!canStart || isScanning}
          onClick={onRepeatSelected}
          title="Duplicar y preparar repetición de la secuencia seleccionada"
          data-testid="repeat-seq-btn"
        >
          <RotateCw size={13} />
          Repetir
        </button>
      </div>

      <div className="progress-section">
        <div className="progress-meta">
          <span>
            <strong>{selectedSeqName || 'Sin secuencia'}</strong> · {phaseLabel}
          </span>
          <span className="mono">
            {Math.round(progressPercent)}% · Restante {formatDuration(remainingSec)}
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }} />
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 10.5, color: '#94a3b8' }}>Velocidad:</span>
        <select
          className="select"
          style={{ width: 112 }}
          value={speed}
          onChange={(e) => onSpeedChange(Number(e.target.value) as ScanSpeed)}
          data-testid="scan-speed-select"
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
