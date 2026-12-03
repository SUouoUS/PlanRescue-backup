"""Run against a production build in a disposable browser. Pass --demo for the presentation."""
import functools
import os
import re
import shutil
import subprocess
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

DIST = Path(__file__).resolve().parents[1] / "dist"
FIXTURE = """
const RealDate=Date;
window.Date=class extends RealDate {
  constructor(...args){super(...(args.length?args:[2026,11,3,15,0]))}
  static now(){return new RealDate(2026,11,3,15).getTime()}
};
const day='2026-12-03', tomorrow='2026-12-04', key='planrescue.v1';
const task=(id,title,startMinute,durationMinutes,extra={})=>({
  id,title,startMinute,durationMinutes,scheduledDate:day,status:'confirmed',
  color:'green',priority:'normal',fixed:false,...extra
});
const sample={
  settings:{start:540,end:1200,breaks:[]},
  tasks:[
    task('review','발표 검토',900,50,{deadlineAt:day+'T17:00',priority:'high'}),
    task('class','고정 수업',960,40,{fixed:true}),
    task('research','자료 조사',1030,40,{deadlineAt:tomorrow+'T18:00',splittable:true}),
    ...[[540,60],[660,180],[900,300]].map(([s,n],i)=>task('busy'+i,'예약',s,n,{scheduledDate:tomorrow,fixed:true}))
  ]
};
if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(sample));
let calls=0;
window.fetch=async(url,init)=>{
  if(url!='/api/chat') throw Error('Unexpected network request');
  calls++;
  const input=JSON.parse(init.body).messages.at(-1).content;
  const action=input==='오후 다섯 시에 문 닫을 거야'?{kind:'dayCutoff',cutoff:'오후 다섯 시',date:day}:null;
  return {ok:true,json:async()=>({reply:'발표용 모의 응답이에요.',changes:[],action})};
};
"""
CHECKS = """
window.addEventListener('load',async()=>{
  const wait=()=>new Promise(r=>setTimeout(r,80));
  const q=s=>document.querySelector(s);
  const btn=name=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===name);
  const ok=(condition,label)=>{if(!condition)throw Error(label)};
  const state=()=>JSON.parse(localStorage.getItem(key));
  const send=async text=>{
    const input=q('#chat-message');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,text);
    input.dispatchEvent(new Event('input',{bubbles:true}));await wait();
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await wait();
  };
  const card=()=>q('[aria-label="남은 하루 재계획"]');
  try{
    await wait();btn('Day').click();await wait();
    if(!sessionStorage.phase){
      await send('오늘 5시에는 나가야 해');
      ok(card()?.innerText.includes('10분이 부족') && card().innerText.includes('여유 30분'),'capacity');
      ok(card().innerText.includes('여유 0분') && q('.proposal-block'),'preview');
      ok(!state().settings.endByDate,'before approval');
      await send('두 번째 안으로');ok(btn('B안 선택됨'),'choose option');
      await send('조사는 한 번에 하고 싶고 내일 오전도 바빠');
      ok(card().innerText.includes('14:00–14:40') && !btn('B안 미리보기'),'revised option');
      ok(calls===0,'local arithmetic');
      btn('선택한 안 승인').click();await wait();
      ok(state().tasks.find(t=>t.id==='research').scheduledDate===tomorrow,'saved');
      sessionStorage.phase='undo';location.reload();return;
    }
    if(sessionStorage.phase==='undo'){
      ok(state().settings.endByDate[day]===1020,'persisted cutoff');
      btn('방금 변경 되돌리기').click();await wait();
      ok(state().tasks.find(t=>t.id==='research').startMinute===1030 && !state().settings.dayPlanUndo,'undo');
      await send('오후 다섯 시에 문 닫을 거야');
      ok(calls===1 && card().innerText.includes('10분이 부족'),'mock Claude action');
      localStorage.setItem(key,JSON.stringify({settings:sample.settings,tasks:[task('a','검토',900,60),task('b','조사',960,60)]}));
      sessionStorage.phase='rest';location.reload();return;
    }
    if(sessionStorage.phase==='rest'){
      ok(btn('휴식안 보기'),'rest prompt');btn('그대로 진행').click();await wait();
      sessionStorage.phase='dismissed';location.reload();return;
    }
    if(sessionStorage.phase==='dismissed'){
      ok(!btn('휴식안 보기'),'rest dismissal persisted');
      localStorage.setItem(key,JSON.stringify({settings:sample.settings,tasks:[
        task('part','문서 검토',1080,70,{deadlineAt:day+'T17:00'}),
        task('class','수업',910,100,{fixed:true})
      ]}));
      sessionStorage.phase='partial';location.reload();return;
    }
    await send('자료는 다 찾았고 검토만 20분 남았어');
    btn('문서 검토 · 20분 남음 기록').click();await wait();
    await send('오늘은 다섯 시까지만 할래');
    ok(card().innerText.includes('16:50–17:00'),'partial preview');
    if(btn('그대로 진행')){btn('그대로 진행').click();await wait()}
    btn('선택한 안 승인').click();await wait();
    const parts=state().tasks.filter(t=>t.groupId==='part');
    ok(parts.length===2 && parts.every(t=>t.durationMinutes===10),'split into two tens');
    btn('방금 변경 되돌리기').click();await wait();
    const original=state().tasks.find(t=>t.id==='part');
    ok(original.remainingMinutes===20 && original.durationMinutes===70 && state().tasks.length===2,'undo retains progress');
    document.body.dataset.result='PASS';
  }catch(error){document.body.dataset.result='FAIL '+error.message;}
});
"""


def main():
    demo = "--demo" in sys.argv
    executable = next((p for p in (
        shutil.which("msedge"), shutil.which("chromium"), shutil.which("google-chrome"),
        Path(os.environ.get("PROGRAMFILES(X86)", "")) / "Microsoft/Edge/Application/msedge.exe"
    ) if p and Path(p).is_file()), None)
    if not executable or not (DIST / "index.html").exists():
        sys.exit("Build dist and install Edge or Chromium first.")
    script = FIXTURE + ("" if demo else CHECKS)

    class Handler(SimpleHTTPRequestHandler):
        def do_GET(self):
            if self.path != "/":
                return super().do_GET()
            html = (DIST / "index.html").read_text(encoding="utf-8")
            body = html.replace("</head>", "<script>" + script + "</script></head>").encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(body)

    class BrowserServer(ThreadingHTTPServer):
        def __exit__(self, *args):
            self.shutdown()
            super().__exit__(*args)

    with BrowserServer(("127.0.0.1", 0), functools.partial(Handler, directory=DIST)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with TemporaryDirectory(ignore_cleanup_errors=True) as profile:
            url = f"http://127.0.0.1:{server.server_port}/"
            args = [str(executable), "--user-data-dir=" + profile, "--no-first-run",
                    "--disable-background-networking", "--window-size=1440,900",
                    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]
            if demo:
                subprocess.run([*args, "--app=" + url], check=True)
                return
            run = subprocess.run([*args, "--headless", "--disable-gpu", "--dump-dom",
                                  "--virtual-time-budget=12000", url], capture_output=True, timeout=55)
            result = re.search(rb'<body[^>]*data-result="([^"]+)"', run.stdout)
            if not result or result[1] != b"PASS":
                sys.exit(result[1].decode() if result else "Browser did not finish")
            print("PASS: plan A/B, follow-up, approval, reload, undo, mock Claude, rest dismissal and partial-work undo")


if __name__ == "__main__":
    main()
