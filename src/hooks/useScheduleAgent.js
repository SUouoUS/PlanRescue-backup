import { travelPlaces } from '../services/travelPlaces.js';
import {useEffect,useState} from 'react';
import {answerQuery,candidates,editedTask,interpret,requestDate,spokenTime} from '../services/agentIntent.js';
import {dayIssues,endOf,planChange} from '../services/replan.js';
import {clock,dateKey,minute,shiftDate} from '../utils/time.js';

export default function useScheduleAgent(date,tasks,settings,commit,drafts,removeDraft){
  const [request,setRequest]=useState(null),[question,ask]=useState(null),[feedback,tell]=useState('');
  const [now,setNow]=useState(()=>new Date());
  const [hidden,setHidden]=useState(()=>{try{return JSON.parse(localStorage.getItem('planrescue.snooze'))||{}}catch{return {}}});
  useEffect(()=>{const id=setInterval(()=>setNow(new Date()),60000);return ()=>clearInterval(id)},[]);
  const issue=dayIssues(date,tasks,settings,now,drafts).find(i=>!hidden[date+'/'+i.key]);
  function hide(){
    if(!issue)return;
    const next={...hidden,[date+'/'+issue.key]:true};setHidden(next);
    try{localStorage.setItem('planrescue.snooze',JSON.stringify(next))}catch{}
  }
  function prepare(before,after,flags={}){
    ask(null);tell('');setRequest({before,after,...flags});
  }
  useEffect(()=>{
    if(!request?.before)return;
    const latest=tasks.find(t=>t.id===request.before.id);
    if(!latest){setRequest(null);tell('대상 일정이 삭제되어 제안을 닫았어요.');return}
    if(JSON.stringify(latest)===JSON.stringify(request.before))return;
    const patch=Object.fromEntries(Object.entries(request.after||{}).filter(([k,v])=>request.before[k]!==v));
    setRequest({...request,before:latest,after:request.after?{...latest,...patch}:null});
    tell('원래 일정이 바뀌어 변경안을 다시 계산했어요.');
  },[request,tasks]);
  const reserved=drafts.filter(d=>d.id!==request?.draftId && d.fixed && d.date && d.start && d.duration)
    .map(d=>({id:'draft:'+d.id,scheduledDate:d.date,startMinute:minute(d.start),durationMinutes:d.duration,fixed:true,status:'scheduled'}));
  const occupied=[...tasks,...reserved];
  function calculate(r){
    if(!r)return null;
    const from=r.from ?? (!r.before && r.after?.scheduledDate===dateKey(now) && r.after.startMinute===null
      ? now.getHours()*60+now.getMinutes() : 0);
    return planChange(r.before,r.after,occupied,settings,{...r,from});
  }
  const plan=calculate(request);
  const issueRequest=issue && issue.type!=='ended' ? {
    before:issue.draftId?null:issue.task,after:issue.task,from:issue.from,repair:!issue.draftId,draftId:issue.draftId
  }:null;
  const repair=issueRequest?planChange(issueRequest.before,issueRequest.after,occupied.filter(t=>t.id!=='draft:'+issue.draftId),settings,issueRequest):null;
  function approve(option,r=request||issueRequest){
    if(!option)return '적용할 대안이 없어요.';
    const err=commit(option.changes);
    if(err){
      if(r?.before){const latest=tasks.find(t=>t.id===r.before.id);
        if(!latest)setRequest(null);
        else if(JSON.stringify(latest)!==JSON.stringify(r.before)){
          const patch=Object.fromEntries(Object.entries(r.after||{}).filter(([k,v])=>r.before[k]!==v));
          prepare(latest,r.after?{...latest,...patch}:null);
        }
      }
      tell(err);return err;
    }
    if(r?.draftId)removeDraft(r.draftId);
    setRequest(null);ask(null);tell('변경했어요.');return '변경했어요.';
  }
  function extend(t){
    if(t.status==='completed'){tell('완료된 일정이에요. 먼저 상태를 확인해 주세요.');return '완료된 일정'}
    const changed=editedTask(t,{kind:'extend',minutes:30});
    const err=commit([{before:t,after:changed}],true);
    setRequest(null);tell(err||'30분 연장했어요.');return err;
  }
  function travelDraft(action,amount,description){
        const draft={title:action.title,date:action.date,duration:amount,description:description};
        if(action.start)draft.start=action.start;
        const next=action.start && tasks.filter(t=>t.scheduledDate===action.date && t.startMinute>=minute(action.start)).sort((a,b)=>a.startMinute-b.startMinute)[0];
        const late=next && minute(action.start)+amount-next.startMinute;
        return {reply:late>0?next.title+' 시작보다 '+late+'분 늦게 도착해요.':'예상 '+amount+'분으로 이동 초안을 준비했어요.',changes:[draft]};
  }
  async function estimateTravel(action, places) {
    try {
      const response = await fetch('/api/route?' + new URLSearchParams(places));
      const route = await response.json();
      if (!response.ok) throw Error(route.error || '경로를 찾지 못했어요.');
      const summary = '네이버 지도 자동차 경로 · ' + route.origin + ' → ' + route.destination +
        ' · ' + (route.distanceMeters/1000).toFixed(1) + ' km · 조회 시점 예상 ' + route.durationMinutes + '분';
      const result = travelDraft(action, route.durationMinutes, summary);
      ask(null);
      return {...result, reply:summary + '. ' + result.reply};
    } catch (error) {
      ask(action);
      return {reply:error.message + ' 이동에 몇 분 정도 잡을까요?'};
    }
  }
  function run(a,target){
    if(!a || typeof a.date!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(a.date))return {reply:'요청 날짜를 확인해 주세요.'};
    if(['remaining','free'].includes(a.kind))return {reply:answerQuery(a,tasks,settings)};
    if(a.kind==='travel'){
      const places = travelPlaces(a.title || '');
      if (places) return estimateTravel(a,places);
      ask(a);return {reply:'이동에 몇 분 정도 잡을까요?'};
    }
    if(!['extend','shift','delay','edit','delete'].includes(a.kind))return {reply:'일정 요청을 이해하지 못했어요.'};
    if(a.kind==='edit' && (!a.patch || !Object.keys(a.patch).length))return {reply:'어떤 속성을 바꿀까요?'};
    if(a.kind==='delay' && !target){
      ask({kind:'delay',a});return {reply:'시작을 '+a.minutes+'분 늦출까요, 소요시간을 그만큼 늘릴까요?'};
    }
    const matches=target?[target]:candidates(a,tasks);
    if(!matches.length && a.title && !a.id && !a.at && !a.kind.startsWith('del') && /^(?:회의|수업|과제)?[이가]?\s*\d+분/.test(a.title)){
      const options=tasks.filter(t=>t.scheduledDate===a.date && t.status!=='completed');
      if(options.length){ask({kind:'choose',a,ids:options.map(t=>t.id)});return {reply:options.map((t,i)=>(i+1)+'. '+clock(t.startMinute)+' '+t.title).join(', ')+' 중 어느 일정인가요?'};}
    }
    if(!matches.length)return {reply:'조건에 맞는 등록 일정을 찾지 못했어요.'};
    if(matches.length>1){ask({kind:'choose',a,ids:matches.map(t=>t.id)});return {reply:matches.map((t,i)=>(i+1)+'. '+clock(t.startMinute)+' '+t.title).join(', ')+' 중 어느 일정인가요?'};}
    const t=matches[0];
    if(a.kind==='delay'){ask({kind:'delay',a,id:t.id});return {reply:'시작을 '+a.minutes+'분 늦출까요, 소요시간을 그만큼 늘릴까요?'};}
    if(['extend','shift'].includes(a.kind)&&(!Number.isInteger(a.minutes)||a.minutes<=0))return {reply:'몇 분 변경할까요?'};
    try{
      if(t.status==='completed' && ['extend','shift'].includes(a.kind))return {reply:'완료된 일정이에요. 먼저 상태를 확인해 주세요.'};
      const after=editedTask(t,a);
      if(after && (t.fixed || t.status==='completed') && (after.startMinute!==t.startMinute || after.scheduledDate!==t.scheduledDate) && (after.fixed || after.status==='completed'))
        {ask({kind:'unlock',a,id:t.id});return {reply:t.fixed?'시작 고정을 풀고 옮길까요?':'완료 상태를 예정으로 바꾸고 옮길까요?'};}
      prepare(t,after,{keepStart:a.kind==='extend'||a.kind==='shift'||a.patch?.start!==undefined});return {reply:'변경 내용을 확인해 주세요.'};
    }catch(e){return {reply:e.message}}
  }
  function local(text){
    if(/^(괜찮아(?:요)?|취소)[.!]?$/.test(text)&&(request||question)){
      setRequest(null);ask(null);tell('');return {reply:'제안을 마칠게요.'};
    }
    if(!request && !question && issue && /^(괜찮아(?:요)?|나중에)[.!]?$/.test(text)){hide();return {reply:'나중에 확인해요.'}}
    if(question?.kind==='unlock' && /^(응|네|그래|풀어줘|해줘)[.!]?$/.test(text)){
      const t=tasks.find(t=>t.id===question.id);ask(null);
      if(!t)return {reply:'대상 일정이 변경됐어요.'};
      return run({...question.a,kind:'edit',patch:{...question.a.patch,...(t.fixed?{fixed:false}:{}),...(t.status==='completed'?{status:'scheduled'}:{})}},t);
    }
    if(question?.kind==='travel'){
      const m=text.match(/^(\d+)\s*(분|시간)(?:\s*정도)?(?:요)?[.!]?$/);
      if(m){const amount=Number(m[1])*(m[2]==='시간'?60:1);
        if(amount<1||amount>1080)return {reply:'1~1080분 사이로 알려주세요.'};
        ask(null);
        return travelDraft(question,amount,'직접 입력한 이동 예상시간');
      }
    }
    if(question?.kind==='choose'||question?.kind==='after'){
      const index=Number(text.match(/^(\d+)\s*(?:번)?$/)?.[1])-1;
      const options=tasks.filter(t=>question.ids.includes(t.id));
      const time=spokenTime(text);
      const named=options.filter(t=>text.includes(t.title) || (time && time===clock(t.startMinute)));
      const t=tasks.find(t=>t.id===question.ids[index]) || (named.length===1?named[0]:null);
      if(question.kind==='after' && t){setRequest({...request,from:endOf(t),keepStart:false});ask(null);return {reply:'그 일정이 끝난 뒤로 다시 검토했어요.'}}
      if(t){ask(null);return run(question.a,t)}
    }
    if(question?.kind==='delay' && /시작|연장|소요|더 걸/.test(text)){
      const t=tasks.find(t=>t.id===question.id);ask(null);
      return run({...question.a,kind:/시작/.test(text)?'shift':'extend'},t);
    }
    if((request||repair) && /^(?:두\s*번째|2번|첫\s*번째|1번|적용|승인|확정)/.test(text)){
      return {reply:approve((plan||repair).options[/두\s*번째|2번/.test(text)?1:0])};
    }
    if(request?.after && /그 시간은 싫|다른 시간|끝난 (뒤|후)|끝나고/.test(text)){
      const target=request.after;
      let from=(plan.options[0]?.changes[0].after?.startMinute??target.startMinute??0)+15;
      if(/끝/.test(text)){
        const hits=tasks.filter(t=>t.scheduledDate===target.scheduledDate && (text.includes(t.title)||(/수업/.test(text)&&t.title.includes('수업'))));
        if(hits.length!==1){const choices=hits.length?hits:tasks.filter(t=>t.scheduledDate===target.scheduledDate);ask({kind:'after',ids:choices.map(t=>t.id)});return {reply:choices.map((t,i)=>(i+1)+'. '+clock(t.startMinute)+' '+t.title).join(', ')+' 중 어느 일정이 끝난 뒤인가요?'};}
        from=endOf(hits[0]);
      }
      setRequest({...request,from,keepStart:false});return {reply:'말씀한 조건으로 다시 검토했어요.'};
    }
    const a=interpret(text,requestDate(text,date));
    if(a)return run(a);
    return null;
  }
  return {local,run,request,issueRequest,plan,issue,repair,approve,extend,prepare,feedback,hide,
    cancel:()=>{setRequest(null);ask(null);tell('')},dismiss:()=>tell('')};
}
