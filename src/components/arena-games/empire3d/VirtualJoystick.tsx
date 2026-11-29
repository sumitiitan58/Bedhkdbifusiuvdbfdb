import { useRef, useState } from 'react';

interface VirtualJoystickProps {
  /** Called continuously with normalized x (-1 left, +1 right) and y (-1 forward/up, +1 back/down) */
  onChange: (vec: { x: number; y: number }) => void;
  size?: number;
}

/**
 * Tactile analog thumbstick for smooth 3D touch/pointer navigation.
 * Uses pointer capture so thumb drags remain responsive even when drifting slightly outside the ring.
 */
export function VirtualJoystick({ onChange, size = 112 }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const maxRadius = size * 0.34;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    onChange({
      x: Math.abs(dx) < 3 ? 0 : dx / maxRadius,
      y: Math.abs(dy) < 3 ? 0 : dy / maxRadius,
    });
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onChange({ x: 0, y: 0 });
  };

  return (
    <div
      ref={baseRef}
      data-testid="virtual-joystick"
      aria-label="Movement Joystick"
      onPointerDown={(e) => {
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        resetStick();
      }}
      onPointerCancel={resetStick}
      style={{ width: size, height: size }}
      className="relative rounded-full bg-[#070E1E]/80 border-2 border-[#22D3EE]/45 shadow-[0_8px_24px_rgba(0,0,0,0.55)] flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing"
    >
      {/* Cardinal guide notches */}
      <span aria-hidden="true" className="absolute top-2 text-[9px] font-mono font-bold text-[#22D3EE]/60">W</span>
      <span aria-hidden="true" className="absolute bottom-2 text-[9px] font-mono font-bold text-[#22D3EE]/60">S</span>
      <span aria-hidden="true" className="absolute left-2.5 text-[9px] font-mono font-bold text-[#22D3EE]/60">A</span>
      <span aria-hidden="true" className="absolute right-2.5 text-[9px] font-mono font-bold text-[#22D3EE]/60">D</span>

      {/* Analog Thumb Knob */}
      <div
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
        className="w-12 h-12 rounded-full bg-[#22D3EE] border-2 border-white shadow-[0_0_18px_rgba(34,211,238,0.55)] pointer-events-none"
      />
    </div>
  );
}
