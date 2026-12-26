/* 우리 가계부 v3 — 화면 로직 */
"use strict";
const UI_VER="4.0.0";
const USERS=["__A__","__B__","공통"], TYPES=["지출","수입","저축"];
const COL={수입:"#1F3BFF",지출:"#FF4F1A",저축:"#00B377",__A__:"#7A2BFF",__B__:"#FF2E93",공통:"#F59A00"};
const PAL=["#1F3BFF","#FF4F1A","#00B377","#F59A00","#FF2E93","#00A0C6","#7A2BFF"], OTHER="#A3ABBD";
const CPAL=["#00A0C6","#F08A00","#D6186B","#5FA800","#6A4DF0"];   // 분류·수입 항목 전용 색(수입/지출/저축·사람 색과 겹치지 않음)
const ICON={
  dash:'<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg>',
  ledger:'<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  collect:'<svg viewBox="0 0 24 24"><path d="M12 3v11M7.5 10l4.5 4.5L16.5 10"/><path d="M4 16v4h16v-4"/></svg>',
  analysis:'<svg viewBox="0 0 24 24"><path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-7"/></svg>',
  notes:'<svg viewBox="0 0 24 24"><path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8.5 8.5h7M8.5 12h4"/></svg>',
  invest:'<svg viewBox="0 0 24 24"><path d="M3 17l6-6 4 4 7-7"/><path d="M16 8h4v4"/></svg>',
  settings:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>'};
const VIEWS=[["dash","홈"],["ledger","내역"],...(window.CLOUD.pc?[["collect","가져오기"]]:[]),["analysis","분석"],["notes","메모"],["invest","투자"],["settings","설정"]];

let TX=[],CX=[],SET=null,INV=[],REC=[],META={},charts={},CATCOL={},INCOL={};
const ui={view:"dash",year:0,month:0,ledgerMode:"list",aperson:"전체",pdim:"cat",popen:{},atab:"exp",setTab:"rec",sel:false,iwho:"전체"};
const F0=()=>({q:"",memo:"",user:"",cat:"",sub:"",pay:"",type:"",day:"",sort:null});let flt=F0();
const selected=new Set();

/* ---------- utils ---------- */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const N=n=>Math.round(n).toLocaleString("ko-KR");
const won=n=>N(n)+"원";
const short=n=>{const a=Math.abs(n);if(a>=1e8)return (n/1e8).toFixed(1).replace(/\.0$/,"")+"억";if(a>=1e4)return N(n/1e4)+"만";return N(n);};
const pad=n=>String(n).padStart(2,"0");
const ymOf=(y,m)=>y+"-"+pad(m);
const todayStr=()=>{const d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sum=a=>a.reduce((s,r)=>s+r.amount,0);
const catOf=n=>SET.cats.find(c=>c.name===n);
const T=r=>{const c=catOf(r.cat);return c?c.type:(r.type||"지출");};
const subsOf=n=>(catOf(n)||{subs:[]}).subs;
const DOW=["일","월","화","수","목","금","토"];
const store={get(k,d){try{return JSON.parse(localStorage.getItem("wb:"+k))??d;}catch(e){return d;}},set(k,v){try{localStorage.setItem("wb:"+k,JSON.stringify(v));}catch(e){}}};
function toast(msg,opt={}){const t=$("#toast");t.innerHTML=esc(msg)+(opt.undo?'<button id="tUndo">되돌리기</button>':"");t.className="show"+(opt.bad?" bad":"");
  if(opt.undo)$("#tUndo").onclick=doUndo;clearTimeout(t._t);t._t=setTimeout(()=>t.className="",opt.undo?7000:3600);}

/* ---------- 집계 기준 (모든 화면이 이 함수만 사용) ----------
   수입·지출·저축 = 분류의 구분 기준 합계(환불은 음수 지출로 차감), '통계 제외' 내역은 빠짐.
   남은 돈 = 수입 − 지출 − 저축.  담당자 = 내역의 '누구' 값 그대로.                          */
function agg(rows){const o={수입:0,지출:0,저축:0,n:rows.length};for(const r of rows)o[T(r)]+=r.amount;o.bal=o.수입-o.지출-o.저축;o.rate=o.수입>0?o.저축/o.수입:0;return o;}
const inP=(r,y,m)=>r.date.startsWith(m?ymOf(y,m):y+"-");
const P=()=>CX.filter(r=>inP(r,ui.year,ui.month));
function prevPeriod(){if(!ui.month)return [ui.year-1,0];return ui.month===1?[ui.year-1,12]:[ui.year,ui.month-1];}
const periodLabel=()=>ui.month?`${ui.year}년 ${ui.month}월`:`${ui.year}년`;
const monthsWithData=y=>new Set(CX.filter(r=>r.date.startsWith(y+"-")).map(r=>+r.date.slice(5,7)));
function groupSum(rows,keyFn){const m=new Map();for(const r of rows){const k=keyFn(r);m.set(k,(m.get(k)||0)+r.amount);}return [...m.entries()].sort((a,b)=>b[1]-a[1]);}
/* 예산 기준 월소득: 직접 입력값이 없으면 최근 3개월(이번 달 제외) 평균 수입을 자동 사용 */
function baseIncome(){const g=SET.goals;if(g.base_income>0)return {v:g.base_income,auto:false};
  const cur=META.today.slice(0,7),m=new Map();CX.filter(r=>T(r)==="수입"&&r.date.slice(0,7)<cur).forEach(r=>m.set(r.date.slice(0,7),(m.get(r.date.slice(0,7))||0)+r.amount));
  const last=[...m.entries()].sort().slice(-3);return {v:last.length?Math.round(last.reduce((s,x)=>s+x[1],0)/last.length):0,auto:true};}
const periodMonths=()=>ui.month?1:Math.max(1,monthsWithData(ui.year).size);   // 연간 목표 = 기록이 있는 달 수만큼
const savingTarget=()=>baseIncome().v*(SET.goals.saving_pct||0)/100*periodMonths();
const catTarget=n=>baseIncome().v*((SET.goals.cat_pct||{})[n]||0)/100*periodMonths();
/* 연간 저축 목표: 올해 실적 + (최근 3개월 평균 × 남은 달) 로 연말 예상치를 낸다 */
function yearSaving(y){const rows=CX.filter(r=>T(r)==="저축"&&r.date.startsWith(y+"-")),m=monthly(rows,y),total=m.reduce((s,v)=>s+v,0);
  const cy=+META.today.slice(0,4),cm=+META.today.slice(5,7);if(y!==cy)return {total,proj:total,left:0,avg:0,isCur:false};
  const done=[];for(let i=0;i<cm-1;i++)if(monthsWithData(y).has(i+1))done.push(m[i]);const last=done.slice(-3),avg=last.length?last.reduce((s,v)=>s+v,0)/last.length:0;
  const left=12-cm+1,proj=total-m[cm-1]+Math.max(m[cm-1],avg)+avg*(left-1);return {total,proj,left,avg,isCur:true};}
const emergencyNow=()=>{const e=SET.goals.emergency;return (e.base||0)+sum(CX.filter(r=>T(r)==="저축"&&r.sub===e.sub));};
const isSharedCat=n=>!!(catOf(n)||{}).shared;
function delta(cur,prev,goodWhenUp){if(!prev)return "";const d=cur-prev,p=Math.round(d/Math.abs(prev)*100);if(!d)return "변동 없음";
  return `${d>0?"▲":"▼"} ${short(Math.abs(d))} (${Math.abs(p)}%)`;}

/* ---------- 서버 ---------- */
let OFF=0,seenAt=0;   // OFF: PC에 닿지 않아 저장된 내용을 보는 중이면 그 내용의 시각
const whenOf=t=>{const d=new Date(t);return `${d.getMonth()+1}월 ${d.getDate()}일 ${d.toTimeString().slice(0,5)}`;};
function setOff(t){OFF=t;document.documentElement.toggleAttribute("data-off",!!t);let e=$("#offbar");if(!t){if(e)e.remove();return;}
  if(!e){e=document.createElement("div");e.id="offbar";e.setAttribute("role","status");$("main").prepend(e);}
  e.innerHTML=`<div><b>인터넷 연결 안 됨 · 보기 전용</b><span>${whenOf(t)}에 저장된 내용이에요</span></div><button class="btn sm">다시 연결</button>`;
  const b=e.querySelector("button");b.onclick=async()=>{b.disabled=true;b.textContent="연결 중";if(!await backOn()&&OFF){b.disabled=false;b.textContent="다시 연결";toast("아직 인터넷에 연결되지 않아요",{bad:true});}};stamp(false,"연결 안 됨");}
async function backOn(){try{await api("/api/rev");}catch(e){return false;}
  try{await load();}catch(e){return false;}if(OFF)return false;if(META.version!==UI_VER){location.reload();return true;}render();collectPoll();toast("다시 연결됐어요");return true;}
async function keepCopy(){}
async function api(path,body){if(OFF&&body)throw new Error("인터넷에 연결되지 않아 지금은 볼 수만 있어요");const j=await window.CLOUD.call(path,body);if(path==="/api/data"){if(OFF)setOff(0);seenAt=Date.now();}return j;}
async function load(){
  const d=await api("/api/data");SET=d.settings;TX=d.transactions;INV=d.invest;REC=d.recurring;META=d.meta;devNotice();try{await loadNotes();}catch(e){}
  const g=SET.goals=SET.goals||{};g.cat_pct=g.cat_pct||{};g.allowance=g.allowance||{cat:"용돈",amounts:{}};g.allowance.amounts=g.allowance.amounts||{};g.split=g.split||{__A__:50,__B__:50};
  SET.invest_products=SET.invest_products||[];g.year_saving=g.year_saving||0;g.emergency=Object.assign({amount:0,sub:"비상금",base:0},g.emergency||{});
  CX=TX.filter(r=>!r.excl);
  // 분류 색: 전체 기간 지출 상위 5개 분류에 고정 색(설정 순서대로), 나머지는 회색 '기타'
  const top=new Set(groupSum(CX.filter(r=>T(r)==="지출"),r=>r.cat).slice(0,5).map(x=>x[0]));CATCOL={};INCOL={};let i=0;
  SET.cats.forEach(c=>{if(top.has(c.name))CATCOL[c.name]=CPAL[i++];});
  groupSum(CX.filter(r=>T(r)==="수입"),r=>r.sub||r.cat).slice(0,3).forEach((x,j)=>INCOL[x[0]]=CPAL[j]);
  if(!OFF)stamp();$("#undoBtn").hidden=!META.undo;$("#undoBtn").title=META.undo?"되돌리기: "+META.undo:"";
}
function stamp(ok=true,msg){$("#savedAt").textContent=msg||("저장됨 "+new Date().toTimeString().slice(0,5));$(".sync .dot").classList.toggle("bad",!ok);}
async function write(fn,okMsg,undoable){try{await fn();await load();render();if(okMsg)toast(okMsg,{undo:undoable});return true;}
  catch(e){stamp(false,"저장 실패");toast("저장하지 못했어요: "+e.message,{bad:true});return false;}}
const batch=(del,up,label,msg)=>write(()=>api("/api/tx/batch",{delete:del,upsert:up,label}),msg||label,true);
const saveSet=()=>write(()=>api("/api/settings",SET));
let _st;const saveSetSoon=()=>{clearTimeout(_st);_st=setTimeout(()=>api("/api/settings",SET).then(()=>stamp()).catch(()=>stamp(false,"저장 실패")),500);};
async function doUndo(){await write(async()=>{const r=await api("/api/undo",{});if(!r.ok)throw new Error("되돌릴 작업이 없어요");toast("되돌렸어요: "+r.label);});await collectPoll();}

/* ---------- 표 머리글 필터 (엑셀처럼) ----------
   s={f:{열:값 또는 [값…]},q:검색어,sort:[열,1|-1]}, cols=[{k,label,get,num(정렬만),order}]. 고른 값이 없으면 전체. */
const FST={},fst=id=>FST[id]=FST[id]||{f:{},q:"",sort:null};
const hit=(f,v)=>!f||!f.length||(Array.isArray(f)?f.includes(v):f===v),fval=(c,x)=>String(c.get(x)??""),fAny=s=>!!s.q||Object.values(s.f).some(v=>v&&v.length),fname=v=>v===""?"(없음)":v;
function fRows(s,cols,rows,skip){const q=(s.q||"").trim().toLowerCase(),r=rows.filter(x=>cols.every(c=>c.num||c.k===skip||hit(s.f[c.k],fval(c,x)))&&(!q||cols.some(c=>fval(c,x).toLowerCase().includes(q))));
  const c=!skip&&s.sort&&cols.find(c=>c.k===s.sort[0]);if(c)r.sort((a,b)=>{const x=c.get(a),y=c.get(b);return s.sort[1]*(typeof x==="number"?x-y:String(x??"").localeCompare(String(y??""),"ko",{numeric:true}));});return r;}
const fBtn=(s,c)=>{const f=[].concat(s.f[c.k]||[]),on=!c.num&&f.length,st=s.sort&&s.sort[0]===c.k?s.sort[1]:0;
  return `<button class="hf${on?" on":""}${st?" st":""}" data-h="${c.k}" aria-haspopup="dialog" aria-label="${c.label} ${c.num?"정렬":"필터"}${on?": "+esc(f.map(fname).join(", ")):""}"><span>${c.label}</span>${on?`<em>${esc(fname(f[0]))}${f.length>1?` 외 ${f.length-1}`:""}</em>`:""}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${st>0?"M6 10V2M2.500 5.500L6 2l3.500 3.500":st<0?"M6 2v8M2.500 6.500L6 10l3.500-3.500":c.num?"M3 4.500L6 1.500l3 3M3 7.500l3 3 3-3":"M1.500 2.500h9L7 6.500V10l-2-1V6.500z"}"/></svg></button>`;};
const fHead=(s,cols,cls="",lead="")=>`<div class="hrow ${cls}">${lead}${cols.map(c=>`<span class="h-${c.k}">${fBtn(s,c)}</span>`).join("")}</div>`;
function fBind(root,s,cols,rows,redraw){$$(root+" .hf").forEach(b=>b.onclick=()=>{const o=$("#fpop"),same=o&&o.dataset.k===root+b.dataset.h;fClose();if(!same)fPop(root,b,s,cols.find(c=>c.k===b.dataset.h),cols,rows,redraw);});}
let fRoot="";function fClose(focus){const o=$("#fpop");if(!o)return;const b=focus&&$(fRoot);o.remove();if(b)b.focus();}
function fPop(root,btn,s,c,cols,rows,redraw){fRoot=`${root} .hf[data-h="${c.k}"]`;const el=document.createElement("div");el.id="fpop";el.className="fpop";el.dataset.k=root+c.k;el.setAttribute("role","dialog");el.setAttribute("aria-label",c.label+" 필터");document.body.append(el);
  const cnt=new Map();if(!c.num){fRows(s,cols,rows,c.k).forEach(x=>{const v=fval(c,x);cnt.set(v,(cnt.get(v)||0)+1);});[].concat(s.f[c.k]||[]).forEach(v=>{if(!cnt.has(v))cnt.set(v,0);});}
  const vals=[...cnt.keys()].sort((a,b)=>c.order?c.order.indexOf(a)-c.order.indexOf(b):a.localeCompare(b,"ko",{numeric:true})),sel=new Set([].concat(s.f[c.k]||[])),sl=c.sl||["가나다순","가나다 역순"];
  el.innerHTML=`<div class="fsort">${sl.map((l,i)=>`<button data-s="${i?-1:1}" class="${s.sort&&s.sort[0]===c.k&&s.sort[1]===(i?-1:1)?"on":""}">${l}</button>`).join("")}</div>${c.num?"":`${vals.length>8?'<input class="inp" type="search" placeholder="찾기" aria-label="값 찾기">':""}<div class="fvals"><label><input type="checkbox" data-all ${sel.size?"":"checked"}><span>전체</span></label>${vals.map((v,i)=>`<label><input type="checkbox" data-i="${i}" ${sel.has(v)?"checked":""}><span>${esc(fname(v))}</span><small>${cnt.get(v)}</small></label>`).join("")}</div>`}`;
  const z=getLook().size,r=btn.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight;el.style.left=Math.max(8,Math.min(r.left/z,innerWidth/z-w-8))+"px";el.style.top=Math.max(8,Math.min(r.bottom/z+6,innerHeight/z-h-8))+"px";
  const q=el.querySelector("input[type=search]"),all=el.querySelector("[data-all]"),box=[...el.querySelectorAll("[data-i]")];
  const put=()=>{const v=box.filter(b=>b.checked).map(b=>vals[+b.dataset.i]);s.f[c.k]=v.length?v:"";all.checked=!v.length;redraw();};box.forEach(b=>b.onchange=put);if(all)all.onchange=()=>{box.forEach(b=>b.checked=false);put();};
  if(q)q.oninput=()=>{const k=q.value.trim().toLowerCase();box.forEach(b=>b.parentElement.hidden=!!k&&!fname(vals[+b.dataset.i]).toLowerCase().includes(k));};
  el.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>{const d=+b.dataset.s;s.sort=s.sort&&s.sort[0]===c.k&&s.sort[1]===d?null:[c.k,d];fClose();redraw();});
  el.onkeydown=e=>{e.stopPropagation();if(e.key==="Escape"){e.preventDefault();fClose(true);}};(q||el.querySelector("input,button")).focus({preventScroll:true});}
["pointerdown","wheel"].forEach(n=>document.addEventListener(n,e=>{if($("#fpop")&&!e.target.closest("#fpop,.hf"))fClose();},{passive:true}));
/* 검색칸: 다시 그려도 커서를 유지한다 */
function qBind(sel,s,redraw){let t;const el=$(sel);if(el)el.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{s.q=el.value;const p=el.selectionStart;redraw();const n=$(sel);if(n&&n!==document.activeElement){n.focus();n.setSelectionRange(p,p);}},220);};}
const qBox=(id,s,ph)=>`<input class="inp fq" id="${id}" type="search" placeholder="${ph}" aria-label="${ph}" value="${esc(s.q||"")}">`;
/* 머리글에 필터가 붙은 표 */
function fTable(sel,s,cols,rows,tr,o={}){const again=()=>fTable(sel,s,cols,rows,tr,o),r=fRows(s,cols,rows);if(!$(sel))return;$(sel).innerHTML=`<table><thead><tr>${cols.map(c=>`<th class="${c.r?"r":""}">${fBtn(s,c)}</th>`).join("")}${o.tail?"<th></th>":""}</tr></thead><tbody>${r.map(tr).join("")||`<tr><td colspan="${cols.length+1}" class="empty">조건에 맞는 내역이 없어요</td></tr>`}</tbody></table>`;fBind(sel,s,cols,rows,again);if(o.after)o.after(r);}

/* ---------- 화면탭: 열어 둔 화면을 기간·필터·스크롤까지 기억한다 (홈은 고정, 최대 8개) ---------- */
const TABMAX=8;let TB=[{k:"dash"}],tCur="dash",tSeq=0;
const curKey=()=>{const v=ui.view,s=SUBK[v];return s?v+":"+(ui[s]||(v==="notes"&&meGet())||"__A__"):v;};
const tabOk=k=>{const [v,s]=String(k).split(":");return !!MENU[v]&&(MENU[v].length?MENU[v].some(x=>x[0]===s):!s);};
function tabSave(){try{sessionStorage.setItem("wb:tabs",JSON.stringify({t:TB,cur:tCur}));}catch(e){}}
function tabSync(){const k=curKey();if(!tabOk(k))return;let t=TB.find(x=>x.k===k);if(!t){TB.push(t={k});const out=[];while(TB.length-1>TABMAX){const o=TB.filter(x=>x.k!=="dash"&&x!==t).sort((a,b)=>(a.at||0)-(b.at||0))[0];TB=TB.filter(x=>x!==o);out.push(mName(o.k));}
    if(out.length&&innerWidth>900)toast(`화면은 ${TABMAX}개까지 열려요. 오래 안 본 ‘${out.join(", ")}’ 탭을 닫았어요`);}
  t.at=++tSeq;t.s=JSON.parse(JSON.stringify({year:ui.year,month:ui.month,aperson:ui.aperson,iwho:ui.iwho,pdim:ui.pdim,popen:ui.popen,catSel:ui.catSel,catPart:ui.catPart,flt}));tCur=k;tabSave();tabDraw();}
function tabDraw(){const el=$("#wtabs"),x=el.scrollLeft;el.innerHTML=`<div class="wl">${TB.map(t=>`<div class="wt${t.k===tCur?" on":""}"><button data-tk="${t.k}" ${t.k===tCur?'aria-current="page"':""}>${esc(mName(t.k))}</button>${t.k==="dash"?"":`<button class="wx" data-tx="${t.k}" aria-label="${esc(mName(t.k))} 탭 닫기">✕</button>`}</div>`).join("")}</div>${TB.length>2?'<button class="wall" id="tabAll">모두 닫기</button>':""}`;
  el.scrollLeft=x;const on=el.querySelector(".wt.on");if(on){if(on.offsetLeft<el.scrollLeft)el.scrollLeft=on.offsetLeft;else if(on.offsetLeft+on.offsetWidth>el.scrollLeft+el.clientWidth-90)el.scrollLeft=on.offsetLeft+on.offsetWidth-el.clientWidth+90;}
  $$("#wtabs [data-tk]").forEach(b=>{b.onclick=()=>{if(b.dataset.tk!==curKey())goTo(b.dataset.tk);};b.onauxclick=e=>{if(e.button===1&&b.dataset.tk!=="dash"){e.preventDefault();tabClose(b.dataset.tk);}};});
  $$("#wtabs [data-tx]").forEach(b=>b.onclick=()=>tabClose(b.dataset.tx));if($("#tabAll"))$("#tabAll").onclick=()=>{TB=TB.filter(t=>t.k==="dash");goTo("dash");};}
function tabClose(k){const i=TB.findIndex(t=>t.k===k);if(i<1)return;const cur=k===curKey();TB.splice(i,1);if(cur)goTo(TB[Math.min(i,TB.length-1)].k);else{tabSave();tabDraw();}}

/* ---------- 화면 전환 ---------- */
function go(v){fClose();const c=TB.find(t=>t.k===tCur);if(c)c.y=window.scrollY;ui.view=v;ui.sel=false;selected.clear();document.body.classList.remove("bulking");window.scrollTo(0,0);render();}
function render(){
  for(const k in charts){charts[k].destroy();delete charts[k];}
  const nav=VIEWS.map(([k,l])=>`<button data-v="${k}" class="${ui.view===k?"on":""}">${ICON[k]}<span>${l}</span></button>`).join("");
  $("#nav").innerHTML=nav;$("#tabbar").innerHTML=nav;
  $$("#nav button,#tabbar button").forEach(b=>b.onclick=()=>goTo(b.dataset.v));
  $("#vTitle").textContent=VIEWS.find(v=>v[0]===ui.view)[1];
  const same=META.version===UI_VER,vt=same?"v"+UI_VER:`화면 v${UI_VER} / 서버 v${META.version}`;
  $("#ver").textContent=same?"":vt;$("#ver").hidden=same;$("#ver").classList.toggle("bad",!same);document.title="우리 가계부 v"+UI_VER;
  $("#ver").title=same?"현재 버전":"화면과 서버 버전이 달라요. 바탕화면의 우리 가계부 아이콘을 다시 누르면 맞춰져요.";
  $("#pLabel").textContent=periodLabel();
  $$("#pMode button").forEach(b=>b.classList.toggle("on",(b.dataset.m==="year")===!ui.month));
  $(".period").style.display=(ui.view==="settings"||ui.view==="invest"||ui.view==="collect")?"none":"";
  ({dash:renderDash,ledger:renderLedger,collect:renderCollect,notes:renderNotes,analysis:renderAnalysis,invest:renderInvest,settings:renderSettings})[ui.view]();renderSide();renderRail();navBadge();labelInputs();const cq=$("#chQ")?$("#chQ").value:"";renderChat();if($("#chQ"))$("#chQ").value=cq;
}
function shiftPeriod(d){if(!ui.month)ui.year+=d;else{let m=ui.month+d;if(m<1){m=12;ui.year--;}if(m>12){m=1;ui.year++;}ui.month=m;}flt.day="";render();}
function setMode(m){if(m==="year")ui.month=0;else if(!ui.month){const ms=[...monthsWithData(ui.year)].sort((a,b)=>a-b);const now=new Date();
  ui.month=(ui.year===now.getFullYear())?now.getMonth()+1:(ms[ms.length-1]||1);}flt.day="";render();}
function drill(f,month){flt={...F0(),...f};if(month!==undefined)ui.month=month;ui.ledgerMode="list";go("ledger");}

/* ---------- 왼쪽 메뉴 목록 · 즐겨찾기 · 오른쪽 요약 ---------- */
const MENU={dash:[],ledger:[["list","목록"],["cal","달력"]],collect:[["__A__","__A__"],["__B__","__B__"]],analysis:[["exp","지출 분석"],["inc","수입 분석"]],notes:[["__A__","__A__"],["__B__","__B__"],["함께","함께 보기"]],invest:[],settings:[["rec","고정지출"],["goal","예산·목표"],["cat","분류·거래수단"],["look","화면"],["data","데이터·백업"],["phone","계정"],["help","도움말"]]};
const SUBK={ledger:"ledgerMode",collect:"cwho",analysis:"atab",notes:"nwho",settings:"setTab"};let mOpen=null;
const layout=()=>{const l=store.get("look",{})||{};return LAYOUTS[l.lay]?l.lay:"chat";},LAYOUTS={top:"위쪽 메뉴",left:"왼쪽 메뉴",full:"왼쪽 메뉴와 요약",chat:"왼쪽 메뉴와 Claude 채팅"};
const favs=()=>store.get("favs",["analysis:inc","settings:rec"]).filter(k=>{const [v,s]=k.split(":");return MENU[v]&&(!s||MENU[v].some(x=>x[0]===s));});
const mName=k=>{const [v,s]=k.split(":"),n=VIEWS.find(x=>x[0]===v)[1];return !s?n:v==="ledger"||v==="collect"||v==="notes"?n+" "+MENU[v].find(x=>x[0]===s)[1]:MENU[v].find(x=>x[0]===s)[1];};
function goTo(k){if(!k.includes(":")&&SUBK[k]){const l=TB.filter(t=>t.k.startsWith(k+":")).sort((a,b)=>(b.at||0)-(a.at||0))[0];k=l?l.k:k+":"+(ui[SUBK[k]]||(k==="notes"&&meGet())||"__A__");}
  const [v,s]=k.split(":"),t=TB.find(x=>x.k===k),y=t&&k!==curKey()?t.y||0:0;if(t&&t.s&&k!==curKey()){const {flt:f,...r}=JSON.parse(JSON.stringify(t.s));Object.assign(ui,r);flt={...F0(),...f};}else if(!t&&v==="ledger")flt=F0();
  if(s){ui[SUBK[v]]=s;if(s==="cal"&&!ui.month)ui.month=+META.today.slice(5,7);}go(v);if(y)window.scrollTo(0,y);}
function renderSide(){tabSync();const lay=layout();document.body.classList.toggle("lay-left",lay!=="top");document.body.classList.toggle("lay-full",lay==="full");document.body.classList.toggle("lay-chat",lay==="chat"&&!!META.chat);if(lay==="top")return;
  const F=favs(),cur=curKey(),star=k=>`<button class="star ${F.includes(k)?"on":""}" data-star="${k}" aria-pressed="${F.includes(k)}" aria-label="${mName(k)} 즐겨찾기"><svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z"/></svg></button>`;
  if(!mOpen)mOpen=store.get("mopen",{ledger:1,collect:1,analysis:1});
  const leaf=(k,n,fav)=>`<div class="mi ${cur===k&&!fav?"on":""}"><button class="ml" data-go="${k}" ${cur===k&&!fav?'aria-current="page"':""}>${esc(n)}</button>${star(k)}</div>`;
  $("#nav").innerHTML=`<div class="mg fav"><h3>즐겨찾기</h3>${F.length?F.map(k=>leaf(k,mName(k),true)).join(""):'<p>메뉴 옆 별을 누르면 여기에 모여요</p>'}</div><div class="mg"><h3>메뉴</h3>${VIEWS.map(([v,n])=>{const sub=MENU[v],op=mOpen[v]||ui.view===v;
    return `<div class="mt ${ui.view===v?"cur":""}"><div class="mi mtop ${ui.view===v&&!sub.length?"on":""}"><button class="ml" ${sub.length?`data-tog="${v}" aria-expanded="${!!op}"`:`data-go="${v}"`} data-v="${v}">${ICON[v]}<span>${n}</span></button>${sub.length?"":star(v)}</div>${sub.length&&op?`<div class="ms">${sub.map(([s,l])=>leaf(v+":"+s,l)).join("")}</div>`:""}</div>`;}).join("")}</div>`;
  $$("#nav [data-go]").forEach(b=>b.onclick=()=>goTo(b.dataset.go));$$("#nav [data-tog]").forEach(b=>b.onclick=()=>{const v=b.dataset.tog;if(ui.view===v)return;mOpen[v]=mOpen[v]?0:1;store.set("mopen",mOpen);renderSide();navBadge();});
  $$("#nav [data-star]").forEach(b=>b.onclick=()=>{const k=b.dataset.star,f=favs();store.set("favs",f.includes(k)?f.filter(x=>x!==k):[...f,k]);renderSide();navBadge();});}
function renderRail(){const el=$("#rail");if(layout()!=="full"){el.innerHTML="";return;}
  const cy=+META.today.slice(0,4),cm=+META.today.slice(5,7),day=+META.today.slice(8),dim=new Date(cy,cm,0).getDate(),ym=META.today.slice(0,7),now=CX.filter(r=>r.date.startsWith(ym)),al=SET.goals.allowance;
  const next=REC.filter(r=>r.active&&T(r)!=="수입"&&(!r.end_ym||r.end_ym>=ym)).map(r=>({...r,left:(Math.min(r.day,dim)>day?Math.min(r.day,dim)-day:dim-day+r.day)})).sort((a,b)=>a.left-b.left).slice(0,6);
  const n=CL?PEOPLE.map(u=>[u,CL.people[u].rows.filter(x=>x.st==="new").length]).filter(x=>x[1]):[],ys=yearSaving(cy),yg=SET.goals.year_saving;
  const bar=(l,v,g,c)=>`<div class="rb"><div><span>${l}</span><b class="num">${v>g?`${N(v-g)} 초과`:`${N(g-v)} 남음`}</b></div><i><s class="${v>g?"over":c}" style="width:${Math.min(100,Math.max(0,v)/g*100)}%"></s></i></div>`;
  el.innerHTML=`<section><h3>확인할 내역</h3>${n.length?n.map(([u,c])=>`<button class="rl" data-go="collect:${u}"><span class="who"><i class="u-${u}"></i>${u}</span><b>${c}건</b></button>`).join(""):"<p>새로 확인할 내역이 없어요</p>"}</section>
    <section><h3>이번 달 용돈</h3>${PEOPLE.filter(u=>al.amounts[u]>0).map(u=>bar(u,sum(now.filter(r=>r.cat===al.cat&&r.user===u)),al.amounts[u],"u-"+u)).join("")||"<p>설정의 예산·목표에서 용돈을 정하면 남은 금액이 보여요</p>"}</section>
    ${yg>0?`<section><h3>${cy}년 저축 목표</h3><div class="rg num">${Math.round(ys.total/yg*100)}%</div><div class="rb"><i><s class="t-저축" style="width:${Math.min(100,ys.total/yg*100)}%"></s></i></div><p>${N(ys.total)}원 모음, 목표 ${short(yg)}원</p></section>`:""}
    <section><h3>곧 나갈 돈</h3>${next.map(r=>`<div class="rl"><span><small>${r.left===0?"오늘":r.left===1?"내일":r.left+"일 뒤"}, ${r.user}</small>${esc(r.memo||r.sub||r.cat)}</span><b class="num">${N(r.amount)}</b></div>`).join("")||"<p>등록된 고정지출이 없어요</p>"}</section>`;
  $$("#rail [data-go]").forEach(b=>b.onclick=()=>goTo(b.dataset.go));}

/* 이름표 없는 입력칸에 화면 낭독기용 이름을 붙인다 */
function labelInputs(root=document){root.querySelectorAll("input:not([type=file]),select,textarea").forEach(e=>{if(e.getAttribute("aria-label")||(e.labels&&e.labels.length))return;
  const g=e.closest(".gline"),b=e.parentElement.closest("div")&&e.parentElement.closest("div").querySelector(".lbl");
  const t=g?g.querySelector("span").firstChild.textContent||g.querySelector("span").textContent:e.id==="eAmt"?"금액":e.id==="eDate"?"날짜":e.placeholder||(b&&b.textContent)||(e.tagName==="SELECT"&&e.options[0]&&e.options[0].text)||e.title;if(t)e.setAttribute("aria-label",t.trim());});}

/* ---------- 차트 공통 ---------- */
const FONT={family:"'Pretendard Variable','Malgun Gothic',sans-serif",size:11.5};
function chart(id,cfg){const el=document.getElementById(id);if(!el)return;if(charts[id])charts[id].destroy();
  cfg.options=Object.assign({responsive:true,maintainAspectRatio:false,animation:{duration:350},interaction:{mode:"index",intersect:false}},cfg.options||{});
  if(cfg.months){const [lo,hi]=cfg.months;cfg.data.labels=MLAB.slice(lo-1,hi);cfg.data.datasets.forEach(d=>d.data=d.data.slice(lo-1,hi));delete cfg.months;}   // 기록이 있는 달만
  if(cfg.tops){cfg.plugins=[TOPS];delete cfg.tops;}
  const multi=cfg.data.datasets.length>1;
  cfg.options.plugins=Object.assign({legend:{display:multi,position:"bottom",labels:{font:FONT,boxWidth:9,boxHeight:9,usePointStyle:true,padding:14,color:"#5B6473"}},
    tooltip:{titleFont:FONT,bodyFont:FONT,padding:10,backgroundColor:"#161B26",callbacks:{label:c=>` ${c.dataset.label||""} ${won(c.parsed.y??c.parsed.x)}`}}},cfg.options.plugins||{});
  const ax=st=>({stacked:!!st});
  cfg.options.scales=cfg.options.scales||{x:{...ax(cfg.stacked),grid:{display:false},border:{color:"#E5E8EE"},ticks:{font:FONT,color:"#5A6172"}},
    y:{...ax(cfg.stacked),grid:{color:"#EDEFF4"},border:{display:false},ticks:{font:FONT,color:"#5A6172",maxTicksLimit:5,callback:v=>short(v)}}};
  delete cfg.stacked;charts[id]=new Chart(el,cfg);}
const mspan=y=>{const a=[...monthsWithData(y)];return a.length?[Math.min(...a),Math.max(...a)]:[1,12];};
/* 막대 위에 합계 한 번만 표시(좁으면 생략) */
const TOPS={id:"tops",afterDatasetsDraw(ch){const x=ch.scales.x,y=ch.scales.y,c=ch.ctx,n=ch.data.labels.length;if(x.width/n<46)return;c.save();c.font=`700 12px ${FONT.family}`;c.fillStyle="#0B1020";c.textAlign="center";
  for(let i=0;i<n;i++){const v=ch.data.datasets.reduce((s,d,j)=>s+(d.type==="line"||!ch.isDatasetVisible(j)?0:Math.max(0,+d.data[i]||0)),0);if(v>0){const X=x.getPixelForValue(i),Y=y.getPixelForValue(v)-6;c.lineWidth=5;c.lineJoin="round";c.strokeStyle="#fff";c.strokeText(short(v),X,Y);c.fillText(short(v),X,Y);}}c.restore();}};
const MLAB=Array.from({length:12},(_,i)=>(i+1)+"월");
function monthly(rows,y){const a=Array(12).fill(0);for(const r of rows)if(r.date.startsWith(y+"-"))a[+r.date.slice(5,7)-1]+=r.amount;return a;}
const bar=(label,data,color)=>({label,data,backgroundColor:color,borderRadius:4,borderSkipped:"bottom",maxBarThickness:22,borderWidth:{right:2},borderColor:"#fff"});
const line=(label,data,color,dash)=>({label,data,borderColor:color,backgroundColor:color,borderWidth:2,pointRadius:3,pointHoverRadius:5,tension:.25,borderDash:dash||[],spanGaps:true});
/* 순위 막대(HTML): items=[{name,val,sub,prev,cls,click}] */
function rankHTML(items,opt={}){if(!items.length)return `<div class="empty">${opt.empty||"내역이 없어요"}</div>`;
  const max=Math.max(...items.map(x=>Math.max(x.val,x.mark||0,x.cap||0)),1);
  return `<div class="rank">`+items.map((x,i)=>{const w=Math.max(0,x.val)/ (x.cap||max)*100;
    const inner=`<span class="nm" title="${esc(x.name)}">${x.dot?`<i class="sw" style="background:${x.dot};margin-right:7px"></i>`:""}${esc(x.name)}</span>
      <span class="track"><span class="fill ${x.cls||""}" style="width:${Math.min(100,w)}%"></span>${x.mark!=null&&x.mark>0?`<span class="mark" style="left:${Math.min(100,x.mark/(x.cap||max)*100)}%" title="${esc(x.markLabel||"")}"></span>`:""}</span>
      <span class="val num"><b>${N(x.val)}</b>${x.sub?`<small>${x.sub}</small>`:""}</span>`;
    return x.click?`<button class="row" data-i="${i}">${inner}</button>`:`<div class="row">${inner}</div>`;}).join("")+`</div>`;}
function bindRank(sel,items){$$(sel+" button.row").forEach(b=>b.onclick=()=>items[+b.dataset.i].click());}

/* ================= 화면 모양 (기기마다 따로 저장) ================= */
const LOOKS={basic:{name:"일반",desc:"흰 바탕, 큰 숫자",c:{강조:"#1F3BFF",상단바:"#1F3BFF",수입:"#1F3BFF",지출:"#FF4F1A",저축:"#00B377",__A__:"#7A2BFF",__B__:"#FF2E93",공통:"#F59A00"}},
  sap:{name:"SAP 스타일",desc:"파란 상단 바, 타일과 촘촘한 표",c:{강조:"#0070F2",상단바:"#0070F2",수입:"#0070F2",지출:"#E76500",저축:"#049F9A",__A__:"#7858FF",__B__:"#E0357F",공통:"#C07A00"}}};
const LVAR={강조:"--navy",상단바:"--bar",수입:"--inc",지출:"--exp",저축:"--sav",__A__:"--pa",__B__:"--pb",공통:"--common"};
const LFONT=[["","Pretendard (기본)"],["Malgun Gothic","맑은 고딕"],["NanumGothic","나눔고딕"],["Noto Sans KR","본고딕 (Noto Sans KR)"],["Gulim","굴림"],["Dotum","돋움"],["Batang","바탕"],["Gungsuh","궁서"]];
const LSIZE=[[.92,"작게"],[1,"보통"],[1.1,"크게"],[1.2,"아주 크게"]];
const HEX=/^#[0-9a-f]{6}$/i,cleanFont=s=>String(s||"").replace(/[^0-9A-Za-z가-힣 _-]/g,"").trim().slice(0,40);
function getLook(){const l=store.get("look",{})||{},mode=LOOKS[l.mode]?l.mode:"basic",mine=(l.c||{})[mode]||{},c={...LOOKS[mode].c};for(const k in c)if(HEX.test(mine[k]))c[k]=mine[k];if(!HEX.test(mine.상단바))c.상단바=c.강조;   // 따로 고르지 않으면 강조색을 따라간다
  return {mode,c,all:l.c||{},font:cleanFont(l.font),size:LSIZE.some(s=>s[0]===l.size)?l.size:1};}
const rgbOf=h=>{const n=parseInt(h.slice(1),16);return [n>>16,n>>8&255,n&255];};
const lumOf=h=>{const [r,g,b]=rgbOf(h).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b;};
const contrast=(a,b)=>{const x=lumOf(a),y=lumOf(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const darker=(h,f)=>"#"+rgbOf(h).map(v=>Math.round(v*f).toString(16).padStart(2,"0")).join("");
const inkOf=h=>{let c=h;for(let i=0;i<30&&contrast(c,"#ffffff")<4.6;i++)c=darker(c,.93);return c;};   // 흰 바탕에서 읽히는 진하기로
const onOf=h=>contrast(h,"#ffffff")>=4.5||contrast(h,"#ffffff")>contrast(h,"#0B1020")?"#FFFFFF":"#0B1020";
function applyLook(){const l=getLook(),s=document.documentElement.style;for(const k in LVAR)s.setProperty(LVAR[k],l.c[k]);
  s.setProperty("--navy2",darker(l.c.강조,.8));s.setProperty("--navyt",inkOf(l.c.강조));s.setProperty("--inct",inkOf(l.c.수입));s.setProperty("--on",onOf(l.c.강조));s.setProperty("--baron",onOf(l.c.상단바));
  s.setProperty("--font",l.font?`"${l.font}"`:'"Pretendard Variable"');s.setProperty("--z",l.size);document.body.style.zoom=l.size===1?"":l.size;document.body.classList.toggle("sap",l.mode==="sap");
  Object.assign(COL,{수입:l.c.수입,지출:l.c.지출,저축:l.c.저축,__A__:l.c.__A__,__B__:l.c.__B__,공통:l.c.공통});FONT.family=(l.font?`'${l.font}',`:"")+"'Pretendard Variable','Malgun Gothic',sans-serif";
  const m=$('meta[name="theme-color"]');if(m)m.content=DESK.matches?l.c.상단바:l.mode==="sap"?l.c.강조:"#FFFFFF";}
const DESK=matchMedia("(min-width:901px)");DESK.addEventListener("change",applyLook);   // PC에서는 창 테두리도 상단 바 색으로
function saveLook(ch){const l=store.get("look",{})||{};store.set("look",{...l,...ch});applyLook();}
/* 기기에 글꼴이 있는지: 서로 다른 두 대체 글꼴과 폭을 비교 */
function hasFont(f){if(!f)return true;const x=document.createElement("canvas").getContext("2d"),t="가나다라마 ABCiiiWWW 0123",w=s=>{x.font="40px "+s;return x.measureText(t).width;};return ["monospace","serif"].some(b=>w(`"${f}",${b}`)!==w(b));}
function lookWarn(c){const out=[];for(const k in c)if(k!=="상단바"&&contrast(c[k],"#ffffff")<1.9)out.push(`‘${k}’ 색이 너무 연해서 흰 바탕에서 잘 안 보여요.`);
  const near=(a,b)=>{const x=rgbOf(c[a]),y=rgbOf(c[b]);return Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2])<70;};
  [["수입","지출"],["지출","저축"],["수입","저축"],["__A__","__B__"],["__B__","공통"],["__A__","공통"]].forEach(([a,b])=>{if(near(a,b))out.push(`‘${a}’와 ‘${b}’ 색이 비슷해서 그래프에서 구분하기 어려워요.`);});return out;}
/* 창 맨 윗줄: Edge에 앱으로 설치하면 제목 줄 자리까지 가계부가 그린다 */
let INST=null;const WCO=navigator.windowControlsOverlay;
addEventListener("beforeinstallprompt",e=>{e.preventDefault();INST=e;renderWin();
  if(location.hash==="#install"){location.hash="";let n=0;const t=setInterval(()=>{if($(".wt")||++n>60){clearInterval(t);if($(".wt")){goTo("settings:look");setTimeout(()=>{const w=$("#lkWin");if(w)w.scrollIntoView({block:"center"});},300);}}},100);}});addEventListener("appinstalled",()=>{INST=null;renderWin();});
if(WCO)WCO.addEventListener("geometrychange",()=>{if($("#lkWin"))renderWin();});
async function renderWin(){const el=$("#lkWin");if(!el||location.hostname!=="localhost"||!DESK.matches)return;let on=false;try{on=(await api("/api/win")).installed;}catch(e){return;}
  const done=WCO&&WCO.visible,[t,b]=done?["창 맨 윗줄까지 가계부 화면으로 쓰고 있어요",""]:on?["설치됐어요. 이 창을 닫고 바탕화면의 가계부 아이콘으로 다시 열면 적용돼요",""]:INST?["Edge에 앱으로 설치하면 흰 제목 줄 자리까지 가계부 화면으로 쓸 수 있어요","앱 설치"]:["Edge에 앱으로 설치하면 제목 줄과 화면탭이 한 줄로 합쳐져요. 설치 화면은 Edge의 새 탭에서 열려요","설치 화면 열기"];
  if(!el.isConnected)return;el.hidden=false;el.innerHTML=`<div class="chead"><div><h2>창 맨 윗줄</h2><div class="sub">${t}</div></div>${b?`<button class="btn primary" id="lkInst">${b}</button>`:""}</div>`;
  if(b)$("#lkInst").onclick=async()=>{if(INST){const p=INST;INST=null;await p.prompt();await p.userChoice;setTimeout(renderWin,1500);}else{try{await api("/api/win/open",{});}catch(e){toast(e.message,{bad:true});}}};}
function renderLook(){const el=$("#lookBox");if(!el)return;const l=getLook(),custom=l.font&&!LFONT.some(f=>f[0]===l.font),warn=lookWarn(l.c);
  el.innerHTML=`<div class="card"><div class="chead"><div><h2>디자인 모드</h2><div class="sub">이 기기에만 적용돼요. 휴대폰과 PC를 다르게 쓸 수 있어요</div></div></div>
      <div class="modes">${Object.entries(LOOKS).map(([k,m])=>`<button class="mode ${l.mode===k?"on":""}" data-m="${k}" aria-pressed="${l.mode===k}"><span class="mini ${k}" aria-hidden="true"><i></i><b></b><b></b><b></b><u></u></span><strong>${m.name}</strong><small>${m.desc}</small></button>`).join("")}</div></div>
    <div class="card"><div class="chead"><div><h2>메뉴 위치</h2><div class="sub">PC처럼 넓은 화면에만 적용돼요</div></div></div><div class="seg" id="lkLay">${Object.entries(LAYOUTS).map(([k,n])=>`<button data-l="${k}" class="${layout()===k?"on":""}">${n}</button>`).join("")}</div></div>
    <div class="card" id="lkWin" hidden></div>
    <div class="grid g2"><div class="card"><div class="chead"><div><h2>색상</h2><div class="sub">‘${LOOKS[l.mode].name}’ 모드의 색이에요. 네모를 눌러 고르세요</div></div><button class="btn sm" id="lkReset">기본색으로</button></div>
      <div class="cols">${Object.keys(l.c).map(k=>`<label class="colr"><input type="color" data-k="${k}" value="${l.c[k]}"><span>${k==="강조"?"강조 (버튼·메뉴)":k==="상단바"?"상단 바 (창 테두리)":k}</span></label>`).join("")}</div>
      ${warn.length?`<div class="note lkwarn">${warn.map(esc).join("<br>")}</div>`:""}</div>
    <div class="card"><div class="chead"><div><h2>글꼴과 크기</h2><div class="sub">이 기기에 설치된 글꼴만 적용돼요</div></div></div>
      <label class="f">글꼴<select class="inp" id="lkFont">${LFONT.map(([f,n])=>{const ok=hasFont(f);return `<option value="${f}" ${l.font===f?"selected":""} ${ok?"":"disabled"}>${n}${ok?"":" - 이 기기에 없음"}</option>`;}).join("")}<option value="*" ${custom?"selected":""}>직접 입력</option></select></label>
      <label class="f" id="lkOwn" style="margin-top:12px" ${custom?"":"hidden"}>글꼴 이름<input class="inp" id="lkFontName" placeholder="예: 나눔스퀘어" value="${custom?esc(l.font):""}"></label>
      <div class="lbl" style="margin-top:16px">글자 크기</div><div class="seg" id="lkSize">${LSIZE.map(([v,n])=>`<button data-z="${v}" class="${l.size===v?"on":""}">${n}</button>`).join("")}</div>
      <p class="lksample">이번 달 남은 돈 <b class="num">1,234,567원</b></p></div></div>`;
  renderWin();
  $$("#lookBox .mode").forEach(b=>b.onclick=()=>{saveLook({mode:b.dataset.m});renderLook();});
  $$("#lookBox [data-k]").forEach(i=>i.onchange=()=>{const n=getLook();saveLook({c:{...n.all,[n.mode]:{...(n.all[n.mode]||{}),[i.dataset.k]:i.value}}});renderLook();});
  $$("#lkLay button").forEach(b=>b.onclick=()=>{saveLook({lay:b.dataset.l});render();});
  $("#lkReset").onclick=()=>{const n=getLook(),a={...n.all};delete a[n.mode];saveLook({c:a});renderLook();toast("기본색으로 되돌렸어요");};
  $("#lkFont").onchange=e=>{if(e.target.value==="*"){$("#lkOwn").hidden=false;$("#lkFontName").focus();return;}saveLook({font:e.target.value});renderLook();};
  $("#lkFontName").onchange=e=>{const f=cleanFont(e.target.value);if(!f)return;if(!hasFont(f)){toast(`‘${f}’ 글꼴을 이 기기에서 찾지 못했어요`,{bad:true});return;}saveLook({font:f});renderLook();toast("글꼴을 바꿨어요");};
  $$("#lkSize button").forEach(b=>b.onclick=()=>{saveLook({size:+b.dataset.z});renderLook();});}

/* ================= Claude 채팅 (이 PC에서만, 조회 전용) ================= */
let CHAT=[],chatBusy=false;
const CHATQ=["이번 달 지출에서 눈에 띄는 점은?","지난달보다 많이 쓴 분류는?","저축을 늘리려면 어디를 줄이면 좋을까?"];
/* 답변의 굵게·목록만 HTML로 바꾼다(나머지는 모두 글자로 처리) */
function chatHTML(t){const b=s=>esc(s).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>");let h="",ul=false;
  for(const l of String(t).split(/\r?\n/)){const m=l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);if(m){if(!ul){h+="<ul>";ul=true;}h+=`<li>${b(m[1])}</li>`;}else{if(ul){h+="</ul>";ul=false;}if(l.trim())h+=`<p>${b(l.replace(/^#+\s*/,""))}</p>`;}}return h+(ul?"</ul>":"");}
const WIDE=matchMedia("(min-width:1500px)"),chatDock=()=>layout()==="chat"&&!!META.chat&&WIDE.matches;let wasDock=false;   // 넓은 화면에서는 채팅을 오른쪽에 붙여 둔다
WIDE.addEventListener("change",()=>{if(SET)renderChat();});
function renderChat(){const el=$("#chat"),dock=chatDock();if(dock)el.hidden=false;else if(wasDock)el.hidden=true;wasDock=dock;el.classList.toggle("dock",dock);$("#askBtn").hidden=!META.chat||!el.hidden;if(el.hidden)return;
  el.innerHTML=`<header><b>Claude에게 묻기</b><span class="sp"></span>${CHAT.length?'<button class="btn sm ghost" id="chNew">새 대화</button>':""}<button class="x" id="chX" aria-label="닫기">✕</button></header>
    <div class="msgs" id="chMsgs" aria-live="polite">${CHAT.length?"":`<p class="muted">가계부 기록을 보고 답해요. 내역을 고치지는 못해요.</p><div class="qs">${CHATQ.map(q=>`<button class="chip">${q}</button>`).join("")}</div>`}
      ${CHAT.map(m=>`<div class="m ${m.r==="u"?"me":m.r==="e"?"er":"ai"}">${m.r==="u"?esc(m.t):m.r==="e"?esc(m.t):chatHTML(m.t)}</div>`).join("")}${chatBusy?'<div class="m ai wait">기록을 살펴보는 중이에요…</div>':""}</div>
    <form id="chForm"><textarea class="inp" id="chQ" rows="2" maxlength="1000" placeholder="예: 이번 달 식비가 왜 늘었어?" aria-label="질문"></textarea><button class="btn primary" ${chatBusy?"disabled":""}>보내기</button></form>
    <p class="chnote">질문할 때 ${periodLabel()} 내역과 월별 합계가 Anthropic으로 전송돼요. 답이 틀릴 수 있으니 중요한 숫자는 내역에서 확인하세요.</p>`;
  $("#chX").onclick=()=>{if(chatDock())return;el.hidden=true;renderChat();$("#askBtn").focus();};if($("#chNew"))$("#chNew").onclick=()=>{if(chatBusy)return;CHAT=[];renderChat();$("#chQ").focus();};
  $$("#chat .qs button").forEach(b=>b.onclick=()=>askClaude(b.textContent));
  $("#chForm").onsubmit=e=>{e.preventDefault();askClaude($("#chQ").value);};$("#chQ").onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();askClaude(e.target.value);}if(e.key==="Escape")$("#chX").click();};
  const ms=$("#chMsgs"),last=ms.querySelector(".m:last-of-type");ms.scrollTop=chatBusy||!last?ms.scrollHeight:Math.max(0,last.offsetTop-ms.offsetTop-70);}
async function askClaude(q){q=(q||"").trim();if(!q||chatBusy)return;const history=CHAT.filter(m=>m.r!=="e").map(m=>({r:m.r,t:m.t}));CHAT.push({r:"u",t:q});chatBusy=true;renderChat();
  try{const r=await api("/api/chat",{q,history,year:ui.year,month:ui.month});CHAT.push({r:"a",t:r.text});}catch(e){CHAT.push({r:"e",t:e.message});}
  chatBusy=false;const keep=$("#chQ")?$("#chQ").value:"";renderChat();if($("#chQ")){$("#chQ").value=keep;$("#chQ").focus();}}

/* ================= 홈 ================= */
/* 하루 사용 가능 금액: 평소 월수입(중앙값) − 이번 달 지출·저축 − 남은 고정 지출·저축을 남은 날로 나눈다.
   퇴직금처럼 한 번뿐인 수입으로 부풀지 않게 하려는 것. 비교할 기록이 없으면 이번 달 수입을 쓴다. */
function dailySay(a){
  if(!ui.month)return a.n?`들어온 돈에서 쓴 돈과 모은 돈을 뺀 금액이에요`:"이 기간에는 기록이 없어요";
  const cur=META.today.slice(0,7);if(ymOf(ui.year,ui.month)!==cur)return a.n?`들어온 돈에서 쓴 돈과 모은 돈을 뺀 금액이에요`:"이 달에는 기록이 없어요";
  const day=+META.today.slice(8),dim=new Date(ui.year,ui.month,0).getDate(),left=dim-day+1,u=usualIncome(()=>true),base=u.v||a.수입;if(!base)return "수입을 기록하면 하루에 쓸 수 있는 금액을 알려드려요";
  const due=sum(REC.filter(r=>r.active&&T(r)!=="수입"&&Math.min(r.day,dim)>day&&(!r.end_ym||r.end_ym>=cur)&&r.start_ym<=cur)),room=base-a.지출-a.저축-due;
  return room>0?`${u.v?"평소 월수입으로 보면 ":""}남은 ${left}일 동안 <b>하루 ${N(Math.floor(room/left/1000)*1000)}원</b>까지 쓸 수 있어요`:`${u.v?"평소 월수입":"이번 달 수입"}보다 <b class="up">${N(-room)}원</b> 더 쓰게 돼요${due?" (남은 고정지출 포함)":""}`;}
function dayBars(p){
  const ex=p.filter(r=>T(r)==="지출"),n=ui.month?new Date(ui.year,ui.month,0).getDate():12,v=Array(n).fill(0),pre=ymOf(ui.year,ui.month||1);
  ex.forEach(r=>v[(ui.month?+r.date.slice(8):+r.date.slice(5,7))-1]+=r.amount);const mx=Math.max(...v,1),top=v.indexOf(Math.max(...v));
  return `<div class="bars">${v.map((x,i)=>{const d=ui.month?pre+"-"+pad(i+1):"",fut=ui.month?d>META.today:ymOf(ui.year,i+1)>META.today.slice(0,7),lab=ui.month?`${i+1}일`:`${i+1}월`,now=ui.month?d===META.today:ymOf(ui.year,i+1)===META.today.slice(0,7);
    return `<button ${ui.month?`data-d="${d}"`:`data-m="${i+1}"`} class="${fut?"fut":""}${now?" now":""}" ${fut?"disabled":""} title="${lab} ${won(x)}" aria-label="${lab} 쓴 돈 ${won(x)}">${i===top&&x>0?`<em class="num">${short(x)}</em>`:""}<i style="height:${(fut?3:x>0?Math.max(2,x/mx*118):0).toFixed(1)}px"></i><span class="${!ui.month||i%7===0||now?"":"hid"}${now?"":" reg"}">${ui.month?i+1:lab}</span></button>`;}).join("")}</div>`;}

function renderDash(){
  const p=P(),a=agg(p),[py,pm]=prevPeriod(),pp=CX.filter(r=>inP(r,py,pm)),b=agg(pp);
  const prevName=ui.month?"지난달":"작년";
  const over=a.bal<0,pct=v=>a.수입>0?`수입의 ${Math.round(v/a.수입*100)}%`:"";
  const leg=(k,cls,v,d,f,x="")=>`<button class="${x}" data-t="${f}"><span class="k"><i class="${cls}"></i>${k}</span><span class="v num">${N(v)}</span><span class="d">${d}</span></button>`;
  const vs=(c,p0)=>b.n&&p0?prevName+" 대비 "+delta(c,p0):"";
  const hero=`<section class="hero"><div class="left"><div class="lead">${ui.month?(ymOf(ui.year,ui.month)===META.today.slice(0,7)?"이번 달":periodLabel()):periodLabel()} ${over?"모자란 돈":"남은 돈"}</div>
      <div class="big num${over?" neg":""}">${over?"−":""}${N(Math.abs(a.bal))}</div><div class="say">${dailySay(a)}</div></div>
    <div class="trio">${leg("들어온 돈","t-수입",a.수입,[vs(a.수입,b.수입),"<u>수입 분석 보기</u>"].filter(Boolean).join("<br>"),"수입","heroin")}${leg("쓴 돈","t-지출",a.지출,[pct(a.지출),vs(a.지출,b.지출)].filter(Boolean).join("<br>"),"지출")}${leg("모은 돈","t-저축",a.저축,[pct(a.저축),vs(a.저축,b.저축)].filter(Boolean).join("<br>"),"저축")}</div></section>
  <section class="days"><h2>${ui.month?"하루하루 쓴 돈":"달마다 쓴 돈"}</h2>${dayBars(p)}</section>`;
  const cats=groupSum(p.filter(r=>T(r)==="지출"),r=>r.cat), prevCat=new Map(groupSum(pp.filter(r=>T(r)==="지출"),r=>r.cat));
  const catItems=cats.map(([n,v])=>({name:n,val:v,mark:prevCat.get(n)||0,markLabel:prevName+" "+won(prevCat.get(n)||0),
    sub:(a.지출>0?Math.round(v/a.지출*100)+"%":"")+(prevCat.get(n)?" · "+delta(v,prevCat.get(n)):""),click:()=>drill({cat:n})}));
  $("#view").innerHTML=clNotice()+hero+`
  <div class="grid g2">
    <div class="card"><div class="chead"><div><h2>어디에 썼나</h2><div class="sub">세로선은 ${prevName} 금액 · 누르면 내역으로 이동</div></div></div><div id="catRank"></div></div>
    <div class="card"><div class="chead"><div><h2>최근 내역</h2></div><button class="btn sm" id="goLedger">전체 보기</button></div><div id="recent"></div></div>
  </div>
  <div class="grid g2">
    <div class="card"><div class="chead"><div><h2>살펴볼 점</h2><div class="sub">${periodLabel()} 기록에서 자동으로 뽑았어요</div></div></div><ul class="insights" id="ins"></ul></div>
    <div class="card"><div class="chead"><div><h2>누가 얼마나</h2><div class="sub">내역의 ‘누구’ 기준</div></div></div><div class="people" id="people"></div></div>
  </div>
  <div class="grid g2">
    <div class="card"><div class="chead"><div><h2>예산과 목표</h2><div class="sub" id="budSub"></div></div><button class="btn sm" id="goGoal">목표 설정</button></div><div id="budget"></div></div>
    <div class="card"><div class="chead"><div><h2>${ui.year}년 월별 흐름</h2><div class="sub">막대를 누르면 그 달로 이동</div></div></div><div class="cv"><canvas id="cTrend"></canvas></div></div>
  </div>`;
  if($("#clNote"))$("#clNote").onclick=()=>{if(CL.loose.length===0)ui.cwho=PEOPLE.find(u=>CL.people[u].rows.some(x=>x.st==="new"));go("collect");};
  $$(".days button").forEach(x=>x.onclick=()=>{if(x.dataset.d){drill({type:"지출"});flt.day=x.dataset.d;render();}else{ui.month=+x.dataset.m;render();}});
  $$(".hero button[data-t]").forEach(x=>x.onclick=()=>{if(x.dataset.t==="수입"){ui.atab="inc";ui.aperson="전체";go("analysis");}else drill({type:x.dataset.t});});
  $("#catRank").innerHTML=rankHTML(catItems,{empty:"이 기간 지출이 없어요"});bindRank("#catRank",catItems);
  $("#ins").innerHTML=insHTML(insights(p,a,pp,b));
  $("#people").innerHTML=USERS.map(u=>{const x=agg(p.filter(r=>r.user===u)),px=agg(pp.filter(r=>r.user===u));
    return `<button class="person" data-u="${u}"><span class="who"><i class="u-${u}"></i>${u}</span><div class="big num">${N(x.지출)}</div>
      <div class="small muted">지출 ${px.지출?delta(x.지출,px.지출):""}</div><dl><dt>수입</dt><dd class="num">${N(x.수입)}</dd><dt>저축</dt><dd class="num">${N(x.저축)}</dd><dt>건수</dt><dd>${x.n}건</dd></dl></button>`;}).join("");
  $$("#people .person").forEach(x=>x.onclick=()=>drill({user:x.dataset.u}));
  renderBudget(p,a);
  const yr=CX.filter(r=>r.date.startsWith(ui.year+"-"));
  chart("cTrend",{type:"bar",months:mspan(ui.year),data:{labels:MLAB,datasets:[
    bar("수입",monthly(yr.filter(r=>T(r)==="수입"),ui.year),COL.수입),bar("지출",monthly(yr.filter(r=>T(r)==="지출"),ui.year),COL.지출),bar("저축",monthly(yr.filter(r=>T(r)==="저축"),ui.year),COL.저축)]},
    options:{onClick:(e,els)=>{if(els.length){ui.month=els[0].index+mspan(ui.year)[0];render();}}}});
  const rec=[...TX].sort((x,y)=>(y.date+y.created).localeCompare(x.date+x.created)).slice(0,7);
  $("#recent").innerHTML=rec.length?`<div class="txlist">${rec.map(r=>txRow(r,{noCheck:true,date:true})).join("")}</div>`:`<div class="empty">아직 내역이 없어요. ‘내역 추가’로 첫 줄을 적어보세요.</div>`;
  bindTxRows("#recent");
  $("#goGoal").onclick=()=>{ui.setTab="goal";go("settings");};
  $("#goLedger").onclick=()=>go("ledger");
}
const insHTML=a=>a.map(x=>`<li><span class="ic ${x[0]}">${x[0]==="warn"?"!":x[0]==="ok"?"✓":"i"}</span><span>${x[1]}</span></li>`).join("");
function insights(p,a,pp,b){
  const out=[],cur=META.today.slice(0,7),isCur=ui.month&&ymOf(ui.year,ui.month)===cur;
  if(!a.n)return [["info","이 기간에는 기록이 없어요. 오른쪽 위 ‘내역 추가’나 내역 탭의 ‘붙여넣기 등록’으로 시작하세요."]];
  if(a.수입>0)out.push([a.rate>=(SET.goals.saving_pct||0)/100?"ok":"warn",`저축률 <b>${Math.round(a.rate*100)}%</b>${a.rate>=(SET.goals.saving_pct||0)/100?` (목표 ${SET.goals.saving_pct||0}%)`:`로 목표 ${SET.goals.saving_pct}%에 못 미쳐요`}. 수입 ${won(a.수입)} 중 ${won(a.저축)}을 모았어요.`]);
  if(SET.goals.year_saving>0&&ui.year===+META.today.slice(0,4)){const ys=yearSaving(ui.year),yg=SET.goals.year_saving;
    if(ys.total<yg)out.push([ys.proj>=yg?"ok":"warn",`올해 저축 목표 ${won(yg)} 중 <b>${Math.round(ys.total/yg*100)}%</b> 달성. 최근 속도면 연말에 약 <b>${short(ys.proj)}원</b>${ys.proj>=yg?"으로 목표를 넘겨요.":`으로 ${short(yg-ys.proj)}원 모자라요.`}`]);
    else out.push(["ok",`올해 저축 목표 ${won(yg)}을 이미 달성했어요 (현재 ${won(ys.total)}).`]);}
  if(a.bal<0)out.push(["warn",`지출과 저축이 수입보다 <b>${won(-a.bal)}</b> 많아요. 모자란 만큼은 기존 잔고에서 나간 돈입니다.`]);
  if(ui.month){
    // 분류별: 직전 3개월 평균 대비
    const prevYms=[];let y=ui.year,m=ui.month;for(let i=0;i<3;i++){m--;if(m<1){m=12;y--;}prevYms.push(ymOf(y,m));}
    const have=prevYms.filter(k=>CX.some(r=>r.date.startsWith(k)));
    if(have.length){const avg=new Map();CX.filter(r=>T(r)==="지출"&&have.includes(r.date.slice(0,7))).forEach(r=>avg.set(r.cat,(avg.get(r.cat)||0)+r.amount/have.length));
      const curC=new Map(groupSum(p.filter(r=>T(r)==="지출"),r=>r.cat));
      const diffs=[...new Set([...avg.keys(),...curC.keys()])].map(c=>[c,(curC.get(c)||0)-(avg.get(c)||0),avg.get(c)||0]);
      diffs.filter(d=>d[1]>=50000&&d[1]>d[2]*.3).sort((x,y)=>y[1]-x[1]).slice(0,3).forEach(d=>out.push(["warn",`<b>${esc(d[0])}</b>가 최근 ${have.length}개월 평균보다 <b>${won(d[1])}</b> 많아요 (평균 ${won(d[2])}).`]));
      if(!isCur)diffs.filter(d=>d[1]<=-50000&&-d[1]>d[2]*.3).sort((x,y)=>x[1]-y[1]).slice(0,1).forEach(d=>out.push(["ok",`<b>${esc(d[0])}</b>는 평균보다 ${won(-d[1])} 줄었어요.`]));}
    if(isCur){const day=+META.today.slice(8,10),dim=new Date(ui.year,ui.month,0).getDate();
      if(day>=5&&a.지출>0)out.push(["info",`이 속도면 월말 지출은 약 <b>${won(a.지출/day*dim)}</b>로 예상돼요${b.지출?` (지난달 ${won(b.지출)})`:""}.`]);
      const due=REC.filter(r=>r.active&&T(r)==="지출"&&Math.min(r.day,dim)>day&&(!r.end_ym||r.end_ym>=cur)&&r.start_ym<=cur);
      if(due.length)out.push(["info",`이번 달 남은 고정지출 ${due.length}건, <b>${won(sum(due))}</b>이 자동 등록될 예정이에요.`]);}
  }else{const ms=[...monthsWithData(ui.year)].sort((x,y)=>x-y);if(ms.length){const ex=ms.map(m=>[m,agg(CX.filter(r=>inP(r,ui.year,m))).지출]).sort((x,y)=>y[1]-x[1]);
      out.push(["info",`기록된 ${ms.length}개월의 월평균 지출은 <b>${won(a.지출/ms.length)}</b>, 월평균 저축은 <b>${won(a.저축/ms.length)}</b>입니다.`]);
      if(ex.length>1)out.push(["info",`지출이 가장 많았던 달은 <b>${ex[0][0]}월</b>(${won(ex[0][1])}), 가장 적었던 달은 <b>${ex[ex.length-1][0]}월</b>(${won(ex[ex.length-1][1])})이에요.`]);}}
  const ac=SET.goals.allowance.cat;USERS.forEach(u=>{const lim=(SET.goals.allowance.amounts[u]||0)*periodMonths();if(!lim)return;
    const sp=sum(p.filter(r=>r.user===u&&r.cat===ac&&T(r)==="지출"));if(sp>lim)out.push(["warn",`${u} 용돈이 한도보다 <b>${won(sp-lim)}</b> 초과됐어요.`]);});
  const big=p.filter(r=>T(r)==="저축"&&a.저축>0&&r.amount>=3000000&&r.amount>a.저축*.5)[0];
  if(big)out.push(["info",`저축에 큰 금액 한 건(${esc(big.memo||big.sub)} ${won(big.amount)})이 들어 있어요. 통장 간 이동이라면 내역에서 ‘통계에서 제외’로 표시할 수 있어요.`]);
  return out.slice(0,6);
}
function renderBudget(p,a){
  const bi=baseIncome(),pm=periodMonths();
  $("#budSub").textContent=bi.v?`기준 월소득 ${won(bi.v)}${bi.auto?" (최근 3개월 평균 자동)":""}${pm>1?` × ${pm}개월`:""}`:"수입 기록이 쌓이면 자동으로 기준이 잡혀요";
  const acts=new Map(groupSum(p.filter(r=>T(r)==="지출"),r=>r.cat)),items=[];
  const g=SET.goals,yg=g.year_saving||0;
  if(yg>0){const ys=yearSaving(ui.year),need=ys.left>0?Math.max(0,(yg-ys.total)/ys.left):0;
    items.push({name:`${ui.year}년 저축`,val:ys.total,cap:Math.max(yg,ys.total,ys.proj),mark:yg,markLabel:"연간 목표 "+won(yg),cls:"sav",
      sub:ys.total>=yg?`연간 목표 ${short(yg)} 달성`:ys.isCur?`목표 ${short(yg)} · 연말 예상 ${short(ys.proj)}${need?` · 남은 ${ys.left}개월 월 ${short(need)} 필요`:""}`:`목표 ${short(yg)} · ${short(yg-ys.total)} 부족`,click:()=>{drill({type:"저축"},0);}});}
  if(g.emergency.amount>0){const ev=emergencyNow(),ea=g.emergency.amount;
    items.push({name:"비상금",val:ev,cap:Math.max(ea,ev),mark:ea,markLabel:"목표 "+won(ea),cls:"sav",sub:ev>=ea?`목표 ${short(ea)} 달성`:`목표 ${short(ea)} · ${short(ea-ev)} 남음`,click:()=>{drill({type:"저축",cat:(SET.cats.find(c=>c.type==="저축"&&c.subs.includes(g.emergency.sub))||{}).name||"",sub:g.emergency.sub},0);}});}
  const st=savingTarget();
  if(st>0)items.push({name:ui.month?`${ui.month}월 저축`:"저축",val:a.저축,cap:Math.max(st,a.저축),mark:st,markLabel:"목표 "+won(st),cls:"sav",sub:a.저축>=st?`목표 ${short(st)} 달성`:`목표까지 ${short(st-a.저축)}`,click:()=>drill({type:"저축"})});
  SET.cats.filter(c=>c.type==="지출"&&(SET.goals.cat_pct[c.name]||0)>0).forEach(c=>{const t=catTarget(c.name),v=acts.get(c.name)||0;if(!t)return;
    items.push({name:c.name,val:v,cap:Math.max(t,v),mark:t,markLabel:"한도 "+won(t),cls:v>t?"over":v>t*.85?"near":"neutral",sub:v>t?`<span class="up">한도 ${short(t)} · ${short(v-t)} 초과</span>`:`한도 ${short(t)} · ${short(t-v)} 남음`,click:()=>drill({cat:c.name})});});
  const ac=SET.goals.allowance.cat;USERS.forEach(u=>{const lim=(SET.goals.allowance.amounts[u]||0)*pm;if(!lim)return;const v=sum(p.filter(r=>r.user===u&&r.cat===ac&&T(r)==="지출"));
    items.push({name:u+" 용돈",dot:COL[u],val:v,cap:Math.max(lim,v),mark:lim,markLabel:"한도 "+won(lim),cls:v>lim?"over":v>lim*.85?"near":"neutral",sub:v>lim?`<span class="up">${short(v-lim)} 초과</span>`:`${short(lim-v)} 남음`,click:()=>drill({user:u,cat:ac})});});
  $("#budget").innerHTML=rankHTML(items,{empty:"설정에서 연간 저축 목표, 비상금 목표, 분류별 한도를 정하면 여기서 진행 상황을 볼 수 있어요."});bindRank("#budget",items);
}

/* ================= 내역 ================= */
function fmtAmt(r){const t=T(r),a=r.amount;if(t==="수입")return {c:"a-수입",s:(a<0?"−":"+")+N(Math.abs(a))};
  if(t==="저축")return {c:"",s:N(a),k:"저축"};if(a<0)return {c:"a-환급",s:"+"+N(-a),k:"환급"};return {c:"",s:N(a)};}
function txRow(r,o={}){const f=fmtAmt(r),sel=selected.has(r.id);
  return `<div class="tx${o.noCheck?" nock":""}${sel?" sel":""}${r.excl?" excl":""}" data-id="${r.id}">${o.noCheck?"":`<span class="ck"><input type="checkbox" ${sel?"checked":""} aria-label="${esc(r.memo||r.sub||r.cat)} 선택"></span>`}
    <div style="min-width:0"><button class="t1 txopen">${esc(r.memo||r.sub||r.cat)}${r.rid?'<span class="tag">고정</span>':""}${r.excl?'<span class="tag">통계 제외</span>':""}</button>
    <div class="t2">${o.date?`${+r.date.slice(5,7)}/${+r.date.slice(8)} · `:""}${esc(r.cat)}${r.sub?" › "+esc(r.sub):""}${r.pay?" · "+esc(r.pay):""}</div></div>
    <span class="who whocol"><i class="u-${r.user}"></i>${r.user}</span>
    <div class="amt ${f.c}">${f.s}<small>${f.k||""}<span class="who whosm"><i class="u-${r.user}"></i>${r.user}</span></small></div></div>`;}
function bindTxRows(root){$$(root+" .tx").forEach(el=>{const id=el.dataset.id;
  el.onclick=e=>{if(e.target.closest(".ck")||(ui.sel&&root==="#ledger")){const cb=el.querySelector("input");if(e.target!==cb)cb.checked=!cb.checked;cb.checked?selected.add(id):selected.delete(id);el.classList.toggle("sel",cb.checked);renderBulk();return;}openEntry(TX.find(r=>r.id===id));};});}
const LCOL=[{k:"date",label:"날짜",num:true,get:r=>r.date+r.created,sl:["오래된 날짜부터","최근 날짜부터"]},{k:"memo",label:"내용",get:r=>r.memo||r.sub||r.cat},{k:"type",label:"구분",get:T,order:["수입","지출","저축"]},{k:"cat",label:"분류",get:r=>r.cat},{k:"sub",label:"세부항목",get:r=>r.sub},{k:"pay",label:"거래수단",get:r=>r.pay},{k:"user",label:"담당자",get:r=>r.user,order:USERS},{k:"amount",label:"금액",num:true,get:r=>r.amount,sl:["작은 금액부터","큰 금액부터"]}];
const LS={get f(){return flt;},q:"",get sort(){return flt.sort;},set sort(v){flt.sort=v;}};   // 머리글 필터가 내역 필터(flt)를 그대로 쓴다
const ledgerBase=noDay=>{const q=flt.q.trim().toLowerCase();return TX.filter(r=>inP(r,ui.year,ui.month)&&(noDay||!flt.day||r.date===flt.day)&&(!q||[r.memo,r.sub,r.cat,r.pay,r.user,String(r.amount)].some(s=>(s||"").toLowerCase().includes(q))));};
const ledgerRows=noDay=>fRows(LS,LCOL,ledgerBase(noDay).sort((x,y)=>(y.date+y.created).localeCompare(x.date+x.created)));
/* 넓으면 칸으로 나눈 한 줄, 좁으면 두 줄로 보이는 행 (내역·고정지출 공용) */
function lineRow(r,o){const f=fmtAmt(r),c=(v,k="")=>`<span class="c ${k}" title="${esc(v)}">${esc(v)}</span>`,who=`<i class="u-${r.user}"></i>${r.user}`;
  return `<div class="tx lx${o.lead?"":" nock"}${o.cls||""}" ${o.attr}>${o.lead||""}${c(o.first)}<div style="min-width:0"><button class="t1 txopen">${esc(r.memo||r.sub||r.cat)}${o.tags||""}</button><div class="t2">${o.t2?esc(o.t2)+" · ":""}${esc(r.cat)}${r.sub?" › "+esc(r.sub):""}${r.pay?" · "+esc(r.pay):""}</div></div>
    ${c(T(r))}${c(r.cat)}${c(r.sub)}${c(r.pay)}<span class="who whocol">${who}</span>${o.extra!=null?c(o.extra):""}<div class="amt ${f.c}">${f.s}<small><b class="kd">${f.k||""}</b><span class="who whosm">${who}</span></small></div></div>`;}
function renderLedger(){
  const act=LCOL.filter(c=>!c.num&&flt[c.k]&&flt[c.k].length),any=act.length||flt.q||flt.day;tabSync();
  $("#view").innerHTML=`
  <div class="toolbar"><input class="inp search" id="q" type="search" placeholder="내용·분류·금액 검색" value="${esc(flt.q)}">
    <div class="seg sm" id="lmode"><button data-m="list" class="${ui.ledgerMode==="list"?"on":""}">목록</button><button data-m="cal" class="${ui.ledgerMode==="cal"?"on":""}">달력</button></div>
    <button class="btn" id="pasteBtn">붙여넣기 등록</button><button class="btn" id="xlBtn">엑셀 올리기</button><button class="btn ghost" id="tplBtn">양식 받기</button><button class="btn monly${ui.sel?" primary":""}" id="selBtn">${ui.sel?"선택 끝내기":"여러 건 선택"}</button>${META.undo?`<button class="btn monly" id="undoM">되돌리기</button>`:""}</div>
  ${any?`<div class="fbar" id="fOn">${act.map(c=>`<button class="chip sm on" data-fx="${c.k}">${c.label}: ${esc([].concat(flt[c.k]).map(fname).join(", "))}<span class="x">✕</span></button>`).join("")}${flt.day?`<button class="chip sm on" data-fx="day">${flt.day.slice(5).replace("-","/")}<span class="x">✕</span></button>`:""}<button class="btn sm ghost" id="fClear">필터 지우기</button></div>`:""}
  <div id="calWrap"></div><div class="card ledger gtb${ui.sel?" selmode":""}" id="ledger"></div><div id="bulk"></div>`;
  const rows=ledgerRows();
  if(ui.ledgerMode==="cal"&&ui.month)renderCal();
  const a=agg(rows.filter(r=>!r.excl)),byDay=!flt.sort||flt.sort[0]==="date";
  let h=`<div class="sumstrip"><span>${periodLabel()}${flt.day?" "+(+flt.day.slice(8))+"일":""} ${rows.length}건</span><span>수입<b class="num">${N(a.수입)}</b></span><span>지출<b class="num">${N(a.지출)}</b></span><span>저축<b class="num">${N(a.저축)}</b></span>${act.length||flt.q?"":`<span>남은 돈<b class="num">${N(a.bal)}</b></span>`}</div>`;
  h+=fHead(LS,LCOL,"g",`<span class="ck"><input type="checkbox" id="ckAll" aria-label="보이는 내역 모두 선택" ${rows.length&&rows.every(r=>selected.has(r.id))?"checked":""}></span>`);
  if(!rows.length)h+=`<div class="empty">${TX.length?"조건에 맞는 내역이 없어요.":"아직 내역이 없어요. ‘내역 추가’ 또는 ‘붙여넣기 등록’으로 시작하세요."}</div>`;
  let cur="";for(const r of rows){const md=`${+r.date.slice(5,7)}/${+r.date.slice(8)}`;if(byDay&&r.date!==cur){cur=r.date;const da=agg(rows.filter(x=>x.date===cur&&!x.excl)),dt=new Date(cur+"T00:00:00");
      h+=`<div class="day"><div>${+cur.slice(5,7)}월 ${+cur.slice(8)}일 ${DOW[dt.getDay()]}요일</div><span class="num">${TYPES.filter(k=>da[k]).sort((x,y)=>(y==="수입")-(x==="수입")).map(k=>`${k} ${N(da[k])}`).join(" · ")}</span></div>`;}
    h+=lineRow(r,{attr:`data-id="${r.id}"`,cls:(selected.has(r.id)?" sel":"")+(r.excl?" excl":""),lead:`<span class="ck"><input type="checkbox" ${selected.has(r.id)?"checked":""} aria-label="${esc(r.memo||r.sub||r.cat)} 선택"></span>`,first:md,t2:byDay?"":md,tags:(r.rid?'<span class="tag">고정</span>':"")+(r.excl?'<span class="tag">통계 제외</span>':"")});}
  $("#ledger").innerHTML=h;bindTxRows("#ledger");renderBulk();fBind("#ledger",LS,LCOL,ledgerBase(),renderLedger);
  $("#ckAll").onchange=e=>{rows.forEach(r=>e.target.checked?selected.add(r.id):selected.delete(r.id));renderLedger();};
  let qt;$("#q").oninput=e=>{clearTimeout(qt);qt=setTimeout(()=>{flt.q=e.target.value;const pos=e.target.selectionStart;renderLedger();const n=$("#q");n.focus();n.setSelectionRange(pos,pos);},220);};
  if($("#fClear"))$("#fClear").onclick=()=>{flt={...F0(),sort:flt.sort};renderLedger();};
  $$("#fOn [data-fx]").forEach(b=>b.onclick=()=>{flt[b.dataset.fx]="";renderLedger();});
  $$("#lmode button").forEach(b=>b.onclick=()=>{ui.ledgerMode=b.dataset.m;if(b.dataset.m==="cal"&&!ui.month)setMode("month");else{renderLedger();renderSide();navBadge();}});
  $("#selBtn").onclick=()=>{ui.sel=!ui.sel;if(!ui.sel)selected.clear();renderLedger();};if($("#undoM"))$("#undoM").onclick=()=>{if(confirm(`마지막 작업 ‘${META.undo}’을(를) 되돌릴까요?`))doUndo();};labelInputs();
  $("#pasteBtn").onclick=openPaste;$("#xlBtn").onclick=()=>$("#imFile").click();$("#tplBtn").onclick=()=>location.href="/api/template.xlsx?t="+Date.now();
}
const dual=n=>`<span class="lg">${N(n)}</span><span class="smn">${short(n)}</span>`;   // PC는 전체 금액, 휴대폰은 줄인 금액
function renderCal(){
  const y=ui.year,m=ui.month,first=new Date(y,m-1,1).getDay(),dim=new Date(y,m,0).getDate(),ym=ymOf(y,m);
  const by={};ledgerRows(true).filter(r=>!r.excl).forEach(r=>{const d=by[r.date]=by[r.date]||{수입:0,지출:0,저축:0};d[T(r)]+=r.amount;});
  let h=`<div class="card ledger" style="margin-bottom:12px"><div class="cal">`+DOW.map(d=>`<div class="dow">${d}</div>`).join("");
  for(let i=0;i<first;i++)h+=`<div class="cell"></div>`;
  for(let d=1;d<=dim;d++){const k=ym+"-"+pad(d),v=by[k]||{};
    h+=`<button class="cell${k===META.today?" today":""}${flt.day===k?" on":""}" data-d="${k}"><span class="dn">${d}</span>${v.지출?`<span class="e num">${dual(v.지출)}</span>`:""}${v.수입?`<span class="i num">+${dual(v.수입)}</span>`:""}${v.저축?`<span class="s num">저축 ${short(v.저축)}</span>`:""}</button>`;}
  $("#calWrap").innerHTML=h+`</div></div>`;
  $$("#calWrap button.cell").forEach(b=>b.onclick=()=>{flt.day=flt.day===b.dataset.d?"":b.dataset.d;renderLedger();});
}
function renderBulk(){if(!$("#bulk"))return;const n=selected.size;document.body.classList.toggle("bulking",n>0);$("#bulk").innerHTML=n?`<div class="bulk"><span>${n}건 선택</span><button class="btn sm" id="bSplit">1/N 나누기</button><button class="btn sm" id="bDel">삭제</button><button class="btn sm" id="bNone">선택 해제</button></div>`:"";
  if(!n)return;$("#bNone").onclick=()=>{selected.clear();ui.sel=false;renderLedger();};
  $("#bDel").onclick=()=>{const ids=[...selected];selected.clear();batch(ids,[],`${ids.length}건 삭제`);};
  $("#bSplit").onclick=()=>openSplit([...selected]);}

/* ---------- 시트 공통 ---------- */
function sheet(html,opt={}){const root=$("#sheetRoot");root.innerHTML=`<div class="scrim"><div class="sheet ${opt.wide?"wide":""}" role="dialog" aria-modal="true">${html}</div></div>`;
  const close=()=>{root.innerHTML="";document.removeEventListener("keydown",esc_);};const esc_=e=>{if(e.key==="Escape")close();};
  labelInputs(root);document.addEventListener("keydown",esc_);root.querySelector(".scrim").onmousedown=e=>{if(e.target.classList.contains("scrim"))close();};
  root.querySelectorAll("[data-close]").forEach(b=>b.onclick=close);return close;}
const sheetOpen=()=>!!$("#sheetRoot").firstChild;

/* ---------- 내역 추가 / 수정 ---------- */
let ES=null;
function history(){const m=new Map();for(const r of [...TX].sort((a,b)=>a.date.localeCompare(b.date))){if(!r.memo)continue;const k=r.memo+"|"+r.cat+"|"+r.sub;
    const o=m.get(k)||{memo:r.memo,cat:r.cat,sub:r.sub,n:0,amts:new Set(),users:{}};o.n++;o.amts.add(r.amount);o.pay=r.pay;o.last=r.date;o.amount=r.amount;o.users[r.user]=(o.users[r.user]||0)+1;m.set(k,o);}
  return [...m.values()];}
function openEntry(r,preset){
  const editing=!!(r&&r.id&&TX.some(x=>x.id===r.id));
  const lastUser=store.get("user","__A__"),lastPay=store.get("pay:"+lastUser,SET.pays[0]||"");
  ES=r?{...r,neg:r.amount<0,amount:Math.abs(r.amount)||"",type:T(r)}:{id:null,type:"지출",amount:"",neg:false,date:flt.day||(ui.month&&ymOf(ui.year,ui.month)!==META.today.slice(0,7)&&ui.view==="ledger"?ymOf(ui.year,ui.month)+"-01":todayStr()),
    user:lastUser,pay:lastPay,cat:"",sub:"",memo:"",excl:0,rid:"",...(preset||{})};
  ES.editing=editing;const H=history();
  const close=sheet(`<header><b>${editing?"내역 수정":"내역 추가"}</b><button class="x" data-close aria-label="닫기">✕</button></header>
  <div class="body">
    <div class="seg wide" id="eType">${TYPES.map(t=>`<button data-t="${t}">${t}</button>`).join("")}</div>
    <div><div class="amtbox"><span class="sign" id="eSign"></span><input id="eAmt" inputmode="numeric" autocomplete="off" placeholder="0" value="${ES.amount?N(ES.amount):""}"><span>원</span></div>
      <div class="quick" style="margin-top:8px">${[1000,5000,10000,50000,100000].map(v=>`<button class="chip sm" data-add="${v}">+${short(v)}</button>`).join("")}<button class="chip sm" id="eNeg">환불·환급</button></div></div>
    <div id="eFreqWrap"></div>
    <div><div class="lbl">분류</div><div class="chips" id="eCat"></div></div>
    <div id="eSubWrap"><div class="lbl">세부항목</div><div class="chips" id="eSub"></div></div>
    <div><div class="lbl">내용</div><input class="inp" id="eMemo" autocomplete="off" placeholder="예: 이마트 장보기" value="${esc(ES.memo)}"><div id="eSugg"></div></div>
    <div class="row2 whodate"><div><div class="lbl">누구</div><div class="seg wide" id="eUser">${USERS.map(u=>`<button data-u="${u}">${u}</button>`).join("")}</div></div>
      <div><div class="lbl">날짜</div><div style="display:flex;gap:6px"><input type="date" class="inp" id="eDate" value="${ES.date}"><button class="chip sm" id="eToday">오늘</button><button class="chip sm" id="eYest">어제</button></div></div></div>
    <div><div class="lbl">거래수단</div><div class="chips" id="ePay"></div></div>
    <label class="check"><input type="checkbox" id="eExcl" ${ES.excl?"checked":""}>통계에서 제외 (통장 간 이동, 카드대금 이체처럼 실제 수입·지출이 아닌 경우)</label>
  </div>
  <footer>${editing?`<button class="btn danger" id="eDel">삭제</button><button class="btn" id="eDup">복제</button><button class="btn" id="eRec">매월 반복</button>`:""}<span class="sp"></span>
    ${editing?"":`<button class="btn" id="eMore">저장하고 계속</button>`}<button class="btn primary" id="eSave">저장</button></footer>`);
  const paint=()=>{
    $$("#eType button").forEach(b=>b.classList.toggle("on",b.dataset.t===ES.type));
    $$("#eUser button").forEach(b=>b.classList.toggle("on",b.dataset.u===ES.user));
    $("#eSign").textContent=ES.neg?"−":"";$("#eNeg").classList.toggle("on",ES.neg);
    const cats=SET.cats.filter(c=>c.type===ES.type);if(!cats.some(c=>c.name===ES.cat)){ES.cat=cats.length===1?cats[0].name:"";ES.sub="";}
    $("#eCat").innerHTML=cats.map(c=>`<button class="chip ${c.name===ES.cat?"on":""}" data-c="${esc(c.name)}">${esc(c.name)}</button>`).join("");
    const subs=ES.cat?subsOf(ES.cat):[];$("#eSubWrap").hidden=!subs.length;
    $("#eSub").innerHTML=subs.map(s=>`<button class="chip sm ${s===ES.sub?"on":""}" data-s="${esc(s)}">${esc(s)}</button>`).join("");
    const pays=[...SET.pays].sort((a,b)=>(b.includes(ES.user)?1:0)-(a.includes(ES.user)?1:0));
    $("#ePay").innerHTML=pays.map(p=>`<button class="chip sm ${p===ES.pay?"on":""}" data-p="${esc(p)}">${esc(p)}</button>`).join("");
    $$("#eCat .chip").forEach(b=>b.onclick=()=>{ES.cat=b.dataset.c;ES.sub="";paint();});
    $$("#eSub .chip").forEach(b=>b.onclick=()=>{ES.sub=ES.sub===b.dataset.s?"":b.dataset.s;paint();});
    $$("#ePay .chip").forEach(b=>b.onclick=()=>{ES.pay=b.dataset.p;paint();});
    // 자주 쓰는 내역: 최근 120일, 이 사람 기준
    if(!editing){const since=new Date(Date.now()-120*864e5).toISOString().slice(0,10);
      const fq=H.filter(o=>o.last>=since&&o.n>=3&&(o.users[ES.user]||0)>0&&(catOf(o.cat)||{}).type===ES.type).sort((a,b)=>b.n-a.n).slice(0,8);
      $("#eFreqWrap").innerHTML=fq.length?`<div class="lbl">자주 쓰는 내역</div><div class="chips">${fq.map((o,i)=>`<button class="chip sm" data-f="${i}">${esc(o.memo)}</button>`).join("")}</div>`:"";
      $$("#eFreqWrap .chip").forEach(b=>b.onclick=()=>fill(fq[+b.dataset.f]));}
  };
  const fill=o=>{ES.type=(catOf(o.cat)||{type:ES.type}).type;ES.cat=o.cat;ES.sub=o.sub;ES.memo=o.memo;$("#eMemo").value=o.memo;if(o.pay&&SET.pays.includes(o.pay)&&o.pay.includes(ES.user)||!SET.pays.some(p=>p.includes(ES.user)))ES.pay=o.pay||ES.pay;
    if(!ES.amount&&o.amts.size===1){ES.amount=Math.abs(o.amount);$("#eAmt").value=N(ES.amount);}$("#eSugg").innerHTML="";paint();if(!ES.amount)$("#eAmt").focus();};
  paint();
  const amt=$("#eAmt");amt.oninput=()=>{const v=amt.value.replace(/[^\d]/g,"");ES.amount=v?+v:"";amt.value=v?N(+v):"";};
  $$("[data-add]").forEach(b=>b.onclick=()=>{ES.amount=(+ES.amount||0)+ +b.dataset.add;amt.value=N(ES.amount);});
  $("#eNeg").onclick=()=>{ES.neg=!ES.neg;paint();};
  $$("#eType button").forEach(b=>b.onclick=()=>{ES.type=b.dataset.t;paint();});
  $$("#eUser button").forEach(b=>b.onclick=()=>{ES.user=b.dataset.u;if(!editing)ES.pay=store.get("pay:"+ES.user,ES.pay);paint();});
  $("#eDate").onchange=e=>ES.date=e.target.value;
  const setD=off=>{const d=new Date(Date.now()-off*864e5);ES.date=d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());$("#eDate").value=ES.date;};
  $("#eToday").onclick=()=>setD(0);$("#eYest").onclick=()=>setD(1);
  $("#eExcl").onchange=e=>ES.excl=e.target.checked?1:0;
  $("#eMemo").oninput=e=>{ES.memo=e.target.value;const q=ES.memo.trim().toLowerCase();
    const m=q?H.filter(o=>o.memo.toLowerCase().includes(q)).sort((a,b)=>b.n-a.n).slice(0,5):[];
    $("#eSugg").innerHTML=m.length?`<div class="sugg">${m.map((o,i)=>`<button data-i="${i}"><span>${esc(o.memo)}</span><small>${esc(o.cat)}${o.sub?" › "+esc(o.sub):""} · ${N(o.amount)}</small></button>`).join("")}</div>`:"";
    $$("#eSugg button").forEach(b=>b.onclick=()=>fill(m[+b.dataset.i]));};
  const save=async more=>{
    if(!ES.amount){toast("금액을 입력하세요",{bad:true});amt.focus();return;}
    if(!ES.cat){toast("분류를 골라주세요",{bad:true});return;}
    const row={id:ES.id||uid(),date:ES.date||todayStr(),user:ES.user,pay:ES.pay,cat:ES.cat,sub:ES.sub,memo:ES.memo.trim(),amount:(ES.neg?-1:1)*ES.amount,excl:ES.excl,rid:ES.rid||"",created:ES.created||""};
    store.set("user",ES.user);store.set("pay:"+ES.user,ES.pay);
    if(!more)close();
    const ok=await batch([],[row],editing?"내역 수정":"내역 추가",editing?"수정했어요":`${row.memo||row.sub||row.cat} ${won(row.amount)} 저장`);
    if(ok&&more){ES.id=null;ES.amount="";ES.memo="";amt.value="";$("#eMemo").value="";$("#eSugg").innerHTML="";amt.focus();}
  };
  $("#eSave").onclick=()=>save(false);if($("#eMore"))$("#eMore").onclick=()=>save(true);
  $$("#eAmt,#eMemo").forEach(el=>el.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();save(e.shiftKey&&!editing);}});
  if(editing){
    $("#eDel").onclick=()=>{close();batch([ES.id],[],"내역 삭제","삭제했어요");};
    $("#eDup").onclick=()=>{close();openEntry(null,{...r,id:null,rid:"",created:"",date:todayStr(),amount:Math.abs(r.amount),neg:r.amount<0,type:T(r)});};
    $("#eRec").onclick=()=>{close();openRecurring({day:+r.date.slice(8),user:r.user,pay:r.pay,cat:r.cat,sub:r.sub,memo:r.memo,amount:r.amount,start_ym:nextYm(r.date.slice(0,7))});};
  }
  if(!editing&&window.innerWidth>900)setTimeout(()=>amt.focus(),40);
}
const nextYm=ym=>{let y=+ym.slice(0,4),m=+ym.slice(5,7)+1;if(m>12){m=1;y++;}return ymOf(y,m);};

/* ---------- 1/N 나누기 ---------- */
function openSplit(ids){
  const rows=ids.map(id=>TX.find(r=>r.id===id)).filter(r=>r&&T(r)==="지출");
  if(!rows.length){toast("나누기는 지출 내역만 할 수 있어요",{bad:true});return;}
  const close=sheet(`<header><b>1/N 나누기</b><button class="x" data-close>✕</button></header><div class="body">
    <div class="note">선택한 지출 ${rows.length}건(합계 <b>${won(sum(rows))}</b>)을 아래 사람 수로 똑같이 나눠 각자 몫으로 바꿉니다. 원래 내역은 나눠진 내역으로 대체돼요.</div>
    <div class="chips" id="spU">${USERS.map(u=>`<button class="chip ${u!=="공통"?"on":""}" data-u="${u}">${u}</button>`).join("")}</div></div>
    <footer><span class="sp"></span><button class="btn" data-close>취소</button><button class="btn primary" id="spGo">나누기</button></footer>`);
  $$("#spU .chip").forEach(b=>b.onclick=()=>b.classList.toggle("on"));
  $("#spGo").onclick=()=>{const ppl=$$("#spU .chip.on").map(b=>b.dataset.u);if(ppl.length<2){toast("두 명 이상 골라주세요",{bad:true});return;}
    const add=[];rows.forEach(r=>{const n=ppl.length,base=Math.round(r.amount/n),rem=r.amount-base*n;
      ppl.forEach((u,i)=>add.push({...r,id:uid(),user:u,amount:base+(i===0?rem:0),memo:(r.memo?r.memo+" ":"")+`(1/${n})`,created:""}));});
    close();selected.clear();batch(rows.map(r=>r.id),add,`${rows.length}건 1/N 나누기`);};
}

/* ---------- 붙여넣기 등록 ---------- */
const KEYRULES=[[/주유|칼텍스|에너지|오일뱅크|S-?OIL/i,"유류교통비","유류비"],[/택시|카카오T/i,"유류교통비","택시"],[/약국/,"의료비","약국"],[/병원|의원|내과|외과|치과|안과/,"의료비","병원"],
  [/이마트|홈플러스|롯데마트|하나로|코스트코|마트/,"식비","마트/시장"],[/배달의민족|배민|요기요|쿠팡이츠/,"식비","배달"],[/컬리|쿠팡|SSG|오아시스/i,"식비","온라인 쇼핑"],
  [/넷플릭스|NETFLIX/i,"구독료","넷플릭스"],[/유튜브|YOUTUBE/i,"구독료","유튜브"]];
function guessCat(memo,H){const m=memo.trim();if(!m)return null;
  let c=H.filter(o=>o.memo===m).sort((a,b)=>b.n-a.n)[0]||H.filter(o=>m.includes(o.memo)||o.memo.includes(m)).sort((a,b)=>b.n-a.n)[0];
  if(c&&catOf(c.cat))return {cat:c.cat,sub:c.sub,how:"이전 기록"};
  for(const [re,cat,sub] of KEYRULES)if(re.test(m)&&catOf(cat))return {cat,sub:subsOf(cat).includes(sub)?sub:"",how:"키워드"};
  return null;}
function parsePaste(text){
  const lines=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean),out=[];if(!lines.length)return out;
  const splitL=l=>l.includes("\t")?l.split("\t"):(l.split(/\s{2,}/).length>2?l.split(/\s{2,}/):(l.includes(",")&&!/\d,\d{3}/.test(l)?l.split(","):l.split(/\s+/)));
  const dateRe=/^(?:(\d{4}|\d{2})[.\-\/]\s?)?(\d{1,2})[.\-\/]\s?(\d{1,2})\.?(?:\s|$|\()/,d8=/^(20\d{2})(\d{2})(\d{2})$/;
  const toDate=s=>{s=s.trim();let m=s.match(d8);if(m)return `${m[1]}-${m[2]}-${m[3]}`;m=(s+" ").match(dateRe);if(!m)return null;
    let y=m[1]?(m[1].length===2?2000+ +m[1]:+m[1]):ui.year||new Date().getFullYear();const mo=+m[2],d=+m[3];if(mo<1||mo>12||d<1||d>31)return null;return `${y}-${pad(mo)}-${pad(d)}`;};
  const toAmt=s=>{const t=s.replace(/[,\s원₩]/g,"");return /^-?\d+(\.\d+)?$/.test(t)?Math.round(+t):null;};
  // 머리글이 있으면 열 이름으로 매핑
  const head=splitL(lines[0]).map(s=>s.trim());let map=null;
  if(head.some(h=>/날짜|일자|이용일|거래일/.test(h))){const f=re=>head.findIndex(h=>re.test(h));
    map={date:f(/날짜|일자|이용일|거래일/),amt:f(/금액|출금|이용액/),memo:f(/내용|가맹점|적요|이용처|사용처|상호|기재/),cat:f(/^분류$/),sub:f(/세부/),user:f(/사용자|누구/),pay:f(/거래수단|카드/)};lines.shift();}
  for(const l of lines){const cells=splitL(l).map(s=>s.trim()).filter((s,i,a)=>s!==""||map);let date=null,amount=null,memo="",extra={};
    if(map){date=toDate(cells[map.date]||"");amount=toAmt(cells[map.amt]||"");memo=cells[map.memo]||"";
      ["cat","sub","user","pay"].forEach(k=>{if(map[k]>=0&&cells[map[k]])extra[k]=cells[map[k]];});}
    else{const rest=[];for(const c of cells){if(!date){const d=toDate(c);if(d&&toAmt(c)===null||d&&/[.\-\/]/.test(c)){date=d;continue;}if(d8.test(c)){date=toDate(c);continue;}}rest.push(c);}
      const nums=rest.map((c,i)=>[toAmt(c),i]).filter(x=>x[0]!==null&&Math.abs(x[0])>=100&&!/^\d{1,2}:\d{2}/.test(rest[x[1]]));
      if(nums.length){amount=nums[0][0];}
      const texts=rest.filter(c=>toAmt(c)===null&&!/^\d{1,2}:\d{2}(:\d{2})?$/.test(c)&&!/^(일시불|승인|체크|신용|본인|가족)$/.test(c));memo=(/\t|\s{2,}/.test(l)?[...texts].sort((a,b)=>b.length-a.length)[0]:texts.join(" "))||"";}
    if(date&&amount)out.push({date,amount,memo:memo.slice(0,60),...extra});}
  return out;}
function openPaste(){
  const u0=store.get("user","__A__");
  const close=sheet(`<header><b>붙여넣기 등록</b><button class="x" data-close>✕</button></header><div class="body" id="pBody">
    <div class="note">카드사 앱·홈페이지의 이용내역, 은행 거래내역, 엑셀 셀을 <b>복사해서 그대로 붙여 넣으세요.</b> 날짜·금액·가맹점을 찾아내고, 이전 기록을 바탕으로 분류를 추천합니다. 등록 전에 표에서 고칠 수 있어요.</div>
    <textarea class="inp" id="pText" rows="8" placeholder="예)&#10;11.28  스타벅스 다산점  5,600&#10;11.29  GS칼텍스  60,000&#10;2026-11-30	이마트 다산점	84,300"></textarea>
    <div class="row2"><div><div class="lbl">누구 (전체 적용)</div><div class="seg wide" id="pUser">${USERS.map(u=>`<button data-u="${u}" class="${u===u0?"on":""}">${u}</button>`).join("")}</div></div>
      <label class="f">거래수단 (전체 적용)<select class="inp" id="pPay">${SET.pays.map(p=>`<option ${p===store.get("pay:"+u0,"")?"selected":""}>${esc(p)}</option>`).join("")}</select></label></div>
    <div id="pasteTable"></div></div>
  <footer><span class="small muted" id="pInfo"></span><span class="sp"></span><button class="btn" id="pParse">내역 읽기</button><button class="btn primary" id="pSave" disabled>등록</button></footer>`,{wide:true});
  let items=[],shown=[];const H=history(),qs={f:{},q:"",sort:null},qcol=[{k:"date",label:"날짜",num:true,get:x=>x.date,sl:["오래된 날짜부터","최근 날짜부터"]},{k:"memo",label:"내용",get:x=>x.memo},{k:"amount",label:"금액",num:true,r:1,get:x=>x.amount,sl:["작은 금액부터","큰 금액부터"]},{k:"cat",label:"분류",get:x=>x.cat},{k:"sub",label:"세부항목",get:x=>x.sub},{k:"dup",label:"확인",get:x=>x.dup?"이미 있음":"새 내역"}];
  $$("#pUser button").forEach(b=>b.onclick=()=>{$$("#pUser button").forEach(x=>x.classList.toggle("on",x===b));});
  const catOpts=cur=>`<option value="">분류 선택</option>`+SET.cats.map(c=>`<option ${c.name===cur?"selected":""}>${esc(c.name)}</option>`).join("");
  const subOpts=(cat,cur)=>`<option value="">—</option>`+subsOf(cat).map(s=>`<option ${s===cur?"selected":""}>${esc(s)}</option>`).join("");
  const info=()=>{const n=shown.filter(x=>x.on).length,need=shown.filter(x=>x.on&&!x.cat).length,hid=items.length-shown.length;$("#pInfo").textContent=items.length?`${items.length}건 인식 · ${n}건 선택${need?` · 분류 미정 ${need}건`:""}${hid?` · 숨은 ${hid}건은 넣지 않아요`:""}`:"";$("#pSave").disabled=!n||need>0;$("#pSave").textContent=n?`${n}건 등록`:"등록";};
  const draw=()=>{shown=fRows(qs,qcol,items);$("#pasteTable").innerHTML=items.length?`<div class="tscroll"><table class="ptable"><thead><tr><th></th>${qcol.map(c=>`<th class="${c.r?"r":""}">${fBtn(qs,c)}</th>`).join("")}</tr></thead><tbody>${shown.map(x=>[x,items.indexOf(x)]).map(([x,i])=>
      `<tr data-i="${i}" class="${x.dup?"dup":""} ${x.on&&!x.cat?"need":""}"><td><input type="checkbox" class="po" ${x.on?"checked":""}></td><td><input type="date" class="pd" value="${x.date}"></td>
       <td><input type="text" class="pm" value="${esc(x.memo)}"></td><td class="r"><input type="number" class="pa" value="${x.amount}" style="width:100px;text-align:right"></td>
       <td><select class="pc">${catOpts(x.cat)}</select></td><td><select class="ps">${subOpts(x.cat,x.sub)}</select></td><td class="small muted">${x.dup?"이미 있음":x.how||""}</td></tr>`).join("")}</tbody></table></div>`:"";
    $$("#pasteTable tr[data-i]").forEach(tr=>{const x=items[+tr.dataset.i];
      tr.querySelector(".po").onchange=e=>{x.on=e.target.checked;tr.classList.toggle("need",x.on&&!x.cat);info();};
      tr.querySelector(".pd").onchange=e=>x.date=e.target.value;tr.querySelector(".pm").oninput=e=>x.memo=e.target.value;
      tr.querySelector(".pa").oninput=e=>x.amount=Math.round(+e.target.value||0);
      tr.querySelector(".pc").onchange=e=>{x.cat=e.target.value;x.sub="";tr.querySelector(".ps").innerHTML=subOpts(x.cat,"");tr.classList.toggle("need",x.on&&!x.cat);
        items.forEach((y,j)=>{if(y!==x&&!y.cat&&y.memo===x.memo){y.cat=x.cat;}});if(items.some(y=>y!==x&&y.memo===x.memo))draw();info();};
      tr.querySelector(".ps").onchange=e=>{x.sub=e.target.value;items.forEach(y=>{if(y!==x&&y.memo===x.memo&&y.cat===x.cat&&!y.sub)y.sub=x.sub;});};});fBind("#pasteTable",qs,qcol,items,draw);info();};
  $("#pParse").onclick=()=>{items=parsePaste($("#pText").value).map(x=>{const cn=x.cat&&SET.cats.find(c=>c.name.replace(/\s/g,"")===x.cat.replace(/\s/g,""));
      const g=cn?{cat:cn.name,sub:subsOf(cn.name).find(s=>s.replace(/\s/g,"")===(x.sub||"").replace(/\s/g,""))||"",how:""}:guessCat(x.memo,H)||{};
      const dup=TX.some(r=>r.date===x.date&&Math.abs(r.amount)===Math.abs(x.amount)&&(!x.memo||!r.memo||r.memo===x.memo||r.memo.includes(x.memo)||x.memo.includes(r.memo)));
      return {...x,cat:g.cat||"",sub:g.sub||"",how:g.how||"",dup,on:!dup};});
    if(!items.length)toast("날짜와 금액이 있는 줄을 찾지 못했어요",{bad:true});draw();};
  $("#pSave").onclick=()=>{const user=$("#pUser .on").dataset.u,pay=$("#pPay").value;
    const up=shown.filter(x=>x.on&&x.cat&&x.amount).map(x=>({id:uid(),date:x.date,user:USERS.includes(x.user)?x.user:user,pay:SET.pays.includes(x.pay)?x.pay:pay,cat:x.cat,sub:x.sub,memo:x.memo.trim(),amount:x.amount}));
    close();batch([],up,`붙여넣기 ${up.length}건 등록`);};
}

/* ---------- 엑셀 가져오기 ---------- */
function importFile(file){if(ui.view==="collect"){clUpload(ui.cwho,[file]);return;}const rd=new FileReader();rd.onload=async e=>{const b64=e.target.result;let r=null;
  try{r=await api("/api/import",{filename:file.name,b64,dry:true});}catch(err){}
  if(!r||!r.total){const c=sheet(`<header><b>누구 파일인가요?</b><button class="x" data-close>✕</button></header><div class="body"><div class="note">가계부 양식이 아니라서 은행·카드 거래내역으로 읽을게요. 넣기 전에 ‘가져오기’에서 확인할 수 있어요.</div></div><footer><span class="sp"></span>${PEOPLE.map(u=>`<button class="btn" data-w="${u}">${u}</button>`).join("")}</footer>`);
    $$("[data-w]").forEach(b=>b.onclick=()=>{c();ui.cwho=b.dataset.w;go("collect");clUpload(ui.cwho,[file]);});return;}
  const c=sheet(`<header><b>${r.added}건을 넣을까요?</b><button class="x" data-close>✕</button></header><div class="body"><div class="note">${esc(file.name)}${r.duplicate?` · 이미 있는 ${r.duplicate}건은 뺐어요`:""}${r.invalid?` · 읽지 못한 ${r.invalid}건`:""}</div><div class="tscroll" id="imT"></div></div><footer><span class="sp"></span><button class="btn" data-close>취소</button><button class="btn primary" id="imOk" ${r.added||r.invalid?"":"disabled"}>${r.added?r.added+"건 입력":"읽지 못한 줄 보기"}</button></footer>`,{wide:true});
  if(r.rows.length)fTable("#imT",{f:{},q:"",sort:null},[{k:"date",label:"날짜",get:x=>x.date,sl:["오래된 날짜부터","최근 날짜부터"]},{k:"user",label:"담당자",get:x=>x.user,order:USERS},{k:"cat",label:"분류",get:x=>x.cat+(x.sub?" › "+x.sub:"")},{k:"memo",label:"내용",get:x=>x.memo},{k:"amount",label:"금액",num:true,r:1,get:x=>x.amount,sl:["작은 금액부터","큰 금액부터"]}],r.rows,x=>`<tr><td>${x.date}</td><td>${esc(x.user)}</td><td>${esc(x.cat)}${x.sub?" › "+esc(x.sub):""}</td><td>${esc(x.memo)}</td><td class="r">${N(x.amount)}</td></tr>`);
  $("#imOk").onclick=()=>{c();importNow(file.name,b64);};};rd.readAsDataURL(file);}
async function importNow(name,b64){try{
    const res=await api("/api/import",{filename:name,b64});await load();
    if(res.max_date){ui.year=+res.max_date.slice(0,4);ui.month=+res.max_date.slice(5,7);}go("ledger");
    let msg=`${res.added}건 추가`;if(res.duplicate)msg+=` · 중복 ${res.duplicate}건 제외`;if(res.invalid)msg+=` · ${res.invalid}건은 읽지 못함`;
    toast(msg,{bad:res.invalid>0,undo:res.added>0});
    if(res.invalid)sheet(`<header><b>읽지 못한 ${res.invalid}건</b><button class="x" data-close>✕</button></header><div class="body"><div class="tscroll"><table><thead><tr><th>행</th><th>내용</th><th>이유</th></tr></thead><tbody>${res.skipped.map(s=>`<tr><td>${s.row||""}</td><td>${esc(s.label)}</td><td>${esc(s.reason)}</td></tr>`).join("")}</tbody></table></div>
      <div class="note">엑셀에서 해당 줄을 고쳐 다시 올리면 됩니다. 이미 들어간 줄은 중복으로 자동 제외돼요.</div></div><footer><span class="sp"></span><button class="btn primary" data-close>확인</button></footer>`);
  }catch(err){toast("가져오기 실패: "+err.message,{bad:true});}}

/* ================= 가져오기: 은행·카드 파일 → 확인 → 입력 ================= */
let clLog=[],clPay="",CL=null,CE={},clBusy=false,clOpen={move:true};const PEOPLE=["__A__","__B__"];
const EXG=[["move","본인·부부 이체","두 분 이름으로 오간 돈이에요. 실제로 쓴 돈이면 ‘넣기’를 누르세요"],["bill","카드대금 출금","카드 내역에 이미 있어서 넣으면 두 번 잡혀요"],["cancel","취소된 거래","카드사 합계에서도 빠지는 거래예요"],["dup","이미 기록된 내역","날짜와 금액이 같은 기록이 있어요"],["skip","내가 뺀 것","다시 보려면 ‘넣기’를 누르세요"]];
const clNew=u=>CL?CL.people[u].rows.filter(x=>x.st==="new"||(CE[x.fp]||{}).inc):[];
const clCount=()=>CL?PEOPLE.reduce((s,u)=>s+CL.people[u].rows.filter(x=>x.st==="new").length,0)+CL.loose.length:0;
const cleanMerch=s=>s.replace(/\(주\)|주식회사/g," ").replace(/\s+/g," ").trim()||s;
async function collectLoad(){const j=await api("/api/collect"),same=JSON.stringify(j)===JSON.stringify(CL);CL=j;const H=same?null:history();
  if(!same)for(const u of PEOPLE)for(const x of CL.people[u].rows){if(CE[x.fp])continue;const m=cleanMerch(x.merch||x.desc);let g=x.rule&&catOf(x.rule.cat)?x.rule:null;
    if(!g)g=x.way==="in"?(catOf("수입")?{cat:"수입",sub:/이자/.test(x.merch)&&subsOf("수입").includes("이자")?"이자":subsOf("수입").includes("기타 수입")?"기타 수입":"",how:"들어온 돈"}:null):guessCat(m,H);
    CE[x.fp]={on:!x.near,cat:g?g.cat:"",sub:g&&subsOf(g.cat).includes(g.sub)?g.sub:"",how:g?g.how:"",user:g&&g.user&&USERS.includes(g.user)&&(g.user===u||g.user==="공통")?g.user:u,memo:m};}
  return !same;}
/* 화면을 보고 있을 때만 새 파일을 확인한다 */
async function collectPoll(){if(document.hidden||clBusy)return;try{if(await collectLoad()&&!sheetOpen()&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){if(ui.view==="collect"||ui.view==="dash")render();else navBadge();}}catch(e){}}
function navBadge(){[["collect",clCount(),"확인할 내역"],["notes",nUnread(),"새 메모"]].forEach(([v,n,t])=>$$(`[data-v="${v}"]`).forEach(b=>{let i=b.querySelector(".bdg");if(!n){if(i)i.remove();return;}if(!i){i=document.createElement("i");i.className="bdg";b.append(i);}i.textContent=n;i.title=`${t} ${n}건`;}));}
function clNotice(){const n=clCount();if(!n)return "";const p=PEOPLE.map(u=>[u,CL.people[u].rows.filter(x=>x.st==="new").length]).filter(x=>x[1]).map(x=>`${x[0]} ${x[1]}건`);if(CL.loose.length)p.push(`새 파일 ${CL.loose.length}개`);
  return `<button class="clnote" id="clNote"><span><b>확인할 내역이 있어요</b> ${p.join(", ")}</span><u>확인하기</u></button>`;}
async function clDo(fn,msg,undo){clBusy=true;try{const r=await fn();await load();await collectLoad();render();if(msg)toast(typeof msg==="function"?msg(r):msg,{undo});return true;}catch(e){toast(e.message,{bad:true});return false;}finally{clBusy=false;}}
const readB64=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error("파일을 읽지 못했어요"));r.readAsDataURL(f);});
async function clUpload(u,files,pay=""){if(clBusy||!files.length)return;clBusy=true;clLog=[];const z=$("#clZone");if(z)z.classList.add("busy");
  for(const f of files){try{if(!/\.(xlsx?|csv)$/i.test(f.name))throw new Error("엑셀(.xls, .xlsx)이나 CSV 파일만 읽을 수 있어요");const r=await api("/api/collect/upload",{user:u,filename:f.name,pay,b64:await readB64(f)});clLog.push([1,f.name,`${r.label} ${r.n}건을 읽었어요`]);}catch(e){clLog.push([0,f.name,e.message]);}}
  clPay="";try{await load();await collectLoad();}catch(e){toast(e.message,{bad:true});}clBusy=false;render();}
function renderCollect(){
  const u=ui.cwho=PEOPLE.includes(ui.cwho)?ui.cwho:"__A__";if(!CL){$("#view").innerHTML='<div class="empty">파일을 확인하는 중이에요…</div>';collectPoll();return;}
  const me=CL.people[u],list0=clNew(u),xs=fst("col:"+u),xcol=[{k:"date",label:"날짜",num:true,get:x=>x.date+x.time,sl:["오래된 날짜부터","최근 날짜부터"]},{k:"label",label:"계좌·카드",get:x=>x.label},{k:"way",label:"들어옴·나감",get:x=>x.way==="in"?"들어온 돈":"나간 돈"},{k:"cat",label:"분류",get:x=>(CE[x.fp]||{}).cat},{k:"user",label:"담당자",get:x=>(CE[x.fp]||{}).user,order:USERS},{k:"amount",label:"금액",num:true,get:x=>x.amount,sl:["작은 금액부터","큰 금액부터"]},{k:"tx",label:"",num:true,get:x=>`${(CE[x.fp]||{}).memo||""} ${x.merch} ${x.desc}`}],list=fRows(xs,xcol,list0),exs={f:{label:xs.f.label,way:xs.f.way},q:xs.q},md=d=>`${+d.slice(5,7)}/${+d.slice(8)}`,cnt=w=>CL.people[w].rows.filter(x=>x.st==="new").length;
  const amt=x=>`<span class="camt num ${x.way==="in"?"a-수입":x.amount<0?"a-환급":""}">${x.way==="in"?"+":""}${N(x.amount)}</span>`;
  const sub=x=>[md(x.date)+" "+x.time,x.label,x.desc,x.months?`할부 ${x.months}개월`:""].filter(s=>s.trim()).map(esc).join(" · ");
  const copt=c=>`<option value="">분류 선택</option>`+SET.cats.map(k=>`<option ${k.name===c?"selected":""}>${esc(k.name)}</option>`).join(""),sopt=(c,s)=>`<option value="">세부항목</option>`+subsOf(c).map(k=>`<option ${k===s?"selected":""}>${esc(k)}</option>`).join("");
  $("#view").innerHTML=`<div class="fbar ana clhead"><div class="seg" id="cwho">${PEOPLE.map(w=>`<button data-u="${w}" class="${w===u?"on":""}"><i class="sw u-${w}"></i> ${w}${cnt(w)?` <b>${cnt(w)}</b>`:""}</button>`).join("")}</div></div>
  <div class="clzone" id="clZone"><button class="clpick" id="clUp"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7.5 9.5L12 5l4.5 4.5"/><path d="M4 16v4h16v-4"/></svg><b><span class="lg">파일을 여기에 끌어다 놓거나 눌러서 고르세요</span><span class="smn">눌러서 파일을 고르세요</span></b><small>은행·카드 거래내역 엑셀 또는 CSV, 여러 개도 한 번에 돼요</small></button><input type="file" id="clFile" accept=".xls,.xlsx,.csv" multiple hidden>
    <div class="clopt"><label class="f">누구 파일<select class="inp" id="clWho">${PEOPLE.map(w=>`<option ${w===u?"selected":""}>${w}</option>`).join("")}</select></label><label class="f">거래수단<select class="inp" id="clPay"><option value="">자동으로 선택</option>${SET.pays.filter(p=>!PEOPLE.some(w=>w!==u&&p.includes(w))).map(p=>`<option ${p===clPay?"selected":""}>${esc(p)}</option>`).join("")}</select></label></div></div>
  ${clLog.length?`<ul class="cllog" role="status">${clLog.map(l=>`<li class="${l[0]?"":"up"}"><b>${esc(l[1])}</b> ${esc(l[2])}</li>`).join("")}</ul>`:""}
  ${CL.loose.length?`<div class="card clloose"><h2>누구 파일인가요?</h2><div class="sub">한 번 고르면 다음부터는 자동으로 나눠요</div>${CL.loose.map((l,i)=>`<div class="clf"><div><b>${esc(l.label)}</b>${l.tail?` <span class="muted">끝번호 ${esc(l.tail)}</span>`:""}<div class="small muted">${esc(l.files.join(", "))} · ${l.n}건</div></div><div class="setrow">${PEOPLE.map(w=>`<button class="btn" data-l="${i}" data-u="${w}">${w}</button>`).join("")}</div></div>`).join("")}</div>`:""}
  <div class="card"><div class="chead"><div><h2>확인할 내역${list0.length?` ${list0.length}건`:""}</h2><div class="sub">분류를 확인하고 체크한 것만 가계부에 들어가요</div></div></div>
    ${me.rows.length?`<div class="setrow nfil">${qBox("xQ",xs,"내용·금액 찾기")}<span id="xH">${fHead(xs,xcol.slice(0,6))}</span>${fAny(xs)?'<button class="btn sm ghost" id="xClr">필터 지우기</button>':""}</div>`:""}
    ${list.length?`<div class="crows">${list.map(x=>{const e=CE[x.fp];return `<div class="cr ${e.on&&!e.cat?"need":""} ${e.on?"":"off"}" data-fp="${x.fp}"><input type="checkbox" class="co" ${e.on?"checked":""} aria-label="${esc(e.memo)} 넣기">
      <div class="cmemo"><input class="cm" value="${esc(e.memo)}" aria-label="내용"><div class="small muted">${sub(x)}</div>${x.near?`<div class="small up">${esc(x.near)}. 같은 거래인지 확인하세요</div>`:""}</div>${amt(x)}
      <div class="csel"><select class="cc" aria-label="분류">${copt(e.cat)}</select><select class="cs" aria-label="세부항목">${sopt(e.cat,e.sub)}</select><select class="cu" aria-label="누구">${[u,"공통"].map(w=>`<option ${w===e.user?"selected":""}>${w}</option>`).join("")}</select></div>
      <span class="chow small muted">${e.cat?esc(e.how||""):""}</span><button class="btn sm ghost cx">빼기</button></div>`;}).join("")}</div><div class="clbar"><span id="clInfo"></span><span class="sp"></span><button class="btn primary" id="clSave"></button></div>`
    :list0.length?'<div class="empty">조건에 맞는 내역이 없어요</div>':`<div class="empty">${me.sources.length?"새로 넣을 내역이 없어요. 모두 확인했어요.":`아직 ${u} 파일이 없어요. 은행·카드 사이트에서 거래내역 엑셀을 받아 위에 끌어다 놓으세요.`}</div>`}</div>
  ${me.rows.some(x=>x.st!=="new"&&!(CE[x.fp]||{}).inc)?`<div class="card"><div class="chead"><div><h2>자동으로 뺀 내역</h2><div class="sub">가계부에 들어가지 않아요. 잘못 빠진 것이 있으면 ‘넣기’를 누르세요</div></div></div>${EXG.map(([k,t,d])=>{const r=fRows(exs,xcol,me.rows).filter(x=>x.st===k&&!(CE[x.fp]||{}).inc);return r.length?`<details class="clx" data-k="${k}" ${clOpen[k]||r.some(x=>x.st==="cancel"&&x.note)?"open":""}><summary><b>${t} ${r.length}건</b> <span class="small muted">${d}</span></summary>${r.map(x=>`<div class="cxr"><div style="min-width:0"><div>${esc(cleanMerch(x.merch||x.desc))}</div><div class="small ${x.st==="cancel"&&x.note?"up":"muted"}">${sub(x)}${x.note?" · "+esc(x.note):""}</div></div>${amt(x)}<button class="btn sm" data-inc="${x.fp}">넣기</button></div>`).join("")}</details>`:"";}).join("")}</div>`:""}
  ${me.sources.length||CL.errors.length?`<div class="card"><div class="chead"><div><h2>읽은 계좌와 카드</h2><div class="sub">거래수단은 새로 넣는 내역에 적용돼요</div></div></div>${me.sources.map(s=>`<div class="clf"><div><b>${esc(s.label)}</b>${s.tail?` <span class="muted">끝번호 ${esc(s.tail)}</span>`:""}<div class="small muted">${s.n}건${s.n?` · ${md(s.from)} ~ ${md(s.to)}`:""}</div></div><div class="setrow"><select class="inp clpay" data-id="${esc(s.id)}" aria-label="거래수단"><option value="">거래수단 선택</option>${SET.pays.map(p=>`<option ${p===s.pay?"selected":""}>${esc(p)}</option>`).join("")}</select><button class="btn sm ghost clmv" data-id="${esc(s.id)}">${PEOPLE.find(w=>w!==u)} 것으로 바꾸기</button></div></div>`).join("")}
    ${CL.errors.map(e=>`<div class="clf"><div><b>${esc(e.name)}</b><div class="small up">${esc(e.error)}</div></div></div>`).join("")}</div>`:""}
  <div class="note">파일은 이 PC에서만 읽고 인터넷에 올리지 않아요. 확인을 마친 내역만 가계부에 저장돼요. 창을 닫으면 읽은 파일은 사라지니, 남은 내역은 파일을 다시 올려 주세요.</div>`;
  const info=()=>{const on=list.filter(x=>CE[x.fp].on),need=on.filter(x=>!CE[x.fp].cat).length,np=on.some(x=>!x.pay);if(!$("#clSave"))return;$("#clInfo").textContent=need?`분류를 고르지 않은 내역 ${need}건`:np?"아래에서 거래수단을 골라 주세요":`${list.length<list0.length?"보이는 ":""}${list.length}건 중 ${on.length}건 선택${list.length<list0.length?`. 필터로 숨은 ${list0.length-list.length}건은 넣지 않아요`:""}`;$("#clSave").disabled=!on.length||need>0||np;$("#clSave").textContent=`${on.length}건 입력`;};info();fBind("#xH",xs,xcol,me.rows,render);qBind("#xQ",xs,render);if($("#xClr"))$("#xClr").onclick=()=>{xs.f={};xs.q="";render();};
  $$("#cwho button").forEach(b=>b.onclick=()=>{ui.cwho=b.dataset.u;clLog=[];clPay="";render();});$("#clWho").onchange=e=>{ui.cwho=e.target.value;clLog=[];clPay="";render();};$("#clPay").onchange=e=>clPay=e.target.value;$("#clUp").onclick=()=>$("#clFile").click();$("#clFile").onchange=e=>{const f=[...e.target.files];e.target.value="";clUpload(u,f,clPay);};
  $$(".clloose [data-l]").forEach(b=>b.onclick=()=>{ui.cwho=b.dataset.u;clDo(()=>api("/api/collect/assign",{keys:CL.loose[+b.dataset.l].keys,user:b.dataset.u}),`${b.dataset.u} 파일로 등록했어요`);});
  $$(".cr").forEach(el=>{const x=list.find(r=>r.fp===el.dataset.fp),e=CE[x.fp],q=s=>el.querySelector(s),mark=()=>{el.classList.toggle("need",e.on&&!e.cat);el.classList.toggle("off",!e.on);info();};
    q(".co").onchange=v=>{e.on=v.target.checked;mark();};q(".cm").oninput=v=>e.memo=v.target.value;q(".cu").onchange=v=>e.user=v.target.value;q(".cs").onchange=v=>e.sub=v.target.value;
    q(".cc").onchange=v=>{const same=list0.filter(y=>y!==x&&y.merch===x.merch&&!CE[y.fp].cat);e.cat=v.target.value;e.sub="";e.how="";same.forEach(y=>{CE[y.fp].cat=e.cat;CE[y.fp].how="같은 곳";});if(same.length)render();else{q(".cs").innerHTML=sopt(e.cat,"");q(".chow").textContent="";mark();}};
    q(".cx").onclick=()=>{e.inc=false;if(x.st==="new"||x.st==="skip")clDo(()=>api("/api/collect/skip",{fps:[x.fp],on:true}),"뺐어요. 아래 ‘내가 뺀 것’에서 다시 넣을 수 있어요");else render();};});
  $$("[data-inc]").forEach(b=>b.onclick=()=>{const f=b.dataset.inc,x=me.rows.find(r=>r.fp===f);CE[f].inc=true;CE[f].on=true;if(x.st==="skip"){CE[f].inc=false;clDo(()=>api("/api/collect/skip",{fps:[f],on:false}));}else render();});
  $$(".clx").forEach(d=>d.ontoggle=()=>clOpen[d.dataset.k]=d.open);
  $$(".clpay").forEach(s=>s.onchange=()=>clDo(()=>api("/api/collect/source",{id:s.dataset.id,pay:s.value}),"거래수단을 바꿨어요"));
  $$(".clmv").forEach(b=>b.onclick=()=>clDo(()=>api("/api/collect/source",{id:b.dataset.id,user:PEOPLE.find(w=>w!==u)}),`${PEOPLE.find(w=>w!==u)} 것으로 바꿨어요`));
  if($("#clSave"))$("#clSave").onclick=()=>{const items=list.filter(x=>CE[x.fp].on).map(x=>{const e=CE[x.fp];return {fp:x.fp,src:x.src,way:x.way,date:x.date,amount:x.amount,pay:x.pay,cat:e.cat,sub:e.sub,user:e.user,memo:e.memo.trim()};});$("#clSave").disabled=true;
    clDo(()=>api("/api/collect/apply",{user:u,items}),r=>`${r.added}건을 가계부에 넣었어요${r.already?` · ${r.already}건은 이미 있음`:""}`,true).then(ok=>{if(!ok)info();else items.forEach(i=>{if(CE[i.fp])CE[i.fp].inc=false;});});};
}

/* ================= 메모: 각자 쓰고, 원하면 함께 보기 ================= */
let NT=[],ND={},nEdit=null;const meGet=()=>{const m=store.get("me","");return PEOPLE.includes(m)?m:"";};
async function loadNotes(){NT=(await api("/api/notes?me="+encodeURIComponent(meGet()))).notes;}
const nUnread=()=>{const me=meGet(),t=store.get("nseen","");return me?NT.filter(n=>n.user!==me&&n.updated>t).length:0;};
function renderNotes(){
  const me=meGet(),V=$("#view");
  if(!me){V.innerHTML=`<div class="nask"><h2>이 기기는 누가 쓰나요?</h2><p class="muted">고른 사람 이름으로 메모가 저장돼요. 나중에 바꿀 수 있어요.</p><div class="setrow">${PEOPLE.map(u=>`<button class="btn" data-me="${u}"><i class="sw u-${u}"></i> ${u}</button>`).join("")}</div></div>`;
    $$("[data-me]").forEach(b=>b.onclick=async()=>{store.set("me",b.dataset.me);ui.nwho=b.dataset.me;try{await loadNotes();}catch(e){toast(e.message,{bad:true});}render();});return;}
  const tabs=[...PEOPLE,"함께"],w=ui.nwho=tabs.includes(ui.nwho)?ui.nwho:me,seen=store.get("nseen",""),pre=ui.month?ymOf(ui.year,ui.month):ui.year+"-",mine=w===me;
  const ns=fst("notes"),ncol=[{k:"date",label:"날짜",num:true,get:n=>n.date,sl:["오래된 순","최근 순"]},{k:"user",label:"쓴 사람",get:n=>n.user,order:PEOPLE},{k:"sh",label:"공개",get:n=>n.shared?"함께 보기":"나만 보기"},{k:"tx",label:"",num:true,get:n=>n.text}],nh=ncol.filter(c=>c.k==="date"||(w==="함께"?c.k==="user":mine&&c.k==="sh")),ncs=[...nh,ncol[3]];
  const L0=NT.filter(n=>n.date.startsWith(pre)&&(w==="함께"?n.shared:n.user===w)),L=fRows(ns,ncs,L0),a=agg(P().filter(r=>w==="함께"||r.user===w)),k=me+pre,def=META.today.startsWith(pre)?META.today:ui.month?pre+"-01":ui.year+"-12-31",d=ND[k]=ND[k]||{text:"",date:def,shared:false};
  const form=(x,id)=>`<form class="nform" data-id="${id}"><textarea class="inp" rows="${id?5:4}" maxlength="5000" placeholder="${id?"":"예: 이번 달은 외식이 많았다. 다음 달엔 주말 한 번은 집밥으로."}" aria-label="메모 내용">${esc(x.text)}</textarea>
    <div class="nbar"><input type="date" class="inp" value="${x.date}" aria-label="날짜"><label class="check"><input type="checkbox" ${x.shared?"checked":""}> ${PEOPLE.find(u=>u!==me)}에게도 보여주기</label><span class="sp"></span>${id?'<button type="button" class="btn ncan">취소</button>':""}<button class="btn primary">${id?"저장":"메모 남기기"}</button></div></form>`;
  V.innerHTML=`<div class="fbar ana"><div class="seg" id="nwho">${tabs.map(t=>`<button data-u="${t}" class="${t===w?"on":""}">${t==="함께"?"함께 보기":`<i class="sw u-${t}"></i> ${t}`}</button>`).join("")}</div><span class="sp"></span><span class="small muted">이 기기는 <b>${me}</b> 것</span><button class="btn sm ghost" id="nMe">바꾸기</button></div>
    <div class="nmon"><b>${periodLabel()} ${w==="함께"?"두 사람":w}</b><span>들어온 돈 <b class="num">${N(a.수입)}</b></span><span>쓴 돈 <b class="num">${N(a.지출)}</b></span><span>모은 돈 <b class="num">${N(a.저축)}</b></span></div>
    ${mine?form(d,""):""}
    ${L0.length?`<div class="setrow nfil">${qBox("nQ",ns,"메모 찾기")}<span id="nH">${fHead(ns,nh)}</span></div>`:""}${L0.length&&!L.length?'<div class="empty">조건에 맞는 메모가 없어요</div>':L.length?`<div class="nlist">${L.map(n=>nEdit===n.id?`<article class="note1">${form(n,n.id)}</article>`:`<article class="note1" style="--c:var(${LVAR[n.user]})"><header><b>${+n.date.slice(5,7)}월 ${+n.date.slice(8)}일 ${DOW[new Date(n.date+"T00:00").getDay()]}요일</b><span class="who"><i class="u-${n.user}"></i>${n.user}</span>${n.user!==me&&n.updated>seen?'<span class="tag nnew">새 메모</span>':""}<span class="tag">${n.shared?"함께 보기":"나만 보기"}</span><span class="sp"></span>${n.user===me?`<button class="btn sm ghost" data-sh="${n.id}">${n.shared?"공유 멈추기":"공유하기"}</button><button class="btn sm ghost" data-ed="${n.id}">고치기</button><button class="btn sm ghost danger" data-del="${n.id}">지우기</button>`:""}</header><p>${esc(n.text)}</p></article>`).join("")}</div>`
     :`<div class="empty">${w==="함께"?"아직 함께 보는 메모가 없어요. 메모를 쓸 때 ‘보여주기’를 체크하면 여기에 모여요.":mine?`${periodLabel()}에 쓴 메모가 없어요.`:`${w}이(가) 공유한 메모가 없어요. 공유하지 않은 메모는 여기에 보이지 않아요.`}</div>`}`;
  if(!mine&&nUnread()){const t=NT.filter(n=>n.user!==me&&n.updated>seen).map(n=>n.updated).sort().pop();store.set("nseen",t);navBadge();}
  fBind("#nH",ns,ncs,L0,renderNotes);qBind("#nQ",ns,renderNotes);
  $$("#nwho button").forEach(b=>b.onclick=()=>{ui.nwho=b.dataset.u;nEdit=null;render();});$("#nMe").onclick=()=>{store.set("me","");store.set("nseen","");NT=[];nEdit=null;render();};
  const act=async(fn,msg)=>{try{const r=await fn();await loadNotes();const v=await api("/api/rev");META.rev=v.rev;render();if(msg)toast(msg);return r;}catch(e){toast(e.message,{bad:true});}};
  $$(".nform").forEach(f=>{const id=f.dataset.id,q=s=>f.querySelector(s),x=id?{...NT.find(n=>n.id===id)}:d;q("textarea").oninput=e=>x.text=e.target.value;q("[type=date]").onchange=e=>x.date=e.target.value||def;q("[type=checkbox]").onchange=e=>x.shared=e.target.checked;if(q(".ncan"))q(".ncan").onclick=()=>{nEdit=null;render();};
    f.onsubmit=e=>{e.preventDefault();if(!x.text.trim()){toast("메모 내용을 적어 주세요",{bad:true});return;}const b=q(".primary");b.disabled=true;act(async()=>{await api("/api/notes/save",{id,user:me,text:x.text,date:x.date,shared:x.shared});if(id)nEdit=null;else delete ND[k];},x.date.startsWith(pre)?"메모를 저장했어요":`${+x.date.slice(0,4)}년 ${+x.date.slice(5,7)}월 메모로 저장했어요`).then(()=>{if(b.isConnected)b.disabled=false;});};});
  $$("[data-ed]").forEach(b=>b.onclick=()=>{nEdit=b.dataset.ed;render();$(".note1 textarea").focus();});
  $$("[data-sh]").forEach(b=>b.onclick=()=>{const n=NT.find(x=>x.id===b.dataset.sh);act(()=>api("/api/notes/save",{...n,shared:!n.shared}),n.shared?"이제 나만 볼 수 있어요":"함께 보기에 올렸어요");});
  $$("[data-del]").forEach(b=>b.onclick=()=>{if(confirm("이 메모를 지울까요? 되돌릴 수 없어요."))act(()=>api("/api/notes/delete",{id:b.dataset.del,user:me}),"메모를 지웠어요");});
}

/* ================= 분석 ================= */
const anaHead=who=>`<div class="fbar ana"><div class="seg" id="atab"><button data-a="exp" class="${ui.atab==="exp"?"on":""}">지출 분석</button><button data-a="inc" class="${ui.atab==="inc"?"on":""}">수입 분석</button></div>
  <div class="chips">${["전체",...USERS].map(u=>`<button class="chip ${u===who?"on":""}" data-u="${u}">${u!=="전체"?`<i class="sw u-${u}" style="margin-right:6px"></i>`:""}${u}</button>`).join("")}</div></div>`;
function bindAnaHead(){$$(".ana .chip").forEach(b=>b.onclick=()=>{ui.aperson=b.dataset.u;renderAnalysis();});$$("#atab button").forEach(b=>b.onclick=()=>{ui.atab=b.dataset.a;render();});}
function renderAnalysis(){tabSync();
  const who=ui.aperson,f=r=>who==="전체"||r.user===who;
  const yr=CX.filter(r=>r.date.startsWith(ui.year+"-")&&f(r)),p=P().filter(f);
  const head=anaHead(who);if(ui.atab==="inc")return renderIncome(head);
  const dims=[["cat","분류별"],["user","담당자별"],["pay","거래수단별"]];
  $("#view").innerHTML=head+`
  <div class="card" style="margin-bottom:16px"><div class="chead"><div><h2>${ui.year}년 월별 집계표</h2><div class="sub">칸을 누르면 해당 내역으로 이동 · 분류 이름을 누르면 세부항목이 펼쳐져요</div></div>
    <div class="setrow"><span id="pvT"></span><div class="seg sm" id="pdim">${dims.map(([k,l])=>`<button data-d="${k}" class="${ui.pdim===k?"on":""}">${l}</button>`).join("")}</div></div></div><div class="tscroll" id="pivot"></div></div>
  <div class="grid g2">
    <div class="card"><div class="chead"><div><h2>분류별 지출 추세</h2><div class="sub">${ui.year}년 · 지출이 큰 5개 분류와 나머지</div></div></div><div class="cv"><canvas id="cCat"></canvas></div></div>
    <div class="card"><div class="chead"><div><h2>${ui.month?"지출 속도":who==="전체"?"담당자별 월 지출":who+" 월 지출"}</h2><div class="sub">${ui.month?`${ui.month}월 누적 지출을 지난달과 비교`:who==="전체"?"__A__ · __B__ · 공통":ui.year+"년"}</div></div></div><div class="cv"><canvas id="cPace"></canvas></div></div>
  </div>
  <div class="grid g2">
    <div class="card"><div class="chead"><div><h2>많이 쓴 곳</h2><div class="sub">${periodLabel()} · 내용 기준 상위 8 · 비율은 전체 지출 대비</div></div></div><div id="rMemo"></div></div>
    <div class="card"><div class="chead"><div><h2>거래수단별 지출</h2><div class="sub">${periodLabel()}</div></div></div><div id="rPay"></div></div>
  </div>
  <div class="grid gy">
    <div class="card"><div class="chead"><div><h2>연도별 요약</h2><div class="sub">기록이 있는 모든 해</div></div></div><div class="tscroll" id="years"></div></div>
    <div class="card" id="settle"></div>
  </div>`;
  bindAnaHead();
  $$("#pdim button").forEach(b=>b.onclick=()=>{ui.pdim=b.dataset.d;renderAnalysis();});
  renderPivot(yr);
  // 분류 추세(누적 막대): 분류 색은 고정
  const ex=yr.filter(r=>T(r)==="지출"),names=Object.keys(CATCOL),ds=names.map(n=>bar(n,monthly(ex.filter(r=>r.cat===n),ui.year),CATCOL[n]));
  const rest=ex.filter(r=>!CATCOL[r.cat]);if(rest.length)ds.push(bar("기타 분류",monthly(rest,ui.year),OTHER));
  ds.forEach(d=>{d.borderWidth={top:2};d.borderRadius=0;});
  chart("cCat",{type:"bar",stacked:true,months:mspan(ui.year),data:{labels:MLAB,datasets:ds.filter(d=>d.data.some(v=>v))}});
  if(ui.month){const cum=(y,m)=>{const dim=new Date(y,m,0).getDate(),a=Array(31).fill(null);let run=0;const by={};CX.filter(r=>inP(r,y,m)&&f(r)&&T(r)==="지출").forEach(r=>by[+r.date.slice(8)]=(by[+r.date.slice(8)]||0)+r.amount);
      const lim=(ymOf(y,m)===META.today.slice(0,7))?+META.today.slice(8):dim;for(let d=1;d<=lim;d++){run+=by[d]||0;a[d-1]=run;}return a;};
    const [py,pm]=prevPeriod();
    chart("cPace",{type:"line",data:{labels:Array.from({length:31},(_,i)=>i+1+"일"),datasets:[line(`${ui.month}월`,cum(ui.year,ui.month),COL.지출),line(`${pm}월`,cum(py,pm),OTHER,[5,4])].map(d=>({...d,pointRadius:0}))},
      options:{scales:{x:{grid:{display:false},ticks:{font:FONT,color:"#5A6172",maxTicksLimit:8}},y:{grid:{color:"#EDEFF4"},border:{display:false},ticks:{font:FONT,color:"#5A6172",maxTicksLimit:5,callback:v=>short(v)}}}}});
  }else chart("cPace",{type:"line",months:mspan(ui.year),data:{labels:MLAB,datasets:USERS.filter(u=>who==="전체"||u===who).map(u=>line(u,monthly(CX.filter(r=>r.user===u&&T(r)==="지출"),ui.year),COL[u]))}});
  const exP=p.filter(r=>T(r)==="지출");
  const tot=sum(exP),mk=(sel,pairs,fn,cls)=>{const items=pairs.map(([n,v])=>({name:n||"(없음)",val:v,cls,sub:tot>0?Math.round(v/tot*100)+"%":"",click:()=>drill(fn(n))}));$(sel).innerHTML=rankHTML(items);bindRank(sel,items);};
  mk("#rMemo",groupSum(exP.filter(r=>r.memo),r=>r.memo).slice(0,8),n=>({memo:n,type:"지출",...(who!=="전체"?{user:who}:{})}),"");
  mk("#rPay",groupSum(exP,r=>r.pay),n=>({pay:n||[""],type:"지출",...(who!=="전체"?{user:who}:{})}),"neutral");
  const ys=[...new Set(CX.map(r=>r.date.slice(0,4)))].sort().reverse();
  $("#years").innerHTML=`<table><thead><tr><th>연도</th><th class="r">수입</th><th class="r">지출</th><th class="r">저축</th><th class="r">남은 돈</th><th class="r">저축률</th><th class="r">월평균 지출</th></tr></thead><tbody>${ys.map(y=>{const a=agg(CX.filter(r=>r.date.startsWith(y)&&f(r))),n=monthsWithData(+y).size||1;
    return `<tr><td><b>${y}</b> <span class="muted small">${n}개월</span></td><td class="r">${N(a.수입)}</td><td class="r">${N(a.지출)}</td><td class="r">${N(a.저축)}</td><td class="r">${N(a.bal)}</td><td class="r">${Math.round(a.rate*100)}%</td><td class="r">${N(a.지출/n)}</td></tr>`;}).join("")}</tbody></table>`;
  renderSettle(P());
}
function renderPivot(yr0){
  const dim=ui.pdim,keyFn=dim==="cat"?r=>r.cat:dim==="user"?r=>r.user:r=>r.pay||"(없음)",fkey=dim==="cat"?"cat":dim==="user"?"user":"pay";
  const ps=fst("pv:"+dim),pcol=[{k:"t",label:"구분",sl:[],get:T,order:["수입","지출","저축"]},{k:"n",label:dim==="cat"?"분류":dim==="user"?"담당자":"거래수단",sl:[],get:keyFn,...(dim==="user"?{order:USERS}:{})}],yr=fRows({f:ps.f,q:""},pcol,yr0),part=fAny(ps),nf=[].concat(ps.f.n||[]).map(v=>v==="(없음)"?"":v);tabSync();$("#pvT").innerHTML=fHead(ps,[pcol[0]]);
  const act=monthsWithData(ui.year),nM=Math.max(1,act.size),lo=act.size?Math.min(...act):1,hi=act.size?Math.max(...act):12,ms=Array.from({length:hi-lo+1},(_,i)=>lo+i);   // 기록이 있는 달만
  const keep=$("#pivot").dataset.y===ui.year+"-"+ui.month?$("#pivot").scrollLeft:null;
  const cell=(v,click,tint)=>`<td class="r num ${click?"c":""} ${v?"":"zero"}" ${click?`data-f='${esc(JSON.stringify(click))}'`:""} ${tint?`style="background:${tint}"`:""}>${v?N(v):"·"}</td>`;
  const rowHTML=(label,arr,cls,clickBase,color,labelAttr="")=>{const tot=arr.reduce((s,v)=>s+v,0),mx=Math.max(...arr.map(Math.abs),1);
    return `<tr class="${cls||""}"><td ${labelAttr} title="${esc(label)}">${esc(label)}</td>${ms.map(m=>[arr[m-1],m]).map(([v,m])=>cell(v,clickBase?{...clickBase,m}:null,color&&v>0?hexA(color,.06+.3*v/mx):"")).join("")}<td class="r num tot">${N(tot)}</td><td class="r num">${N(tot/nM)}</td></tr>`;};
  let h=`<table class="pivot"><thead><tr><th>${fBtn(ps,pcol[1])}</th>${ms.map(m=>`<th class="r${m===ui.month?" cur":""}" data-m="${m}">${m}월</th>`).join("")}<th class="r">합계</th><th class="r">월평균</th></tr></thead><tbody>`;
  const totals={};
  for(const t of ["수입","지출","저축"]){const rows=yr.filter(r=>T(r)===t);totals[t]=monthly(rows,ui.year);if(part&&!rows.length)continue;
    h+=rowHTML(t+" 합계",totals[t],"sec",{type:t,...(nf.length?{[fkey]:nf}:{})});
    for(const [k] of groupSum(rows,keyFn)){const kr=rows.filter(r=>keyFn(r)===k),open=ui.popen[t+k];
      const expandable=dim==="cat"&&new Set(kr.map(r=>r.sub)).size>1;
      h+=rowHTML(k,monthly(kr,ui.year),"",{type:t,[fkey]:k==="(없음)"?[""]:k},COL[t],expandable?`class="tw ${open?"open":""}" data-tw="${esc(t+k)}"`:"");
      if(expandable&&open)for(const [s] of groupSum(kr,r=>r.sub))h+=rowHTML(s||"(세부항목 없음)",monthly(kr.filter(r=>r.sub===s),ui.year),"subrow",{type:t,cat:k,sub:s||[""]});}}
  const bal=Array.from({length:12},(_,i)=>totals.수입[i]-totals.지출[i]-totals.저축[i]);
  if(!part){h+=rowHTML("남은 돈",bal,"total");
  const tI=totals.수입.reduce((s,v)=>s+v,0),tS=totals.저축.reduce((s,v)=>s+v,0);
  h+=`<tr><td>저축률</td>${ms.map(m=>m-1).map(i=>`<td class="r num ${totals.수입[i]?"":"zero"}">${totals.수입[i]?Math.round(totals.저축[i]/totals.수입[i]*100)+"%":"·"}</td>`).join("")}<td class="r num tot">${tI?Math.round(tS/tI*100)+"%":"·"}</td><td></td></tr>`;}h+=`</tbody></table>${part?`<p class="small muted">필터한 항목만 더한 합계예요. 남은 돈과 저축률은 필터를 풀면 보여요.</p>`:""}`;
  $("#pivot").innerHTML=h;["#pivot","#pvT"].forEach(x=>fBind(x,{f:ps.f,q:"",get sort(){return null;},set sort(v){}},pcol,yr0,()=>renderPivot(yr0)));$("#pivot").dataset.y=ui.year+"-"+ui.month;
  if(keep!==null)$("#pivot").scrollLeft=keep;else{const th=$("#pivot th.cur"),st=$("#pivot th");if(th)$("#pivot").scrollLeft=Math.max(0,th.offsetLeft-st.offsetWidth-24);}
  $$("#pivot [data-tw]").forEach(td=>td.onclick=()=>{ui.popen[td.dataset.tw]=!ui.popen[td.dataset.tw];renderPivot(yr0);});
  $$("#pivot td.c").forEach(td=>td.onclick=()=>{const f=JSON.parse(td.dataset.f),m=f.m;delete f.m;if(ui.aperson!=="전체"&&!f.user)f.user=ui.aperson;drill(f,m);});
}
const hexA=(hex,a)=>{const n=parseInt(hex.slice(1),16);return `rgba(${n>>16},${n>>8&255},${n&255},${a.toFixed(3)})`;};
function renderSettle(p,who=ui.aperson){
  const common=p.filter(r=>T(r)==="지출"&&(isSharedCat(r.cat)||r.user==="공통")),sp=SET.goals.split;
  const pc=sum(common.filter(r=>r.user==="__A__")),ph=sum(common.filter(r=>r.user==="__B__")),pj=sum(common.filter(r=>r.user==="공통")),tot=pc+ph;
  const fairC=tot*(sp.__A__/((sp.__A__+sp.__B__)||1)),diff=Math.round(pc-fairC);
  const shared=SET.cats.filter(c=>c.shared).map(c=>c.name);
  const me=who,you=me==="__A__"?"__B__":"__A__",paid=me==="__A__"?pc:ph,part=tot*(sp[me]||0)/((sp.__A__+sp.__B__)||1),gap=me==="__A__"?diff:-diff;
  if(who!=="전체"){$("#settle").innerHTML=`<div class="chead"><div><h2>${who==="공통"?"공통으로 기록한 지출":who+" 공통 지출 정산"}</h2><div class="sub">${periodLabel()} · 공통 분류(${shared.length?esc(shared.join(", ")):"설정에서 지정"})</div></div></div>
    ${who==="공통"?`<dl class="kv"><dt><span class="who"><i class="u-공통"></i>공통으로 기록</span></dt><dd class="num">${won(pj)}</dd></dl><div class="note" style="margin-top:14px">누가 냈는지 정해지지 않아 정산에는 넣지 않아요.</div>`
    :`<dl class="kv"><dt><span class="who"><i class="u-${me}"></i>${me}이 결제</span></dt><dd class="num">${won(paid)}</dd><dt>${me} 몫 (${sp[me]}%)</dt><dd class="num">${won(part)}</dd></dl><div class="note" style="margin-top:14px">${tot<=0?"각자 결제한 공통 지출이 없어요.":Math.abs(gap)<1000?"<b>정산할 차이가 거의 없어요.</b>":gap>0?`${you}에게서 <b>${won(gap)}</b>을 받으면 맞춰져요.`:`${you}에게 <b>${won(-gap)}</b>을 보내면 맞춰져요.`}</div>`}`.replace("__A__이 결제","__A__가 결제");return;}
  $("#settle").innerHTML=`<div class="chead"><div><h2>공통 지출 정산</h2><div class="sub">${periodLabel()} · 공통 분류(${shared.length?esc(shared.join(", ")):"설정에서 지정"})와 ‘공통’ 담당 지출</div></div>
    <label class="small muted">__A__ 부담 <input type="number" id="spC" min="0" max="100" value="${sp.__A__}" class="inp" style="width:64px;display:inline-block;padding:5px 8px"> %</label></div>
    <dl class="kv"><dt><span class="who"><i class="u-__A__"></i>__A__가 결제</span></dt><dd class="num">${won(pc)}</dd><dt><span class="who"><i class="u-__B__"></i>__B__이 결제</span></dt><dd class="num">${won(ph)}</dd>
    <dt><span class="who"><i class="u-공통"></i>공통으로 기록</span></dt><dd class="num">${won(pj)} <span class="muted small" style="font-weight:500">정산 대상 아님</span></dd></dl>
    <div class="note" style="margin-top:14px">${tot<=0?"각자 결제한 공통 지출이 없어요.":Math.abs(diff)<1000?"<b>정산할 차이가 거의 없어요.</b>":`<b>${diff>0?"__B__ → __A__":"__A__ → __B__"} ${won(Math.abs(diff))}</b>을 보내면 ${sp.__A__}:${sp.__B__}으로 맞춰져요.`}</div>`;
  $("#spC").onchange=e=>{const c=Math.max(0,Math.min(100,Math.round(+e.target.value||0)));SET.goals.split={__A__:c,__B__:100-c};saveSetSoon();renderSettle(p);};
}

/* ================= 분석 › 수입 ================= */
const median=a=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const incKey=r=>r.sub||r.cat;
/* 평소 월수입 = 비교 대상 달들의 중앙값(퇴직금·상여 같은 큰 한 건에 흔들리지 않게) */
function usualIncome(f){const m=new Map(),cur=META.today.slice(0,7),lim=ui.month?ymOf(ui.year,ui.month):"9999-99";
  CX.filter(r=>T(r)==="수입"&&f(r)).forEach(r=>{const k=r.date.slice(0,7);if(k<cur&&k<lim&&(ui.month||k.startsWith(ui.year+"-")))m.set(k,(m.get(k)||0)+r.amount);});
  const v=[...m.entries()].sort().slice(ui.month?-6:-12).map(x=>x[1]);return {v:Math.round(median(v)),n:v.length};}
function renderIncome(head){
  const who=ui.aperson,f=r=>who==="전체"||r.user===who,pf=who==="전체"?{}:{user:who};
  const p=P().filter(f),a=agg(p),[py,pm]=prevPeriod(),pp=CX.filter(r=>inP(r,py,pm)&&f(r)),b=agg(pp),prevName=ui.month?"지난달":"작년";
  const inc=p.filter(r=>T(r)==="수입"),u=usualIncome(f),yr=CX.filter(r=>r.date.startsWith(ui.year+"-")&&T(r)==="수입");
  const byM=monthly(yr.filter(f),ui.year),act=byM.filter(v=>v>0),diff=a.수입-u.v;
  const kpi=(k,v,s)=>`<div class="card kpi"><div class="sub">${k}</div><div class="kv1 num">${v}</div><div class="small muted">${s||"&nbsp;"}</div></div>`;
  $("#view").innerHTML=head+`
  <div class="grid g4">
    ${kpi(periodLabel()+" 수입",N(a.수입),b.수입?prevName+" 대비 "+delta(a.수입,b.수입):inc.length+"건")}
    ${kpi("평소 월수입",u.n?N(u.v):"–",u.n?`${ui.month?"직전":"올해"} ${u.n}개월의 중앙값`:"비교할 이전 기록이 없어요")}
    ${ui.month?kpi("평소와 차이",u.n?(diff>=0?"+":"−")+N(Math.abs(diff)):"–",u.n&&u.v?`평소의 ${Math.round(a.수입/u.v*100)}%`:""):kpi("월수입 범위",act.length?`${short(Math.min(...act))}~${short(Math.max(...act))}`:"–","가장 적은 달과 많은 달")}
    ${kpi("수입 중 쓴 비율",a.수입>0?Math.round(a.지출/a.수입*100)+"%":"–",a.수입>0?`저축 ${Math.round(a.rate*100)}% · ${a.bal>=0?"남음":"모자람"} ${Math.round(Math.abs(a.bal)/a.수입*100)}%`:"")}
  </div>
  <div class="card" style="margin-bottom:16px"><div class="chead"><div><h2>수입이 흘러간 곳</h2><div class="sub">${periodLabel()} · 왼쪽이 들어온 돈, 오른쪽이 나간 곳 · 항목을 누르면 내역으로 이동</div></div></div><div id="flowSvg"></div></div>
  <div class="grid g2">
    <div class="card"><div class="chead"><div><h2>월별 수입 추이</h2><div class="sub">${ui.year}년 · 점선은 평소 월수입</div></div></div><div class="cv"><canvas id="cIncM"></canvas></div></div>
    <div class="card"><div class="chead"><div><h2>${who==="전체"?"담당자별 월수입":who+" 월수입"}</h2><div class="sub">${ui.year}년 · 막대를 누르면 그 달로 이동</div></div></div><div class="cv"><canvas id="cIncU"></canvas></div></div>
  </div>
  <div class="grid g2">
    <div class="card"><div class="chead"><div><h2>수입에서 살펴볼 점</h2><div class="sub">${periodLabel()}</div></div></div><ul class="insights" id="incIns"></ul></div>
    <div class="card"><div class="chead"><div><h2>수입 항목별</h2><div class="sub">세로선은 ${prevName} 금액</div></div></div><div id="rInc"></div></div>
  </div>
  <div class="card"><div class="chead"><div><h2>금액이 큰 수입</h2><div class="sub">${periodLabel()} · 상위 8건</div></div></div><div id="incTop"></div></div>`;
  bindAnaHead();
  // 항목별
  const pi=new Map(groupSum(pp.filter(r=>T(r)==="수입"),incKey)),items=groupSum(inc,incKey).map(([n,v])=>({name:n,val:v,cls:"inc",mark:pi.get(n)||0,markLabel:prevName+" "+won(pi.get(n)||0),
    sub:(a.수입>0?Math.round(v/a.수입*100)+"%":"")+(pi.get(n)?" · "+delta(v,pi.get(n)):""),click:()=>drill({type:"수입",...(inc.some(r=>r.sub===n)?{sub:n,cat:inc.find(r=>r.sub===n).cat}:{cat:n}),...pf})}));
  $("#rInc").innerHTML=rankHTML(items,{empty:"이 기간 수입이 없어요"});bindRank("#rInc",items);
  // 살펴볼 점
  const out=[],big=[...inc].sort((x,y)=>y.amount-x.amount)[0];
  if(!inc.length)out.push(["info","이 기간에는 수입 기록이 없어요."]);
  else{
    if(big&&big.amount>=a.수입*.4&&inc.length>1){const rest=a.수입-big.amount;
      out.push(["info",`가장 큰 한 건은 ‘${esc(big.memo||big.sub||big.cat)}’ <b>${won(big.amount)}</b>(${Math.round(big.amount/a.수입*100)}%)이에요. 이 건을 빼면 수입은 <b>${won(rest)}</b>입니다${ui.month&&u.v?` (평소의 ${Math.round(rest/u.v*100)}%)`:""}.`]);}
    if(ui.month&&u.n&&u.v&&Math.abs(diff)>=u.v*.1)out.push([diff>0?"ok":"warn",`평소 월수입보다 <b>${won(Math.abs(diff))}</b> ${diff>0?"많아요":"적어요"}${diff<0&&ymOf(ui.year,ui.month)===META.today.slice(0,7)?". 아직 이번 달이 끝나지 않았어요":""}.`]);
    if(u.v>0&&ui.month)out.push([a.지출<=u.v?"ok":"warn",`이 기간 지출은 평소 월수입의 <b>${Math.round(a.지출/u.v*100)}%</b>예요. ${a.지출<=u.v?"평소 수입만으로 감당되는 수준입니다.":"평소 수입만으로는 모자랍니다."}`]);
    if(items[0]&&a.수입>0)out.push(["info",`‘${esc(items[0].name)}’ 비중이 <b>${Math.round(items[0].val/a.수입*100)}%</b>로 가장 커요${items.length>1?`. 나머지 ${items.length-1}개 항목은 ${won(a.수입-items[0].val)}입니다`:""}.`]);
    if(a.bal<0)out.push(["warn",`지출과 저축이 수입보다 <b>${won(-a.bal)}</b> 많아요.`]);}
  $("#incIns").innerHTML=insHTML(out);
  const top=[...inc].sort((x,y)=>y.amount-x.amount).slice(0,8);
  $("#incTop").innerHTML=top.length?`<div class="txlist">${top.map(r=>txRow(r,{noCheck:true,date:true})).join("")}</div>`:`<div class="empty">이 기간 수입이 없어요</div>`;bindTxRows("#incTop");
  // 차트
  const mine=yr.filter(f),ds=Object.keys(INCOL).map(n=>bar(n,monthly(mine.filter(r=>incKey(r)===n),ui.year),INCOL[n])),rest=mine.filter(r=>!INCOL[incKey(r)]);
  if(rest.length)ds.push(bar("그 밖의 수입",monthly(rest,ui.year),OTHER));
  ds.forEach(d=>{d.borderWidth={top:2};d.borderRadius=0;d.order=2;});const use=ds.filter(d=>d.data.some(v=>v));
  if(u.v)use.push({...line("평소 월수입",Array(12).fill(u.v),"#5B6473",[5,4]),type:"line",pointRadius:0,pointHoverRadius:0,order:1,stack:"usual"});
  const goM={onClick:(e,els)=>{if(els.length){ui.month=els[0].index+mspan(ui.year)[0];render();}}};
  const none=id=>{$("#"+id).parentElement.innerHTML=`<div class="empty">${ui.year}년 ${who==="전체"?"":who+" "}수입 기록이 없어요</div>`;},room={layout:{padding:{top:20}}};
  if(mine.length)chart("cIncM",{type:"bar",stacked:true,months:mspan(ui.year),tops:true,data:{labels:MLAB,datasets:use},options:{...goM,...room}});else none("cIncM");
  if(mine.length)chart("cIncU",{type:"bar",months:mspan(ui.year),tops:who!=="전체",data:{labels:MLAB,datasets:USERS.filter(u=>who==="전체"||u===who).map(x=>bar(x,monthly(yr.filter(r=>r.user===x),ui.year),COL[x])).filter(d=>d.data.some(v=>v))},options:{...goM,...room}});else none("cIncU");
  drawFlow(p,pf);
}
/* 수입 → 지출·저축·남은 돈 흐름도. 환불처럼 합계가 마이너스인 항목은 반대편으로 옮겨 양쪽 합이 항상 같다. */
function drawFlow(p,pf){
  const el=$("#flowSvg"),L=[],R=[];
  const put=(home,away,n,v,c,click,neg)=>{if(v>0)home.push({n,v,c,click});else if(v<0)away.push({n:n+neg,v:-v,c,click});};
  const of=t=>p.filter(r=>T(r)===t);
  groupSum(of("수입"),incKey).forEach(([n,v])=>{const r=of("수입").find(x=>incKey(x)===n);put(L,R,n,v,COL.수입,()=>drill({type:"수입",cat:r.cat,sub:r.sub,...pf})," 차감");});
  groupSum(of("지출"),r=>r.cat).forEach(([n,v])=>put(R,L,n,v,COL.지출,()=>drill({type:"지출",cat:n,...pf})," 환급"));
  const fold=(arr,max,name,t)=>{arr.sort((x,y)=>y.v-x.v);if(arr.length<=max)return arr;const tail=arr.slice(max-1);return [...arr.slice(0,max-1),{n:`${name} ${tail.length}개`,v:tail.reduce((s,x)=>s+x.v,0),c:tail[0].c,click:()=>drill({type:t,...pf})}];};
  let l=fold(L,6,"그 밖의 수입","수입"),r=fold(R,7,"그 밖의 지출","지출");
  put(r,l,"저축",sum(of("저축")),COL.저축,()=>drill({type:"저축",...pf})," 인출");
  const bal=l.reduce((s,x)=>s+x.v,0)-r.reduce((s,x)=>s+x.v,0);
  if(bal>0)r.push({n:"남은 돈",v:bal,c:"#93a0b8"});if(bal<0)l.push({n:"기존 잔고",v:-bal,c:"#c2371c"});
  const tot=l.reduce((s,x)=>s+x.v,0);if(!tot){el.innerHTML=`<div class="empty">이 기간에는 표시할 흐름이 없어요</div>`;return;}
  const W=Math.max(280,el.clientWidth),sm=W<560,lw=sm?88:150,nw=10,k=(sm?250:300)/tot,slot=34,gap=6,top=26;
  const hgt=a=>a.reduce((s,x)=>s+Math.max(slot,x.v*k),0)+gap*(a.length-1),H=Math.max(hgt(l),hgt(r),tot*k)+top,mx=W/2-nw/2,my=top+(H-top-tot*k)/2;
  const cut=s=>sm&&s.length>7?s.slice(0,6)+"…":s;
  const side=(arr,left)=>{let y=top+(H-top-hgt(arr))/2,m=my;return arr.map(x=>{const h=x.v*k,sl=Math.max(slot,h),y0=y+(sl-h)/2,hh=Math.max(1.5,h),x1=left?lw+nw:mx+nw,x2=left?mx:W-lw-nw,a=left?y0:m,b=left?m:y0,c=(x1+x2)/2;y+=sl+gap;m+=h;
    const tx=left?lw-8:W-lw+8,cy=y0+h/2,an=left?"end":"start",pc=Math.round(x.v/tot*100);
    return `<g ${x.click?'class="fl" role="button" tabindex="0"':""} aria-label="${esc(x.n)} ${won(x.v)} ${pc}%"><title>${esc(x.n)} ${won(x.v)} (${pc}%)</title>
      <rect x="${left?0:W-lw-nw}" y="${cy-slot/2}" width="${lw+nw}" height="${slot}" fill="transparent"/>
      <path d="M${x1},${a}C${c},${a} ${c},${b} ${x2},${b}V${b+hh}C${c},${b+hh} ${c},${a+hh} ${x1},${a+hh}Z" fill="${x.c}" class="rib"/><rect x="${left?lw:W-lw-nw}" y="${y0}" width="${nw}" height="${hh}" rx="${Math.min(3,hh/2)}" fill="${x.c}"/>
      <text x="${tx}" y="${cy-2}" text-anchor="${an}" class="fn">${esc(cut(x.n))}</text><text x="${tx}" y="${cy+13}" text-anchor="${an}" class="fv">${sm?short(x.v):N(x.v)} · ${pc}%</text></g>`;}).join("");};
  const h=side(l,true)+side(r,false)+`<rect x="${mx}" y="${my}" width="${nw}" height="${tot*k}" rx="3" fill="#0B1020"/><text x="${W/2}" y="${my-9}" text-anchor="middle" class="fn">${sm?short(tot):won(tot)}</text>`;
  el.innerHTML=`<svg class="flowsvg" width="${W}" height="${Math.ceil(H)}" viewBox="0 0 ${W} ${Math.ceil(H)}" role="group" aria-label="수입 흐름도">${h}</svg>`;
  const cl=[...l,...r].filter(x=>x.click);el.querySelectorAll(".fl").forEach((g,i)=>{g.onclick=cl[i].click;g.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();cl[i].click();}};});
}

/* ================= 투자 ================= */
const ivLatest=(L=INV)=>{const by={};[...L].sort((a,b)=>a.ym.localeCompare(b.ym)).forEach(r=>by[r.product+"|"+(r.owner||"공통")]=+r.value||0);return Object.values(by).reduce((s,v)=>s+v,0);};
const saveInv=()=>write(()=>api("/api/invest/replace",{invest:INV}));
function renderInvest(){
  const who=ui.iwho||"전체",IV=who==="전체"?INV:INV.filter(r=>(r.owner||"공통")===who);tabSync();
  const val=ivLatest(IV),con=IV.reduce((s,r)=>s+(+r.contribution||0),0),pl=val-con,yms=[...new Set(IV.map(r=>r.ym))].sort(),last=yms[yms.length-1];
  const prods=[...new Set([...INV.map(r=>r.product),...SET.invest_products])].filter(Boolean);
  const kpi=(k,v,s)=>`<div class="card"><div class="sub" style="margin:0 0 4px">${k}</div><div class="num" style="font-size:24px;font-weight:800;letter-spacing:-.02em">${v}</div><div class="small muted">${s||"&nbsp;"}</div></div>`;
  const cum={},rows=[...IV].sort((a,b)=>a.ym.localeCompare(b.ym)||a.product.localeCompare(b.product)).map(r=>{const k=r.product+"|"+(r.owner||"공통");cum[k]=(cum[k]||0)+(+r.contribution||0);return {...r,owner:r.owner||"공통",cum:cum[k],pl:(+r.value||0)-cum[k]};});
  $("#view").innerHTML=`<div class="chips iwho">${["전체",...USERS].map(u=>`<button class="chip ${u===who?"on":""}" data-u="${u}">${u!=="전체"?`<i class="sw u-${u}" style="margin-right:6px"></i>`:""}${u}</button>`).join("")}</div><div class="grid g3">${kpi("평가액",N(val),last?last+" 기준":"")}${kpi("누적 납입",N(con))}${kpi("평가손익",(pl>=0?"+":"−")+N(Math.abs(pl)),con?`수익률 ${(pl/con*100).toFixed(1)}%`:"")}</div>
  <div class="card" style="margin-bottom:16px"><div class="chead"><div><h2>월별 기록</h2><div class="sub">매달 말 상품별로 그달 납입액과 평가액을 적어요. 같은 월·상품·담당자는 덮어씁니다.</div></div></div>
    <div class="setrow"><input type="month" class="inp" id="ivYm" style="width:150px" value="${last||META.today.slice(0,7)}"><select class="inp" id="ivOwner" style="width:100px">${["공통","__A__","__B__"].map(u=>`<option ${u===who?"selected":""}>${u}</option>`).join("")}</select>
      <input class="inp" id="ivProd" list="ivList" placeholder="상품명" style="flex:1;min-width:140px"><datalist id="ivList">${prods.map(p=>`<option value="${esc(p)}">`).join("")}</datalist>
      <input class="inp" id="ivCon" inputmode="numeric" placeholder="이번 달 납입" style="width:140px"><input class="inp" id="ivVal" inputmode="numeric" placeholder="월말 평가액" style="width:140px"><button class="btn primary" id="ivAdd">기록</button></div></div>
  ${IV.length?`<div class="grid g2"><div class="card"><div class="chead"><div><h2>납입 누계와 평가액</h2></div></div><div class="cv"><canvas id="cIv"></canvas></div></div>
    <div class="card"><div class="chead"><div><h2>상품별 평가액</h2></div></div><div class="cv"><canvas id="cIvP"></canvas></div></div></div>
  <div class="card"><div class="tscroll" id="ivT"></div></div>`
  :`<div class="card empty">${who==="전체"?"":who+" 담당의 "}투자 기록이 아직 없어요. 위에서 상품과 금액을 적으면 추이와 수익이 표시됩니다.</div>`}`;
  $("#ivAdd").onclick=()=>{const ym=$("#ivYm").value,product=$("#ivProd").value.trim(),owner=$("#ivOwner").value;if(!ym||!product){toast("월과 상품명을 입력하세요",{bad:true});return;}
    const num=id=>Math.round(+$(id).value.replace(/[^\d.-]/g,"")||0),ex=INV.find(r=>r.ym===ym&&r.product===product&&(r.owner||"공통")===owner);
    if(ex){ex.contribution=num("#ivCon");ex.value=num("#ivVal");}else INV.push({id:uid(),ym,product,owner,contribution:num("#ivCon"),value:num("#ivVal"),memo:""});
    if(!SET.invest_products.includes(product)){SET.invest_products.push(product);api("/api/settings",SET);}saveInv();};
  $$(".iwho .chip").forEach(b=>b.onclick=()=>{ui.iwho=b.dataset.u;render();});if(!IV.length)return;
  const nc=(k,label)=>({k,label,num:true,r:1,get:r=>+r[k]||0,sl:["작은 순","큰 순"]});
  fTable("#ivT",fst("iv"),[{k:"ym",label:"월",get:r=>r.ym,sl:["오래된 순","최근 순"]},{k:"owner",label:"담당자",get:r=>r.owner,order:USERS},{k:"product",label:"상품",get:r=>r.product},nc("contribution","납입"),nc("value","평가액"),nc("cum","누적 납입"),nc("pl","평가손익")],rows,r=>`<tr><td>${r.ym}</td><td><span class="who"><i class="u-${r.owner}"></i>${r.owner}</span></td><td><b>${esc(r.product)}</b></td><td class="r">${N(r.contribution||0)}</td><td class="r">${N(r.value||0)}</td><td class="r muted">${N(r.cum)}</td><td class="r">${r.pl>=0?"+":"−"}${N(Math.abs(r.pl))}</td><td class="r"><button class="btn sm ghost" data-del="${r.id}">삭제</button></td></tr>`,
    {tail:1,after:()=>$$("#ivT [data-del]").forEach(b=>b.onclick=()=>{INV=INV.filter(r=>r.id!==b.dataset.del);saveInv();})});
  let run=0;const conC=yms.map(ym=>run+=IV.filter(r=>r.ym===ym).reduce((s,r)=>s+(+r.contribution||0),0));
  const keys=[...new Set(IV.map(r=>r.product))],valAt=(ym,pr)=>{const by={};IV.filter(r=>r.ym<=ym&&(!pr||r.product===pr)).sort((a,b)=>a.ym.localeCompare(b.ym)).forEach(r=>by[r.product+"|"+(r.owner||"공통")]=+r.value||0);return Object.values(by).reduce((s,v)=>s+v,0);};
  chart("cIv",{type:"line",data:{labels:yms,datasets:[line("평가액",yms.map(ym=>valAt(ym)),COL.수입),line("누적 납입",conC,OTHER,[5,4])]}});
  chart("cIvP",{type:"line",data:{labels:yms,datasets:keys.slice(0,7).map((k,i)=>line(k,yms.map(ym=>valAt(ym,k)||null),PAL[i]))}});
}

/* ================= 설정 ================= */
function renderSettings(){
  const g=SET.goals,bi=baseIncome();
  const tabs=[["rec","고정지출"],["goal","예산·목표"],["cat","분류·거래수단"],["look","화면"],["data","데이터·백업"],["phone","계정"],["help","도움말"]],sec=k=>`<section data-sec="${k}" ${ui.setTab===k?"":"hidden"}>`;
  $("#view").innerHTML=`<div class="settabs" id="setTabs">${tabs.map(([k,l])=>`<button class="chip ${ui.setTab===k?"on":""}" data-s="${k}">${l}</button>`).join("")}</div>
  ${sec("phone")}
    <div class="card" id="mobCard"><div class="chead"><div><h2>휴대폰에서 쓰기</h2><div class="sub">PC가 켜져 있고 가계부가 실행 중일 때 접속할 수 있어요</div></div></div><div id="mob" class="muted small">불러오는 중…</div></div><div id="devBox"></div></section>
  ${sec("rec")}<div class="card"><div class="chead"><div><h2>고정지출 · 매월 자동 등록</h2><div class="sub">월세·보험·구독료·적금처럼 매달 같은 날 나가는 항목</div></div><div class="setrow">${qBox("recQ",fst("rec"),"고정지출 찾기")}<button class="btn primary" id="recAdd">추가</button></div></div><div id="recList" class="gtb ledger"></div></div></section>
  ${sec("goal")}<div class="card" id="goalCard"><div class="chead"><div><h2>예산과 목표</h2><div class="sub">기준 월소득의 몇 %를 저축하고, 분류별로 몇 %까지 쓸지 정합니다</div></div></div>
    <div class="grid g2" style="margin:0"><div>
      <div class="gline"><span><b>기준 월소득</b><div class="small muted">${bi.auto?`비워 두면 최근 3개월 평균(${won(bi.v)})을 씁니다`:"직접 입력한 값 사용 중"}</div></span><span></span><input class="inp num" id="gBase" inputmode="numeric" placeholder="자동" value="${g.base_income||""}"></div>
      <div class="gline"><span><b>저축 목표</b></span><input class="inp" id="gSav" inputmode="numeric" value="${g.saving_pct||""}"><span class="small muted">% → 월 ${short(bi.v*(g.saving_pct||0)/100)}</span></div>
      <div class="gline"><span><b>연간 저축 목표</b><div class="small muted">올해 모을 금액. 홈에서 달성률과 연말 예상을 보여줍니다</div></span><span></span><input class="inp num" id="gYear" inputmode="numeric" placeholder="예: 30000000" value="${g.year_saving||""}"></div>
      <div class="lbl" style="margin-top:14px">비상금</div>
      <div class="gline"><span>목표 금액</span><span></span><input class="inp num" id="gEm" inputmode="numeric" placeholder="예: 10000000" value="${g.emergency.amount||""}"></div>
      <div class="gline"><span>이미 모아 둔 금액<div class="small muted">가계부에 기록하기 전부터 있던 돈</div></span><span></span><input class="inp num" id="gEmBase" inputmode="numeric" placeholder="0" value="${g.emergency.base||""}"></div>
      <div class="gline"><span>비상금으로 셀 저축 항목</span><span></span><select class="inp" id="gEmSub">${[...new Set(SET.cats.filter(c=>c.type==="저축").flatMap(c=>c.subs))].map(x=>`<option ${x===g.emergency.sub?"selected":""}>${esc(x)}</option>`).join("")}</select></div>
      <div class="lbl" style="margin-top:14px">용돈 한도 (월, 원)</div>
      <div class="gline"><span>용돈으로 볼 분류</span><span></span><select class="inp" id="gAlCat">${SET.cats.filter(c=>c.type==="지출").map(c=>`<option ${c.name===g.allowance.cat?"selected":""}>${esc(c.name)}</option>`).join("")}</select></div>
      ${USERS.map(u=>`<div class="gline"><span class="who"><i class="u-${u}"></i>${u}</span><span></span><input class="inp num" data-al="${u}" inputmode="numeric" placeholder="0" value="${g.allowance.amounts[u]||""}"></div>`).join("")}
    </div><div><div class="lbl">분류별 지출 한도 (소득의 %) <span id="gSum" class="muted" style="font-weight:500"></span></div>
      ${SET.cats.filter(c=>c.type==="지출").map(c=>`<div class="gline"><span>${esc(c.name)}</span><input class="inp" data-cp="${esc(c.name)}" inputmode="numeric" placeholder="—" value="${g.cat_pct[c.name]||""}"><span class="small muted num" data-ca="${esc(c.name)}"></span></div>`).join("")}</div></div></div></section>
  ${sec("cat")}<div id="catBox"></div></section>
  ${sec("look")}<div id="lookBox"></div></section>
  ${sec("help")}${helpHtml()}</section>
  ${sec("data")}<div class="card"><div class="chead"><div><h2>데이터와 백업</h2><div class="sub">매일 한 번 자동 백업하고 30일치를 보관합니다</div></div></div>
        <div class="setrow"><button class="btn" id="xXlsx">엑셀로 내보내기</button><button class="btn" id="xCsv">CSV로 내보내기</button><button class="btn" id="xTpl">엑셀 양식 받기</button><button class="btn" id="xImp">엑셀·CSV 올리기</button><button class="btn" id="bkNow">지금 백업</button></div>
        <div id="bkList" style="margin-top:14px"></div>
        <div class="setrow" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line2)"><button class="btn danger" id="clearAll">전체 내역 비우기</button>${META.local&&!META.cloud?`<button class="btn" id="quit">가계부 종료</button>`:""}<span class="small muted">화면 v${UI_VER} · 서버 v${META.version}</span></div></div></section>`;
  $$("#setTabs button").forEach(b=>b.onclick=()=>{ui.setTab=b.dataset.s;$$("#setTabs button").forEach(x=>x.classList.toggle("on",x===b));$$("[data-sec]").forEach(x=>x.hidden=x.dataset.sec!==ui.setTab);renderSide();navBadge();});renderLook();
  // --- 모바일 접속
  if(META.cloud){$("#mobCard h2").textContent="로그인과 계정";$("#mobCard .sub").textContent="앱을 닫거나 30분 동안 쓰지 않으면 자동으로 로그아웃돼요";
    $("#mob").className="";$("#mob").innerHTML=`<dl class="kv"><dt>접속 주소</dt><dd><span class="url">${esc(location.origin+location.pathname)}</span></dd></dl>
      <div class="note" style="margin-top:14px">휴대폰 브라우저에서 이 주소를 열고 메뉴의 <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요. 비밀번호는 각자 따로 씁니다. 바꾸면 다른 기기에서는 다시 로그인해야 합니다.</div>
      <div class="setrow" style="margin-top:12px"><button class="btn" id="pwChg">비밀번호 변경</button><button class="btn" id="dbDown">데이터 파일 내려받기</button><button class="btn" id="logout">이 기기 로그아웃</button></div>`;
    $("#pwChg").onclick=async()=>{const o=prompt("현재 비밀번호");if(!o)return;const n=prompt("새 비밀번호 (12자 이상)");if(!n)return;try{await api("/api/password",{old:o,new:n});toast("비밀번호를 바꿨어요");}catch(e){toast(e.message,{bad:true});}};
    $("#dbDown").onclick=()=>location.href="/api/backup/download?t="+Date.now();
    $("#logout").onclick=async()=>{await api("/api/logout",{});location.reload();};
  }else
  api("/api/access").then(a=>{if(!$("#mob"))return;const ts=a.https?[{url:a.https}]:a.ips;
    $("#mob").className="";$("#mob").innerHTML=a.local?`${ts.length?`<dl class="kv"><dt>휴대폰 주소</dt><dd>${ts.map(x=>`<span class="url">${x.url}</span>`).join(" ")}</dd>`:'<div class="note lkwarn">이 PC에서 Tailscale이 켜져 있지 않아 지금은 휴대폰으로 접속할 수 없어요. 아래 1번부터 해 주세요.</div><dl class="kv">'}
      <dt>접속 PIN</dt><dd><span class="url">${a.pin}</span> <button class="btn sm" id="pinChg">변경</button></dd></dl>
      <div class="note" style="margin-top:14px"><b>아이폰에서 앱처럼 쓰기</b><ol style="margin:8px 0 0;padding-left:20px;line-height:1.8"><li>PC에 Tailscale을 설치하고 로그인해요.</li><li>아이폰 App Store에서 Tailscale을 받아 로그인하고, VPN 구성 추가를 허용해요.</li><li>Safari에서 위의 휴대폰 주소를 열어요.</li><li>PIN을 넣기 전에 공유 버튼 › 홈 화면에 추가를 눌러요.</li><li>홈 화면에 생긴 아이콘으로 열어 기기 이름과 PIN을 넣어요.</li></ol></div>
      <div class="note" style="margin-top:10px">안전을 위해 Tailscale로 연결된 기기만 접속할 수 있어요. ${a.https?"PC가 꺼져 있거나 절전 상태이면 휴대폰에 마지막으로 저장된 내용을 볼 수 있어요. 추가와 수정은 PC가 켜져 있을 때 할 수 있어요.":"PC가 꺼져 있거나 절전 상태이면 열리지 않아요."}</div>`
      :`<div class="note">지금 휴대폰(또는 다른 기기)에서 접속 중입니다. 주소·PIN 변경, 백업 복원, 종료는 가계부가 설치된 PC에서만 할 수 있어요.</div>${isSecureContext?'<div class="note" style="margin-top:10px">가계부를 열 때마다 최신 내용이 이 기기에 저장돼, PC가 꺼져 있어도 볼 수 있어요. 휴대폰 잠금은 꼭 켜 두세요.</div>':""}<dl class="kv" style="margin-top:14px"><dt>이 기기 이름</dt><dd>${esc(a.me||"")} <button class="btn sm" id="devOut">이 기기 연결 끊기</button></dd></dl>`;if(a.local)renderDevs();
    if($("#devOut"))$("#devOut").onclick=async()=>{if(!confirm("이 기기의 연결을 끊을까요? 다시 쓰려면 PIN을 입력해야 해요."))return;await api("/api/logout",{});location.reload();};
    if($("#pinChg"))$("#pinChg").onclick=async()=>{const p=prompt("새 PIN (숫자 6~8자리). 바꾸면 이미 연결된 기기가 모두 끊기고 다시 입력해야 합니다.");if(!p)return;try{await api("/api/pin",{pin:p});toast("PIN을 바꿨어요");renderSettings();}catch(e){toast(e.message,{bad:true});}};});
  // --- 고정지출
  const rs=fst("rec"),rcol=[{k:"day",label:"매월",num:true,get:r=>r.day,sl:["빠른 날짜부터","늦은 날짜부터"]},LCOL[1],LCOL[2],LCOL[3],LCOL[4],LCOL[5],LCOL[6],{k:"state",label:"상태",get:r=>r.active?"사용 중":"중지"},LCOL[7]];
  const drawRec=()=>{const all=[...REC].sort((a,b)=>a.day-b.day),L=fRows(rs,rcol,all),on=L.filter(r=>r.active),ag=agg(on),out=on.filter(r=>T(r)!=="수입");
    $("#recList").innerHTML=REC.length?`<div class="sumstrip"><span>${L.length}건${L.length<REC.length?` (전체 ${REC.length}건)`:""}</span>${["지출","저축","수입"].map(k=>`<span>월 ${k}<b class="num">${N(ag[k])}</b></span>`).join("")}<span class="rsum">${USERS.map(u=>[u,sum(out.filter(r=>r.user===u))]).filter(x=>x[1]).map(([u,v])=>`<span class="who"><i class="u-${u}"></i>${u} <b class="num">${N(v)}</b></span>`).join("")}</span></div>
      ${fHead(rs,rcol,"g")}${L.map(r=>lineRow(r,{attr:`data-rid="${r.id}"`,cls:r.active?"":" off",first:r.day+"일",t2:`매월 ${r.day}일`,extra:r.active?"사용 중":"중지",tags:(r.active?"":'<span class="tag stp">중지</span>')+(r.end_ym?`<span class="tag">${r.end_ym.replace("-",".")}까지</span>`:"")})).join("")||'<div class="empty">조건에 맞는 고정지출이 없어요</div>'}${fAny(rs)?'<button class="btn sm ghost" id="recClr" style="margin-top:12px">필터 지우기</button>':""}`
      :`<div class="empty">등록된 고정지출이 없어요. 내역을 눌러 ‘매월 반복’을 선택해도 등록됩니다.</div>`;
    $$("#recList [data-rid]").forEach(el=>el.onclick=()=>openRecurring(REC.find(r=>r.id===el.dataset.rid)));fBind("#recList",rs,rcol,all,drawRec);if($("#recClr"))$("#recClr").onclick=()=>{rs.f={};rs.q="";$("#recQ").value="";drawRec();};};drawRec();qBind("#recQ",rs,drawRec);
  $("#recAdd").onclick=()=>openRecurring(null);
  // --- 목표
  const sumPct=()=>{const cs=Object.values(g.cat_pct).reduce((s,v)=>s+(+v||0),0),t=cs+(+g.saving_pct||0);$("#gSum").innerHTML=`· 저축 ${g.saving_pct||0}% + 지출 ${cs}% = ${t}%${t>100?' <span class="up">(100% 초과)</span>':""}`;
    $$("[data-ca]").forEach(el=>{const v=g.cat_pct[el.dataset.ca];el.textContent=v&&bi.v?"월 "+short(bi.v*v/100):"";});};sumPct();
  const num=el=>Math.max(0,Math.round(+String(el.value).replace(/[^\d.]/g,"")||0));
  $("#gBase").onchange=e=>{g.base_income=num(e.target);saveSet();};
  $("#gSav").onchange=e=>{g.saving_pct=Math.min(100,num(e.target));saveSet();};
  $("#gYear").onchange=e=>{g.year_saving=num(e.target);saveSet();};
  $("#gEm").onchange=e=>{g.emergency.amount=num(e.target);saveSet();};$("#gEmBase").onchange=e=>{g.emergency.base=num(e.target);saveSet();};
  $("#gEmSub").onchange=e=>{g.emergency.sub=e.target.value;saveSet();};
  $("#gAlCat").onchange=e=>{g.allowance.cat=e.target.value;saveSetSoon();};
  $$("[data-al]").forEach(el=>el.oninput=()=>{const v=num(el);if(v)g.allowance.amounts[el.dataset.al]=v;else delete g.allowance.amounts[el.dataset.al];saveSetSoon();});
  $$("[data-cp]").forEach(el=>el.oninput=()=>{const v=Math.min(100,num(el));if(v)g.cat_pct[el.dataset.cp]=v;else delete g.cat_pct[el.dataset.cp];sumPct();saveSetSoon();});
  renderCats();
  // --- 데이터
  $("#xXlsx").onclick=()=>window.CLOUD.save("xlsx").catch(e=>toast(e.message,{bad:true}));$("#xCsv").onclick=()=>window.CLOUD.save("csv").catch(e=>toast(e.message,{bad:true}));
  $("#xTpl").onclick=()=>location.href="/api/template.xlsx?t="+Date.now();$("#xImp").onclick=()=>$("#imFile").click();
  $("#bkNow").onclick=async()=>{try{await api("/api/backup/now",{});toast("백업했어요");loadBk();}catch(e){toast(e.message,{bad:true});}};
  const loadBk=()=>api("/api/backups").then(b=>{if(!$("#bkList"))return;if(!b.backups.length){$("#bkList").innerHTML='<div class="small muted">아직 백업이 없어요.</div>';return;}$("#bkList").innerHTML='<div class="tscroll bkt" id="bkT"></div>';const kind=x=>x.name.startsWith("auto")?"자동":x.name.startsWith("manual")?"수동":x.name.startsWith("original")?"정리 전 원본":x.name.startsWith("rename")?"이름 변경 전":"복원 전";
    fTable("#bkT",fst("bk"),[{k:"t",label:"백업 시각",num:true,get:x=>x.mtime,sl:["오래된 순","최근 순"]},{k:"kind",label:"종류",get:kind},{k:"n",label:"내역",num:true,r:1,get:x=>x.count??-1,sl:["적은 순","많은 순"]}],b.backups,x=>`<tr><td>${x.mtime}</td><td class="muted">${kind(x)}</td><td class="r">${x.count??"-"}건</td><td class="r">${META.local?`<button class="btn sm" data-rs="${x.name}">이 시점으로 복원</button>`:""}</td></tr>`,{tail:1,after:()=>{
    $$("[data-rs]").forEach(bt=>bt.onclick=async()=>{if(!confirm("이 백업 시점으로 되돌릴까요? 현재 데이터는 ‘복원 전’ 백업으로 먼저 저장됩니다."))return;try{await api("/api/backup/restore",{name:bt.dataset.rs});await load();render();toast("복원했어요");}catch(e){toast(e.message,{bad:true});}});}});});
  loadBk().catch(()=>{if($("#bkList"))$("#bkList").innerHTML='<div class="small muted">PC에 연결되면 볼 수 있어요.</div>';});
  $("#clearAll").onclick=()=>{if(confirm(`내역 ${TX.length}건을 모두 지울까요? 바로 ‘되돌리기’로 복구할 수 있고, 백업에서도 복원할 수 있어요.`))batch(TX.map(r=>r.id),[],"전체 내역 비우기");};
  if($("#quit"))$("#quit").onclick=async()=>{if(!confirm("가계부를 종료할까요? 종료하면 휴대폰에서도 접속할 수 없어요."))return;try{await api("/api/shutdown",{});}catch(e){}document.body.innerHTML='<div style="display:grid;place-items:center;height:100vh;color:#5B6473">가계부를 종료했어요. 이 창은 닫아도 됩니다.</div>';};
}
/* 설정 › 분류·거래수단: 왼쪽에서 분류를 고르면 오른쪽에서 세부항목을 관리한다 */
function renderCats(){
  const box=$("#catBox"),part=ui.catPart||"cat",y=META.today.slice(0,4),yr=CX.filter(r=>r.date.startsWith(y+"-")),nm=Math.max(1,monthsWithData(+y).size),last=L=>L.reduce((m,r)=>r.date>m?r.date:m,""),md=d=>d?d.slice(2).replace(/-/g,"."):"–";
  const sel=catOf(ui.catSel)||SET.cats.find(c=>c.type==="지출")||SET.cats[0];ui.catSel=sel&&sel.name;tabSync();
  box.innerHTML=`<div class="seg cseg" id="cPart"><button data-p="cat" class="${part==="cat"?"on":""}">분류 ${SET.cats.length}</button><button data-p="pay" class="${part==="pay"?"on":""}">거래수단 ${SET.pays.length}</button></div><div id="cBody"></div>`;
  $$("#cPart button").forEach(b=>b.onclick=()=>{ui.catPart=b.dataset.p;renderCats();});
  const see=f=>{ui.year=+y;drill(f,0);},ren=async(kind,cat,old,n)=>{const v=prompt(`‘${old}’의 새 이름${n?` (내역 ${n}건도 함께 바뀝니다)`:""}${kind==="cat"?"":"\n이미 있는 이름을 넣으면 그 항목으로 합쳐집니다."}`,old);if(!v||v.trim()===old)return;
    await write(async()=>{const r=await api("/api/rename",{kind,cat,old,new:v});if(kind==="cat")ui.catSel=r.name;setTimeout(()=>toast(r.merged?`‘${old}’을 ‘${r.name}’에 합쳤어요 (${r.changed}건)`:`이름을 바꿨어요 (내역 ${r.changed}건 반영)`),0);});};
  if(part==="pay"){const own=p=>p.includes("__A__")?"__A__":p.includes("__B__")?"__B__":"공통",rows=SET.pays.map(p=>{const L=TX.filter(r=>r.pay===p);return {p,own:own(p),n:L.length,v:sum(yr.filter(r=>r.pay===p&&T(r)==="지출")),rec:REC.filter(r=>r.pay===p).length,last:last(L)};});
    $("#cBody").innerHTML=`<div class="card"><div class="chead"><div><h2>거래수단</h2><div class="sub">이름을 바꾸면 기존 내역과 고정지출에도 반영돼요. 이름에 ‘__A__’나 ‘__B__’이 있으면 그 사람 것으로 봐요</div></div><div class="setrow"><input class="inp" id="payNew" placeholder="예: __B__ 체크카드(토스)" style="width:240px"><button class="btn primary" id="payAdd">추가</button></div></div><div class="tscroll ctab" id="payT"></div></div>`;
    const num=(k,label,sl)=>({k,label,num:true,r:1,get:x=>x[k],sl});
    fTable("#payT",fst("pay"),[{k:"p",label:"이름",get:x=>x.p},{k:"own",label:"담당자",get:x=>x.own,order:USERS},num("n","내역",["적은 순","많은 순"]),num("v",y+"년 지출",["작은 순","큰 순"]),num("rec","고정지출",["적은 순","많은 순"]),{...num("last","마지막 사용",["오래된 순","최근 순"])}],rows,x=>`<tr><td><button class="lk" data-see="${esc(x.p)}">${esc(x.p)}</button>${x.n||x.rec?"":'<span class="tag">안 씀</span>'}</td><td><span class="who"><i class="u-${x.own}"></i>${x.own}</span></td><td class="r">${x.n}건</td><td class="r"><b>${N(x.v)}</b></td><td class="r">${x.rec?x.rec+"건":"–"}</td><td class="r muted">${md(x.last)}</td><td class="r"><button class="btn sm ghost" data-ren="${esc(x.p)}">이름 바꾸기</button> <button class="btn sm ghost danger" data-rm="${esc(x.p)}">삭제</button></td></tr>`,{tail:1,after:()=>{
      $$("#payT [data-see]").forEach(b=>b.onclick=()=>see({pay:b.dataset.see}));$$("#payT [data-ren]").forEach(b=>b.onclick=()=>ren("pay","",b.dataset.ren,rows.find(x=>x.p===b.dataset.ren).n));
      $$("#payT [data-rm]").forEach(b=>b.onclick=()=>{const x=rows.find(r=>r.p===b.dataset.rm);if(x.n||x.rec){toast(`‘${x.p}’을 쓰는 내역 ${x.n}건${x.rec?`, 고정지출 ${x.rec}건`:""}이 있어요. ‘이름 바꾸기’로 다른 거래수단에 합친 뒤 지워 주세요.`,{bad:true});return;}if(confirm(`‘${x.p}’을 지울까요?`)){SET.pays=SET.pays.filter(p=>p!==x.p);saveSet();}});}});
    const add=()=>{const v=$("#payNew").value.trim();if(!v)return;if(SET.pays.some(p=>p.replace(/\s/g,"")===v.replace(/\s/g,""))){toast("이미 있는 거래수단이에요",{bad:true});return;}SET.pays.push(v);saveSet();};$("#payAdd").onclick=add;$("#payNew").onkeydown=e=>{if(e.key==="Enter")add();};return;}
  const q=fst("cat"),st=new Map(SET.cats.map(c=>[c.name,{n:TX.filter(r=>r.cat===c.name).length,v:sum(yr.filter(r=>r.cat===c.name))}])),used=TX.filter(r=>r.cat===sel.name),selY=yr.filter(r=>r.cat===sel.name),tot=sum(selY),lim=catTarget(sel.name)/periodMonths(),k=q.q.trim().toLowerCase(),show=c=>!k||[c.name,...c.subs].some(s=>s.toLowerCase().includes(k));
  $("#cBody").innerHTML=`<div class="cmd"><aside class="clist">${qBox("catQ",q,"분류·세부항목 찾기")}${["지출","수입","저축"].map(t=>{const L=SET.cats.filter(c=>c.type===t&&show(c)).sort((a,b)=>st.get(b.name).v-st.get(a.name).v),mx=Math.max(1,...L.map(c=>st.get(c.name).v));return L.length?`<h3>${t}</h3>${L.map(c=>`<button class="ci ${c===sel?"on":""}" data-c="${esc(c.name)}" ${c===sel?'aria-current="true"':""}><span><b>${esc(c.name)}</b>${c.shared?'<em>공통</em>':""}</span><span class="num">${short(st.get(c.name).v)}</span><i><s class="t-${t}" style="width:${Math.max(0,st.get(c.name).v)/mx*100}%"></s></i></button>`).join("")}`:"";}).join("")||'<div class="empty">찾는 분류가 없어요</div>'}
      <div class="cadd"><input class="inp" id="catNew" placeholder="새 분류 이름"><select class="inp" id="catType" aria-label="구분">${TYPES.map(t=>`<option>${t}</option>`).join("")}</select><button class="btn" id="catAdd">추가</button></div></aside>
    <section class="cdet"><div class="chead"><div><h2>${esc(sel.name)}</h2><div class="sub">${sel.type} 분류</div></div><div class="setrow">${sel.type==="지출"?`<label class="check"><input type="checkbox" id="cSh" ${sel.shared?"checked":""}>공통 지출 정산에 포함</label>`:""}<button class="btn" id="cRen">이름 바꾸기</button><button class="btn danger" id="cDel">삭제</button></div></div>
      <dl class="cst"><div><dt>${y}년 합계</dt><dd class="num">${N(tot)}</dd></div><div><dt>월평균</dt><dd class="num">${N(tot/nm)}</dd></div>${lim?`<div><dt>월 한도</dt><dd class="num">${N(lim)}</dd></div>`:""}<div><dt>전체 내역</dt><dd class="num"><button class="lk" id="cSee">${used.length}건</button></dd></div></dl>
      <div class="tscroll ctab" id="subT"></div><div class="setrow" style="margin-top:14px"><input class="inp" id="subNew" placeholder="새 세부항목 이름" style="width:220px"><button class="btn primary" id="subAdd">세부항목 추가</button></div></section></div>`;
  $$(".ci").forEach(b=>b.onclick=()=>{ui.catSel=b.dataset.c;const s=$(".clist").scrollTop;renderCats();$(".clist").scrollTop=s;if($(".cdet").offsetTop>$(".clist").offsetTop+60)$(".cdet").scrollIntoView({block:"start"});});qBind("#catQ",q,()=>{const m=SET.cats.filter(c=>[c.name,...c.subs].some(s=>s.toLowerCase().includes(q.q.trim().toLowerCase())));if(m.length&&!m.includes(sel))ui.catSel=m[0].name;renderCats();});
  const rows=sel.subs.map(s=>{const L=used.filter(r=>r.sub===s);return {s,n:L.length,v:sum(selY.filter(r=>r.sub===s)),last:last(L),rec:REC.filter(r=>r.cat===sel.name&&r.sub===s).length};}),none=used.filter(r=>!r.sub||!sel.subs.includes(r.sub));if(none.length)rows.push({s:"",n:none.length,v:sum(selY.filter(r=>none.includes(r))),last:last(none),rec:0,none:1});
  const num=(k,label,sl)=>({k,label,num:true,r:1,get:x=>x[k],sl}),sst=fst("sub");
  fTable("#subT",sst,[{k:"s",label:"세부항목",num:true,get:x=>x.s||"힣",sl:["가나다순","가나다 역순"]},num("n","내역",["적은 순","많은 순"]),num("v",y+"년 금액",["작은 순","큰 순"]),num("last","마지막 사용",["오래된 순","최근 순"])],rows,x=>`<tr><td>${x.none?'<button class="lk muted" data-see="">세부항목 없이 기록</button>':`<button class="lk" data-see="${esc(x.s)}">${esc(x.s)}</button>`}${x.none||x.n||x.rec?"":'<span class="tag">안 씀</span>'}</td><td class="r">${x.n}건</td><td class="r"><b>${N(x.v)}</b> <span class="cp num">${tot>0?Math.round(x.v/tot*100)+"%":""}</span></td><td class="r muted">${md(x.last)}</td><td class="r">${x.none?"":`<button class="btn sm ghost" data-ren="${esc(x.s)}">이름 바꾸기</button> <button class="btn sm ghost danger" data-rm="${esc(x.s)}">삭제</button>`}</td></tr>`,{tail:1,after:()=>{
    $$("#subT [data-see]").forEach(b=>b.onclick=()=>see({cat:sel.name,sub:b.dataset.see||[...new Set(none.map(r=>r.sub||""))]}));$$("#subT [data-ren]").forEach(b=>b.onclick=()=>ren("sub",sel.name,b.dataset.ren,rows.find(x=>x.s===b.dataset.ren).n));
    $$("#subT [data-rm]").forEach(b=>b.onclick=()=>{const x=rows.find(r=>r.s===b.dataset.rm);if(x.n||x.rec){toast(`‘${x.s}’에 내역 ${x.n}건${x.rec?`, 고정지출 ${x.rec}건`:""}이 있어요. ‘이름 바꾸기’로 다른 항목에 합치면 없앨 수 있어요.`,{bad:true});return;}if(confirm(`‘${x.s}’을 지울까요?`)){sel.subs=sel.subs.filter(s=>s!==x.s);saveSet();}});}});
  $("#cSee").onclick=()=>see({cat:sel.name});$("#cRen").onclick=()=>ren("cat",sel.name,sel.name,used.length);if($("#cSh"))$("#cSh").onchange=e=>{sel.shared=e.target.checked;saveSet();};
  $("#cDel").onclick=()=>{const rc=REC.filter(r=>r.cat===sel.name).length;if(used.length||rc){toast(`‘${sel.name}’에 내역 ${used.length}건${rc?`, 고정지출 ${rc}건`:""}이 있어 지울 수 없어요. 내역의 분류를 먼저 바꿔 주세요.`,{bad:true});return;}if(confirm(`‘${sel.name}’ 분류를 지울까요?`)){SET.cats=SET.cats.filter(c=>c!==sel);ui.catSel="";saveSet();}};
  const addS=()=>{const v=$("#subNew").value.trim();if(!v)return;if(sel.subs.some(s=>s.replace(/\s/g,"")===v.replace(/\s/g,""))){toast("이미 있는 세부항목이에요",{bad:true});return;}sel.subs.push(v);saveSet();};$("#subAdd").onclick=addS;$("#subNew").onkeydown=e=>{if(e.key==="Enter")addS();};
  const addC=()=>{const v=$("#catNew").value.trim();if(!v)return;if(SET.cats.some(c=>c.name.replace(/\s/g,"")===v.replace(/\s/g,""))){toast("이미 있는 분류예요",{bad:true});return;}SET.cats.push({name:v,type:$("#catType").value,subs:[]});ui.catSel=v;saveSet();};$("#catAdd").onclick=addC;$("#catNew").onkeydown=e=>{if(e.key==="Enter")addC();};labelInputs(box);
}
/* PC에서 아직 확인하지 않은 새 기기 알림 */
function devNotice(){let e=$("#devNew");const L=META.newdev||[];if(!L.length){if(e)e.remove();return;}if(!e){e=document.createElement("div");e.id="devNew";e.setAttribute("role","status");document.body.append(e);}
  e.innerHTML=`<span>새 기기 ${L.map(n=>"‘"+esc(n)+"’").join(", ")}이(가) 연결됐어요</span><button class="btn sm">확인</button>`;e.querySelector("button").onclick=()=>goTo("settings:phone");}
/* 설정 › 휴대폰 연결: 연결된 기기와 접속 기록 (PC에서만) */
const uaName=u=>{u=u||"";const d=/iPhone/.test(u)?"아이폰":/iPad/.test(u)?"아이패드":/SM-|Samsung/i.test(u)?"갤럭시":/Android/.test(u)?"안드로이드":/Windows/.test(u)?"Windows PC":/Macintosh/.test(u)?"맥 또는 아이패드":"알 수 없음",b=/SamsungBrowser/.test(u)?"삼성 인터넷":/KAKAOTALK/i.test(u)?"카카오톡":/EdgA?\/|EdgiOS/.test(u)?"Edge":/CriOS|Chrome/.test(u)?"Chrome":/Safari/.test(u)?"Safari":"";return d+(b?" · "+b:"");};
async function renderDevs(){const box=$("#devBox");if(!box)return;let D;try{D=await api("/api/devices");}catch(e){return;}if(!box.isConnected)return;META.newdev=[];devNotice();
  const when=t=>{const d=new Date(t*1000);return `${d.getFullYear()%100}.${pad(d.getMonth()+1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;},ago=t=>{const s=D.now-t;return s<150?"지금 접속 중":s<3600?Math.round(s/60)+"분 전":s<86400?Math.round(s/3600)+"시간 전":when(t);};
  box.innerHTML=`<div class="card"><div class="chead"><div><h2>연결된 기기 ${D.devices.length}</h2><div class="sub">PIN을 넣고 들어온 기기예요. 모르는 기기는 바로 끊으세요</div></div></div>${D.devices.length?'<div class="tscroll ctab" id="devT"></div>':'<div class="empty">연결된 기기가 없어요</div>'}</div>
    <div class="card"><div class="chead"><div><h2>접속 기록</h2><div class="sub">30분 넘게 쉬었다 다시 들어오면 새로 적어요. 최근 300건까지 보여요</div></div></div>${D.log.length?'<div class="tscroll ctab bkt" id="devL"></div>':'<div class="empty">아직 기록이 없어요</div>'}</div>`;
  if(D.devices.length)fTable("#devT",fst("dev"),[{k:"n",label:"기기 이름",get:x=>x.name},{k:"u",label:"종류",get:x=>uaName(x.ua)},{k:"last",label:"마지막 접속",num:true,get:x=>x.last,sl:["오래된 순","최근 순"]},{k:"c",label:"처음 연결",num:true,get:x=>x.created,sl:["오래된 순","최근 순"]},{k:"ip",label:"주소",get:x=>x.ip}],D.devices,x=>`<tr><td><b>${esc(x.name)}</b>${x.checked?"":'<span class="tag nnew">새 기기</span>'}</td><td>${esc(uaName(x.ua))}</td><td>${ago(x.last)}</td><td class="muted">${when(x.created)}</td><td class="muted">${esc(x.ip)}</td><td class="r"><button class="btn sm ghost" data-ren="${x.id}">이름 바꾸기</button> <button class="btn sm ghost danger" data-cut="${x.id}">연결 끊기</button></td></tr>`,{tail:1,after:()=>{const of=id=>D.devices.find(d=>d.id===id);
    $$("#devT [data-ren]").forEach(b=>b.onclick=async()=>{const d=of(b.dataset.ren),v=prompt("기기 이름",d.name);if(!v||v.trim()===d.name)return;try{await api("/api/device/rename",{id:d.id,name:v});renderDevs();}catch(e){toast(e.message,{bad:true});}});
    $$("#devT [data-cut]").forEach(b=>b.onclick=async()=>{const d=of(b.dataset.cut);if(!confirm(`‘${d.name}’의 연결을 끊을까요?`))return;try{await api("/api/device/drop",{id:d.id});
      const p=prompt(`‘${d.name}’을 끊었어요.\n\nPIN을 알면 다시 연결할 수 있어요. 모르는 기기였다면 새 PIN(숫자 6~8자리)을 적어 주세요. 다른 기기는 그대로 연결돼 있어요.\n\nPIN을 그대로 두려면 취소를 누르세요.`);if(p){await api("/api/pin",{pin:p,keep:true});toast("연결을 끊고 PIN을 바꿨어요");renderSettings();}else{toast("연결을 끊었어요");renderDevs();}}catch(e){toast(e.message,{bad:true});renderDevs();}});}});
  if(D.log.length)fTable("#devL",fst("devlog"),[{k:"t",label:"시각",num:true,get:x=>x.ts,sl:["오래된 순","최근 순"]},{k:"e",label:"내용",get:x=>x.event},{k:"n",label:"기기 이름",get:x=>x.name||"(없음)"},{k:"u",label:"종류",get:x=>uaName(x.ua)},{k:"ip",label:"주소",get:x=>x.ip}],D.log,x=>`<tr><td class="muted">${when(x.ts)}</td><td>${/틀림/.test(x.event)?`<b style="color:var(--bad)">${esc(x.event)}</b>`:esc(x.event)}</td><td>${esc(x.name||"(없음)")}</td><td>${esc(uaName(x.ua))}</td><td class="muted">${esc(x.ip)}</td></tr>`,{after:()=>{}});
}
function openRecurring(r){
  const isNew=!r||!r.id,o={day:1,user:"공통",pay:SET.pays[0]||"",cat:"",sub:"",memo:"",amount:"",active:1,start_ym:META.today.slice(0,7),end_ym:"",...(r||{})};
  const close=sheet(`<header><b>${isNew?"고정지출 추가":"고정지출 수정"}</b><button class="x" data-close>✕</button></header><div class="body">
    <div class="row2"><label class="f">매월 며칠<input class="inp" id="rDay" type="number" min="1" max="31" value="${o.day}"></label><label class="f">금액 (원)<input class="inp" id="rAmt" inputmode="numeric" value="${o.amount}"></label></div>
    <div class="row2"><label class="f">분류<select class="inp" id="rCat"><option value="">선택</option>${SET.cats.map(c=>`<option ${c.name===o.cat?"selected":""}>${esc(c.name)}</option>`).join("")}</select></label><label class="f">세부항목<select class="inp" id="rSub"></select></label></div>
    <label class="f">내용<input class="inp" id="rMemo" value="${esc(o.memo)}" placeholder="예: 넷플릭스"></label>
    <div class="row2"><label class="f">누구<select class="inp" id="rUser">${USERS.map(u=>`<option ${u===o.user?"selected":""}>${u}</option>`).join("")}</select></label><label class="f">거래수단<select class="inp" id="rPay">${SET.pays.map(p=>`<option ${p===o.pay?"selected":""}>${esc(p)}</option>`).join("")}</select></label></div>
    <div class="row2"><label class="f">시작 월<input class="inp" id="rStart" type="month" value="${o.start_ym}"></label><label class="f">종료 월 (선택)<input class="inp" id="rEnd" type="month" value="${o.end_ym||""}"></label></div>
    <label class="check"><input type="checkbox" id="rAct" ${o.active?"checked":""}>사용 중 (끄면 자동 등록을 멈춥니다)</label>
    <div class="note">시작 월부터 매달 해당 날짜가 되면 내역에 자동으로 들어갑니다. 31일로 정하면 말일에 등록돼요. 자동 등록된 내역은 지우거나 금액을 고쳐도 다시 생기지 않습니다.</div></div>
  <footer>${isNew?"":`<button class="btn danger" id="rDel">삭제</button>`}<span class="sp"></span><button class="btn" data-close>취소</button><button class="btn primary" id="rSave">저장</button></footer>`);
  const subs=()=>{$("#rSub").innerHTML=`<option value="">—</option>`+subsOf($("#rCat").value).map(s=>`<option ${s===o.sub?"selected":""}>${esc(s)}</option>`).join("");};subs();$("#rCat").onchange=subs;
  const send=list=>write(async()=>{const res=await api("/api/recurring/save",{recurring:list});if(res.made)toast(`고정지출 ${res.made}건을 내역에 등록했어요`);},"저장했어요");
  $("#rSave").onclick=()=>{const row={...o,id:o.id||uid(),day:+$("#rDay").value||1,amount:Math.round(+$("#rAmt").value.replace(/[^\d.-]/g,"")||0),cat:$("#rCat").value,sub:$("#rSub").value,memo:$("#rMemo").value.trim(),
      user:$("#rUser").value,pay:$("#rPay").value,start_ym:$("#rStart").value||META.today.slice(0,7),end_ym:$("#rEnd").value||"",active:$("#rAct").checked?1:0};
    if(!row.cat||!row.amount){toast("분류와 금액을 입력하세요",{bad:true});return;}close();send([...REC.filter(x=>x.id!==row.id),row]);};
  if(!isNew)$("#rDel").onclick=()=>{close();send(REC.filter(x=>x.id!==o.id));};
}

/* ================= 도움말 ================= */
// [제목, 순서가 있는지, 내용…]. 새 기능을 넣으면 NEWS 맨 위에 한 줄 더한다
const HELP=[
 ["휴대폰에 설치하기",1,"Safari에서 이 주소를 열어요.","로그인하기 전에 공유 버튼 › 홈 화면에 추가를 눌러요.","새로 생긴 아이콘으로 열어 이메일과 비밀번호, 인증번호를 넣어요."],
 ["내역 넣는 방법",0,"내역 추가 버튼이나 휴대폰의 + 버튼으로 넣어요.","내역 화면의 붙여넣기로 카드·은행 이용내역을 넣을 수 있어요.","고정지출은 매달 그 날짜 이후 가계부를 처음 열 때 들어가요."],
 ["은행·카드 파일 넣기 (PC)",0,"PC로 열면 가져오기 메뉴가 보여요. 휴대폰에는 나오지 않아요.","은행·카드 사이트에서 받은 엑셀이나 CSV를 끌어다 놓고, 분류를 확인한 뒤 입력을 눌러요.","이미 넣은 거래는 자동으로 빠져요."],
 ["엑셀로 받기 (PC)",0,"설정 › 데이터에서 내려받아요."],
 ["실수했을 때",0,"저장한 직후 나오는 되돌리기를 눌러요. 최근 50개까지 되돌릴 수 있어요."],
 ["안전하게 쓰기",0,"앱을 닫으면 로그아웃돼요. 열 때마다 비밀번호와 인증번호를 넣어요.","인증 앱의 번호는 아무에게도 알려 주지 마세요.","휴대폰을 잃어버리면 다른 기기에서 비밀번호를 바꾸세요."]];
const NEWS=[["4.0.0","온라인 가계부","인터넷만 되면 PC가 꺼져 있어도 보고 입력할 수 있어요.","은행·카드 파일 가져오기와 엑셀 내려받기는 PC로 열었을 때만 보여요."]];
const helpList=(o,l)=>`<${o?"ol":"ul"}>${l.map(x=>`<li>${esc(x)}</li>`).join("")}</${o?"ol":"ul"}>`;
const helpHtml=()=>`<div class="card help"><div class="chead"><div><h2>사용 방법</h2><div class="sub">제목을 누르면 펼쳐져요</div></div></div>${HELP.map(([t,o,...l],i)=>`<details ${i?"":"open"}><summary>${esc(t)}</summary>${helpList(o,l)}</details>`).join("")}</div>
  <div class="card help"><div class="chead"><div><h2>업데이트 내역</h2><div class="sub">지금 쓰는 버전은 v${UI_VER}이에요</div></div></div>${NEWS.map(([v,t,...l],i)=>`<details ${i<2?"open":""}><summary>${esc(t)}<small>v${v}</small></summary>${helpList(0,l)}</details>`).join("")}</div>`;

/* ================= 시작 ================= */
async function init(){
  applyLook();$("#askBtn").onclick=()=>{$("#chat").hidden=false;renderChat();$("#chQ").focus();};
  try{await load();}catch(e){document.body.innerHTML='<div style="display:grid;place-items:center;height:100vh;color:#5B6473;text-align:center;padding:20px">가계부에 연결하지 못했어요.<br>인터넷 연결을 확인하고 다시 열어 주세요.</div>';return;}
  const now=new Date(),cur=ymOf(now.getFullYear(),now.getMonth()+1),yms=[...new Set(TX.map(r=>r.date.slice(0,7)))].sort(),pick=yms.includes(cur)||!yms.length?cur:yms[yms.length-1];
  ui.year=+pick.slice(0,4);ui.month=+pick.slice(5,7);
  $("#pPrev").onclick=()=>shiftPeriod(-1);$("#pNext").onclick=()=>shiftPeriod(1);
  $("#pLabel").onclick=()=>{const t=new Date();ui.year=t.getFullYear();if(ui.month)ui.month=t.getMonth()+1;render();};$("#pLabel").title="이번 달로 이동";
  $$("#pMode button").forEach(b=>b.onclick=()=>setMode(b.dataset.m));
  $("#addTop").onclick=()=>openEntry(null);$("#fab").onclick=()=>openEntry(null);$("#undoBtn").onclick=doUndo;
  $("#imFile").onchange=e=>{if(e.target.files[0])importFile(e.target.files[0]);e.target.value="";};
  document.addEventListener("keydown",e=>{if(sheetOpen()||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
    if(e.key==="n"||e.key==="N"||e.key==="+"){e.preventDefault();openEntry(null);}if((e.ctrlKey||e.metaKey)&&e.key==="z"){e.preventDefault();doUndo();}});
  let dd=0;const hasF=e=>e.dataTransfer&&[...e.dataTransfer.types].includes("Files");
  window.addEventListener("dragenter",e=>{if(hasF(e)){e.preventDefault();dd++;const z=ui.view==="collect"&&!sheetOpen()&&$("#clZone");(z||$("#dropmask")).classList.add("on");if(z)z.scrollIntoView({block:"nearest"});}});
  window.addEventListener("dragover",e=>{if(hasF(e))e.preventDefault();});
  const dOff=()=>{dd=0;$("#dropmask").classList.remove("on");if($("#clZone"))$("#clZone").classList.remove("on");};window.addEventListener("dragleave",()=>{if(--dd<=0)dOff();});
  window.addEventListener("drop",e=>{e.preventDefault();dOff();const fs=e.dataTransfer?[...e.dataTransfer.files]:[];if(!fs.length)return;if(ui.view==="collect")clUpload(ui.cwho,fs,clPay);else importFile(fs[0]);});
  // 다른 기기(휴대폰/PC)에서 바뀐 내용 반영
  const sync=async()=>{if(document.hidden||sheetOpen()||/INPUT|TEXTAREA/.test(document.activeElement.tagName))return;if(OFF){await backOn();return;}
    const look=async()=>{const r=await api("/api/rev");if(r.rev!==META.rev){await load();render();collectPoll();}if(!OFF)stamp();};
    try{await look();}catch(e){if(META.local){stamp(false,"연결 끊김");return;}   // 휴대폰은 깨어난 직후 한 번 실패하는 일이 잦아 한 번 더 본다
      await new Promise(r=>setTimeout(r,2500));try{await look();}catch(x){if(!OFF&&x.message!=="auth"){setOff(seenAt||Date.now());render();}}}};
  setInterval(sync,15000);document.addEventListener("visibilitychange",sync);
  try{const o=JSON.parse(sessionStorage.getItem("wb:tabs")||"null");if(o&&Array.isArray(o.t)){const l=o.t.filter(x=>x&&x.k!=="dash"&&tabOk(x.k)).slice(0,TABMAX);TB=[{k:"dash"},...l];tSeq=Math.max(0,...l.map(x=>x.at||0));if(l.some(x=>x.k===o.cur)){goTo(o.cur);}else render();}else render();}catch(e){TB=[{k:"dash"}];ui.view="dash";render();}
  keepCopy();collectPoll();setInterval(collectPoll,30000);document.addEventListener("visibilitychange",collectPoll);
}
init();
