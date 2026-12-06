import { useEffect, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';

interface Props {
  open: boolean;
  expanded: boolean;
  transferMode?: boolean;
  onToggle(): void;
  onClose(): void;
  children: ReactNode;
}

/** Mobile bottom sheet with a grabber: up = full screen, down = close. */
export function BottomSheet({ open, expanded, transferMode = false, onToggle, onClose, children }: Props) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{ pointerId: number; startY: number } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    gesture.current = null;
    setDragging(false);
    setOffset(0);
    suppressClick.current = false;
  }, [open, transferMode]);

  const startDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    gesture.current = { pointerId: event.pointerId, startY: event.clientY };
    suppressClick.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const delta = event.clientY - active.startY;
    if (Math.abs(delta) > 8) suppressClick.current = true;
    setOffset(Math.max(-100, Math.min(300, delta)));
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const delta = event.clientY - active.startY;
    gesture.current = null;
    setDragging(false);
    setOffset(0);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (cancelled) {
      suppressClick.current = true;
      return;
    }
    if (delta > 60) {
      suppressClick.current = true;
      onClose();
    } else if (delta < -60) {
      suppressClick.current = true;
      if (!expanded) onToggle();
    }
  };

  return (
    <section
      role="region"
      aria-label={transferMode ? 'Transferência de produtos' : 'Localização selecionada'}
      aria-hidden={!open}
      className={`fixed inset-x-0 z-40 flex flex-col overflow-hidden border border-border bg-background text-foreground shadow-xl ${
        transferMode ? 'top-0 rounded-b-2xl' : 'bottom-0 rounded-t-2xl'
      } ${open ? 'visible' : 'invisible pointer-events-none'} ${
        dragging ? 'transition-none' : 'transition-[transform,height,visibility] duration-300 ease-out motion-reduce:transition-none'
      }`}
      style={{
        height: expanded ? '92dvh' : '52dvh',
        maxHeight: expanded ? '92dvh' : '85dvh',
        transform: open ? `translateY(${offset}px)` : transferMode ? 'translateY(-110%)' : 'translateY(110%)',
        paddingBottom: transferMode ? undefined : 'env(safe-area-inset-bottom)',
        paddingTop: transferMode ? 'env(safe-area-inset-top)' : undefined,
      }}
    >
      <button
        type="button"
        className="flex min-h-11 w-full shrink-0 touch-none items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        aria-label={expanded ? 'Recolher painel' : 'Expandir painel'}
        aria-expanded={expanded}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={event => finishDrag(event)}
        onPointerCancel={event => finishDrag(event, true)}
        onLostPointerCapture={() => {
          gesture.current = null;
          setDragging(false);
          setOffset(0);
        }}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          onToggle();
        }}
      >
        <span aria-hidden="true" className="h-1.5 w-12 rounded-full bg-muted-foreground/40" />
      </button>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </section>
  );
}

export default BottomSheet;
