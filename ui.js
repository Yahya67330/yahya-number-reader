/* ui.js : ergonomie du site.
   1) Menu groupé : Accueil · Paris · Football · Courses · Plus (barre fixe en bas sur téléphone) ;
      les onglets existants deviennent des sous-onglets du groupe choisi.
   2) Date rapide : Hier · Aujourd'hui · Demain et le jour en toutes lettres.
   3) Accueil : fraîcheur des données, Quinté+ du jour avec son $, les 3 paris les plus sûrs,
      le cheval le plus sûr du jour et le bilan d'hier (✓/✗).
   N'utilise que les fonctions déjà exposées (best-picks.js, auto-analysis.js, index.html). */
(function(){
if(typeof document==="undefined")return;
const $=id=>document.getElementById(id);
const nav=document.querySelector('nav[role="tablist"]');
if(!nav||!$("date")||!$("p-f"))return;
const NB=window.NumberReaderBest,NP=window.NumberReaderPredict,P=window.NumberReaderPicks;
const FR=()=>document.documentElement.lang==="fr";
const L=(en,fr)=>FR()?fr:en;
const E=v=>String(v==null?"":v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pct=x=>Math.round(x*100)+"%";
const addDays=(d,n)=>{const t=new Date(d+"T12:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
const todayStr=()=>{try{return today()}catch(e){return new Date().toISOString().slice(0,10)}};

/* ===== Onglet Accueil ===== */
const dbtn=document.createElement("button");
dbtn.setAttribute("role","tab");dbtn.id="t-d";dbtn.setAttribute("aria-controls","p-d");dbtn.setAttribute("aria-selected","false");dbtn.tabIndex=-1;
nav.prepend(dbtn);
const dsec=document.createElement("section");dsec.id="p-d";dsec.className="hide";dsec.setAttribute("role","tabpanel");dsec.setAttribute("aria-labelledby","t-d");
($("p-b")||$("p-f")).before(dsec);

/* ===== Menu groupé ===== */
/* Deux mondes : « Modèle IA / Data science » (prédictions mesurées, ressources) et
   « Numérologie & Gématrie » (clés, dates, coïncidences, connexions). L'accueil ouvre le monde IA. */
const GROUPS=[
{id:"ia",i:"📊",en:"AI model / Data science",fr:"Modèle IA / Data science",tabs:["d","b","k","p","f","h","s","o","l"]},
{id:"num",i:"🔮",en:"Numerology & Gematria",fr:"Numérologie & Gématrie",tabs:["a","r","t"]}];
const groupOf=w=>GROUPS.find(g=>g.tabs.includes(w))||GROUPS[GROUPS.length-1];
const gnav=document.createElement("nav");
gnav.className="groups";
nav.before(gnav);
nav.classList.add("subtabs");
let CUR="d";
const LAST={};
function paintGroups(){
gnav.setAttribute("aria-label",L("Main menu","Menu principal"));
gnav.innerHTML=GROUPS.map(g=>'<button type="button" data-g="'+g.id+'" aria-pressed="'+(groupOf(CUR)===g)+'" aria-selected="'+(groupOf(CUR)===g)+'"><span class="gi" aria-hidden="true">'+g.i+'</span><span class="gl">'+E(L(g.en,g.fr))+'</span></button>').join("");
gnav.querySelectorAll("button").forEach(b=>b.onclick=()=>{
const g=GROUPS.find(x=>x.id===b.dataset.g);
const w=LAST[g.id]&&$("t-"+LAST[g.id])?LAST[g.id]:g.tabs.find(t=>$("t-"+t));
if(w){$("t-"+w).click();window.scrollTo({top:0,behavior:"smooth"})}})}
function sync(){
const g=groupOf(CUR);
nav.querySelectorAll('[role="tab"]').forEach(b=>{const w=b.id.replace(/^t-/,"");b.classList.toggle("hide",!g.tabs.includes(w))});
const visible=g.tabs.filter(t=>$("t-"+t)).length;
nav.classList.toggle("hide",visible<2);
gnav.querySelectorAll("button").forEach(b=>{const on=b.dataset.g===g.id;b.setAttribute("aria-pressed",on);b.setAttribute("aria-selected",on)})}
const _tab=window.tab;
window.tab=function(w){
_tab(w);CUR=w;LAST[groupOf(w).id]=w;
const on=w==="d";dsec.classList.toggle("hide",!on);dbtn.setAttribute("aria-selected",on);dbtn.tabIndex=on?0:-1;
sync();if(on)renderDash()};
dbtn.onclick=()=>window.tab("d");
// les onglets ajoutés plus tard (Picks cotes…) rejoignent leur groupe
new MutationObserver(sync).observe(nav,{childList:true});

/* ===== Date rapide ===== */
const dq=document.createElement("div");
dq.className="date-quick";
$("date").after(dq);
function dayLabel(d){try{return new Date(d+"T12:00:00").toLocaleDateString(FR()?"fr-FR":"en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}catch(e){return d}}
function setDate(d){const el=$("date");if(!d||el.value===d)return;el.value=d;el.dispatchEvent(new Event("change"))}
function paintDate(){
const d=$("date").value||todayStr(),t=todayStr();
dq.innerHTML='<button class="ghost" type="button" data-d="'+addDays(t,-1)+'"'+(d===addDays(t,-1)?' aria-pressed="true"':"")+'>'+E(L("Yesterday","Hier"))+'</button>'+
'<button class="ghost" type="button" data-d="'+t+'"'+(d===t?' aria-pressed="true"':"")+'>'+E(L("Today","Aujourd’hui"))+'</button>'+
'<button class="ghost" type="button" data-d="'+addDays(t,1)+'"'+(d===addDays(t,1)?' aria-pressed="true"':"")+'>'+E(L("Tomorrow","Demain"))+'</button>'+
'<span class="dq-label">'+E(dayLabel(d))+'</span>';
dq.querySelectorAll("button").forEach(b=>b.onclick=()=>setDate(b.dataset.d))}
$("date").addEventListener("change",()=>{paintDate();if(!dsec.classList.contains("hide"))renderDash()});

/* ===== Accueil ===== */
async function freshness(){
const files=[["races.json",L("Races","Courses")],["fixtures.json",L("Matches","Matchs")],["odds.json",L("Odds","Cotes")]];
const out=await Promise.all(files.map(async([f,l])=>{try{const r=await fetch(f,{cache:"no-store"});if(!r.ok)return null;const j=await r.json();return {l,u:j.updated}}catch(e){return null}}));
return '<div class="dash-fresh">'+out.filter(x=>x&&x.u).map(x=>{const h=(Date.now()-Date.parse(x.u))/36e5;
const ago=h<1?L("less than 1 h ago","il y a moins d’1 h"):h<48?L(Math.round(h)+" h ago","il y a "+Math.round(h)+" h"):L(Math.round(h/24)+" days ago","il y a "+Math.round(h/24)+" jours");
return '<span class="'+(h>24?"old":"")+'" title="'+E(new Date(x.u).toLocaleString(FR()?"fr-FR":"en-GB"))+'">'+E(x.l+" · "+ago)+'</span>'}).join("")+'</div>'}
async function racesOf(d){
const j=await NB.racesFile(),day=j&&j.days&&j.days[d];
return day&&(day.reunions||[]).length?day:null}
async function yesterday(d){
const y=addDays(d,-1),parts=[];
// football : toutes les prédictions et les $ de chaque compétition
try{
const D=await NP.loadData(),pred=await NP.predictor(y);
const ms=D.fx.filter(m=>m.date===y&&m.st==="post"&&Number.isFinite(m.hs)&&Number.isFinite(m.as));
let n=0,ok=0;const best=new Map();
ms.forEach(m=>{const pr=pred(m.h,m.a,y,m.lg);if(!pr)return;const i=P.argmax(pr.probs),r=NP.resultOf(m);n++;if(i===r)ok++;
const c=best.get(m.lg);if(!c||pr.probs[i]>c.p)best.set(m.lg,{p:pr.probs[i],hit:i===r})});
const bs=[...best.values()],bok=bs.filter(x=>x.hit).length;
if(n)parts.push('<li>'+E(L("Football: "+ok+"/"+n+" predictions right ("+pct(ok/n)+")","Football : "+ok+"/"+n+" prédictions justes ("+pct(ok/n)+")"))+(bs.length?' · <b>$</b> '+E(L("per competition: ","par compétition : "))+'<span class="'+(bok/bs.length>=0.5?"hit":"miss")+'">'+bok+"/"+bs.length+" ✓</span>":"")+'</li>')}catch(e){}
// courses : le $ de chaque course contre l'arrivée archivée
try{
const model=await NB.loadModel();let all=[];
for(const mo of [...new Set([y.slice(0,7),addDays(y.slice(0,7)+"-01",-1).slice(0,7)])]){try{const r=await fetch("races-history/"+mo+".json",{cache:"no-store"});if(r.ok)all=all.concat((await r.json()).races||[])}catch(e){}}
// l'archive des arrivées est mise à jour chaque matin : si hier manque encore, on prend le dernier jour archivé
const dd=all.map(x=>x.d).filter(x=>x<=y).sort().pop();
if(model&&dd){const races=all.filter(x=>x.d===dd&&x.arr&&x.arr.length);
let n=0,win=0,place=0;
races.forEach(x=>{// cote de référence seulement : la cote finale n'était pas connue avant la course
const rs=(x.rs||[]).filter(h=>!h.np).map(h=>Object.assign({},h,{o:null,ref:null}));
const b=NB.bestOf(rs,x,model,null);if(!b)return;n++;
if((x.arr[0]||[]).includes(b.n))win++;
if(x.arr.slice(0,3).flat().includes(b.n))place++});
if(n)parts.push('<li>'+E(L("Horses $: "+win+"/"+n+" won ("+pct(win/n)+"), "+place+"/"+n+" placed in the first 3 ("+pct(place/n)+")","Chevaux $ : "+win+"/"+n+" gagnants ("+pct(win/n)+"), "+place+"/"+n+" placés dans les 3 premiers ("+pct(place/n)+")"))+(dd!==y?' <small class="why">'+E(L("(latest archived arrivals: "+dayLabel(dd)+")","(dernières arrivées archivées : "+dayLabel(dd)+")"))+'</small>':"")+'</li>')}}catch(e){}
return '<h3>'+E(L("Yesterday’s record","Bilan d’hier"))+' <small class="why">'+E(dayLabel(y))+'</small></h3>'+
(parts.length?'<ul class="bp-list">'+parts.join("")+'</ul>':'<p class="why">'+E(L("No finished result to check for that day yet.","Aucun résultat terminé à vérifier pour ce jour pour l’instant."))+'</p>')}
let DRUN=0;
async function renderDash(){
if(!NB||!NP||!P){dsec.innerHTML='<p class="note">'+E(L("The analysis modules did not load.","Les modules d’analyse ne se sont pas chargés."))+'</p>';return}
const run=++DRUN,d=$("date").value||todayStr();
dsec.innerHTML='<h2>'+E(L("Home","Accueil"))+'</h2><p class="note">'+E(dayLabel(d))+'</p><div id="dash-fresh"></div>'+
'<div class="card top" id="dash-q"><p class="why">'+E(L("Calculating…","Calcul…"))+'</p></div>'+
'<div class="card" id="dash-top"></div><div class="card" id="dash-horse"></div><div class="card" id="dash-y"></div>'+
'<p class="why">'+E(L("Most likely outcomes according to measured models, not certainties nor betting advice.","Issues les plus probables selon des modèles mesurés, pas des certitudes ni des conseils de paris."))+'</p>';
const set=(id,h)=>{if(run===DRUN&&$(id))$(id).innerHTML=h};
freshness().then(h=>set("dash-fresh",h));
const model=await NB.loadModel(),day=await racesOf(d);
if(run!==DRUN)return;
// Quinté+ du jour et cheval le plus sûr
let qh='<h3>★ '+E(L("Quinté+ of the day","Quinté+ du jour"))+'</h3>',bestH=null;
if(!day)qh+='<p class="why">'+E(L("No races for this date.","Aucune course à cette date."))+'</p>';
else{let found=false;
day.reunions.forEach((u,ui)=>u.courses.forEach((c,ci)=>{const b=model?NB.bestHorse(c,model,d):null;
if(b&&(!bestH||b.p>bestH.b.p))bestH={b,u,c,ui,ci};
if(c.quinte){found=true;
qh+='<p><b>'+E("R"+u.num+"C"+c.n+" · "+(c.time||"")+" · "+u.hip+" · "+c.name)+'</b> <button class="ghost bp-go" type="button" data-u="'+ui+'" data-c="'+ci+'">'+E(L("Open","Ouvrir"))+'</button></p>'+
(b?'<div class="why">'+E(L("Benter order: ","Ordre Benter : ")+b.order.join(" – "))+'</div>'+NB.horseLine(b)+NB.npLine(c):'<p class="why">'+E(L("Benter model unavailable.","Modèle Benter indisponible."))+'</p>')}}));
if(!found)qh+='<p class="why">'+E(L("No Quinté+ on this date.","Pas de Quinté+ à cette date."))+'</p>'}
set("dash-q",qh);
let hh='<h3>🏇 '+E(L("Safest horse of the day","Cheval le plus sûr du jour"))+'</h3>'+NB.legend("horse");
if(bestH)hh+='<p><b>'+E("R"+bestH.u.num+"C"+bestH.c.n+" · "+(bestH.c.time||"")+" · "+bestH.u.hip+" · "+bestH.c.name)+'</b> <button class="ghost bp-go" type="button" data-u="'+bestH.ui+'" data-c="'+bestH.ci+'">'+E(L("Open","Ouvrir"))+'</button></p>'+NB.horseLine(bestH.b);
else hh+='<p class="why">'+E(L("No race to analyse.","Aucune course à analyser."))+'</p>';
set("dash-horse",hh);
[$("dash-q"),$("dash-horse")].forEach(box=>box&&box.querySelectorAll(".bp-go").forEach(b=>b.onclick=()=>NB.openRace(day,+b.dataset.u,+b.dataset.c)));
// 3 paris les plus sûrs (matchs du jour pas encore joués)
NB.sportsPicks(d,1).then(list=>{
const up=list.filter(x=>!(x.res>=0)).sort((a,b)=>b.p-a.p).slice(0,3);
set("dash-top",'<h3>$ '+E(L("The 3 safest bets of the day","Les 3 paris les plus sûrs du jour"))+'</h3>'+NB.legend("sport")+
(up.length?'<ul class="bp-list">'+up.map(NB.sportItem).join("")+'</ul>':'<p class="why">'+E(L("No match left to play on this date.","Plus aucun match à jouer à cette date."))+'</p>')+
'<button class="ghost" type="button" id="dash-all">'+E(L("See every competition","Voir toutes les compétitions"))+'</button>');
const a=$("dash-all");if(a)a.onclick=()=>window.tab("b")}).catch(()=>set("dash-top",'<p class="why">'+E(L("Could not compute the picks.","Impossible de calculer les picks."))+'</p>'));
yesterday(d).then(h=>set("dash-y",h))}

/* ===== Langue ===== */
["lang-en","lang-fr"].forEach(id=>{const b=$(id);if(b)b.addEventListener("click",()=>{paintGroups();sync();paintDate();dbtn.textContent=L("Home","Accueil");if(!dsec.classList.contains("hide"))renderDash()})});
/* ===== Journal : résultats remplis tout seuls =====
   Le journal vit dans ce navigateur : à l'ouverture du site, toutes les 30 min et au retour sur l'onglet,
   les matchs terminés et les arrivées archivées (le robot archive les courses du jour à 23h45) sont reportés. */
const todayIso=()=>{try{return today()}catch(e){return new Date().toISOString().slice(0,10)}};
const pendingLog=()=>{try{const t=todayIso();return LOG.some(e=>e.mode==="h"?!!(e.race&&!(e.arrival&&e.arrival.length)&&e.race.d<=t):
e.mode==="f"&&e.sport!=="Tennis"&&(e.items||[]).some(i=>!i.res&&String(i.d||e.date)<=t))}catch(e){return false}};
let lastAuto=0;
async function autoResults(force){
if(!force&&Date.now()-lastAuto<15*60e3)return;
lastAuto=Date.now();
if(!pendingLog())return;
const st=$("ckst"),before=st?st.textContent:"",snap=JSON.stringify(LOG);
try{if(typeof checkResults==="function")await checkResults()}catch(e){}
try{if(window.NumberReaderFillArrivals)await window.NumberReaderFillArrivals()}catch(e){}
if(st)st.textContent=JSON.stringify(LOG)!==snap?L("Results updated automatically ("+new Date().toLocaleTimeString().slice(0,5)+").","Résultats mis à jour automatiquement ("+new Date().toLocaleTimeString().slice(0,5)+")."):before}
setTimeout(()=>autoResults(true),5000);
setInterval(()=>autoResults(),30*60e3);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")autoResults()});
dbtn.textContent=L("Home","Accueil");
paintGroups();paintDate();
window.tab("d");
})();
