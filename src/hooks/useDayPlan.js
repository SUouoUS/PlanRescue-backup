import { useRef, useState } from 'react';
import { dateKey, clock } from '../utils/time.js';
import { applyDayPlan, buildDayPlan, recordRemaining, restPrompt, undoDayPlan, minuteNow } from '../services/dayPlan.js';
import { dayIntent, matchingJobs, readCutoff } from '../services/dayIntent.js';

export default function useDayPlan(tasks,settings,transact) {
  const [review,setReview]=useState(null);
  const [selected,select]=useState(0);
  const [withoutRest,setWithoutRest]=useState(null);
  const [pending,setPending]=useState(null);
  const [message,setMessage]=useState('');
  const consumed=useRef(null);
  const now=new Date(), day=dateKey(now);
  const option=review?.plan.options[selected];
  const projected=option?[...tasks.filter(t=>!option.changes.some(c=>c.after.id===t.id)),...option.changes.map(c=>c.after)]:tasks;
  const rest=review?.request.rest?null:restPrompt(projected,settings,day,minuteNow(now));
  const reply=text=>({reply:text});
  function clear(){setWithoutRest(null);setReview(null);setPending(null);setMessage('');select(0)}
  function preview(request) {
    const plan=buildDayPlan({tasks,settings},request);
    setReview({request,plan});select(0);setPending(null);setMessage('');
    return reply(plan.reply);
  }
  function approve(){
    if(!option || consumed.current===review) return;
    let latestPlan;
    const result=transact(data=>{
      const change=applyDayPlan(data,review.request,option);
      if(change.error) latestPlan=buildDayPlan(data,review.request);
      return change;
    });
    if(result.error){
      setReview({...review,plan:latestPlan || review.plan});select(0);
      setMessage(result.error);return;
    }
    consumed.current=review;clear();setMessage('승인한 시간표를 저장했어요.');
  }
  function undo(){
    const expected=settings.dayPlanUndo?.id;
    const result=transact(data=>data.settings.dayPlanUndo?.id===expected?undoDayPlan(data):{error:'더 최근에 승인한 안을 먼저 확인해 주세요.'});
    if(!result.error) clear();
    const text=result.error || '방금 승인한 변경을 되돌렸어요.';
    setMessage(text);return reply(text);
  }
  function answerRest(add) {
    if(!rest) return;
    if(add) {
      const request=review?.request || {day,cutoff:settings.endByDate?.[day] || settings.end};
      setWithoutRest({review,selected,key:rest.key});
      preview({...request,id:crypto.randomUUID(),rest:{start:rest.at,end:rest.at+10},restKey:rest.key});
    } else {
      const result=transact(data=>({data:{...data,settings:{...data.settings,restAnswers:{...data.settings.restAnswers,[rest.key]:true}}}}));
      if(result.error) setMessage(result.error);
    }
  }
  function skipRest(){
    if(!withoutRest)return;
    const result=transact(data=>({data:{...data,settings:{...data.settings,restAnswers:{...data.settings.restAnswers,[withoutRest.key]:true}}}}));
    if(result.error){setMessage(result.error);return}
    setReview(withoutRest.review);select(withoutRest.selected);setWithoutRest(null);setMessage('');
  }
  function progress(task,minutes,note) {
    let nextPlan;
    const result=transact(data=>{
      const change=recordRemaining(data,task,Number(minutes),note);
      if(change.data && review) nextPlan=buildDayPlan(change.data,review.request);
      return change;
    });
    const text=result.error || task.title+'의 남은 작업량을 '+minutes+'분으로 기록했어요.';
    if(!result.error){
      setPending(null);
      if(nextPlan){setReview({...review,plan:nextPlan});select(0)}
    }
    setMessage(text);return result.error || '';
  }
  function progressQuestion(a) {
    const dayTasks=tasks.filter(t=>t.scheduledDate===(a.date || day) && t.status!=='completed');
    const matching=a.id?dayTasks.filter(t=>t.id===a.id):matchingJobs((a.title || '').split(/(?:다\s*찾았고|끝냈고)/).at(-1),dayTasks);
    if(!matching.length) return reply('조건에 맞는 진행 중인 일정을 찾을 수 없어요.');
    const minutes=a.minutes==null?null:Number(a.minutes);
    if(minutes!==null && (!Number.isInteger(minutes)||minutes<1||minutes>1080)) return reply('남은 시간을 1~1080분으로 알려 주세요.');
    if (matching.length===1 && minutes && a.note) {
      const error=progress(matching[0],minutes,a.note);
      return reply(error || matching[0].title+' · '+minutes+'분 남음 · 다음 행동: '+a.note);
    }
    setPending({kind:'progress',tasks:matching,minutes,note:a.note});setMessage('');
    if(matching.length!==1) return reply(matching.map((t,i)=>(i+1)+'. '+clock(t.startMinute)+' '+t.title).join(' / ')+' 중 어떤 일정인가요?');
    if(!minutes) return reply(matching[0].title+'은 몇 분 정도 남았나요?');
    return reply(matching[0].title+'에 '+minutes+'분 남음으로 기록할까요?');
  }
  function run(a){
    if(!a) return null;
    if(a.kind==='dayCutoff'){
      if(a.date && a.date!==day)return reply('종료 시각을 적용할 날짜가 오늘인가요?');
      setWithoutRest(null);
      const parsed=readCutoff(String(a.cutoff||''),new Date(),settings);
      if(parsed.cutoff===undefined){
        setPending({kind:'cutoff',...parsed});
        return reply(parsed.ambiguous?'오전 '+parsed.ambiguous+'시와 오후 '+parsed.ambiguous+'시 중 언제인가요?':'오늘 몇 시까지 일할 수 있나요?');
      }
      return preview({...review?.request,day,cutoff:parsed.cutoff,id:crypto.randomUUID()});
    }
    if(a.kind==='progress')return progressQuestion(a);
    if(a.kind==='undoDay')return undo();
    if(!review) return null;
    if(a.kind==='cancelDay'){clear();return reply('제안을 닫았어요.')}
    if(a.kind==='chooseDay'){
      const index=Number(a.choice)-1;
      if(!review.plan.options[index]) return reply('지금 선택할 수 있는 안은 카드에서 확인해 주세요.');
      select(index);return reply((index+1)+'안을 선택했어요. 시간표를 확인한 뒤 승인해 주세요.');
    }
    if(a.kind==='rejectSlot'){
      if(!option) return reply('거절할 배치안이 없어요.');
      const text=a.title || '';
      const rows=option.moved.length && !/오늘/.test(text)?option.moved:option.rows;
      let matches=matchingJobs(text,rows);
      const explicit=readCutoff(text,new Date(),settings);
      if(explicit.cutoff!==undefined) matches=matches.filter(t=>t.startMinute===explicit.cutoff);
      if(a.id)matches=matches.filter(t=>(t.groupId || t.id)===a.id);
      if(matches.length!==1){
        if(!matches.length)return reply('직전 안에서 그 시각의 일정을 찾을 수 없어요.');
        setPending({kind:'rejectSlot',matches});
        return reply(matches.map((t,i)=>(i+1)+'번 '+clock(t.startMinute)+' '+t.title).join(' / ')+' 중 어느 시간대를 피할까요?');
      }
      return reject(matches[0]);
    }
    if(a.kind==='reviseDay'){
      const request={...review.request,id:crypto.randomUUID()};
      if(a.noMorning===true) request.noMorning=true;
      if(a.noSplit===true){
        const splitRows=review.plan.options.flatMap(o=>o.rows.filter(t=>t.groupId));
        const candidates=tasks.filter(t=>t.scheduledDate===day && !t.fixed && t.status!=='completed');
        const matches=matchingJobs(a.title || '',candidates);
        const target=matches.length===1?matches:matches.filter(t=>splitRows.some(s=>s.groupId===t.id && s.scheduledDate!==day));
        const identified=target.length?target:matches.filter(t=>splitRows.some(s=>s.groupId===t.id));
        if(identified.length>1 && !/모두|전부|다\\s*한\\s*번/.test(a.title || '')){
          setPending({kind:'noSplit',tasks:identified,request});
          return reply(identified.map((t,i)=>(i+1)+'번 '+t.title).join(' / ')+' 중 어떤 일을 한 번에 할까요?');
        }
        request.noSplit=[...new Set([...(request.noSplit || []),...(identified.length?identified:matches).map(t=>t.id)])];
      }
      return preview(request);
    }
    return null;
  }
  function reject(row) {
    const request=review.request;
    const rejected={id:tasks.some(t=>t.id===row.id)?row.id:row.groupId || row.id,date:row.scheduledDate,start:row.startMinute,end:row.startMinute+row.durationMinutes};
    return preview({...request,id:crypto.randomUUID(),avoid:[...(request.avoid || []),rejected]});
  }
  function local(text){
    if(pending?.kind==='noSplit' && review){
      const n=text.match(/^(\d+)\s*번?$/);
      const matches=n?[pending.tasks[Number(n[1])-1]].filter(Boolean):matchingJobs(text,pending.tasks);
      if(matches.length===1) return preview({...pending.request,noSplit:[...(pending.request.noSplit || []),matches[0].id]});
    }
    if(pending?.kind==='rejectSlot' && review){
      const number=text.match(/^(\d+)\s*번?/);
      const rows=number?[pending.matches[Number(number[1])-1]].filter(Boolean):matchingJobs(text,pending.matches);
      if(rows.length===1) return reject(rows[0]);
    }
    if(review && !review.plan.options.length && /^(?:(?:종료|퇴근).*?|그럼\s*)?(?:오전|오후|저녁)?\s*(?:\d{1,2}\s*시|\d{1,2}:\d{2})/.test(text))
      return run({kind:'dayCutoff',cutoff:text});
    if(pending && /^(취소|괜찮아|그만)/.test(text)){setPending(null);return reply('알겠어요.')}
    if(pending?.kind==='cutoff'){
      const period=text.match(/오전|오후/);
      if(period || /\d|시/.test(text)) return run({kind:'dayCutoff',cutoff:period && pending.ambiguous && !/\d|시/.test(text)?period[0]+pending.ambiguous+'시 '+pending.minutes+'분':text});
    }
    if(pending?.kind==='progress'){
      const candidates=pending.tasks;
      const match=text.match(/(\d+)\s*분/);
      if(candidates.length===1 && pending.minutes && /^(?:네|응|승인|적용|기록)/.test(text)){
        const error=progress(candidates[0],pending.minutes,pending.note);return reply(error || '남은 작업량을 기록했어요.');
      }
      const index=text.match(/^(\d+)(?:번|번째)?$/);
      const found=index?[candidates[Number(index[1])-1]].filter(Boolean):matchingJobs(text,candidates);
      if(found.length===1 && (match || index || candidates.length>1))
        return progressQuestion({id:found[0].id,date:found[0].scheduledDate,note:pending.note,minutes:match?.[1] || pending.minutes});
    }
    return run(dayIntent(text,Boolean(review)));
  }
  return {review,selected,select,option,rest,skipRest,answerRest,approve,undo,clear,progress,local,run,pending,message,
    canUndo:Boolean(settings.dayPlanUndo),confirmProgress:()=>progress(pending.tasks[0],pending.minutes,pending.note)};
}
