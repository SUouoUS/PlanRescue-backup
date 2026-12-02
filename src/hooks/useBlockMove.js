import { useEffect, useRef, useState } from 'react';

export default function useBlockMove(scroll, onMove, onHold) {
  const gesture = useRef(null);
  const consumed = useRef(false);
  const [preview, setPreview] = useState(null);

  function stop() {
    const g = gesture.current;
    if (!g) return;
    clearTimeout(g.timer);
    cancelAnimationFrame(g.frame);
    gesture.current = null;
  }

  useEffect(() => {
    const node = scroll.current;
    // Let a normal swipe scroll. Claim touch movement only after the hold.
    function touchMove(event) {
      if (gesture.current?.active && event.cancelable) event.preventDefault();
    }
    node.addEventListener('touchmove', touchMove, { passive: false });
    return () => { stop(); node.removeEventListener('touchmove', touchMove); };
  }, [scroll]);

  function update(g) {
    const delta = g.y - g.originY + scroll.current.scrollTop - g.originScroll;
    const start = Math.max(360, Math.min(1440 - g.length, g.origin + Math.round(delta / 18) * 15));
    if (g.start !== start) {
      g.start = start;
      setPreview({ start, length: g.length });
    }
  }

  function autoScroll(g) {
    if (gesture.current !== g) return;
    const node = scroll.current;
    const rect = node.getBoundingClientRect();
    if (Math.abs(g.y - g.originY) > 5) {
      if (g.y < rect.top + 30) node.scrollTop -= 5;
      else if (g.y > rect.bottom - 30) node.scrollTop += 5;
    }
    update(g);
    g.frame = requestAnimationFrame(() => autoScroll(g));
  }

  function handlers(block, origin, length) {
    return {
      onPointerDown(event) {
        if (!event.isPrimary || event.button !== 0) return;
        stop();
        consumed.current = false;
        const g = { block, origin, length, originX:event.clientX, originY:event.clientY,
          y:event.clientY, originScroll:scroll.current.scrollTop, pointer:event.pointerId };
        gesture.current = g;
        event.currentTarget.setPointerCapture(event.pointerId);
        g.timer = setTimeout(() => {
          g.active = true;
          consumed.current = true;
          onHold();
          autoScroll(g);
        }, 450);
      },
      onPointerMove(event) {
        const g = gesture.current;
        if (!g || g.pointer !== event.pointerId) return;
        g.y = event.clientY;
        if (!g.active && Math.hypot(event.clientX-g.originX, g.y-g.originY) > 7) {
          consumed.current = true;
          stop();
        } else if (g.active) update(g);
      },
      onPointerUp(event) {
        const g = gesture.current;
        if (!g || g.pointer !== event.pointerId) return;
        if (g.active) {
          g.y = event.clientY;
          update(g);
          if (g.start !== g.origin) onMove(g.block, g.start);
        }
        stop();
        setPreview(null);
      },
      onLostPointerCapture(event) {
        if (gesture.current?.pointer === event.pointerId) {
          stop();
          setPreview(null);
        }
      },
      onPointerCancel() { stop(); setPreview(null); },
      onClickCapture(event) {
        if (consumed.current && event.detail !== 0) {
          consumed.current = false;
          event.stopPropagation();
          event.preventDefault();
        }
      }
    };
  }
  return { handlers, preview, holding: gesture };
}
