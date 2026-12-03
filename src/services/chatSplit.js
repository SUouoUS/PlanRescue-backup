import { dayBreaks } from './moveBlock.js';
import { validate, dayEnd } from './planner.js';
import { dateKey, duration, minute, shiftDate } from '../utils/time.js';

function reservations(drafts) {
  return drafts.filter(d => d.fixed && d.start && d.date && d.duration).map(d => ({
    id:'draft:'+d.id, scheduledDate:d.date, startMinute:minute(d.start), durationMinutes:d.duration
  }));
}

function earliestToday(now) {
  return Math.ceil((now.getHours()*60 + now.getMinutes() + now.getSeconds()/60) / 15)*15;
}

export function previewSplit(source, tasks, settings, drafts, dailyLimit = 120, now = new Date()) {
  if (!source?.date || !Number.isInteger(source.duration) || source.duration < 1)
    return { reply:'먼저 초안에 시작 날짜와 전체 소요시간을 알려주세요.' };
  if (source.fixed) return { reply:'시작 시간이 고정된 일정이에요. 나눌 수 있는 과제를 선택해 주세요.' };
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 1080)
    return { reply:'하루에 배정할 시간을 1~1080분 사이로 알려주세요.' };
  const today = dateKey(now);
  const first = source.date < today ? today : source.date;
  const occupied = [...tasks, ...reservations(drafts)];
  const parts = [];
  let remaining = source.duration;
  for (let i=0; i<7 && remaining; i++) {
    const date = shiftDate(first,i);
    const deadlineDay = source.deadline?.slice(0,10);
    if (deadlineDay && date > deadlineDay) break;
    const end = Math.min(dayEnd(settings,date), date === deadlineDay ? minute(source.deadline.slice(11)) : 1440);
    let cursor = Math.max(settings.start, date === today ? earliestToday(now) : 0,
      date === source.date && source.start ? minute(source.start) : 0);
    const blocked = [...dayBreaks(settings,date), ...occupied.filter(t=>t.scheduledDate===date)
      .map(t=>({start:t.startMinute,end:t.startMinute+t.durationMinutes})), {start:end,end:end}]
      .sort((a,b)=>a.start-b.start);
    let allowance = dailyLimit;
    for (const block of blocked) {
      const length = Math.min(Math.min(end,block.start)-cursor, allowance, remaining);
      if (length > 0) {
        parts.push({date,start:cursor,minutes:length});
        remaining -= length;
        allowance -= length;
      }
      cursor = Math.max(cursor,block.end);
      if (!remaining || !allowance || cursor >= end) break;
    }
  }
  if (remaining) return { reply:'마감과 하루 한도를 지키면 앞으로 잡은 7일 범위에서 '+duration(remaining)+'이 부족해요. 하루 한도나 마감일을 조정해 주세요.' };
  return { reply:'나눈 시간을 확인해 주세요. 전체 '+duration(source.duration)+'이에요.', split:{source,dailyLimit,parts} };
}

export function applySplitPlan(data, plan, drafts, now = new Date()) {
  const {source,parts} = plan;
  const draft = drafts.find(d=>d.id===source.id);
  if (!draft || ['title','date','duration','start','fixed','deadline','description','priority'].some(k=>draft[k]!==source[k]))
    return {error:'원래 초안이 바뀌었어요. 다시 나눠 배치해 주세요.'};
  if (data.tasks.some(t=>t.splitFrom===source.id))
    return {error:'이미 적용된 분할 일정이에요.'};
  if (!parts.length || parts.reduce((sum,p)=>sum+p.minutes,0)!==source.duration)
    return {error:'전체 소요시간이 달라졌어요. 다시 검토해 주세요.'};
  const today=dateKey(now);
  const additions=[];
  const occupied=[...data.tasks,...reservations(drafts)];
  for (const part of parts) {
    if (part.date<today || (part.date===today && part.start<earliestToday(now)))
      return {error:'첫 시작 시간이 지났어요. 다시 나눠 배치해 주세요.'};
    const task={id:crypto.randomUUID(),splitFrom:source.id,title:source.title,
      scheduledDate:part.date,startMinute:part.start,durationMinutes:part.minutes,
      description:source.description || '',deadlineAt:source.deadline || null,
      priority:source.priority || 'normal',status:'confirmed',color:'green',fixed:false};
    const [error]=validate(task,occupied,{...data.settings,breaks:dayBreaks(data.settings,part.date)});
    if (error) return {error};
    additions.push(task);
    occupied.push(task);
  }
  return { data:{...data,tasks:[...data.tasks,...additions]} };
}
