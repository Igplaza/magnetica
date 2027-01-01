import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AcquiredSeries,
  AcquiredSlice,
  AppViewMode,
  FieldStrength,
  PatientRecord,
  ProtocolTemplate,
  ScanSpeed,
  ScannerConfig,
  SequenceItem,
  SequenceParams,
  SequenceType,
  StackGeometry,
  Vec3,
  VolumeData,
} from './types/mri';
import { generateBrainPhantom, generateQAPhantom } from './anatomy/brainPhantom';
import { loadBundledAnatomyVolume, type BundledAnatomyKey } from './anatomy/realBrainLoader';
import { getPathologyCaseForVolume } from './anatomy/pathologies';
import { buildTissueSignalLUT, computeDynamicMetrics } from './physics/mriPhysics';
import { getStackBasis } from './geometry/mprEngine';
import { acquireSingleSlice, computeAdcSliceFromDwi } from './reconstruction/kspaceEngine';
import {
  createAbdomenProtocol,
  createAnkleProtocol,
  createBrainProtocol,
  createCervicalSpineProtocol,
  createDefaultSequenceParams,
  createElbowProtocol,
  createFootProtocol,
  createHandProtocol,
  createKneeProtocol,
  createLumbarSpineProtocol,
  createProstateProtocol,
  createScannerConfig,
  createShoulderProtocol,
  createWristProtocol,
  DEFAULT_PATIENT,
  instantiateProtocolSequences,
  PENDING_ANATOMY_PROTOCOLS,
} from './protocols/defaultProtocols';
import {
  clearAllWorkstationDb,
  loadAcquiredSeriesListFromDb,
  loadPatientFromDb,
  saveAcquiredSeriesListToDb,
  savePatientToDb,
} from './storage/db';
import { exportStudyReportHtml } from './utils/studyReport';
import { TopBar } from './components/TopBar';
import { ProtocolSidebar } from './components/ProtocolSidebar';
import { MprViewport } from './components/MprViewport';
import { AcquiredViewer } from './components/AcquiredViewer';
import { ParameterPanel } from './components/ParameterPanel';
import { ScanControlBar } from './components/ScanControlBar';
import { KSpaceLab } from './components/KSpaceLab';
import { TeachingPanel } from './components/TeachingPanel';
import { PatientEquipmentView } from './components/PatientEquipmentView';
import { VolumeView } from './components/VolumeView';

function buildDefaultProtocols(): ProtocolTemplate[] {
  return [
    createBrainProtocol(1.5),
    createBrainProtocol(3.0),
    createCervicalSpineProtocol(1.5),
    createLumbarSpineProtocol(1.5),
    createShoulderProtocol(1.5),
    createElbowProtocol(1.5),
    createWristProtocol(1.5),
    createHandProtocol(1.5),
    createAbdomenProtocol(1.5),
    createProstateProtocol(3.0),
    createKneeProtocol(1.5),
    createAnkleProtocol(1.5),
    createFootProtocol(1.5),
    ...PENDING_ANATOMY_PROTOCOLS,
  ];
}

export function App() {
  // Lazy-init fallback 3D phantoms; real human brain MRI loads automatically on mount
  const brainVolume = useMemo(() => generateBrainPhantom(), []);
  const qaVolume = useMemo(() => generateQAPhantom(), []);
  const [activeVolume, setActiveVolume] = useState<VolumeData>(brainVolume);

  const loadAndActivateRealAnatomy = async (key: BundledAnatomyKey) => {
    try {
      const vol = await loadBundledAnatomyVolume(key);
      setActiveVolume(vol);
      setCrosshairMm({ x: 0, y: 0, z: 0 });
    } catch {
      if (key === 'BRAIN') setActiveVolume(brainVolume);
    }
  };

  useEffect(() => {
    loadAndActivateRealAnatomy('BRAIN');
  }, []);

  const [viewMode, setViewMode] = useState<AppViewMode>('CONSOLE');
  const [patient, setPatient] = useState<PatientRecord>(DEFAULT_PATIENT);
  const [scanner, setScanner] = useState<ScannerConfig>(() => createScannerConfig(1.5));

  const [protocols, setProtocols] = useState<ProtocolTemplate[]>(() => buildDefaultProtocols());
  const [activeProtocolId, setActiveProtocolId] = useState<string>('proto-brain-1.5');
  const [sequences, setSequences] = useState<SequenceItem[]>(() =>
    instantiateProtocolSequences(createBrainProtocol(1.5))
  );
  const [selectedSeqId, setSelectedSeqId] = useState<string | null>(() => null);

  // Initialize selectedSeqId to first sequence
  useEffect(() => {
    if (!selectedSeqId && sequences.length > 0) {
      setSelectedSeqId(sequences[0].id);
    }
  }, [selectedSeqId, sequences]);

  // Acquired series list (each stores an immutable snapshot of params + slices)
  const [acquiredSeries, setAcquiredSeries] = useState<AcquiredSeries[]>([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [surveyAcquired, setSurveyAcquired] = useState<boolean>(false);
  const [pathologyEnabled, setPathologyEnabled] = useState<boolean>(false);

  // Acquired series loaded as anatomical planning references inside MPR viewports
  const [planningRefSeries, setPlanningRefSeries] = useState<
    Partial<Record<'AXIAL' | 'SAGITTAL' | 'CORONAL', AcquiredSeries>>
  >({});

  // Synchronized 3D crosshair & viewport UI state
  const [crosshairMm, setCrosshairMm] = useState<Vec3>({ x: 0, y: 0, z: 10 });
  const [maximizedPane, setMaximizedPane] = useState<'NONE' | 'AXIAL' | 'SAGITTAL' | 'CORONAL' | 'ACQUIRED'>('NONE');
  const [activePane, setActivePane] = useState<'AXIAL' | 'SAGITTAL' | 'CORONAL' | 'ACQUIRED'>('AXIAL');

  // Acquisition simulation state
  const [scanSpeed, setScanSpeed] = useState<ScanSpeed>(10);
  const [isScanning, setIsScanning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState('Listo para adquirir');
  const [progressPercent, setProgressPercent] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);

  const scanCancelRef = useRef(false);
  const scanPausedRef = useRef(false);
  const scanSpeedRef = useRef<ScanSpeed>(scanSpeed);
  useEffect(() => {
    scanPausedRef.current = isPaused;
  }, [isPaused]);
  useEffect(() => {
    scanSpeedRef.current = scanSpeed;
  }, [scanSpeed]);

  // Hydrate patient & acquired series from IndexedDB on first mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      const savedPatient = await loadPatientFromDb();
      if (mounted && savedPatient) setPatient(savedPatient);
      const savedSeries = await loadAcquiredSeriesListFromDb();
      if (mounted && savedSeries && savedSeries.length > 0) {
        setAcquiredSeries(savedSeries);
        setSelectedSeriesId(savedSeries[savedSeries.length - 1].id);
        if (savedSeries.some((s) => s.sequenceType === 'SURVEY')) {
          setSurveyAcquired(true);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Persist patient changes
  useEffect(() => {
    savePatientToDb(patient);
  }, [patient]);

  // Persist acquired series changes
  useEffect(() => {
    if (acquiredSeries.length > 0) {
      saveAcquiredSeriesListToDb(acquiredSeries);
    }
  }, [acquiredSeries]);

  const availablePathology = useMemo(
    () => getPathologyCaseForVolume(activeVolume.id),
    [activeVolume.id]
  );

  const effectiveVolume = useMemo<VolumeData>(
    () => ({
      ...activeVolume,
      activePathology: pathologyEnabled ? availablePathology : null,
    }),
    [activeVolume, pathologyEnabled, availablePathology]
  );

  const selectedSeq = sequences.find((s) => s.id === selectedSeqId) ?? sequences[0] ?? null;

  const activeMetrics = useMemo(
    () =>
      selectedSeq
        ? computeDynamicMetrics(selectedSeq.type, selectedSeq.params, scanner, effectiveVolume)
        : null,
    [selectedSeq, scanner, effectiveVolume]
  );

  // Reference LUT for MPR planning background (crisp T1/Survey anatomical contrast)
  const planningLut = useMemo(() => {
    const refParams = createDefaultSequenceParams('T1_SE', 'AXIAL', scanner.fieldStrength);
    return buildTissueSignalLUT('T1_SE', refParams, scanner.fieldStrength);
  }, [scanner.fieldStrength]);

  const totalQueueRemainingSec = useMemo(() => {
    return sequences
      .filter((s) => s.status !== 'COMPLETED')
      .reduce(
        (acc, s) => acc + computeDynamicMetrics(s.type, s.params, scanner, effectiveVolume).scanTimeSec,
        0
      );
  }, [sequences, scanner, effectiveVolume]);

  const handleFieldChange = (field: FieldStrength) => {
    setScanner((prev) => ({
      ...createScannerConfig(field),
      coil: prev.coil,
    }));
  };

  const handleUseSeriesAsPlanningRef = (series: AcquiredSeries) => {
    const stack =
      series.paramsSnapshot.stacks[series.paramsSnapshot.activeStackIndex] ??
      series.paramsSnapshot.stacks[0];
    let targetPlane: 'AXIAL' | 'SAGITTAL' | 'CORONAL' = 'AXIAL';
    if (stack.orientation === 'AXIAL' || stack.orientation === 'SAGITTAL' || stack.orientation === 'CORONAL') {
      targetPlane = stack.orientation;
    } else {
      const { n } = getStackBasis(stack);
      const ax = Math.abs(n.x);
      const ay = Math.abs(n.y);
      const az = Math.abs(n.z);
      if (ax >= ay && ax >= az) targetPlane = 'SAGITTAL';
      else if (ay >= ax && ay >= az) targetPlane = 'CORONAL';
      else targetPlane = 'AXIAL';
    }
    setPlanningRefSeries((prev) => ({ ...prev, [targetPlane]: series }));
    setSurveyAcquired(true);
    setActivePane(targetPlane);
    if (series.slices.length > 0) {
      const mid = series.slices[Math.floor(series.slices.length / 2)];
      setCrosshairMm({
        x: Math.round(mid.centerMm.x * 10) / 10,
        y: Math.round(mid.centerMm.y * 10) / 10,
        z: Math.round(mid.centerMm.z * 10) / 10,
      });
    }
    setPhaseLabel(`Referencia de planificación cargada en ${targetPlane}: ${series.sequenceName}`);
  };

  const handleSelectProtocol = (protoId: string) => {
    const found = protocols.find((p) => p.id === protoId);
    if (!found || !found.available) return;
    setActiveProtocolId(protoId);
    const instantiated = instantiateProtocolSequences(found);
    setSequences(instantiated);
    setSelectedSeqId(instantiated[0]?.id ?? null);
    setPlanningRefSeries({});

    // Automatically load matching 3D anatomy volume, B0 field, coil, and study metadata
    const baseScanner = createScannerConfig(found.fieldStrength);
    switch (found.region) {
      case 'Columna Cervical':
        loadAndActivateRealAnatomy('CSPINE');
        setScanner({ ...baseScanner, coil: 'dStream Spine 16ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Columna Cervical', studyDescription: 'RM Columna Cervical Completa (Simulación)' }));
        break;
      case 'Columna Lumbar':
        loadAndActivateRealAnatomy('LSPINE');
        setScanner({ ...baseScanner, coil: 'dStream Spine 16ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Columna Lumbar', studyDescription: 'RM Columna Lumbar (Simulación)' }));
        break;
      case 'Hombro':
        loadAndActivateRealAnatomy('SHOULDER');
        setScanner({ ...baseScanner, coil: 'dStream Shoulder 8ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Hombro', studyDescription: 'RM Hombro — Manguito Rotador (Simulación)' }));
        break;
      case 'Codo':
        loadAndActivateRealAnatomy('ELBOW');
        setScanner({ ...baseScanner, coil: 'dStream Flex-M / Elbow 8ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Codo', studyDescription: 'RM Codo MSK (Simulación)' }));
        break;
      case 'Muñeca':
        loadAndActivateRealAnatomy('WRIST');
        setScanner({ ...baseScanner, coil: 'dStream Wrist / Hand 8ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Muñeca', studyDescription: 'RM Muñeca / Carpo (Simulación)' }));
        break;
      case 'Mano':
        loadAndActivateRealAnatomy('HAND');
        setScanner({ ...baseScanner, coil: 'dStream Wrist / Hand 8ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Mano', studyDescription: 'RM Mano Completa (Simulación)' }));
        break;
      case 'Abdomen':
        loadAndActivateRealAnatomy('ABDOMEN');
        setScanner({ ...baseScanner, coil: 'dStream Torso 32ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Abdomen', studyDescription: 'RM Abdomen Dinámico THRIVE/LAVA (Simulación)' }));
        break;
      case 'Próstata':
      case 'Pelvis':
        loadAndActivateRealAnatomy('PROSTATE');
        setScanner({ ...baseScanner, coil: 'dStream Torso 32ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Próstata', studyDescription: 'RM Pelvis Completa + Próstata mpRM (Simulación)' }));
        break;
      case 'Rodilla':
        loadAndActivateRealAnatomy('KNEE');
        setScanner({ ...baseScanner, coil: 'dStream Knee 16ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Rodilla', studyDescription: 'RM Rodilla MSK — Meniscos/LCA (Simulación)' }));
        break;
      case 'Tobillo':
        loadAndActivateRealAnatomy('ANKLE');
        setScanner({ ...baseScanner, coil: 'dStream Ankle / Foot 8ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Tobillo', studyDescription: 'RM Tobillo MSK — Aquiles/Ligamentos (Simulación)' }));
        break;
      case 'Pie':
        loadAndActivateRealAnatomy('FOOT');
        setScanner({ ...baseScanner, coil: 'dStream Ankle / Foot 8ch' });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Pie', studyDescription: 'RM Pie Completo MSK (Simulación)' }));
        break;
      default:
        loadAndActivateRealAnatomy('BRAIN');
        setScanner({
          ...baseScanner,
          coil: found.fieldStrength === 3.0 ? 'dStream Head 32ch' : 'dStream HeadNeck 20ch',
        });
        setPatient((prev) => ({ ...prev, anatomyRegion: 'Cerebro', studyDescription: 'RM Encéfalo sin contraste (Simulación)' }));
        break;
    }
  };

  const handleResetSequence = () => {
    if (!selectedSeq || isScanning) return;
    const restored = selectedSeq.baselineParams
      ? structuredClone(selectedSeq.baselineParams)
      : createDefaultSequenceParams(selectedSeq.type, 'AXIAL', scanner.fieldStrength);
    setSequences((prev) =>
      prev.map((s) =>
        s.id === selectedSeq.id
          ? { ...s, params: restored, status: 'PENDING', acquiredSeriesId: undefined }
          : s
      )
    );
    setPhaseLabel(`Secuencia restablecida a valores originales: ${selectedSeq.name}`);
  };

  const handleResetCurrentProtocol = () => {
    if (isScanning) return;
    const defaults = buildDefaultProtocols();
    const template =
      defaults.find((p) => p.id === activeProtocolId) ??
      protocols.find((p) => p.id === activeProtocolId) ??
      defaults[0];
    const instantiated = instantiateProtocolSequences(template);
    setSequences(instantiated);
    setSelectedSeqId(instantiated[0]?.id ?? null);
    setPlanningRefSeries({});
    setProgressPercent(0);
    setRemainingSec(0);
    setPhaseLabel(`Protocolo restablecido de fábrica: ${template.name}`);
  };

  const handleResetAllToZero = async () => {
    if (isScanning) return;
    await clearAllWorkstationDb();
    const allProtos = buildDefaultProtocols();
    const initialProto = allProtos[0]; // Brain 1.5T
    const instantiated = instantiateProtocolSequences(initialProto);
    setProtocols(allProtos);
    setActiveProtocolId(initialProto.id);
    setSequences(instantiated);
    setSelectedSeqId(instantiated[0]?.id ?? null);
    setAcquiredSeries([]);
    setSelectedSeriesId(null);
    setPlanningRefSeries({});
    setPathologyEnabled(false);
    setSurveyAcquired(false);
    setPatient(DEFAULT_PATIENT);
    setScanner(createScannerConfig(1.5));
    setViewMode('CONSOLE');
    setMaximizedPane('NONE');
    setActivePane('AXIAL');
    setCrosshairMm({ x: 0, y: 0, z: 10 });
    setProgressPercent(0);
    setRemainingSec(0);
    setPhaseLabel('Simulador restablecido a situación cero');
    loadAndActivateRealAnatomy('BRAIN');
  };

  const handleImportProtocolJson = (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed.sequences) || parsed.sequences.length === 0) return;
      const customProto: ProtocolTemplate = {
        id: `proto-custom-${Date.now()}`,
        name: parsed.name || 'Protocolo Importado',
        region: 'Cerebro',
        fieldStrength: scanner.fieldStrength,
        available: true,
        description: 'Protocolo importado desde JSON local.',
        sequences: parsed.sequences,
      };
      setProtocols((prev) => [customProto, ...prev]);
      setActiveProtocolId(customProto.id);
      const instantiated = instantiateProtocolSequences(customProto);
      setSequences(instantiated);
      setSelectedSeqId(instantiated[0]?.id ?? null);
    } catch {
      // Ignore malformed JSON gracefully
    }
  };

  const updateSelectedSeqParams = (updater: (prev: SequenceParams) => SequenceParams) => {
    if (!selectedSeq) return;
    setSequences((prev) =>
      prev.map((s) => (s.id === selectedSeq.id ? { ...s, params: updater(s.params) } : s))
    );
  };

  const updateActiveStack = (updater: (prev: StackGeometry) => StackGeometry) => {
    updateSelectedSeqParams((prev) => ({
      ...prev,
      stacks: prev.stacks.map((st, idx) => (idx === prev.activeStackIndex ? updater(st) : st)),
    }));
  };

  const handleAddSequence = (type: SequenceType) => {
    const newItem: SequenceItem = {
      id: `seq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${type} Personalizada`,
      type,
      status: 'PENDING',
      params: createDefaultSequenceParams(type, 'AXIAL', scanner.fieldStrength),
      baselineParams: createDefaultSequenceParams(type, 'AXIAL', scanner.fieldStrength),
    };
    setSequences((prev) => [...prev, newItem]);
    setSelectedSeqId(newItem.id);
  };

  const handleDuplicateSeq = (id: string) => {
    const orig = sequences.find((s) => s.id === id);
    if (!orig) return;
    const copy: SequenceItem = {
      id: `seq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${orig.name} (Copia)`,
      type: orig.type,
      status: 'PENDING',
      params: structuredClone(orig.params),
      baselineParams: structuredClone(orig.params),
    };
    const idx = sequences.findIndex((s) => s.id === id);
    const next = [...sequences];
    next.splice(idx + 1, 0, copy);
    setSequences(next);
    setSelectedSeqId(copy.id);
  };

  const handleDeleteSeq = (id: string) => {
    if (sequences.length <= 1) return;
    const next = sequences.filter((s) => s.id !== id);
    setSequences(next);
    if (selectedSeqId === id) {
      setSelectedSeqId(next[0]?.id ?? null);
    }
  };

  const handleMoveSeq = (id: string, dir: -1 | 1) => {
    const idx = sequences.findIndex((s) => s.id === id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sequences.length) return;
    const next = [...sequences];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setSequences(next);
  };

  const handleCopyGeometryFromSelected = (targetId: string) => {
    if (!selectedSeq) return;
    const srcStacks = structuredClone(selectedSeq.params.stacks);
    setSequences((prev) =>
      prev.map((s) =>
        s.id === targetId
          ? {
              ...s,
              params: {
                ...s.params,
                stacks: srcStacks,
                activeStackIndex: 0,
                linkedGeometryFromId: selectedSeq.id,
              },
            }
          : s
      )
    );
  };

  const handlePrepareExercise = (exerciseId: string) => {
    if (exerciseId === 'ex-acpc-axial') {
      const target = sequences.find((s) => s.type === 'T2_TSE') ?? sequences[0];
      if (target) {
        setSelectedSeqId(target.id);
        setSurveyAcquired(true);
        setSequences((prev) =>
          prev.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  params: {
                    ...s.params,
                    stacks: [
                      {
                        ...s.params.stacks[0],
                        orientation: 'AXIAL',
                        angRL: 6,
                        angAP: 9,
                        center: { x: 14, y: -12, z: 18 },
                        numSlices: 16,
                      },
                    ],
                  },
                }
              : s
          )
        );
      }
    } else if (exerciseId === 'ex-fix-aliasing') {
      const target = sequences.find((s) => s.type === 'T2_TSE') ?? sequences[0];
      if (target) {
        setSelectedSeqId(target.id);
        setSurveyAcquired(true);
        setSequences((prev) =>
          prev.map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  params: {
                    ...s.params,
                    stacks: [
                      {
                        ...s.params.stacks[0],
                        fovPhase: 145,
                        foldOverSuppression: false,
                        oversamplingPercent: 0,
                      },
                    ],
                  },
                }
              : s
          )
        );
      }
    } else if (exerciseId === 'ex-flair-csf') {
      const target = sequences.find((s) => s.type === 'FLAIR') ?? sequences[0];
      if (target) {
        setSelectedSeqId(target.id);
        setSurveyAcquired(true);
        setSequences((prev) =>
          prev.map((s) =>
            s.id === target.id ? { ...s, params: { ...s.params, ti: 1200, te: 80 } } : s
          )
        );
      }
    } else if (exerciseId === 'ex-snr-time') {
      const target = sequences.find((s) => s.type === 'T2_TSE') ?? sequences[0];
      if (target) {
        setSelectedSeqId(target.id);
        setSurveyAcquired(true);
        setSequences((prev) =>
          prev.map((s) =>
            s.id === target.id
              ? { ...s, params: { ...s.params, nsa: 4, senseFactor: 1.0, bandwidthHzPx: 100 } }
              : s
          )
        );
      }
    }
  };

  // Reusable single-sequence acquisition runner (faithful to planned 3D Stack geometry, immutable snapshot!)
  const runSingleSequenceScan = async (
    targetSeq: SequenceItem,
    vol: VolumeData,
    queuePrefix?: string
  ): Promise<boolean> => {
    const seqSnapshot = structuredClone(targetSeq);
    const scannerSnapshot = structuredClone(scanner);
    const patientSnapshot = structuredClone(patient);
    const metricsSnapshot = structuredClone(
      computeDynamicMetrics(seqSnapshot.type, seqSnapshot.params, scannerSnapshot, vol)
    );

    const setSeqStatus = (status: SequenceItem['status']) => {
      setSequences((prev) => prev.map((s) => (s.id === seqSnapshot.id ? { ...s, status } : s)));
    };

    const sleepWithPause = async (ms: number) => {
      if (ms <= 0) return;
      let elapsed = 0;
      const step = 40;
      while (elapsed < ms) {
        if (scanCancelRef.current) return;
        if (!scanPausedRef.current) {
          elapsed += step;
        }
        await new Promise((r) => setTimeout(r, step));
      }
    };

    const labelPrefix = queuePrefix ? `${queuePrefix} · ` : '';

    try {
      const spd0 = scanSpeedRef.current;
      // Phase 1: Preparation (RF shim, F0 tune, receiver gain)
      setSeqStatus('PREPARING');
      setPhaseLabel(`${labelPrefix}Preparación (Shimming B0 / Ajuste F0 / Ganancia RF)...`);
      setProgressPercent(6);
      setRemainingSec(metricsSnapshot.scanTimeSec);
      await sleepWithPause(spd0 === 0 ? 10 : Math.min(500, 1000 / spd0));
      if (scanCancelRef.current) throw new Error('CANCELLED');

      // Phase 2: Acquisition & Slice-by-slice faithful 3D reconstruction
      setSeqStatus('SCANNING');
      setPhaseLabel(`${labelPrefix}Adquiriendo señal y llenando Espacio K...`);

      const stack =
        seqSnapshot.params.stacks[seqSnapshot.params.activeStackIndex] ?? seqSnapshot.params.stacks[0];
      const totalSlices = stack.numSlices;
      const spd1 = scanSpeedRef.current;
      const totalSimMs =
        spd1 === 0 ? 0 : Math.min(5500, Math.max(300, (metricsSnapshot.scanTimeSec * 1000) / spd1));
      const perSliceWaitMs = totalSimMs / Math.max(1, totalSlices);

      const acquiredSlices: AcquiredSlice[] = [];
      const b0Slices: AcquiredSlice[] = [];
      const highB = seqSnapshot.params.bValues[seqSnapshot.params.bValues.length - 1] ?? 1000;

      for (let i = 0; i < totalSlices; i++) {
        if (scanCancelRef.current) throw new Error('CANCELLED');
        while (scanPausedRef.current) {
          if (scanCancelRef.current) throw new Error('CANCELLED');
          await new Promise((r) => setTimeout(r, 60));
        }

        if (seqSnapshot.type === 'DWI') {
          const s0 = acquireSingleSlice(
            vol,
            stack,
            i,
            'DWI',
            seqSnapshot.params,
            scannerSnapshot,
            patientSnapshot,
            metricsSnapshot,
            0
          );
          const sb = acquireSingleSlice(
            vol,
            stack,
            i,
            'DWI',
            seqSnapshot.params,
            scannerSnapshot,
            patientSnapshot,
            metricsSnapshot,
            highB
          );
          b0Slices.push(s0);
          acquiredSlices.push(sb);
        } else {
          const sl = acquireSingleSlice(
            vol,
            stack,
            i,
            seqSnapshot.type,
            seqSnapshot.params,
            scannerSnapshot,
            patientSnapshot,
            metricsSnapshot
          );
          acquiredSlices.push(sl);
        }

        const frac = (i + 1) / totalSlices;
        setProgressPercent(10 + frac * 82);
        setRemainingSec(Math.max(0, metricsSnapshot.scanTimeSec * (1 - frac)));

        if (perSliceWaitMs > 0 && scanSpeedRef.current !== 0) {
          await sleepWithPause(perSliceWaitMs);
        } else if (i % 6 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (scanCancelRef.current) throw new Error('CANCELLED');

      // Phase 3: Reconstruction & Saving immutable series
      setSeqStatus('RECONSTRUCTING');
      setPhaseLabel(`${labelPrefix}Reconstruyendo serie final...`);
      setProgressPercent(96);
      await sleepWithPause(scanSpeedRef.current === 0 ? 10 : 140);

      // Compute sensible default W/L from middle slice
      const midSlice = acquiredSlices[Math.floor(acquiredSlices.length / 2)];
      let maxVal = 500;
      if (midSlice) {
        maxVal = 0;
        for (let k = 0; k < midSlice.data.length; k++) {
          if (midSlice.data[k] > maxVal) maxVal = midSlice.data[k];
        }
        maxVal = Math.max(120, maxVal);
      }

      const newSeries: AcquiredSeries = {
        id: `series-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sequenceId: seqSnapshot.id,
        sequenceName: seqSnapshot.name,
        sequenceType: seqSnapshot.type,
        timestamp: new Date().toISOString(),
        scannerSnapshot,
        patientSnapshot,
        paramsSnapshot: seqSnapshot.params,
        metricsSnapshot,
        slices: acquiredSlices,
        defaultWindowWidth: Math.round(maxVal * 0.95),
        defaultWindowLevel: Math.round(maxVal * 0.45),
      };

      const seriesToAdd: AcquiredSeries[] = [newSeries];

      // Auto-generate quantitative ADC map series if DWI + computeAdc
      if (seqSnapshot.type === 'DWI' && seqSnapshot.params.computeAdc && b0Slices.length === acquiredSlices.length) {
        const adcSlices = acquiredSlices.map((sb, idx) => computeAdcSliceFromDwi(b0Slices[idx], sb, highB));
        seriesToAdd.push({
          id: `series-adc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          sequenceId: seqSnapshot.id,
          sequenceName: `${seqSnapshot.name} [Mapa ADC]`,
          sequenceType: 'ADC',
          timestamp: new Date().toISOString(),
          scannerSnapshot,
          patientSnapshot,
          paramsSnapshot: seqSnapshot.params,
          metricsSnapshot,
          slices: adcSlices,
          defaultWindowWidth: 820,
          defaultWindowLevel: 380,
        });
      }

      setAcquiredSeries((prev) => [...prev, ...seriesToAdd]);
      setSelectedSeriesId(newSeries.id);
      if (seqSnapshot.type === 'SURVEY') {
        setSurveyAcquired(true);
      }

      setSequences((prev) =>
        prev.map((s) =>
          s.id === seqSnapshot.id ? { ...s, status: 'COMPLETED', acquiredSeriesId: newSeries.id } : s
        )
      );

      setProgressPercent(100);
      setRemainingSec(0);
      setPhaseLabel(`${labelPrefix}Completada: ${seqSnapshot.name} (${acquiredSlices.length} cortes)`);
      return true;
    } catch {
      setSeqStatus('CANCELLED');
      setPhaseLabel('Adquisición detenida por el operador');
      setProgressPercent(0);
      return false;
    }
  };

  const handleStartScan = async () => {
    if (!selectedSeq || !activeMetrics || isScanning) return;
    scanCancelRef.current = false;
    scanPausedRef.current = false;
    setIsScanning(true);
    setIsPaused(false);
    try {
      await runSingleSequenceScan(selectedSeq, effectiveVolume);
    } finally {
      setIsScanning(false);
      setIsPaused(false);
    }
  };

  const handleRunAllPending = async () => {
    if (isScanning) return;
    const pendingList = sequences.filter((s) => s.status !== 'COMPLETED');
    if (pendingList.length === 0) return;

    scanCancelRef.current = false;
    scanPausedRef.current = false;
    setIsScanning(true);
    setIsPaused(false);

    let completedCount = 0;
    let skippedCount = 0;

    try {
      for (let i = 0; i < pendingList.length; i++) {
        if (scanCancelRef.current) break;
        const seq = pendingList[i];
        const m = computeDynamicMetrics(seq.type, seq.params, scanner, effectiveVolume);
        if (m.warnings.some((w) => w.severity === 'error')) {
          skippedCount++;
          continue;
        }
        setSelectedSeqId(seq.id);
        const ok = await runSingleSequenceScan(
          seq,
          effectiveVolume,
          `Cola ${i + 1}/${pendingList.length}`
        );
        if (!ok) break;
        completedCount++;
      }

      if (!scanCancelRef.current) {
        setPhaseLabel(
          skippedCount > 0
            ? `Auto Cola finalizada (${completedCount} adquiridas, ${skippedCount} omitidas por error SAR/parámetros)`
            : `Auto Cola finalizada: ${completedCount} secuencias adquiridas`
        );
      }
    } finally {
      setIsScanning(false);
      setIsPaused(false);
    }
  };

  const activeStack =
    selectedSeq ? selectedSeq.params.stacks[selectedSeq.params.activeStackIndex] ?? selectedSeq.params.stacks[0] : null;
  const hasBlockingError = activeMetrics?.warnings.some((w) => w.severity === 'error') ?? false;
  const pendingCount = useMemo(
    () => sequences.filter((s) => s.status !== 'COMPLETED').length,
    [sequences]
  );
  const activeSeriesObj =
    acquiredSeries.find((s) => s.id === selectedSeriesId) ?? acquiredSeries[acquiredSeries.length - 1] ?? null;

  return (
    <div className="workstation-shell">
      <TopBar
        patient={patient}
        scanner={scanner}
        onFieldChange={handleFieldChange}
        totalRemainingSec={totalQueueRemainingSec}
        scanStatusText={isScanning ? (isPaused ? 'PAUSADO' : 'ADQUIRIENDO') : 'LISTO'}
        activeMetrics={activeMetrics}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      {viewMode === 'CONSOLE' && (
        <main className="workspace-main">
          <ProtocolSidebar
            protocols={protocols}
            activeProtocolId={activeProtocolId}
            onSelectProtocol={handleSelectProtocol}
            onResetCurrentProtocol={handleResetCurrentProtocol}
            onResetAllToZero={handleResetAllToZero}
            onImportProtocolJson={handleImportProtocolJson}
            sequences={sequences}
            selectedSeqId={selectedSeq?.id ?? null}
            onSelectSeq={setSelectedSeqId}
            onAddSequence={handleAddSequence}
            onDuplicateSeq={handleDuplicateSeq}
            onDeleteSeq={handleDeleteSeq}
            onMoveSeq={handleMoveSeq}
            onCopyGeometryFromSelected={handleCopyGeometryFromSelected}
            scanner={scanner}
            volume={effectiveVolume}
            isScanning={isScanning}
            pathologyEnabled={pathologyEnabled}
            availablePathology={availablePathology}
            onTogglePathology={() => setPathologyEnabled((prev) => !prev)}
          />

          <section className={`viewport-area ${maximizedPane !== 'NONE' ? 'maximized' : ''}`}>
            {(maximizedPane === 'NONE' || maximizedPane === 'AXIAL') && (
              <MprViewport
                plane="AXIAL"
                volume={effectiveVolume}
                lut={planningLut}
                patientPosition={patient.position}
                isocenterOffsetMm={patient.isocenterOffsetMm}
                crosshairMm={crosshairMm}
                onCrosshairChange={setCrosshairMm}
                stack={activeStack}
                onStackChange={updateActiveStack}
                surveyAcquired={surveyAcquired}
                referenceSeries={planningRefSeries.AXIAL ?? null}
                onClearReference={() =>
                  setPlanningRefSeries((prev) => {
                    const next = { ...prev };
                    delete next.AXIAL;
                    return next;
                  })
                }
                isMaximized={maximizedPane === 'AXIAL'}
                onToggleMaximize={() => setMaximizedPane((p) => (p === 'AXIAL' ? 'NONE' : 'AXIAL'))}
                isActive={activePane === 'AXIAL'}
                onActivate={() => setActivePane('AXIAL')}
              />
            )}

            {(maximizedPane === 'NONE' || maximizedPane === 'SAGITTAL') && (
              <MprViewport
                plane="SAGITTAL"
                volume={effectiveVolume}
                lut={planningLut}
                patientPosition={patient.position}
                isocenterOffsetMm={patient.isocenterOffsetMm}
                crosshairMm={crosshairMm}
                onCrosshairChange={setCrosshairMm}
                stack={activeStack}
                onStackChange={updateActiveStack}
                surveyAcquired={surveyAcquired}
                referenceSeries={planningRefSeries.SAGITTAL ?? null}
                onClearReference={() =>
                  setPlanningRefSeries((prev) => {
                    const next = { ...prev };
                    delete next.SAGITTAL;
                    return next;
                  })
                }
                isMaximized={maximizedPane === 'SAGITTAL'}
                onToggleMaximize={() => setMaximizedPane((p) => (p === 'SAGITTAL' ? 'NONE' : 'SAGITTAL'))}
                isActive={activePane === 'SAGITTAL'}
                onActivate={() => setActivePane('SAGITTAL')}
              />
            )}

            {(maximizedPane === 'NONE' || maximizedPane === 'CORONAL') && (
              <MprViewport
                plane="CORONAL"
                volume={effectiveVolume}
                lut={planningLut}
                patientPosition={patient.position}
                isocenterOffsetMm={patient.isocenterOffsetMm}
                crosshairMm={crosshairMm}
                onCrosshairChange={setCrosshairMm}
                stack={activeStack}
                onStackChange={updateActiveStack}
                surveyAcquired={surveyAcquired}
                referenceSeries={planningRefSeries.CORONAL ?? null}
                onClearReference={() =>
                  setPlanningRefSeries((prev) => {
                    const next = { ...prev };
                    delete next.CORONAL;
                    return next;
                  })
                }
                isMaximized={maximizedPane === 'CORONAL'}
                onToggleMaximize={() => setMaximizedPane((p) => (p === 'CORONAL' ? 'NONE' : 'CORONAL'))}
                isActive={activePane === 'CORONAL'}
                onActivate={() => setActivePane('CORONAL')}
              />
            )}

            {(maximizedPane === 'NONE' || maximizedPane === 'ACQUIRED') && (
              <AcquiredViewer
                seriesList={acquiredSeries}
                selectedSeriesId={selectedSeriesId}
                onSelectSeries={setSelectedSeriesId}
                onUseAsPlanningRef={handleUseSeriesAsPlanningRef}
                activePlanningRefIds={Object.values(planningRefSeries)
                  .filter((s): s is AcquiredSeries => Boolean(s))
                  .map((s) => s.id)}
                isMaximized={maximizedPane === 'ACQUIRED'}
                onToggleMaximize={() => setMaximizedPane((p) => (p === 'ACQUIRED' ? 'NONE' : 'ACQUIRED'))}
                isActive={activePane === 'ACQUIRED'}
                onActivate={() => setActivePane('ACQUIRED')}
              />
            )}
          </section>

          <ParameterPanel
            sequence={selectedSeq}
            metrics={activeMetrics}
            scanner={scanner}
            volume={effectiveVolume}
            onUpdateParams={updateSelectedSeqParams}
            onRenameSequence={(name) => {
              if (!selectedSeq) return;
              setSequences((prev) => prev.map((s) => (s.id === selectedSeq.id ? { ...s, name } : s)));
            }}
            onResetSequence={handleResetSequence}
            disabled={isScanning}
          />
        </main>
      )}

      {viewMode === 'VOLUME_VIEW' && (
        <VolumeView
          volume={effectiveVolume}
          acquiredSeries={acquiredSeries}
          patient={patient}
          scanner={scanner}
          onSaveReformattedSeries={(newSeries) => {
            setAcquiredSeries((prev) => [...prev, newSeries]);
            setSelectedSeriesId(newSeries.id);
            setSurveyAcquired(true);
          }}
          onGoToConsole={() => setViewMode('CONSOLE')}
        />
      )}

      {viewMode === 'KSPACE' && selectedSeq && (
        <KSpaceLab
          volume={effectiveVolume}
          activeSeries={activeSeriesObj}
          activeSeqType={selectedSeq.type}
          activeParams={selectedSeq.params}
          field={scanner.fieldStrength}
        />
      )}

      {viewMode === 'TEACHING' && (
        <TeachingPanel
          selectedSequence={selectedSeq}
          metrics={activeMetrics}
          field={scanner.fieldStrength}
          onGoToConsole={() => setViewMode('CONSOLE')}
          onPrepareExercise={handlePrepareExercise}
        />
      )}

      {viewMode === 'PATIENT' && (
        <PatientEquipmentView
          patient={patient}
          onPatientChange={setPatient}
          scanner={scanner}
          onScannerChange={setScanner}
          activeVolume={effectiveVolume}
          onSwitchVolume={(kind) => {
            if (kind === 'BRAIN_REAL') {
              handleSelectProtocol(scanner.fieldStrength === 3.0 ? 'proto-brain-3' : 'proto-brain-1.5');
            } else if (kind === 'CSPINE') {
              handleSelectProtocol('proto-cspine');
            } else if (kind === 'LSPINE') {
              handleSelectProtocol('proto-lspine');
            } else if (kind === 'SHOULDER') {
              handleSelectProtocol('proto-shoulder');
            } else if (kind === 'ELBOW') {
              handleSelectProtocol('proto-elbow');
            } else if (kind === 'WRIST') {
              handleSelectProtocol('proto-wrist');
            } else if (kind === 'HAND') {
              handleSelectProtocol('proto-hand');
            } else if (kind === 'ABDOMEN') {
              handleSelectProtocol('proto-abdomen');
            } else if (kind === 'PROSTATE') {
              handleSelectProtocol('proto-prostate');
            } else if (kind === 'KNEE') {
              handleSelectProtocol('proto-knee');
            } else if (kind === 'ANKLE') {
              handleSelectProtocol('proto-ankle');
            } else if (kind === 'FOOT') {
              handleSelectProtocol('proto-foot');
            } else if (kind === 'QA') {
              setPlanningRefSeries({});
              setActiveVolume(qaVolume);
            } else {
              setPlanningRefSeries({});
              setActiveVolume(brainVolume);
            }
            setSurveyAcquired(true);
          }}
          onImportVolume={(vol) => {
            setPlanningRefSeries({});
            setActiveVolume(vol);
            setSurveyAcquired(true);
          }}
          onGoToConsole={() => setViewMode('CONSOLE')}
        />
      )}

      <ScanControlBar
        isScanning={isScanning}
        isPaused={isPaused}
        phaseLabel={phaseLabel}
        progressPercent={progressPercent}
        remainingSec={remainingSec}
        speed={scanSpeed}
        onSpeedChange={setScanSpeed}
        onStartScan={handleStartScan}
        onRunAllPending={handleRunAllPending}
        onTogglePause={() => setIsPaused((p) => !p)}
        onStopScan={() => {
          scanCancelRef.current = true;
        }}
        onRepeatSelected={() => {
          if (selectedSeq) handleDuplicateSeq(selectedSeq.id);
        }}
        onExportReport={() =>
          exportStudyReportHtml(
            patient,
            scanner,
            effectiveVolume,
            acquiredSeries,
            pathologyEnabled ? availablePathology : null
          )
        }
        canStart={Boolean(selectedSeq)}
        pendingCount={pendingCount}
        acquiredCount={acquiredSeries.length}
        hasBlockingError={hasBlockingError}
        selectedSeqName={selectedSeq?.name ?? ''}
      />
    </div>
  );
}

export default App;
