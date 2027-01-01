export type FieldStrength = 1.5 | 3.0;

export type PatientPosition = 'HFS' | 'HFP' | 'FFS' | 'FFP';

export type CoilType =
  | 'dStream HeadNeck 20ch'
  | 'dStream Head 32ch'
  | 'dStream Spine 16ch'
  | 'dStream Torso 32ch'
  | 'dStream Shoulder 8ch'
  | 'dStream Flex-M / Elbow 8ch'
  | 'dStream Wrist / Hand 8ch'
  | 'dStream Knee 16ch'
  | 'dStream Ankle / Foot 8ch';

export type AnatomyRegion =
  | 'Cerebro'
  | 'Columna Cervical'
  | 'Columna Dorsal'
  | 'Columna Lumbar'
  | 'Hombro'
  | 'Codo'
  | 'Muñeca'
  | 'Mano'
  | 'Abdomen'
  | 'Pelvis'
  | 'Próstata'
  | 'Rodilla'
  | 'Tobillo'
  | 'Pie'
  | 'Mama'
  | 'Angiorresonancia'
  | 'Cardiorresonancia';

export type SequenceType =
  | 'SURVEY'
  | 'T1_SE'
  | 'T2_TSE'
  | 'PD_TSE'
  | 'PD_FS'
  | 'FLAIR'
  | 'STIR'
  | 'DWI'
  | 'ADC'
  | 'GRE_FFE'
  | 'BSSFP'
  | 'T1_3D'
  | 'THRIVE_LAVA'
  | 'DIXON'
  | 'TOF_MRA'
  | 'SWI';

export type DixonOutput = 'WATER' | 'FAT' | 'IN_PHASE' | 'OUT_PHASE';
export type ContrastPhase = 'PRE' | 'ARTERIAL' | 'PORTAL_VENOUS' | 'DELAYED';

export type FatSuppressionType =
  | 'NONE'
  | 'SPIR'
  | 'SPAIR'
  | 'STIR'
  | 'WATER_EXCITATION'
  | 'DIXON';

export type PlaneOrientation = 'AXIAL' | 'SAGITTAL' | 'CORONAL' | 'OBLIQUE';

export type PhaseDirection = 'AP' | 'RL' | 'FH';

export type AcquisitionMode = '2D' | '3D';

export type SequenceStatus =
  | 'PENDING'
  | 'PREPARING'
  | 'SCANNING'
  | 'RECONSTRUCTING'
  | 'COMPLETED'
  | 'CANCELLED';

export type ScanSpeed = 1 | 2 | 5 | 10 | 30 | 0; // 0 = Instant

export type AppViewMode = 'CONSOLE' | 'VOLUME_VIEW' | 'KSPACE' | 'TEACHING' | 'PATIENT';

export interface Vec3 {
  x: number; // Right (+) / Left (-) in mm (RAS)
  y: number; // Anterior (+) / Posterior (-) in mm (RAS)
  z: number; // Superior (+) / Inferior (-) in mm (RAS)
}

export interface SatBand {
  id: string;
  label: string;
  enabled: boolean;
  center: Vec3;
  normal: Vec3;
  thicknessMm: number;
}

export interface StackGeometry {
  id: string;
  name: string;
  orientation: PlaneOrientation;
  center: Vec3; // Physical center in mm (RAS)
  /**
   * Euler angles in degrees applied relative to base plane orientation:
   * angRL: rotation around Right-Left axis (tilt seen on Sagittal view: pitch)
   * angAP: rotation around Anterior-Posterior axis (tilt seen on Coronal view: roll)
   * angFH: rotation around Foot-Head axis (in-plane rotation seen on Axial view: yaw)
   */
  angRL: number;
  angAP: number;
  angFH: number;
  fovRead: number; // mm (frequency encoding FOV)
  fovPhase: number; // mm (phase encoding FOV)
  sliceThickness: number; // mm
  gap: number; // mm
  numSlices: number;
  phaseDirection: PhaseDirection;
  foldOverSuppression: boolean;
  oversamplingPercent: number; // 0..100%
  invertOrder: boolean;
  satBands: SatBand[];
}

export interface ArtifactConfig {
  enabled: boolean;
  motionLevel: number; // 0..100 (ghosting along phase)
  aliasingEnabled: boolean; // auto from FOV/oversampling or forced
  chemicalShiftEnabled: boolean; // type 1 along freq
  gibbsLevel: number; // 0..100
  susceptibilityLevel: number; // 0..100
  noiseMultiplier: number; // 0..3 (1 = physical default)
  crossTalkEnabled: boolean;
  b0Inhomogeneity: number; // 0..100
  fatSatFailure: number; // 0..100
  metalArtifact: boolean;
  zipperArtifact: boolean;
  spikeArtifact: boolean;
  senseArtifact: number; // 0..100
}

export interface SequenceParams {
  // Mode & Geometry
  mode: AcquisitionMode;
  stacks: StackGeometry[];
  activeStackIndex: number;
  linkedGeometryFromId?: string;
  sliceScanOrder: 'DEFAULT' | 'INTERLEAVED' | 'ASCENDING' | 'DESCENDING';

  // Contrast
  tr: number; // ms
  te: number; // ms
  ti: number; // ms (0 if unused)
  flipAngle: number; // degrees
  turboFactor: number; // ETL (1 for SE/GRE)
  echoSpacing: number; // ms
  refocusingAngle: number; // degrees (TSE)
  fatSuppression: FatSuppressionType;
  profileOrder: 'LINEAR' | 'LOW_HIGH' | 'ASYMMETRIC';
  driveEquilibrium: boolean; // Philips DRIVE (boosts CSF on T2 TSE)
  mtc: boolean; // Magnetization Transfer Contrast
  dixonOutput: DixonOutput; // mDIXON / LAVA-Flex output contrast
  contrastPhase: ContrastPhase; // Dynamic contrast phase (THRIVE / LAVA)

  // Resolution
  matrixFreq: number; // e.g., 256
  matrixPhase: number; // e.g., 256
  reconMatrix: number; // e.g., 256, 320, 512 (zero-filling)
  scanPercentage: number; // 50..100%
  halfscan: number; // 0.6..1.0 (Partial Fourier)
  bandwidthHzPx: number; // Hz/pixel
  clearHomogeneity: boolean; // Philips CLEAR B1 uniformity correction

  // Acceleration & Motion
  senseFactor: number; // 1.0..4.0
  compressedSense: boolean;
  csSenseFactor: number; // 1.0..5.0
  nsa: number; // 1..8
  multiVane: boolean; // Philips MultiVane XD motion reduction

  // Diffusion
  bValues: number[]; // e.g., [0, 1000]
  diffusionDirections: number; // 3, 6, 12
  epiFactor: number; // e.g., 45
  computeAdc: boolean;

  // Physiology
  cardiacGating: boolean;
  respiratoryTrigger: boolean;
  heartRateBpm: number;
  triggerDelayMs: number;
  breathHold: boolean;

  // Safety
  sarMode: 'NORMAL' | 'FIRST_LEVEL';
  pnsMode: 'NORMAL' | 'MODERATE' | 'HIGH';

  // Artifacts
  artifacts: ArtifactConfig;
}

export interface SequenceItem {
  id: string;
  name: string;
  type: SequenceType;
  status: SequenceStatus;
  params: SequenceParams;
  baselineParams?: SequenceParams; // For before/after comparison
  acquiredSeriesId?: string;
}

export interface DynamicMetrics {
  scanTimeSec: number;
  minTrMs: number;
  minTeMs: number;
  tseShotDurationMs: number;
  effectivePhaseMatrix: number;
  relativeSnr: number; // Normalized to 100 baseline
  relativeCnrWmGm: number;
  relativeCnrCsfGm: number;
  voxelReadMm: number;
  voxelPhaseMm: number;
  voxelSliceMm: number;
  voxelVolumeMm3: number;
  reconPixelMm: number;
  coverageMm: number;
  wfsPixels: number;
  wfsMm: number;
  sarWkg: number; // Educational estimate only
  b1RmsUt: number; // Educational B1+rms estimate in uT
  pnsPercent: number; // Educational estimate only
  aliasingRisk: boolean;
  crossTalkRisk: boolean;
  warnings: MetricWarning[];
}

export interface MetricWarning {
  severity: 'info' | 'warning' | 'error';
  code: string;
  message: string;
}

export interface PatientRecord {
  id: string;
  name: string;
  patientId: string; // Fictitious MRN
  age: number;
  weightKg: number;
  heightCm: number;
  position: PatientPosition;
  isocenterOffsetMm: number;
  studyDescription: string;
  anatomyRegion: AnatomyRegion;
}

export interface ScannerConfig {
  modelName: string;
  fieldStrength: FieldStrength;
  maxGradientMTm: number;
  maxSlewRateTmS: number;
  coil: CoilType;
  sarLimitNormalWkg: number;
  sarLimitFirstLevelWkg: number;
}

export interface AcquiredSlice {
  index: number;
  width: number;
  height: number;
  data: Float32Array; // Signal intensity [0..~1000]
  centerMm: Vec3;
  sliceLocationMm: number;
  bValue?: number;
  isAdc?: boolean;
}

export interface AcquiredSeries {
  id: string;
  sequenceId: string;
  sequenceName: string;
  sequenceType: SequenceType;
  timestamp: string;
  scannerSnapshot: ScannerConfig;
  patientSnapshot: PatientRecord;
  paramsSnapshot: SequenceParams; // Immutable deep copy
  metricsSnapshot: DynamicMetrics;
  slices: AcquiredSlice[];
  defaultWindowWidth: number;
  defaultWindowLevel: number;
}

export interface ProtocolTemplate {
  id: string;
  name: string;
  region: AnatomyRegion;
  fieldStrength: FieldStrength;
  available: boolean;
  description: string;
  sequences: Omit<SequenceItem, 'id' | 'status' | 'acquiredSeriesId'>[];
}

export interface PathologyLesion {
  centerMm: Vec3;
  radiiMm: Vec3;
  tissueId: number;
  /** Peak blend weight [0..1], default 0.92 */
  strength?: number;
}

export interface PathologyCase {
  id: string;
  title: string;
  shortLabel: string;
  clinicalHint: string;
  recommendedSequences: string;
  lesions: PathologyLesion[];
}

export interface VolumeData {
  id: string;
  name: string;
  sourceLabel: string;
  isPhantom: boolean;
  isSegmented: boolean;
  dims: [number, number, number]; // [nx, ny, nz] in RAS
  spacingMm: [number, number, number]; // [dx, dy, dz]
  originMm: [number, number, number]; // physical coord of voxel (0,0,0)
  /**
   * For segmented brain/QA phantoms:
   * tissueIds: Uint8Array of TissueId
   * textureMod: Float32Array [0.75..1.25] subtle anatomical micro-variation
   * For imported NIfTI/DICOM scalar volumes:
   * scalarData: Float32Array normalized [0..1]
   */
  tissueIds?: Uint8Array;
  textureMod?: Float32Array;
  scalarData?: Float32Array;
  /** Co-registered real human MRI T1w and T2w volumes (0..255) for continuous physics contrast synthesis */
  t1Real?: Uint8Array;
  t2Real?: Uint8Array;
  /** Optional educational pathology overlay synthesized physically at sampling time */
  activePathology?: PathologyCase | null;
}

export const TissueId = {
  AIR: 0,
  CSF: 1,
  GM: 2,
  WM: 3,
  FAT: 4,
  MUSCLE: 5,
  BONE: 6,
  BLOOD: 7,
  MARKER: 8,
  LIVER: 9,
  SPLEEN: 10,
  KIDNEY: 11,
  MARROW: 12,
  CARTILAGE: 13,
  PROSTATE_PZ: 14,
  PROSTATE_TZ: 15,
  PATH_EDEMA_STROKE: 16,
  PATH_HYPERVASCULAR: 17,
  PATH_PROSTATE_PIRADS: 18,
} as const;

export type TissueIdType = (typeof TissueId)[keyof typeof TissueId];
