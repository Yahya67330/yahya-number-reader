/* auto-analysis.js : onglet Analyse / Numérologie automatisé.
   - Prédiction de chaque match du jour : consensus des bookmakers (closing.json + cotes chargées) si disponible,
     sinon modèle Elo appris sur l'historique (picks-math.js), avec sa précision mesurée.
   - Coïncidences numérologiques des équipes et des joueurs de l'effectif, affichées à part (elles ne changent pas la prédiction).
   - Recherche sportive lancée automatiquement pour la date choisie.
   Expose window.NumberReaderPredict pour la fiche de décodage. */
(function(){
if(typeof document==="undefined")return;
const P=window.NumberReaderPicks,A=window.NumberReaderAnalysis;
if(!P||!A)return;
const $=id=>document.getElementById(id);
const FR=()=>document.documentElement.lang==="fr";
const L=(en,fr)=>FR()?fr:en;
const E=v=>String(v==null?"":v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const US=["nba","nhl","mlb","nfl","vbw","vbm","vbiw","vbim","rtop14","rccup","rchal","r6n","rprem","rurc","rtest","rwc"];
const pct=x=>Math.round(x*100)+"%";
const tick=()=>new Promise(r=>setTimeout(r,0));
const lgName=c=>{try{return (LGS.find(l=>l[0]===c)||[])[1]||String(c||"").toUpperCase()}catch(e){return String(c||"")}};

/* ===== Données et prédicteur ===== */
let DATA=null,LOADING=null;
async function loadData(){
if(DATA)return DATA;
if(LOADING)return LOADING;
LOADING=(async()=>{
let fx=[],hist=[],closing=[];
try{fx=(await loadLocalFixtureSources()).matches||[]}catch(e){}
try{hist=(await loadHist()).map(r=>({date:r[0],lg:r[1],h:r[2],a:r[3],hs:r[4],as:r[5],st:"post"}))}catch(e){}
try{const r=await fetch("closing.json",{cache:"no-store"});if(r.ok)closing=(await r.json()).events||[]}catch(e){}
const allDone=hist.concat(fx.filter(m=>m.st==="post"&&Number.isFinite(m.hs)&&Number.isFinite(m.as)));
const finished=allDone.filter(m=>!US.includes(m.lg));
// sports sans nul (volley, NBA, NHL, MLB, NFL) : gardés à part pour leur propre modèle Elo
const seenO=new Set(),others=[];
allDone.forEach(m=>{if(!US.includes(m.lg))return;const k=m.lg+"|"+m.date+"|"+m.h+"|"+m.a;if(!seenO.has(k)){seenO.add(k);others.push(m)}});
// dédoublonnage date + équipes
const seen=new Set(),uniq=[];
finished.forEach(m=>{const k=m.date+"|"+P.teamTokens(m.h).join("")+"|"+P.teamTokens(m.a).join("");if(!seen.has(k)){seen.add(k);uniq.push(m)}});
const goals={};uniq.forEach(m=>{const g=goals[m.lg]||(goals[m.lg]=[0,0]);g[0]+=m.hs+m.as;g[1]++});
const avg={};Object.keys(goals).forEach(l=>{if(goals[l][1]>=20)avg[l]=goals[l][0]/goals[l][1]});
DATA={fx,finished:uniq,others,closing,avg};return DATA})();
return LOADING}
const MODELS=new Map();
async function predictor(date){
const D=await loadData();
if(!MODELS.has(date))MODELS.set(date,P.eloModel(D.finished,date));
const model=MODELS.get(date);
let market=D.closing.slice();
try{if(typeof oddsRecords!=="undefined"&&oddsRecords.length)market=market.concat(P.consensusFromRecords(oddsRecords))}catch(e){}
const findMarket=(h,a,d)=>{
let best=null;
market.forEach(e=>{if(!e.date||Math.abs(Date.parse(e.date)-Date.parse(d))>864e5)return;
if(!(P.sameTeam(e.home,h)&&P.sameTeam(e.away,a)))return;
if(!best||(e.updated||"")>(best.updated||""))best=e});
if(!best)return null;
const iH=best.selections.findIndex(s=>P.sameTeam(s,h)),iA=best.selections.findIndex(s=>P.sameTeam(s,a)),iD=best.selections.findIndex(s=>/^(draw|x|nul|match nul|tie)$/i.test(String(s).trim()));
if(iH<0||iA<0)return null;
const p=[best.probs[iH],iD>=0?best.probs[iD]:0,best.probs[iA]],t=p[0]+p[1]+p[2];
return {probs:p.map(x=>x/t),books:best.books}};
const scores=new Map();
const withScore=(pr,lg)=>{const k=pr.probs.map(x=>x.toFixed(3)).join()+"|"+lg;
if(!scores.has(k))scores.set(k,P.scoreModel(pr.probs,D.avg[lg]));pr.score=scores.get(k);return pr};
const fn=(home,away,d,lg)=>{
if(US.includes(lg))return null;
const m=findMarket(home,away,d||date);
const elo=model.predict(home,away,false,lg);
if(m)return withScore({probs:m.probs,source:"market",books:m.books,elo},lg);
return withScore({probs:elo.probs,source:"elo",reliable:elo.reliable,elo},lg)};
fn.backtest=model.backtest;
return fn}
const WMODELS=new Map();
/* Modèle victoire/défaite des sports sans nul, appris sur les matchs d'avant `date`. */
async function winPredictor(date){
const D=await loadData();
if(!WMODELS.has(date))WMODELS.set(date,P.winModel(D.others,date));
return WMODELS.get(date)}
window.NumberReaderPredict={loadData,predictor,winPredictor};

/* ===== Rendu des prédictions ===== */
function outcomeLabels(m){return [m.h,L("Draw","Nul"),m.a]}
function predMarkup(pr,m){
if(!pr)return "";
const lab=outcomeLabels(m),i=P.argmax(pr.probs);
const src=pr.source==="market"?L("Bookmakers","Bookmakers")+" ("+pr.books+")":pr.reliable?L("Elo model","Modèle Elo"):L("Elo model · little data","Modèle Elo · peu de données");
const cc=pr.probs[i]>=0.65?"conf-hi":pr.probs[i]>=0.5?"conf-mid":"conf-lo";
return '<div class="call"><span class="'+cc+'">'+E(lab[i])+' · '+pct(pr.probs[i])+'</span><span class="pred-src">'+E(src)+'</span></div>'+
'<div class="pred-bar" role="img" aria-label="'+E(lab.map((l,j)=>l+" "+pct(pr.probs[j])).join(", "))+'"><i class="ph" style="width:'+(pr.probs[0]*100).toFixed(1)+'%"></i><i class="pd" style="width:'+(pr.probs[1]*100).toFixed(1)+'%"></i><i class="pa" style="width:'+(pr.probs[2]*100).toFixed(1)+'%"></i></div>'+
'<div class="pred-legend"><span>'+E(L("Home ","Dom. ")+pct(pr.probs[0]))+'</span><span>'+E(L("Draw ","Nul ")+pct(pr.probs[1]))+'</span><span>'+E(L("Away ","Ext. ")+pct(pr.probs[2]))+'</span></div>'+
(pr.score?'<div class="why">'+E(L("Most likely score: ","Score le plus probable : "))+'<b>'+E(pr.score.top[0].h+"–"+pr.score.top[0].a)+'</b> ('+pct(pr.score.top[0].p)+')'+E(" · "+pr.score.top.slice(1).map(s=>s.h+"–"+s.a+" ("+pct(s.p)+")").join(" · ")+L(" · expected goals "," · buts attendus ")+pr.score.lh.toFixed(1)+"–"+pr.score.la.toFixed(1))+'</div>':"")}
function resultOf(m){if(m.st!=="post"||!Number.isFinite(m.hs)||!Number.isFinite(m.as))return -1;return m.hs>m.as?0:m.hs===m.as?1:2}
window.NumberReaderPredict.markup=predMarkup;
window.NumberReaderPredict.resultOf=resultOf;

/* ===== Coïncidences automatiques ===== */
function roster(){try{const r=JSON.parse(localStorage.getItem("nreader-football-roster")||"[]");return Array.isArray(r)?r.filter(x=>x&&x.name&&x.team):[]}catch(e){return []}}
let AUTO=[],SHOW=20,RUN=0;
async function runAuto(){
const box=$("fa-auto");if(!box)return;
const run=++RUN,date=keys().d;
box.innerHTML='<p class="note">'+E(L("Analysing the matches of ","Analyse des matchs du ")+date+"…")+'</p>';
let pred;
try{pred=await predictor(date)}catch(e){box.innerHTML='<p class="note">'+E(L("Could not load the local match files.","Impossible de charger les fichiers de matchs locaux."))+'</p>';return}
if(run!==RUN)return;
const D=await loadData(),R=roster();
const ms=D.fx.filter(m=>m.date===date&&m.st!=="off"&&m.h&&m.a&&!US.includes(m.lg));
const out=[];
for(let i=0;i<ms.length;i++){
if(i%8===7){await tick();if(run!==RUN)return}
const m=ms[i],pr=pred(m.h,m.a,date,m.lg);
let co=null;try{co=A.analyzeFootballMatch(m.h,m.a,R,date)}catch(e){}
out.push({m,pr,co,conf:pr?Math.max(...pr.probs):0,res:resultOf(m)})}
AUTO=out.sort((x,y)=>y.conf-x.conf);SHOW=20;
paintAuto()}
function paintAuto(){
const box=$("fa-auto");if(!box)return;
const date=keys().d,sel=($("fa-auto-lg")||{}).value||"all",tm=($("fa-auto-tm")||{}).value||"all";
if(!AUTO.length){box.innerHTML='<p class="note">'+E(L("No local football match on "+date+". Pick another date at the top of the page.","Aucun match de football local le "+date+". Choisissez une autre date en haut de la page."))+'</p>';return}
const leagues=[...new Set(AUTO.map(x=>x.m.lg))].sort((a,b)=>lgName(a).localeCompare(lgName(b)));
const inLg=AUTO.filter(x=>sel==="all"||x.m.lg===sel);
const teams=[...new Set(inLg.flatMap(x=>[x.m.h,x.m.a]))].sort((a,b)=>a.localeCompare(b));
const list=inLg.filter(x=>tm==="all"||x.m.h===tm||x.m.a===tm);
const done=list.filter(x=>x.res>=0&&x.pr),ok=done.filter(x=>P.argmax(x.pr.probs)===x.res).length;
const bt=MODELS.get(date)&&MODELS.get(date).backtest;
let h='<div class="toolbar"><div><label for="fa-auto-lg">'+E(L("Competition","Compétition"))+'</label><select id="fa-auto-lg"><option value="all">'+E(L("All competitions","Toutes les compétitions"))+' ('+AUTO.length+')</option>'+
leagues.map(l=>'<option value="'+E(l)+'"'+(l===sel?" selected":"")+'>'+E(lgName(l))+' ('+AUTO.filter(x=>x.m.lg===l).length+')</option>').join("")+'</select></div>'+
'<div><label for="fa-auto-tm">'+E(L("Team","Équipe"))+'</label><select id="fa-auto-tm"><option value="all">'+E(L("All teams","Toutes les équipes"))+' ('+teams.length+')</option>'+
teams.map(t=>'<option value="'+E(t)+'"'+(t===tm?" selected":"")+'>'+E(t)+'</option>').join("")+'</select></div></div>';
h+='<p class="note">'+E(list.length+L(" matches on "," matchs le ")+date+L(", sorted by confidence.",", triés par confiance."))+
(bt&&bt.n?" "+E(L("Elo model measured on "+bt.n.toLocaleString("en")+" past matches: "+pct(bt.hitRate)+" winners found (always picking the home side: about 44%; random: 33%).","Modèle Elo mesuré sur "+bt.n.toLocaleString("fr")+" matchs passés : "+pct(bt.hitRate)+" de vainqueurs trouvés (toujours domicile : environ 44 % ; hasard : 33 %).")):"")+
(done.length?" "+E(L("Finished today: "+ok+"/"+done.length+" predictions correct.","Terminés aujourd’hui : "+ok+"/"+done.length+" prédictions justes.")):"")+'</p>';
const bestLg=new Map();list.forEach(x=>{if(x.pr&&(!bestLg.has(x.m.lg)||x.conf>bestLg.get(x.m.lg).conf))bestLg.set(x.m.lg,x)});
h+=list.slice(0,SHOW).map(x=>{const m=x.m,co=x.co,best=bestLg.get(m.lg)===x;
const res=x.res>=0?'<span class="'+(x.pr&&P.argmax(x.pr.probs)===x.res?"hit":"miss")+'">'+E(L("Final ","Final ")+m.hs+"–"+m.as)+(x.pr?(P.argmax(x.pr.probs)===x.res?" ✓":" ✗"):"")+'</span>':"";
let coTxt="";
if(co){const lbl=co.details.slice(0,3).map(d=>d.label).join(" · ");
coTxt='<div class="why"><b>'+E(L("Numerology: ","Numérologie : "))+'</b>'+E(co.teamScore+L(" team coincidence"+(co.teamScore===1?"":"s")," coïncidence"+(co.teamScore===1?"":"s")+" d’équipe"))+(lbl?" ("+E(lbl)+")":"")+'</div>';
const pl=co.players.filter(p=>p.score>0).sort((a,b)=>b.score-a.score).slice(0,3);
if(pl.length)coTxt+='<div class="why"><b>'+E(L("Players: ","Joueurs : "))+'</b>'+pl.map(p=>E(p.name+(p.jersey?" (n° "+p.jersey.digits+")":"")+" "+p.score+" pt"+(p.score>1?"s":""))).join(" · ")+'</div>'}
return '<div class="card'+(x.conf>=0.6?" top":"")+'"><div class="row"><span class="teams">'+(best?'<span class="bp-sign" title="'+E(L("Best bet of the competition","Meilleur pari de la compétition"))+'">$</span>':"")+E(m.h+" v "+m.a)+'</span><span class="vals">'+E(lgName(m.lg)+(m.t?" · "+m.t:""))+'</span></div>'+
predMarkup(x.pr,m)+(res?'<div class="why">'+res+'</div>':"")+coTxt+'</div>'}).join("");
if(list.length>SHOW)h+='<button class="ghost" id="fa-auto-more" type="button">'+E(L("Show more","Afficher plus"))+" ("+(list.length-SHOW)+')</button>';
h+='<button class="ghost" id="fa-auto-save" type="button">'+E(L("Save these predictions to the log","Enregistrer ces prédictions dans le journal"))+'</button>';
h+='<p class="why">'+E(L("Player coincidences use the roster saved on this device (section “Players” below); local match files contain no lineups.","Les coïncidences joueurs utilisent l’effectif enregistré sur cet appareil (section « Joueurs » ci-dessous) ; les fichiers de matchs ne contiennent pas les compositions."))+'</p>';
box.innerHTML=h;
$("fa-auto-lg").onchange=()=>{SHOW=20;const t=$("fa-auto-tm");if(t)t.value="all";paintAuto()};
const tsel=$("fa-auto-tm");if(tsel)tsel.onchange=()=>{SHOW=20;paintAuto()};
const more=$("fa-auto-more");if(more)more.onclick=()=>{SHOW+=20;paintAuto()};
$("fa-auto-save").onclick=()=>saveLog(list)}
function saveLog(list){
const b=$("fa-auto-save"),d=keys().d;
const items=list.filter(x=>x.pr&&x.res<0).map(x=>{const i=P.argmax(x.pr.probs);return {m:x.m.h+" v "+x.m.a,call:["H","D","A"][i],h:x.m.h,a:x.m.a,res:"",d,p:Math.round(x.pr.probs[i]*1000)/1000}});
if(!items.length){b.textContent=L("No upcoming match to save.","Aucun match à venir à enregistrer.");return}
try{LOG.unshift({id:Date.now(),mode:"f",sport:"Predictions",twoWay:false,date:d,cipher:"elo",items});persist();renderLog()}catch(e){b.textContent=L("Could not save to the log.","Impossible d’enregistrer dans le journal.");return}
b.textContent=items.length+L(" predictions saved. Check results from the Log tab."," prédictions enregistrées. Vérifiez les résultats dans le Journal.");b.disabled=true}

/* ===== Recherche sportive automatique ===== */
function runSearch(){
const md=$("match-date"),go=$("match-run");if(!md||!go)return;
md.value=keys().d;md.dispatchEvent(new Event("change"));
go.click();
const n=$("match-auto");if(n)n.innerHTML='<p class="why">'+E(L("Results for ","Résultats pour le ")+md.value+L(" (updated automatically when the date changes)."," (mis à jour automatiquement quand la date change)."))+'</p>'}

/* ===== Déclencheurs ===== */
let shown=false;
const refresh=()=>{runAuto();runSearch()};
const tabBtn=$("t-a");
if(tabBtn)tabBtn.addEventListener("click",()=>{if(!shown){shown=true;refresh()}});
$("date").addEventListener("change",()=>{if(shown)refresh()});
["lang-en","lang-fr"].forEach(id=>{const b=$(id);if(b)b.addEventListener("click",()=>{if(AUTO.length)paintAuto()})});
// si l'onglet est déjà visible au chargement
if($("p-a")&&!$("p-a").classList.contains("hide")){shown=true;refresh()}
// précharge les données en arrière-plan pour que l'onglet s'ouvre vite
setTimeout(()=>{loadData().catch(()=>{})},3000);
})();
