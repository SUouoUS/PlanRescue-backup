import {commitChanges} from '../services/replan';
import { applySplitPlan } from '../services/chatSplit';
import { applyReviewedMove } from '../services/chatMove';
import { dayBreaks, moveBlock } from '../services/moveBlock';
import {useEffect,useState} from 'react';import {KEY,restore,persist} from '../services/storage';import {initialTasks} from '../data/initialTasks';import {validate} from '../services/planner';
export function useTasks(){const [data,setData]=useState(()=>restore(localStorage,initialTasks));const [error,setError]=useState('');useEffect(()=>{function reload(e){if(e.key===KEY && e.newValue)setData(restore(localStorage,initialTasks))}window.addEventListener('storage',reload);return ()=>window.removeEventListener('storage',reload)},[]);function save(next){const saved=persist(localStorage,next);setError(saved?'':'저장 공간에 접근할 수 없어 변경하지 못했어요.');if(saved)setData(next);return saved}function transact(build){
  try {
    const latest=localStorage.getItem(KEY) ? restore(localStorage,()=>{throw Error('read')}) : data;
    const result=build(latest);
    if(result.error){setData(latest);return {error:result.error}}
    if(!persist(localStorage,result.data))return {error:'기기에 저장하지 못했어요. 다시 시도해 주세요.'};
    setData(result.data);setError('');return {saved:true};
  }catch{return {error:'저장된 시간표를 읽지 못했어요.'}}
}
function commit(changes,extension=false){return transact(latest=>commitChanges(latest,changes,extension)).error || ''}
return {...data,error,commit,transact,
applySplit:(plan,drafts)=>transact(latest=>applySplitPlan(latest,plan,drafts)),
applyMove:(move,drafts)=>transact(latest=>applyReviewedMove(latest,move,drafts)),
move(date,block,start){const result=moveBlock(data,date,block,start);if(result.error)return result.error;return save(result.data)?'':'기기에 저장하지 못했어요.'},apply(task){const e=validate(task,data.tasks,{...data.settings,breaks:dayBreaks(data.settings,task.scheduledDate)});if(e.length)return e;const err=commit([{before:null,after:{...task,status:'confirmed'}}]);return err?[err]:[]},removeTask(id){return save({...data,tasks:data.tasks.filter(t=>t.id!==id)})},updateStatus(id,status){if(!['scheduled','confirmed','completed'].includes(status))return;return save({...data,tasks:data.tasks.map(t=>t.id===id?{...t,status}:t)})},settingsSave(settings){return save({...data,settings:{...data.settings,...settings}})},clearDay(date){return save({...data,tasks:data.tasks.filter(t=>t.scheduledDate!==date)})},reset(){save({tasks:initialTasks(),settings:{start:540,end:1260,breaks:[{start:720,end:780},{start:1080,end:1110}]}})}}}
