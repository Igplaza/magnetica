import type { DynamicMetrics, FieldStrength, SequenceItem } from '../types/mri';
import { getStackCoverageMm } from '../geometry/mprEngine';

export interface ExerciseCheck {
  label: string;
  passed: boolean;
  measured: string;
  target: string;
}

export interface ExerciseResult {
  score: number; // 0..100
  passed: boolean;
  checks: ExerciseCheck[];
  feedback: string;
}

export interface TrainingExercise {
  id: string;
  title: string;
  difficulty: 'Inicial' | 'Intermedio' | 'Avanzado';
  description: string;
  objective: string;
  recommendedSeqType: SequenceItem['type'];
  evaluate: (seq: SequenceItem, metrics: DynamicMetrics, field: FieldStrength) => ExerciseResult;
}

export const TRAINING_EXERCISES: TrainingExercise[] = [
  {
    id: 'ex-acpc-axial',
    title: '1. Planificación Axial Cerebral (Línea AC-PC)',
    difficulty: 'Inicial',
    description:
      'Planificá un Stack axial sobre el cerebro volumétrico alineado con la línea bicomisural AC-PC (angulación sagital RL ≈ -8°, sin inclinación coronal AP ≈ 0°), cubriendo desde base de cráneo hasta vértex.',
    objective:
      'Orientación AXIAL, Angulación RL entre -12° y -4°, Angulación AP entre -4° y +4°, Centro |x|≤8 mm, Cobertura ≥ 125 mm.',
    recommendedSeqType: 'T2_TSE',
    evaluate: (seq, metrics) => {
      const st = seq.params.stacks[seq.params.activeStackIndex] ?? seq.params.stacks[0];
      const angErrRL = Math.abs(st.angRL - -8);
      const angErrAP = Math.abs(st.angAP);
      const centerErr = Math.hypot(st.center.x, st.center.y);
      const cov = getStackCoverageMm(st);

      const checks: ExerciseCheck[] = [
        {
          label: 'Orientación Axial',
          passed: st.orientation === 'AXIAL',
          measured: st.orientation,
          target: 'AXIAL',
        },
        {
          label: 'Alineación AC-PC (Sagital RL)',
          passed: angErrRL <= 4,
          measured: `${st.angRL.toFixed(1)}° (err ${angErrRL.toFixed(1)}°)`,
          target: '-8° ± 4°',
        },
        {
          label: 'Simetría Coronal (AP)',
          passed: angErrAP <= 4,
          measured: `${st.angAP.toFixed(1)}° (err ${angErrAP.toFixed(1)}°)`,
          target: '0° ± 4°',
        },
        {
          label: 'Centrado anatómico (XY)',
          passed: centerErr <= 10,
          measured: `Δ ${centerErr.toFixed(1)} mm`,
          target: '≤ 10 mm',
        },
        {
          label: 'Cobertura encefálica total',
          passed: cov >= 125 && cov <= 185,
          measured: `${cov.toFixed(0)} mm (${st.numSlices} cortes)`,
          target: '125 – 185 mm',
        },
      ];

      const passedCount = checks.filter((c) => c.passed).length;
      const score = Math.round((passedCount / checks.length) * 100);
      return {
        score,
        passed: passedCount === checks.length,
        checks,
        feedback:
          passedCount === checks.length
            ? 'Excelente planificación AC-PC con cobertura completa y simetría coronal.'
            : `Ajustá los ítems pendientes. Error angular RL actual: ${angErrRL.toFixed(1)}°, cobertura: ${cov.toFixed(0)} mm (tiempo est. ${metrics.scanTimeSec}s).`,
      };
    },
  },
  {
    id: 'ex-fix-aliasing',
    title: '2. Corrección de Aliasing (Fold-over)',
    difficulty: 'Inicial',
    description:
      'Con un FOV de fase reducido (150 mm) se produce solapamiento (Aliasing) de los bordes craneales. Eliminá el riesgo de Aliasing manteniendo buena resolución espacial (vóxel ≤ 1.1 mm).',
    objective: 'Sin riesgo de Aliasing (activar Fold-over suppression, Oversampling o ajustar FOV Fase) y vóxel en plano ≤ 1.1 mm.',
    recommendedSeqType: 'T2_TSE',
    evaluate: (seq, metrics) => {
      const st = seq.params.stacks[seq.params.activeStackIndex] ?? seq.params.stacks[0];
      const checks: ExerciseCheck[] = [
        {
          label: 'Sin riesgo de Aliasing',
          passed: !metrics.aliasingRisk,
          measured: metrics.aliasingRisk ? 'Riesgo ACTIVO' : 'Corregido',
          target: 'Sin Aliasing',
        },
        {
          label: 'Resolución en plano mantenida',
          passed: metrics.voxelReadMm <= 1.1 && metrics.voxelPhaseMm <= 1.15,
          measured: `${metrics.voxelReadMm} × ${metrics.voxelPhaseMm} mm`,
          target: '≤ 1.10 × 1.15 mm',
        },
        {
          label: 'Dirección de fase / Oversampling',
          passed: st.foldOverSuppression || st.oversamplingPercent >= 20 || st.fovPhase >= 195,
          measured: `FOVp ${st.fovPhase}mm, FOS ${st.foldOverSuppression ? 'ON' : 'OFF'}, OS ${st.oversamplingPercent}%`,
          target: 'FOS ON u OS≥20% o FOVp≥195mm',
        },
      ];
      const passedCount = checks.filter((c) => c.passed).length;
      const score = Math.round((passedCount / checks.length) * 100);
      return {
        score,
        passed: passedCount === checks.length,
        checks,
        feedback:
          passedCount === checks.length
            ? 'Aliasing resuelto correctamente preservando la resolución diagnóstica.'
            : 'Activá Fold-over suppression, aumentá Oversampling o ajustá el FOV de fase sin degradar el vóxel.',
      };
    },
  },
  {
    id: 'ex-flair-csf',
    title: '3. Supresión de LCR en Secuencia FLAIR',
    difficulty: 'Intermedio',
    description:
      'Configurá una secuencia FLAIR de manera que el LCR quede correctamente anulado (TI adecuado para el campo B0 activo) manteniendo buen contraste T2 (TE ≥ 100 ms) y sin alertas críticas.',
    objective: 'Secuencia FLAIR, TI óptimo (2200–2700 ms en 1.5T ó 2500–3050 ms en 3.0T), TE ≥ 100 ms, TR ≥ 7500 ms.',
    recommendedSeqType: 'FLAIR',
    evaluate: (seq, metrics, field) => {
      const tiMin = field === 3.0 ? 2500 : 2200;
      const tiMax = field === 3.0 ? 3050 : 2700;
      const checks: ExerciseCheck[] = [
        {
          label: 'Secuencia FLAIR activa',
          passed: seq.type === 'FLAIR',
          measured: seq.type,
          target: 'FLAIR',
        },
        {
          label: `TI óptimo para ${field.toFixed(1)} T`,
          passed: seq.params.ti >= tiMin && seq.params.ti <= tiMax,
          measured: `${seq.params.ti} ms`,
          target: `${tiMin} – ${tiMax} ms`,
        },
        {
          label: 'Ponderación T2 (TE largo)',
          passed: seq.params.te >= 100 && seq.params.te <= 150,
          measured: `${seq.params.te} ms`,
          target: '100 – 150 ms',
        },
        {
          label: 'TR largo para recuperación',
          passed: seq.params.tr >= 7500,
          measured: `${seq.params.tr} ms`,
          target: '≥ 7500 ms',
        },
        {
          label: 'Sin errores críticos de SAR/TE',
          passed: !metrics.warnings.some((w) => w.severity === 'error'),
          measured: metrics.warnings.some((w) => w.severity === 'error') ? 'Con errores' : 'OK',
          target: 'Sin errores',
        },
      ];
      const passedCount = checks.filter((c) => c.passed).length;
      const score = Math.round((passedCount / checks.length) * 100);
      return {
        score,
        passed: passedCount === checks.length,
        checks,
        feedback:
          passedCount === checks.length
            ? `LCR suprimido correctamente para ${field.toFixed(1)} T con ponderación FLAIR óptima.`
            : `Recordá que a ${field.toFixed(1)} T el T1 del LCR requiere TI entre ${tiMin} y ${tiMax} ms.`,
      };
    },
  },
  {
    id: 'ex-snr-time',
    title: '4. Optimización Tiempo vs. SNR y WFS',
    difficulty: 'Avanzado',
    description:
      'Lográ una secuencia T2 TSE rápida (≤ 95 s) con SNR relativo ≥ 55, desplazamiento químico controlado (WFS ≤ 1.5 px) y sin alertas críticas de SAR.',
    objective: 'Tiempo ≤ 95 s, SNR relativo ≥ 55, WFS ≤ 1.5 px, SAR dentro del límite.',
    recommendedSeqType: 'T2_TSE',
    evaluate: (seq, metrics) => {
      const checks: ExerciseCheck[] = [
        {
          label: 'Duración eficiente',
          passed: metrics.scanTimeSec <= 95,
          measured: `${metrics.scanTimeSec.toFixed(1)} s`,
          target: '≤ 95 s',
        },
        {
          label: 'SNR relativo adecuado',
          passed: metrics.relativeSnr >= 55,
          measured: `${metrics.relativeSnr.toFixed(1)}`,
          target: '≥ 55',
        },
        {
          label: 'Desplazamiento químico (WFS)',
          passed: metrics.wfsPixels <= 1.5,
          measured: `${metrics.wfsPixels.toFixed(2)} px`,
          target: '≤ 1.50 px',
        },
        {
          label: 'SAR dentro de límite',
          passed: !metrics.warnings.some((w) => w.code === 'SAR_LIMIT'),
          measured: `${metrics.sarWkg.toFixed(2)} W/kg`,
          target: 'En límite',
        },
      ];
      const passedCount = checks.filter((c) => c.passed).length;
      const score = Math.round((passedCount / checks.length) * 100);
      return {
        score,
        passed: passedCount === checks.length,
        checks,
        feedback:
          passedCount === checks.length
            ? `Equilibrio óptimo alcanzado en ${seq.name}: rápido, buen SNR y bajo desplazamiento químico.`
            : 'Combiná SENSE, Turbo Factor, Bandwidth y NSA para equilibrar velocidad, ruido y WFS.',
      };
    },
  },
];
