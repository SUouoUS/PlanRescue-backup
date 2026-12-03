export const workId = task => task.groupId || task.splitFrom || task.id;
export const stepsOf = task => Array.isArray(task?.checklist) ? task.checklist : [];
const key = text => text.normalize('NFC').replace(/[\s.!?]+/gu,'').toLowerCase();

export function progressOf(tasks,day) {
  const groups = new Set(tasks.filter(t=>t.scheduledDate===day).map(workId));
  const unfinished = new Set(tasks.filter(t=>t.status!=='completed').map(workId));
  const total=groups.size, done=[...groups].filter(id=>!unfinished.has(id)).length;
  return {total,done,label:total ? '할 일 '+total+'개 중 '+done+'개 완료 · '+Math.round(100*done/total)+'%' : '오늘 등록된 할 일이 없어요'};
}

export function changeWork(data,id,operation) {
  const original=data.tasks.find(t=>t.id===id);
  if (!original) return {error:'일정을 찾지 못했어요.'};
  let steps=stepsOf(original);
  if (operation.status) {
    steps=steps.map(s=>({...s,done:operation.status==='completed'}));
  } else if(operation.add) {
    const seen=new Set(steps.map(s=>key(s.text)));
    const added=[];
    for(const raw of operation.add){
      const text=raw.trim().slice(0,160);
      if(!text || seen.has(key(text))) continue;
      seen.add(key(text));added.push({id:crypto.randomUUID(),text,done:false});
    }
    if(!added.length)return {error:'이미 있는 항목이거나 내용이 비어 있어요.'};
    steps=[...steps,...added];
  } else {
    if(!steps.some(s=>s.id===operation.id))return {error:'항목이 변경됐어요.'};
    if(operation.remove) steps=steps.filter(s=>s.id!==operation.id);
    else if(operation.text!==undefined){
      const text=operation.text.trim();
      if(!text || steps.some(s=>s.id!==operation.id && key(s.text)===key(text)))return {error:'비어 있거나 중복된 항목이에요.'};
      steps=steps.map(s=>s.id===operation.id?{...s,text}:s);
    } else steps=steps.map(s=>s.id===operation.id?{...s,done:operation.done}:s);
  }
  const complete=steps.length>0 && steps.every(s=>s.done);
  const tasks=data.tasks.map(t=>{
    if(workId(t)!==workId(original) || (operation.status && !steps.length && t.id!==id))return t;
    const status=operation.status || (complete?'completed':t.status==='completed' ? t.beforeCompletion || 'scheduled' : t.status);
    return {...t,checklist:steps,status,beforeCompletion:status==='completed' && t.status!=='completed'?t.status:t.beforeCompletion};
  });
  return {data:{...data,tasks}};
}

export function nextStep(task){
  return stepsOf(task).find(s=>!s.done)?.text || task.nextAction || '';
}

export function restReply(tasks,day){
  const {total,done}=progressOf(tasks,day);
  return '좋아요. '+(done?'오늘은 '+total+'개 중 '+done+'개를 마쳤어요. ':'')+'편하게 쉬어요.';
}

export function startReply(task){
  if(!task)return '5분만 써서 생각나는 일 하나를 적어볼까요?';
  const step=nextStep(task);
  if(/녹화/.test(step))return (stepsOf(task).some(s=>s.done && /시연.*순서/.test(s.text))?'시연 순서는 정했어요. ':'')+'첫 장면만 5분 동안 녹화해 볼까요?';
  return (step || task.title+'에 필요한 자료 열기')+'부터 5분만 해볼까요?';
}

export function unusedSteps(task,lines){
  const seen=new Set(stepsOf(task).map(s=>key(s.text)));
  return lines.filter(line=>{const k=key(line);if(!k || seen.has(k))return false;seen.add(k);return true});
}
