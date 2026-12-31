import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw, X } from 'lucide-react';
import type {
  AcquiredSeries,
  PatientPosition,
  StackGeometry,
  Vec3,
  VolumeData,
} from '../types/mri';
import {
  getStackCoverageMm,
  getViewportBasis,
  project3DToViewport,
  projectStackToViewport,
  reconstructSliceFromVolume,
  unprojectViewportDelta,
  vecAdd,
  vecDot,
  vecScale,
  vecSub,
} from '../geometry/mprEngine';

interface MprViewportProps {
  plane: 'AXIAL' | 'SAGITTAL' | 'CORONAL';
  volume: VolumeData;
  lut: Float32Array;
  patientPosition: PatientPosition;
  isocenterOffsetMm: number;
  crosshairMm: Vec3;
  onCrosshairChange: (next: Vec3) => void;
  stack: StackGeometry | null;
  onStackChange: (updater: (prev: StackGeometry) => StackGeometry) => void;
  surveyAcquired: boolean;
  referenceSeries?: AcquiredSeries | null;
  onClearReference?: () => void;
  isMaximized: boolean;
  onToggleMaximize: () => void;
  isActive: boolean;
  onActivate: () => void;
}

type DragMode =
  | 'NONE'
  | 'MOVE_STACK'
  | 'ROTATE_STACK'
  | 'RESIZE_U'
  | 'RESIZE_V'
  | 'RESIZE_N'
  | 'CROSSHAIR'
  | 'WL';

const SLICE_RENDER_DIM = 240;

export const MprViewport: React.FC<MprViewportProps> = ({
  plane,
  volume,
  lut,
  patientPosition,
  isocenterOffsetMm,
  crosshairMm,
  onCrosshairChange,
  stack,
  onStackChange,
  surveyAcquired,
  referenceSeries,
  onClearReference,
  isMaximized,
  onToggleMaximize,
  isActive,
  onActivate,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 360, h: 300 });
  const [wl, setWl] = useState({ width: 720, level: 340 });
  const [zoom, setZoom] = useState(1.0);
  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startStack: StackGeometry | null;
    startWl: { width: number; level: number };
    startAngleRad: number;
  }>({
    mode: 'NONE',
    startX: 0,
    startY: 0,
    startStack: null,
    startWl: { width: 720, level: 340 },
    startAngleRad: 0,
  });

  // Track container resize cleanly
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(120, Math.floor(entry.contentRect.width));
        const h = Math.max(120, Math.floor(entry.contentRect.height));
        setCanvasSize({ w, h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Auto-sync W/L when switching into or out of an acquired planning reference series
  useEffect(() => {
    if (referenceSeries) {
      setWl({
        width: referenceSeries.defaultWindowWidth,
        level: referenceSeries.defaultWindowLevel,
      });
      setZoom(1.0);
    } else {
      setWl({ width: 720, level: 340 });
      setZoom(1.0);
    }
  }, [referenceSeries?.id]);

  const vpBasis = getViewportBasis(plane);

  // Compute physical extent of the active volume so small joints fill the frame and Abdomen/Pelvis never clip
  const volExtentMm = useMemo(
    () =>
      Math.max(
        volume.dims[0] * volume.spacingMm[0],
        volume.dims[1] * volume.spacingMm[1],
        volume.dims[2] * volume.spacingMm[2]
      ),
    [volume]
  );
  const surveyViewFovMm = Math.max(130, Math.min(410, Math.ceil(volExtentMm * 1.1)));

  // Active acquired reference slice (closest to crosshair along plane normal)
  const hasRefSeries = Boolean(referenceSeries && referenceSeries.slices.length > 0);
  const refStack = hasRefSeries
    ? referenceSeries!.paramsSnapshot.stacks[referenceSeries!.paramsSnapshot.activeStackIndex] ??
      referenceSeries!.paramsSnapshot.stacks[0]
    : null;

  const refSliceIdx = useMemo(() => {
    if (!hasRefSeries || !referenceSeries) return 0;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < referenceSeries.slices.length; i++) {
      const d = Math.abs(vecDot(vecSub(referenceSeries.slices[i].centerMm, crosshairMm), vpBasis.normal));
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, [hasRefSeries, referenceSeries, crosshairMm.x, crosshairMm.y, crosshairMm.z, vpBasis.normal]);

  const activeRefSlice = hasRefSeries && referenceSeries ? referenceSeries.slices[refSliceIdx] : null;
  const baseFovMm =
    activeRefSlice && refStack ? Math.max(refStack.fovRead, refStack.fovPhase) : surveyViewFovMm;
  const effectiveFov = baseFovMm / zoom;

  // Center of the MPR plane slice: tracks acquired reference slice center or crosshair along plane normal
  const viewCenterMm: Vec3 = activeRefSlice
    ? activeRefSlice.centerMm
    : plane === 'AXIAL'
      ? { x: 0, y: 0, z: crosshairMm.z }
      : plane === 'SAGITTAL'
        ? { x: crosshairMm.x, y: 0, z: 0 }
        : { x: 0, y: crosshairMm.y, z: 0 };

  const canInteract = surveyAcquired || hasRefSeries;

  // Compute raw slice pixels when volume, crosshair position, LUT, or patient position changes (Survey mode)
  const sliceDataRef = useRef<Float32Array | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (hasRefSeries) {
      sliceDataRef.current = null;
      return;
    }
    if (!surveyAcquired) {
      sliceDataRef.current = null;
      return;
    }
    const raw = reconstructSliceFromVolume(
      volume,
      viewCenterMm,
      vpBasis.right,
      vpBasis.down,
      vpBasis.normal,
      surveyViewFovMm,
      surveyViewFovMm,
      2.0,
      SLICE_RENDER_DIM,
      SLICE_RENDER_DIM,
      lut,
      patientPosition,
      isocenterOffsetMm
    );
    sliceDataRef.current = raw;
  }, [
    hasRefSeries,
    volume,
    lut,
    patientPosition,
    isocenterOffsetMm,
    viewCenterMm.x,
    viewCenterMm.y,
    viewCenterMm.z,
    plane,
    surveyAcquired,
    surveyViewFovMm,
  ]);

  // Draw anatomy (either acquired reference series slice or 3D Survey) + crosshair + interactive 3D Stack projection
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvasSize.w;
    canvas.height = canvasSize.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#040609';
    ctx.fillRect(0, 0, canvasSize.w, canvasSize.h);

    if (!canInteract || (!activeRefSlice && !sliceDataRef.current)) {
      ctx.fillStyle = '#475569';
      ctx.font = '600 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Adquiera un Survey / Localizer para visualizar la anatomía 3D', canvasSize.w / 2, canvasSize.h / 2);
      return;
    }

    const imgW = activeRefSlice ? activeRefSlice.width : SLICE_RENDER_DIM;
    const imgH = activeRefSlice ? activeRefSlice.height : SLICE_RENDER_DIM;
    const raw = activeRefSlice ? activeRefSlice.data : sliceDataRef.current!;

    // Render grayscale image to offscreen canvas
    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement('canvas');
    }
    const off = offscreenRef.current;
    if (off.width !== imgW || off.height !== imgH) {
      off.width = imgW;
      off.height = imgH;
    }
    const offCtx = off.getContext('2d');
    if (offCtx) {
      const imgData = offCtx.createImageData(imgW, imgH);
      const minW = wl.level - wl.width / 2;
      const invW = 255 / Math.max(1, wl.width);
      for (let i = 0; i < raw.length; i++) {
        const v = Math.max(0, Math.min(255, Math.round((raw[i] - minW) * invW)));
        const p = i * 4;
        imgData.data[p] = v;
        imgData.data[p + 1] = v;
        imgData.data[p + 2] = v;
        imgData.data[p + 3] = 255;
      }
      offCtx.putImageData(imgData, 0, 0);

      const pxPerMm = Math.min(canvasSize.w, canvasSize.h) / effectiveFov;
      const drawW = (activeRefSlice && refStack ? refStack.fovRead : surveyViewFovMm) * pxPerMm;
      const drawH = (activeRefSlice && refStack ? refStack.fovPhase : surveyViewFovMm) * pxPerMm;
      const dx = (canvasSize.w - drawW) / 2;
      const dy = (canvasSize.h - drawH) / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, dx, dy, drawW, drawH);
    }

    // Draw synchronized 3D Crosshair
    const chPx = project3DToViewport(
      crosshairMm,
      plane,
      viewCenterMm,
      effectiveFov,
      canvasSize.w,
      canvasSize.h
    );
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, chPx.y);
    ctx.lineTo(canvasSize.w, chPx.y);
    ctx.moveTo(chPx.x, 0);
    ctx.lineTo(chPx.x, canvasSize.h);
    ctx.stroke();
    ctx.restore();

    // Draw Interactive 3D Stack Overlay
    if (stack) {
      const overlay = projectStackToViewport(
        stack,
        plane,
        viewCenterMm,
        effectiveFov,
        canvasSize.w,
        canvasSize.h
      );

      // 1. Saturation bands
      stack.satBands
        .filter((b) => b.enabled)
        .forEach((sb) => {
          const sbCenter = project3DToViewport(
            sb.center,
            plane,
            viewCenterMm,
            effectiveFov,
            canvasSize.w,
            canvasSize.h
          );
          const pxPerMm = Math.min(canvasSize.w, canvasSize.h) / effectiveFov;
          const thkPx = sb.thicknessMm * pxPerMm;
          ctx.save();
          ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
          ctx.lineWidth = 1;
          ctx.fillRect(sbCenter.x - 110, sbCenter.y - thkPx / 2, 220, thkPx);
          ctx.strokeRect(sbCenter.x - 110, sbCenter.y - thkPx / 2, 220, thkPx);
          ctx.restore();
        });

      // 2. Individual slice lines (in cross-section views)
      if (!overlay.isInPlaneView) {
        overlay.sliceLines.forEach((sl) => {
          ctx.beginPath();
          ctx.moveTo(sl.p1.x, sl.p1.y);
          ctx.lineTo(sl.p2.x, sl.p2.y);
          if (sl.isMiddle) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.6;
          } else if (sl.isFirst) {
            ctx.strokeStyle = '#22c55e';
            ctx.lineWidth = 1.3;
          } else if (sl.isLast) {
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 1.3;
          } else {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
            ctx.lineWidth = 0.8;
          }
          ctx.stroke();
        });
      }

      // 3. Outer Stack / FOV Box
      ctx.save();
      ctx.beginPath();
      overlay.boxCorners.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.strokeStyle = overlay.isInPlaneView ? '#38bdf8' : '#facc15';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();

      // 4. Phase (P) & Frequency (F) direction arrows
      const drawArrow = (
        from: { x: number; y: number },
        to: { x: number; y: number },
        color: string,
        label: string
      ) => {
        const len = Math.hypot(to.x - from.x, to.y - from.y);
        if (len < 6) return;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        const ang = Math.atan2(to.y - from.y, to.x - from.x);
        ctx.beginPath();
        ctx.moveTo(to.x, to.y);
        ctx.lineTo(to.x - 6 * Math.cos(ang - 0.45), to.y - 6 * Math.sin(ang - 0.45));
        ctx.lineTo(to.x - 6 * Math.cos(ang + 0.45), to.y - 6 * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();
        ctx.font = '700 10px JetBrains Mono, monospace';
        ctx.fillText(label, to.x + 4, to.y - 3);
        ctx.restore();
      };
      drawArrow(overlay.phaseArrow.from, overlay.phaseArrow.to, '#fbbf24', 'P');
      drawArrow(overlay.freqArrow.from, overlay.freqArrow.to, '#38bdf8', 'F');

      // 5. Center drag handle
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(overlay.centerPx.x, overlay.centerPx.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 6. Rotation handle + connector line
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(overlay.centerPx.x, overlay.centerPx.y);
      ctx.lineTo(overlay.rotateHandlePx.x, overlay.rotateHandlePx.y);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(overlay.rotateHandlePx.x, overlay.rotateHandlePx.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 7. FOV / Coverage resize handles
      overlay.fovHandlesPx.forEach((h) => {
        ctx.save();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(h.x - 4, h.y - 4, 8, 8);
        ctx.restore();
      });
    }
  }, [
    canvasSize,
    wl,
    zoom,
    crosshairMm,
    stack,
    plane,
    canInteract,
    activeRefSlice,
    refStack,
    surveyViewFovMm,
    surveyAcquired,
    volume,
    lut,
    patientPosition,
    isocenterOffsetMm,
    effectiveFov,
    viewCenterMm.x,
    viewCenterMm.y,
    viewCenterMm.z,
  ]);

  const getLocalCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    onActivate();
    if (!canInteract) return;
    const { x, y } = getLocalCoords(e);

    // Right click -> Window/Level
    if (e.button === 2) {
      dragRef.current = {
        mode: 'WL',
        startX: x,
        startY: y,
        startStack: stack ? structuredClone(stack) : null,
        startWl: { ...wl },
        startAngleRad: 0,
      };
      return;
    }

    if (stack) {
      const overlay = projectStackToViewport(
        stack,
        plane,
        viewCenterMm,
        effectiveFov,
        canvasSize.w,
        canvasSize.h
      );

      if (Math.hypot(x - overlay.rotateHandlePx.x, y - overlay.rotateHandlePx.y) <= 12) {
        dragRef.current = {
          mode: 'ROTATE_STACK',
          startX: x,
          startY: y,
          startStack: structuredClone(stack),
          startWl: { ...wl },
          startAngleRad: Math.atan2(y - overlay.centerPx.y, x - overlay.centerPx.x),
        };
        return;
      }

      for (const h of overlay.fovHandlesPx) {
        if (Math.hypot(x - h.x, y - h.y) <= 10) {
          dragRef.current = {
            mode: h.axis === 'u' ? 'RESIZE_U' : h.axis === 'v' ? 'RESIZE_V' : 'RESIZE_N',
            startX: x,
            startY: y,
            startStack: structuredClone(stack),
            startWl: { ...wl },
            startAngleRad: 0,
          };
          return;
        }
      }

      if (Math.hypot(x - overlay.centerPx.x, y - overlay.centerPx.y) <= 18) {
        dragRef.current = {
          mode: 'MOVE_STACK',
          startX: x,
          startY: y,
          startStack: structuredClone(stack),
          startWl: { ...wl },
          startAngleRad: 0,
        };
        return;
      }
    }

    // Default left-click: move synchronized 3D crosshair
    dragRef.current = {
      mode: 'CROSSHAIR',
      startX: x,
      startY: y,
      startStack: null,
      startWl: { ...wl },
      startAngleRad: 0,
    };
    const delta = unprojectViewportDelta(
      x - canvasSize.w / 2,
      y - canvasSize.h / 2,
      plane,
      effectiveFov,
      canvasSize.w,
      canvasSize.h
    );
    onCrosshairChange(vecAdd(viewCenterMm, delta));
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.mode === 'NONE') return;
    const { x, y } = getLocalCoords(e);

    if (drag.mode === 'WL') {
      const dx = x - drag.startX;
      const dy = y - drag.startY;
      setWl({
        width: Math.max(40, Math.round(drag.startWl.width + dx * 2.5)),
        level: Math.max(10, Math.round(drag.startWl.level - dy * 2.0)),
      });
      return;
    }

    if (drag.mode === 'CROSSHAIR') {
      const delta = unprojectViewportDelta(
        x - canvasSize.w / 2,
        y - canvasSize.h / 2,
        plane,
        effectiveFov,
        canvasSize.w,
        canvasSize.h
      );
      onCrosshairChange(vecAdd(viewCenterMm, delta));
      return;
    }

    if (!drag.startStack) return;
    const s0 = drag.startStack;

    if (drag.mode === 'MOVE_STACK') {
      const delta3D = unprojectViewportDelta(
        x - drag.startX,
        y - drag.startY,
        plane,
        effectiveFov,
        canvasSize.w,
        canvasSize.h
      );
      onStackChange((prev) => ({
        ...prev,
        center: {
          x: Math.round((s0.center.x + delta3D.x) * 10) / 10,
          y: Math.round((s0.center.y + delta3D.y) * 10) / 10,
          z: Math.round((s0.center.z + delta3D.z) * 10) / 10,
        },
      }));
    } else if (drag.mode === 'ROTATE_STACK') {
      const centerPx = project3DToViewport(
        s0.center,
        plane,
        viewCenterMm,
        effectiveFov,
        canvasSize.w,
        canvasSize.h
      );
      const curAngle = Math.atan2(y - centerPx.y, x - centerPx.x);
      let dDeg = ((curAngle - drag.startAngleRad) * 180) / Math.PI;
      if (dDeg > 180) dDeg -= 360;
      if (dDeg < -180) dDeg += 360;
      onStackChange((prev) => {
        if (plane === 'SAGITTAL') {
          return { ...prev, angRL: Math.round((s0.angRL + dDeg) * 10) / 10 };
        }
        if (plane === 'CORONAL') {
          return { ...prev, angAP: Math.round((s0.angAP + dDeg) * 10) / 10 };
        }
        return { ...prev, angFH: Math.round((s0.angFH + dDeg) * 10) / 10 };
      });
    } else if (drag.mode === 'RESIZE_U' || drag.mode === 'RESIZE_V' || drag.mode === 'RESIZE_N') {
      const centerPx = project3DToViewport(
        s0.center,
        plane,
        viewCenterMm,
        effectiveFov,
        canvasSize.w,
        canvasSize.h
      );
      const mmPerPx = effectiveFov / Math.min(canvasSize.w, canvasSize.h);
      const distMm = Math.hypot(x - centerPx.x, y - centerPx.y) * mmPerPx;
      if (drag.mode === 'RESIZE_U') {
        const nextFov = Math.max(80, Math.min(420, Math.round(distMm * 2)));
        onStackChange((prev) => ({ ...prev, fovRead: nextFov }));
      } else if (drag.mode === 'RESIZE_V') {
        const nextFov = Math.max(80, Math.min(420, Math.round(distMm * 2)));
        onStackChange((prev) => ({ ...prev, fovPhase: nextFov }));
      } else {
        // Adjust numSlices to match dragged coverage
        const targetCov = Math.max(10, Math.min(260, distMm * 2));
        const step = Math.max(1, s0.sliceThickness + s0.gap);
        const nextSlices = Math.max(1, Math.min(64, Math.round(targetCov / step)));
        onStackChange((prev) => ({ ...prev, numSlices: nextSlices }));
      }
    }
  };

  const handleMouseUp = () => {
    dragRef.current.mode = 'NONE';
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!canInteract) return;
    if (e.ctrlKey) {
      setZoom((z) => Math.max(0.7, Math.min(2.5, z - e.deltaY * 0.001)));
      return;
    }
    if (hasRefSeries && referenceSeries && referenceSeries.slices.length > 1) {
      const dir = e.deltaY > 0 ? 1 : -1;
      const nextIdx = Math.max(0, Math.min(referenceSeries.slices.length - 1, refSliceIdx + dir));
      const targetCenter = referenceSeries.slices[nextIdx].centerMm;
      onCrosshairChange({
        x: plane === 'SAGITTAL' ? Math.round(targetCenter.x * 10) / 10 : crosshairMm.x,
        y: plane === 'CORONAL' ? Math.round(targetCenter.y * 10) / 10 : crosshairMm.y,
        z: plane === 'AXIAL' ? Math.round(targetCenter.z * 10) / 10 : crosshairMm.z,
      });
      return;
    }
    const stepMm = e.deltaY > 0 ? -3.0 : 3.0;
    const halfExt = Math.max(95, Math.ceil(volExtentMm * 0.55));
    const next = vecAdd(crosshairMm, vecScale(vpBasis.normal, stepMm));
    onCrosshairChange({
      x: Math.max(-halfExt, Math.min(halfExt, Math.round(next.x * 10) / 10)),
      y: Math.max(-halfExt, Math.min(halfExt, Math.round(next.y * 10) / 10)),
      z: Math.max(-halfExt, Math.min(halfExt, Math.round(next.z * 10) / 10)),
    });
  };

  const planePosMm =
    plane === 'AXIAL'
      ? activeRefSlice
        ? activeRefSlice.centerMm.z
        : crosshairMm.z
      : plane === 'SAGITTAL'
        ? activeRefSlice
          ? activeRefSlice.centerMm.x
          : crosshairMm.x
        : activeRefSlice
          ? activeRefSlice.centerMm.y
          : crosshairMm.y;

  return (
    <div
      className={`viewport-card ${isActive ? 'active-vp' : ''}`}
      onClick={onActivate}
      data-testid={`mpr-viewport-${plane.toLowerCase()}`}
    >
      <div className="viewport-toolbar">
        <div className="viewport-title" style={{ minWidth: 0, flex: 1 }}>
          <span className="plane-badge">{plane}</span>
          {hasRefSeries && referenceSeries ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                background: 'rgba(16, 185, 129, 0.16)',
                border: '1px solid rgba(52, 211, 153, 0.45)',
                color: '#34d399',
                borderRadius: 4,
                padding: '1px 5px',
                fontSize: 10,
                fontWeight: 600,
                maxWidth: 210,
                overflow: 'hidden',
                whiteSpace: 'nowrap',
              }}
              title={`Planificando sobre serie adquirida: ${referenceSeries.sequenceName} (corte ${refSliceIdx + 1}/${referenceSeries.slices.length})`}
              data-testid={`ref-badge-${plane.toLowerCase()}`}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                REF: {referenceSeries.sequenceName} ({refSliceIdx + 1}/{referenceSeries.slices.length})
              </span>
              {onClearReference && (
                <button
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#34d399',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'inline-flex',
                  }}
                  title="Volver al Survey 3D"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClearReference();
                  }}
                  data-testid={`clear-ref-${plane.toLowerCase()}`}
                >
                  <X size={11} />
                </button>
              )}
            </span>
          ) : (
            <span className="mono" style={{ color: '#94a3b8', fontSize: '10.5px' }}>
              Pos: {planePosMm >= 0 ? '+' : ''}
              {planePosMm.toFixed(1)} mm
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            className="btn-icon"
            title="Restablecer W/L y Zoom"
            onClick={(e) => {
              e.stopPropagation();
              if (referenceSeries) {
                setWl({
                  width: referenceSeries.defaultWindowWidth,
                  level: referenceSeries.defaultWindowLevel,
                });
              } else {
                setWl({ width: 720, level: 340 });
              }
              setZoom(1.0);
            }}
          >
            <RotateCcw size={12} />
          </button>
          <button
            className="btn-icon"
            title={isMaximized ? 'Restaurar vista 4 paneles' : 'Maximizar visor'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMaximize();
            }}
          >
            {isMaximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
        </div>
      </div>

      <div className="viewport-canvas-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          style={{ cursor: canInteract ? 'crosshair' : 'default' }}
        />

        {/* Radiological Orientation Markers */}
        <span className="vp-orient top">{vpBasis.labels.top}</span>
        <span className="vp-orient bottom">{vpBasis.labels.bottom}</span>
        <span className="vp-orient left">{vpBasis.labels.left}</span>
        <span className="vp-orient right">{vpBasis.labels.right}</span>

        {/* Technical Overlay */}
        {stack && canInteract && (
          <>
            <div className="vp-overlay-tl">
              <div>
                Stack: {stack.numSlices} × {stack.sliceThickness.toFixed(1)}mm (GAP {stack.gap.toFixed(1)})
              </div>
              <div>
                Cov: {getStackCoverageMm(stack).toFixed(1)} mm | FOV {stack.fovRead}×{stack.fovPhase}
              </div>
            </div>
            <div className="vp-overlay-bl">
              <div>
                Ang RL:{stack.angRL.toFixed(1)}° AP:{stack.angAP.toFixed(1)}° FH:{stack.angFH.toFixed(1)}°
              </div>
              <div>
                Ctr ({stack.center.x.toFixed(0)}, {stack.center.y.toFixed(0)}, {stack.center.z.toFixed(0)}) mm
              </div>
            </div>
            <div className="vp-overlay-br">
              <div>
                W:{wl.width} L:{wl.level}
              </div>
              <div>{hasRefSeries ? 'Rueda: corte ref.' : 'Mover / Rotar'}</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
