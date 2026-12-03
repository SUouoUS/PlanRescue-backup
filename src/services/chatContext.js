import { dayBreaks } from './moveBlock.js';
import { clock, shiftDate } from '../utils/time.js';

export function plannerContext(selectedDate, today, tasks, settings, storage) {
  const through = shiftDate(selectedDate, 6);
  const inScope = day => day === today || (day >= selectedDate && day <= through);
  const relevant = tasks.filter(t => inScope(t.scheduledDate))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.startMinute - b.startMinute);
  let goal = '', journal = [];
  try {
    goal = storage.getItem('planrescue.line.goal-' + selectedDate) || '';
    const events = JSON.parse(storage.getItem('planrescue.month') || '[]');
    journal = events.filter(e => e && typeof e.title === 'string' &&
      ((e.start <= today && e.end >= today) || (e.start <= through && e.end >= selectedDate)));
  } catch { /* The timetable is available even without journal storage. */ }
  return {
    selectedDate, through, today, goal,
    endByDate: Object.fromEntries(Object.entries(settings.endByDate || {}).filter(([day])=>inScope(day)).map(([day,end])=>[day,clock(end)])),
    workingHours: [clock(settings.start), clock(settings.end)],
    breaks: settings.breaks.map(b => [clock(b.start), clock(b.end)]),
    breaksByDate: Object.fromEntries(Object.keys(settings.breaksByDate || {}).filter(inScope)
      .map(day => [day, dayBreaks(settings, day).map(b => [clock(b.start), clock(b.end)])])),
    tasks: relevant.slice(0, 50).map(t => ({
      id: t.id, title: t.title.slice(0, 100), date: t.scheduledDate, start: clock(t.startMinute),
      end: clock(t.startMinute + t.durationMinutes), fixed: t.fixed, status: t.status,
      remainingMinutes: t.remainingMinutes, groupId: t.groupId, priority: t.priority, deadline: t.deadlineAt
    })),
    journal: journal.slice(0, 20).map(e => ({ title: e.title.slice(0, 100), start: e.start, end: e.end })),
    incomplete: relevant.length > 50 || journal.length > 20
  };
}
