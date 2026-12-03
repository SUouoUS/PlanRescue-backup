import React from 'react';
import { timeLabel } from '../services/replan.js';

function attributes(task){
  return [task.fixed?'시작 고정':'이동 가능',{completed:'완료',scheduled:'예정',confirmed:'확정'}[task.status]].join(' · ');
}
function Change({before,after}){
  const t=after||before;
  return <div className="proposal-summary"><strong>{t.title}{!after?' 삭제':''}</strong>
    {before&&<span>기존 · {timeLabel(before)} · {attributes(before)}</span>}
    {after&&<span>변경 · {timeLabel(after)} · {attributes(after)}</span>}
    {before&&after&&['title','description','priority','deadlineAt'].filter(k=>before[k]!==after[k]).map(k=>
      <small key={k}>{{title:'이름',description:'설명',priority:'우선순위',deadlineAt:'마감'}[k]} · {before[k]||'없음'} → {after[k]||'없음'}</small>)}
  </div>;
}
export default function AgentReview({agent,busy,onEdit}){
  const {issue,request}=agent;
  const plan=request?agent.plan:agent.repair;
  return <>
    {agent.feedback&&<div className="notice" role="status">{agent.feedback}<button onClick={agent.dismiss} aria-label="메시지 닫기">×</button></div>}
    {(request||issue)&&<section className="review" aria-label="일정 도우미 검토">
      <h3>{request?'변경안 검토':issue.text}</h3>
      {!request&&issue.type==='ended'?<>
        <button className="secondary wide" onClick={()=>agent.approve({changes:[{before:issue.task,after:{...issue.task,status:'completed'}}]},null)}>완료했어요</button>
        <button className="secondary wide" onClick={()=>agent.prepare(issue.task,{...issue.task,durationMinutes:issue.task.durationMinutes+30},{keepStart:true})}>더 필요해요 · 30분 연장 검토</button>
      </>:<>
        {plan?.reason&&<p>{plan.reason} 시간을 나누거나 조건을 조정할까요?</p>}
        {plan?.options.map((o,i)=><div key={i}>
          <p>{o.reason}</p>{o.changes.map(c=><Change key={(c.before||c.after).id} {...c}/>)}
          <button disabled={busy} className="primary wide" onClick={()=>agent.approve(o,request||agent.issueRequest)}>{plan.options.length>1?(i+1)+'안 적용':'변경안 적용하기'}</button>
        </div>)}
      </>}
      {request?.draftId&&<button className="secondary wide" onClick={()=>onEdit(request.draftId)}>조건 다시 수정하기</button>}
      <button className="secondary wide" onClick={request?agent.cancel:agent.hide}>{request?'제안 취소':'나중에'}</button>
    </section>}
  </>;
}
