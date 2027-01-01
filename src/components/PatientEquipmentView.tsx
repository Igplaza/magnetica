import React, { useState } from 'react';
import { Check, Upload } from 'lucide-react';
import type {
  CoilType,
  FieldStrength,
  PatientPosition,
  PatientRecord,
  ScannerConfig,
  VolumeData,
} from '../types/mri';
import { importLocalVolume } from '../anatomy/volumeLoader';

interface PatientEquipmentViewProps {
  patient: PatientRecord;
  onPatientChange: (p: PatientRecord) => void;
  scanner: ScannerConfig;
  onScannerChange: (s: ScannerConfig) => void;
  activeVolume: VolumeData;
  onSwitchVolume: (
    kind:
      | 'BRAIN_REAL'
      | 'CSPINE'
      | 'LSPINE'
      | 'SHOULDER'
      | 'ELBOW'
      | 'WRIST'
      | 'HAND'
      | 'ABDOMEN'
      | 'PROSTATE'
      | 'KNEE'
      | 'ANKLE'
      | 'FOOT'
      | 'BRAIN_PHANTOM'
      | 'QA'
  ) => void;
  onImportVolume: (vol: VolumeData) => void;
  onGoToConsole: () => void;
}

const COILS: CoilType[] = [
  'dStream HeadNeck 20ch',
  'dStream Head 32ch',
  'dStream Spine 16ch',
  'dStream Torso 32ch',
  'dStream Shoulder 8ch',
  'dStream Flex-M / Elbow 8ch',
  'dStream Wrist / Hand 8ch',
  'dStream Knee 16ch',
  'dStream Ankle / Foot 8ch',
];

export const PatientEquipmentView: React.FC<PatientEquipmentViewProps> = ({
  patient,
  onPatientChange,
  scanner,
  onScannerChange,
  activeVolume,
  onSwitchVolume,
  onImportVolume,
  onGoToConsole,
}) => {
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImportStatus('Cargando volumen local...');
    try {
      const vol = await importLocalVolume(files);
      onImportVolume(vol);
      setImportStatus(`✓ Volumen cargado localmente: ${vol.name}`);
    } catch (err) {
      setImportStatus(`Error al importar: ${err instanceof Error ? err.message : String(err)}`);
    }
    e.target.value = '';
  };

  return (
    <div className="subview-container" data-testid="patient-equipment-view">
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, maxWidth: 1240, margin: '0 auto' }}>
        {/* Patient Registration */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 className="section-title">Registro de Paciente Ficticio y Posicionamiento</h2>

          <div className="param-row">
            <span className="param-label">Nombre ficticio</span>
            <input
              className="input"
              value={patient.name}
              onChange={(e) => onPatientChange({ ...patient, name: e.target.value })}
              data-testid="patient-name-input"
            />
          </div>

          <div className="param-row">
            <span className="param-label">ID / Historia Clínica ficticia</span>
            <input
              className="input input-mono"
              value={patient.patientId}
              onChange={(e) => onPatientChange({ ...patient, patientId: e.target.value })}
              data-testid="patient-id-input"
            />
          </div>

          <div className="param-row">
            <span className="param-label">Edad (años)</span>
            <input
              type="number"
              className="input input-mono"
              min={1}
              max={110}
              value={patient.age}
              onChange={(e) => onPatientChange({ ...patient, age: Number(e.target.value) || 30 })}
            />
          </div>

          <div className="param-row">
            <span className="param-label">Peso (kg) / Altura (cm)</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="number"
                className="input input-mono"
                value={patient.weightKg}
                onChange={(e) => onPatientChange({ ...patient, weightKg: Number(e.target.value) || 70 })}
              />
              <input
                type="number"
                className="input input-mono"
                value={patient.heightCm}
                onChange={(e) => onPatientChange({ ...patient, heightCm: Number(e.target.value) || 170 })}
              />
            </div>
          </div>

          <div className="param-row">
            <span className="param-label">Posición en camilla</span>
            <select
              className="select"
              value={patient.position}
              onChange={(e) => onPatientChange({ ...patient, position: e.target.value as PatientPosition })}
              data-testid="patient-position-select"
            >
              <option value="HFS">HFS — Head First Supine</option>
              <option value="HFP">HFP — Head First Prone</option>
              <option value="FFS">FFS — Feet First Supine</option>
              <option value="FFP">FFP — Feet First Prone</option>
            </select>
          </div>

          <div className="param-row">
            <span className="param-label">Desplazamiento Isocentro Z (mm)</span>
            <input
              type="number"
              className="input input-mono"
              min={-60}
              max={60}
              step={5}
              value={patient.isocenterOffsetMm}
              onChange={(e) => onPatientChange({ ...patient, isocenterOffsetMm: Number(e.target.value) || 0 })}
            />
          </div>

          <div className="param-row">
            <span className="param-label">Descripción del Estudio</span>
            <input
              className="input"
              value={patient.studyDescription}
              onChange={(e) => onPatientChange({ ...patient, studyDescription: e.target.value })}
            />
          </div>

          <button className="btn btn-primary" style={{ marginTop: 6 }} onClick={onGoToConsole} data-testid="save-patient-go-console">
            <Check size={14} /> Confirmar Paciente e ir a Consola
          </button>
        </div>

        {/* Scanner, Coil & Volume Selection */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 className="section-title">Configuración de Equipo y Bobina</h2>

            <div className="param-row">
              <span className="param-label">Campo Magnético B0</span>
              <select
                className="select"
                value={scanner.fieldStrength}
                onChange={(e) => {
                  const f = Number(e.target.value) as FieldStrength;
                  onScannerChange({
                    ...scanner,
                    fieldStrength: f,
                    modelName: f === 3.0 ? 'MAGNETICA Nova 3.0T (Simulado)' : 'MAGNETICA Core 1.5T (Simulado)',
                    maxGradientMTm: f === 3.0 ? 45 : 33,
                    maxSlewRateTmS: f === 3.0 ? 200 : 180,
                  });
                }}
              >
                <option value={1.5}>1.5 T — MAGNETICA Core 1.5T</option>
                <option value={3.0}>3.0 T — MAGNETICA Nova 3.0T</option>
              </select>
            </div>

            <div className="param-row">
              <span className="param-label">Bobina receptora</span>
              <select
                className="select"
                value={scanner.coil}
                onChange={(e) => onScannerChange({ ...scanner, coil: e.target.value as CoilType })}
              >
                {COILS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Interactive SVG Schematic of Magnet Bore, Table, Patient & Coil */}
            <div
              style={{
                marginTop: 4,
                padding: 10,
                background: '#0b0f15',
                borderRadius: 5,
                border: '1px solid var(--border-subtle)',
              }}
            >
              <svg viewBox="0 0 420 128" style={{ width: '100%', height: 118 }}>
                {/* Magnet gantry */}
                <rect x="210" y="6" width="160" height="92" rx="14" fill="#182230" stroke="#38bdf8" strokeWidth="1.5" />
                <rect x="225" y="24" width="130" height="56" rx="8" fill="#090d13" stroke="#283344" />
                <text x="290" y="18" fill="#38bdf8" fontSize="9.5" textAnchor="middle" fontFamily="JetBrains Mono">
                  B0 = {scanner.fieldStrength.toFixed(1)} T · ISOCENTRO
                </text>
                {/* Isocenter crosshair */}
                <line x1="290" y1="24" x2="290" y2="80" stroke="#facc15" strokeDasharray="3 3" strokeWidth="1" />
                {/* Table */}
                <rect x="30" y="68" width="320" height="10" rx="3" fill="#2c394b" />
                {/* Patient silhouette shifted by isocenter */}
                <g transform={`translate(${Math.max(-25, Math.min(25, patient.isocenterOffsetMm * 0.4))}, 0)`}>
                  {patient.position.startsWith('HF') ? (
                    <>
                      <circle cx="288" cy="52" r="12" fill="#64748b" stroke="#38bdf8" strokeWidth="1.5" />
                      <rect x="140" y="44" width="132" height="22" rx="10" fill="#475569" />
                    </>
                  ) : (
                    <>
                      <circle cx="145" cy="52" r="12" fill="#64748b" stroke="#38bdf8" strokeWidth="1.5" />
                      <rect x="162" y="44" width="132" height="22" rx="10" fill="#475569" />
                    </>
                  )}
                </g>
                <text x="20" y="118" fill="#94a3b8" fontSize="10" fontFamily="JetBrains Mono">
                  Posición: {patient.position} · Bobina: {scanner.coil}
                </text>
              </svg>
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 className="section-title">Volumen Anatómico 3D e Importación Local</h2>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              Volumen activo: <strong style={{ color: '#e2e8f0' }}>{activeVolume.name}</strong>
              <br />
              <span>{activeVolume.sourceLabel}</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                className={`btn ${activeVolume.id === 'magnetica-real-brain-chris-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('BRAIN_REAL')}
              >
                Cerebro Humano Real
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-real-cspine-full-v2' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('CSPINE')}
              >
                Columna Cervical Completa
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-real-lspine-full-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('LSPINE')}
              >
                Columna Lumbar Real
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-real-shoulder-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('SHOULDER')}
              >
                Hombro Humano Real
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-msk-elbow-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('ELBOW')}
              >
                Codo Anatómico 3D
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-msk-wrist-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('WRIST')}
              >
                Muñeca Anatómica 3D
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-msk-hand-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('HAND')}
              >
                Mano Anatómica 3D
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-real-abdomen-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('ABDOMEN')}
              >
                Abdomen Completo Real
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-real-pelvis-full-v2' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('PROSTATE')}
              >
                Pelvis + Próstata Real
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-msk-knee-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('KNEE')}
              >
                Rodilla Anatómica 3D
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-msk-ankle-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('ANKLE')}
              >
                Tobillo Anatómico 3D
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-msk-foot-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('FOOT')}
              >
                Pie Completo 3D
              </button>
              <button
                className={`btn ${activeVolume.id === 'magnetica-qa-phantom-v1' ? 'btn-primary' : ''}`}
                onClick={() => onSwitchVolume('QA')}
              >
                Fantoma QA Asimétrico
              </button>
            </div>

            <label className="btn" style={{ cursor: 'pointer', justifyContent: 'center' }}>
              <Upload size={13} /> Importar NIfTI (.nii / .nii.gz) o Serie DICOM (.dcm) local
              <input
                type="file"
                multiple
                accept=".nii,.gz,.dcm"
                style={{ display: 'none' }}
                onChange={handleFileImport}
              />
            </label>
            {importStatus && <div style={{ fontSize: 11, color: '#38bdf8' }}>{importStatus}</div>}
          </div>
        </div>
      </div>
    </div>
  );
};
