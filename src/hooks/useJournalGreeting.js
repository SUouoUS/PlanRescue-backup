import { dailyBrief } from '../services/dailyGuide.js';
import { KEY } from '../services/storage.js';
import { useEffect, useRef, useState } from 'react';
import { dateKey } from '../utils/time.js';
import { greetingPeriod, makeGreeting } from '../services/journalGreeting.js';

const storageKey = 'planrescue.greeting.v1';

export default function useJournalGreeting(tasks,settings) {
  const [greeting, setGreeting] = useState(null);
  const [brief,setBrief]=useState(null);
  const firstDay=useRef(null);
  const seen = useRef({});
  useEffect(() => {
    function check() {
      if (document.visibilityState !== 'visible') return;
      const now = new Date();
      const day=dateKey(now);
      if(firstDay.current!==day){
        firstDay.current=day;
        setBrief(null);
        try {
          if(localStorage.getItem(KEY) && localStorage.getItem('planrescue.brief.day')!==day){
            const message=dailyBrief(tasks,settings,now);
            if(message){
              localStorage.setItem('planrescue.brief.day',day);
              setBrief({message,missions:[],brief:true});
            }
          }
        } catch { /* Storage may be unavailable. */ }
      }
      const slot = dateKey(now) + '/' + greetingPeriod(now);
      setGreeting(current => current?.seen.slot === slot ? current : null);
      try {
        seen.current = JSON.parse(localStorage.getItem(storageKey)) || seen.current;
      } catch { /* Keep the in-memory delivery record. */ }
      const next = makeGreeting(now, tasks, seen.current);
      if (!next) return;
      seen.current = next.seen;
      try { localStorage.setItem(storageKey, JSON.stringify(next.seen)); } catch { /* This tab still deduplicates. */ }
      setGreeting(next);
    }
    check();
    const timer = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [tasks,settings]);
  return [brief || greeting, () => {setBrief(null);setGreeting(null)}];
}
