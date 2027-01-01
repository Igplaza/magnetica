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
  const [hoverMode, setHoverMode] = useState<DragMode>('NONE');
  const [liveRotateHud, setLiveRotateHud] = useState<{ x: number; y: number; deg: number } | null>(null);
  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    startStack: StackGeometry | null;
    startWl: { width: number; level: number };
    lastAngleRad: number;
    accumDeg: number;
  }>({
    mode: 'NONE',
    startX: 0,
    startY: 0,
    startStack: null,
    startWl: { width: 720, level: 340 },
    lastAngleRad: 0,
    accumDeg: 0,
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
      ctx.fillText('Adquiera un Survey / Localizer', canvasSize.w / 2, canvasSize.h / 2 - 8);
      ctx.fillStyle = '#3b4a5e';
      ctx.font = '500 11px Inter, sans-serif';
      ctx.fillText('para visualizar la anatomía 3D', canvasSize.w / 2, canvasSize.h / 2 + 10);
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

      // 3. Outer Stack / FOV Box (Philips PlanScan Gold & Azure styling)
      ctx.save();
      ctx.beginPath();
      overlay.boxCorners.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      if (hoverMode === 'MOVE_STACK' || dragRef.current.mode === 'MOVE_STACK') {
        ctx.fillStyle = 'rgba(0, 168, 232, 0.08)';
        ctx.fill();
      }
      ctx.strokeStyle = overlay.isInPlaneView ? '#00a8e8' : '#ffc600';
      ctx.lineWidth = hoverMode === 'ROTATE_STACK' || dragRef.current.mode === 'ROTATE_STACK' ? 2.4 : 1.8;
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
      drawArrow(overlay.phaseArrow.from, overlay.phaseArrow.to, '#ffc600', 'P');
      drawArrow(overlay.freqArrow.from, overlay.freqArrow.to, '#00a8e8', 'F');

      // 5. Center drag handle (Philips crosshair ring)
      const isMoveActive = hoverMode === 'MOVE_STACK' || dragRef.current.mode === 'MOVE_STACK';
      ctx.save();
      ctx.fillStyle = isMoveActive ? 'rgba(0, 168, 232, 0.32)' : '#0f172a';
      ctx.strokeStyle = isMoveActive ? '#7dd3fc' : '#00a8e8';
      ctx.lineWidth = isMoveActive ? 2.4 : 2;
      ctx.beginPath();
      ctx.arc(overlay.centerPx.x, overlay.centerPx.y, isMoveActive ? 7.5 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 6. Dual Philips Rotation Handles (clamped inside canvas so ALWAYS reachable) + Corner Rotation Dots
      const isRotActive = hoverMode === 'ROTATE_STACK' || dragRef.current.mode === 'ROTATE_STACK';
      overlay.rotateHandlesPx.forEach((rh) => {
        ctx.save();
        ctx.strokeStyle = isRotActive ? 'rgba(255, 198, 0, 0.95)' : 'rgba(255, 198, 0, 0.6)';
        ctx.lineWidth = isRotActive ? 1.8 : 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(overlay.centerPx.x, overlay.centerPx.y);
        ctx.lineTo(rh.x, rh.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Outer halo + crisp rotation handle with curved arc icon
        const r = isRotActive ? 8.5 : 7;
        ctx.fillStyle = isRotActive ? '#ffe066' : '#ffc600';
        ctx.strokeStyle = '#0b1017';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rh.x, rh.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner circular arrow arc to signify Rotation unambiguously
        ctx.strokeStyle = '#0b1017';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(rh.x, rh.y, r * 0.48, -Math.PI * 0.75, Math.PI * 0.65);
        ctx.stroke();
        ctx.restore();
      });

      // Subtle corner dots signifying you can also rotate from any corner
      overlay.boxCorners.forEach((c) => {
        ctx.save();
        ctx.fillStyle = isRotActive ? '#ffc600' : 'rgba(255, 198, 0, 0.75)';
        ctx.beginPath();
        ctx.arc(c.x, c.y, isRotActive ? 4.2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 7. Four symmetric FOV / Coverage resize handles
      const isResizeActive =
        hoverMode === 'RESIZE_U' ||
        hoverMode === 'RESIZE_V' ||
        hoverMode === 'RESIZE_N' ||
        dragRef.current.mode === 'RESIZE_U' ||
        dragRef.current.mode === 'RESIZE_V' ||
        dragRef.current.mode === 'RESIZE_N';
      overlay.fovHandlesPx.forEach((h) => {
        ctx.save();
        const sz = isResizeActive ? 9 : 7;
        ctx.fillStyle = h.axis === 'n' ? '#ffc600' : '#00a8e8';
        ctx.strokeStyle = '#0b1017';
        ctx.lineWidth = 1.2;
        ctx.fillRect(h.x - sz / 2, h.y - sz / 2, sz, sz);
        ctx.strokeRect(h.x - sz / 2, h.y - sz / 2, sz, sz);
        ctx.restore();
      });

      // 8. Floating live rotation angle pill while actively rotating
      if (liveRotateHud) {
        const label = `${plane === 'SAGITTAL' ? 'RL' : plane === 'CORONAL' ? 'AP' : 'FH'}: ${
          liveRotateHud.deg >= 0 ? '+' : ''
        }${liveRotateHud.deg.toFixed(1)}°`;
        ctx.save();
        ctx.font = '700 11px JetBrains Mono, monospace';
        const tw = ctx.measureText(label).width;
        const bx = Math.max(8, Math.min(canvasSize.w - tw - 22, liveRotateHud.x + 12));
        const by = Math.max(22, Math.min(canvasSize.h - 14, liveRotateHud.y - 12));
        ctx.fillStyle = 'rgba(13, 18, 26, 0.92)';
        ctx.strokeStyle = '#ffc600';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(bx - 5, by - 13, tw + 12, 18, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffc600';
        ctx.fillText(label, bx + 1, by);
        ctx.restore();
      }
    }
  }, [
    canvasSize,
    wl,
    zoom,
    hoverMode,
    liveRotateHud,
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

  const pointInQuad = (pt: { x: number; y: number }, poly: { x: number; y: number }[]): boolean => {
    if (poly.length < 3) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const intersect =
        yi > pt.y !== yj > pt.y &&
        pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-6) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  };

  const detectHitMode = (x: number, y: number): DragMode => {
    if (!stack) return 'CROSSHAIR';
    const overlay = projectStackToViewport(
      stack,
      plane,
      viewCenterMm,
      effectiveFov,
      canvasSize.w,
      canvasSize.h
    );

    // 1. Dual Golden Rotation Handles (generous 18px hit radius)
    for (const rh of overlay.rotateHandlesPx) {
      if (Math.hypot(x - rh.x, y - rh.y) <= 18) {
        return 'ROTATE_STACK';
      }
    }

    // 2. Box Corners also rotate smoothly (13px hit radius)
    for (const corner of overlay.boxCorners) {
      if (Math.hypot(x - corner.x, y - corner.y) <= 13) {
        return 'ROTATE_STACK';
      }
    }

    // 3. Four symmetric FOV / Coverage edge handles (12px hit radius)
    for (const h of overlay.fovHandlesPx) {
      if (Math.hypot(x - h.x, y - h.y) <= 12) {
        return h.axis === 'u' ? 'RESIZE_U' : h.axis === 'v' ? 'RESIZE_V' : 'RESIZE_N';
      }
    }

    // 4. Center circle OR anywhere inside the FOV box moves the stack smoothly!
    if (
      Math.hypot(x - overlay.centerPx.x, y - overlay.centerPx.y) <= 20 ||
      pointInQuad({ x, y }, overlay.boxCorners)
    ) {
      return 'MOVE_STACK';
    }

    return 'CROSSHAIR';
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
        lastAngleRad: 0,
        accumDeg: 0,
      };
      return;
    }

    // Alt+click always moves 3D crosshair directly
    const hitMode = e.altKey ? 'CROSSHAIR' : detectHitMode(x, y);

    if (stack && hitMode !== 'CROSSHAIR') {
      const overlay = projectStackToViewport(
        stack,
        plane,
        viewCenterMm,
        effectiveFov,
        canvasSize.w,
        canvasSize.h
      );
      const initAngle = Math.atan2(y - overlay.centerPx.y, x - overlay.centerPx.x);
      dragRef.current = {
        mode: hitMode,
        startX: x,
        startY: y,
        startStack: structuredClone(stack),
        startWl: { ...wl },
        lastAngleRad: initAngle,
        accumDeg: 0,
      };
      if (hitMode === 'ROTATE_STACK') {
        const curDeg =
          plane === 'SAGITTAL' ? stack.angRL : plane === 'CORONAL' ? stack.angAP : stack.angFH;
        setLiveRotateHud({ x, y, deg: curDeg });
      }
      return;
    }

    // Default left-click outside box: move synchronized 3D crosshair
    dragRef.current = {
      mode: 'CROSSHAIR',
      startX: x,
      startY: y,
      startStack: null,
      startWl: { ...wl },
      lastAngleRad: 0,
      accumDeg: 0,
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
    const { x, y } = getLocalCoords(e);

    if (drag.mode === 'NONE') {
      if (canInteract) {
        const nextHover = detectHitMode(x, y);
        if (nextHover !== hoverMode) setHoverMode(nextHover);
      }
      return;
    }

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
      // Avoid noisy atan2 jitter when cursor passes right over the exact pivot
      if (Math.hypot(x - centerPx.x, y - centerPx.y) < 8) return;
      const curAngle = Math.atan2(y - centerPx.y, x - centerPx.x);
      let stepRad = curAngle - drag.lastAngleRad;
      if (stepRad > Math.PI) stepRad -= Math.PI * 2;
      if (stepRad < -Math.PI) stepRad += Math.PI * 2;
      drag.lastAngleRad = curAngle;
      drag.accumDeg += (stepRad * 180) / Math.PI;

      // Exact visual sign per plane so dragging CLOCKWISE always rotates CLOCKWISE on screen!
      // SAGITTAL: +angRL rotates clockwise; AXIAL: +angFH rotates clockwise; CORONAL: -angAP rotates clockwise!
      const signedDelta = plane === 'CORONAL' ? -drag.accumDeg : drag.accumDeg;
      const clampAng = (v: number) => {
        const snapped = e.shiftKey ? Math.round(v / 5) * 5 : Math.round(v * 2) / 2;
        return Math.max(-85, Math.min(85, snapped));
      };

      const nextDeg =
        plane === 'SAGITTAL'
          ? clampAng(s0.angRL + signedDelta)
          : plane === 'CORONAL'
            ? clampAng(s0.angAP + signedDelta)
            : clampAng(s0.angFH + signedDelta);

      setLiveRotateHud({ x, y, deg: nextDeg });

      onStackChange((prev) => {
        if (plane === 'SAGITTAL') return { ...prev, angRL: nextDeg };
        if (plane === 'CORONAL') return { ...prev, angAP: nextDeg };
        return { ...prev, angFH: nextDeg };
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
    setLiveRotateHud(null);
  };

  const nudgeAngle = (deltaVisualCwDeg: number) => {
    if (!stack) return;
    const signed = plane === 'CORONAL' ? -deltaVisualCwDeg : deltaVisualCwDeg;
    onStackChange((prev) => {
      if (plane === 'SAGITTAL') {
        return { ...prev, angRL: Math.max(-85, Math.min(85, Math.round((prev.angRL + signed) * 2) / 2)) };
      }
      if (plane === 'CORONAL') {
        return { ...prev, angAP: Math.max(-85, Math.min(85, Math.round((prev.angAP + signed) * 2) / 2)) };
      }
      return { ...prev, angFH: Math.max(-85, Math.min(85, Math.round((prev.angFH + signed) * 2) / 2)) };
    });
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

  const activeCursor = !canInteract
    ? 'default'
    : dragRef.current.mode === 'MOVE_STACK'
      ? 'grabbing'
      : dragRef.current.mode === 'ROTATE_STACK' || hoverMode === 'ROTATE_STACK'
        ? 'alias'
        : hoverMode === 'MOVE_STACK'
          ? 'grab'
          : hoverMode === 'RESIZE_U' || hoverMode === 'RESIZE_V' || hoverMode === 'RESIZE_N'
            ? 'nwse-resize'
            : 'crosshair';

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
                maxWidth: 165,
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
            <span className="mono" style={{ color: '#9aa5b4', fontSize: '10px', whiteSpace: 'nowrap' }}>
              {planePosMm >= 0 ? '+' : ''}
              {planePosMm.toFixed(1)}mm
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
          {stack && canInteract && (
            <>
              <button
                className="btn-icon mono"
                style={{ fontSize: 9.5, padding: '1px 4px', color: '#ffc600' }}
                title="Rotar stack -5° (antihorario) en este plano"
                onClick={(e) => {
                  e.stopPropagation();
                  nudgeAngle(-5);
                }}
                data-testid={`rot-ccw-${plane.toLowerCase()}`}
              >
                -5°
              </button>
              <button
                className="btn-icon mono"
                style={{ fontSize: 9.5, padding: '1px 4px', color: '#ffc600' }}
                title="Rotar stack +5° (horario) en este plano"
                onClick={(e) => {
                  e.stopPropagation();
                  nudgeAngle(5);
                }}
                data-testid={`rot-cw-${plane.toLowerCase()}`}
              >
                +5°
              </button>
            </>
          )}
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
            <RotateCcw size={11} />
          </button>
          <button
            className="btn-icon"
            title={isMaximized ? 'Restaurar vista 4 paneles' : 'Maximizar visor'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMaximize();
            }}
          >
            {isMaximized ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
          </button>
        </div>
      </div>

      <div className="viewport-canvas-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            handleMouseUp();
            setHoverMode('NONE');
          }}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          style={{ cursor: activeCursor }}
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
              <div>
                {hoverMode === 'ROTATE_STACK'
                  ? 'Arrastrá: rotar (Shift=5°)'
                  : hoverMode === 'MOVE_STACK'
                    ? 'Arrastrá: mover stack'
                    : hasRefSeries
                      ? 'Rueda: corte ref.'
                      : 'Esquinas/●: rotar'}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
