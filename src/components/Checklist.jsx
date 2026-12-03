import React,{useState} from 'react';
import {stepsOf,unusedSteps} from '../services/checklist.js';

export function StepDraft({lines,onAdd,onClose}) {
  const [rows,setRows]=useState(()=>lines.map(text=>({id:crypto.randomUUID(),text})));
  const [error,setError]=useState('');
  return <section className="proposal-summary"><strong>추가할 단계</strong>
    {rows.map(row=><div className="step-row" key={row.id}><input aria-label="제안 항목" maxLength={160} value={row.text} onChange={e=>setRows(rows.map(r=>r.id===row.id?{...r,text:e.target.value}:r))}/><button onClick={()=>setRows(rows.filter(r=>r.id!==row.id))}>빼기</button></div>)}
    <button className="primary" disabled={!rows.some(r=>r.text.trim())} onClick={()=>{const err=onAdd(rows.map(r=>r.text));if(err)setError(err);else onClose()}}>이대로 추가</button>
    <button className="secondary" onClick={onClose}>취소</button>{error&&<small role="alert">{error}</small>}</section>;
}

export default function Checklist({task,messages,change}) {
  const [line,setLine]=useState(null),[prompt,setPrompt]=useState(null),[answer,setAnswer]=useState(''),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const steps=stepsOf(task);
  const save=op=>{const err=change(task.id,op);setError(err);return err};
  async function suggest(){
    const related=messages.filter((m,i)=>m.content.includes(task.title) || (i>0 && messages[i-1].content.includes(task.title))).slice(-6);
    if(!answer && !task.description && !task.nextAction && !steps.length && !related.length){
      setPrompt('이번 '+(/과제/.test(task.title)?'과제에서 제출해야 하는 게 뭐예요?':'일에서 마치고 싶은 게 뭐예요?'));return;
    }
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        checklistRequest:{title:task.title,description:task.description,nextAction:task.nextAction,steps,related,answer}
      })});
      const result=await response.json();if(!response.ok)throw Error(result.error);
      if(result.question && !answer){setPrompt(result.question);return}
      const lines=unusedSteps(task,result.steps || []);
      if(lines.length){setDraft(lines);setPrompt(null)}else setError('새로 추가할 단계가 없어요.');
    }catch{setError('제안을 불러오지 못했어요. 한 줄씩 직접 추가할 수 있어요.')}finally{setBusy(false)}
  }
  return <section className="checklist"><strong>{task.title} · {steps.length}단계 중 {steps.filter(s=>s.done).length}단계 완료</strong>
    {steps.map(s=><div className="step-row" key={s.id}>
      <input aria-label={s.text+' 완료'} type="checkbox" checked={s.done} onChange={e=>save({id:s.id,done:e.target.checked})}/>
      <input key={s.text} aria-label="항목 이름" defaultValue={s.text} maxLength={160} onBlur={e=>{if(e.target.value!==s.text && save({id:s.id,text:e.target.value}))e.target.value=s.text}}/>
      <button onClick={()=>save({id:s.id,remove:true})}>삭제</button></div>)}
    <button className="secondary" onClick={()=>setLine('')}>+ 할 일 한 줄 추가</button> <button className="secondary" disabled={busy} onClick={suggest}>작게 나눠줘</button>
    {line!==null&&<form onSubmit={e=>{e.preventDefault();if(!save({add:[line]}))setLine(null)}}><input aria-label="새 할 일" autoFocus maxLength={160} value={line} onChange={e=>setLine(e.target.value)}/><button>추가</button></form>}
    {prompt&&<form onSubmit={e=>{e.preventDefault();suggest()}}><label>{prompt}<input value={answer} onChange={e=>setAnswer(e.target.value)} required/></label><button disabled={busy}>제안 보기</button></form>}
    {draft&&<StepDraft lines={draft} onAdd={add=>save({add})} onClose={()=>setDraft(null)}/>}
    {error&&<p role="alert">{error}</p>}</section>;
}
