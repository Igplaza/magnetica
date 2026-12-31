import React, { useState } from 'react';
import { CheckCircle2, CircleAlert, Play } from 'lucide-react';
import type { DynamicMetrics, FieldStrength, SequenceItem } from '../types/mri';
import { TRAINING_EXERCISES } from '../teaching/exercises';

interface TeachingPanelProps {
  selectedSequence: SequenceItem | null;
  metrics: DynamicMetrics | null;
  field: FieldStrength;
  onGoToConsole: () => void;
  onPrepareExercise: (exerciseId: string) => void;
}

export const TeachingPanel: React.FC<TeachingPanelProps> = ({
  selectedSequence,
  metrics,
  field,
  onGoToConsole,
  onPrepareExercise,
}) => {
  const [activeExId, setActiveExId] = useState(TRAINING_EXERCISES[0].id);
  const exercise = TRAINING_EXERCISES.find((e) => e.id === activeExId) ?? TRAINING_EXERCISES[0];

  const evaluation =
    selectedSequence && metrics ? exercise.evaluate(selectedSequence, metrics, field) : null;

  return (
    <div className="subview-container" data-testid="teaching-panel">
      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 16 }}>
        <div className="card">
          <h2 className="section-title">Ejercicios Guiados (Modo Docente)</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {TRAINING_EXERCISES.map((ex) => (
              <div
                key={ex.id}
                className={`seq-item ${ex.id === activeExId ? 'selected' : ''}`}
                onClick={() => setActiveExId(ex.id)}
              >
                <div className="seq-item-top">
                  <span className="seq-item-name">{ex.title}</span>
                  <span className="badge-edu">{ex.difficulty}</span>
                </div>
                <div style={{ fontSize: 10.5, color: '#94a3b8' }}>{ex.objective}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div>
              <h2 className="section-title" style={{ marginBottom: 4 }}>
                {exercise.title}
              </h2>
              <p style={{ margin: 0, color: '#cbd5e1', fontSize: 12 }}>{exercise.description}</p>
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button
                className="btn btn-primary"
                onClick={() => {
                  onPrepareExercise(exercise.id);
                  onGoToConsole();
                }}
              >
                <Play size={13} /> Cargar escenario en Consola
              </button>
            </div>
          </div>

          <div
            style={{
              padding: 10,
              borderRadius: 5,
              background: '#0f141c',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: 10.5, color: '#94a3b8' }}>Secuencia evaluada actualmente</div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>
                {selectedSequence ? `${selectedSequence.name} (${selectedSequence.type})` : 'Ninguna'} ·{' '}
                {field.toFixed(1)} T
              </div>
            </div>
            {evaluation && (
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 10.5, color: '#94a3b8' }}>Puntaje actual</div>
                <div
                  className="mono"
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    color: evaluation.passed ? '#22c55e' : '#38bdf8',
                  }}
                >
                  {evaluation.score}%
                </div>
              </div>
            )}
          </div>

          {evaluation && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {evaluation.checks.map((c) => (
                  <div
                    key={c.label}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '22px 1fr 160px 150px',
                      alignItems: 'center',
                      gap: 8,
                      padding: '7px 10px',
                      borderRadius: 4,
                      background: '#161d28',
                      border: `1px solid ${c.passed ? 'rgba(34, 197, 94, 0.35)' : 'rgba(245, 158, 11, 0.35)'}`,
                    }}
                  >
                    {c.passed ? (
                      <CheckCircle2 size={15} color="#22c55e" />
                    ) : (
                      <CircleAlert size={15} color="#f59e0b" />
                    )}
                    <span style={{ fontWeight: 600 }}>{c.label}</span>
                    <span className="mono" style={{ color: '#e2e8f0', fontSize: 11 }}>
                      Medido: {c.measured}
                    </span>
                    <span className="mono" style={{ color: '#94a3b8', fontSize: 11, textAlign: 'right' }}>
                      Meta: {c.target}
                    </span>
                  </div>
                ))}
              </div>

              <div className="tooltip-card">
                <strong>Evaluación Docente</strong>
                {evaluation.feedback}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
