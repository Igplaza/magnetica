import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import type { AcquiredSeries, FieldStrength, SequenceParams, SequenceType, VolumeData } from '../types/mri';
import {
  applyKSpaceManipulations,
  fft2D,
  ifft2DMagnitude,
  kspaceLogMagnitude,
  resampleToSquare,
  type KSpaceFilterOptions,
} from '../reconstruction/kspaceEngine';
import { getViewportBasis, reconstructSliceFromVolume } from '../geometry/mprEngine';
import { buildTissueSignalLUT } from '../physics/mriPhysics';

interface KSpaceLabProps {
  volume: VolumeData;
  activeSeries: AcquiredSeries | null;
  activeSeqType: SequenceType;
  activeParams: SequenceParams;
  field: FieldStrength;
}

const FFT_SIZE = 128;

const DEFAULT_OPTS: KSpaceFilterOptions = {
  fillOrder: 'LINEAR',
  fillPercent: 100,
  partialFourier: 1.0,
  subsampleStep: 1,
  lowPassRadius: 1.0,
  highPassRadius: 0.0,
  zeroFillPercent: 0,
  removeLineIndex: null,
  spikeCoord: null,
};

export const KSpaceLab: React.FC<KSpaceLabProps> = ({
  volume,
  activeSeries,
  activeSeqType,
  activeParams,
  field,
}) => {
  const [opts, setOpts] = useState<KSpaceFilterOptions>(DEFAULT_OPTS);
  const [animating, setAnimating] = useState(false);

  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ksCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Source 128x128 slice: use active acquired series middle slice if available, else axial brain slice
  const sourceImage = useMemo(() => {
    if (activeSeries && activeSeries.slices.length > 0) {
      const mid = activeSeries.slices[Math.floor(activeSeries.slices.length / 2)];
      return resampleToSquare(mid.data, mid.width, mid.height, FFT_SIZE);
    }
    const vp = getViewportBasis('AXIAL');
    const lut = buildTissueSignalLUT(activeSeqType === 'SURVEY' ? 'T2_TSE' : activeSeqType, activeParams, field);
    return reconstructSliceFromVolume(
      volume,
      { x: 0, y: 0, z: 12 },
      vp.right,
      vp.down,
      vp.normal,
      230,
      230,
      4.0,
      FFT_SIZE,
      FFT_SIZE,
      lut
    );
  }, [volume, activeSeries, activeSeqType, activeParams, field]);

  const baseKSpace = useMemo(() => fft2D(sourceImage, FFT_SIZE), [sourceImage]);

  const { modifiedKs, reconstructed, logMag } = useMemo(() => {
    const mod = applyKSpaceManipulations(baseKSpace, opts);
    const rec = ifft2DMagnitude(mod);
    const logM = kspaceLogMagnitude(mod);
    return { modifiedKs: mod, reconstructed: rec, logMag: logM };
  }, [baseKSpace, opts]);

  // Progressive filling animation
  useEffect(() => {
    if (!animating) return;
    const timer = window.setInterval(() => {
      setOpts((prev) => {
        const next = prev.fillPercent >= 100 ? 4 : prev.fillPercent + 4;
        return { ...prev, fillPercent: Math.min(100, next) };
      });
    }, 110);
    return () => window.clearInterval(timer);
  }, [animating]);

  // Render helper
  const drawGray = (canvas: HTMLCanvasElement | null, data: Float32Array, autoScale = true) => {
    if (!canvas) return;
    canvas.width = FFT_SIZE;
    canvas.height = FFT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(FFT_SIZE, FFT_SIZE);
    let maxV = 255;
    if (autoScale) {
      maxV = 1e-6;
      for (let i = 0; i < data.length; i++) if (data[i] > maxV) maxV = data[i];
    }
    const scale = 255 / Math.max(1e-6, maxV);
    for (let i = 0; i < data.length; i++) {
      const v = Math.max(0, Math.min(255, Math.round(data[i] * scale)));
      const p = i * 4;
      imgData.data[p] = v;
      imgData.data[p + 1] = v;
      imgData.data[p + 2] = v;
      imgData.data[p + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  };

  useEffect(() => {
    drawGray(origCanvasRef.current, sourceImage, true);
    drawGray(ksCanvasRef.current, logMag, false);
    drawGray(recCanvasRef.current, reconstructed, true);
  }, [sourceImage, logMag, reconstructed, modifiedKs]);

  return (
    <div className="subview-container" data-testid="kspace-lab">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div>
          <h2 className="section-title" style={{ margin: 0 }}>
            Laboratorio Interactivo de Espacio K y Reconstrucción FFT 2D
          </h2>
          <span style={{ color: '#94a3b8', fontSize: 11.5 }}>
            El centro del espacio K codifica contraste y SNR; la periferia codifica detalles finos y bordes.
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn btn-primary"
            onClick={() => {
              if (!animating && opts.fillPercent >= 100) {
                setOpts((p) => ({ ...p, fillPercent: 4 }));
              }
              setAnimating((a) => !a);
            }}
          >
            {animating ? <Pause size={13} /> : <Play size={13} />}
            {animating ? 'Pausar Llenado' : 'Animar Llenado'}
          </button>
          <button
            className="btn"
            onClick={() => {
              setAnimating(false);
              setOpts(DEFAULT_OPTS);
            }}
          >
            <RotateCcw size={13} /> Restablecer
          </button>
        </div>
      </div>

      {/* 3 Synchronized Canvases */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 14 }}>
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 600, marginBottom: 8, color: '#38bdf8' }}>1. Imagen Original</div>
          <canvas
            ref={origCanvasRef}
            style={{ width: '100%', maxWidth: 320, aspectRatio: '1', background: '#000', imageRendering: 'auto', borderRadius: 4 }}
          />
        </div>
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 600, marginBottom: 8, color: '#facc15' }}>2. Espacio K (Magnitud Log)</div>
          <canvas
            ref={ksCanvasRef}
            style={{ width: '100%', maxWidth: 320, aspectRatio: '1', background: '#000', imageRendering: 'pixelated', borderRadius: 4 }}
          />
        </div>
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 600, marginBottom: 8, color: '#34d399' }}>3. Reconstrucción (IFFT 2D)</div>
          <canvas
            ref={recCanvasRef}
            style={{ width: '100%', maxWidth: 320, aspectRatio: '1', background: '#000', imageRendering: 'auto', borderRadius: 4 }}
          />
        </div>
      </div>

      {/* Interactive K-Space Controls */}
      <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="param-row">
            <span className="param-label">Orden de llenado</span>
            <select
              className="select"
              value={opts.fillOrder}
              onChange={(e) => setOpts((p) => ({ ...p, fillOrder: e.target.value as 'LINEAR' | 'CENTRIC' }))}
            >
              <option value="LINEAR">Lineal (Secuencial)</option>
              <option value="CENTRIC">Céntrico (Centro primero)</option>
            </select>
          </div>
          <div className="param-row">
            <span className="param-label">Llenado progresivo ({opts.fillPercent}%)</span>
            <input
              type="range"
              min={4}
              max={100}
              value={opts.fillPercent}
              onChange={(e) => setOpts((p) => ({ ...p, fillPercent: Number(e.target.value) }))}
            />
          </div>
          <div className="param-row">
            <span className="param-label">Partial Fourier ({Math.round(opts.partialFourier * 100)}%)</span>
            <input
              type="range"
              min={55}
              max={100}
              value={Math.round(opts.partialFourier * 100)}
              onChange={(e) => setOpts((p) => ({ ...p, partialFourier: Number(e.target.value) / 100 }))}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="param-row">
            <span className="param-label">Paso bajo / Solo centro ({Math.round(opts.lowPassRadius * 100)}%)</span>
            <input
              type="range"
              min={8}
              max={100}
              value={Math.round(opts.lowPassRadius * 100)}
              onChange={(e) => setOpts((p) => ({ ...p, lowPassRadius: Number(e.target.value) / 100 }))}
            />
          </div>
          <div className="param-row">
            <span className="param-label">Paso alto / Solo periferia ({Math.round(opts.highPassRadius * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={60}
              value={Math.round(opts.highPassRadius * 100)}
              onChange={(e) => setOpts((p) => ({ ...p, highPassRadius: Number(e.target.value) / 100 }))}
            />
          </div>
          <div className="param-row">
            <span className="param-label">Zero-filling bordes ({opts.zeroFillPercent}%)</span>
            <input
              type="range"
              min={0}
              max={70}
              value={opts.zeroFillPercent}
              onChange={(e) => setOpts((p) => ({ ...p, zeroFillPercent: Number(e.target.value) }))}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="param-row">
            <span className="param-label">Submuestreo (Aliasing)</span>
            <select
              className="select"
              value={opts.subsampleStep}
              onChange={(e) => setOpts((p) => ({ ...p, subsampleStep: Number(e.target.value) }))}
            >
              <option value={1}>1× (Sin submuestreo)</option>
              <option value={2}>2× (Aliasing clásico)</option>
              <option value={3}>3× (Solapamiento severo)</option>
            </select>
          </div>
          <div className="param-row">
            <span className="param-label">Eliminar línea central</span>
            <input
              type="checkbox"
              checked={opts.removeLineIndex !== null}
              onChange={(e) => setOpts((p) => ({ ...p, removeLineIndex: e.target.checked ? 58 : null }))}
            />
          </div>
          <div className="param-row">
            <span className="param-label">Inyectar Spike (Espiga RF)</span>
            <input
              type="checkbox"
              checked={opts.spikeCoord !== null}
              onChange={(e) =>
                setOpts((p) => ({
                  ...p,
                  spikeCoord: e.target.checked ? { kx: 78, ky: 74, amplitude: 1.0 } : null,
                }))
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
};
