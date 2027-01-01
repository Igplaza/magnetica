import React from 'react';
import {
  Activity,
  Box,
  GraduationCap,
  Grid2x2,
  Monitor,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import type {
  AppViewMode,
  DynamicMetrics,
  FieldStrength,
  PatientRecord,
  ScannerConfig,
} from '../types/mri';
import { formatDuration } from '../physics/mriPhysics';

interface TopBarProps {
  patient: PatientRecord;
  scanner: ScannerConfig;
  onFieldChange: (field: FieldStrength) => void;
  totalRemainingSec: number;
  scanStatusText: string;
  activeMetrics: DynamicMetrics | null;
  viewMode: AppViewMode;
  onViewModeChange: (mode: AppViewMode) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  patient,
  scanner,
  onFieldChange,
  totalRemainingSec,
  scanStatusText,
  activeMetrics,
  viewMode,
  onViewModeChange,
}) => {
  const sar = activeMetrics?.sarWkg ?? 0;
  const pns = activeMetrics?.pnsPercent ?? 0;
  const sarClass = sar > scanner.sarLimitNormalWkg ? 'err' : sar > 1.5 ? 'warn' : 'ok';

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <div className="brand-logo">M</div>
        <div className="brand-title">
          <h1>MAGNETICA</h1>
          <span>MR Workspace · Sim</span>
        </div>
      </div>

      <div className="topbar-info-strip">
        <div className="info-chip" style={{ maxWidth: 155 }}>
          <span className="info-chip-label">Paciente · {patient.position}</span>
          <span className="info-chip-value" data-testid="topbar-patient-name">
            {patient.name} ({patient.age}a)
          </span>
        </div>

        <div className="info-chip" style={{ maxWidth: 165 }}>
          <span className="info-chip-label">ExamCard / Estudio</span>
          <span className="info-chip-value">{patient.studyDescription}</span>
        </div>

        <div className="info-chip" style={{ flexShrink: 0 }}>
          <span className="info-chip-label">B0</span>
          <div style={{ display: 'flex', gap: 2 }}>
            {([1.5, 3.0] as FieldStrength[]).map((f) => (
              <button
                key={f}
                className={`btn ${scanner.fieldStrength === f ? 'btn-primary' : ''}`}
                style={{ padding: '1px 5px', fontSize: 10, whiteSpace: 'nowrap' }}
                onClick={() => onFieldChange(f)}
                data-testid={`field-btn-${f}`}
              >
                {f.toFixed(1)}T
              </button>
            ))}
          </div>
        </div>

        <div className="info-chip" style={{ maxWidth: 135 }}>
          <span className="info-chip-label">Bobina dStream</span>
          <span className="info-chip-value">{scanner.coil.replace('dStream ', '')}</span>
        </div>

        <div className="info-chip" style={{ flexShrink: 0 }}>
          <span className="info-chip-label">Cola</span>
          <span className="info-chip-value mono" style={{ color: '#00a8e8' }}>
            {scanStatusText} · {formatDuration(totalRemainingSec)}
          </span>
        </div>

        <div
          className={`safety-pill ${sarClass}`}
          title="Estimaciones exclusivamente educativas sin validez clínica"
        >
          <ShieldAlert size={12} />
          <span>
            SAR {sar.toFixed(2)} · PNS {pns}%
          </span>
          <span className="badge-edu" style={{ fontSize: 8, padding: '0 3px' }}>
            EDU
          </span>
        </div>
      </div>

      <nav className="topbar-nav" aria-label="Navegación principal">
        <button
          className={`nav-btn ${viewMode === 'CONSOLE' ? 'active' : ''}`}
          onClick={() => onViewModeChange('CONSOLE')}
          data-testid="nav-console"
        >
          <Monitor size={13} />
          Consola
        </button>
        <button
          className={`nav-btn ${viewMode === 'VOLUME_VIEW' ? 'active' : ''}`}
          onClick={() => onViewModeChange('VOLUME_VIEW')}
          data-testid="nav-volume-view"
          title="VolumeView 3D: reconstrucción multiplanar oblicua en los 3 planos (MPR / MIP / MinIP / Slab)"
        >
          <Box size={13} />
          VolumeView
        </button>
        <button
          className={`nav-btn ${viewMode === 'KSPACE' ? 'active' : ''}`}
          onClick={() => onViewModeChange('KSPACE')}
          data-testid="nav-kspace"
        >
          <Grid2x2 size={13} />
          Espacio K
        </button>
        <button
          className={`nav-btn ${viewMode === 'TEACHING' ? 'active' : ''}`}
          onClick={() => onViewModeChange('TEACHING')}
          data-testid="nav-teaching"
        >
          <GraduationCap size={13} />
          Docente
        </button>
        <button
          className={`nav-btn ${viewMode === 'PATIENT' ? 'active' : ''}`}
          onClick={() => onViewModeChange('PATIENT')}
          data-testid="nav-patient"
        >
          <UserCog size={13} />
          Paciente
        </button>
      </nav>
    </header>
  );
};

export { Activity };
