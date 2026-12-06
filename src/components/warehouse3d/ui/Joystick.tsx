import { useEffect, useRef, useState, type PointerEvent } from 'react';

interface Props {
  onChange(v: { x: number; y: number } | null): void;
}

export function Joystick({ onChange }: Props) {
  const pointer = useRef<number | null>(null);
  const callbackRef = useRef(onChange);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  callbackRef.current = onChange;

  useEffect(
    () => () => {
      if (pointer.current !== null) callbackRef.current(null);
    },
    [],
  );

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const radius = (116 - 46) / 2;
    const dx = event.clientX - rect.left - rect.width / 2;
    const dy = event.clientY - rect.top - rect.height / 2;
    const distance = Math.hypot(dx, dy);
    const scale = distance > radius ? radius / distance : 1;
    const value = { x: (dx * scale) / radius, y: (dy * scale) / radius };
    setPosition(value);
    callbackRef.current(value);
  };

  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    setPosition({ x: 0, y: 0 });
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    callbackRef.current(null);
  };

  return (
    <div
      role="group"
      aria-label="Controlo de movimento: arraste para andar"
      className="w3d-glass relative h-[116px] w-[116px] shrink-0 select-none rounded-full text-foreground"
      style={{ touchAction: 'none' }}
      onPointerDown={event => {
        if (pointer.current !== null || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointer.current = event.pointerId;
        move(event);
      }}
      onPointerMove={event => {
        if (pointer.current === event.pointerId) move(event);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[46px] w-[46px] rounded-full border border-border/60 bg-primary/80 shadow-sm"
        style={{ transform: `translate(calc(-50% + ${position.x * 35}px), calc(-50% + ${position.y * 35}px))` }}
      />
    </div>
  );
}

export default Joystick;
