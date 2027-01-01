import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  FolderOpen,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  ProtocolTemplate,
  ScannerConfig,
  SequenceItem,
  SequenceType,
} from '../types/mri';
import { computeDynamicMetrics, formatDuration } from '../physics/mriPhysics';

interface ProtocolSidebarProps {
  protocols: ProtocolTemplate[];
  activeProtocolId: string;
  onSelectProtocol: (id: string) => void;
  onRestoreProtocols: () => void;
  onImportProtocolJson: (jsonText: string) => void;
  sequences: SequenceItem[];
  selectedSeqId: string | null;
  onSelectSeq: (id: string) => void;
  onAddSequence: (type: SequenceType) => void;
  onDuplicateSeq: (id: string) => void;
  onDeleteSeq: (id: string) => void;
  onMoveSeq: (id: string, dir: -1 | 1) => void;
  onCopyGeometryFromSelected: (targetId: string) => void;
  scanner: ScannerConfig;
  isScanning: boolean;
}

const ADDABLE_SEQUENCES: { type: SequenceType; label: string }[] = [
  { type: 'SURVEY', label: 'Survey / Localizer' },
  { type: 'T1_SE', label: 'T1 Spin Echo' },
  { type: 'T2_TSE', label: 'T2 Turbo Spin Echo' },
  { type: 'PD_TSE', label: 'PD Turbo Spin Echo' },
  { type: 'PD_FS', label: 'PD FatSat (SPAIR MSK)' },
  { type: 'FLAIR', label: 'T2 FLAIR' },
  { type: 'STIR', label: 'STIR (Supresión Grasa IR)' },
  { type: 'THRIVE_LAVA', label: 'THRIVE / LAVA 3D T1 FatSat' },
  { type: 'DIXON', label: 'mDIXON / LAVA-Flex (In/Out/W/F)' },
  { type: 'DWI', label: 'DWI EPI (+ADC)' },
  { type: 'GRE_FFE', label: 'GRE / FFE (T2*)' },
  { type: 'BSSFP', label: 'Balanced SSFP (bFFE)' },
  { type: 'T1_3D', label: 'T1 3D FFE' },
  { type: 'TOF_MRA', label: '3D TOF Angio-RM' },
  { type: 'SWI', label: 'SWI Susceptibilidad' },
];

export const ProtocolSidebar: React.FC<ProtocolSidebarProps> = ({
  protocols,
  activeProtocolId,
  onSelectProtocol,
  onRestoreProtocols,
  onImportProtocolJson,
  sequences,
  selectedSeqId,
  onSelectSeq,
  onAddSequence,
  onDuplicateSeq,
  onDeleteSeq,
  onMoveSeq,
  onCopyGeometryFromSelected,
  scanner,
  isScanning,
}) => {
  const [newSeqType, setNewSeqType] = useState<SequenceType>('T2_TSE');

  const durations = sequences.map((s) => computeDynamicMetrics(s.type, s.params, scanner).scanTimeSec);
  const totalSec = durations.reduce((acc, d) => acc + d, 0);

  const handleExportProtocol = () => {
    const payload = {
      name: `Protocolo Exportado (${scanner.fieldStrength}T)`,
      exportedAt: new Date().toISOString(),
      sequences: sequences.map((s) => ({
        name: s.name,
        type: s.type,
        params: s.params,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `magnetica_protocolo_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="sidebar-left">
      <div className="panel-header">
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 2,
              background: '#00a8e8',
              display: 'inline-block',
            }}
          />
          ExamCard · Cola
        </span>
        <span className="mono" style={{ color: '#00a8e8' }}>
          {formatDuration(totalSec)}
        </span>
      </div>

      {/* Protocol selector */}
      <div style={{ padding: 8, borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <select
          className="select"
          value={activeProtocolId}
          onChange={(e) => onSelectProtocol(e.target.value)}
          disabled={isScanning}
          data-testid="protocol-select"
        >
          {protocols.map((p) => (
            <option key={p.id} value={p.id} disabled={!p.available}>
              {p.name}
            </option>
          ))}
        </select>

        <div style={{ display: 'flex', gap: 4 }}>
          <button className="btn" style={{ flex: 1, padding: '3px 6px', fontSize: 10.5 }} onClick={handleExportProtocol} title="Exportar ExamCard JSON">
            <Download size={12} /> Exportar
          </button>
          <label className="btn" style={{ flex: 1, padding: '3px 6px', fontSize: 10.5, cursor: 'pointer' }} title="Importar ExamCard JSON">
            <FolderOpen size={12} /> Importar
            <input
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const text = await file.text();
                  onImportProtocolJson(text);
                }
                e.target.value = '';
              }}
            />
          </label>
          <button className="btn" style={{ padding: '3px 6px', fontSize: 10.5 }} onClick={onRestoreProtocols} title="Restaurar ExamCard por defecto">
            <RotateCcw size={12} />
          </button>
        </div>
      </div>

      {/* Sequence Queue (Philips ExamCard List) */}
      <div className="seq-list" data-testid="sequence-queue">
        {sequences.map((seq, idx) => {
          const isSelected = seq.id === selectedSeqId;
          const st = seq.params.stacks[seq.params.activeStackIndex] ?? seq.params.stacks[0];
          const isDone = seq.status === 'COMPLETED';
          return (
            <div
              key={seq.id}
              className={`seq-item ${isSelected ? 'selected' : ''} ${isDone ? 'completed' : ''}`}
              onClick={() => onSelectSeq(seq.id)}
              data-testid={`seq-item-${idx}`}
            >
              <div className="seq-item-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span className={`status-dot ${seq.status}`} title={seq.status} />
                  <span className="seq-item-name">
                    {idx + 1}. {seq.name}
                  </span>
                </div>
                <span className="mono" style={{ fontSize: 10, color: isDone ? '#10b981' : '#9aa5b4', flexShrink: 0 }}>
                  {isDone ? '✓ ' : ''}
                  {formatDuration(durations[idx])}
                </span>
              </div>

              <div className="seq-item-meta">
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span className="mono" style={{ color: '#00a8e8', fontSize: 9.5, fontWeight: 700 }}>
                    {st.orientation.slice(0, 3)}
                  </span>
                  <span>
                    {st.numSlices}c · {st.sliceThickness}mm
                  </span>
                  {seq.params.linkedGeometryFromId && (
                    <span
                      style={{
                        fontSize: 8.5,
                        padding: '0 4px',
                        borderRadius: 2,
                        background: 'rgba(255, 198, 0, 0.16)',
                        color: '#ffc600',
                        fontWeight: 700,
                      }}
                      title="Geometría vinculada (GeoLink)"
                    >
                      GeoLink
                    </span>
                  )}
                </span>
                <div style={{ display: 'flex', gap: 2 }} onClick={(e) => e.stopPropagation()}>
                  {selectedSeqId && selectedSeqId !== seq.id && (
                    <button
                      className="btn-icon"
                      title="Copiar geometría desde la secuencia seleccionada hacia esta"
                      onClick={() => onCopyGeometryFromSelected(seq.id)}
                    >
                      <Link2 size={11} />
                    </button>
                  )}
                  <button
                    className="btn-icon"
                    title="Subir en cola"
                    disabled={idx === 0 || isScanning}
                    onClick={() => onMoveSeq(seq.id, -1)}
                  >
                    <ArrowUp size={11} />
                  </button>
                  <button
                    className="btn-icon"
                    title="Bajar en cola"
                    disabled={idx === sequences.length - 1 || isScanning}
                    onClick={() => onMoveSeq(seq.id, 1)}
                  >
                    <ArrowDown size={11} />
                  </button>
                  <button
                    className="btn-icon"
                    title="Duplicar secuencia"
                    disabled={isScanning}
                    onClick={() => onDuplicateSeq(seq.id)}
                  >
                    <Copy size={11} />
                  </button>
                  <button
                    className="btn-icon"
                    title="Eliminar secuencia"
                    disabled={sequences.length <= 1 || isScanning}
                    onClick={() => onDeleteSeq(seq.id)}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add sequence footer */}
      <div
        style={{
          padding: 8,
          borderTop: '1px solid var(--border-subtle)',
          background: 'var(--bg-panel-alt)',
          display: 'flex',
          gap: 5,
        }}
      >
        <select
          className="select"
          value={newSeqType}
          onChange={(e) => setNewSeqType(e.target.value as SequenceType)}
          disabled={isScanning}
        >
          {ADDABLE_SEQUENCES.map((s) => (
            <option key={s.type} value={s.type}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          className="btn btn-primary"
          style={{ padding: '4px 8px' }}
          disabled={isScanning}
          onClick={() => onAddSequence(newSeqType)}
          title="Agregar secuencia a la cola"
        >
          <Plus size={13} />
        </button>
      </div>
    </aside>
  );
};
