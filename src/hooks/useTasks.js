import { applySplitPlan } from '../services/chatSplit';
import { applyReviewedMove } from '../services/chatMove';
import { dayBreaks, moveBlock } from '../services/moveBlock';
import {useState} from 'react';import {restore,persist} from '../services/storage';import {initialTasks} from '../data/initialTasks';import {validate} from '../services/planner';
export function useTasks(){const [data,setData]=useState(()=>restore(localStorage,initialTasks));const [error,setError]=useState('');function save(next){const saved=persist(localStorage,next);setError(saved?'':'저장 공간에 접근할 수 없어요. 변경은 이 화면에서만 유지돼요.');setData(next);return saved}return {...data,error,applySplit(plan,drafts){
  const result=applySplitPlan(data,plan,drafts);
  return result.error ? {error:result.error} : {saved:save(result.data)};
},applyMove(move,drafts){
  const result=applyReviewedMove(data,move,drafts);
  if(result.error)return {error:result.error};
  return {saved:save(result.data)};
},move(date,block,start){const result=moveBlock(data,date,block,start);if(result.error)return result.error;save(result.data);return ''},apply(task){const e=validate(task,data.tasks,{...data.settings,breaks:dayBreaks(data.settings,task.scheduledDate)});if(e.length)return e;save({...data,tasks:[...data.tasks,{...task,status:'confirmed'}]});return []},removeTask(id){save({...data,tasks:data.tasks.filter(t=>t.id!==id)})},updateStatus(id,status){if(!['scheduled','confirmed','completed'].includes(status))return;save({...data,tasks:data.tasks.map(t=>t.id===id?{...t,status}:t)})},settingsSave(settings){save({...data,settings:{...data.settings,...settings}})},clearDay(date){return save({...data,tasks:data.tasks.filter(t=>t.scheduledDate!==date)})},reset(){save({tasks:initialTasks(),settings:{start:540,end:1260,breaks:[{start:720,end:780},{start:1080,end:1110}]}})}}}
