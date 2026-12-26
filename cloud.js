/* 로그인, 2단계 인증, 데이터 연결. 이름과 기록은 로그인한 뒤에만 받아 온다 */
"use strict";
(()=>{
const C=window.WB_CONFIG,IDLE=30*60e3,VER="4.0.0",q=s=>document.querySelector(s);
if(window.top!==window.self){document.documentElement.innerHTML="";return;}   // 다른 사이트 안에 끼워 넣지 못하게
const sb=supabase.createClient(C.url,C.key,{auth:{persistSession:true,storage:sessionStorage,autoRefreshToken:true,detectSessionInUrl:false,storageKey:"wb-auth"}});
for(const k of ["wb-auth","wb-last"])localStorage.removeItem(k);   // 로그인 상태는 이 창에만 둔다: 닫으면 다시 로그인
const gate=q("#gate"),say=(t,ok)=>{const e=q("#gMsg");e.textContent=t||"";e.className=ok?"ok":"";};
const show=id=>{gate.hidden=false;for(const f of gate.querySelectorAll("form"))f.hidden=f.id!==id;say("");const i=q("#"+id+" input");if(i)i.focus();};
const KO=m=>/Invalid login credentials/i.test(m)?"이메일이나 비밀번호가 맞지 않아요":/rate limit|too many/i.test(m)?"시도가 너무 많아요. 잠시 뒤 다시 해 주세요":/Invalid TOTP|invalid.*code|challenge.*expired/i.test(m)?"인증번호가 맞지 않아요. 새 번호로 다시 넣어 주세요":/fetch|network/i.test(m)?"인터넷 연결을 확인해 주세요":/password.*(characters|weak|least)/i.test(m)?"비밀번호가 너무 짧거나 쉬워요":m;
const out=async()=>{await sb.auth.signOut({scope:"local"}).catch(()=>{});for(const k of ["wb-auth","wb-last"])sessionStorage.removeItem(k);};
const touch=()=>sessionStorage.setItem("wb-last",Date.now()),stale=()=>Date.now()-(+sessionStorage.getItem("wb-last")||0)>IDLE;
async function rpc(fn,args){const {data,error}=await sb.rpc(fn,args||{});
  if(error){if(error.code==="42501"||error.code==="PGRST301"||/JWT/.test(error.message)){await out();location.reload();}throw new Error(KO(error.message));}return data;}

let factor=null;
async function step(){   // 비밀번호 → 인증 앱 등록 또는 인증번호 → 시작
  const {data:{session}}=await sb.auth.getSession();if(!session)return show("fLogin");
  const {data:a,error}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();if(error){await out();return show("fLogin");}
  if(a.currentLevel==="aal2")return start();
  const {data:l,error:e2}=await sb.auth.mfa.listFactors();if(e2){await out();return show("fLogin");}
  const ok=(l.totp||[]).find(f=>f.status==="verified");if(ok){factor=ok.id;return show("fCode");}
  for(const f of l.all||[])if(f.status!=="verified")await sb.auth.mfa.unenroll({factorId:f.id});
  const {data:n,error:e3}=await sb.auth.mfa.enroll({factorType:"totp",friendlyName:"가계부 "+Date.now().toString(36),issuer:"우리 가계부"});if(e3){show("fLogin");return say(KO(e3.message));}
  factor=n.id;q("#gQr").src=n.totp.qr_code;q("#gSecret").textContent=n.totp.secret;q("#gOpen").href=n.totp.uri;show("fEnroll");}
const form=(id,fn)=>q("#"+id).onsubmit=async e=>{e.preventDefault();const b=q("#"+id+" button[type=submit]");b.disabled=true;say("");try{await fn();}catch(x){say(KO(x.message));}finally{b.disabled=false;}};
form("fLogin",async()=>{const {error}=await sb.auth.signInWithPassword({email:q("#gMail").value.trim(),password:q("#gPw").value});if(error)throw error;q("#gPw").value="";touch();await step();});
const code=i=>async()=>{const c=q(i).value.replace(/\D/g,"");if(c.length!==6)throw new Error("인증번호 6자리를 넣어 주세요");const {error}=await sb.auth.mfa.challengeAndVerify({factorId:factor,code:c});q(i).value="";if(error)throw error;touch();await step();};
form("fEnroll",code("#gNew"));form("fCode",code("#gCode"));
for(const b of gate.querySelectorAll("[data-back]"))b.onclick=async()=>{await out();show("fLogin");};

let first=null,started=false,day="",names=[];
async function start(){
  if(started)return;started=true;
  try{first=await fresh();}catch(e){started=false;show("fLogin");return say(e.message);}
  const p=first.settings.people;if(!Array.isArray(p)||p.length!==2||!p.every(x=>/^[가-힣A-Za-z]{1,10}$/.test(x))||p[0]===p[1]){started=false;return say("사용자 이름 설정을 확인해 주세요");}
  names=p;try{localStorage.setItem("wb:me",JSON.stringify(first.me));}catch(e){}
  const fill=t=>t.replaceAll("__A__",p[0]).replaceAll("__B__",p[1]),get=u=>fetch(u+"?v="+VER).then(r=>{if(!r.ok)throw new Error("화면 파일을 받지 못했어요");return r.text();});
  const [css,js]=await Promise.all([get("app.css"),get("app.js")]);
  const s=document.createElement("style");s.textContent=fill(css);document.head.insertBefore(s,q("#cloudCss"));
  const x=document.createElement("script"),u=URL.createObjectURL(new Blob([fill(js)],{type:"text/javascript"}));x.src=u;x.onload=()=>{URL.revokeObjectURL(u);gate.hidden=true;q(".app").hidden=false;};document.body.append(x);
  q("#outBtn").onclick=async()=>{await out();location.reload();};
  for(const v of ["pointerdown","keydown"])addEventListener(v,()=>{if(stale())return;touch();},{passive:true});
  const idle=async()=>{if(stale()){await out();location.reload();}};setInterval(idle,60000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)idle();});}
let last=null,files=[],lib=null;
async function fresh(){const t=new Date().toDateString();if(day!==t){await rpc("wb_recur");day=t;}return last=await rpc("wb_data");}
/* 은행·카드 파일과 엑셀은 PC 화면에서만 쓴다. 파일은 이 창에만 두고 창을 닫으면 사라진다 */
const pc=matchMedia("(hover:hover) and (pointer:fine)").matches;document.documentElement.classList.toggle("pc",pc);
const load1=u=>new Promise((ok,no)=>{const s=document.createElement("script");s.src=u+"?v="+VER;s.onload=ok;s.onerror=()=>{s.remove();no(new Error("화면 파일을 받지 못했어요"));};document.head.append(s);});
const tools=()=>lib||(lib=Promise.all([load1("xlsx.js"),load1("collect.js")]).catch(e=>{lib=null;throw e;}));
async function keep(o){const {error}=await sb.from("settings").upsert(Object.entries(o).map(([key,value])=>({key,value})));if(error)throw new Error(KO(error.message));if(last)Object.assign(last.settings,o);}
const own=(a,k)=>Object.prototype.hasOwnProperty.call(a,k);
function assign(S,keys,u,pay){const a=S.collect_acct=S.collect_acct||{},k=keys.find(k=>own(a,k)),[inst,kind]=keys[0].split("|"),id=k?a[k].id:keys[0];for(const x of keys)a[x]={id,user:u,pay:pay||(k&&a[k].pay)||WBC.payGuess(u,{inst,kind},S.pays)};return a;}
async function collect(){if(!files.length)return {people:Object.fromEntries(names.map(n=>[n,{rows:[],sources:[]}])),loose:[],errors:[]};
  const S=structuredClone(last.settings),was=JSON.stringify(S.collect_rules||{}),r=WBC.collect(files,S,last.transactions,names);if(JSON.stringify(S.collect_rules)!==was)await keep({collect_rules:S.collect_rules});return r;}
async function upload(b){if(!names.includes(b.user))throw new Error("누구의 파일인지 골라 주세요");await tools();const u=Uint8Array.from(atob(b.b64.split(",")[1]||""),c=>c.charCodeAt(0));if(u.length>8e6)throw new Error("파일이 너무 커요");
  const st=WBC.parse(b.filename,u),h=WBC.sha1(u),S=structuredClone((await fresh()).settings),a=S.collect_acct||{},k=st.keys.find(k=>own(a,k));if(k&&a[k].user!==b.user)throw new Error(`이 계좌·카드는 ${a[k].user} 것으로 등록돼 있어요. ${a[k].user} 탭에서 올려 주세요`);
  await keep({collect_acct:assign(S,st.keys,b.user,b.pay)});if(!files.some(f=>f.h===h))files.push({h,name:b.filename,st});return {n:st.rows.length,label:st.label};}
async function source(b){const S=structuredClone((await fresh()).settings),a=S.collect_acct||{};for(const k in a)if(a[k].id===b.id){if(b.pay!==undefined)a[k].pay=String(b.pay);if(names.includes(b.user)){a[k].user=b.user;const [inst,kind]=k.split("|");a[k].pay=WBC.payGuess(b.user,{inst,kind},S.pays);}}await keep({collect_acct:a});return {ok:true};}
async function apply(b){const d=await fresh(),map=structuredClone(d.settings.collect_map||{}),have=new Set(d.transactions.map(r=>r.id)),up=[],link={};let already=0;
  for(const r of b.items||[]){if(own(link,r.fp)||own(map,r.fp)&&have.has(map[r.fp].id)){already++;continue;}const t=(d.settings.cats.find(c=>c.name===r.cat)||{}).type;if(!t)throw new Error("분류를 고르지 않은 내역이 있어요");
    const i="c"+r.fp;if(have.has(i)){already++;continue;}link[r.fp]={id:i,src:r.src||""};up.push({id:i,date:r.date,user:r.user,pay:r.pay,cat:r.cat,sub:r.sub,memo:r.memo,amount:(r.way==="in")===(t==="수입")?r.amount:-r.amount});}   // 지출 분류로 들어온 돈은 환불
  if(up.length){await rpc("wb_batch",{del:[],up,label:`${b.user} 가져오기 ${up.length}건`});await keep({collect_map:{...map,...link}});}return {added:up.length,already};}
async function skip(b){const m=structuredClone((await fresh()).settings.collect_map||{});for(const f of b.fps||[]){if(b.on)m[f]={x:1};else if(own(m,f)&&m[f].x)delete m[f];}await keep({collect_map:m});return {ok:true};}
const id=()=>Date.now().toString(16)+[...crypto.getRandomValues(new Uint8Array(5))].map(b=>b.toString(16).padStart(2,"0")).join("");
const squash=s=>String(s||"").replace(/\s+/g,"");

async function rename({kind,cat,old,new:nw}){
  let name=String(nw||"").replace(/\s+/g," ").trim();if(!name)throw new Error("새 이름을 입력하세요");
  const {cats,goals,pays}=structuredClone((await fresh()).settings),co=cats.find(c=>c.name===cat);let merged=false;
  if(kind==="cat"){if(!co)throw new Error("분류를 찾을 수 없어요");if(name===cat)return {changed:0,merged:false};if(cats.some(c=>c!==co&&squash(c.name)===squash(name)))throw new Error("같은 이름의 분류가 이미 있어요");
    co.name=name;const cp=goals.cat_pct||{};if(cat in cp){cp[name]=cp[cat];delete cp[cat];}if((goals.allowance||{}).cat===cat)goals.allowance.cat=name;}
  else{const L=kind==="sub"?(co||{}).subs:pays;if(!L||!L.includes(old))throw new Error(kind==="sub"?"세부항목을 찾을 수 없어요":"거래수단을 찾을 수 없어요");if(name===old)return {changed:0,merged:false,name};
    const t=L.find(x=>x!==old&&squash(x)===squash(name));if(t){name=t;merged=true;L.splice(L.indexOf(old),1);}else L[L.indexOf(old)]=name;
    if(kind==="sub"&&co.type==="저축"&&(goals.emergency||{}).sub===old)goals.emergency.sub=name;}
  if(kind==="pay"){const a=structuredClone(last.settings.collect_acct||{});let n=0;for(const k in a)if(a[k].pay===old){a[k].pay=name;n++;}if(n)await keep({collect_acct:a});}
  return {changed:await rpc("wb_rename",{kind,cat:cat||"",old:old||"",new:name,s:{cats,goals,pays}}),merged,name};}

const NO="이 기능은 아직 온라인 시험판에 없어요";
async function call(path,b){const p=path.split("?")[0];
  switch(p){
    case "/api/data":{const d=first||await fresh();first=null;return {settings:d.settings,transactions:d.transactions,invest:d.invest,recurring:d.recurring,meta:{version:VER,rev:d.rev,local:false,cloud:true,chat:false,newdev:[],undo:d.undo,today:d.today}};}
    case "/api/rev":return {rev:await rpc("wb_rev")};
    case "/api/notes":return {notes:await rpc("wb_notes")};
    case "/api/tx/batch":await rpc("wb_batch",{del:(b.delete||[]).map(String),up:(b.upsert||[]).map(r=>({...r,id:r.id||id()})),label:b.label||""});return {ok:true};
    case "/api/undo":return rpc("wb_undo");
    case "/api/settings":await rpc("wb_settings",{s:b});return {ok:true};
    case "/api/invest/replace":await rpc("wb_invest",{items:(b.invest||[]).map(r=>({...r,id:r.id||id()}))});return {ok:true};
    case "/api/recurring/save":return {ok:true,made:await rpc("wb_recurring",{items:(b.recurring||[]).filter(r=>r.cat&&Math.round(+r.amount||0)).map(r=>({...r,id:r.id||id()}))})};
    case "/api/rename":return {ok:true,...await rename(b)};
    case "/api/notes/save":await rpc("wb_note_save",{id:b.id||id(),date:b.date,text:b.text,shared:!!b.shared});return {ok:true};
    case "/api/notes/delete":await rpc("wb_note_delete",{id:b.id});return {ok:true};
    case "/api/collect":return collect();
    case "/api/collect/upload":return upload(b);case "/api/collect/source":return source(b);case "/api/collect/apply":return apply(b);case "/api/collect/skip":return skip(b);
    case "/api/backups":return {backups:[]};
    case "/api/logout":await out();return {ok:true};
    case "/api/password":{const {data:{user}}=await sb.auth.getUser(),t=supabase.createClient(C.url,C.key,{auth:{persistSession:false,autoRefreshToken:false,storageKey:"wb-check"}});
      const c=await t.auth.signInWithPassword({email:user.email,password:b.old});if(c.error)throw new Error("현재 비밀번호가 맞지 않아요");await t.auth.signOut({scope:"local"}).catch(()=>{});
      if(String(b.new).length<12)throw new Error("비밀번호는 12자 이상으로 정해 주세요");const {error}=await sb.auth.updateUser({password:b.new});if(error)throw new Error(KO(error.message));await sb.auth.signOut({scope:"others"});return {ok:true};}
  }throw new Error(NO);}
window.CLOUD={call,pc,save:async k=>{await tools();await fresh();WBC.save(k,last.settings,last.transactions);}};
(async()=>{if(sessionStorage.getItem("wb-auth")&&stale())await out();await step();})().catch(e=>{show("fLogin");say(KO(e.message));});
})();
