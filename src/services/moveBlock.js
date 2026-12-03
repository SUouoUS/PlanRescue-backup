import { validate, dayEnd } from './planner.js';

export function dayBreaks(settings, date) {
  const list = settings.breaksByDate?.[date];
  return Array.isArray(list) && list.every(b => b && Number.isInteger(b.start) && Number.isInteger(b.end) &&
    b.start >= 360 && b.end <= 1440 && b.end > b.start) ? list : settings.breaks;
}

export function moveBlock(data, date, block, start) {
  const { settings, tasks } = data;
  const breaks = dayBreaks(settings, date);
  if (block.type === 'task') {
    const original = tasks.find(t => t.id === block.id && t.scheduledDate === date);
    if (!original) return { error: '이동할 일정을 찾을 수 없어요.' };
    const moved = { ...original, startMinute: start };
    const [error] = validate(moved, tasks, { ...settings, breaks });
    if (error) return { error };
    return { data: { ...data, tasks: tasks.map(t => t === original ? moved : t) } };
  }
  const original = breaks[block.index];
  if (!original) return { error: '이동할 휴식을 찾을 수 없어요.' };
  const end = start + original.end - original.start;
  if (!Number.isInteger(start) || start < settings.start || end > dayEnd(settings,date))
    return { error: '휴식은 작업 가능 시간 안으로 옮겨 주세요.' };
  if (breaks.some((b,i) => i !== block.index && start < b.end && b.start < end) ||
      tasks.some(t => t.scheduledDate === date && start < t.startMinute + t.durationMinutes && t.startMinute < end))
    return { error: '이 시간에는 다른 일정이나 휴식이 있어요.' };
  const breaksByDate = { ...settings.breaksByDate, [date]: breaks.map((b,i) => i === block.index ? { start, end } : b) };
  return { data: { ...data, settings: { ...settings, breaksByDate } } };
}
