import { clock, dateKey, shiftDate } from '../utils/time.js';
import { dayBreaks } from './moveBlock.js';
import { endOf, gaps } from './replan.js';
import { validate } from './planner.js';

const size = ranges => ranges.reduce((sum, [a,b]) => sum+b-a, 0);
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const group = task => task.groupId || task.splitFrom || task.id;
const priority = {high:0, normal:1, low:2};
export const minuteNow = now => now.getHours()*60+now.getMinutes();
const rank = (a,b) => (a.deadlineAt || '9999').localeCompare(b.deadlineAt || '9999') ||
  (priority[a.priority] ?? 1)-(priority[b.priority] ?? 1) || a.startMinute-b.startMinute || a.id.localeCompare(b.id);

export function restPrompt(tasks, settings, day, from=0) {
  if (dayBreaks(settings,day).length) return null;
  const rows=tasks.filter(t=>t.scheduledDate===day && t.status!=='completed' && endOf(t)>from).sort((a,b)=>a.startMinute-b.startMinute);
  const runs=[];
  for(const row of rows){
    const last=runs.at(-1);
    if(last && endOf(last.at(-1))===row.startMinute) last.push(row);
    else runs.push([row]);
  }
  for(const run of runs) {
    const start=Math.max(run[0].startMinute,from),end=endOf(run.at(-1));
    if(new Set(run.map(group)).size<2 || end-start<120) continue;
    const boundary=run.slice(1).find(t=>t.startMinute>=from && !t.fixed);
    const key=JSON.stringify([day,...run.map(t=>[t.id,t.startMinute,t.durationMinutes])]);
    if(!settings.restAnswers?.[key]) return {key,start,end,at:boundary?.startMinute ?? run[1].startMinute};
  }
  return null;
}

function allocations(ranges, minutes, split, preferred) {
  const results=[];
  if(ranges.some(([a,b])=>preferred>=a && preferred+minutes<=b)) results.push([[preferred,minutes]]);
  for (const [a,b] of ranges) if (b-a>=minutes && a!==preferred) results.push([[a,minutes]]);
  if (!split) return results;
  for (let i=0;i<ranges.length;i++) {
    const [a,b]=ranges[i];
    if (b-a>=minutes) continue;
    for (const [c,d] of ranges.slice(i+1)) {
      const rest=minutes-(b-a);
      if (d-c>=rest) results.push([[a,b-a],[c,rest]]);
    }
  }
  return results;
}

export function buildDayPlan(data, request, now=new Date()) {
  const {tasks,settings}=data;
  const {day,cutoff,rest}=request;
  const tomorrow=shiftDate(day,1);
  const from=minuteNow(now);
  const failed=reason=>({options:[],reply:reason});
  if (day!==dateKey(now) || !Number.isInteger(cutoff) || cutoff<=from || cutoff>1440)
    return failed('종료 시각이 이미 지났어요. 오늘 몇 시까지 계획할까요?');
  const fixed=tasks.find(t=>t.scheduledDate===day && t.fixed && t.status!=='completed' && endOf(t)>cutoff);
  if (fixed) return failed(fixed.title+' 일정은 '+clock(endOf(fixed))+'까지 고정돼 있어요. 종료 시각과 고정 일정 중 어느 쪽을 조정할까요?');
  const jobs=tasks.filter(t=>t.scheduledDate===day && !t.fixed && t.status!=='completed').sort(rank);
  const jobIds=new Set(jobs.map(t=>t.id));
  const protectedRows=tasks.filter(t=>!jobIds.has(t.id));
  const breaks=dayBreaks(settings,day);
  if (rest && (rest.start<from || rest.end>Math.min(settings.end,cutoff) || breaks.some(b=>b.start<rest.end && rest.start<b.end) ||
      protectedRows.some(t=>t.scheduledDate===day && t.startMinute<rest.end && rest.start<endOf(t))))
    return failed('그 시간에 고정 일정이나 휴식이 있어요. 다른 휴식 시간을 정할까요?');
  const rules={...settings,endByDate:{...settings.endByDate,[day]:cutoff},
    breaksByDate:{...settings.breaksByDate,[day]:rest?[...breaks,rest]:breaks}};
  const windows=(date,rows,deadline)=>gaps(date,rows,rules,date===day?from:request.noMorning?720:0,deadline);
  const capacity=size(windows(day,protectedRows));
  const estimates=new Map(jobs.map(t=>[t.id,t.remainingMinutes ??
    (t.startMinute<from && from<endOf(t)?endOf(t)-from:t.durationMinutes)]));
  const workload=[...estimates.values()].reduce((a,b)=>a+b,0);
  const canSplit=t=>(t.splittable ?? /작업|자료|검토|조사|준비|과제|연습|공부|독서|정리|작성|연구|개발|디자인|복습|분석|읽기|집필/.test(t.title)) &&
    !/수업|회의|강의|면접|진료|공연|이동|프로그램/.test(t.title) &&
    !request.noSplit?.includes(t.id) && !request.noSplit?.includes('*') &&
    !tasks.some(s=>s.id!==t.id && group(s)===group(t));
  const available=jobs.map(t=>({task:t,minutes:estimates.get(t.id)}));
  function pack(order, quotas, wholeFirst) {
    let attempts=0;
    function visit(index,placed) {
      if(index===order.length) return placed;
      if(++attempts>2000) return null;
      const {task,minutes}=order[index];
      const occupied=[...protectedRows,...placed];
      const rejected=(request.avoid || []).filter(r=>r.id===task.id).map(r=>({scheduledDate:r.date,startMinute:r.start,durationMinutes:r.end-r.start}));
      const reserved=[...occupied,...rejected];
      const todaySlots=windows(day,reserved,task.deadlineAt);
      const nextSlots=windows(tomorrow,reserved,task.deadlineAt);
      const split=canSplit(task);
      const quota=quotas?.get(task.id);
      const amounts=quota!==undefined?[quota]:[minutes,0];
      if(quota===undefined && split && !wholeFirst) {
        const best=Math.min(minutes-1,Math.max(0,...todaySlots.map(([a,b])=>b-a)));
        if(best>0) amounts.splice(1,0,best);
      }
      for(const todayMinutes of amounts) {
        const next=minutes-todayMinutes;
        if(todayMinutes && next && !split) continue;
        const first=todayMinutes?allocations(todaySlots,todayMinutes,split && !next && !wholeFirst,task.startMinute):[[]];
        const later=next?allocations(nextSlots,next,split && !todayMinutes && !wholeFirst):[[]];
        for(const a of first) for(const b of later) {
          const pieces=[...a.map(p=>[day,...p]),...b.map(p=>[tomorrow,...p])];
          const rows=pieces.map(([scheduledDate,startMinute,durationMinutes],i)=>({
            ...task, id:i?task.id+'~'+day+'~part2':task.id,scheduledDate,startMinute,durationMinutes,
            ...(pieces.length>1?{groupId:group(task)}:{}),
            ...(task.remainingMinutes!==undefined?{remainingMinutes:durationMinutes}:{})
          }));
          if(rows.some((r,i)=>i && tasks.some(t=>t.id===r.id))) continue;
          const result=visit(index+1,[...placed,...rows]);
          if(result) return result;
        }
      }
      return null;
    }
    return visit(0,[]);
  }
  let budget=capacity;
  const quotas=new Map();
  for(const {task,minutes} of available) {
    const usable=Math.min(budget,size(windows(day,protectedRows,task.deadlineAt)));
    const amount=minutes<=usable?minutes:canSplit(task)?usable:0;
    quotas.set(task.id,amount);budget-=amount;
  }
  // A task spread across two dates needs one continuous slot on each date.
  const constrainedFirst=[...available].sort((a,b)=>{
    const constrained=x=>quotas.get(x.task.id)>0 && quotas.get(x.task.id)<x.minutes || !canSplit(x.task);
    return Number(constrained(b))-Number(constrained(a));
  });
  const dense=pack(constrainedFirst,quotas,false) || pack(available,null,false);
  const whole=pack(available,null,true);
  const options=[];
  const allToday=rows=>rows?.every(t=>t.scheduledDate===day);
  const candidates=allToday(whole) && allToday(dense) && whole.length<dense.length ? [whole] : [dense,whole];
  for(const rows of candidates) {
    if(!rows) continue;
    const ordered=[...rows].sort((a,b)=>a.scheduledDate.localeCompare(b.scheduledDate)||a.startMinute-b.startMinute);
    const moved=ordered.filter(t=>t.scheduledDate===tomorrow);
    const spare=capacity-ordered.filter(t=>t.scheduledDate===day).reduce((s,t)=>s+t.durationMinutes,0);
    if(options.some(o=>o.spare===spare && equal(o.moved.map(t=>t.id),moved.map(t=>t.id)))) continue;
    const changes=ordered.map(after=>({before:tasks.find(t=>t.id===after.id)||null,after})).filter(c=>!equal(c.before,c.after));
    const unfinished=new Set([...moved,...protectedRows.filter(t=>t.scheduledDate>day && t.status!=='completed')].map(group));
    const finished=[...new Set(jobs.filter(t=>!unfinished.has(group(t))).map(t=>t.title))];
    options.push({rows:ordered,moved,spare,changes,finished});
  }
  const difference=Math.max(0,workload-capacity);
  const summary='종료 전 쓸 수 있는 시간은 '+capacity+'분이고 남은 일은 '+workload+'분이에요.';
  let detail=difference?' 오늘 '+difference+'분이 부족해요.':'';
  if(!options.length){
    for(const {task,minutes} of available){
      const ranges=[...windows(day,protectedRows,task.deadlineAt),...windows(tomorrow,protectedRows,task.deadlineAt)];
      const lengths=ranges.map(([a,b])=>b-a).sort((a,b)=>b-a);
      const usable=(lengths[0] || 0)+(canSplit(task)?lengths[1] || 0:0);
      if(usable<minutes){
        detail=' '+task.title+'에 '+minutes+'분이 필요하고 '+(canSplit(task)?'두 구간까지 합쳐':'연속으로')+' 쓸 수 있는 시간은 '+usable+'분이에요.';
        break;
      }
    }
    detail+=' 마감을 지키려면 어느 조건을 조정할까요?';
  }
  return {capacity,workload,difference,options,reply:summary+detail};
}

export function applyDayPlan(data,request,option,now=new Date()) {
  if(request.id && data.settings.dayPlanUndo?.id===request.id) return {error:'이미 적용한 변경이에요.'};
  const fresh=buildDayPlan(data,request,now);
  if(!fresh.options.some(o=>equal(o,option))) return {error:'시간표나 남은 시간이 달라졌어요. 다시 계산한 제안을 확인해 주세요.'};
  const {day,cutoff,rest}=request;
  const {changes}=option;
  if(!changes.length && !rest && data.settings.endByDate?.[day]===cutoff) return {error:'이미 같은 종료 시각과 배치가 적용되어 있어요.'};
  const ids=new Set(changes.map(c=>c.after.id));
  const tasks=[...data.tasks.filter(t=>!ids.has(t.id)),...changes.map(c=>c.after)];
  const settings={...data.settings,endByDate:{...data.settings.endByDate,[day]:cutoff}};
  const beforeBreaks=data.settings.breaksByDate?.[day]??null;
  if(rest) settings.breaksByDate={...settings.breaksByDate,[day]:[...dayBreaks(settings,day),rest]};
  for(const t of option.rows){
    const [error]=validate(t,tasks,{...settings,breaks:dayBreaks(settings,t.scheduledDate)});
    if(error) return {error};
  }
  if(request.restKey) settings.restAnswers={...settings.restAnswers,[request.restKey]:true};
  settings.dayPlanUndo={id:request.id,day,cutoff,beforeCutoff:data.settings.endByDate?.[day]??null,changes,
    ...(rest?{beforeBreaks,afterBreaks:settings.breaksByDate[day]}:{})};
  return {data:{...data,tasks,settings}};
}

export function undoDayPlan(data) {
  const u=data.settings.dayPlanUndo;
  if(!u) return {error:'되돌릴 변경이 없어요.'};
  const settings={...data.settings};
  if(settings.endByDate?.[u.day]!==u.cutoff || u.afterBreaks && !equal(settings.breaksByDate?.[u.day],u.afterBreaks) ||
    u.changes.some(c=>!equal(data.tasks.find(t=>t.id===c.after.id),c.after)))
    return {error:'이 안에 포함된 일정이나 휴식이 이후 수정되어 되돌릴 수 없어요.'};
  const ids=new Set(u.changes.map(c=>c.after.id));
  const tasks=[...data.tasks.filter(t=>!ids.has(t.id)),...u.changes.flatMap(c=>c.before?[c.before]:[])];
  settings.endByDate={...settings.endByDate};
  if(u.beforeCutoff===null) delete settings.endByDate[u.day]; else settings.endByDate[u.day]=u.beforeCutoff;
  if(u.afterBreaks){
    settings.breaksByDate={...settings.breaksByDate};
    if(u.beforeBreaks===null) delete settings.breaksByDate[u.day]; else settings.breaksByDate[u.day]=u.beforeBreaks;
  }
  delete settings.dayPlanUndo;
  return {data:{...data,tasks,settings}};
}

export function recordRemaining(data,before,minutes,note){
  if(!Number.isInteger(minutes)||minutes<1||minutes>1080) return {error:'남은 시간을 1~1080분으로 입력해 주세요.'};
  if(!before || before.status==='completed' || !equal(data.tasks.find(t=>t.id===before.id),before))
    return {error:'일정이 달라졌어요. 남은 시간을 다시 확인해 주세요.'};
  return {data:{...data,tasks:data.tasks.map(t=>t.id===before.id?{...t,remainingMinutes:minutes,...(note===undefined?{}:{nextAction:String(note).trim().slice(0,200)})}:t)}};
}
