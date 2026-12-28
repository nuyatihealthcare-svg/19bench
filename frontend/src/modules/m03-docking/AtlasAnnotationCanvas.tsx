import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ArrowUpRight, Eraser, Highlighter, Pen, RotateCcw, Trash2, Type } from 'lucide-react';

export type DrawTool = 'pen' | 'highlighter' | 'arrow' | 'label' | 'eraser';

export interface AtlasAnnotationCanvasHandle {
  getCanvas: () => HTMLCanvasElement | null;
  clear: () => void;
  hasStrokes: () => boolean;
}

interface AtlasAnnotationCanvasProps {
  active: boolean;
  isLightTheme: boolean;
}

const SWATCHES = ['#F5A623', '#EF4444', '#0D9488', '#0F172A', '#F8FAFC'];

export const AtlasAnnotationCanvas = React.forwardRef<AtlasAnnotationCanvasHandle, AtlasAnnotationCanvasProps>(
  ({ active, isLightTheme }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const wrapRef = useRef<HTMLDivElement | null>(null);
    const [tool, setTool] = useState<DrawTool>('pen');
    const [color, setColor] = useState<string>('#F5A623');
    const [size, setSize] = useState<number>(4);
    const [hasDrawn, setHasDrawn] = useState<boolean>(false);

    const drawingRef = useRef<boolean>(false);
    const startPtRef = useRef<{ x: number; y: number } | null>(null);
    const historyRef = useRef<ImageData[]>([]);
    const arrowSnapshotRef = useRef<ImageData | null>(null);

    const pushHistory = () => {
      const c = canvasRef.current;
      if (!c || c.width === 0 || c.height === 0) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      try {
        historyRef.current.push(ctx.getImageData(0, 0, c.width, c.height));
        if (historyRef.current.length > 20) historyRef.current.shift();
      } catch {
        /* ignore */
      }
    };

    const clearCanvas = () => {
      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      pushHistory();
      ctx.clearRect(0, 0, c.width, c.height);
      setHasDrawn(false);
    };

    const undo = () => {
      const c = canvasRef.current;
      if (!c || historyRef.current.length === 0) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const prev = historyRef.current.pop();
      if (prev) ctx.putImageData(prev, 0, 0);
    };

    useImperativeHandle(ref, () => ({
      getCanvas: () => canvasRef.current,
      clear: clearCanvas,
      hasStrokes: () => hasDrawn,
    }));

    // Resize canvas cleanly to match container without wiping existing art
    useEffect(() => {
      const wrap = wrapRef.current;
      const c = canvasRef.current;
      if (!wrap || !c) return;

      const syncSize = () => {
        const w = wrap.clientWidth || 640;
        const h = wrap.clientHeight || 420;
        if (c.width === w && c.height === h) return;
        const ctx = c.getContext('2d');
        let snap: ImageData | null = null;
        if (ctx && c.width > 0 && c.height > 0) {
          try {
            snap = ctx.getImageData(0, 0, c.width, c.height);
          } catch {
            snap = null;
          }
        }
        c.width = w;
        c.height = h;
        if (ctx && snap) {
          ctx.putImageData(snap, 0, 0);
        }
      };

      syncSize();
      const ro = new ResizeObserver(syncSize);
      ro.observe(wrap);
      return () => ro.disconnect();
    }, []);

    const getPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const drawArrow = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) => {
      const headLen = Math.max(10, size * 3);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!active) return;
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (!c || !ctx) return;

      const pt = getPt(e);

      if (tool === 'label') {
        const text = window.prompt('Enter anatomical label / note:');
        if (text && text.trim()) {
          pushHistory();
          ctx.save();
          ctx.font = `600 ${Math.max(12, size * 3)}px "IBM Plex Mono", monospace`;
          const padX = 6;
          const metrics = ctx.measureText(text.trim());
          ctx.fillStyle = isLightTheme ? 'rgba(255,255,255,0.9)' : 'rgba(6,19,30,0.9)';
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          const bw = metrics.width + padX * 2;
          const bh = Math.max(18, size * 3 + 8);
          ctx.fillRect(pt.x, pt.y - bh + 4, bw, bh);
          ctx.strokeRect(pt.x, pt.y - bh + 4, bw, bh);
          ctx.fillStyle = isLightTheme && color === '#F8FAFC' ? '#0F172A' : color;
          ctx.fillText(text.trim(), pt.x + padX, pt.y - 2);
          ctx.restore();
          setHasDrawn(true);
        }
        return;
      }

      pushHistory();
      drawingRef.current = true;
      startPtRef.current = pt;
      e.currentTarget.setPointerCapture(e.pointerId);

      if (tool === 'arrow') {
        arrowSnapshotRef.current = ctx.getImageData(0, 0, c.width, c.height);
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
      }
    };

    const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!active || !drawingRef.current) return;
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (!c || !ctx) return;

      const pt = getPt(e);
      if (tool === 'arrow' && startPtRef.current && arrowSnapshotRef.current) {
        ctx.putImageData(arrowSnapshotRef.current, 0, 0);
        drawArrow(ctx, startPtRef.current.x, startPtRef.current.y, pt.x, pt.y);
        setHasDrawn(true);
        return;
      }

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.lineWidth = size * 3.5;
        ctx.strokeStyle = 'rgba(0,0,0,1)';
      } else if (tool === 'highlighter') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = size * 4;
        ctx.strokeStyle = color;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.lineWidth = size;
        ctx.strokeStyle = color;
      }
      if (startPtRef.current) {
        ctx.beginPath();
        ctx.moveTo(startPtRef.current.x, startPtRef.current.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      }
      ctx.restore();
      startPtRef.current = pt;
      setHasDrawn(true);
    };

    const onPointerUp = () => {
      drawingRef.current = false;
      startPtRef.current = null;
      arrowSnapshotRef.current = null;
    };

    return (
      <div ref={wrapRef} className="absolute inset-0 z-15 pointer-events-none">
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={`w-full h-full ${active ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'}`}
        />

        {/* Floating Sketch & Paint Toolbar when Draw Mode is Active */}
        {active && (
          <div className="pointer-events-auto absolute top-12 right-2.5 z-30 flex items-center gap-1 flex-wrap bg-[#06121C]/95 border border-[#F5A623]/70 px-2 py-1 text-[9.5px] font-mono shadow-xl">
            {(
              [
                { id: 'pen', icon: Pen, label: 'Pen' },
                { id: 'highlighter', icon: Highlighter, label: 'Paint' },
                { id: 'arrow', icon: ArrowUpRight, label: 'Arrow' },
                { id: 'label', icon: Type, label: 'Label' },
                { id: 'eraser', icon: Eraser, label: 'Erase' },
              ] as const
            ).map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTool(id)}
                className={`flex items-center gap-1 px-1.5 py-0.5 border ${
                  tool === id
                    ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623]'
                    : 'border-[#23394A] bg-[#0A1A26] text-slate-300 hover:border-cyan-400'
                }`}
                title={label}
              >
                <Icon className="w-3 h-3" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}

            <div className="flex items-center gap-1 mx-1">
              {SWATCHES.map((sw) => (
                <button
                  key={sw}
                  type="button"
                  onClick={() => setColor(sw)}
                  className={`w-3.5 h-3.5 rounded-full border ${
                    color === sw ? 'border-[#F5A623] scale-110' : 'border-slate-500/60'
                  }`}
                  style={{ backgroundColor: sw }}
                  title={sw}
                />
              ))}
            </div>

            <input
              type="range"
              min={2}
              max={14}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-14 accent-[#F5A623] h-1 cursor-pointer"
              title={`Brush size: ${size}px`}
            />

            <button
              type="button"
              onClick={undo}
              className="p-0.5 border border-[#23394A] text-slate-300 hover:text-[#F5A623]"
              title="Undo"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={clearCanvas}
              className="p-0.5 border border-[#23394A] text-slate-300 hover:text-rose-400"
              title="Clear all annotations"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    );
  }
);
AtlasAnnotationCanvas.displayName = 'AtlasAnnotationCanvas';
