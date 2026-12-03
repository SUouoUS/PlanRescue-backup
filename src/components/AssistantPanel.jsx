import {StepDraft} from './Checklist';
import DayPlanReview from './DayPlanReview';
import AgentReview from './AgentReview';
import React,{useLayoutEffect,useRef,useState} from 'react';
import { Sparkles, ShieldCheck } from 'lucide-react';
import { clock, duration } from '../utils/time';

export default function AssistantPanel({onAdd,chat}) {
const { messages, drafts, busy, text, setText, send, error } = chat;
const { historyCount, showHistory, setShowHistory } = chat;
const messageList = useRef(null);
const following = useRef(true);
const previous = useRef(messages);
const lastBottom = useRef(null);
const [unread,setUnread] = useState(false);
function jump() {
  const list = messageList.current;
  if (list) list.scrollTop = list.scrollHeight;
  following.current = true;
  setUnread(false);
}
function bubble(message, index) {
  return <p key={index} className={'chat-bubble ' + (message.role === 'user' ? 'from-user' : '')}>{message.content}</p>;
}
useLayoutEffect(() => {
  const list = messageList.current;
  if (!list) return;
  if (following.current && (lastBottom.current === null || list.scrollTop >= lastBottom.current - 4)) list.scrollTop = list.scrollHeight;
  else if (previous.current !== messages && messages.at(-1)?.role === 'assistant') setUnread(true);
  lastBottom.current = list.scrollHeight - list.clientHeight;
  previous.current = messages;
}, [messages]);
useLayoutEffect(() => {
  if (showHistory && messageList.current) {
    messageList.current.scrollTop = 0;
    following.current = false;
  }
}, [showHistory]);

function handleMessageKeyDown(event) {
  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
  event.preventDefault();
  if (!event.repeat) event.currentTarget.form.requestSubmit();
}

return <aside className="assistant"><div className="assistant-heading"><span className="spark-icon"><Sparkles size={19}/></span><h2>일정 도우미</h2><span className="mode-dot"/></div><p className="assistant-sub">계획이 달라져도, 다시 나답게.</p><div className="mode-label"><span/> Claude 일정 도우미 <small>변경은 승인 후 반영</small></div><DayPlanReview planner={chat.dayPlan} busy={busy}/>{(!chat.dayPlan.review || chat.agent.request) && <AgentReview agent={chat.agent} busy={busy} onEdit={id=>onAdd(drafts.find(d=>d.id===id))}/>}{historyCount > 0 && !showHistory && <button type="button" className="secondary wide" onClick={()=>setShowHistory(true)}>이전 대화 보기</button>}
<div className="chat-viewport"><div ref={messageList} className="chat-messages" role="log" aria-label="일정 대화" tabIndex={0} onScroll={event=>{
  const list=event.currentTarget;
  following.current=list.scrollHeight-list.clientHeight-list.scrollTop<4;
  if(following.current)setUnread(false);
}}><p className="chat-bubble">어떤 일을 계획하고 싶으세요? 계획을 적어 주시면 함께 정리해 볼게요.</p>{messages.slice(showHistory ? 0 : historyCount).map(bubble)}{chat.stepProposal && <StepDraft key={JSON.stringify(chat.stepProposal)} lines={chat.stepProposal.lines} onAdd={chat.acceptSteps} onClose={chat.closeSteps}/ >}{chat.restChoice && <div>{['지금 쉬기','5분만 해보기'].map(t=><button className="secondary" key={t} onClick={()=>chat.chooseRest(t)}>{t}</button>)}</div>}{chat.suggestion && <div><button className="secondary" onClick={()=>chat.chooseSuggestion(false)}>이거 할래</button> <button className="secondary" onClick={()=>chat.chooseSuggestion(true)}>다른 일 추천</button></div>}</div>
{unread && <button className="secondary chat-unread" onClick={jump}>새 답변 ↓</button>}</div><form className="chat-input" onSubmit={send}><label className="sr-only" htmlFor="chat-message">일정 도우미에게 메시지</label><textarea disabled={busy} id="chat-message" onKeyDown={handleMessageKeyDown} value={text} onChange={e=>setText(e.target.value)} placeholder="할 일이나 고민을 적어 주세요" rows={3}/><button className="primary" disabled={busy || !text.trim()}>{busy ? "생각 중…" : "보내기 ↑"}</button></form>{error && <p role="alert">{error}</p>}{chat.split && <section className="proposal-summary" aria-label="분할 배치안">
  <strong>{chat.split.source.title}</strong>
  <span>총 {duration(chat.split.source.duration)} · 하루 최대 {duration(chat.split.dailyLimit)}</span>
  {chat.split.parts.map(p=><span key={p.date+'-'+p.start}>{p.date} · {clock(p.start)}–{clock(p.start+p.minutes)} ({duration(p.minutes)})</span>)}
  {chat.split.source.description && <small>{chat.split.source.description}</small>}
  <button type="button" className="primary wide" disabled={busy} onClick={()=>chat.finishSplit(true,'분할안 적용')}>분할안 적용</button>
  <button type="button" className="secondary wide" disabled={busy} onClick={()=>chat.finishSplit(false,'분할안 취소')}>취소</button>
</section>}{chat.move && <section className="proposal-summary" aria-label="일정 이동안">
  <strong>{chat.move.origin.title}</strong>
  <span>기존 · {chat.move.origin.scheduledDate} {clock(chat.move.origin.startMinute)}–{clock(chat.move.origin.startMinute + chat.move.origin.durationMinutes)}</span>
  <span>변경 · {chat.move.date} {clock(chat.move.start)}–{clock(chat.move.start + chat.move.origin.durationMinutes)}</span>
  <button type="button" className="primary wide" disabled={busy} onClick={()=>chat.finishMove(true,'이동안 적용')}>이동안 적용</button>
  <button type="button" className="secondary wide" disabled={busy} onClick={()=>chat.finishMove(false,'이동안 취소')}>취소</button>
</section>}{drafts.map(draft=><div className="chat-draft" key={draft.id}><p>{[
  draft.date || '날짜 미정', draft.start && (draft.start + (draft.fixed ? ' 고정' : ' 희망')),
  draft.duration ? duration(draft.duration) : '소요시간 미정'
].filter(Boolean).join(' · ')}</p><button type="button" className="secondary wide" disabled={busy} onClick={()=>onAdd(draft)}>{draft.title} 검토하기</button>{!draft.fixed && draft.duration && draft.date && <button type="button" className="secondary wide" disabled={busy} onClick={()=>chat.startSplit(draft)}>나눠 배치하기</button>}<button type="button" className="delete-link" disabled={busy} aria-label={draft.title+' 초안 지우기'} onClick={()=>chat.removeDraft(draft.id)}>초안 지우기</button></div>)}<details className="assistant-help"><summary>도움말</summary><div className="how"><span className="mini-label">이렇게 도와드려요</span>{['겹치는 일정이 있는지 확인해요','마감 전 완료할 수 있는지 살펴봐요','휴식을 지키는 빈 시간을 찾아요'].map((s,i)=><div key={s}><span className="step">0{i+1}</span>{s}</div>)}</div><div className="assistant-foot"><ShieldCheck size={15}/><p>모든 변경은 승인 후 반영돼요.<br/><span>상담할 때 오늘과 선택일부터 7일간의 시간표·월간 메모, 선택일의 목표와 휴식 시간을 Claude가 참고해요.</span></p></div></details></aside>}
