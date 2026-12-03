import {progressOf,restReply,startReply,unusedSteps,changeWork,stepsOf} from '../services/checklist.js';
import { recommend } from '../services/dailyGuide.js';
import { triageTurn } from '../services/taskTriage.js';
import useDayPlan from './useDayPlan';
import useScheduleAgent from './useScheduleAgent';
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
    const saved = JSON.parse(sessionStorage.getItem(key) || localStorage.getItem(key));
    if (!Array.isArray(saved?.messages) || !Array.isArray(saved.drafts)) return empty;
    return {
      triage: saved.triage,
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

export default function usePlannerChat(date, tasks, settings, clearScheduleDay, greeting, applyMove, applySplit, commit, transact) {
  const [chat, setChat] = useState(() => restoreChat(tasks));
  const [historyCount] = useState(chat.messages.length);
  const [showHistory,setShowHistory] = useState(false);
  const [resetDay, setResetDay] = useState(null);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [storageError, setStorageError] = useState('');
  useEffect(() => {
    try {
      const stored = JSON.stringify(chat);
      sessionStorage.setItem(key, stored);
      localStorage.setItem(key, stored);
      setStorageError('');
    } catch {
      setStorageError('이 탭의 대화를 보관하지 못했어요. 새로고침하면 초안이 사라질 수 있어요.');
    }
  }, [chat]);

  const dayPlan=useDayPlan(tasks,settings,transact);
  const agent=useScheduleAgent(date,tasks,settings,commit,chat.drafts,id=>setChat(c=>({...c,drafts:c.drafts.filter(d=>d.id!==id)})));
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

  const [suggestion,setSuggestion]=useState(null);
  function suggest(input,minutes,excluded=[]) {
    const pick=recommend(tasks,chat.drafts,settings,minutes,new Date(),excluded);
    setSuggestion(pick.id ? {...pick,minutes,excluded:[...excluded,pick.id]} : null);
    setChat(c=>({...c,text:'',messages:[...c.messages,{role:'user',content:input},{role:'assistant',content:pick.reply}]}));
  }
  function chooseSuggestion(another) {
    if (!suggestion) return;
    if (another) return suggest('다른 일 추천',suggestion.minutes,suggestion.excluded);
    setChat(c=>({...c,text:'',messages:[...c.messages,{role:'user',content:'이거 할래'},{role:'assistant',content:suggestion.step+'부터 해봐요.'}]}));
    setSuggestion(null);
  }
  const [stepProposal,setStepProposal]=useState(null);
  const [restChoice,setRestChoice]=useState(false);
  function localReply(input,reply,extra={}){
    setChat(c=>({...c,...extra,text:'',messages:[...c.messages,{role:'user',content:input},{role:'assistant',content:reply}]}));
  }
  function handleEase(input){
    const day=dateKey(), todayTasks=tasks.filter(t=>t.scheduledDate===day && t.status!=='completed');
    const named=tasks.filter(t=>input.includes(t.title)).sort((a,b)=>b.title.length-a.title.length)[0];
    const choice=restChoice;
    setRestChoice(false);
    if(/쉴까.*(?:더|할까)/.test(input)){setRestChoice(true);localReply(input,'어느 쪽이 더 편해요?');return true}
    if(/그냥\s*쉴래|^지금 쉬기$|^쉴래[.!]?$/.test(input)){localReply(input,restReply(tasks,day));return true}
    if(chat.triage?.offerPick && /^(응|네|그래|골라줘|골라 줘)[.!]?$/.test(input)){
      const task=todayTasks.find(t=>!t.fixed) || todayTasks[0];
      localReply(input,startReply(task),{triage:null});return true;
    }
    const normalize=text=>text.replace(/\s/g,'');
    if(/완료|체크|끝냈/.test(input) && !/전체|전부/.test(input)){
      const hits=(named?[named]:tasks).flatMap(task=>stepsOf(task).filter(s=>normalize(input).includes(normalize(s.text))).map(step=>({task,step})));
      if(hits.length===1){
        const {task,step}=hits[0];
        const done=!/해제|취소|풀어|안\s*했/.test(input);
        const result=transact(data=>changeWork(data,task.id,{id:step.id,done}));
        localReply(input,result.error || step.text+(done?' 단계를 완료했어요.':' 단계의 체크를 풀었어요.'));return true;
      }
    }
    if(/계획.*귀찮/.test(input)){
      const registered=progressOf(tasks,day).total>0;
      localReply(input,registered?'적어둔 일 중 지금 할 것 하나만 골라볼까요?':'오늘 할 일만 생각나는 대로 말해줘요. 순서는 제가 정리해 볼게요.',{triage:{offerPick:registered,waiting:true,titles:[]}});return true;
    }
    if(/하기\s*싫|어디부터|시작하기\s*어려/.test(input) || (choice && input==='5분만 해보기')){
      const task=named || todayTasks.find(t=>!t.fixed);
      localReply(input,task?.status==='completed'?'이미 마친 일이에요.':startReply(task));return true;
    }
    if(named && /(?:넣어|추가해)/.test(input)){
      const tail=input.split(named.title).at(-1).replace(/^\s*(?:에|체크리스트에|항목에)\s*/,'');
      const match=tail.match(/^(.+?)\s*(?:넣어|추가해)\s*(?:줘|주세요)?[.!]?$/);
      if(match){
        const lines=unusedSteps(named,match[1].split(/(?:이랑|랑|하고|,| 그리고 )/).map(t=>t.trim()));
        setStepProposal(lines.length?{id:named.id,lines}:null);
        localReply(input,lines.length?named.title+'에 넣을 단계를 확인해 주세요.':'이미 적어 둔 단계예요.');return true;
      }
    }
    return false;
  }
  async function send(event) {
    event.preventDefault();
    const input = chat.text.trim();
    if (!input || pending) return;
    if(handleEase(input))return;
    const windowRequest=input.match(/^지금\s*(\d+)\s*분(?:쯤|정도)?\s*(?:있|남|비|시간)/);
    if(windowRequest) return suggest(input,Number(windowRequest[1]));
    if(suggestion && /^(이거 할래|다른 일 추천)[.!]?$/.test(input))return chooseSuggestion(input.startsWith('다른'));
    setSuggestion(null);
    const history = [...chat.messages, { role: 'user', content: input }];
    setError('');
    if(isTodayReset(input)){
      const day=dateKey();setResetDay(day);agent.cancel();dayPlan.clear();
      setChat(c=>({...c,move:null,split:null,text:'',messages:[...history,{role:'assistant',
        content:'오늘 등록 일정 '+tasks.filter(t=>t.scheduledDate===day).length+'건과 오늘 초안을 비울까요? 적용 또는 취소라고 답해 주세요.'}]}));
      return;
    }
    if(resetDay && /^(?:적용|승인|확정|취소|괜찮아(?:요)?)(?:해\s*(?:줘|주세요))?[.!]?$/.test(input)){
      const accepted=!/^(취소|괜찮아)/.test(input);
      const saved=accepted && clearScheduleDay(resetDay);
      setChat(c=>({...c,text:'',drafts:saved?c.drafts.filter(d=>d.date!==resetDay):c.drafts,
        messages:[...history,{role:'assistant',content:!accepted?'초기화를 취소했어요.':saved?'오늘 일정을 비웠어요.':'기기에 저장하지 못했어요.'}]}));
      setResetDay(null);return;
    }
    setResetDay(null);
    if ((chat.move || chat.split) && /^(?:적용|승인|확정|취소|괜찮아(?:요)?)(?:해\s*(?:줘|주세요))?[.!]?$/.test(input)) {
      const finish=chat.split ? finishSplit : finishMove;
      finish(!/^(취소|괜찮아)/.test(input), input);
      return;
    }
    const triage = triageTurn(input, chat.triage, chat.drafts, tasks, dateKey());
    if (triage) {
      setChat(c=>({...c,triage:triage.state,text:'',drafts:updateDrafts(c.drafts,triage.changes),
        messages:[...history,{role:'assistant',content:triage.reply}]}));
      return;
    }
    const dayAction=dayPlan.local(input);
    if(dayAction)agent.cancel();
    let local=dayAction || agent.local(input);
    if (local instanceof Promise) { setPending(history); try { local=await local; } finally { setPending(null); } }
    if(local){
      setChat(c=>({...c,move:null,split:null,text:'',messages:[...history,{role:'assistant',content:local.reply}],
        drafts:local.changes?updateDrafts(c.drafts,local.changes):c.drafts}));
      return;
    }
    setPending(history);
    try {
      const today = dateKey();
      const context = plannerContext(date, today, tasks, settings, localStorage);
      if(dayPlan.review)context.dayPlan={cutoff:clock(dayPlan.review.request.cutoff),options:dayPlan.review.plan.options.length,noMorning:dayPlan.review.request.noMorning,noSplit:dayPlan.review.request.noSplit};
      if (chat.split) context.pendingSplit = {draftId:chat.split.source.id,dailyLimit:chat.split.dailyLimit,parts:chat.split.parts};
      if (chat.move) context.pendingMove = { taskId:chat.move.origin.id, date:chat.move.date, start:clock(chat.move.start) };
      if (greeting) context.greeting = [greeting.message, ...greeting.missions];
      const response = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-15), drafts: chat.drafts, today, context })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '메시지를 보내지 못했어요.');
      let actionResult=data.action ? dayPlan.run(data.action) || await agent.run(data.action) : null;
      const nextDrafts = reconcileDrafts(updateDrafts(chat.drafts, data.changes), tasks);
      let review = data.split
        ? previewSplit(nextDrafts.find(d=>d.id===data.split.draftId),tasks,settings,nextDrafts,data.split.dailyLimit)
        : data.move ? previewMove(data.move,tasks,settings,nextDrafts) : null;
      if(data.move && validMove(data.move,tasks)){
        const t=tasks.find(t=>t.id===data.move.taskId);
        if(t.fixed || t.status==='completed' || !review?.move || review.move.start!==Number(data.move.start.slice(0,2))*60+Number(data.move.start.slice(3))){
          actionResult=agent.run({kind:'edit',date:t.scheduledDate,id:t.id,patch:{scheduledDate:data.move.date,start:data.move.start}});
          review=null;
        }
      }
      const messages = [...history, { role: 'assistant', content: actionResult?.reply || review?.reply || data.reply }];
      setChat(current=>({ ...current, messages, move:review?.move || null, split:review?.split || null,
        drafts:current.drafts === chat.drafts ? nextDrafts : reconcileDrafts(updateDrafts(current.drafts,data.changes),tasks), text:'' }));
    } catch (err) {
      setChat(c=>({...c,messages:history,text:''}));
      setError(err instanceof TypeError || err instanceof SyntaxError
        ? '도우미에 연결하지 못했어요. 입력한 메시지로 다시 시도해 주세요.' : err.message);
    } finally {
      setPending(null);
    }
  }

  return {
    stepProposal, closeSteps:()=>setStepProposal(null),
    acceptSteps:add=>transact(data=>changeWork(data,stepProposal.id,{add})).error || '',
    restChoice,chooseRest:input=>handleEase(input),suggestion,chooseSuggestion,historyCount, showHistory, setShowHistory, dayPlan, agent, messages: pending || chat.messages, drafts: chat.drafts, text: pending ? '' : chat.text,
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
