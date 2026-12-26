/* 로그인, 2단계 인증, 데이터 연결. 이름과 기록은 로그인한 뒤에만 받아 온다 */
"use strict";
(()=>{
const C=window.WB_CONFIG,IDLE=12*3600e3,VER="4.0.0-test1",q=s=>document.querySelector(s);
if(window.top!==window.self){document.documentElement.innerHTML="";return;}   // 다른 사이트 안에 끼워 넣지 못하게
const sb=supabase.createClient(C.url,C.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:"wb-auth"}});
const gate=q("#gate"),say=(t,ok)=>{const e=q("#gMsg");e.textContent=t||"";e.className=ok?"ok":"";};
const show=id=>{gate.hidden=false;for(const f of gate.querySelectorAll("form"))f.hidden=f.id!==id;say("");const i=q("#"+id+" input");if(i)i.focus();};
const KO=m=>/Invalid login credentials/i.test(m)?"이메일이나 비밀번호가 맞지 않아요":/rate limit|too many/i.test(m)?"시도가 너무 많아요. 잠시 뒤 다시 해 주세요":/Invalid TOTP|invalid.*code|challenge.*expired/i.test(m)?"인증번호가 맞지 않아요. 새 번호로 다시 넣어 주세요":/fetch|network/i.test(m)?"인터넷 연결을 확인해 주세요":/password.*(characters|weak|least)/i.test(m)?"비밀번호가 너무 짧거나 쉬워요":m;
const out=async()=>{await sb.auth.signOut({scope:"local"}).catch(()=>{});localStorage.removeItem("wb-last");};
const touch=()=>localStorage.setItem("wb-last",Date.now()),stale=()=>Date.now()-(+localStorage.getItem("wb-last")||0)>IDLE;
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
  for(const v of ["pointerdown","keydown"])addEventListener(v,()=>{if(stale())return;touch();},{passive:true});
  const idle=async()=>{if(stale()){await out();location.reload();}};setInterval(idle,60000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)idle();});}
async function fresh(){const t=new Date().toDateString();if(day!==t){await rpc("wb_recur");day=t;}return rpc("wb_data");}
const id=()=>Date.now().toString(16)+[...crypto.getRandomValues(new Uint8Array(5))].map(b=>b.toString(16).padStart(2,"0")).join("");
const squash=s=>String(s||"").replace(/\s+/g,"");

async function rename({kind,cat,old,new:nw}){
  let name=String(nw||"").replace(/\s+/g," ").trim();if(!name)throw new Error("새 이름을 입력하세요");
  const {cats,goals,pays}=structuredClone((await rpc("wb_data")).settings),co=cats.find(c=>c.name===cat);let merged=false;
  if(kind==="cat"){if(!co)throw new Error("분류를 찾을 수 없어요");if(name===cat)return {changed:0,merged:false};if(cats.some(c=>c!==co&&squash(c.name)===squash(name)))throw new Error("같은 이름의 분류가 이미 있어요");
    co.name=name;const cp=goals.cat_pct||{};if(cat in cp){cp[name]=cp[cat];delete cp[cat];}if((goals.allowance||{}).cat===cat)goals.allowance.cat=name;}
  else{const L=kind==="sub"?(co||{}).subs:pays;if(!L||!L.includes(old))throw new Error(kind==="sub"?"세부항목을 찾을 수 없어요":"거래수단을 찾을 수 없어요");if(name===old)return {changed:0,merged:false,name};
    const t=L.find(x=>x!==old&&squash(x)===squash(name));if(t){name=t;merged=true;L.splice(L.indexOf(old),1);}else L[L.indexOf(old)]=name;
    if(kind==="sub"&&co.type==="저축"&&(goals.emergency||{}).sub===old)goals.emergency.sub=name;}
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
    case "/api/collect":return {people:Object.fromEntries(names.map(n=>[n,{rows:[],sources:[]}])),loose:[],errors:[]};
    case "/api/backups":return {backups:[]};
    case "/api/logout":await out();return {ok:true};
    case "/api/password":{const {data:{user}}=await sb.auth.getUser(),t=supabase.createClient(C.url,C.key,{auth:{persistSession:false,autoRefreshToken:false,storageKey:"wb-check"}});
      const c=await t.auth.signInWithPassword({email:user.email,password:b.old});if(c.error)throw new Error("현재 비밀번호가 맞지 않아요");await t.auth.signOut({scope:"local"}).catch(()=>{});
      if(String(b.new).length<12)throw new Error("비밀번호는 12자 이상으로 정해 주세요");const {error}=await sb.auth.updateUser({password:b.new});if(error)throw new Error(KO(error.message));await sb.auth.signOut({scope:"others"});return {ok:true};}
  }throw new Error(NO);}
window.CLOUD={call};
(async()=>{if(localStorage.getItem("wb-auth")&&stale())await out();await step();})().catch(e=>{show("fLogin");say(KO(e.message));});
})();
