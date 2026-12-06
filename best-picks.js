/* best-picks.js : onglet « $ Meilleurs paris ».
   - Une sélection par compétition, tous sports confondus : la plus forte probabilité parmi les matchs à venir
     (football : consensus des bookmakers sinon modèle Elo, via auto-analysis.js ; autres sports : consensus des cotes chargées).
   - Un cheval par course hippique du jour, marqué $ : le premier de l'ordre Benter (benter-model.json).
     * = en plus, valeur positive : probabilité Benter × cote > 1 + 5 %.
   Ce sont les choix les plus probables selon les modèles mesurés, pas des certitudes ni des conseils de paris. */
(function(){
if(typeof document==="undefined")return;
const $=id=>document.getElementById(id);
if(!$("t-f")||!$("p-f"))return;
const P=window.NumberReaderPicks,B=window.NumberReaderBenter;
const FR=()=>document.documentElement.lang==="fr";
const L=(en,fr)=>FR()?fr:en;
const E=v=>String(v==null?"":v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pct=x=>Math.round(x*100)+"%";
const WINDOW_DAYS=3,VALUE_EDGE=0.05;
const addDays=(d,n)=>{const t=new Date(d+"T12:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
const lgName=c=>{try{return (LGS.find(l=>l[0]===c)||[])[1]||String(c||"").toUpperCase()}catch(e){return String(c||"")}};

/* ===== Onglet ===== */
const btn=document.createElement("button");
btn.setAttribute("role","tab");btn.id="t-b";btn.setAttribute("aria-controls","p-b");btn.setAttribute("aria-selected","false");btn.tabIndex=-1;
$("t-f").before(btn);
const sec=document.createElement("section");sec.id="p-b";sec.className="hide";sec.setAttribute("role","tabpanel");sec.setAttribute("aria-labelledby","t-b");
$("p-f").before(sec);
const style=document.createElement("style");
style.textContent=".bp-sign{display:inline-block;min-width:1.6em;padding:0 .35em;margin-right:6px;border-radius:6px;font-weight:800;text-align:center;color:var(--on-accent,#111);background:linear-gradient(135deg,var(--accent),var(--accent-2))}"+
".bp-star{color:var(--accent);font-weight:800;margin-left:4px}.bp-list{list-style:none;padding:0;margin:8px 0 0}.bp-list li{padding:8px 0;border-top:1px solid var(--line)}"+
".bp-list li:first-child{border-top:0}.bp-go{margin-left:8px;padding:2px 10px;font-size:.85em}";
document.head.appendChild(style);
function shell(){
btn.textContent=L("$ Best bets","$ Meilleurs paris");
sec.innerHTML='<h2>'+E(L("$ Best bets of the day","$ Meilleurs paris du jour"))+'</h2>'+
'<p class="note">'+E(L("One pick per competition, all sports, and one horse per race, marked $. It is the most likely outcome according to the measured models (bookmaker consensus, Elo, Benter). * = value: the estimated probability beats the odds by at least 5%. Not a certainty, not betting advice: bet only what you can afford to lose.",
"Un pick par compétition, tous sports confondus, et un cheval par course, marqués $. C’est l’issue la plus probable selon les modèles mesurés (consensus des bookmakers, Elo, Benter). * = valeur : la probabilité estimée dépasse la cote d’au moins 5 %. Ce n’est ni une certitude ni un conseil de pari : ne misez que ce que vous pouvez perdre."))+'</p>'+
'<div class="card" id="bp-sports"><h3>'+E(L("Sports: best pick per competition","Sports : meilleur pick par compétition"))+'</h3><div id="bp-sports-out"></div></div>'+
'<div class="card" id="bp-horses"><h3>'+E(L("Horse racing: best horse per race","Courses hippiques : meilleur cheval par course"))+'</h3><div id="bp-horses-out"></div></div>'}
shell();
const _tab=window.tab;
window.tab=function(w){_tab(w);const on=w==="b";sec.classList.toggle("hide",!on);btn.setAttribute("aria-selected",on);btn.tabIndex=on?0:-1;if(on)render()};
btn.onclick=()=>window.tab("b");

/* ===== Sports ===== */
async function sportsPicks(d){
const out=[],end=addDays(d,WINDOW_DAYS-1);
const NP=window.NumberReaderPredict;
if(NP&&P){
const D=await NP.loadData(),pred=await NP.predictor(d);
const ms=D.fx.filter(m=>m.date>=d&&m.date<=end&&m.st!=="off"&&m.h&&m.a);
const best=new Map();
ms.forEach(m=>{const pr=pred(m.h,m.a,m.date,m.lg);if(!pr)return;
const i=P.argmax(pr.probs),p=pr.probs[i];
const cur=best.get(m.lg);if(!cur||p>cur.p)best.set(m.lg,{sport:"Football",comp:lgName(m.lg),m,i,p,src:pr.source,books:pr.books,res:NP.resultOf(m)})});
best.forEach(x=>out.push(x))}
// autres sports (CSV ou flux publiés) : consensus des cotes
try{
if(P&&typeof oddsRecords!=="undefined"){
const best=new Map();
P.consensusFromRecords(oddsRecords).filter(c=>c.sport!=="Football"&&(!c.date||(c.date>=d&&c.date<=end))).forEach(c=>{
const i=P.argmax(c.probs),comp=String(c.market).split(" · ")[1]||c.sport,k=c.sport+"|"+comp;
const cur=best.get(k);if(!cur||c.probs[i]>cur.p)best.set(k,{sport:c.sport,comp,c,i,p:c.probs[i],edge:c.best[i].odds*c.probs[i]-1,odds:c.best[i].odds})});
best.forEach(x=>out.push(x))}}catch(e){}
return out.sort((a,b)=>a.sport.localeCompare(b.sport)||b.p-a.p)}
function sportsMarkup(list,d){
if(!list.length)return '<p class="why">'+E(L("No upcoming match between "+d+" and "+addDays(d,WINDOW_DAYS-1)+" in the local files.","Aucun match à venir entre le "+d+" et le "+addDays(d,WINDOW_DAYS-1)+" dans les fichiers locaux."))+'</p>';
return '<p class="why">'+E(L("Matches from "+d+" to "+addDays(d,WINDOW_DAYS-1)+".","Matchs du "+d+" au "+addDays(d,WINDOW_DAYS-1)+"."))+'</p><ul class="bp-list">'+list.map(x=>{
if(x.m){const m=x.m,lab=[m.h,L("Draw","Nul"),m.a][x.i],call=x.i===1?L("Draw","Match nul"):L(lab+" to win",lab+" gagne");
const src=x.src==="market"?L("bookmakers","bookmakers")+" ("+x.books+")":L("Elo model","modèle Elo");
const res=x.res>=0?' · <span class="'+(x.res===x.i?"hit":"miss")+'">'+E(L("final ","final ")+m.hs+"–"+m.as+(x.res===x.i?" ✓":" ✗"))+'</span>':"";
return '<li><span class="bp-sign">$</span><b>'+E(x.comp)+'</b> · '+E(m.h+" v "+m.a)+'<div class="call"><span>'+E(call)+' · '+pct(x.p)+'</span><span class="pred-src">'+E(m.date+(m.t?" "+m.t:"")+" · "+src)+'</span></div>'+(res?'<div class="why">'+res+'</div>':"")+'</li>'}
const c=x.c,ev=c.home&&c.away?c.home+" v "+c.away:c.event,val=x.edge>VALUE_EDGE;
return '<li><span class="bp-sign">$</span><b>'+E(x.sport+" · "+x.comp)+'</b> · '+E(ev)+(val?'<span class="bp-star" title="'+E(L("value","valeur"))+'">*</span>':"")+'<div class="call"><span>'+E(c.selections[x.i])+' · '+pct(x.p)+'</span><span class="pred-src">'+E((c.date||"")+" · "+L("best odds ","meilleure cote ")+x.odds.toFixed(2))+'</span></div></li>'}).join("")+'</ul>'}

/* ===== Courses ===== */
let MODEL=null,MODEL_P=null;
const loadModel=()=>MODEL_P||(MODEL_P=fetch("benter-model.json",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(m=>MODEL=m).catch(()=>null));
function toModel(x){return {n:x.n,name:x.name,o:x.odds,or:x.odds>1?x.odds:x.oddsRef,m:x.music,nc:x.nc,nv:x.nv,npl:x.npl,g:x.g,gy:x.gy,a:x.age,s:x.sex,j:x.jockey,t:x.trainer,df:x.df,hd:x.hd,av:x.av}}
/* Meilleur cheval d'une course : premier de l'ordre Benter. Exposé pour horses-benter.js. */
function bestHorse(c,model){
const rs=(c.runners||[]).filter(x=>!x.np).map(toModel);
if(rs.length<2||!B||!model)return null;
const rows=B.predictRace(rs,c,model,{lang:FR()?"fr":"en"});
const top=rows.slice().sort((a,b)=>b.p-a.p)[0];
return Object.assign({},top,{value:top.edge!=null&&top.edge>VALUE_EDGE,runners:rs.length})}
window.NumberReaderBest={bestHorse,VALUE_EDGE};
let DAY=null;
async function horsesMarkup(d){
let j=null;
try{const r=await fetch("races.json",{cache:"no-store"});if(r.ok)j=await r.json()}catch(e){}
const day=j&&j.days&&j.days[d];
if(!day||!(day.reunions||[]).length){DAY=null;return '<p class="why">'+E(L("No races for "+d+" in races.json.","Aucune course le "+d+" dans races.json."))+(j&&j.days?E(L(" Dates available: "," Dates disponibles : ")+Object.keys(j.days).sort().join(", ")):"")+'</p>'}
DAY=day;
const model=await loadModel();
if(!model)return '<p class="why">'+E(L("The Benter model (benter-model.json) is not available.","Le modèle Benter (benter-model.json) n’est pas disponible."))+'</p>';
let h="";
day.reunions.forEach((u,ui)=>{
h+='<h4>'+E("R"+u.num+" · "+u.hip+(u.pays?" ("+u.pays+")":""))+'</h4><ul class="bp-list">';
u.courses.forEach((c,ci)=>{const b=bestHorse(c,model);
h+='<li><b>'+E("C"+c.n+" · "+(c.time||"")+" · "+c.name)+'</b>'+(c.quinte?' <span class="hit">★ Quinté+</span>':"")+
'<button class="ghost bp-go" type="button" data-u="'+ui+'" data-c="'+ci+'">'+E(L("Open","Ouvrir"))+'</button>'+
(b?'<div class="call"><span><span class="bp-sign">$</span>'+E("n° "+b.n+" "+b.name)+(b.value?'<span class="bp-star" title="'+E(L("value","valeur"))+'">*</span>':"")+' · '+pct(b.p)+'</span><span class="pred-src">'+E((b.odds?L("odds ","cote ")+b.odds.toFixed(1)+" · ":"")+L("fair odds ","cote juste ")+b.fair.toFixed(1)+" · "+b.runners+L(" runners"," partants"))+'</span></div>':
'<div class="why">'+E(L("Not enough runners.","Pas assez de partants."))+'</div>')+'</li>'});
h+='</ul>'});
return h}
function openRace(ui,ci){
if(!DAY)return;
window.tab("h");
try{
if(RU!==DAY.reunions){RU=DAY.reunions;
$("rnsel").innerHTML=RU.map((u,i)=>'<option value="'+i+'">'+E("R"+u.num+" · "+u.hip+" ("+(u.pays||"")+") · "+u.courses.length+" races"+(u.courses.some(c=>c.quinte)?" · ★ Quinté+":""))+'</option>').join("");
$("rcbox").classList.remove("hide")}
$("rnsel").value=String(ui);fillC3();$("rcsel").value=String(ci);pickC3();
$("rcsel").dispatchEvent(new Event("change"));
if(typeof runHorses==="function")runHorses()}catch(e){}}

/* ===== Rendu ===== */
let RUN=0;
async function render(){
const run=++RUN,d=keys().d,so=$("bp-sports-out"),ho=$("bp-horses-out");
so.innerHTML=ho.innerHTML='<p class="why">'+E(L("Calculating…","Calcul…"))+'</p>';
const [s,h]=await Promise.all([
sportsPicks(d).then(l=>sportsMarkup(l,d)).catch(e=>'<p class="why">'+E(L("Could not compute the picks: ","Impossible de calculer les picks : ")+(e.message||e))+'</p>'),
horsesMarkup(d).catch(e=>'<p class="why">'+E(L("Could not load the races: ","Impossible de charger les courses : ")+(e.message||e))+'</p>')]);
if(run!==RUN)return;
so.innerHTML=s;ho.innerHTML=h;
ho.querySelectorAll(".bp-go").forEach(b=>b.onclick=()=>openRace(+b.dataset.u,+b.dataset.c))}
$("date").addEventListener("change",()=>{if(!sec.classList.contains("hide"))render()});
["lang-en","lang-fr"].forEach(id=>{const b=$(id);if(b)b.addEventListener("click",()=>{shell();if(!sec.classList.contains("hide"))render()})});
loadModel();
})();
