/* oddspicks.js v3 : onglet « Odds picks ».
   Probabilités du marché sans marge (méthode power, médiane entre bookmakers, voir picks-math.js),
   cote juste, meilleure cote disponible et bilan de précision mesuré sur les matchs terminés. */
(function(){
if(typeof document==="undefined")return;
const $=id=>document.getElementById(id);
if(!$("t-o")||!$("p-o")||!window.NumberReaderAnalysis||!window.NumberReaderPicks)return;
if($("t-p"))return;
const P=window.NumberReaderPicks;
const FR=()=>document.documentElement.lang==="fr";
const L=(en,fr)=>FR()?fr:en;
const T=(en,fr)=>'<span data-en="'+esc(en)+'" data-fr="'+esc(fr)+'">'+esc(L(en,fr))+'</span>';
const btn=document.createElement("button");
btn.setAttribute("role","tab");btn.id="t-p";btn.setAttribute("aria-controls","p-p");btn.setAttribute("aria-selected","false");btn.tabIndex=-1;
btn.innerHTML=T("Odds picks","Picks cotes");
$("t-o").after(btn);
const sec=document.createElement("section");sec.id="p-p";sec.className="hide";sec.setAttribute("role","tabpanel");sec.setAttribute("aria-labelledby","t-p");
sec.innerHTML=`<h2>${T("Odds picks","Picks cotes")}</h2>
<p class="note">${T("Each bookmaker’s latest complete quote has its margin removed with the power method (more accurate than simple normalisation on favourites and outsiders). The median across bookmakers gives the consensus probability; quotes more than 24 h older than the newest are ignored. The fair odds are 1 ÷ probability. Not a certainty, not betting advice.","Pour chaque bookmaker, la dernière cote complète est débarrassée de sa marge par la méthode power (plus juste que la simple normalisation sur les favoris et outsiders). La médiane entre bookmakers donne la probabilité de consensus ; les cotes ayant plus de 24 h de retard sur la plus récente sont ignorées. La cote juste vaut 1 ÷ probabilité. Ce n’est ni une certitude ni un conseil de pari.")}</p>
<div class="card" id="op-track" aria-live="polite"></div>
<div class="analysis-grid">
<div><label for="op-sport">${T("Sport","Sport")}</label><select id="op-sport"><option value="">${esc(L("All sports","Tous les sports"))}</option></select></div>
<div><label for="op-min">${T("Minimum confidence","Confiance minimale")}</label>
<select id="op-min"><option value="0">${esc(L("All picks","Tous les picks"))}</option><option value="50">50%+</option><option value="60">60%+</option><option value="65">65%+</option><option value="70">70%+</option></select></div>
</div>
<details class="op-adv"><summary>${T("Optional adjustments (off by default: they make the picks less precise)","Ajustements facultatifs (désactivés par défaut : ils rendent les picks moins précis)")}</summary>
<label class="inline-field"><input type="checkbox" id="op-trend"> ${T("Apply the odds trend (up to ±2 points; the latest odds already include it)","Appliquer la tendance des cotes (jusqu’à ±2 points ; les dernières cotes l’intègrent déjà)")}</label>
<label class="inline-field"><input type="checkbox" id="op-num"> ${T("Apply the numerology of the quotes (up to ±1 point; no proven effect)","Appliquer la numérologie des cotes (jusqu’à ±1 point ; aucun effet démontré)")}</label>
</details>
<p id="op-status" class="note" aria-live="polite"></p>
<div id="op-out" aria-live="polite"></div>
<button class="ghost" id="op-more" type="button" hidden></button>
<button class="ghost" id="op-save" type="button">${T("Save these picks to the log","Enregistrer ces picks dans le journal")}</button>`;
$("p-o").after(sec);
const relabel=()=>document.querySelectorAll("#p-p [data-en],#t-p [data-en]").forEach(n=>{n.textContent=n.getAttribute(FR()?"data-fr":"data-en")});
const _tab=window.tab;
window.tab=function(w){_tab(w);sec.classList.toggle("hide",w!=="p");btn.setAttribute("aria-selected",w==="p");btn.tabIndex=w==="p"?0:-1;if(w==="p")render()};
btn.onclick=()=>window.tab("p");
let PICKS=[],ALL=[],CACHE=null,SHOW=40,BUSY=false,TRACK=null;
const tick=()=>new Promise(r=>setTimeout(r,0));
const split=e=>{const p=P.parseEvent(e);return p.home&&p.away?[p.home,p.away]:null};
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const rootOf=d=>{let n=[...String(d)].reduce((t,c)=>t+(+c||0),0);while(n>9)n=[...String(n)].reduce((t,c)=>t+ +c,0);return n};
const pct=(x,d=0)=>(x*100).toFixed(d)+"%";
const bookName=s=>String(s||"").replace(/^The Odds API · /,"");
const sig=()=>oddsRecords.length+"|"+($("op-trend").checked?1:0)+($("op-num").checked?1:0)+"|"+keys().d;

async function build(){
const A=window.NumberReaderAnalysis,K=keys(),today=K.d,useT=$("op-trend").checked,useN=$("op-num").checked;
const cons=P.consensusFromRecords(oddsRecords).filter(c=>!c.date||c.date>=today);
const trend=new Map();
if(useT){try{A.aggregateOddsTrends(oddsRecords).forEach(t=>trend.set([t.sport,t.event,t.market,t.selection].join("|"),t))}catch(e){}}
const quotes=new Map();
if(useN)oddsRecords.forEach(r=>{const k=[r.sport,r.event,r.market,r.selection].join("|");(quotes.get(k)||quotes.set(k,[]).get(k)).push(r)});
const out=[];let n=0;
for(const c of cons){
if(++n%25===0)await tick();
const base=c.probs.map(p=>p*100);
const tr=c.selections.map(s=>{const t=trend.get([c.sport,c.event,c.market,s].join("|"));return t&&Number.isFinite(t.movementPct)?clamp(-0.3*t.movementPct,-2,2):0});
const nu=c.selections.map(s=>{if(!useN)return {h:0,n:0,adj:0};
const last=new Map();(quotes.get([c.sport,c.event,c.market,s].join("|"))||[]).forEach(r=>{const p=last.get(r.source);if(!p||r.timestamp>p.timestamp)last.set(r.source,r)});
let h=0;last.forEach(r=>{if(K.set.has(rootOf(String(r.rawOdds||r.decimalOdds).replace(/\D/g,""))))h++});
return {h,n:last.size,adj:last.size?clamp(h/last.size-K.set.size/9,-1,1):0}});
const raw=base.map((b,j)=>Math.max(0.1,b+tr[j]+nu[j].adj)),tot=raw.reduce((a,b)=>a+b,0),fin=raw.map(x=>x/tot*100);
const i=P.argmax(fin),p=fin[i]/100,best=c.best[i],fair=1/p,edge=best.odds*p-1;
const t=trend.get([c.sport,c.event,c.market,c.selections[i]].join("|"));
const mv=!t||!Number.isFinite(t.movementPct)?"":(t.trend==="falling"?L("odds shortening ","cote en baisse "):t.trend==="rising"?L("odds lengthening ","cote en hausse "):L("odds stable","cote stable"))+(t.trend==="stable"?"":Math.abs(t.movementPct).toFixed(1)+"%");
const sg=v=>(v>=0?"+":"")+v.toFixed(1);
const adj=(useT?" · "+L("trend ","tendance ")+sg(tr[i]):"")+(useN?" · "+L("numerology ","numérologie ")+sg(nu[i].adj):"");
out.push({sport:c.sport,event:c.event,market:c.market,date:c.date,sel:c.selections[i],p:fin[i],fair,best,edge,mv,
spread:c.spread[i]*100,books:c.books,
detail:L("Market ","Marché ")+base[i].toFixed(1)+"% ("+c.books+L(c.books>1?" bookmakers":" bookmaker",c.books>1?" bookmakers":" bookmaker")+(c.books>1?", "+L("spread ","écart ")+(c.spread[i]*100).toFixed(1)+" pts":"")+")"+adj,
all:c.selections.map((s,j)=>s+" "+fin[j].toFixed(0)+"%").join(" · ")})}
return out.sort((a,b)=>b.p-a.p)}
async function compute(){
const s=sig();if(CACHE&&CACHE.s===s)return CACHE.v;
const v=await build();CACHE={s,v};return v}

/* ===== Bilan de précision : probabilités de clôture (closing.json + relevés chargés) contre résultats réels ===== */
async function loadTrack(){
const today=keys().d,entries=new Map();
try{const r=await fetch("closing.json",{cache:"no-store"});if(r.ok)((await r.json()).events||[]).forEach(e=>entries.set([e.sport,e.event,e.market].join("|"),e))}catch(e){}
P.consensusFromRecords(oddsRecords).forEach(c=>{const k=[c.sport,c.event,c.market].join("|");const o=entries.get(k);if(!o||(c.updated||"")>(o.updated||""))entries.set(k,c)});
const past=[...entries.values()].filter(e=>e.date&&e.date<=today);
if(!past.length)return {n:0,checked:0,rows:[]};
let ms=[];
try{ms=ms.concat((await loadLocalFixtureSources()).matches||[])}catch(e){}
try{ms=ms.concat((await loadHist()).map(r=>({date:r[0],h:r[2],a:r[3],hs:r[4],as:r[5],st:"post"})))}catch(e){}
const rows=past.map(e=>({e,winner:P.resultIndex(e,ms)})).filter(x=>x.winner>=0);
const tr=P.trackRecord(rows.map(x=>({probs:x.e.probs,winner:x.winner})));
tr.checked=past.length;
tr.rows=rows.sort((a,b)=>b.e.date.localeCompare(a.e.date));
return tr}
function paintTrack(){
const box=$("op-track"),t=TRACK;
if(!t){box.innerHTML='<h3>'+esc(L("Track record","Bilan de précision"))+'</h3><p class="why">'+esc(L("Checking finished matches…","Vérification des matchs terminés…"))+'</p>';return}
if(!t.n){box.innerHTML='<h3>'+esc(L("Track record","Bilan de précision"))+'</h3><p class="why">'+esc(L("No finished match with recorded odds and a known final score yet. The record fills in automatically every day.","Aucun match terminé avec cotes enregistrées et score final connu pour l’instant. Le bilan se remplit automatiquement chaque jour."))+'</p>';return}
const kpi=(v,l)=>'<div class="kpi"><b>'+v+'</b><span>'+esc(l)+'</span></div>';
const ciTxt=(hits,n)=>{const w=P.wilson(hits,n);return w?"["+pct(w.lo)+"–"+pct(w.hi)+"]":"—";};
let h='<h3>'+esc(L("Track record of the consensus pick","Bilan de précision du pick consensus"))+'</h3>';
const wAll=P.wilson(t.hits,t.n),ciAll=wAll?pct(wAll.lo)+"–"+pct(wAll.hi):"";
h+='<div class="kpis">'+kpi(t.hits+"/"+t.n,L("winners found","vainqueurs trouvés"))+kpi(pct(t.hitRate)+(ciAll?' <span class="ci">'+ciAll+'</span>':""),L("hit rate (95% CI)","taux de réussite (IC 95 %)"))+kpi(pct(t.avgConfidence),L("average confidence","confiance moyenne"))+kpi(t.brier.toFixed(3),L("Brier score","score de Brier"))+'</div>';
h+='<p class="why">'+esc(L("Brier score: 0 = perfect, "+t.baselineBrier.toFixed(3)+" = blind guess. A hit rate close to the average confidence means the percentages are well calibrated. The 95% confidence interval (Wilson) is the range the true rate is likely in given the sample size: it is wide while few matches are checked and narrows as the record grows.","Score de Brier : 0 = parfait, "+t.baselineBrier.toFixed(3).replace(".",",")+" = au hasard. Un taux de réussite proche de la confiance moyenne signifie que les pourcentages sont bien calibrés. L’intervalle de confiance à 95 % (Wilson) est la plage où se trouve probablement le vrai taux compte tenu de la taille de l’échantillon : il est large tant que peu de matchs sont vérifiés et se resserre à mesure que le bilan grandit."))+'</p>';
if(t.buckets.length)h+='<table class="calib"><thead><tr><th>'+esc(L("Confidence","Confiance"))+'</th><th>'+esc(L("Matches","Matchs"))+'</th><th>'+esc(L("Won","Gagnés"))+'</th><th>'+esc(L("95% CI","IC 95 %"))+'</th><th>'+esc(L("Expected","Attendu"))+'</th></tr></thead><tbody>'+
t.buckets.map(b=>'<tr><td>'+esc(b.label)+'</td><td>'+b.n+'</td><td>'+pct(b.hits/b.n)+'</td><td class="ci">'+ciTxt(b.hits,b.n)+'</td><td>'+pct(b.expected)+'</td></tr>').join("")+'</tbody></table>';
if(t.n<30)h+='<p class="why">'+esc(L("Small sample ("+t.n+" matches): wait for at least 30 before drawing conclusions.","Petit échantillon ("+t.n+" matchs) : attendez au moins 30 matchs avant de conclure."))+'</p>';
h+='<details><summary>'+esc(L("Latest checked matches","Derniers matchs vérifiés"))+'</summary><ul class="track-list">'+t.rows.slice(0,15).map(x=>{const i=P.argmax(x.e.probs),ok=i===x.winner;
return '<li><span class="'+(ok?"hit":"miss")+'">'+(ok?"✓":"✗")+'</span> '+esc(x.e.date+" · "+P.parseEvent(x.e.event).home+" v "+P.parseEvent(x.e.event).away)+' — '+esc(L("pick ","pick "))+esc(x.e.selections[i])+" "+pct(x.e.probs[i])+' · '+esc(L("result ","résultat "))+esc(x.e.selections[x.winner])+'</li>'}).join("")+'</ul></details>';
box.innerHTML=h}

async function render(){
if(BUSY)return;BUSY=true;
const st=$("op-status"),box=$("op-out");
st.textContent=L("Calculating picks…","Calcul des picks…");
paintTrack();
if(!TRACK)loadTrack().then(t=>{TRACK=t;paintTrack()}).catch(()=>{TRACK={n:0,rows:[]};paintTrack()});
try{ALL=await compute()}catch(e){st.textContent=L("Could not read the odds data: ","Impossible de lire les cotes : ")+(e.message||"");box.innerHTML="";PICKS=[];BUSY=false;return}
const sp=$("op-sport"),cur=sp.value,sports=[...new Set(ALL.map(x=>x.sport))].sort();
sp.innerHTML='<option value="">'+esc(L("All sports","Tous les sports"))+'</option>'+sports.map(s=>'<option value="'+esc(s)+'">'+esc(s)+'</option>').join("");
if(sports.includes(cur))sp.value=cur;
const min=+$("op-min").value;
PICKS=ALL.filter(x=>(!sp.value||x.sport===sp.value)&&x.p>=min);
BUSY=false;
if(!ALL.length){box.innerHTML="";$("op-more").hidden=true;st.textContent=L("No upcoming event with usable odds. The published feed or a CSV import (Odds trends tab) must contain at least two outcomes per event.","Aucun match à venir avec des cotes exploitables. Le flux publié ou un import CSV (onglet Tendances des cotes) doit contenir au moins deux issues par match.");return}
paint(true)}
function paint(reset){
if(reset)SHOW=40;
const box=$("op-out"),st=$("op-status"),vis=PICKS.slice(0,SHOW);
st.textContent=vis.length+L(" of "," sur ")+PICKS.length+L(" picks shown ("+ALL.length+" upcoming events), sorted by confidence."," picks affichés ("+ALL.length+" matchs à venir), triés par confiance.");
box.innerHTML=vis.map(x=>{const value=x.edge>0.005;
return '<div class="card pick'+(x.p>=65?" top":"")+'"><div class="row"><span class="teams">'+esc(P.parseEvent(x.event).home&&P.parseEvent(x.event).away?P.parseEvent(x.event).home+" v "+P.parseEvent(x.event).away:x.event)+'</span><span class="vals">'+esc((x.date?x.date+" · ":"")+(String(x.market).split(" · ")[1]||x.sport))+'</span></div>'+
'<div class="call"><span class="'+(x.p>=65?"conf-hi":x.p>=50?"conf-mid":"conf-lo")+'">'+esc(x.sel)+' · '+x.p.toFixed(1)+'%</span></div>'+
'<div class="meter" role="img" aria-label="'+x.p.toFixed(1)+'%"><i style="width:'+Math.min(100,x.p).toFixed(1)+'%"></i></div>'+
'<div class="pick-odds"><span>'+esc(L("Fair odds","Cote juste"))+' <b>'+x.fair.toFixed(2)+'</b></span><span>'+esc(L("Best price","Meilleure cote"))+' <b>'+x.best.odds.toFixed(2)+'</b> <small>'+esc(bookName(x.best.source))+'</small></span>'+(value?'<span class="hit">'+esc(L("Above fair odds","Au-dessus de la cote juste"))+' +'+(x.edge*100).toFixed(1)+'%</span>':'')+'</div>'+
'<div class="why">'+esc(x.detail)+(x.mv?' · '+esc(x.mv):'')+'</div>'+
'<div class="why">'+esc(x.all)+'</div></div>'}).join("");
const more=$("op-more");more.hidden=PICKS.length<=SHOW;more.textContent=L("Show more","Afficher plus")+" ("+(PICKS.length-SHOW)+")"}
$("op-more").onclick=()=>{SHOW+=40;paint(false)};
$("op-sport").onchange=render;$("op-min").onchange=render;$("op-trend").onchange=render;$("op-num").onchange=render;
["lang-en","lang-fr"].forEach(id=>{const b=$(id);if(b)b.addEventListener("click",()=>{relabel();if(!sec.classList.contains("hide")){paintTrack();if(PICKS.length)paint(false)}})});
$("op-save").onclick=()=>{
const b=$("op-save"),items=[];
PICKS.forEach(x=>{const t=split(x.event);if(!t)return;
const call=P.sameTeam(x.sel,t[0])?"H":P.sameTeam(x.sel,t[1])?"A":/^(draw|x|nul|match nul)$/i.test(x.sel.trim())?"D":"";
if(call)items.push({m:t[0]+" v "+t[1],call,h:t[0],a:t[1],res:"",d:x.date||"",p:Math.round(x.p*10)/1000})});
if(!items.length){b.textContent=L("No pick can be saved (teams not readable).","Aucun pick à sauvegarder (équipes illisibles).");return}
LOG.unshift({id:Date.now(),mode:"f",sport:"Odds picks",twoWay:false,date:keys().d,cipher:"odds",items});
persist();renderLog();b.textContent=items.length+L(" picks saved. Results are added from the Log tab."," picks sauvegardés. Les résultats se complètent dans le Journal.");b.disabled=true};
// précalcul en arrière-plan : l'onglet s'ouvre alors tout de suite
setTimeout(()=>{compute().catch(()=>{})},6000);
})();
