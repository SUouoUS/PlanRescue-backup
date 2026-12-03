import { minuteNow } from './dayPlan.js';

const koreanHours=['열두','열한','열','아홉','여덟','일곱','여섯','다섯','네','세','두','한'];
const values=[12,11,10,9,8,7,6,5,4,3,2,1];
export function readCutoff(text,now,settings) {
  const numeric=text.replace(new RegExp('('+koreanHours.join('|')+')\\s*시'),(_,h)=>values[koreanHours.indexOf(h)]+'시');
  const match=numeric.match(/(?:(오전|오후|아침|저녁|밤|새벽)\s*)?(\d{1,2})\s*(?:시(?:\s*(?:(\d{1,2})\s*분|(반)))?|:(\d{2}))/);
  if(!match) return {};
  const [,period,h,m,half,colon]=match;
  let hour=Number(h);
  const minutes=Number(m || colon || (half?30:0));
  if(minutes>59 || hour>24 || hour===24 && minutes || period && (hour<1 || hour>12)) return {};
  if(period) hour=hour%12+(/오후|저녁|밤/.test(period)?12:0);
  else if(!colon && hour>0 && hour<12){
    const choices=[hour*60+minutes,(hour+12)*60+minutes].filter(t=>t>minuteNow(now));
    const working=choices.filter(t=>t>=settings.start && t<=settings.end);
    if(working.length===1) return {cutoff:working[0]};
    if(choices.length===1) return {cutoff:choices[0]};
    if(!choices.length) return {cutoff:(hour+12)*60+minutes};
    return {ambiguous:hour,minutes};
  }
  return {cutoff:hour*60+minutes};
}

const clean=s=>s.toLowerCase().replace(/\s+/g,'');
export function matchingJobs(text,tasks) {
  const query=clean(text);
  const scored=tasks.map(task=>{
    const tokens=task.title.split(/\s+/).filter(w=>w.length>=2);
    const score=query.includes(clean(task.title))?1000:tokens.filter(w=>query.includes(clean(w))).reduce((s,w)=>s+w.length,0);
    return {task,score};
  });
  const max=Math.max(0,...scored.map(t=>t.score));
  return max?scored.filter(t=>t.score===max).map(t=>t.task):tasks;
}

export function dayIntent(text,active=false) {
  if(/되돌리|되돌려/.test(text)) return {kind:'undoDay'};
  if(!/내일|어제/.test(text) && /나가야|까지\s*만|까지만|퇴근|종료\s*시각/.test(text) && /시|:\d{2}/.test(text))
    return {kind:'dayCutoff',cutoff:text};
  if(/남았|남음|남아/.test(text) && !/뭐|언제|얼마나|몇\s*분|뭔|무슨/.test(text))
    return {kind:'progress',title:text.split(/다음(?:엔|에는|에|은| 행동)/)[0],note:text.match(/다음(?:엔|에는|에|은| 행동)[:：]?\s*(.+?)(?:[.,]|\s+\d+\s*분|$)/)?.[1]?.trim(),minutes:text.match(/(\d+)\s*분/)?.[1]};
  if(!active) return null;
  const noMorning=/내일\s*(?:오전|아침).*(?:바[빠쁘]|안\s*돼|안\s*되|피해|비워)/.test(text);
  const noSplit=/한\s*번에|통째로|나누기\s*싫|나누지|나누고\s*싶지|쪼개지/.test(text);
  if(!noMorning && !noSplit && /(?:시간|그때|\\d\\s*시|자리).*(?:싫|안\\s*돼|안\\s*되|피해|빼)/.test(text)) return {kind:'rejectSlot',title:text};
  if(noMorning || noSplit) return {kind:'reviseDay',noMorning,noSplit,title:text};
  if(/두\s*번째|2\s*안|B\s*안/i.test(text)) return {kind:'chooseDay',choice:2};
  if(/첫\s*번째|1\s*안|A\s*안/i.test(text)) return {kind:'chooseDay',choice:1};
  if(/^(?:괜찮아|취소|그만)/.test(text)) return {kind:'cancelDay'};
  return null;
}
