import { dayBreaks } from './moveBlock.js';
import { propose, validate } from './planner.js';
import { minute } from '../utils/time.js';

export function validMove(move, tasks) {
  if (!move || !Array.isArray(tasks) || !tasks.some(t => t.id === move.taskId) ||
      typeof move.taskId !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(move.date) ||
      !/^(?:0[6-9]|1\d|2[0-3]):[0-5]\d$/.test(move.start)) return false;
  const date = new Date(move.date + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(move.date);
}

function withReservations(tasks, drafts, date) {
  const reserved = drafts.filter(d => d.date === date && d.fixed && d.start && d.duration)
    .map(d => ({ id:'draft:'+d.id, scheduledDate:date, startMinute:minute(d.start), durationMinutes:d.duration }));
  return [...tasks, ...reserved];
}

export function previewMove(move, tasks, settings, drafts = []) {
  if (!validMove(move, tasks)) return { reply: '이동할 일정이나 시각을 확인해 주세요.' };
  const origin = tasks.find(t => t.id === move.taskId);
  const target = { ...origin, scheduledDate: move.date, startMinute: minute(move.start) };
  if (origin.scheduledDate === target.scheduledDate && origin.startMinute === target.startMinute)
    return { reply: '이미 요청한 시간에 등록되어 있어요.' };
  const result = propose(target, withReservations(tasks, drafts, move.date), { ...settings, breaks: dayBreaks(settings, move.date) });
  if (!result.task || (result.task.startMinute === origin.startMinute && move.date === origin.scheduledDate))
    return { reply: (result.errors[0] || '그 시간으로 옮기기 어려워요.') + ' 다른 시작 시각을 알려주세요.' };
  const alternative = result.task.startMinute !== target.startMinute;
  return {
    reply: alternative ? result.errors.join(' ') + ' 대신 가능한 시간으로 이동안을 준비했어요.' : '옮길 시간을 확인해 주세요.',
    move: { origin, date: move.date, start: result.task.startMinute }
  };
}

export function applyReviewedMove(data, move, drafts = []) {
  const { origin, date, start } = move;
  const current = data.tasks.find(t => t.id === origin.id);
  if (!current || ['title','startMinute','scheduledDate','durationMinutes','fixed','deadlineAt','status'].some(k => current[k] !== origin[k]))
    return { error: '검토하는 동안 원래 일정이 바뀌었어요. 시간표를 확인하고 다시 요청해 주세요.' };
  const changed = { ...current, scheduledDate: date, startMinute: start };
  const [error] = validate(changed, withReservations(data.tasks, drafts, date), { ...data.settings, breaks: dayBreaks(data.settings, date) });
  if (error) return { error };
  return { data: { ...data, tasks: data.tasks.map(t => t.id === current.id ? changed : t) } };
}
