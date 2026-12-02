import React, { useId, useRef } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

export default function DurationField({ label, defaultValue }) {
  const id = useId();
  const input = useRef(null);

  function adjust(delta) {
    const field = input.current;
    const current = Number.isFinite(field.valueAsNumber) ? Math.round(field.valueAsNumber) : 0;
    field.value = String(Math.max(1, Math.min(1080, current + delta)));
  }

  return <div className="duration-field">
    <label htmlFor={id}>{label}</label>
    <div className="duration-control">
      <input ref={input} id={id} name="duration" type="number" inputMode="numeric"
        min="1" max="1080" step="1" required defaultValue={defaultValue}
        onFocus={event => event.currentTarget.select()}
        onKeyDown={event => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            adjust(event.key === 'ArrowUp' ? 10 : -10);
          }
        }}/>
      <div className="duration-arrows">
        <button type="button" aria-label="소요시간 10분 늘리기" onClick={() => adjust(10)}><ChevronUp size={16}/></button>
        <button type="button" aria-label="소요시간 10분 줄이기" onClick={() => adjust(-10)}><ChevronDown size={16}/></button>
      </div>
    </div>
  </div>;
}