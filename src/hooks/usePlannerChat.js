import { previewSplit } from '../services/chatSplit.js';
import { previewMove, validMove } from '../services/chatMove.js';
import { useEffect, useState } from 'react';
import { clock, dateKey } from '../utils/time.js';
import { plannerContext } from '../services/chatContext.js';
import { isTodayReset, reconcileDrafts, updateDrafts } from '../services/chatDrafts.js';

const key = 'planrescue.chat.v1';
function restoreChat(tasks) {
  const empty = { move:null, messages: [], drafts: [], text: '' };
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (!Array.isArray(saved?.messages) || !Array.isArray(saved.drafts)) return empty;
    return {
      split: saved.split?.source?.id && Array.isArray(saved.split.parts) && saved.split.parts.length &&
        saved.split.parts.every(p=>p && typeof p.date==='string' && Number.isInteger(p.start) && Number.isInteger(p.minutes)) &&
        saved.drafts.some(d=>d?.id===saved.split.source.id) ? saved.split : null,
      move: saved.move?.origin && Number.isInteger(saved.move.start) && validMove({
        taskId:saved.move.origin.id,date:saved.move.date,start:clock(saved.move.start)
      }, tasks) ? saved.move : null,
      messages: saved.messages.filter(m => m && ['user','assistant'].includes(m.role) && typeof m.content === 'string'),
      drafts: reconcileDrafts(saved.drafts.filter(d => d && typeof d.id === 'string' && typeof d.title === 'string'), tasks),
      text: typeof saved.text === 'string' ? saved.text : ''
    };
  } catch { return empty; }
}

export default function usePlannerChat(date, tasks, settings, clearScheduleDay, greeting, applyMove, applySplit) {
  const [chat, setChat] = useState(() => restoreChat(tasks));
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [storageError, setStorageError] = useState('');
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(chat));
      setStorageError('');
    } catch {
      setStorageError('이 탭의 대화를 보관하지 못했어요. 새로고침하면 초안이 사라질 수 있어요.');
    }
  }, [chat]);

  function startSplit(draft) {
    if (pending) return;
    const review=previewSplit(draft,tasks,settings,chat.drafts);
    setError(review.split ? '' : review.reply);
    setChat(current=>({...current,move:null,split:review.split || null}));
  }

  function finishSplit(accept,input) {
    if (!chat.split || pending) return;
    const result=accept ? applySplit(chat.split,chat.drafts) : null;
    const applied=accept && !result.error;
    const reply=applied ? (result.saved ? '나눈 일정을 시간표에 반영했어요.' : '화면에 반영했지만 기기에 저장하지 못했어요.')
      : result?.error || '분할안을 취소했어요. 원래 초안은 남겨 뒀어요.';
    setChat(current=>({...current,split:null,text:'',
      drafts:applied ? current.drafts.filter(d=>d.id!==chat.split.source.id) : current.drafts,
      messages:[...current.messages,{role:'user',content:input},{role:'assistant',content:reply}]}));
    setError('');
  }

  function finishMove(accept, input) {
    if (!chat.move || pending) return;
    const result = accept ? applyMove(chat.move, chat.drafts) : null;
    const reply = accept ? result.error || (result.saved ? '일정 시간을 변경했어요.' : '화면에서 옮겼지만 기기에 저장하지 못했어요.') : '이동안을 취소했어요.';
    setChat(current => ({ ...current, move:null, text:'', messages:[...current.messages,
      {role:'user', content:input}, {role:'assistant', content:reply}] }));
    setError('');
  }

  async function send(event) {
    event.preventDefault();
    const input = chat.text.trim();
    if (!input || pending) return;
    const history = [...chat.messages, { role: 'user', content: input }];
    setError('');
    if ((chat.move || chat.split) && /^(?:적용|승인|확정|취소)(?:해\s*(?:줘|주세요))?[.!]?$/.test(input)) {
      const finish=chat.split ? finishSplit : finishMove;
      finish(!input.startsWith('취소'), input);
      return;
    }
    if (isTodayReset(input)) {
      const today = dateKey();
      const saved = clearScheduleDay(today);
      const reply = saved ? '오늘 일정과 오늘 날짜의 초안을 비웠어요.' : '오늘 일정과 초안을 화면에서 비웠지만 기기에 저장하지 못했어요.';
      setChat(current => ({ text: '', messages: [...history, { role: 'assistant', content: reply }],
        drafts: current.drafts.filter(d => d.date !== today) }));
      return;
    }
    setPending(history);
    try {
      const today = dateKey();
      const context = plannerContext(date, today, tasks, settings, localStorage);
      if (chat.split) context.pendingSplit = {draftId:chat.split.source.id,dailyLimit:chat.split.dailyLimit,parts:chat.split.parts};
      if (chat.move) context.pendingMove = { taskId:chat.move.origin.id, date:chat.move.date, start:clock(chat.move.start) };
      if (greeting) context.greeting = [greeting.message, ...greeting.missions];
      const response = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-15), drafts: chat.drafts, today, context })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '메시지를 보내지 못했어요.');
      const nextDrafts = reconcileDrafts(updateDrafts(chat.drafts, data.changes), tasks);
      const review = data.split
        ? previewSplit(nextDrafts.find(d=>d.id===data.split.draftId),tasks,settings,nextDrafts,data.split.dailyLimit)
        : data.move ? previewMove(data.move,tasks,settings,nextDrafts) : null;
      const messages = [...history, { role: 'assistant', content: review?.reply || data.reply }];
      setChat(current=>({ messages, move:review?.move || null, split:review?.split || null,
        drafts:current.drafts === chat.drafts ? nextDrafts : reconcileDrafts(updateDrafts(current.drafts,data.changes),tasks), text:'' }));
    } catch (err) {
      setError(err instanceof TypeError || err instanceof SyntaxError
        ? '도우미에 연결하지 못했어요. 입력한 메시지로 다시 시도해 주세요.' : err.message);
    } finally {
      setPending(null);
    }
  }

  return {
    messages: pending || chat.messages, drafts: chat.drafts, text: pending ? '' : chat.text,
    split:chat.split, startSplit, finishSplit, move: chat.move, finishMove, busy: Boolean(pending), error: error || storageError, send,
    setText: text => setChat(current => ({ ...current, text })),
    clearDayDrafts: day => setChat(current => ({ ...current, split:current.split?.parts.some(p=>p.date===day) || current.split?.source.date===day ? null : current.split, move:current.move?.origin.scheduledDate === day || current.move?.date === day ? null : current.move, drafts: current.drafts.filter(d => d.date !== day) })),
    removeDraft: id => setChat(current => ({ ...current, split:current.split?.source.id===id ? null : current.split, drafts: current.drafts.filter(d => d.id !== id) })),
    reviseDraft: (id, task) => setChat(current => ({ ...current, drafts: current.drafts.map(d => d.id === id
      ? { ...d, title: task.title, date: task.scheduledDate, duration: task.durationMinutes,
          start: task.startMinute === null ? '' : clock(task.startMinute), priority: task.priority,
          description: task.description, fixed: task.fixed, deadline: task.deadlineAt || '' } : d) }))
  };
}
