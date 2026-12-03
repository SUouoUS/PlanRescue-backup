import React from 'react';
import { clock } from '../utils/time';
import { timeLabel } from '../services/replan';

export function RemainingForm({task,onSave}) {
  const [error,setError]=React.useState('');
  return <form className="proposal-summary" onSubmit={event=>{
    event.preventDefault();
    setError(onSave(task,Number(new FormData(event.currentTarget).get('remaining')),new FormData(event.currentTarget).get('note')) || '');
  }}><label>남은 작업량 (분)<input name="remaining" type="number" min="1" max="1080" required defaultValue={task.remainingMinutes ?? ''}/></label>
    <label>다음에 할 일 (선택)<input name="note" maxLength={200} defaultValue={task.nextAction || ''}/></label>
    <button className="secondary">남은 시간 기록</button>{error&&<small role="alert">{error}</small>}</form>;
}

export default function DayPlanReview({planner,busy}) {
  const {review,selected,option,rest,pending}=planner;
  return <>
    {planner.message&&<p className="notice" role="status">{planner.message}</p>}
    {pending?.kind==='progress' && pending.tasks.length===1 && pending.minutes>0 &&
      <button className="secondary wide" onClick={planner.confirmProgress}>{pending.tasks[0].title} · {pending.minutes}분 남음 기록</button>}
    {review&&<section className="review" aria-label="남은 하루 재계획"><h3>{clock(review.request.cutoff)}까지의 계획</h3>
      <p>{review.plan.reply}</p>
      {review.request.rest&&<><p>추가할 휴식 · {clock(review.request.rest.start)}–{clock(review.request.rest.end)}</p><button className="secondary wide" onClick={planner.skipRest}>휴식 없이 그대로 진행</button></>}
      {review.plan.options.map((o,i)=><div className="proposal-summary" key={i}>
        <button type="button" aria-pressed={i===selected} className="secondary wide" onClick={()=>planner.select(i)}>{i===0?'A':'B'}안 {i===selected?'선택됨':'미리보기'}</button>
        <span>오늘 끝나는 일 · {o.finished.join(', ') || '없음'}</span>
        <span>내일로 옮기는 일 · {o.moved.map(t=>t.title+' '+t.durationMinutes+'분').join(', ') || '없음'}</span>
        <strong>종료 전 여유 {o.spare}분</strong>
      </div>)}
      {option&&<details open key={selected}><summary>배치 시각</summary>{option.rows.map(t=>{
        const before=option.changes.find(c=>c.after.id===t.id)?.before;
        return <div className="proposal-summary" key={t.id}><strong>{t.title} · {t.durationMinutes}분</strong>
          {before&&<small>기존 · {timeLabel(before)}</small>}<span>{timeLabel(t)}</span></div>;
      })}</details>}
      {option&&<button className="primary wide" disabled={busy || Boolean(rest)} onClick={planner.approve}>선택한 안 승인</button>}
      <button className="secondary wide" onClick={planner.clear}>제안 닫기</button>
    </section>}
    {rest&&<section className="review" aria-label="연속 작업 휴식 확인"><p>{clock(rest.start)}부터 {rest.end-rest.start}분 동안 쉬는 시간이 없어요. 중간에 10분 쉴까요?</p>
      <button className="secondary wide" onClick={()=>planner.answerRest(true)}>휴식안 보기</button>
      <button className="secondary wide" onClick={()=>planner.answerRest(false)}>그대로 진행</button></section>}
    {planner.canUndo&&<button className="secondary wide" disabled={busy} onClick={planner.undo}>방금 변경 되돌리기</button>}
  </>;
}
