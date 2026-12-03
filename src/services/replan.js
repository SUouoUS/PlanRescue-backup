import { dayEnd, inputErrors, overlap, validate } from './planner.js';
import { dayBreaks } from './moveBlock.js';
import { clock, dateKey, minute, shiftDate } from '../utils/time.js';

export const movable = t => !t.fixed && t.status !== 'completed';
export const endOf = t => t.startMinute + t.durationMinutes;
const localSettings = (settings,date) => ({...settings,breaks:dayBreaks(settings,date)});
const sameDay = (a,b) => a.scheduledDate === b.scheduledDate;
const intersects = (a,b) => sameDay(a,b) && a.id !== b.id && overlap(a,b);
export const timeLabel = t => t.scheduledDate+' '+clock(t.startMinute)+'–'+clock(endOf(t));

export function gaps(date,tasks,settings,from=0,deadline=null) {
  let cursor=Math.max(settings.start,from);
  const limit=Math.min(dayEnd(settings,date),deadline && deadline.slice(0,10)<=date ?
    (deadline.startsWith(date)?minute(deadline.slice(11,16)):0) : 1440);
  const blocks=[...dayBreaks(settings,date),...tasks.filter(t=>t.scheduledDate===date)
    .map(t=>({start:t.startMinute,end:endOf(t)}))].sort((a,b)=>a.start-b.start);
  const free=[];
  for(const b of blocks){
    if(cursor<Math.min(limit,b.start)) free.push([cursor,Math.min(limit,b.start)]);
    cursor=Math.max(cursor,b.end);
  }
  if(cursor<limit)free.push([cursor,limit]);
  return free;
}

function firstSlot(t,tasks,settings,from,avoid) {
  for(const [start,end] of gaps(t.scheduledDate,tasks,settings,from,t.deadlineAt)){
    const at=start===avoid?start+15:start;
    if(at+t.durationMinutes<=end)return {...t,startMinute:at};
  }
}

export function planChange(before, after, tasks, settings, {from=0,avoid,repair=false,keepStart=false}={}) {
  const change=(after,reason,extra=[])=>({reason,changes:[{before,after},...extra]});
  if (!after) return {options:[change(null,'선택한 일정만 삭제해요.')]};
  const input=inputErrors(after);
  if(input.length)return {options:[],reason:input[0]};
  if(before && !repair && sameDay(before,after) && before.startMinute===after.startMinute &&
      before.durationMinutes===after.durationMinutes && before.deadlineAt===after.deadlineAt)
    return {options:[change(after,'요청한 속성만 변경해요.')]};
  const rest=tasks.filter(t=>t.id!==after.id);
  const day=after.scheduledDate, rules=localSettings(settings,day);
  const valid=t=>!validate(t,rest,rules).length;
  if(!repair && after.startMinute!==null && after.startMinute>=from && after.startMinute!==avoid && valid(after))
    return {options:[change(after,'요청한 시간에 배치할 수 있어요.')]};
  const options=[];
  const slot=!keepStart && movable(after) && firstSlot(after,rest,settings,from,avoid);
  if(slot)options.push(change(slot,'다른 일정을 유지하고 이날 빈 시간에 배치해요.'));
  // Keep the requested start if only its direct neighbours have to move.
  if(!slot){
    const candidates=after.startMinute!==null && (!movable(after) || !repair && !avoid && !from || keepStart)?[after.startMinute]:
      [...new Set([Math.max(from,settings.start),...rest.filter(t=>t.scheduledDate===day).map(endOf),...rules.breaks.map(b=>b.end)])].sort((a,b)=>a-b);
    let best;
    for(const at of candidates){
      const target={...after,startMinute:at};
      if(at<from || at===avoid || validate(target,[],rules).length)continue;
      const hits=rest.filter(t=>intersects(target,t));
      if(!hits.length || hits.some(t=>!movable(t)))continue;
      const neighbours=rest.filter(t=>!hits.includes(t) && sameDay(t,target) && movable(t));
      const ordered=hits.sort((a,b)=>(a.deadlineAt||'z').localeCompare(b.deadlineAt||'z'));
      // First try only the intersecting tasks. If necessary, open a gap by
      // relocating one more flexible neighbour; locked blocks never enter this set.
      for(const group of [ordered,...neighbours.map(t=>[...ordered,t])]){
        if(best && best.changes.length<=group.length+1)continue;
        const occupied=[target,...rest.filter(t=>!group.includes(t))], extra=[];
        for(const t of group){
          const moved=firstSlot(t,occupied,settings,Math.max(from,endOf(target))) ||
            firstSlot(t,occupied,settings,from);
          if(!moved)break;
          occupied.push(moved);extra.push({before:t,after:moved});
        }
        if(extra.length===group.length)
          best=change(target,'오늘 끝내기 위해 다른 일정 '+extra.length+'건을 옮겨요.',extra);
      }
    }
    if(best)options.push(best);
  }
  const free=gaps(day,rest,settings,from,after.deadlineAt);
  const available=free.reduce((n,[a,b])=>n+b-a,0);
  const reason='이날 '+(after.deadlineAt?'마감 전 ':'')+'빈 시간은 총 '+available+'분이고 '+after.durationMinutes+'분이 필요해요. '+
    (available<after.durationMinutes?(after.durationMinutes-available)+'분이 부족해요.':'조건에 맞는 연속 시간이 없어요.');
  if(keepStart && after.startMinute!==null && !validate(after,[],rules).length){
    const hits=rest.filter(t=>intersects(after,t));
    if(hits.length && hits.every(movable)){
      const occupied=rest.filter(t=>!hits.includes(t)), extra=[];
      for(const t of hits){
        const moved=firstSlot({...t,scheduledDate:shiftDate(day,1)},occupied,settings,0);
        if(!moved)break;
        occupied.push(moved);extra.push({before:t,after:moved});
      }
      if(extra.length===hits.length)options.push(change(after,'요청한 시간은 지키고 겹치는 일만 다음 날로 옮겨요.',extra));
    }
  }
  if(keepStart && !options.length && movable(after) && before?.durationMinutes===after.durationMinutes){
    const fallback=firstSlot(after,rest,settings,from,avoid);
    if(fallback && fallback.startMinute!==before.startMinute)options.push(change(fallback,'요청한 시각 대신 이날 가능한 빈 시간으로 옮겨요.'));
  }
  if(!slot && movable(after) && (!keepStart || (!options.length && before?.durationMinutes===after.durationMinutes))){
    const tomorrow=firstSlot({...after,scheduledDate:shiftDate(day,1)},rest,settings,0);
    if(tomorrow)options.push(change(tomorrow,'다른 일정은 유지하고 다음 날 가능한 시간에 마쳐요.'));
  }
  return {options,reason:options.length?null:reason};
}

export function commitChanges(data,changes,extension=false){
  if(!changes.length)return {error:'적용할 변경이 없어요.'};
  const ids=new Set();
  for(const {before,after} of changes){
    const id=(before||after).id,current=data.tasks.find(t=>t.id===id);
    if(ids.has(id)|| (before ? JSON.stringify(before)!==JSON.stringify(current) : !!current))
      return {error:'시간표가 바뀌었어요. 최신 조건으로 다시 확인해 주세요.'};
    ids.add(id);
  }
  const next=[...data.tasks.filter(t=>!ids.has(t.id)),...changes.flatMap(c=>c.after?[c.after]:[])];
  for(const {before,after} of changes){
    if(!after)continue;
    const basic=inputErrors(after);
    if(basic.length)return {error:basic[0]};
    if(before && sameDay(before,after) && before.startMinute===after.startMinute && endOf(before)===endOf(after) && before.deadlineAt===after.deadlineAt)continue;
    const others=extension ? next.filter(t=>!movable(t)) : next;
    const errors=validate(after,others,localSettings(data.settings,after.scheduledDate));
    if(errors.length)return {error:errors[0]};
  }
  return {data:{...data,tasks:next}};
}

export function dayIssues(date,tasks,settings,now=new Date(),drafts=[]){
  const day=tasks.filter(t=>t.scheduledDate===date).sort((a,b)=>a.startMinute-b.startMinute);
  const issues=[];
  const current=dateKey(now)===date?now.getHours()*60+now.getMinutes():0;
  for(const t of day.filter(t=>t.status!=='completed')){
    for(const other of day.filter(b=>b!==t && b.startMinute<=t.startMinute && overlapsEarlier(b,t,day))){
      const minutes=Math.min(endOf(other),endOf(t))-t.startMinute;
      const target=movable(t)?t:other;
      issues.push({type:'conflict',task:target,from:endOf(target===t?other:t),text:other.title+'와 '+t.title+' 일정이 '+minutes+'분 겹쳐요.',key:['overlap',other.id,t.id,other.startMinute,endOf(other),t.startMinute,endOf(t),minutes,target.fixed,target.status,t.deadlineAt,other.deadlineAt,JSON.stringify(dayBreaks(settings,date))].join('/')});
    }
    if(t.deadlineAt && t.deadlineAt.slice(0,10)<=date && endOf(t)>current){
      const free=gaps(date,tasks.filter(b=>b.id!==t.id),settings,current,t.deadlineAt);
      const missing=(t.remainingMinutes ?? t.durationMinutes)-free.reduce((n,[a,b])=>n+b-a,0);
      if((missing>0 && current<=t.startMinute) || t.deadlineAt.slice(0,10)<date || endOf(t)>minute(t.deadlineAt.slice(11,16)))
        issues.push({type:'deadline',task:t,from:current,text:missing>0?t.title+' 마감까지 '+missing+'분이 부족해요.':t.title+' 종료 예정 시각이 마감을 넘겨요.',key:['deadline',t.id,t.deadlineAt,t.startMinute,t.durationMinutes,settings.start,settings.end,JSON.stringify(dayBreaks(settings,date)),...day.map(b=>[b.id,b.startMinute,b.durationMinutes,b.fixed,b.status])].join('/')});
    }
    if(current && endOf(t)<=current)issues.push({type:'ended',task:t,text:t.title+' 일정이 끝났나요?',key:['ended',t.id,endOf(t),t.durationMinutes].join('/')});
  }
  for(const d of drafts.filter(d=>d.date===date && d.deadline && d.deadline.slice(0,10)<=date && d.duration)){
    const reserved=drafts.filter(b=>b.id!==d.id&&b.date===date&&b.fixed&&b.start&&b.duration)
      .map(b=>({scheduledDate:date,startMinute:minute(b.start),durationMinutes:b.duration}));
    const free=gaps(date,[...tasks,...reserved],settings,current,d.deadline);
    const total=free.reduce((sum,[a,b])=>sum+b-a,0);
    if(total>=d.duration)continue;
    const task={id:'planned-'+d.id,title:d.title,scheduledDate:date,startMinute:d.start?minute(d.start):null,
      durationMinutes:d.duration,deadlineAt:d.deadline,priority:d.priority||'normal',fixed:!!d.fixed,
      description:d.description||'',status:'confirmed',color:'green'};
    issues.push({type:'deadline',task,draftId:d.id,from:current,
      text:d.title+' 마감 전 '+total+'분이 비어 있어 '+(d.duration-total)+'분이 부족해요.',
      key:['draft',d.id,d.duration,d.deadline,settings.start,settings.end,JSON.stringify(dayBreaks(settings,date)),
        ...[...day,...reserved].map(t=>[t.startMinute,t.durationMinutes])].join('/')});
  }
  const rank={deadline:0,conflict:1,ended:2};
  return issues.sort((a,b)=>rank[a.type]-rank[b.type] || (a.task.deadlineAt||'z').localeCompare(b.task.deadlineAt||'z'));
}
function overlapsEarlier(a,b,day){return intersects(a,b) && (a.startMinute<b.startMinute || day.indexOf(a)<day.indexOf(b));}
