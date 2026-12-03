import { clock,dateKey,minute,shiftDate } from '../utils/time.js';
import { gaps } from './replan.js';

export const normalizeTitle = s => s.replace(/\s+|수업/g,'').toLowerCase();
export function requestDate(text,selected,now=new Date()){
  return text.includes('내일')?shiftDate(dateKey(now),1):text.includes('오늘')?dateKey(now):selected;
}
export function spokenTime(text){
  const match=text.match(/(오전|오후|저녁|밤|아침)?\s*(\d{1,2})(?:시(?!간)(?:\s*(반|\d{1,2}\s*분))?|:(\d{2}))/);
  if(!match)return null;
  let h=Number(match[2]);const m=match[3]==='반'?30:parseInt(match[3]||match[4]||'0',10);
  if(match[1] && h<=12)h=h%12+(['오후','저녁','밤'].includes(match[1])?12:0);
  return h<24 && m<60 ? clock(h*60+m):null;
}
export function interpret(text,date){
  const when=spokenTime(text);
  if(/에서.+(?:까지|으로|로)\s*(?:이동|가야|갈래|가기|얼마나)/.test(text))return {kind:'travel',date,title:text,start:when};
  if(!/삭제|옮겨|완료해|추가해/.test(text) && /뭐.*남|남은.*(?:일|일정)|일정.*보여/.test(text))return {kind:'remaining',date};
  if(/비는|빈\s*시간|언제.*비어/.test(text)){
    const amount=text.match(/(\d+|한|두)\s*(시간|분)/);
    return {kind:'free',date,minutes:amount?(Number(amount[1])||({'한':1,'두':2}[amount[1]]))*(amount[2]==='시간'?60:1):1};
  }
  if(/에서|말고|하지\s*마|취소하지|아니라/.test(text))return null;
  const amount=text.match(/(\d+)\s*분/);
  if(amount && /더\s*걸|연장|늦어/.test(text))
    return {kind:/늦어/.test(text)?(/시작/.test(text)?'shift':'delay'):'extend',date,title:text.replace(/^(?:오늘|내일)?\s*\d+\s*분\s*늦어(?:요)?[.!]?$/,''),at:when,minutes:Number(amount[1])};
  if(/고정.*(?:풀|해제)/.test(text) && !/옮|바꿔|변경/.test(text))
    return {kind:'edit',date,title:text,at:when,patch:{fixed:false,...(/완료/.test(text)?{status:'completed'}:{})}};
  if(/(?:삭제|지워)\s*(?:해\s*)?(?:줘|주세요)?[.!]?$/.test(text) && !/초기화|전부|모두|다\s*지워/.test(text))return {kind:'delete',date,title:text,at:when};
  if(/완료(?:로)?\s*(?:처리)?해\s*(?:줘|주세요)[.!]?$/.test(text) && !/고정|바꾸|바꿔|이동|옮|하고/.test(text))return {kind:'edit',date,title:text,at:when,patch:{status:'completed'}};
  return null;
}
export function candidates(action,tasks){
  let list=tasks.filter(t=>t.scheduledDate===action.date);
  if(action.id)list=list.filter(t=>t.id===action.id);
  if(action.at)list=list.filter(t=>clock(t.startMinute)===action.at);
  if(action.title){
    const query=normalizeTitle(action.title);
    list=list.filter(t=>{const name=normalizeTitle(t.title);return name && (query.includes(name)||name.includes(query))});
  }
  return list;
}
export function answerQuery(action,tasks,settings,now=new Date()){
  const day=tasks.filter(t=>t.scheduledDate===action.date).sort((a,b)=>a.startMinute-b.startMinute);
  if(action.kind==='remaining'){
    const left=day.filter(t=>t.status!=='completed');
    return left.length ? left.map(t=>clock(t.startMinute)+' '+t.title).join(', ')+' 일정에 완료 표시가 없어요.' : '그날 남은 일정은 없어요.';
  }
  const from=action.date===dateKey(now)?now.getHours()*60+now.getMinutes():0;
  const slots=gaps(action.date,day,settings,from).filter(([a,b])=>b-a>=(action.minutes||1));
  return slots.length ? slots.map(([a,b])=>clock(a)+'–'+clock(b)).join(', ')+'에 시간이 비어요.' : '조건에 맞는 연속된 빈 시간이 없어요.';
}
export function editedTask(t,a){
  if(a.kind==='delete')return null;
  if(a.kind==='extend')return {...t,durationMinutes:t.durationMinutes+a.minutes};
  if(a.kind==='shift')return {...t,startMinute:t.startMinute+a.minutes};
  const p=a.patch||{}, next={...t};
  for(const k of ['title','scheduledDate','durationMinutes','status','fixed','deadlineAt','description','priority'])
    if(Object.hasOwn(p,k))next[k]=p[k];
  if(p.start!==undefined){
    if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p.start))throw Error('시작 시각을 확인해 주세요.');
    next.startMinute=minute(p.start);
  }
  if(typeof next.fixed!=='boolean' && p.fixed!==undefined || !['scheduled','confirmed','completed'].includes(next.status) ||
    !['normal','low','high'].includes(next.priority)|| !/^\d{4}-\d{2}-\d{2}$/.test(next.scheduledDate) ||
    dateKey(new Date(next.scheduledDate+'T12:00'))!==next.scheduledDate)throw Error('변경할 일정 조건을 확인해 주세요.');
  return next;
}
