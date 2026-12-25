/** Three weeks of the middle path by a learner who forgets (stage 111): which reviews come on which day. Args: seed, levels a day, and "q" for one line of totals. ENDLESS=1: 25 endless rounds a day over learned commands it has rounds for (stage 135; EFF=0.5 is how much a round refreshes memory, a guess), WEAK=1 asks missed ones 3x. */
// @ts-nocheck
import { LEVELS, levelById } from '../src/levels';
import { emptySave } from '../src/core/storage';
import * as ST from '../src/core/storage';
import { saveFinishedPlay, firstUnfinished, isUnlocked } from '../src/core/progress';
import { reviewQueue, reviewMode, applyReview } from '../src/core/review';
import { daysAway, settledIn } from '../src/core/comeback';
import { splitCommands } from '../src/core/commands';
import { parOf, starsFor } from '../src/core/scoring';
import { rng } from '../src/levels/kata';
import { FRESH } from '../src/levels/fresh';
const all=(id:string):any=>levelById(id)??(FRESH as any[]).find((l:any)=>l.id===id);
const seed=Number(process.argv[2]??1), perDay=Number(process.argv[3]??7), verbose=!process.argv[4];
const r=rng(seed);
const played=[0,1,2,3,5,6,7,8,9,13,14,15,16,17,19,20,21].map(d=>d);
const date=(d:number,m:number)=>new Date(Date.UTC(2027,0,4+d,11,m));
let save:any=(ST as any).emptySave();
// Chapters 0 to 7 are finished in the eight days before.
const mem=new Map<string,{know:number,S:number,last:number}>();
const lastE=new Map<string,number>(); const elsewhere:Record<string,string>={};
const P=(c:string,day:number)=>{if(process.env.GOOD)return Number(process.env.GOOD);const m=mem.get(c);if(!m)return .5;const e=lastE.has(c)?EFF*Math.exp(-(day-lastE.get(c)!)/m.S):0;return m.know*(.4+.6*Math.max(Math.exp(-(day-m.last)/m.S),e));};
const EFF=Number(process.env.EFF??.5), ENDLESS=!!process.env.ENDLESS, WEAK=process.env.WEAK==='1';
const {drillOf}=await import('../src/core/endlessData'); const RV=await import('../src/core/review');
function endlessDay(day:number){ if(!ENDLESS)return; const learned=[...new Set(LEVELS.filter((l:any)=>save.best[l.id]).flatMap((l:any)=>l.newCommands.flatMap((c:any)=>c.keys.split(' '))))] as string[];
  const pool=learned.filter(c=>{const d=drillOf([c]);return d.moves.length+d.edits.length>0;}); if(!pool.length)return;
  const weak=WEAK&&RV.missedLately?RV.missedLately(save,levelById as any,iso(day)):new Map();
  const w=pool.map(c=>weak.has(c)?3:1); const sum=w.reduce((a,b)=>a+b,0);
  for(let k=0;k<25;k++){let x=r()*sum,i=0;for(;i<pool.length-1;i++){x-=w[i];if(x<0)break;} const c=pool[i]; lastE.set(c,day); elsewhere[c]=iso(day);} }
let n=0; const seen:Record<string,number>={};
function play(level:any,day:number,min:number,mode:any,hintOk=true){
  const units=splitCommands(level.recommended.keys); const teach=new Set(level.newCommands.flatMap((c:any)=>c.keys.split(' ')));
  let keys:string[]=[]; let hints=0; const missed=new Set<string>();
  for(const u of units){ const parts=[...new Set(u.parts)]; let ok=true;
    for(const c of parts){ if(missed.has(c)){ok=false;continue;}
      const basic='hjkliu'.includes(c)||c==='<Esc>'; const p=basic?1:teach.has(c)?.93:P(c,day);
      const good=r()<p; const m=mem.get(c)??{know:.6,S:1.5,last:day};
      const rec=Math.exp(-(day-m.last)/m.S);
      if(good){m.know+=(1-m.know)*.15;if(day>m.last)m.S*=1+.15+2*(1-rec);}else{m.S=Math.max(.5,m.S*.7);m.know+=(1-m.know)*.05;missed.add(c);ok=false;}
      m.last=day;mem.set(c,m);}
    const k=level.recommended.keys.slice(u.from,units[units.indexOf(u)+1]?.from??level.recommended.keys.length); // With the text typed after it.
    if(ok)keys.push(...k); else if(r()<.12){hints=2;keys.push(...k);} else keys.push(...Array(k.length+3).fill('l')); }
  const total=keys.length; const rec:any={levelId:level.id,levelVersion:level.version,startedAt:date(day,min).toISOString(),keys:keys.map((key,i)=>({key,t:i*300})),totalKeys:total,stars:starsFor(true,total,parOf(level),hints),completed:true,hintsUsed:hints,...(mode?{mode}:{})};
  const s=saveFinishedPlay(save,level,rec).save; save=mode?applyReview(s,rec,date(day,min),all):s; return rec;}
const open=()=>LEVELS.filter((_,i)=>isUnlocked(LEVELS as any,i,save));
const iso=(d:number)=>date(d,0).toISOString().slice(0,10);
let i0=0; for(let d=-8;d<0;d++){for(let k=0;k<6&&i0<41;k++)play(LEVELS[i0++],d,k,undefined);
  for(const it of reviewQueue(save,open() as any,levelById as any,iso(d)))play(all(it.levelId),d,40+(n++%20),reviewMode(it));}
if(process.env.DUMP){(await import('node:fs')).writeFileSync('/root/w/start-save.json',JSON.stringify(save));process.exit(0);}
/** AFTER=60: the path is walked to its end without a break, then this many days of reviews and one real task a day (stage 121). */
if(process.env.AFTER){ const N=Number(process.env.AFTER), {TASKS}=await import('../src/levels'); const {tasksToDo}=await import('../src/core/tasks').catch(()=>({tasksToDo:null})) as any;
  let d=0,lead=-1; const rows:any[]=[]; const skip=Number(process.env.EVERY??1);
  const Q=(max?:number)=>reviewQueue(save,open() as any,levelById as any,iso(d),null,max,elsewhere);
  const recall=()=>{const l=[...new Set(LEVELS.flatMap((l:any)=>l.newCommands.flatMap((c:any)=>c.keys.split(' '))))] as string[]; const p=l.map(c=>P(c,d)); return p.reduce((a,b)=>a+b,0)/p.length;};
  for(;;d++){ const over=LEVELS.every((l:any)=>save.best[l.id]); if(over&&lead<0)lead=d; if(over&&d>=lead+N)break;
    endlessDay(d-1); const back=Q(999).length, kinds:any={}; let m=0; if(over&&(d-lead)%skip)continue;
    const q=Q(); for(const it of q){play(all(it.levelId),d,m++,reviewMode(it)); kinds[it.reason.kind]=(kinds[it.reason.kind]??0)+1;}
    if(!over)for(let k=0;k<perDay;k++){const i=firstUnfinished(LEVELS as any,save);if(save.best[LEVELS[i].id])break;play(LEVELS[i],d,20+k,undefined);}
    else{const t=(TASKS as any[]).find(l=>!save.best[l.id]); if(t)play(t,d,30,{kind:'task'}); rows.push({day:d-lead+1,waiting:back,did:q.length,kinds,task:t?.id??'-',recall:+recall().toFixed(2)});}}
  if(verbose)for(const x of rows)console.log(x.day,'waiting',x.waiting,'did',x.did,JSON.stringify(x.kinds),x.task,'recall',x.recall);
  const w=(a:number,b:number)=>{const y=rows.filter(x=>x.day>a&&x.day<=b);return [y.reduce((n,x)=>n+x.did,0),+(y.reduce((n,x)=>n+x.waiting,0)/Math.max(1,y.length)).toFixed(1),y.at(-1)?.recall];};
  {const l=[...new Set(LEVELS.flatMap((l:any)=>l.newCommands.flatMap((c:any)=>c.keys.split(' '))))] as string[]; const isD=(c:string)=>{const x=drillOf([c]);return x.moves.length+x.edits.length>0;};
   const av=(a:string[])=>+(a.map(c=>P(c,d)).reduce((x,y)=>x+y,0)/a.length).toFixed(3); const low=(a:string[])=>a.filter(c=>P(c,d)<.5).length;
   const reviewsD=rows.reduce((n,x)=>n+x.did,0);
   console.log('END drillable',av(l.filter(isD)),'low',low(l.filter(isD)),'other',av(l.filter(c=>!isD(c))),'low',low(l.filter(c=>!isD(c))),'reviews',reviewsD);}
  console.log(JSON.stringify({pathDays:lead,'d1-10 [did,waiting,recall]':w(0,10),'d11-30':w(10,30),'d31-60':w(30,60),'d61-120':w(60,120)})); process.exit(0);}
let tot=0; const cnt:Record<string,number>={},cmds:Record<string,number>={}; const x3=(x:any)=>x.stars===3;
for(const d of played){ const away=daysAway(save,iso(d)); const nextL=LEVELS[firstUnfinished(LEVELS as any,save)];
  const back=away!==null&&away>=5?{daysAway:away,next:nextL}:null;
  const bl=reviewQueue(save,open() as any,levelById as any,iso(d),back as any,999,elsewhere);
  endlessDay(d-1);const q=reviewQueue(save,open() as any,levelById as any,iso(d),back as any,undefined,elsewhere);
  if(verbose)console.log(`\nDAY ${d+1} away ${away} backlog ${bl.length}: ${bl.map(x=>x.command+'/'+x.reason.kind[0]+((x.reason as any).daysSince??'')).join(' ')}`);
  let m=0; for(const it of q){const l=all(it.levelId); if(!l){console.log('NO LEVEL',it.levelId);continue;} const x=play(l,d,m++,reviewMode(it)); tot++; cnt[it.reason.kind]=(cnt[it.reason.kind]??0)+1; if(it.blind)cnt.blind=(cnt.blind??0)+1; if(it.levelId.endsWith('~2'))cnt.fresh=(cnt.fresh??0)+1; if(x3(x))cnt.good=(cnt.good??0)+1; cmds[it.command]=(cmds[it.command]??0)+1; seen[it.levelId]=(seen[it.levelId]??0)+1; if(verbose)console.log('  review',it.command,it.reason.kind,(it.reason as any).box??'',it.levelId,it.blind?'blind':'',x.stars+'★');}
  const did:string[]=[]; for(let k=0;k<perDay;k++){const i=firstUnfinished(LEVELS as any,save);if(save.best[LEVELS[i].id])break;const x=play(LEVELS[i],d,20+k,undefined);did.push(LEVELS[i].id+(LEVELS[i].stop?'(stop)':'')+x.stars+(x.hintsUsed?'h':''));}
  if(verbose)console.log('  path',did.join(' '));
  // queue right after the path play the same day?
  const after=reviewQueue(save,open() as any,levelById as any,iso(d),null);
  if(verbose&&after.length)console.log('  same day after:',after.map(x=>x.command+'/'+x.reason.kind+'@'+x.levelId).join(' '));
}
const learned=[...new Set(open().flatMap((l:any)=>l.newCommands.flatMap((c:any)=>c.keys.split(' '))))] as string[];
const ps=learned.map(c=>P(c,22)); const lateMax=Math.max(...reviewQueue(save,open() as any,levelById as any,iso(22),null,999).map(x=>(x.reason as any).daysSince??0));
console.log(JSON.stringify({recall:+(ps.reduce((a,b)=>a+b,0)/ps.length).toFixed(3),low:ps.filter(x=>x<.35).length,distinct:Object.keys(cmds).length,most:Math.max(...Object.values(cmds)),backlog:reviewQueue(save,open() as any,levelById as any,iso(22),null,999).length,lateMax,...cnt}));
