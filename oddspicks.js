/* charge aussi la Rivalité automatique (oddspicks.js est déjà chargé par votre page, donc rien d'autre à modifier) */
(function(){["rivalry-auto.js?v=3"].forEach(function(f){var b=f.split("?")[0];if(document.querySelector('script[src^="'+b+'"]'))return;var s=document.createElement("script");s.src=f;document.body.appendChild(s)})})();
/* oddspicks.js v2 : onglet "Odds picks" (calcul mis en cache, par étapes, affichage progressif) */
(function(){
const $=id=>document.getElementById(id);
if(!$("t-o")||!$("p-o")||!window.NumberReaderAnalysis)return;
if($("t-p"))return;
const FR=()=>document.documentElement.lang==="fr";
const L=(en,fr)=>FR()?fr:en;
const btn=document.createElement("button");
btn.setAttribute("role","tab");btn.id="t-p";btn.setAttribute("aria-controls","p-p");btn.setAttribute("aria-selected","false");btn.tabIndex=-1;
btn.textContent=L("Odds picks","Picks cotes");
$("t-o").after(btn);
const sec=document.createElement("section");sec.id="p-p";sec.className="hide";sec.setAttribute("role","tabpanel");
sec.innerHTML=`<h2>Odds picks</h2>
<p class="note">Each bookmaker\u2019s odds are converted to probabilities with its margin removed, then averaged across bookmakers. Two small, capped adjustments can be added: the odds trend (up to \u00b12 points) and the numerology of the quotes (up to \u00b11 point; it has not been shown to predict anything). The market figure stays visible so you can see what each adjustment changes. Not a certainty, not betting advice.</p>
<label for="op-sport">Sport</label><select id="op-sport"><option value="">All sports</option></select>
<label for="op-min">Minimum confidence</label>
<select id="op-min"><option value="0">All picks</option><option value="50">50% and above</option><option value="60">60% and above</option><option value="65">65% and above</option><option value="70">70% and above</option></select>
<label class="inline-field"><input type="checkbox" id="op-trend" checked> Apply the odds trend</label>
<label class="inline-field"><input type="checkbox" id="op-num" checked> Apply the numerology of the quotes</label>
<p id="op-status" class="note" aria-live="polite"></p>
<div id="op-out" aria-live="polite"></div>
<button class="ghost" id="op-more" type="button" hidden></button>
<button class="ghost" id="op-save" type="button">Save these picks to the log</button>`;
$("p-o").after(sec);
const _tab=window.tab;
window.tab=function(w){_tab(w);sec.classList.toggle("hide",w!=="p");btn.setAttribute("aria-selected",w==="p");btn.tabIndex=w==="p"?0:-1;if(w==="p")render()};
btn.onclick=()=>window.tab("p");
let PICKS=[],ALL=[],CACHE=null,SHOW=40,BUSY=false;
const tick=()=>new Promise(r=>setTimeout(r,0));
const split=e=>{const p=String(e).split(/\s+(?:vs?\.?|-|–|—|@)\s+/i);return p.length>=2?[p[0].trim(),p[1].replace(/\s*[\(\[].*$/,"").replace(/\s*\d{4}-\d{2}-\d{2}.*$/,"").trim()]:null};
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const rootOf=d=>{let n=[...String(d)].reduce((t,c)=>t+(+c||0),0);while(n>9)n=[...String(n)].reduce((t,c)=>t+ +c,0);return n};
const sig=()=>oddsRecords.length+"|"+($("op-trend").checked?1:0)+($("op-num").checked?1:0)+"|"+keys().d;
async function build(){
const A=window.NumberReaderAnalysis,K=keys(),today=K.d,useT=$("op-trend").checked,useN=$("op-num").checked;
const nm=x=>String(x).toLowerCase();
// index des cotes par match : une seule passe, pour que la numérologie ne relise pas tout l'historique
const idx=new Map();
if(useN)oddsRecords.forEach(r=>{const k=A.normalizeText(r.event);(idx.get(k)||idx.set(k,[]).get(k)).push(r)});
const groups=new Map();
A.aggregateOddsTrends(oddsRecords).forEach(t=>{
if(!(t.currentAverage>1))return;
const dm=String(t.event).match(/\d{4}-\d{2}-\d{2}/);if(dm&&dm[0]<today)return;
const k=[t.sport,t.event,t.market].join("|");
(groups.get(k)||groups.set(k,[]).get(k)).push(t)});
const out=[];let n=0;
for(const g of groups.values()){
if(++n%15===0)await tick();
if(g.length<2)continue;
const by=g.map(t=>new Map((t.sources||[]).map(s=>[nm(s.source),s.latestOdds])));
const common=[...by[0].keys()].filter(k=>by.every(m=>m.get(k)>1));
let base,nb,spread;
if(common.length){
const per=common.map(k=>{const inv=by.map(m=>1/m.get(k)),sm=inv.reduce((a,b)=>a+b,0);return {p:inv.map(x=>x/sm)}});
base=g.map((_,j)=>per.reduce((a,x)=>a+x.p[j],0)/per.length);nb=common.length;
spread=j=>(Math.max(...per.map(x=>x.p[j]))-Math.min(...per.map(x=>x.p[j])))*100;
}else{
const inv=g.map(t=>1/t.currentAverage),sm=inv.reduce((a,b)=>a+b,0);base=inv.map(x=>x/sm);nb=Math.min(...g.map(x=>x.sourceCount||1));spread=()=>0}
const tr=g.map(t=>useT&&Number.isFinite(t.movementPct)?clamp(-0.3*t.movementPct,-2,2):0);
// numérologie seulement pour les 2 issues en tête (le reste ne change pas le pick)
const pre=g.map((_,j)=>base[j]*100+tr[j]),top=pre.map((p,j)=>[p,j]).sort((a,b)=>b[0]-a[0]).slice(0,2).map(x=>x[1]);
const nu=g.map((t,j)=>{if(!useN||!top.includes(j))return {h:0,n:0,adj:0};
let h=0,c=0;
try{const sub=idx.get(A.normalizeText(t.event))||[],last=new Map();
A.oddsSnapshotsForTrend(sub,t).forEach(s=>{const k=nm(s.source),p=last.get(k);if(!p||s.timestamp>p.timestamp)last.set(k,s)});
last.forEach(s=>{c++;if(K.set.has(rootOf(s.digits)))h++})}catch(e){}
return {h,n:c,adj:c?clamp(h/c-K.set.size/9,-1,1):0}});
const raw=g.map((_,j)=>Math.max(0.1,pre[j]+nu[j].adj)),tot=raw.reduce((a,b)=>a+b,0),fin=raw.map(x=>x/tot*100);
let i=0;fin.forEach((p,j)=>{if(p>fin[i])i=j});
const t=g[i],mv=!Number.isFinite(t.movementPct)?"":(t.trend==="falling"?L("odds shortening ","cote en baisse "):t.trend==="rising"?L("odds lengthening ","cote en hausse "):L("odds stable ","cote stable "))+(t.trend==="stable"?"":Math.abs(t.movementPct).toFixed(1)+"%");
const sg=v=>(v>=0?"+":"")+v.toFixed(1);
out.push({sport:t.sport,event:t.event,sel:t.selection,p:Math.round(fin[i]),odds:t.currentAverage,mv,
detail:L("Market ","Marché ")+(base[i]*100).toFixed(1)+"% ("+nb+L(" bookmakers, margin removed)"," bookmakers, marge retirée)")+" · "+L("trend ","tendance ")+sg(tr[i])+" · "+L("numerology ","numérologie ")+sg(nu[i].adj)+(nu[i].n?" ("+nu[i].h+"/"+nu[i].n+L(" quotes on a date key)"," cotes sur une clé de date)"):"")+(nb>1?" · "+L("bookmakers differ by ","écart entre bookmakers ")+spread(i).toFixed(1)+L(" pts"," pts"):""),
all:g.map((x,j)=>x.selection+" "+Math.round(fin[j])+"%").join(" · ")})}
return out.sort((a,b)=>b.p-a.p)}
async function compute(){
const s=sig();if(CACHE&&CACHE.s===s)return CACHE.v;
const v=await build();CACHE={s,v};return v}
async function render(){
if(BUSY)return;BUSY=true;
const st=$("op-status"),box=$("op-out");
st.textContent=L("Calculating picks…","Calcul des picks…");
try{ALL=await compute()}catch(e){st.textContent=L("Could not read the odds data: ","Impossible de lire les cotes : ")+(e.message||"");box.innerHTML="";PICKS=[];BUSY=false;return}
const sp=$("op-sport"),cur=sp.value,sports=[...new Set(ALL.map(x=>x.sport))].sort();
sp.innerHTML='<option value="">'+L("All sports","Tous les sports")+'</option>'+sports.map(s=>'<option value="'+esc(s)+'">'+esc(s)+'</option>').join("");
if(sports.includes(cur))sp.value=cur;
const min=+$("op-min").value;
PICKS=ALL.filter(x=>(!sp.value||x.sport===sp.value)&&x.p>=min);
BUSY=false;
if(!ALL.length){box.innerHTML="";$("op-more").hidden=true;st.textContent=L("No usable odds yet. The published feed or a CSV import (Odds trends tab) must contain at least two outcomes per event.","Aucune cote exploitable. Le flux publié ou un import CSV (onglet Tendances des cotes) doit contenir au moins deux issues par match.");return}
paint(true)}
function paint(reset){
if(reset)SHOW=40;
const box=$("op-out"),st=$("op-status"),vis=PICKS.slice(0,SHOW);
st.textContent=vis.length+L(" of "," sur ")+PICKS.length+L(" picks shown ("+ALL.length+" events). Sorted by market confidence."," picks affichés ("+ALL.length+" matchs). Triés par confiance du marché.");
box.innerHTML=vis.map(x=>'<div class="card'+(x.p>=65?" top":"")+'"><div class="row"><span class="teams">'+esc(x.event)+'</span><span class="vals">'+esc(x.sport)+'</span></div>'+
'<div class="call"><span>'+esc(x.sel)+' · '+x.p+'%</span></div>'+
'<div class="why">'+esc(x.detail)+'</div><div class="why">'+L("Average odds ","Cote moyenne ")+x.odds.toFixed(2)+(x.mv?' · '+esc(x.mv):'')+'</div>'+
'<div class="why">'+esc(x.all)+'</div></div>').join("");
const more=$("op-more");more.hidden=PICKS.length<=SHOW;more.textContent=L("Show more","Afficher plus")+" ("+(PICKS.length-SHOW)+")"}
$("op-more").onclick=()=>{SHOW+=40;paint(false)};
$("op-sport").onchange=render;$("op-min").onchange=render;$("op-trend").onchange=render;$("op-num").onchange=render;
$("op-save").onclick=()=>{
const b=$("op-save"),items=[];
PICKS.forEach(x=>{const t=split(x.event);if(!t)return;
const call=same(x.sel,t[0])?"H":same(x.sel,t[1])?"A":/draw|nul|x$/i.test(x.sel)?"D":"";
if(call)items.push({m:t[0]+" v "+t[1],call,h:t[0],a:t[1],res:""})});
if(!items.length){b.textContent=L("No pick can be saved (teams not readable).","Aucun pick à sauvegarder (équipes illisibles).");return}
LOG.unshift({id:Date.now(),mode:"f",sport:"Odds picks",twoWay:false,date:keys().d,cipher:"odds",items});
persist();renderLog();b.textContent=items.length+L(" picks saved. Results are added from the Log tab."," picks sauvegardés. Les résultats se complètent dans le Journal.");b.disabled=true};
// précalcul en arrière-plan quelques secondes après le chargement : l'onglet s'ouvre alors tout de suite
setTimeout(()=>{compute().catch(()=>{})},6000);
})();
