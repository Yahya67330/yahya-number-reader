/* diagnostic visible sur téléphone : affiche un message si decoder.js ou oddspicks.js plante */
(function(){const note=t=>{const m=document.querySelector("main")||document.body,p=document.createElement("p");p.className="note";p.textContent=t;m.appendChild(p);return p};
const bad=(msg,f,l)=>note("Decoder error: "+msg+(f?" ("+String(f).split("/").pop()+":"+(l||"?")+")":""));
window.addEventListener("error",e=>{if(/decoder\.js|oddspicks\.js/.test(e.filename||""))bad(e.message,e.filename,e.lineno)});
window.addEventListener("unhandledrejection",e=>{const m=e.reason&&e.reason.message?e.reason.message:String(e.reason);if(/decoder|oddspicks/.test(String(e.reason&&e.reason.stack||"")))bad(m)});
})();
/* decoder.js : fiche de décodage de match (s'insère toute seule dans Analysis / Numerology) */
(function(){
const html=`<div class="card full" id="dc-card">
  <h3>Match decoder sheet</h3>
  <p class="note">Every game of the selected date is listed with its prediction (bookmaker consensus or Elo model). Open a game to build its numerology sheet: the actors (teams, coaches, referee and each side's line-up, loaded automatically for this match with real shirt numbers once the teams are announced, about an hour before kickoff), their dates and shirt numbers, gematria, prime/triangular ranks (e.g. 73 = 21st prime), concatenations (a player born 2/10 → 210) and a test against random numbers. Likely scorers are flagged automatically when their shirt number or age resonates with the keys of the day shown (day, month and digit root of its date — these update every time you change the date; e.g. a day 22 lights up a no. 11/22/33). Add goal minutes and career totals in “Extra target numbers”, and any extra names in “Scorers to check”. The numerology part does not change the prediction.</p>
  <label for="dc-match" hidden>Game of the day</label>
  <select id="dc-match" hidden><option value="">Loading…</option></select>
  <p class="note" id="dc-status" aria-live="polite"></p>
  <div id="dc-all"></div>
  <pre id="dc-out" hidden class="why" style="white-space:pre-wrap;margin-top:12px;font:13px/1.55 ui-monospace,monospace" aria-live="polite"></pre>
  <button class="ghost" id="dc-copy" type="button">Copy all sheets</button>
  <details style="margin-top:12px"><summary>Settings (target score, extra words, coach, referee…)</summary>
  <div class="analysis-grid">
    <div><label for="dc-home">Home team</label><input id="dc-home" autocomplete="off"></div>
    <div><label for="dc-away">Away team</label><input id="dc-away" autocomplete="off"></div>
    <div><label for="dc-coach">Coach</label><input id="dc-coach" autocomplete="off"></div>
    <div><label for="dc-cb">Coach birth date</label><input id="dc-cb" type="date"></div>
    <div><label for="dc-cteam">Coach of</label><select id="dc-cteam"><option value="h">Home team</option><option value="a">Away team</option></select></div>
    <div><label for="dc-ref">Referee</label><input id="dc-ref" autocomplete="off"></div>
    <div><label for="dc-score">Target score</label><input id="dc-score" value="1-1" autocomplete="off"></div>
    <div class="full"><label for="dc-dates">Reference dates (label;YYYY-MM-DD, one per line)</label><textarea id="dc-dates" rows="3" placeholder="Last draw;2026-10-30"></textarea></div>
    <div class="full"><label for="dc-rec">Records (label;W-D-L, one per line)</label><textarea id="dc-rec" rows="3" placeholder="Coach vs team;4-7-15"></textarea></div>
    <div class="full"><label for="dc-words">Extra words for gematria (one per line)</label><textarea id="dc-words" rows="3" placeholder="Pope Francis"></textarea></div>
    <div class="full"><label for="dc-targets">Extra target numbers: goal minutes, career totals, shirt numbers… (comma separated)</label><input id="dc-targets" placeholder="73, 210, 21"></div>
    <div class="full"><label for="dc-scorers">Scorers to check (one per line: name, shirt number, age)</label><textarea id="dc-scorers" rows="2" placeholder="Pepe 11 41"></textarea></div>
  </div>
  <label class="inline-field"><input type="checkbox" id="dc-world" checked> Include world dates (pandemic, election, Queen, Pope)</label>
  <button class="go" id="dc-run" type="button">Rebuild all games</button>
  </details>
</div>
`;
const grid=document.querySelector("#p-a .analysis-grid");
if(!grid||document.getElementById("dc-card"))return;
const ref=[...grid.children].find(c=>/Reusable sports matching/.test(c.textContent));
if(ref)ref.insertAdjacentHTML("beforebegin",html);else grid.insertAdjacentHTML("beforeend",html);
})();
(()=>{
const g=id=>document.getElementById(id);
const L=(en,fr)=>document.documentElement.lang==="fr"?fr:en;
const U=s=>{const[y,m,d]=s.split("-").map(Number);return Date.UTC(y,m-1,d)};
const okd=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||"")&&!isNaN(U(s));
const gap=(a,b)=>Math.round((U(b)-U(a))/864e5);
const ds=n=>[...String(Math.abs(n))].reduce((a,c)=>a+ +c,0);
const dr=n=>{n=Math.abs(n);while(n>9)n=ds(n);return n};
const leap=y=>y%4==0&&y%100!=0||y%400==0;
const doy=s=>gap(s.slice(0,4)+"-01-01",s)+1;
function ymd(a,b){if(U(a)>U(b))[a,b]=[b,a];const[y1,m1,d1]=a.split("-").map(Number),[y2,m2,d2]=b.split("-").map(Number);let y=y2-y1,m=m2-m1,d=d2-d1;if(d<0){m--;d+=new Date(Date.UTC(y2,m2-1,0)).getUTCDate()}if(m<0){y--;m+=12}return y+L(" y "," a ")+m+L(" m "," m ")+d+L(" d"," j")}
let P=null;
const primes=()=>{if(P)return P;const N=300000,s=new Uint8Array(N+1);P=[];for(let i=2;i<=N;i++)if(!s[i]){P.push(i);for(let j=i*i;j<=N;j+=i)s[j]=1}return P};
function ranks(n){const r=[];if(n<2||n>3e5)return r;const p=primes();let lo=0,hi=p.length;while(lo<hi){const m=(lo+hi)>>1;p[m]<n?lo=m+1:hi=m}
if(p[lo]===n)r.push([lo+1,L("prime","premier")]);else if(n>3)r.push([n-1-lo,L("composite","composé")]);
const k=Math.floor((Math.sqrt(8*n+1)-1)/2);if(k>0&&k*(k+1)/2===n)r.push([k,L("triangular","triangulaire")]);return r}
const W=["zero","one","two","three","four","five","six","seven","eight","nine","ten"];
const ANCH=[["Pandemic declared","2020-03-11"],["US election 2024","2024-11-05"],["Queen's death","2022-09-08"],["Queen's birth","1926-04-21"],["Pope Francis's death","2025-04-21"]];
function count(vs,T,cb){let t=0,m=0;vs.forEach(({v,l})=>{const c=[[v,"="],[dr(v),"root"],...ranks(v).map(([i,k])=>[i,"rank "+k])];
T.forEach((tl,x)=>c.forEach(([y,kind])=>{if(kind==="root"&&x>9)return;t++;if(y===x){m++;cb&&cb(v,x,tl,kind,l)}}))});return{t,m}}
function run(){
const date=keys().d;if(!okd(date))return;
const [y,m,d]=date.split("-").map(Number),vals=[],o=[];
const add=(l,v)=>{if(v>0)vals.push({l,v})};
const sum=ds(y)+ds(m)+ds(d),dy=doy(date),left=(leap(y)?366:365)-dy;
o.push(L("DATE ","DATE ")+d+"/"+m+"/"+y,"  "+L("Digit sum: ","Somme des chiffres : ")+sum+" ("+dr(sum)+")",
"  "+L("Day of year: ","Jour de l'année : ")+dy+" · "+L("days left: ","jours restants : ")+left);
add("day of year",dy);add("days left",left);add("date sum",sum);add("day+month",d+m);EXTRA.forEach(([l,v])=>add(l,v));
const lines=id=>g(id).value.split("\n").map(x=>x.trim().split(";").map(z=>z.trim())).filter(r=>r[1]);
const ref=(lb,dt)=>{const n=gap(dt,date),a=Math.abs(n),w=Math.floor(a/7),r=a%7;
o.push("  "+lb+" ("+dt+") : "+a+L(n>=0?" d before":" d after",n>=0?" j avant":" j après")+" · "+w+L(" wk "," sem ")+r+L(" d"," j")+(r?"":L(" (exact weeks)"," (semaines exactes)"))+" · "+ymd(dt,date));
add(lb+" (days)",a);if(!r)add(lb+" (weeks)",w);
if(dt.slice(0,4)!==String(y)){const ga=gap(y+"-"+dt.slice(5),date);if(ga)add(lb+" (since anniv.)",Math.abs(ga))}};
const refs=lines("dc-dates").filter(r=>okd(r[1]));
if(refs.length){o.push("",L("GAPS","ÉCARTS"));refs.forEach(([l,dt])=>ref(l,dt))}
if(g("dc-world").checked){o.push("",L("WORLD DATES","DATES MONDIALES"));ANCH.forEach(([l,dt])=>ref(l,dt))}
saveCoach();
const COL=coachList();
if(COL.length){o.push("",L("COACHES","ENTRAÎNEURS"));COL.forEach(c=>{
let ln="  "+c.coach+" ("+c.team+")";
if(okd(c.birth)){const age=gap(c.birth,date),bd=doy(c.birth);let nx=y+"-"+c.birth.slice(5);if(U(nx)<U(date))nx=(y+1)+"-"+c.birth.slice(5);const to=gap(date,nx);
ln+=" : "+age+L(" days · born on day "," jours · né le jour ")+bd+L(" · birthday in "," · anniversaire dans ")+to+L(" d"," j")+" · "+ymd(c.birth,date);
add(c.coach+" age (days)",age);add(c.coach+" birth day",bd);add(c.coach+" days to birthday",to)}
o.push(ln)})}
// Joueurs : effectif enregistré sur l'appareil (onglet Analyse) pour les deux équipes du match.
const roster=(()=>{try{return JSON.parse(localStorage.getItem("nreader-football-roster")||"[]")}catch(e){return[]}})();
const ht=g("dc-home").value,awt=g("dc-away").value;
const PLY=(Array.isArray(roster)?roster:[]).filter(p=>p&&p.name&&(ht&&same(p.team,ht)||awt&&same(p.team,awt)));
// Compo officielle chargée automatiquement pour CETTE rencontre (vrais numéros de maillot, ESPN).
if(LINEUP.length&&LINEUP_KEY===nrm(ht)+"|"+nrm(awt)+"|"+date){const have=new Set(PLY.map(p=>nrm(p.name)));
LINEUP.forEach(p=>{if(p&&p.name&&!have.has(nrm(p.name))){PLY.push(p);have.add(nrm(p.name))}})}
if(PLY.length){o.push("",L("PLAYERS","JOUEURS"));PLY.slice(0,50).forEach(p=>{
let ln="  "+p.name+(p.number?" n°"+p.number:"")+" ("+p.team+")";
if(/^\d{1,6}$/.test(String(p.number))){const nb=+p.number;if(nb>0){add(p.name+" shirt no.",nb);ln+=" : "+L("shirt ","maillot ")+nb}}
if(okd(p.birthday)){const age=gap(p.birthday,date),bd=doy(p.birthday),bda=+p.birthday.slice(8,10),bmo=+p.birthday.slice(5,7);let nx=y+"-"+p.birthday.slice(5);if(U(nx)<U(date))nx=(y+1)+"-"+p.birthday.slice(5);const to=gap(date,nx);
ln+=" · "+age+L(" days · born day "," jours · né jour ")+bd+L(" · birthday in "," · anniversaire dans ")+to+L(" d"," j");
add(p.name+" age (days)",age);add(p.name+" birth day",bd);add(p.name+" days to birthday",to);add(p.name+" born day·month",+(""+bda+bmo))}
if(okd(p.debut)){const dd=Math.abs(gap(p.debut,date));add(p.name+" since debut (days)",dd);ln+=L(" · debut "," · débuts ")+dd+L(" d ago"," j")}
o.push(ln)})}
// Buteurs : numéro de maillot et âge d'un joueur résonnent-ils avec les clés du jour (jour, mois, racine) ?
const KD=[d,m,dr(sum)],KS=new Set(KD),rep=n=>n>=11&&/^(\d)\1+$/.test(String(n));
const reso=v=>{const h=[];if(!(v>0))return h;if(KS.has(v))h.push(L("= key ","= clé ")+v);else if(v>9&&KS.has(dr(v)))h.push(L("reduces to ","réduit à ")+dr(v));if(rep(v))h.push(L("master number ","nombre maître ")+v);return h};
const SCO=[];
PLY.forEach(p=>{const nb=/^\d{1,3}$/.test(String(p.number))?+p.number:null,age=okd(p.birthday)?Math.floor(gap(p.birthday,date)/365.25):null;SCO.push({name:p.name,team:p.team,nb,age})});
(g("dc-scorers")?g("dc-scorers").value:"").split("\n").map(s=>s.trim()).filter(Boolean).forEach(line=>{
const nums=(line.match(/\d+/g)||[]).map(Number),name=line.replace(/\d+/g,"").replace(/[;,]/g," ").trim()||line;
const nb=nums[0]!=null?nums[0]:null,age=nums[1]!=null?nums[1]:null;
if(nb>0)add(name+" no.",nb);if(age>0)add(name+" age",age);SCO.push({name,team:"",nb,age})});
if(SCO.length){o.push("",L("SCORERS (shirt number & age vs today)","BUTEURS (numéro & âge vs la date)"));
const scored=SCO.map(s=>{const h=[...reso(s.nb).map(x=>L("no. ","n° ")+x),...reso(s.age).map(x=>L("age ","âge ")+x)];return {s,h}}).sort((a,b)=>b.h.length-a.h.length);
scored.slice(0,25).forEach(({s,h})=>o.push("  "+s.name+(s.nb!=null?" n°"+s.nb:"")+(s.age!=null?" ("+s.age+L(" y"," ans")+")":"")+(s.team?" ["+s.team+"]":"")+(h.length?" : "+h.join(" · ")+" ✓":" : "+L("no date resonance","aucune résonance"))));
o.push("  "+L("Numbers resonating with today's keys ("+KD.join(", ")+") are flagged. Fun only, not a prediction.","Les nombres résonnant avec les clés du jour ("+KD.join(", ")+") sont signalés. Pour le plaisir, pas une prédiction."))}
const rec=lines("dc-rec");
if(rec.length){o.push("",L("RECORDS","BILANS"));rec.forEach(([l,s])=>{const n=s.split(/\D+/).filter(Boolean);if(n.length<2)return;
const cc=+n.join(""),pts=n.length===3?3*n[0]+ +n[1]:null,dd=[];
for(let i=1;i<n.length;i++){const mo=+n.slice(0,i).join(""),da=+n.slice(i).join("");if(mo>=1&&mo<=12&&da>=1&&da<=31)dd.push(da+"/"+mo)}
o.push("  "+l+" "+s+" : "+cc+(pts!==null?" · "+L("points ","points ")+pts:"")+(dd.length?" · "+L("date: ","date : ")+dd.join(" / "):""));
add(l+" (concat)",cc);if(pts!==null)add(l+" (points)",pts)})}
// Gématrie : réutilise val() et CIPHERS du site
const names=[["",g("dc-home").value],["",g("dc-away").value],...coachList().map(c=>["",c.coach]),["",g("dc-ref").value],...PLY.map(p=>["",p.name])];
const words=["Queen","Satan","War","Draw","Time","Covid",...g("dc-words").value.split("\n").map(x=>x.trim()).filter(Boolean)].map(w=>["",w]);
o.push("",L("GEMATRIA","GÉMATRIE"));
[...names,...words].forEach(([,n])=>{if(!letters(n))return;
o.push("  "+n.trim()+" : "+Object.keys(CIPHERS).map(c=>{const x=val(n,c);add(n.trim()+" ("+c+")",x);return c+" "+x}).join(" · "))});
const sm=g("dc-score").value.match(/(\d+)\D+(\d+)/),T=new Map();
const tt=(v,l)=>{if(!T.has(v))T.set(v,l)};
if(sm){const a=+sm[1],b=+sm[2];tt(a,L("home goals","buts domicile"));tt(b,L("away goals","buts extérieur"));tt(a+b,L("total goals","total buts"));tt(Math.abs(a-b),L("margin","écart"));tt(+(""+a+b),L("joined score","score concaténé"));
[a,b].forEach(n=>{if(W[n])add("word "+W[n],val(W[n],"ordinal"))})}
(g("dc-targets").value.match(/\d+/g)||[]).forEach(n=>tt(+n,L("added target","cible ajoutée")));
o.push("",L("RANKS (and rank of the rank)","RANGS (et rang du rang)"));const seen=new Set();
vals.forEach(({l,v})=>{if(seen.has(v))return;seen.add(v);const r=ranks(v);if(!r.length)return;
o.push("  "+v+" = "+r.map(([i,t])=>{const s=ranks(i);return i+"ᵉ "+t+(s.length?" ("+i+" = "+s.map(([j,u])=>j+"ᵉ "+u).join(", ")+")":"")}).join(" ; ")+"   ["+l+"]")});
const links=[],obs=count(vals,T,(v,x,tl,k,l)=>links.push("  "+v+" → "+x+" ("+tl+") : "+k+" ["+l+"]"));
if(T.size){o.push("",L("LINKS WITH TARGETS (","LIENS AVEC LES CIBLES (")+[...T.keys()].join(", ")+")",...(links.length?links.slice(0,30):[L("  None.","  Aucun.")]));if(links.length>30)o.push("  … +"+(links.length-30))}
const cnt={};vals.forEach(({v})=>cnt[v]=(cnt[v]||0)+1);
const pv=Object.entries(cnt).filter(([,c])=>c>1).sort((a,b)=>b[1]-a[1]).slice(0,15).map(([v,c])=>v+"×"+c);
if(pv.length){o.push("",L("REPEATED NUMBERS (the usual \"signal\")","NOMBRES RÉPÉTÉS (le « signal » habituel)"));pv.slice(0,6).forEach(x=>{const v=+x.split("×")[0];o.push("  "+x+" ← "+vals.filter(y=>y.v===v).map(y=>y.l).slice(0,4).join(", "))})}
const tmap=(a,b)=>{const T2=new Map(),t=v=>{if(!T2.has(v))T2.set(v,1)};t(a);t(b);t(a+b);t(Math.abs(a-b));t(+(""+a+b));return T2};
const base=vals.filter(x=>!/^word /.test(x.l));
o.push("",L("SAME DATA, EVERY SCORE","LES MÊMES DONNÉES, CHAQUE SCORE"));
[[0,0],[1,0],[0,1],[1,1],[2,0],[0,2],[2,1],[1,2],[2,2],[3,0],[3,1],[4,0]].forEach(([a,b])=>{const T2=tmap(a,b),ob=count(base,T2);let q=0;
for(let i=0;i<100;i++){const r=base.map(x=>({v:1+Math.floor(Math.random()*2*x.v),l:""}));if(count(r,T2).m>=ob.m)q++}
o.push("  "+a+"-"+b+" : "+ob.m+L(" links / "," liens / ")+ob.t+L(" tests · random sets as good: "," tests · tirages aussi bons : ")+q+"%")});
o.push("  "+L("Every score finds links: the method cannot tell them apart.","Chaque score trouve des liens : la méthode ne les distingue pas."));
let ge=0;const N=300;for(let i=0;i<N;i++){const r=vals.map(x=>({v:1+Math.floor(Math.random()*2*x.v),l:""}));if(count(r,T).m>=obs.m)ge++}
const pc=Math.round(ge/N*100);LASTRUN={m:obs.m,t:obs.t,pc};
o.push("",L("CONCLUSION","CONCLUSION"),"  "+vals.length+L(" numbers, "," nombres, ")+obs.t+L(" comparisons, "," comparaisons, ")+obs.m+L(" links."," liens."),
"  "+L("Random sets of the same size: "+pc+"% do as well or better.","Tirages aléatoires de même taille : "+pc+" % font autant ou plus."),
pc>20?"  "+L("This number of links is common: no usable signal.","Ce nombre de liens est courant : aucun signal exploitable."):"  "+L("Above average, but numbers and rules are picked after the fact: not proof, and nothing about the result.","Au-dessus de la moyenne, mais nombres et règles sont choisis après coup : ce n'est pas une preuve et cela ne dit rien du résultat."));
g("dc-out").textContent=o.join("\n")}

// ===== Remplissage automatique =====
let MS=[],POOL=[],EXTRA=[],LASTRUN=null,SCORE_DIRTY=false;
const CK="nreader-coaches",nk=x=>nrm(x||"");
const mem=()=>{try{return JSON.parse(localStorage.getItem(CK)||"{}")||{}}catch(e){return {}}};
function saveCoach(){const c=g("dc-coach").value.trim();if(!c)return;const t=g("dc-cteam").value==="h"?g("dc-home").value:g("dc-away").value;if(!t)return;
const M=mem();M[nk(t)]={coach:c,birth:g("dc-cb").value};try{localStorage.setItem(CK,JSON.stringify(M))}catch(e){}}
const lastOf=a=>a.reduce((b,x)=>!b||x.d>b.d?x:b,null);
// ===== Compositions automatiques (ESPN, avec numéros de maillot) =====
// Les lineups ESPN n'apparaissent qu'à l'approche du coup d'envoi (≈1 h avant) et restent après le match.
const ESPN_SOCCER={ligue1:"soccer/fra.1",coupe_de_france:"soccer/fra.coupe_de_france",pl:"soccer/eng.1",fa_cup:"soccer/eng.fa",seriea:"soccer/ita.1",coppa_italia:"soccer/ita.coppa_italia",bundesliga:"soccer/ger.1",dfb_pokal:"soccer/ger.dfb_pokal",laliga:"soccer/esp.1",copa_del_rey:"soccer/esp.copa_del_rey",ligue2:"soccer/fra.2",bundesliga2:"soccer/ger.2",championship:"soccer/eng.2",laliga2:"soccer/esp.2",superlig:"soccer/tur.1",ucl:"soccer/uefa.champions",uel:"soccer/uefa.europa",uecl:"soccer/uefa.europa.conf"};
let LINEUP=[],LINEUP_KEY="";
const LCACHE={};
async function loadLineup(m){
if(!m)return[];
const eid=String(m.id||"").split("-").pop(),path=ESPN_SOCCER[m.lg];
if(!path||!/^\d+$/.test(eid))return[];
if(LCACHE[eid]&&LCACHE[eid].length)return LCACHE[eid];// on ne garde pas en cache une compo vide : elle sera rechargée quand elle sera publiée
try{
const r=await fetch("https://site.api.espn.com/apis/site/v2/sports/"+path+"/summary?event="+eid);
if(!r.ok)return[];
const d=await r.json(),out=[];
(d.rosters||[]).forEach(t=>{const team=t.team&&(t.team.displayName||t.team.name||t.team.shortDisplayName)||"";
(t.roster||[]).forEach(p=>{const name=p.athlete&&(p.athlete.displayName||p.athlete.fullName||p.athlete.shortName),nb=p.jersey;
if(name&&/^\d{1,3}$/.test(String(nb)))out.push({name:String(name),team:String(team),number:String(nb)})})});
if(out.length)LCACHE[eid]=out;return out;
}catch(e){return[]}
}
// Charge automatiquement la compo de la rencontre i, puis recalcule sa fiche avec les vrais numéros.
async function ensureLineup(i){
const m=MS[i];if(!m)return;
const key=nrm(m.h)+"|"+nrm(m.a)+"|"+keys().d;
if(LINEUP_KEY===key&&LINEUP.length)return;
const lu=await loadLineup(m);
if(!lu.length||keys().d!==key.split("|").pop())return;
LINEUP=lu;LINEUP_KEY=key;
SHEETS.delete(i);
sheet(i);
}
function autofill(){
const m=MS[+g("dc-match").value];if(!m)return;
const d=keys().d,h=m.h,a=m.a;g("dc-home").value=h;g("dc-away").value=a;
const past=POOL.filter(x=>x.d<d),has=(x,t)=>same(x.h,t)||same(x.a,t),dw=x=>x.hs===x.as;
const h2h=past.filter(x=>(same(x.h,h)&&same(x.a,a))||(same(x.h,a)&&same(x.a,h)));
const rows=[],push=(lb,x)=>{if(x)rows.push(lb+";"+x.d)};
push(L("Last meeting","Dernière rencontre"),lastOf(h2h));
push(L("Last H2H draw","Dernier nul H2H"),lastOf(h2h.filter(dw)));
[h,a].forEach(t=>{push(t+L(" last match"," dernier match"),lastOf(past.filter(x=>has(x,t))));push(t+L(" last draw"," dernier nul"),lastOf(past.filter(x=>has(x,t)&&dw(x))))});
g("dc-dates").value=rows.join("\n");
let w=0,n=0,l=0;h2h.forEach(x=>{const f=same(x.h,h),hg=f?x.hs:x.as,ag=f?x.as:x.hs;if(hg>ag)w++;else if(hg<ag)l++;else n++});
g("dc-rec").value=h2h.length?h+" H2H;"+w+"-"+n+"-"+l:"";
EXTRA=h2h.length?[["meeting no.",h2h.length+1]]:[];
const M=mem(),ch=M[nk(h)],ca=M[nk(a)],c=ch||ca;
g("dc-cteam").value=ch||!ca?"h":"a";g("dc-coach").value=c?c.coach:"";g("dc-cb").value=c&&c.birth?c.birth:"";
g("dc-status").textContent=MS.length+L(" match(es) found. Sheet built from local data: "+h2h.length+" past meetings. Coach and referee are not in the local files: type them once, the coach is remembered."," match(s) trouvé(s). Fiche construite avec les données locales : "+h2h.length+" rencontres passées. Entraîneur et arbitre ne sont pas dans les fichiers locaux : saisissez-les une fois, l'entraîneur est mémorisé.");
run();
}
// ===== Entraîneurs automatiques (Wikidata) =====
let CO={};
const WK="nreader-coaches-wd";
const wdc=()=>{try{return JSON.parse(localStorage.getItem(WK)||"{}")||{}}catch(e){return {}}};
const wj=async q=>{const r=await fetch("https://www.wikidata.org/w/api.php?"+q+"&format=json&origin=*");if(!r.ok)throw new Error(r.status);return r.json()};
async function wdCoach(team){
const k=nk(team),C=wdc(),hit=C[k];
if(hit&&Date.now()-hit.t<(hit.coach?6048e5:216e5))return hit.coach?hit:null;
let rec={coach:"",birth:"",t:Date.now()};
try{
const sr=(await wj("action=wbsearchentities&type=item&language=en&limit=8&search="+encodeURIComponent(team))).search||[];
const cand=sr.find(x=>/(football|soccer|basketball|hockey|baseball)\s+(club|team)/i.test(x.description||""))||sr.find(x=>/\b(club|team)\b/i.test(x.description||""));
if(cand){
const e=(await wj("action=wbgetentities&props=claims&ids="+cand.id)).entities||{},P=((e[cand.id]||{}).claims||{}).P286||[];
const st=c=>{const q=c.qualifiers&&c.qualifiers.P580;return q&&q[0]&&q[0].datavalue?q[0].datavalue.value.time:""};
const cur=P.filter(c=>!(c.qualifiers&&c.qualifiers.P582)&&c.mainsnak&&c.mainsnak.datavalue).sort((x,y)=>st(y).localeCompare(st(x)));
if(cur.length){
const id=cur[0].mainsnak.datavalue.value.id,en=((await wj("action=wbgetentities&props=labels|claims&languages=en&ids="+id)).entities||{})[id]||{};
const b=(((en.claims||{}).P569||[])[0]||{}).mainsnak,bt=b&&b.datavalue?b.datavalue.value.time:"",m=String(bt).match(/^\+?(\d{4})-(\d{2})-(\d{2})/);
rec={coach:en.labels&&en.labels.en?en.labels.en.value:"",birth:m&&m[2]!=="00"&&m[3]!=="00"?m[1]+"-"+m[2]+"-"+m[3]:"",t:Date.now()}}}
}catch(e){}
try{const W=wdc();W[k]=rec;localStorage.setItem(WK,JSON.stringify(W))}catch(e){}
return rec.coach?rec:null}
function coachList(){const out=[],seen=new Set();
[[g("dc-home").value,"h"],[g("dc-away").value,"a"]].forEach(([t,sd])=>{if(!t)return;const k=nk(t),w=wdc()[k];let c=null;
if(g("dc-cteam").value===sd&&g("dc-coach").value.trim())c={coach:g("dc-coach").value.trim(),birth:g("dc-cb").value};
else c=mem()[k]||CO[k]||(w&&w.coach?w:null);
if(c&&c.coach&&!seen.has(c.coach)){seen.add(c.coach);out.push({team:t,coach:c.coach,birth:c.birth||""})}});return out}
async function prefetch(){
const fresh=t=>{const w=wdc()[nk(t)];return w&&Date.now()-w.t<(w.coach?6048e5:216e5)};
const teams=[...new Set(MS.flatMap(m=>[m.h,m.a]))].filter(t=>t&&!mem()[nk(t)]&&!fresh(t)).slice(0,40);
if(!teams.length)return;
let found=0,i=0;
const w=async()=>{while(i<teams.length){const t=teams[i++],r=await wdCoach(t);if(r&&r.coach){CO[nk(t)]=r;found++}}};
await Promise.all([w(),w(),w(),w()]);
if(found){await batch();g("dc-status").textContent+=" "+found+L(" coaches loaded automatically (Wikidata)."," entraîneurs chargés automatiquement (Wikidata).")}
}
const lgnA=c=>(LGS.find(l=>l[0]===c)||[])[1]||({nba:"NBA",nhl:"NHL",mlb:"MLB",nfl:"NFL",vbw:"NCAA Volleyball (W)",vbm:"NCAA Volleyball (M)",vbiw:"Volleyball FIVB (W)",vbim:"Volleyball FIVB (M)",rtop14:"Top 14",rccup:"Champions Cup",rchal:"Challenge Cup",r6n:"Six Nations",rprem:"Premiership Rugby",rurc:"United Rugby Championship",rtest:"Rugby Tests",rwc:"Rugby World Cup"})[c]||String(c||"").toUpperCase();
let ALLTXT="";
/* Fiches calculées à la demande : la liste s'affiche tout de suite (avec la prédiction),
   chaque fiche n'est calculée qu'à l'ouverture. Avant, tout était calculé d'un coup et la page se figeait. */
let SHEETS=new Map(),PRED=null;
async function batch(){
const box=g("dc-all"),st=g("dc-status"),d=keys().d;SHEETS=new Map();ALLTXT="";
PRED=null;try{if(window.NumberReaderPredict)PRED=await window.NumberReaderPredict.predictor(d)}catch(e){}
box.innerHTML=MS.map((m,i)=>{const pr=PRED?PRED(m.h,m.a,d,m.lg):null;
const lab=[m.h,L("Draw","Nul"),m.a],k=pr?pr.probs.indexOf(Math.max(...pr.probs)):-1;
const tip=pr?' <span class="pred-src">'+esc(lab[k]+" "+Math.round(pr.probs[k]*100)+"%")+'</span>':"";
return '<details class="card" data-i="'+i+'"><summary><b>'+esc((m.t?m.t+" ":"")+m.h+" v "+m.a)+'</b> <span class="vals">'+esc(lgnA(m.lg))+'</span>'+tip+'</summary>'+
(pr&&window.NumberReaderPredict.markup?window.NumberReaderPredict.markup(pr,m):"")+
'<div class="why dc-top"></div><pre class="why dc-pre" style="white-space:pre-wrap;font:13px/1.55 ui-monospace,monospace">'+esc(L("Building the sheet…","Calcul de la fiche…"))+'</pre></details>'}).join("");
box.querySelectorAll("details[data-i]").forEach(el=>el.addEventListener("toggle",()=>{if(el.open){const i=+el.dataset.i;setTimeout(()=>sheet(i),0);ensureLineup(i)}}));
st.textContent=MS.length+L(" games for "," matchs pour le ")+d+L(". Sheets are built automatically in the background; tap a game to open it.",". Les fiches se calculent automatiquement en arrière-plan ; touchez un match pour l’ouvrir.");
background();
}
/* Calcul automatique de toutes les fiches, une à une, quand la page est libre.
   S'interrompt si la liste est reconstruite, et attend tant que les réglages sont ouverts. */
let BG=0;
function background(){
const run=++BG,d=keys().d;let i=0;
const step=()=>{if(run!==BG||keys().d!==d)return;
const set=document.querySelector("#dc-card details:not([data-i])");if(set&&set.open){setTimeout(step,1500);return}
while(i<MS.length&&SHEETS.has(i))i++;
if(i>=MS.length){g("dc-status").textContent=MS.length+L(" sheets ready for "," fiches prêtes pour le ")+d+L(". Tap a game to open it.",". Touchez un match pour l’ouvrir.");return}
sheet(i);i++;
g("dc-status").textContent=L("Building sheets automatically: ","Calcul automatique des fiches : ")+SHEETS.size+"/"+MS.length;
(window.requestIdleCallback||(f=>setTimeout(f,40)))(()=>setTimeout(step,20))};
setTimeout(step,300)}
function sheet(i){
if(SHEETS.has(i))return SHEETS.get(i);
const m=MS[i];if(!m)return "";
const st=g("dc-status"),keep=st.textContent;
const pr=PRED?PRED(m.h,m.a,keys().d,m.lg):null;
// score cible automatique = score le plus probable du match (sauf si l'utilisateur a saisi le sien)
if(!SCORE_DIRTY)g("dc-score").value=pr&&pr.score?pr.score.top[0].h+"-"+pr.score.top[0].a:"1-1";
g("dc-match").value=String(i);autofill();
let txt=g("dc-out").textContent;
if(pr){const lab=[m.h,L("Draw","Nul"),m.a];
txt=L("PREDICTION","PRÉDICTION")+" ("+(pr.source==="market"?L("bookmaker consensus","consensus des bookmakers"):L("Elo model","modèle Elo"))+")\n  "+lab.map((l,j)=>l+" "+Math.round(pr.probs[j]*100)+"%").join(" · ")+
(pr.score?"\n  "+L("Most likely score: ","Score le plus probable : ")+pr.score.top.map(s=>s.h+"-"+s.a+" ("+Math.round(s.p*100)+"%)").join(" · ")+L(" → used as the target score"," → utilisé comme score cible"):"")+
(pr.elo?"\n  Elo "+pr.elo.ratings[0]+" v "+pr.elo.ratings[1]:"")+"\n\n"+txt}
SHEETS.set(i,txt);st.textContent=keep;
const el=g("dc-all").querySelector('details[data-i="'+i+'"]');
if(el){el.querySelector(".dc-pre").textContent=txt;
const top=(txt.split("\n").filter(l=>/×\d+ ←/.test(l))[0]||"").trim();
const r=LASTRUN,sc=g("dc-score").value;
el.querySelector(".dc-top").textContent=(r?L("Target "+sc+": "+r.m+" links / "+r.t+" tests · random sets as good: "+r.pc+"%","Cible "+sc+" : "+r.m+" liens / "+r.t+" tests · tirages aussi bons : "+r.pc+" %"):"")+(top?" · "+L("most repeated ","plus répété ")+top:"");
const sm=el.querySelector("summary");
if(sm&&!sm.querySelector(".dc-done"))sm.insertAdjacentHTML("beforeend",' <span class="pred-src dc-done">'+esc(L("score ","score ")+sc+(r?" · "+r.m+L(" links"," liens"):""))+'</span>')}
return txt}
async function allSheets(){
let out="";
for(let i=0;i<MS.length;i++){const m=MS[i];out+="=== "+m.h+" v "+m.a+" ===\n"+sheet(i)+"\n\n";if(i%3===2)await new Promise(r=>setTimeout(r,0))}
return out}
async function loadMatches(){
const st=g("dc-status"),d=keys().d;st.textContent=L("Loading local matches…","Chargement des matchs locaux…");
let fx=[],hi=[];
try{fx=(await loadLocalFixtureSources()).matches}catch(e){}
try{hi=await loadHist()}catch(e){}
POOL=fx.filter(m=>m.st==="post"&&Number.isFinite(m.hs)&&Number.isFinite(m.as)).map(m=>({d:m.date,h:m.h,a:m.a,hs:m.hs,as:m.as})).concat(hi.map(r=>({d:r[0],h:r[2],a:r[3],hs:r[4],as:r[5]})));
const lgn=c=>(LGS.find(l=>l[0]===c)||[])[1]||({nba:"NBA",nhl:"NHL",mlb:"MLB",nfl:"NFL",vbw:"NCAA Volleyball (W)",vbm:"NCAA Volleyball (M)",vbiw:"Volleyball FIVB (W)",vbim:"Volleyball FIVB (M)",rtop14:"Top 14",rccup:"Champions Cup",rchal:"Challenge Cup",r6n:"Six Nations",rprem:"Premiership Rugby",rurc:"United Rugby Championship",rtest:"Rugby Tests",rwc:"Rugby World Cup"})[c]||String(c||"").toUpperCase();
MS=fx.filter(m=>m.date===d&&m.st!=="off"&&["nba","nhl","mlb","nfl","vbw","vbm","vbiw","vbim","rtop14","rccup","rchal","r6n","rprem","rurc","rtest","rwc"].indexOf(m.lg)<0).sort((x,y)=>lgn(x.lg).localeCompare(lgn(y.lg))||String(x.t||"").localeCompare(String(y.t||"")));
g("dc-match").innerHTML=MS.length?MS.map((m,i)=>(i===0||m.lg!==MS[i-1].lg?(i?'</optgroup>':'')+'<optgroup label="'+esc(lgn(m.lg))+'">':'')+'<option value="'+i+'">'+esc((m.t?m.t+" ":"")+m.h+" v "+m.a+(m.st==="post"&&Number.isFinite(m.hs)?" · "+m.hs+"–"+m.as:""))+'</option>').join("")+'</optgroup>':'<option value="">'+L("No local match on this date","Aucun match local à cette date")+'</option>';
if(!MS.length){g("dc-all").innerHTML="";st.textContent=L("No local match for "+d+". Pick another date above, or fill the fields by hand.","Aucun match local pour "+d+". Changez la date ci-dessus ou remplissez à la main.");return}
const p=g("fin").value.split("\n")[0].split(/\s+(?:vs?\.?|-|–|—)\s+/i),k=MS.findIndex(m=>p.length>1&&same(m.h,p[0])&&same(m.a,p[1]));
await batch();prefetch();
}
g("dc-match").onchange=autofill;g("dc-score").addEventListener("input",()=>{SCORE_DIRTY=!!g("dc-score").value.trim()});["lang-en","lang-fr"].forEach(id=>{const b=document.getElementById(id);if(b)b.addEventListener("click",()=>{if(MS.length)batch()})});
document.getElementById("date").addEventListener("change",()=>{LINEUP=[];LINEUP_KEY="";loadMatches()});
document.getElementById("t-a").addEventListener("click",()=>{if(!MS.length)loadMatches()});
loadMatches();
g("dc-run").onclick=()=>MS.length?batch():loadMatches();
g("dc-copy").onclick=async()=>{const b=g("dc-copy"),t=b.textContent;b.textContent=L("Building all sheets…","Calcul de toutes les fiches…");b.disabled=true;
try{const txt=MS.length?await allSheets():g("dc-out").textContent;if(navigator.clipboard)await navigator.clipboard.writeText(txt);b.textContent=L("Copied ✓","Copié ✓")}catch(e){b.textContent=L("Copy failed","Échec de la copie")}
setTimeout(()=>{b.textContent=t;b.disabled=false},2500)};
})();

/* charge aussi l'onglet Odds picks et la Rivalité automatique (pas besoin de modifier index.html) */
(function(){["oddspicks.js","rivalry-auto.js"].forEach(f=>{if(document.querySelector('script[src="'+f+'"]'))return;
const s=document.createElement("script");s.src=f;document.body.appendChild(s)})})();
