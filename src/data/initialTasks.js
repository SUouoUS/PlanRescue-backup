import {dateKey} from '../utils/time.js';
export const initialTasks=()=>[
{id:'demo1',title:'지능시스템 수업',description:'AI 에이전트 프로젝트 아이디어 정리',startMinute:540,durationMinutes:90,fixed:true,priority:'normal',status:'scheduled',color:'lavender'},
{id:'demo2',title:'에이전트 프로젝트 자료 조사',description:'중요한 문제와 사용자 요구사항부터 살펴보기',startMinute:660,durationMinutes:60,fixed:false,priority:'high',status:'scheduled',color:'green'},
{id:'demo3',title:'프로젝트 팀 회의',description:'역할과 다음 단계를 함께 정해요.',startMinute:840,durationMinutes:60,fixed:true,priority:'normal',status:'scheduled',color:'blue'},
{id:'demo4',title:'발표 자료 초안 만들기',description:'오늘은 목차와 핵심 메시지에 집중해요.',startMinute:960,durationMinutes:90,fixed:false,priority:'high',status:'scheduled',color:'peach'}
].map(t=>({...t,scheduledDate:dateKey(),deadlineAt:null}));
