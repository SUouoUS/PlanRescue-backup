import {nextStep} from './checklist.js';
import { clock, dateKey, minute } from '../utils/time.js';
import { gaps, endOf } from './replan.js';
import { minuteNow } from './dayPlan.js';

export function recommend(tasks, drafts, settings, requested, now, excluded = []) {
  const day = dateKey(now), start = minuteNow(now);
  const free = gaps(day, tasks.filter(t => t.fixed && t.status !== 'completed'), settings, start);
  const available = Math.min(requested, free.find(([a]) => a === start)?.[1] - start || 0);
  if (available <= 0) return {reply:'지금은 작업 시간 안에 연속으로 쓸 수 있는 빈 시간이 없어요.'};
  const grouped = new Map();
  for (const t of [...tasks, ...drafts]) {
    const date = t.scheduledDate || t.date;
    const id = t.groupId || t.splitFrom || t.id;
    if (t.fixed || t.status === 'completed' || excluded.includes(id) || (date && date > day)) continue;
    if (date && date < day && t.remainingMinutes == null && !t.nextAction) continue;
    const minutes = t.remainingMinutes ?? t.durationMinutes ?? t.duration;
    const current = grouped.get(id);
    if (!current) grouped.set(id,{...t,id,minutes,deadline:t.deadlineAt || t.deadline});
    else if (minutes && current.minutes) current.minutes += minutes;
  }
  const choices = [...grouped.values()].filter(t => !t.minutes || t.minutes <= available);
  choices.sort((a,b)=> (a.deadline || '9999').localeCompare(b.deadline || '9999') ||
    Number(!!b.nextAction || b.remainingMinutes != null)-Number(!!a.nextAction || a.remainingMinutes != null));
  const task = choices[0];
  if (!task) return {reply:'지금 쓸 수 있는 '+available+'분에 맞는 다른 일이 없어요.'};
  const step = nextStep(task) || (task.minutes ? task.title : /발표/.test(task.title) ? '발표 자료 목차 한 줄 쓰기' : task.title+'에 필요한 자료 열기');
  const reason = task.minutes ? '남은 '+task.minutes+'분을 지금 쓸 수 있는 '+available+'분 안에 마칠 수 있어요.' :
    '지금 '+available+'분의 여유가 있으니 '+Math.min(5,available)+'분만 시작해 볼까요?';
  return {id:task.id,title:task.title,step,reply:task.title+' · '+step+'\n'+reason};
}

export function dailyBrief(tasks, settings, now) {
  const day = dateKey(now), from = minuteNow(now);
  const remaining = tasks.filter(t=>t.status !== 'completed');
  const today = remaining.filter(t=>t.scheduledDate === day && endOf(t)>from);
  const deadline = remaining.filter(t=>t.deadlineAt && (t.deadlineAt.slice(0,10)>day || (t.deadlineAt.slice(0,10)===day && minute(t.deadlineAt.slice(11,16))>=from)))
    .sort((a,b)=>a.deadlineAt.localeCompare(b.deadlineAt))[0];
  if (!today.length && deadline?.deadlineAt.slice(0,10)!==day) return '';
  const fixed = today.filter(t=>t.fixed).sort((a,b)=>a.startMinute-b.startMinute)[0];
  const resume = recommend(remaining.filter(t=>t.fixed || nextStep(t)),[],settings,1440,now);
  const pick = resume.id ? resume : recommend(remaining,[],settings,1440,now);
  return [fixed && (fixed.startMinute < from ? clock(endOf(fixed))+'까지 '+fixed.title+' 중이에요.' : clock(fixed.startMinute)+'에 '+fixed.title+' 일정이 있어요.'),
    deadline && (deadline.deadlineAt.startsWith(day)?'':deadline.deadlineAt.slice(0,10)+' ')+clock(minute(deadline.deadlineAt.slice(11,16)))+' 마감인 '+deadline.title+(deadline.remainingMinutes != null ? ' 작업은 '+deadline.remainingMinutes+'분 남았어요.' : ' 일정이 있어요.'),
    pick.id && (pick.step===pick.title ? pick.title : pick.title+' · '+pick.step)+'부터 시작해 볼까요?'].filter(Boolean).join(' ');
}

export function completionFeedback(before, after, day) {
  const task=after.find(t=>t.status==='completed' && before.some(b=>b.id===t.id && b.status!=='completed'));
  if (!task) return '';
  const dueToday=t=>t.deadlineAt?.slice(0,10)===day;
  return task.title+', 완료했어요.'+(dueToday(task) && !after.some(t=>dueToday(t) && t.status!=='completed') ? ' 오늘 마감인 일은 이제 모두 마쳤어요.' : '');
}
