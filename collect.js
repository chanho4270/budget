/* 은행·카드 파일 읽기 (PC 화면 전용). 파일은 이 브라우저 안에서만 읽고 어디에도 보내지 않는다 */
"use strict";
window.WBC=(()=>{
const RX=(a,f)=>a.map(x=>new RegExp(x,f||""));
const INST=[["신한","신한|shinhan"],["삼성","삼성카드|samsung"],["국민","국민|kookmin|kb"],["현대","현대|hyundai"],["롯데","롯데|lotte"],["하나","하나|hana"],["우리","우리은행|우리카드|woori(?!_budget)"],["농협","농협|nonghyup|\\bnh"],["기업","기업|\\bibk"],["카카오뱅크","카카오뱅크|kakaobank"],["토스뱅크","토스|toss"],["케이뱅크","케이뱅크|kbank"],["새마을금고","새마을|mg"],["신협","신협"],["우체국","우체국"],["BC","비씨|bccard"]].map(([n,p])=>[n,new RegExp(p,"i")]);
const HCOL={date:RX(["^(거래|이용|승인|사용|매출|결제승인)?(날짜|일자|일시|일)$"]),time:RX(["(시간|시각)$"]),out:RX(["^(출금|출금액|출금금액|찾으신금액|지급금액|지급|지급액|보내신금액)$"]),in:RX(["^(입금|입금액|입금금액|맡기신금액|받으신금액)$"]),
  amt:RX(["^(국내)?(이용|승인|거래|사용|매출)금액$","^금액$"]),bal:RX(["잔액$"]),appr:RX(["^승인번호$"]),ctype:RX(["^카드구분$"]),cid:RX(["^(이용)?카드(번호|명)?$"]),months:RX(["^할부(개월|기간)(수)?$"]),dirc:RX(["^(거래|입출금)?구분$"])};
const HMEMO=RX(["^(이용)?가맹점명?$|^이용하신곳$|^(이용|사용)처$|^상호$","^(거래|기재)?내용$|^거래기록사항$|^(보낸|받는)분|^의뢰인|^수취인|^상대","^(거래)?적요$|^메모$"]);
const CARDBILL=/(신한|삼성|현대|국민|KB|롯데|하나|우리|BC|비씨|농협|NH)\s*카드|카드대금|카드결제/i;

function sha1(bytes){const n=bytes.length,L=((n+8>>6)+1)*16,w=new Uint32Array(L),x=new Uint32Array(80);for(let i=0;i<n;i++)w[i>>2]|=bytes[i]<<(24-i%4*8);w[n>>2]|=0x80<<(24-n%4*8);w[L-1]=n*8>>>0;w[L-2]=Math.floor(n/536870912);
  let a=0x67452301,b=0xEFCDAB89,c=0x98BADCFE,d=0x10325476,e=0xC3D2E1F0;const r=(v,s)=>v<<s|v>>>32-s;
  for(let k=0;k<L;k+=16){let A=a,B=b,C=c,D=d,E=e;for(let i=0;i<80;i++){x[i]=i<16?w[k+i]:r(x[i-3]^x[i-8]^x[i-14]^x[i-16],1);const f=i<20?(B&C|~B&D)+0x5A827999:i<40?(B^C^D)+0x6ED9EBA1:i<60?(B&C|B&D|C&D)+0x8F1BBCDC:(B^C^D)+0xCA62C1D6,t=r(A,5)+f+E+x[i]|0;E=D;D=C;C=r(B,30);B=A;A=t;}a=a+A|0;b=b+B|0;c=c+C|0;d=d+D|0;e=e+E|0;}
  return [a,b,c,d,e].map(v=>(v>>>0).toString(16).padStart(8,"0")).join("");}
const hid=s=>sha1(new TextEncoder().encode(s)).slice(0,14);
const p2=n=>String(n).padStart(2,"0");
class Day{constructor(d,t){this.d=d;this.t=t;}toString(){return this.d+" "+this.t;}}

function text(b){for(const e of ["utf-8","euc-kr"]){try{return new TextDecoder(e,{fatal:true}).decode(b);}catch(x){}}return new TextDecoder("euc-kr").decode(b);}
function csv(t){const sep=t.split("\t").length>t.split(",").length?"\t":",",out=[];let row=[],c="",q=false;
  for(let i=0;i<t.length;i++){const h=t[i];if(q){if(h==='"'){if(t[i+1]==='"'){c+='"';i++;}else q=false;}else c+=h;}else if(h==='"'&&c==="")q=true;else if(h===sep){row.push(c);c="";}else if(h==="\n"||h==="\r"){if(h==="\r"&&t[i+1]==="\n")i++;row.push(c);out.push(row);row=[];c="";}else c+=h;}
  if(c!==""||row.length){row.push(c);out.push(row);}return out;}
/* 확장자는 믿지 않고 내용을 보고 정한다 (은행 .xls는 웹페이지 형식인 경우가 많다) */
function grids(b){const zip=b[0]===0x50&&b[1]===0x4B,ole=[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1].every((v,i)=>b[i]===v);
  if(zip||ole){let wb;try{wb=XLSX.read(b,{type:"array",cellNF:true,cellHTML:false,cellFormula:false});}catch(e){throw new Error(/password|encrypt/i.test(e.message)?"암호가 걸린 파일이에요. 엑셀에서 암호를 풀고 다시 저장해 주세요":"엑셀 파일을 읽지 못했어요");}
    return wb.SheetNames.map(n=>{const ws=wb.Sheets[n],out=[];if(!ws||!ws["!ref"])return out;const R=XLSX.utils.decode_range(ws["!ref"]);if(R.e.r>60000||R.e.c>300)throw new Error("파일이 너무 커요");
      for(let r=0;r<=R.e.r;r++){const row=[];for(let c=0;c<=R.e.c;c++){const x=ws[XLSX.utils.encode_cell({r,c})];let v=x?x.v:null;
        if(x&&x.t==="n"){if(x.z&&XLSX.SSF.is_date(x.z)){const k=XLSX.SSF.parse_date_code(v,{date1904:!!((wb.Workbook||{}).WBProps||{}).date1904});if(k)v=new Day(`${k.y}-${p2(k.m)}-${p2(k.d)}`,`${p2(k.H)}:${p2(k.M)}:${p2(Math.floor(k.S))}`);}else if(ole)v={num:v};}
        else if(x&&x.t==="e")v=null;row.push(v);}out.push(row);}return out;});}
  const t=text(b);if(/<t(able|r)\b/i.test(t)){const d=new DOMParser().parseFromString(t,"text/html");return [[...d.querySelectorAll("tr")].map(r=>[...r.children].filter(c=>/^T[DH]$/.test(c.tagName)).map(c=>c.textContent.trim()))];}
  return [csv(t)];}
const val=v=>v&&typeof v==="object"&&"num" in v?v.num:v;
const cs=v=>{v=val(v);return v===null||v===undefined?"":String(v).normalize("NFKC").replace(/\s+/g," ").trim();};
/* 잔액 칸은 PC 가계부와 같은 글자로 만들어야 이미 넣은 거래를 알아본다 */
const raw=v=>v===null||v===undefined?"None":typeof v==="object"&&"num" in v?(Number.isInteger(v.num)?v.num+".0":String(v.num)):String(v);
const realDay=(y,m,d)=>{const t=new Date(Date.UTC(y,m-1,d));return t.getUTCMonth()===m-1&&t.getUTCDate()===d?`${String(y).padStart(4,"0")}-${p2(m)}-${p2(d)}`:null;};
function when(v,tv){let d,t="";if(v instanceof Day){d=v.d;t=v.t;}else{const s=cs(v),m=s.match(/^(\d{4}|\d{2})\s?[.\-/년]\s?(\d{1,2})\s?[.\-/월]\s?(\d{1,2})/)||s.match(/^(20\d{2})(\d{2})(\d{2})(?!\d)/);if(!m)return [null,""];
    d=realDay(+m[1]<100?+m[1]+2000:+m[1],+m[2],+m[3]);if(!d)return [null,""];const x=s.slice(m[0].length).match(/\d{1,2}:\d{2}(:\d{2})?/);t=x?x[0]:"";}
  const x=(tv===null||tv===undefined?"":String(val(tv))).match(/\d{1,2}:\d{2}(:\d{2})?/);if(x)t=x[0];return [d,t==="00:00"||t==="00:00:00"?"":t];}
const amt=v=>{const s=cs(v).replace(/[,\s원₩+]/g,"");return s!==""&&isFinite(+s)?Math.round(+s):0;};

function parse(name,b){let best=null;
  for(const g of grids(b)){for(let hi=0;hi<Math.min(40,g.length);hi++){const H=g[hi].map(c=>cs(c).replace(/\(.*?\)|\s/g,"")),f=ps=>{for(const p of ps){const i=H.findIndex(h=>h&&p.test(h));if(i>=0)return i;}return null;};
      const col={};for(const k in HCOL)col[k]=f(HCOL[k]);const memo=HMEMO.map(p=>f([p])).filter(i=>i!==null);if(col.date===null||!memo.length||(col.amt===null&&col.out===null&&col.in===null))continue;best=[g,hi,H,col,memo];break;}if(best)break;}
  if(!best)throw new Error("날짜·금액·내용 칸을 찾지 못했어요. 은행·카드의 거래내역 파일인지 확인해 주세요");
  const [g,hi,H,col,memo]=best,top=g.slice(0,hi).flat().map(cs).join(" "),bank=col.out!==null||col.in!==null||col.bal!==null;
  let inst=(INST.find(([n,p])=>p.test(name+" "+top))||[""])[0];if(!inst&&H.includes("본인가족구분")&&H.includes("사용포인트"))inst="삼성";
  const stat=H.map((h,i)=>/취소|상태|매입구분/.test(h)?i:-1).filter(i=>i>=0),get=(r,k)=>col[k]!==null&&col[k]<r.length?r[col[k]]:"",ids=[],out=[],seen={};
  const m=top.match(/\d[\d*\-]{7,}\d/);if(bank&&m)ids.push(m[0].replace(/\D/g,""));
  for(const r of g.slice(hi+1)){const [d,t]=when(get(r,"date"),get(r,"time"));if(!d)continue;
    const names=memo.filter(i=>i<r.length).map(i=>cs(r[i])),merch=names.find(x=>x)||"",lm=memo[memo.length-1],desc=bank&&memo.length>1&&lm<r.length?cs(r[lm]):"";let way,amount;
    if(bank){let o=Math.abs(amt(get(r,"out"))),i=Math.abs(amt(get(r,"in")));if(!o&&!i){const a=amt(get(r,"amt"));if(a<0||/출금|지급|보냄/.test(cs(get(r,"dirc"))))o=Math.abs(a);else i=Math.abs(a);}[way,amount]=i&&!o?["in",i]:["out",o];}
    else{way="out";amount=amt(get(r,"amt"));const c=cs(get(r,"cid")).replace(/[^\d*]/g,"");if(c&&!ids.includes(c))ids.push(c);}
    if(!amount)continue;
    const cancel=stat.filter(i=>i<r.length).map(i=>cs(r[i])).some(x=>x.includes("취소")&&!x.includes("미취소")||x.toUpperCase()==="Y"),check=(bank?names.join(" "):cs(get(r,"ctype"))).includes("체크"),mon=amt(get(r,"months"));
    const base=[d,t,amount,way,merch,cs(get(r,"appr")),raw(get(r,"bal"))].join("|");seen[base]=(seen[base]||0)+1;
    out.push({base:base+"|"+seen[base],date:d,time:t.slice(0,5),amount,way,merch,desc:desc!==merch?desc:"",cancel,check,months:mon>1?mon:0});}
  const kind=bank?"bank":"card";
  return {kind,inst,keys:ids.length?ids.map(i=>`${inst}|${kind}|${hid(i)}`):["file|"+sha1(b).slice(0,14)],tail:ids.length?ids[0].slice(-4):"",rows:out,label:(inst||"이름 모를")+(bank?(/뱅크|금고|신협|우체국/.test(inst)?"":"은행"):"카드")};}

function payGuess(u,st,pays){const want=pays.filter(p=>p.includes(u)&&(st.kind==="bank"?p.includes("체크"):p.includes("신용")));return want.find(p=>st.inst&&p.includes(st.inst))||(want.length&&(st.kind==="bank"||want.length===1&&!want[0].includes("("))?want[0]:"");}
const mkey=s=>s.replace(/\s|\(주\)|주식회사|㈜/g,"").toLowerCase(),mbrand=s=>{const t=s.replace(/\(주\)|주식회사/g," ").trim().split(/\s+/);return t.length>1&&t[0].length>=3?"b:"+t[0].toLowerCase():"";};
const md=d=>`${+d.slice(5,7)}/${+d.slice(8)}`,addDay=(d,n)=>new Date(Date.parse(d+"T00:00:00Z")+n*864e5).toISOString().slice(0,10),has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);

/* files:[{name,st}], S:설정, tx:내역 → 확인할 내역. S.collect_rules 는 배운 만큼 바뀐다 */
function collect(files,S,tx,PEOPLE){
  const acct=S.collect_acct||{},cmap=S.collect_map||{},rules=S.collect_rules||(S.collect_rules={}),pays=S.pays,byid=new Map(tx.map(r=>[r.id,r])),ctype=Object.fromEntries(S.cats.map(c=>[c.name,c.type])),typ=r=>ctype[r.cat]||r.type;
  const res={},seen={},loose={};for(const u of PEOPLE)res[u]={sources:{},rows:[]};
  for(const {name,st} of files){const own=acct[st.keys.find(k=>has(acct,k))];
    if(!own){const e=loose[st.keys[0]]=loose[st.keys[0]]||{keys:[],label:st.label,tail:st.tail,files:[],n:0};e.keys=[...new Set([...e.keys,...st.keys])];if(!e.files.includes(name))e.files.push(name);e.n=Math.max(e.n,st.rows.length);continue;}
    const u=own.user,k0=own.id;if(!res[u])continue;const s=res[u].sources[k0]=res[u].sources[k0]||{id:k0,label:st.label,kind:st.kind,tail:st.tail,pay:own.pay||"",files:[],n:0,from:"9",to:""};s.files.push(name);
    for(const r of st.rows){const fp=hid(k0+"|"+r.base);if(has(seen,fp)){seen[fp].cancel=seen[fp].cancel||r.cancel;continue;}
      const chk=r.check&&st.kind==="card"?pays.find(p=>p.includes(u)&&p.includes("체크"))||"":"",{base,...x}=r;Object.assign(x,{fp,src:k0,pay:chk||s.pay,kind:st.kind,label:st.label});seen[fp]=x;res[u].rows.push(x);s.n++;if(r.date<s.from)s.from=r.date;if(r.date>s.to)s.to=r.date;}}
  const taken=new Map(),take=(id,src)=>{if(!taken.has(id))taken.set(id,new Set());taken.get(id).add(src);};for(const fp in cmap){const v=cmap[fp];if(v.id&&byid.has(v.id))take(v.id,v.src);}
  const learn=(u,x,t)=>{if(x.st==="move")return;const v={cat:t.cat,sub:t.sub,user:t.user},q=rules[u]=rules[u]||{};q[mkey(x.merch)]=v;const b=mbrand(x.merch);if(b)q[b]=v;};
  for(const u of PEOPLE){const other=PEOPLE[1-PEOPLE.indexOf(u)],R=res[u].rows.map((x,i)=>[x,i]).sort(([a,i],[b,j])=>a.date<b.date?-1:a.date>b.date?1:a.time<b.time?-1:a.time>b.time?1:i-j).map(x=>x[0]);
    const mine=tx.filter(t=>t.user===u||t.user==="공통"&&!t.pay.includes(other)),days={};for(const t of mine)(days[t.date]=days[t.date]||[]).push(t);
    const fits=(x,t,same)=>{if(same&&t.pay!==x.pay)return false;const inc=typ(t)==="수입",ok=x.way==="in"?(inc?t.amount===x.amount:t.amount===-x.amount):!inc&&t.amount===x.amount,k=taken.get(t.id);return ok&&!(k&&k.has(x.src))&&(!k||!k.size||t.pay===x.pay);};
    for(const x of R){x.st="";x.note="";const v=has(cmap,x.fp)?cmap[x.fp]:null;if(v&&v.id&&byid.has(v.id)){x.st="done";learn(u,x,byid.get(v.id));}else if(v&&v.x)x.st="skip";
      else if(x.cancel){x.st="cancel";const a=Math.abs(x.amount),lo=addDay(x.date,-7),t=mine.find(t=>lo<=t.date&&t.date<=x.date&&t.amount===a&&t.pay===x.pay&&!taken.has(t.id));if(t)x.note=`${md(t.date)} ‘${t.memo||t.cat}’ 기록이 남아 있어요. 취소된 거래면 내역에서 지워 주세요`;}}
    const pair={};for(const x of R)if(x.kind==="card"&&x.check&&!x.cancel)pair[x.date+x.amount]=(pair[x.date+x.amount]||0)+1;
    for(const x of R)if(x.kind==="bank"&&x.check&&!x.st&&pair[x.date+x.amount]){pair[x.date+x.amount]--;x.st="dup";x.note="카드 파일에 있는 거래와 같아요";}
    for(const same of [true,false])for(const x of R){if(x.st)continue;const t=(days[x.date]||[]).find(t=>fits(x,t,same));if(!t)continue;take(t.id,x.src);if(!PEOPLE.some(n=>x.merch.includes(n)))learn(u,x,t);x.st="dup";x.note=`‘${t.memo||t.sub||t.cat}’${same?"":` · 거래수단은 ${t.pay||"없음"}로 기록됨`}`;}
    for(const x of R){if(x.st)continue;if(x.kind==="bank"&&PEOPLE.some(n=>x.merch.includes(n))){x.st="move";continue;}if(x.kind==="bank"&&x.way==="out"&&!x.check&&CARDBILL.test(x.merch+" "+x.desc)){x.st="bill";continue;}
      x.st="new";if(Math.abs(x.amount)>=10000){let t;for(const i of [1,-1,2,-2,3,-3])if(t=(days[addDay(x.date,i)]||[]).find(t=>fits(x,t,true)))break;if(t)x.near=`${md(t.date)} ‘${t.memo||t.sub||t.cat}’와 금액이 같아요`;}}
    const q=rules[u]||{};for(const x of R){const a=mkey(x.merch),b=mbrand(x.merch)||"-",e=has(q,a)?q[a]:null,br=has(q,b)?q[b]:null;if((e||br)&&x.st!=="done"&&x.st!=="dup")x.rule={...(e||br),how:e?"이전 기록":"비슷한 곳"};}
    res[u]={sources:Object.values(res[u].sources).sort((a,b)=>a.label<b.label?-1:a.label>b.label?1:0),rows:R.slice().reverse().filter(x=>x.st!=="done"),done:R.filter(x=>x.st==="done").length};}
  return {people:res,loose:Object.values(loose),errors:[]};}

const HEAD=["날짜","사용자","구분","거래수단","분류","세부항목","내용","금액"];
function book(S,tx){const T=Object.fromEntries(S.cats.map(c=>[c.name,c.type]));return [HEAD,...tx.slice().sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.created<b.created?-1:a.created>b.created?1:0).map(r=>[r.date,r.user,T[r.cat]||r.type,r.pay,r.cat,r.sub,r.memo,r.amount])];}
function save(kind,S,tx){const A=book(S,tx),d=new Date(),n=`budget_${d.getFullYear()}${p2(d.getMonth()+1)}${p2(d.getDate())}.${kind}`;let b;
  if(kind==="csv")b=new Blob(["\ufeff"+A.map(r=>r.map(v=>/[",\r\n]/.test(v=String(v))?'"'+v.replace(/"/g,'""')+'"':v).join(",")).join("\r\n")+"\r\n"],{type:"text/csv"});
  else{const ws=XLSX.utils.aoa_to_sheet(A);ws["!cols"]=[13,9,8,20,12,14,24,13].map(wch=>({wch}));for(let i=1;i<A.length;i++)ws["H"+(i+1)].z="#,##0";ws["!autofilter"]={ref:`A1:H${A.length}`};const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"내역");b=new Blob([XLSX.write(wb,{type:"array",bookType:"xlsx"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});}
  const a=document.createElement("a"),u=URL.createObjectURL(b);a.href=u;a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(u),20000);}
return {parse,collect,payGuess,save,sha1};
})();
