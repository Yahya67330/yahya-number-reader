/* horses-benter.js : onglet Courses, méthode Bill Benter + critère de Kelly.
   S'ajoute sous l'ordre numérologique du Quinté+ (inchangé). Calcul automatique dès qu'une course est choisie.
   Le modèle (benter-model.json) est calibré chaque jour sur les arrivées réelles archivées (train-benter.mjs). */
(function(){
if(typeof document==="undefined")return;
const B=window.NumberReaderBenter;
const $=id=>document.getElementById(id);
if(!B||!$("p-h")||!$("outh"))return;
const FR=()=>document.documentElement.lang==="fr";
const L=(en,fr)=>FR()?fr:en;
const E=v=>String(v==null?"":v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pct=(x,d=1)=>(x*100).toFixed(d)+"%";
const SKEY="nreader-benter-settings";
const saved=(()=>{try{return JSON.parse(localStorage.getItem(SKEY)||"{}")||{}}catch(e){return {}}})();

const card=document.createElement("div");
card.className="card";card.id="bk-card";
$("outh").after(card);
let MODEL=null,MODEL_ERR="",LAST=null;

function shell(){
card.innerHTML=
'<h3>'+E(L("Bill Benter method + Kelly criterion","Méthode Bill Benter + critère de Kelly"))+'</h3>'+
'<p class="note">'+E(L("A fundamental model scores every runner from pre-race data (form from the music, career win and place rates, earnings, age, distance handicap, shoeing, trainer’s opinion, jockey and trainer success). Benter’s method then combines it with the PMU odds, with weights calibrated on real past arrivals. Kelly sizes a stake only where the estimated probability beats the odds. Calculated automatically for the selected race.",
"Un modèle fondamental note chaque partant avec les données d’avant-course (forme tirée de la musique, taux de victoires et de places, gains, âge, recul, ferrure, avis de l’entraîneur, réussite du jockey et de l’entraîneur). La méthode Benter le combine ensuite avec les cotes PMU, avec des poids calibrés sur de vraies arrivées passées. Kelly ne propose une mise que si la probabilité estimée dépasse ce que paie la cote. Calcul automatique pour la course choisie."))+'</p>'+
'<div id="bk-metrics"></div>'+
'<div class="analysis-grid">'+
'<div><label for="bk-bank">'+E(L("Bankroll (€)","Bankroll (€)"))+'</label><input id="bk-bank" type="number" min="1" step="10" value="'+E(saved.bank||100)+'"></div>'+
'<div><label for="bk-frac">'+E(L("Kelly fraction","Fraction de Kelly"))+'</label><select id="bk-frac">'+[0.1,0.25,0.5,1].map(f=>'<option value="'+f+'"'+((saved.frac||0.25)==f?" selected":"")+'>'+(f*100)+"%"+(f===0.25?L(" (recommended)"," (recommandé)"):f===1?L(" (full, risky)"," (complet, risqué)"):"")+'</option>').join("")+'</select></div>'+
'<div><label for="bk-mode">'+E(L("Model weight","Poids du modèle"))+'</label><select id="bk-mode"><option value="cal"'+(saved.mode!=="lambda"?" selected":"")+'>'+E(L("Calibrated on past arrivals (most precise)","Calibré sur les arrivées passées (le plus précis)"))+'</option><option value="lambda"'+(saved.mode==="lambda"?" selected":"")+'>'+E(L("Manual λ (log blend)","λ manuel (mélange logarithmique)"))+'</option></select></div>'+
'<div><label for="bk-lambda">λ</label><input id="bk-lambda" type="number" min="0" max="1" step="0.05" value="'+E(saved.lambda!=null?saved.lambda:0.3)+'"></div>'+
'<div><label for="bk-edge">'+E(L("Minimum edge","Avantage minimum"))+'</label><select id="bk-edge">'+[0,0.05,0.1,0.2].map(f=>'<option value="'+f+'"'+((saved.edge!=null?saved.edge:0.05)==f?" selected":"")+'>'+(f*100)+'%</option>').join("")+'</select></div>'+
'</div>'+
'<p id="bk-status" class="note" aria-live="polite"></p>'+
'<div id="bk-out" aria-live="polite"></div>';
["bk-bank","bk-frac","bk-mode","bk-lambda","bk-edge"].forEach(id=>$(id).addEventListener("change",()=>{save();render()}));
$("bk-lambda").disabled=$("bk-mode").value!=="lambda";
paintMetrics()}
function save(){
const s={bank:+$("bk-bank").value||100,frac:+$("bk-frac").value,mode:$("bk-mode").value,lambda:+$("bk-lambda").value,edge:+$("bk-edge").value};
$("bk-lambda").disabled=s.mode!=="lambda";
try{localStorage.setItem(SKEY,JSON.stringify(s))}catch(e){}}

function paintMetrics(){
const box=$("bk-metrics");if(!box)return;
if(!MODEL){box.innerHTML=MODEL_ERR?'<p class="why">'+E(MODEL_ERR)+'</p>':"";return}
const m=MODEL.metrics,k=m.kelly,cl=m.clv;
const kpi=(v,l)=>'<div class="kpi"><b>'+v+'</b><span>'+E(l)+'</span></div>';
box.innerHTML='<div class="kpis">'+
(m.live?kpi(pct(m.live.winnerHit.combined),L("winner found (Benter, live odds)","gagnant trouvé (Benter, cotes en direct)")):"")+
kpi(pct(m.winnerHit.combined),L("winner found (morning odds)","gagnant trouvé (cotes du matin)"))+
kpi(pct(m.winnerHit.market),L("favourite wins","le favori gagne"))+
kpi(m.top5.combined.toFixed(2)+"/5",L("Benter top 5 in the first 5","top 5 Benter dans les 5 premiers"))+
kpi((k.roi>=0?"+":"")+pct(k.roi),L("Kelly 25% ROI (test)","rendement Kelly 25 % (test)"))+
(cl?kpi(pct(cl.posRate,0),L("Kelly bets that beat the closing odds","paris Kelly battant la cote de clôture")):"")+'</div>'+
'<details><summary>'+E(L("How precise is it? (measured on "+m.withOdds+" unseen races)","Quelle précision ? (mesurée sur "+m.withOdds+" courses jamais vues)"))+'</summary>'+
'<table class="calib"><thead><tr><th></th><th>'+E(L("Random","Hasard"))+'</th><th>'+E(L("Odds only","Cotes seules"))+'</th><th>'+E(L("Model only","Modèle seul"))+'</th><th>Benter</th></tr></thead><tbody>'+
'<tr><td>'+E(L("Winner found","Gagnant trouvé"))+'</td><td>'+pct(m.winnerHit.random)+'</td><td>'+pct(m.winnerHit.market)+'</td><td>'+pct(m.winnerHit.fundamental)+'</td><td><b>'+pct(m.winnerHit.combined)+'</b></td></tr>'+
(m.live?'<tr><td>'+E(L("Winner found, live odds ("+m.live.races+" races)","Gagnant trouvé, cotes en direct ("+m.live.races+" courses)"))+'</td><td>—</td><td>'+pct(m.live.winnerHit.market)+'</td><td>—</td><td><b>'+pct(m.live.winnerHit.combined)+'</b></td></tr>':"")+
'<tr><td>'+E(L("Fit (pseudo-R²)","Ajustement (pseudo-R²)"))+'</td><td>0</td><td>'+m.r2.market.toFixed(3)+'</td><td>'+m.r2.fundamental.toFixed(3)+'</td><td><b>'+m.r2.combined.toFixed(3)+'</b></td></tr>'+
'<tr><td>'+E(L("Top 5 in first 5","Top 5 dans les 5 premiers"))+'</td><td>'+m.top5.random.toFixed(2)+'</td><td>'+m.top5.market.toFixed(2)+'</td><td>—</td><td><b>'+m.top5.combined.toFixed(2)+'</b></td></tr>'+
'</tbody></table>'+
'<p class="why">'+E(L("Test period "+m.period.join(" → ")+", races the model never saw. Benter’s criterion: the combined fit must beat the odds-only fit. Kelly 25% simulation (decision on the reference odds, paid at the final odds): "+k.bets+" bets, "+k.wins+" won, bankroll 100 → "+k.bankroll+", worst drawdown "+pct(k.maxDrawdown,0)+". PMU pools keep about 15–25% of stakes, so a positive long-run return is rare; past results do not guarantee future ones.",
"Période de test "+m.period.join(" → ")+", sur des courses que le modèle n’a jamais vues. Critère de Benter : l’ajustement combiné doit battre celui des cotes seules. Simulation Kelly 25 % (décision sur la cote de référence, paiement à la cote finale) : "+k.bets+" paris, "+k.wins+" gagnés, bankroll 100 → "+k.bankroll+", pire baisse "+pct(k.maxDrawdown,0)+". Le PMU prélève environ 15 à 25 % des mises : un rendement positif durable est rare, et les résultats passés ne garantissent rien."))+'</p>'+
(cl?'<p class="why"><b>'+E(L("Closing line value (CLV) — profitability test. ","Valeur à la clôture (CLV) — test de rentabilité. "))+'</b>'+E(L("For each Kelly bet it compares the odds taken (reference) with the odds at the off. Beating the close means the money came in for that runner afterwards: over the long run it is the recognised sign of a real edge, independent of the PMU takeout that drags the raw return down. Over the "+cl.bets+" Kelly bets, "+pct(cl.posRate,0)+" beat the closing odds, average CLV "+(cl.mean>=0?"+":"")+pct(cl.mean)+" (t = "+cl.t.toFixed(1)+"). A positive CLV with t above about 2 validates the Benter + Kelly selections even when the net return stays negative.",
"Pour chaque pari Kelly, on compare la cote prise (référence) à la cote au départ. Battre la clôture signifie que les mises sont venues sur ce partant ensuite : sur la durée, c’est le signe reconnu d’un vrai avantage, indépendant du prélèvement du PMU qui plombe le rendement brut. Sur les "+cl.bets+" paris Kelly, "+pct(cl.posRate,0)+" battent la cote de clôture, CLV moyen "+(cl.mean>=0?"+":"")+pct(cl.mean)+" (t = "+cl.t.toFixed(1)+"). Un CLV positif avec t supérieur à environ 2 valide la partie Benter + Kelly même quand le rendement net reste négatif."))+'</p>':"")+
'<p class="why">'+E(L("Calibrated on "+MODEL.races+" French races ("+MODEL.period.join(" → ")+"), updated daily. Weights: α "+MODEL.alpha+" (model) · β "+MODEL.beta+" (odds).","Calibré sur "+MODEL.races+" courses françaises ("+MODEL.period.join(" → ")+"), mis à jour chaque jour. Poids : α "+MODEL.alpha+" (modèle) · β "+MODEL.beta+" (cotes)."))+'</p></details>'}

/* Partant de races.json → format du modèle (identique à l'archive). */
function toModel(x){return {n:x.n,name:x.name,o:x.odds,or:x.odds>1?x.odds:x.oddsRef,ref:x.oddsRef,m:x.music,nc:x.nc,nv:x.nv,npl:x.npl,g:x.g,gy:x.gy,gp:x.gp,a:x.age,s:x.sex,j:x.jockey,t:x.trainer,df:x.df,hd:x.hd,c:x.c,av:x.av}}
function currentRace(){
try{const u=RU[+$("rnsel").value],c=u&&u.courses[+$("rcsel").value];return c?{u,c}:null}catch(e){return null}}

function render(){
const out=$("bk-out"),st=$("bk-status");if(!out)return;
if(!MODEL){st.textContent=MODEL_ERR||L("Loading the Benter model…","Chargement du modèle Benter…");return}
const cur=currentRace();
if(!cur){out.innerHTML="";st.textContent=L("Load the races above and pick a race: the Benter table appears automatically.","Chargez les courses ci-dessus et choisissez une course : le tableau Benter s’affiche automatiquement.");return}
const {u,c}=cur,rs=c.runners.filter(x=>!x.np).map(toModel);
if(rs.length<2){out.innerHTML="";st.textContent=L("Not enough runners.","Pas assez de partants.");return}
const mode=$("bk-mode").value,frac=+$("bk-frac").value,bank=Math.max(1,+$("bk-bank").value||100),edge=+$("bk-edge").value;
const rows=B.predictRace(rs,c,MODEL,{lambda:mode==="lambda"?+$("bk-lambda").value:undefined,lang:FR()?"fr":"en"});
const k=B.kelly(rows,frac,0.25,edge);
rows.forEach((r,i)=>{r.stake=k[i]*bank});
const order=rows.slice().sort((a,b)=>b.p-a.p);
const ticket=order.slice(0,5).map(r=>r.n);
const noOdds=rows.every(r=>!r.odds);
LAST={d:keys().d,r:u.num,c:c.n,ticket,runners:rs.length,quinte:!!c.quinte};
const total=rows.reduce((a,r)=>a+r.stake,0);
const npl=c.runners.filter(x=>x.np);
st.textContent="R"+u.num+"C"+c.n+" · "+c.name+" · "+rs.length+L(" runners"," partants")+(npl.length?L(" · non-runners removed: no. "," · non-partants retirés : n° ")+npl.map(x=>x.n).join(", "):"")+(noOdds?L(" · no odds yet: model only"," · pas encore de cotes : modèle seul"):"");
out.innerHTML=
'<div class="card top"><div class="vals">'+E(L("Benter order","Ordre Benter")+(c.quinte?" · Quinté+":""))+'</div><div class="ticket">'+ticket.join(" – ")+'</div>'+
'<div class="why"><span class="bp-sign">$</span>'+E(L("Best bet (favourite for the model): ","Meilleur pari (favori du modèle) : ")+"n° "+order[0].n+" "+order[0].name+" · "+pct(order[0].p)+(order[0].odds?L(" · fair odds "," · cote juste ")+order[0].fair.toFixed(1)+L(" vs "," contre ")+order[0].odds:""))+'</div>'+
'<div class="why">'+E(total>0?L("Kelly stakes: ","Mises Kelly : ")+total.toFixed(2)+" € "+L("in total ("+pct(total/bank)+" of the bankroll).","au total ("+pct(total/bank)+" de la bankroll)."):L("Kelly: no bet. No runner’s estimated probability beats its odds by the minimum edge.","Kelly : aucun pari. Aucune probabilité estimée ne dépasse la cote avec l’avantage minimum."))+'</div>'+
'<button class="ghost" id="bk-save" type="button">'+E(L("Save the Benter order to the log","Enregistrer l’ordre Benter dans le journal"))+'</button></div>'+
'<div class="bk-table-wrap"><table class="calib bk-table"><thead><tr><th>'+E(L("No.","N°"))+'</th><th>'+E(L("Horse","Cheval"))+'</th><th>'+E(L("Odds","Cote"))+'</th><th>'+E(L("Market","Marché"))+'</th><th>'+E(L("Model","Modèle"))+'</th><th>Benter</th><th>'+E(L("Fair","Juste"))+'</th><th>'+E(L("Edge","Avantage"))+'</th><th>Kelly</th></tr></thead><tbody>'+
order.map((r,ri)=>'<tr'+(r.stake>0?' class="bk-bet"':"")+'><td>'+r.n+'</td><td style="text-align:left">'+(ri===0?'<span class="bp-sign" title="'+E(L("Best bet","Meilleur pari"))+'">$</span>':"")+E(r.name)+(ri===0&&r.edge!=null&&r.edge>0.05?'<span class="bp-star">*</span>':"")+'<div class="why">'+E(r.reasons.map(x=>(x.v>=0?"+":"−")+" "+x.label).join(" · "))+'</div></td><td>'+(r.odds?r.odds.toFixed(1):"—")+'</td><td>'+(r.market!=null?pct(r.market):"—")+'</td><td>'+pct(r.fundamental)+'</td><td><b>'+pct(r.p)+'</b></td><td>'+r.fair.toFixed(1)+'</td><td class="'+(r.edge>0?"hit":r.edge!=null?"miss":"")+'">'+(r.edge!=null?(r.edge>=0?"+":"")+pct(r.edge,0):"—")+'</td><td>'+(r.stake>0?r.stake.toFixed(2)+" €":"—")+'</td></tr>').join("")+
'</tbody></table></div>'+
(window.NumberReaderBest&&window.NumberReaderBest.equationMarkup?window.NumberReaderBest.equationMarkup(c,keys().d,MODEL,rows):"")+
'<p class="why">'+E(L("Fair odds = 1 ÷ Benter probability. Edge = probability × odds − 1. The odds move until the start, and PMU pays the final odds: refresh close to the race.","Cote juste = 1 ÷ probabilité Benter. Avantage = probabilité × cote − 1. Les cotes bougent jusqu’au départ et le PMU paie la cote finale : actualisez près de la course."))+'</p>';
$("bk-save").onclick=saveLog}

function saveLog(){
const b=$("bk-save");if(!LAST)return;
try{LOG.unshift({id:Date.now(),mode:"h",date:LAST.d,cipher:"benter",ticket:LAST.ticket,runners:LAST.runners,arrival:[],race:{d:LAST.d,r:LAST.r,c:LAST.c}});persist();renderLog()}
catch(e){b.textContent=L("Could not save to the log.","Impossible d’enregistrer dans le journal.");return}
b.textContent=L("Saved. The arrival is filled in automatically from the Log tab (“Check results automatically”).","Enregistré. L’arrivée se remplit automatiquement depuis le Journal (« Vérifier les résultats automatiquement »).");b.disabled=true}

/* Arrivées automatiques : pour les tickets Benter et numérologiques enregistrés avec leur course. */
async function fillArrivals(){
let entries=[];try{entries=LOG.filter(e=>e.mode==="h"&&e.race&&!(e.arrival&&e.arrival.length))}catch(e){return 0}
if(!entries.length)return 0;
const months=[...new Set(entries.map(e=>e.race.d.slice(0,7)))],races=[];
for(const m of months){try{const r=await fetch("races-history/"+m+".json",{cache:"no-store"});if(r.ok)races.push(...((await r.json()).races||[]))}catch(e){}}
let n=0;
entries.forEach(e=>{const r=races.find(x=>x.d===e.race.d&&x.r===e.race.r&&x.c===e.race.c);if(r&&r.arr.length){e.arrival=r.arr.flat().slice(0,5);n++}});
if(n){persist();renderLog()}
return n}
window.NumberReaderFillArrivals=fillArrivals;
const ck=$("ckres");
if(ck)ck.addEventListener("click",()=>setTimeout(async()=>{const n=await fillArrivals();if(n){const s=$("ckst");if(s)s.textContent+=" "+n+L(" horse arrival(s) added."," arrivée(s) de course ajoutée(s).")}},50));

/* Déclencheurs : la table se recalcule à chaque changement de réunion ou de course. */
let pending=0;
const schedule=()=>{clearTimeout(pending);pending=setTimeout(render,30)};
["rnsel","rcsel"].forEach(id=>{const el=$(id);if(el)el.addEventListener("change",schedule)});
if(typeof window.pickC3==="function"){const orig=window.pickC3;window.pickC3=function(){const r=orig.apply(this,arguments);schedule();return r}}
const th=$("t-h");
if(th)th.addEventListener("click",()=>{try{if(!RU.length)$("ldh").click()}catch(e){}schedule()});
["lang-en","lang-fr"].forEach(id=>{const b=$(id);if(b)b.addEventListener("click",()=>{shell();schedule()})});
$("date").addEventListener("change",()=>{try{RU=[]}catch(e){}if(!$("p-h").classList.contains("hide"))$("ldh").click();schedule()});

shell();
fetch("benter-model.json",{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()})
.then(m=>{MODEL=m;paintMetrics();schedule()})
.catch(()=>{MODEL_ERR=L("The Benter model (benter-model.json) is not available yet.","Le modèle Benter (benter-model.json) n’est pas encore disponible.");paintMetrics();schedule()});
})();
