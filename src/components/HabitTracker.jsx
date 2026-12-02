import React, { useState } from 'react';
import { dateKey } from '../utils/time.js';

const storageKey = 'planrescue.habits.v1';
function loadHabits() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Start with empty slots. */ }
  return Array.from({ length: 3 }, (_, i) => ({
    name: typeof saved?.[i]?.name === 'string' ? saved[i].name : '',
    days: Array.isArray(saved?.[i]?.days) ? saved[i].days.filter(d => typeof d === 'string') : []
  }));
}

export default function HabitTracker({ date }) {
  const [habits, setHabits] = useState(loadHabits);
  const [active, setActive] = useState(null);
  const [error, setError] = useState(false);
  const first = new Date(date.slice(0,7) + '-01T12:00:00');
  const count = new Date(first.getFullYear(), first.getMonth()+1, 0).getDate();
  function update(index, change) {
    const next = habits.map((habit,i) => i === index ? { ...habit, ...change } : habit);
    setHabits(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setError(false); }
    catch { setError(true); }
  }
  return <section className="habit-tracker" aria-label="해빗 트래커">
    <h2>해빗 트래커</h2>
    <div className="habit-slots">{habits.map((habit,index) =>
      <div key={index} className="habit-slot" onMouseEnter={()=>setActive(index)}
        onMouseLeave={e=>{if (!e.currentTarget.contains(document.activeElement)) setActive(null);}}
        onBlur={e=>{if (!e.currentTarget.contains(e.relatedTarget)) setActive(null);}}
        onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.querySelector('input').focus();setActive(null);}}}>
        <input aria-label={'습관 '+(index+1)} placeholder={'습관 '+(index+1)} maxLength={60}
          value={habit.name} onChange={e=>update(index,{name:e.target.value})}
          onClick={()=>setActive(index)} onFocus={()=>setActive(index)}/>
        {active === index && <div className="habit-calendar">
          <strong>{first.getFullYear()}년 {first.getMonth()+1}월</strong>
          <div className="habit-days">
            {['S','M','T','W','T','F','S'].map((d,i)=><small key={i} aria-hidden="true">{d}</small>)}
            {Array.from({length:count},(_,i)=>{
              const day=dateKey(new Date(first.getFullYear(),first.getMonth(),i+1,12));
              const checked=habit.days.includes(day);
              return <button key={day} type="button" aria-label={day+' '+(habit.name || '습관 '+(index+1))}
                aria-pressed={checked} disabled={!habit.name.trim()} style={i===0?{gridColumnStart:first.getDay()+1}:undefined}
                onClick={()=>update(index,{days:checked?habit.days.filter(d=>d!==day):[...habit.days,day]})}>
                <span>{i+1}</span><i aria-hidden="true">{checked?'✓':''}</i>
              </button>;
            })}
          </div>
        </div>}
      </div>)}</div>
    {error && <small role="alert">이 기기에 습관 기록을 저장하지 못했어요.</small>}
  </section>;
}
