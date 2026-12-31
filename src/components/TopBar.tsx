import React from 'react';
import {
  Activity,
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
          <span>MRI Simulation Workstation</span>
        </div>
      </div>

      <div className="topbar-info-strip">
        <div className="info-chip" style={{ maxWidth: 185 }}>
          <span className="info-chip-label">Paciente ({patient.patientId})</span>
          <span className="info-chip-value" data-testid="topbar-patient-name">
            {patient.name} · {patient.age}a · {patient.position}
          </span>
        </div>

        <div className="info-chip" style={{ maxWidth: 195 }}>
          <span className="info-chip-label">Estudio</span>
          <span className="info-chip-value">{patient.studyDescription}</span>
        </div>

        <div className="info-chip">
          <span className="info-chip-label">Campo B0</span>
          <div style={{ display: 'flex', gap: 3 }}>
            {([1.5, 3.0] as FieldStrength[]).map((f) => (
              <button
                key={f}
                className={`btn ${scanner.fieldStrength === f ? 'btn-primary' : ''}`}
                style={{ padding: '1px 6px', fontSize: 10.5 }}
                onClick={() => onFieldChange(f)}
                data-testid={`field-btn-${f}`}
              >
                {f.toFixed(1)} T
              </button>
            ))}
          </div>
        </div>

        <div className="info-chip" style={{ maxWidth: 165 }}>
          <span className="info-chip-label">Bobina</span>
          <span className="info-chip-value">{scanner.coil}</span>
        </div>

        <div className="info-chip">
          <span className="info-chip-label">Estado / Restante</span>
          <span className="info-chip-value mono" style={{ color: '#38bdf8' }}>
            {scanStatusText} · {formatDuration(totalRemainingSec)}
          </span>
        </div>

        <div
          className={`safety-pill ${sarClass}`}
          title="Estimaciones exclusivamente educativas sin validez clínica"
        >
          <ShieldAlert size={13} />
          <span>
            SAR {sar.toFixed(2)} W/kg · PNS {pns}%
          </span>
          <span className="badge-edu" style={{ fontSize: 8.5, padding: '0 4px' }}>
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
          <Monitor size={14} />
          Consola
        </button>
        <button
          className={`nav-btn ${viewMode === 'KSPACE' ? 'active' : ''}`}
          onClick={() => onViewModeChange('KSPACE')}
          data-testid="nav-kspace"
        >
          <Grid2x2 size={14} />
          Espacio K
        </button>
        <button
          className={`nav-btn ${viewMode === 'TEACHING' ? 'active' : ''}`}
          onClick={() => onViewModeChange('TEACHING')}
          data-testid="nav-teaching"
        >
          <GraduationCap size={14} />
          Docente
        </button>
        <button
          className={`nav-btn ${viewMode === 'PATIENT' ? 'active' : ''}`}
          onClick={() => onViewModeChange('PATIENT')}
          data-testid="nav-patient"
        >
          <UserCog size={14} />
          Paciente / Equipo
        </button>
      </nav>
    </header>
  );
};

export { Activity };
