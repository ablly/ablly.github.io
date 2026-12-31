(()=>{
'use strict';
const $=(q,root=document)=>root.querySelector(q);
const $$=(q,root=document)=>Array.from(root.querySelectorAll(q));
const html=document.documentElement;

const colorPreference=matchMedia('(prefers-color-scheme:dark)');
const other=$('#other');
/* Follow only the public repositories already assigned to project entries. */
function recentPushes(payload, names, now = Date.now()){
 const allowed=new Set(names.map(s=>s.toLowerCase()));
 const dates=new Map();
 if(!Array.isArray(payload))return dates;
 for(const r of payload){
  if(!r || r.private!==false||r.fork||typeof r.full_name!=='string'||!r.pushed_at)continue;
  const slug=r.full_name.toLowerCase(),repo=slug.slice(6);
  if(!slug.startsWith('ablly/')||!allowed.has(repo))continue;
  const utc=Date.parse(r.pushed_at);
  if(!Number.isFinite(utc)||utc>now||utc<0)continue;
  const day=new Date(utc+8*3600000).toISOString().slice(0,10);
  if((dates.get(repo)||'')<day)dates.set(repo,day);
 }
 return dates;
}
function dateFor(row,dates){
 return (row.dataset.repos||'').toLowerCase().split(',').reduce((d,r)=>dates.get(r)>d?dates.get(r):d,row.dataset.date);
}
function syncTimeline(root,dates){
 const tray=root.querySelector('.timeline');
 const entries=Array.from(tray.children);
 const lang=root.dataset.locale;
 let changed=false;
 for(const row of entries){
  const day=dateFor(row,dates);
  if(day<=row.dataset.date)continue;
  const formatted=new Intl.DateTimeFormat(lang,{year:'numeric',month:lang==='en'?'short':'numeric',day:'numeric',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'));
  row.querySelector('.event-date').textContent=lang==='en'?'GitHub push · '+formatted:formatted+'推送至 GitHub';
  row.dataset.date=day;
  changed=true;
 }
 if(!changed)return;
 const sorted=entries.slice().sort((a,b)=>b.dataset.date.localeCompare(a.dataset.date));
 for(const [n,row] of sorted.entries()){
  if(tray.children[n]!==row)tray.insertBefore(row,tray.children[n]);
 }
}

let main=$('main'),filter='all',expanded=new Set(),skillOpen=false;
let manual=html.hasAttribute('data-theme');
let framed=0;
let resizeObserver;
const rows=()=>$$('.item',main);
function theme(dark){
 html.dataset.theme=dark?'dark':'light';
 $('.mode',main).setAttribute('aria-pressed',String(dark));
 redraw();
}
function syncLang(){
 html.lang=main.dataset.locale;
 document.title=main.dataset.title;
 $('meta[name="description"]').content=main.dataset.description;
 const href=$('link[hreflang="'+html.lang+'"]').href;
 $('link[rel=canonical]').href=href;
 if(/^https?:$/.test(location.protocol)&&/^\/(zh\/)?(index\.html)?$/.test(location.pathname)){
  const target=html.lang==='en'?'/':'/zh/';
  if(location.pathname!==target)try{history.replaceState(null,'',target+location.search+location.hash)}catch{}
 }
}
function switchLang(lang){
 if(lang===main.dataset.locale)return;
 const old=main, replacement=other.content.firstElementChild;
 const anchor=rows().find(r=>!r.hidden&&r.getBoundingClientRect().bottom>120);
 const before=anchor?.getBoundingClientRect().top,stay=$('.history',main).getBoundingClientRect().top<105;
 resizeObserver?.disconnect();
 main=replacement;old.replaceWith(main);other.content.append(old);
 syncLang();mount();
 if(location.hash==='#about'&&matchMedia('(max-width:850px)').matches&&!anchor)jump('about',true);
 else if(stay&&anchor)scrollBy(0,$('[data-id="'+anchor.dataset.id+'"]').getBoundingClientRect().top-before);
 $('button[data-lang]',main)?.focus({preventScroll:true});
}
function expand(row,open){
 const button=$('.expand',row);
 if(!button)return;
 row.classList.toggle('open',open);
 button.setAttribute('aria-expanded',String(open));
 const body=$('.detail',row);
 body.toggleAttribute('inert',!open);
 body.setAttribute('aria-hidden',String(!open));
 if(open)expanded.add(row.dataset.id);else expanded.delete(row.dataset.id);
}
function select(value){
 filter=value;
 const filtered=value!=='all';
 const holder=$('.timeline',main);
 holder.classList.toggle('single',filtered);
 $$('.filters button',main).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===value)));
 const items=rows();
 for(const row of items)row.hidden=filtered&&row.dataset.type!==value;
 const extra=$('.background',main);
 extra.hidden=!items.some(el=>!el.hidden&&!el.dataset.date);
 holder.hidden=!items.some(el=>!el.hidden&&el.dataset.date);
 $('.backgroundTitle',extra).hidden=filtered;
 extra.classList.toggle('compact',filtered);
 extra.classList.toggle('standalone',holder.hidden);
 const amount=items.filter(e=>!e.hidden).length;
 $('.count',main).textContent=html.lang==='en'?amount+(amount===1?' entry':' entries'):'共 '+amount+' 条经历';
 schedule();
}
function schedule(){
 if(!framed)framed=requestAnimationFrame(()=>{framed=0;redraw()});
}
const clock=new Intl.DateTimeFormat('en-GB',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Shanghai'});
function tick(){if(!document.hidden)$('time',main).textContent=clock.format(new Date())}
setInterval(tick,1000);
function setFragment(key){
 if(location.protocol==='file:')return;
 try{history.replaceState(null,'',location.pathname+location.search+(key?'#'+key:''))}catch{}
}
function jump(key,now=false){
 const movement=now||matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth';
 if(!now)setFragment(key);
 let target;
 if(key==='selected'){select('projects');target=$('.history',main)}
 else if(key==='progress'||key==='index'){select('all');target=$('.history',main)}
 else if(key==='about'){target=$(matchMedia('(max-width:850px)').matches?'.identity':'.archive',main)}
 else if(key.startsWith('entry-')){
   const row=rows().find(r=>'entry-'+r.dataset.id===key);
   if(!row)return;
   select(row.dataset.type);
   for(const el of rows())if(el!==row&&el.dataset.type===row.dataset.type)expand(el,false);
   expand(row,true);target=row;
   $('.expand',row)?.focus({preventScroll:true});
 }else{
  select(key);target=$('.history',main);
 }
 target.scrollIntoView({block:'start',behavior:movement});
}
function redraw(){
 const left=$('.identity',main);
 left.style.setProperty('--sticky',Math.min(parseFloat(getComputedStyle(html).getPropertyValue('--bar'))+28,innerHeight-left.offsetHeight-25)+'px');

}
function mount(){
 tick();
 $('.skills',main).open=skillOpen;

 rows().forEach(row=>expand(row,expanded.has(row.dataset.id)));
 select(filter);
 theme(manual?html.dataset.theme==='dark':colorPreference.matches);
 if('ResizeObserver' in window){
  resizeObserver=new ResizeObserver(schedule);
  [$('.identity',main),$('.timeline',main),...rows()].forEach(el=>resizeObserver.observe(el));
 }
}
document.addEventListener('click',e=>{
 const pick=e.target.closest('[data-case]');
 if(pick&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();jump('entry-'+pick.dataset.case);return}
 const nav=e.target.closest('[data-go]');
 if(nav&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();jump(nav.dataset.go);return}
 const el=e.target.closest('button,summary');
 if(!el)return;
 if(el.matches('[data-filter]')){
  const key=el.dataset.filter;
  select(key);
  $('.history',main).scrollIntoView({block:'start',behavior:'instant'});setFragment(key==='all'?'progress':key)
 }
 if(el.matches('.expand')){
  const row=el.closest('.item');expand(row,!row.classList.contains('open'));
  if(location.hash==='#entry-'+row.dataset.id&&!row.classList.contains('open'))setFragment(filter==='all'?'progress':filter);schedule();
 }
 if(el.matches('[data-lang]'))switchLang(el.dataset.lang);
 if(el.matches('.mode')){
  manual=true;theme(html.dataset.theme!=='dark');
  try{localStorage.setItem('qz-appearance',html.dataset.theme)}catch{}
 }
 if(el.matches('summary')){
  skillOpen=!el.closest('details').open;
 }


});
colorPreference.addEventListener('change',()=>{if(!manual)theme(colorPreference.matches)});
window.addEventListener('resize',schedule);
mount();
document.fonts.ready.then(schedule);
function followFragment(){
 const key=location.hash.slice(1);
 if(['research','projects','about','education','work','selected','progress','index'].includes(key)||key.startsWith('entry-'))requestAnimationFrame(()=>jump(key,true));
}
document.fonts.ready.then(followFragment);
window.addEventListener('hashchange',followFragment);

// Keep the shipped order on slow or unavailable networks. Never fetch private activity.
if(location.hostname==='ablly.github.io'&&location.protocol==='https:'){
 const names=$$('[data-repos]',main).flatMap(item=>item.dataset.repos.split(','));
 const interval=10*60*1000;
 let last=0;
 async function refresh(){
  if(document.hidden||Date.now()-last<interval)return;
  last=Date.now();
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),4500);
  try{
   const resp=await fetch('https://api.github.com/users/ablly/repos?type=owner&sort=pushed&per_page=100',{credentials:'omit',referrerPolicy:'no-referrer',signal:ctl.signal});
   if(!resp.ok)return;
   const dates=recentPushes(await resp.json(),names);
   if(!dates.size)return;
   const hold=rows().find(r=>!r.hidden&&r.getBoundingClientRect().bottom>120);
   const before=hold?.getBoundingClientRect().top;
   const preserve=hold&&$('.timeline',main).getBoundingClientRect().top<84;
   syncTimeline(main,dates);
   syncTimeline(other.content.firstElementChild,dates);
   if(preserve)scrollBy(0,hold.getBoundingClientRect().top-before);
   schedule();
  }catch{}finally{clearTimeout(timer)}
 }
 refresh();
 setInterval(refresh,interval);
 document.addEventListener('visibilitychange',refresh);
}

})();
