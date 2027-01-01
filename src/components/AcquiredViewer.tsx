import React, { useEffect, useRef, useState } from 'react';
import {
  Circle,
  Columns2,
  Contrast,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
} from 'lucide-react';
import type { AcquiredSeries } from '../types/mri';
import { formatDuration } from '../physics/mriPhysics';

interface AcquiredViewerProps {
  seriesList: AcquiredSeries[];
  selectedSeriesId: string | null;
  onSelectSeries: (id: string) => void;
  onUseAsPlanningRef?: (series: AcquiredSeries) => void;
  activePlanningRefIds?: string[];
  isMaximized: boolean;
  onToggleMaximize: () => void;
  isActive: boolean;
  onActivate: () => void;
}

type ToolMode = 'WL' | 'RULER' | 'ROI';

interface Pt {
  x: number;
  y: number;
}

export const AcquiredViewer: React.FC<AcquiredViewerProps> = ({
  seriesList,
  selectedSeriesId,
  onSelectSeries,
  onUseAsPlanningRef,
  activePlanningRefIds = [],
  isMaximized,
  onToggleMaximize,
  isActive,
  onActivate,
}) => {
  const [compareMode, setCompareMode] = useState(false);
  const [compareSeriesId, setCompareSeriesId] = useState<string | null>(null);
  const [sliceIdx, setSliceIdx] = useState(0);
  const [wl, setWl] = useState({ width: 700, level: 340 });
  const [invert, setInvert] = useState(false);
  const [showOverlay, setShowOverlay] = useState(true);
  const [cinePlaying, setCinePlaying] = useState(false);
  const [tool, setTool] = useState<ToolMode>('WL');
  const [rulerPts, setRulerPts] = useState<[Pt, Pt] | null>(null);
  const [roiCircle, setRoiCircle] = useState<{ cx: number; cy: number; r: number } | null>(null);

  const primarySeries = seriesList.find((s) => s.id === selectedSeriesId) ?? seriesList[seriesList.length - 1] ?? null;
  const secondarySeries =
    compareMode && seriesList.length > 1
      ? seriesList.find((s) => s.id === compareSeriesId && s.id !== primarySeries?.id) ??
        [...seriesList].reverse().find((s) => s.id !== primarySeries?.id) ??
        null
      : null;

  // Reset slice index and W/L when switching primary series
  useEffect(() => {
    if (!primarySeries) return;
    setSliceIdx(Math.floor(primarySeries.slices.length / 2));
    setWl({
      width: primarySeries.defaultWindowWidth,
      level: primarySeries.defaultWindowLevel,
    });
    setRulerPts(null);
    setRoiCircle(null);
  }, [primarySeries?.id]);

  // Cine loop
  useEffect(() => {
    if (!cinePlaying || !primarySeries || primarySeries.slices.length <= 1) return;
    const timer = window.setInterval(() => {
      setSliceIdx((prev) => (prev + 1) % primarySeries.slices.length);
    }, 180);
    return () => window.clearInterval(timer);
  }, [cinePlaying, primarySeries]);

  const autoWindowLevel = () => {
    if (!primarySeries) return;
    const sl = primarySeries.slices[Math.min(sliceIdx, primarySeries.slices.length - 1)];
    if (!sl) return;
    let maxV = 0;
    for (let i = 0; i < sl.data.length; i++) {
      if (sl.data[i] > maxV) maxV = sl.data[i];
    }
    const w = Math.max(80, Math.round(maxV * 0.95));
    const l = Math.round(maxV * 0.45);
    setWl({ width: w, level: l });
  };

  const exportCurrentSlicePng = () => {
    if (!primarySeries) return;
    const sl = primarySeries.slices[Math.min(sliceIdx, primarySeries.slices.length - 1)];
    if (!sl) return;
    const c = document.createElement('canvas');
    c.width = sl.width;
    c.height = sl.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(sl.width, sl.height);
    const minW = wl.level - wl.width / 2;
    const invW = 255 / Math.max(1, wl.width);
    for (let i = 0; i < sl.data.length; i++) {
      let v = Math.max(0, Math.min(255, Math.round((sl.data[i] - minW) * invW)));
      if (invert) v = 255 - v;
      const p = i * 4;
      img.data[p] = v;
      img.data[p + 1] = v;
      img.data[p + 2] = v;
      img.data[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `MAGNETICA_${primarySeries.sequenceName.replace(/[^a-z0-9]/gi, '_')}_c${sliceIdx + 1}.png`;
    a.click();
  };

  const isPrimaryRef = Boolean(primarySeries && activePlanningRefIds.includes(primarySeries.id));

  return (
    <div
      className={`viewport-card ${isActive ? 'active-vp' : ''}`}
      onClick={onActivate}
      data-testid="acquired-viewer"
    >
      <div className="viewport-toolbar">
        <div className="viewport-title" style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
          <span className="plane-badge" style={{ background: '#14332a', color: '#34d399' }}>
            ADQ
          </span>
          {seriesList.length > 0 ? (
            <select
              className="select"
              style={{
                flex: 1,
                minWidth: 50,
                maxWidth: 120,
                padding: '1px 4px',
                fontSize: 10,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              value={primarySeries?.id ?? ''}
              onChange={(e) => onSelectSeries(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              data-testid="acquired-series-select"
            >
              {seriesList.map((s, idx) => (
                <option key={s.id} value={s.id}>
                  S{idx + 1}: {s.sequenceName} ({s.slices.length}c)
                </option>
              ))}
            </select>
          ) : (
            <span style={{ color: '#64748b', fontSize: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Sin series
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
          {primarySeries && onUseAsPlanningRef && (
            <button
              className={`btn ${isPrimaryRef ? 'btn-primary' : ''}`}
              style={{
                padding: '1px 5px',
                fontSize: 9.5,
                gap: 2,
                marginRight: 2,
                flexShrink: 0,
                whiteSpace: 'nowrap',
                borderColor: isPrimaryRef ? '#10b981' : 'rgba(0, 168, 232, 0.5)',
                color: isPrimaryRef ? '#061318' : '#00a8e8',
                background: isPrimaryRef ? '#10b981' : 'rgba(0, 168, 232, 0.14)',
              }}
              title="Cargar esta serie adquirida en su visor MPR para planificar las siguientes secuencias sobre ella"
              onClick={(e) => {
                e.stopPropagation();
                onUseAsPlanningRef(primarySeries);
              }}
              data-testid="use-as-ref-btn"
            >
              <Crosshair size={10} /> Plan
            </button>
          )}
          <button
            className={`btn-icon ${tool === 'WL' ? 'active' : ''}`}
            style={{ padding: '2px 3px' }}
            title="Window / Level (arrastrar)"
            onClick={(e) => {
              e.stopPropagation();
              setTool('WL');
            }}
          >
            <SlidersHorizontal size={11} />
          </button>
          <button
            className={`btn-icon ${tool === 'RULER' ? 'active' : ''}`}
            style={{ padding: '2px 3px' }}
            title="Regla de distancia (mm)"
            onClick={(e) => {
              e.stopPropagation();
              setTool('RULER');
            }}
          >
            <Ruler size={11} />
          </button>
          <button
            className={`btn-icon ${tool === 'ROI' ? 'active' : ''}`}
            style={{ padding: '2px 3px' }}
            title="ROI circular (Media / DE)"
            onClick={(e) => {
              e.stopPropagation();
              setTool('ROI');
            }}
          >
            <Circle size={11} />
          </button>
          <button
            className="btn-icon"
            style={{ padding: '2px 3px' }}
            title="Auto Window/Level"
            onClick={(e) => {
              e.stopPropagation();
              autoWindowLevel();
            }}
          >
            <Contrast size={11} />
          </button>
          <button
            className={`btn-icon ${invert ? 'active' : ''}`}
            style={{ padding: '2px 3px' }}
            title="Invertir escala de grises"
            onClick={(e) => {
              e.stopPropagation();
              setInvert((v) => !v);
            }}
          >
            <RotateCcw size={11} />
          </button>
          <button
            className={`btn-icon ${cinePlaying ? 'active' : ''}`}
            style={{ padding: '2px 3px' }}
            title="Cine automático"
            onClick={(e) => {
              e.stopPropagation();
              setCinePlaying((v) => !v);
            }}
          >
            {cinePlaying ? <Pause size={11} /> : <Play size={11} />}
          </button>
          <button
            className={`btn-icon ${compareMode ? 'active' : ''}`}
            style={{ padding: '2px 3px' }}
            title="Comparar dos series lado a lado"
            disabled={seriesList.length < 2}
            onClick={(e) => {
              e.stopPropagation();
              setCompareMode((v) => !v);
            }}
            data-testid="compare-series-btn"
          >
            <Columns2 size={11} />
          </button>
          <button
            className="btn-icon"
            style={{ padding: '2px 3px' }}
            title="Exportar corte actual como imagen PNG"
            disabled={!primarySeries}
            onClick={(e) => {
              e.stopPropagation();
              exportCurrentSlicePng();
            }}
          >
            <Download size={11} />
          </button>
          <button
            className="btn-icon"
            style={{ padding: '2px 3px' }}
            title="Mostrar/ocultar datos técnicos"
            onClick={(e) => {
              e.stopPropagation();
              setShowOverlay((v) => !v);
            }}
          >
            {showOverlay ? <Eye size={11} /> : <EyeOff size={11} />}
          </button>
          <button
            className="btn-icon"
            style={{ padding: '2px 3px' }}
            title={isMaximized ? 'Restaurar vista' : 'Maximizar visor'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMaximize();
            }}
          >
            {isMaximized ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
          </button>
        </div>
      </div>

      {!primarySeries ? (
        <div
          className="viewport-canvas-wrap"
          style={{ flexDirection: 'column', gap: 6, color: '#64748b', padding: 16, textAlign: 'center' }}
        >
          <div style={{ fontWeight: 600, color: '#94a3b8' }}>Visor de Series Adquiridas</div>
          <div style={{ fontSize: 11 }}>
            Ejecute <strong style={{ color: '#38bdf8' }}>Start Scan</strong> para adquirir y reconstruir cortes sobre la
            geometría planificada.
          </div>
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            display: 'grid',
            gridTemplateColumns: secondarySeries ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)',
            gap: 2,
            background: '#11161e',
          }}
        >
          <SingleSeriesPane
            series={primarySeries}
            sliceIdx={Math.min(sliceIdx, primarySeries.slices.length - 1)}
            onSliceChange={setSliceIdx}
            wl={wl}
            onWlChange={setWl}
            invert={invert}
            showOverlay={showOverlay}
            tool={tool}
            rulerPts={rulerPts}
            onRulerChange={setRulerPts}
            roiCircle={roiCircle}
            onRoiChange={setRoiCircle}
            labelTag={secondarySeries ? 'Serie A' : undefined}
          />
          {secondarySeries && (
            <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, borderLeft: '1px solid #283344' }}>
              <div
                style={{
                  padding: '2px 5px',
                  background: '#141b25',
                  borderBottom: '1px solid #222c3b',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  minWidth: 0,
                  overflow: 'hidden',
                }}
              >
                <span style={{ fontSize: 9.5, color: '#fbbf24', fontWeight: 600, flexShrink: 0 }}>B:</span>
                <select
                  className="select"
                  style={{ flex: 1, minWidth: 0, padding: '1px 3px', fontSize: 9.5 }}
                  value={secondarySeries.id}
                  onChange={(e) => setCompareSeriesId(e.target.value)}
                >
                  {seriesList
                    .filter((s) => s.id !== primarySeries.id)
                    .map((s, idx) => (
                      <option key={s.id} value={s.id}>
                        {s.sequenceName} (#{idx + 1})
                      </option>
                    ))}
                </select>
              </div>
              <SingleSeriesPane
                series={secondarySeries}
                sliceIdx={Math.min(sliceIdx, secondarySeries.slices.length - 1)}
                onSliceChange={setSliceIdx}
                wl={{
                  width: secondarySeries.defaultWindowWidth,
                  level: secondarySeries.defaultWindowLevel,
                }}
                onWlChange={() => {}}
                invert={invert}
                showOverlay={showOverlay}
                tool="WL"
                rulerPts={null}
                onRulerChange={() => {}}
                roiCircle={null}
                onRoiChange={() => {}}
                labelTag="Serie B"
              />
            </div>
          )}
        </div>
      )}

      {/* Slice slider footer */}
      {primarySeries && primarySeries.slices.length > 1 && (
        <div
          style={{
            height: 24,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '0 8px',
            background: '#10151d',
            borderTop: '1px solid #1e2633',
          }}
        >
          <span className="mono" style={{ fontSize: 10, color: '#94a3b8' }}>
            Corte {Math.min(sliceIdx + 1, primarySeries.slices.length)} / {primarySeries.slices.length}
          </span>
          <input
            type="range"
            min={0}
            max={primarySeries.slices.length - 1}
            value={Math.min(sliceIdx, primarySeries.slices.length - 1)}
            onChange={(e) => setSliceIdx(Number(e.target.value))}
            style={{ flex: 1, accentColor: '#38bdf8' }}
            data-testid="acquired-slice-slider"
          />
          <span className="mono" style={{ fontSize: 10, color: '#64748b' }}>
            Loc: {primarySeries.slices[Math.min(sliceIdx, primarySeries.slices.length - 1)]?.sliceLocationMm.toFixed(1)} mm
          </span>
        </div>
      )}
    </div>
  );
};

interface SingleSeriesPaneProps {
  series: AcquiredSeries;
  sliceIdx: number;
  onSliceChange: (next: number) => void;
  wl: { width: number; level: number };
  onWlChange: (wl: { width: number; level: number }) => void;
  invert: boolean;
  showOverlay: boolean;
  tool: ToolMode;
  rulerPts: [Pt, Pt] | null;
  onRulerChange: (pts: [Pt, Pt] | null) => void;
  roiCircle: { cx: number; cy: number; r: number } | null;
  onRoiChange: (roi: { cx: number; cy: number; r: number } | null) => void;
  labelTag?: string;
}

const SingleSeriesPane: React.FC<SingleSeriesPaneProps> = ({
  series,
  sliceIdx,
  onSliceChange,
  wl,
  onWlChange,
  invert,
  showOverlay,
  tool,
  rulerPts,
  onRulerChange,
  roiCircle,
  onRoiChange,
  labelTag,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 300, h: 260 });
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; swl: { width: number; level: number } }>({
    active: false,
    sx: 0,
    sy: 0,
    swl: wl,
  });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setSize({
          w: Math.max(100, Math.floor(entry.contentRect.width)),
          h: Math.max(100, Math.floor(entry.contentRect.height)),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const slice = series.slices[sliceIdx];
  const stack = series.paramsSnapshot.stacks[series.paramsSnapshot.activeStackIndex] ?? series.paramsSnapshot.stacks[0];

  // Compute ROI stats if present
  const roiStats = (() => {
    if (!roiCircle || !slice) return null;
    const drawSize = Math.min(size.w, size.h);
    const ox = (size.w - drawSize) / 2;
    const oy = (size.h - drawSize) / 2;
    const scale = slice.width / drawSize;
    const icx = (roiCircle.cx - ox) * scale;
    const icy = (roiCircle.cy - oy) * scale;
    const ir = roiCircle.r * scale;
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = Math.max(0, Math.floor(icy - ir)); y <= Math.min(slice.height - 1, Math.ceil(icy + ir)); y++) {
      for (let x = Math.max(0, Math.floor(icx - ir)); x <= Math.min(slice.width - 1, Math.ceil(icx + ir)); x++) {
        if ((x - icx) ** 2 + (y - icy) ** 2 <= ir * ir) {
          const v = slice.data[y * slice.width + x];
          sum += v;
          sumSq += v * v;
          count++;
        }
      }
    }
    if (count === 0) return null;
    const mean = sum / count;
    const sd = Math.sqrt(Math.max(0, sumSq / count - mean * mean));
    const mmPerPx = stack.fovRead / drawSize;
    const areaMm2 = Math.PI * (roiCircle.r * mmPerPx) ** 2;
    return { mean, sd, areaMm2 };
  })();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !slice) return;
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#030508';
    ctx.fillRect(0, 0, size.w, size.h);

    const off = document.createElement('canvas');
    off.width = slice.width;
    off.height = slice.height;
    const offCtx = off.getContext('2d');
    if (offCtx) {
      const imgData = offCtx.createImageData(slice.width, slice.height);
      const minW = wl.level - wl.width / 2;
      const invW = 255 / Math.max(1, wl.width);
      for (let i = 0; i < slice.data.length; i++) {
        let v = Math.max(0, Math.min(255, Math.round((slice.data[i] - minW) * invW)));
        if (invert) v = 255 - v;
        const p = i * 4;
        imgData.data[p] = v;
        imgData.data[p + 1] = v;
        imgData.data[p + 2] = v;
        imgData.data[p + 3] = 255;
      }
      offCtx.putImageData(imgData, 0, 0);
      const drawSize = Math.min(size.w, size.h);
      const ox = (size.w - drawSize) / 2;
      const oy = (size.h - drawSize) / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, ox, oy, drawSize, drawSize);

      // Draw Ruler
      if (rulerPts) {
        const [p1, p2] = rulerPts;
        const distPx = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const distMm = distPx * (stack.fovRead / drawSize);
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.font = '600 11px JetBrains Mono, monospace';
        ctx.fillText(`${distMm.toFixed(1)} mm`, (p1.x + p2.x) / 2 + 6, (p1.y + p2.y) / 2 - 4);
        ctx.restore();
      }

      // Draw ROI
      if (roiCircle) {
        ctx.save();
        ctx.strokeStyle = '#34d399';
        ctx.fillStyle = 'rgba(52, 211, 153, 0.12)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(roiCircle.cx, roiCircle.cy, roiCircle.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (roiStats) {
          ctx.fillStyle = '#34d399';
          ctx.font = '600 10px JetBrains Mono, monospace';
          ctx.fillText(
            `Mean: ${roiStats.mean.toFixed(1)}  SD: ${roiStats.sd.toFixed(1)}  (${roiStats.areaMm2.toFixed(0)} mm²)`,
            roiCircle.cx + roiCircle.r + 6,
            roiCircle.cy
          );
        }
        ctx.restore();
      }
    }
  }, [slice, size, wl, invert, rulerPts, roiCircle, roiStats, stack.fovRead]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    dragRef.current = { active: true, sx: x, sy: y, swl: { ...wl } };
    if (tool === 'RULER') {
      onRulerChange([
        { x, y },
        { x, y },
      ]);
    } else if (tool === 'ROI') {
      onRoiChange({ cx: x, cy: y, r: 4 });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (tool === 'WL') {
      onWlChange({
        width: Math.max(40, Math.round(dragRef.current.swl.width + (x - dragRef.current.sx) * 2.2)),
        level: Math.max(10, Math.round(dragRef.current.swl.level - (y - dragRef.current.sy) * 1.8)),
      });
    } else if (tool === 'RULER') {
      onRulerChange([
        { x: dragRef.current.sx, y: dragRef.current.sy },
        { x, y },
      ]);
    } else if (tool === 'ROI') {
      const r = Math.max(4, Math.hypot(x - dragRef.current.sx, y - dragRef.current.sy));
      onRoiChange({ cx: dragRef.current.sx, cy: dragRef.current.sy, r });
    }
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const dir = e.deltaY > 0 ? 1 : -1;
    onSliceChange(Math.max(0, Math.min(series.slices.length - 1, sliceIdx + dir)));
  };

  return (
    <div className="viewport-canvas-wrap" ref={wrapRef} style={{ position: 'relative' }}>
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        style={{ cursor: tool === 'WL' ? 'ns-resize' : 'crosshair' }}
      />
      {showOverlay && slice && (
        <>
          <div className="vp-overlay-tl">
            <div style={{ color: '#38bdf8', fontWeight: 600 }}>
              {labelTag ? `[${labelTag}] ` : ''}
              {series.sequenceName} {slice.isAdc ? '(ADC)' : slice.bValue !== undefined ? `(b=${slice.bValue})` : ''}
            </div>
            <div>
              {series.scannerSnapshot.fieldStrength.toFixed(1)}T | TR {series.paramsSnapshot.tr} / TE{' '}
              {series.paramsSnapshot.te}
              {series.paramsSnapshot.ti > 0 ? ` / TI ${series.paramsSnapshot.ti}` : ''} ms
            </div>
            <div>
              FA {series.paramsSnapshot.flipAngle}° | NSA {series.paramsSnapshot.nsa} | SENSE{' '}
              {series.paramsSnapshot.senseFactor}
            </div>
          </div>
          <div className="vp-overlay-bl" style={labelTag ? { fontSize: 8.5 } : undefined}>
            {labelTag ? (
              <div>
                {stack.sliceThickness}mm/{stack.gap}mm
              </div>
            ) : (
              <>
                <div>
                  FOV {stack.fovRead}×{stack.fovPhase} | {series.paramsSnapshot.matrixFreq}×
                  {series.paramsSnapshot.matrixPhase}
                </div>
                <div>
                  {stack.sliceThickness}mm/{stack.gap}mm · Ang {stack.angRL.toFixed(0)}°,{stack.angAP.toFixed(0)}°
                </div>
              </>
            )}
          </div>
          <div className="vp-overlay-br" style={labelTag ? { fontSize: 8.5 } : undefined}>
            <div>
              Im {sliceIdx + 1}/{series.slices.length} · {formatDuration(series.metricsSnapshot.scanTimeSec)}
            </div>
            <div>
              SNR {series.metricsSnapshot.relativeSnr}
              {!labelTag ? ` · W:${wl.width} L:${wl.level}` : ''}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
