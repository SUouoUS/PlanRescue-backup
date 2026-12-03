import { updateDrafts } from './chatDrafts.js';
import { clock, duration, minute } from '../utils/time.js';

// These gaps are upper bounds: meals displaced by a class and unmeasured
// travel still need time. Never treat the edge of a gap as a proposed start.
export function dayCapacity(date, drafts, context) {
  if (!context || context.incomplete || !Array.isArray(context.workingHours) ||
      !(date === context.today || (date >= context.selectedDate && date <= context.through))) return null;
  const [open, regularClose] = context.workingHours.map(minute);
  const close=Math.min(regularClose,minute(context.endByDate?.[date]) ?? regularClose);
  const day = drafts.filter(d => d.date === date);
  const blocked = [
    ...(context.breaksByDate?.[date] ?? context.breaks).map(pair => pair.map(minute)),
    ...context.tasks.filter(t => t.date === date).map(t => [minute(t.start), minute(t.end)])
  ];
  let demand = 0;
  for (const d of day) {
    if (!d.duration) continue;
    if (d.start && d.fixed) blocked.push([minute(d.start), minute(d.start) + d.duration]);
    else demand += d.duration;
  }
  const gaps = [];
  let cursor = open;
  for (const [start, end] of blocked.sort((a,b) => a[0]-b[0])) {
    if (cursor < Math.min(start, close)) gaps.push([cursor, Math.min(start, close)]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < close) gaps.push([cursor, close]);
  const available = gaps.reduce((sum,[start,end]) => sum + end-start, 0);
  return { date, demand, available, gaps: gaps.map(pair => pair.map(clock)) };
}

// Only resolve the shared shorthand locally when the user identifies both
// assignments, or explicitly refers to the pair, and the target is unambiguous.
export function sharedAssignmentCorrection(message, drafts) {
  const amount = message.match(/(?:각각|각자)\s*(\d+(?:\.\d+)?)\s*(시간|분)/) || message.match(/(\d+(?:\.\d+)?)\s*(시간|분)\s*씩/);
  const pair = drafts.filter(d => d.title.includes('과제'));
  if (!amount || pair.length !== 2 || !pair[0].date || pair[0].date !== pair[1].date) return null;
  if (!/(두\s*과제|과제\s*(?:두\s*개|둘\s*다|모두|각각)|과제.{0,20}(?:랑|하고|와|과).{0,20}과제)/.test(message)) return null;
  // Leave questions, negations and compound durations to the language model.
  if (!/(?:소요|걸려|걸린|걸리|필요|잡아|바꿔|정정|해줘|한다|이야|이에요|으로|으로요|씩[.!\s]*$)/.test(message)) return null;
  if (/(?:아니라|말고|걸릴까|필요할까|시간\s*\d+\s*분|\d+\s*(?:시간|분).+\d+\s*(?:시간|분)씩)/.test(message)) return null;
  const minutes = Number(amount[1]) * (amount[2] === '시간' ? 60 : 1);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1080) return null;
  return { date: pair[0].date, minutes, changes: pair.map(d => ({ id: d.id, duration: minutes })) };
}

function latestFinish(draft) {
  if (!draft.deadline || draft.deadline.slice(0,10) > draft.date) return 1440;
  return draft.deadline.startsWith(draft.date) ? minute(draft.deadline.slice(11)) : 0;
}

export function overCapacityReply(capacity) {
  if (!capacity || capacity.demand <= capacity.available) return '';
  const { demand, available } = capacity;
  const room = available ? '배정할 수 있는 시간은 최대 ' + duration(available) + '이에요.' : '배정할 수 있는 시간이 없어요.';
  return '그날 남은 일에 ' + duration(demand) + '이 필요한데 ' + room +
    ' 전부 끝내려면 다른 날에도 시간을 확보해야 해요.';
}

// Only interpret a whole duration quote. A clock time such as "12시 30분" is
// evidence for an end-time edit, but is not itself a thirty-minute duration.
function quotedMinutes(quote) {
  const hours = quote.match(/^(\d+(?:\.\d+)?|한|두|세|네|다섯|여섯)\s*시간(?:\s*(반)|(\s*\d+)\s*분)?(?:\s*씩)?$/);
  if (hours) {
    const words = { 한:1, 두:2, 세:3, 네:4, 다섯:5, 여섯:6 };
    return (words[hours[1]] ?? Number(hours[1])) * 60 + (hours[2] ? 30 : Number(hours[3] || 0));
  }
  const minutes = quote.match(/^(\d+)\s*분(?:\s*씩)?$/);
  return minutes ? Number(minutes[1]) : null;
}

function continuousTimeIssue(capacity, drafts) {
  if (!capacity) return '';
  for (const draft of drafts) {
    if (draft.date !== capacity.date || draft.fixed || !draft.duration) continue;
    const cutoff = latestFinish(draft);
    const longest = capacity.gaps.reduce((best, [start,end]) =>
      Math.max(best, Math.min(cutoff, minute(end)) - minute(start)), 0);
    if (draft.duration <= longest) continue;
    const limit = draft.deadline && draft.deadline.slice(0,10) <= draft.date ? '마감 전' : '그날';
    const room = longest ? limit + ' 가장 긴 빈 시간은 ' + duration(longest) + '이에요.'
      : limit + ' 배정할 수 있는 시간이 없어요.';
    const free=capacity.gaps.reduce((sum,[a,b])=>sum+Math.max(0,Math.min(cutoff,minute(b))-minute(a)),0);
    return '‘' + draft.title + '’에는 연속 ' + duration(draft.duration) + '이 필요해요. ' + room +
      (draft.deadline && free<draft.duration ? ' 총 '+free+'분이 비어 있어 '+(draft.duration-free)+'분 부족해요.' : '');
  }
  return '';
}

export function checkedChatReply(result, message, drafts, context) {
  const bareDuration = message.trim().match(/^(?:음\s*)?(\d+(?:\.\d+)?)\s*(시간|분)\s*(?:정도)?(?:요)?[.!\s]*$/);
  const durationEdits = result.changes.filter(c => c.duration && !c.remove);
  if (bareDuration && durationEdits.length > 1) {
    const changes = result.changes.map(({ duration, durationEvidence, ...rest }) => rest);
    const amount = bareDuration[1] + bareDuration[2];
    return { changes, reply: amount + '은 각 일정에 걸리는 시간인가요, 모두 합친 시간인가요?' };
  }
  const pair = sharedAssignmentCorrection(message, drafts);
  let unsupportedDuration = false;
  const correctedDurations = [];
  const changes = result.changes.map(raw => {
    const { durationEvidence, ...change } = raw;
    if (result.timingQuestion && !change.fixed && !/\d+\s*(?:시(?!간)|:\d{2})/.test(message)) delete change.start;
    const old = drafts.find(d => d.id === change.id);
    const quote = typeof durationEvidence === 'string' ? durationEvidence.trim() : '';
    const supplied = quote && message.includes(quote);
    const minutes = supplied ? quotedMinutes(quote) : null;
    if (change.duration && Number.isInteger(minutes) && minutes >= 1 && minutes <= 1080 && change.duration !== minutes) {
      change.duration = minutes;
      correctedDurations.push('‘' + (change.title || old?.title) + '’ ' + duration(minutes));
    } else if (old?.duration && change.duration && old.duration !== change.duration &&
        !(supplied && /(?:\d|[한두세네다섯여섯일곱여덟아홉열반])\s*(?:시|분)|\d{1,2}:\d{2}|반나절|정오|자정/.test(quote))) {
      delete change.duration;
      unsupportedDuration = true;
    }
    return change;
  });
  if (pair) {
    for (const correction of pair.changes) {
      const target = changes.find(c => c.id === correction.id);
      if (target && !target.remove) target.duration = correction.duration;
      else if (!target) changes.push(correction);
    }
  }
  const next = updateDrafts(drafts, changes);
  const changedDates = new Set(changes.map(c => c.date || drafts.find(d => d.id === c.id)?.date).filter(Boolean));
  const date = pair?.date || result.planDate || (changedDates.size === 1 ? [...changedDates][0] : null);
  const capacity = date && dayCapacity(date, next, context);
  const deficit = overCapacityReply(capacity) || continuousTimeIssue(capacity, next);
  // Compare proposed flexible starts against the complete day, including other drafts.
  let conflictingStart = false;
  for (const c of changes) {
    if (!c.start) continue;
    const d = next.find(draft => c.id ? draft.id === c.id : draft.title === c.title && draft.date === c.date);
    if (!d || d.fixed || !d.duration || (!context && !result.planDate)) continue;
    const day = dayCapacity(d.date, next, context);
    const start = minute(d.start), end = start + d.duration;
    const overlapsDraft = next.some(other => other !== d && !other.fixed && other.date === d.date &&
      other.start && other.duration && start < minute(other.start) + other.duration && minute(other.start) < end);
    if (!day || end > latestFinish(d) || !day.gaps.some(([a,b]) => minute(a) <= start && end <= minute(b)) || overlapsDraft) {
      // An explicitly requested start is still useful as a preference in the review form.
      if (!message.includes(c.start) && !(c.startEvidence && message.includes(c.startEvidence))) delete c.start;
      conflictingStart = true;
    }
  }
  const confirmation = pair ? '두 과제는 각각 ' + duration(pair.minutes) + '으로 계산했어요.' :
    correctedDurations.length ? correctedDurations.join(', ') + '으로 계산했어요.' : '';
  let reply = result.reply;
  if (deficit || confirmation) reply = [confirmation, deficit || result.timingQuestion].filter(Boolean).join(' ');
  else if (typeof result.timingQuestion === 'string' && result.timingQuestion.trim()) reply = result.timingQuestion.trim();
  else if (conflictingStart) reply = '제안된 시간에는 일정과 마감 조건을 충족하기 어려워요. 소요시간은 그대로 두었어요.';
  else if (unsupportedDuration) reply = '앞서 알려주신 소요시간을 그대로 두었어요.';
  return { reply, changes };
}
