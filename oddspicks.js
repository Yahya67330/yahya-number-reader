/* oddspicks.js : onglet "Odds picks" (picks basés sur les cotes, marge retirée) */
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
<button class="ghost" id="op-save" type="button">Save these picks to the log</button>`;
$("p-o").after(sec);
const _tab=window.tab;
window.tab=function(w){_tab(w);sec.classList.toggle("hide",w!=="p");btn.setAttribute("aria-selected",w==="p");btn.tabIndex=w==="p"?0:-1;if(w==="p")render()};
btn.onclick=()=>window.tab("p");
let PICKS=[];
const split=e=>{const p=String(e).split(/\s+(?:vs?\.?|-|–|—|@)\s+/i);return p.length>=2?[p[0].trim(),p[1].replace(/\s*[\(\[].*$/,"").replace(/\s*\d{4}-\d{2}-\d{2}.*$/,"").trim()]:null};
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const rootOf=d=>{let n=[...String(d)].reduce((t,c)=>t+(+c||0),0);while(n>9)n=[...String(n)].reduce((t,c)=>t+ +c,0);return n};
function build(){
const A=window.NumberReaderAnalysis,K=keys(),today=K.d,groups=new Map(),useT=$("op-trend").checked,useN=$("op-num").checked;
A.aggregateOddsTrends(oddsRecords).forEach(t=>{
if(!(t.currentAverage>1))return;
const dm=String(t.event).match(/\d{4}-\d{2}-\d{2}/);if(dm&&dm[0]<today)return;
const k=[t.sport,t.event,t.market].join("|");
(groups.get(k)||groups.set(k,[]).get(k)).push(t)});
const out=[];
groups.forEach(g=>{
if(g.length<2)return;
// 1) moyenne des probabilités de chaque bookmaker, marge retirée
const nm=x=>String(x).toLowerCase(),by=g.map(t=>new Map((t.sources||[]).map(s=>[nm(s.source),s.latestOdds])));
const common=[...by[0].keys()].filter(k=>by.every(m=>m.get(k)>1));
let base,nb,spread,margin;
if(common.length){
const per=common.map(k=>{const inv=by.map(m=>1/m.get(k)),sm=inv.reduce((a,b)=>a+b,0);return {p:inv.map(x=>x/sm),m:sm-1}});
base=g.map((_,j)=>per.reduce((a,x)=>a+x.p[j],0)/per.length);nb=common.length;margin=per.reduce((a,x)=>a+x.m,0)/per.length*100;
spread=j=>(Math.max(...per.map(x=>x.p[j]))-Math.min(...per.map(x=>x.p[j])))*100;
}else{
const inv=g.map(t=>1/t.currentAverage),sm=inv.reduce((a,b)=>a+b,0);base=inv.map(x=>x/sm);nb=Math.min(...g.map(x=>x.sourceCount||1));margin=(sm-1)*100;spread=()=>0}
// 2) tendance de cote (cote qui baisse = marché qui soutient), plafonnée à ±2 points
const tr=g.map(t=>useT&&Number.isFinite(t.movementPct)?clamp(-0.3*t.movementPct,-2,2):0);
// 3) numérologie des cotes : part des dernières cotes dont la racine est une clé de date, plafonnée à ±1 point
const nu=g.map(t=>{let h=0,n=0;
try{const last=new Map();A.oddsSnapshotsForTrend(oddsRecords,t).forEach(s=>{const k=nm(s.source),p=last.get(k);if(!p||s.timestamp>p.timestamp)last.set(k,s)});
last.forEach(s=>{n++;if(K.set.has(rootOf(s.digits)))h++})}catch(e){}
return {h,n,adj:useN&&n?clamp((h/n-K.set.size/9)*1,-1,1):0}});
const raw=g.map((_,j)=>Math.max(0.1,base[j]*100+tr[j]+nu[j].adj)),tot=raw.reduce((a,b)=>a+b,0),fin=raw.map(x=>x/tot*100);
let i=0;fin.forEach((p,j)=>{if(p>fin[i])i=j});
const t=g[i],mv=!Number.isFinite(t.movementPct)?"":(t.trend==="falling"?L("odds shortening ","cote en baisse "):t.trend==="rising"?L("odds lengthening ","cote en hausse "):L("odds stable ","cote stable "))+(t.trend==="stable"?"":Math.abs(t.movementPct).toFixed(1)+"%");
const sg=v=>(v>=0?"+":"")+v.toFixed(1);
out.push({sport:t.sport,event:t.event,sel:t.selection,p:Math.round(fin[i]),odds:t.currentAverage,margin,src:nb,mv,
detail:L("Market ","Marché ")+(base[i]*100).toFixed(1)+"% ("+nb+L(" bookmakers, margin removed)"," bookmakers, marge retirée)")+" · "+L("trend ","tendance ")+sg(tr[i])+" · "+L("numerology ","numérologie ")+sg(nu[i].adj)+(nu[i].n?" ("+nu[i].h+"/"+nu[i].n+L(" quotes on a date key)"," cotes sur une clé de date)"):"")+(nb>1?" · "+L("bookmakers differ by ","écart entre bookmakers ")+spread(i).toFixed(1)+L(" pts"," pts"):""),
all:g.map((x,j)=>x.selection+" "+Math.round(fin[j])+"%").join(" · ")})});
return out.sort((a,b)=>b.p-a.p)}
function render(){
const st=$("op-status"),box=$("op-out");
let all=[];try{all=build()}catch(e){st.textContent=L("Could not read the odds data: ","Impossible de lire les cotes : ")+(e.message||"");box.innerHTML="";PICKS=[];return}
const sp=$("op-sport"),cur=sp.value,sports=[...new Set(all.map(x=>x.sport))].sort();
sp.innerHTML='<option value="">'+L("All sports","Tous les sports")+'</option>'+sports.map(s=>'<option value="'+esc(s)+'">'+esc(s)+'</option>').join("");
if(sports.includes(cur))sp.value=cur;
const min=+$("op-min").value;
PICKS=all.filter(x=>(!sp.value||x.sport===sp.value)&&x.p>=min);
if(!all.length){box.innerHTML="";st.textContent=L("No usable odds yet. The published feed or a CSV import (Odds trends tab) must contain at least two outcomes per event.","Aucune cote exploitable. Le flux publié ou un import CSV (onglet Tendances des cotes) doit contenir au moins deux issues par match.");return}
st.textContent=PICKS.length+L(" picks shown out of "," picks affichés sur ")+all.length+L(". Sorted by market confidence."," . Triés par confiance du marché.");
box.innerHTML=PICKS.map(x=>'<div class="card'+(x.p>=65?" top":"")+'"><div class="row"><span class="teams">'+esc(x.event)+'</span><span class="vals">'+esc(x.sport)+'</span></div>'+
'<div class="call"><span>'+esc(x.sel)+' · '+x.p+'%</span></div>'+
'<div class="why">'+esc(x.detail)+'</div><div class="why">'+L("Average odds ","Cote moyenne ")+x.odds.toFixed(2)+(x.mv?' · '+esc(x.mv):'')+'</div>'+
'<div class="why">'+esc(x.all)+'</div></div>').join("")}
$("op-sport").onchange=render;$("op-min").onchange=render;$("op-trend").onchange=render;$("op-num").onchange=render;
$("op-save").onclick=()=>{
const b=$("op-save"),items=[];
PICKS.forEach(x=>{const t=split(x.event);if(!t)return;
const call=same(x.sel,t[0])?"H":same(x.sel,t[1])?"A":/draw|nul|x$/i.test(x.sel)?"D":"";
if(call)items.push({m:t[0]+" v "+t[1],call,h:t[0],a:t[1],res:""})});
if(!items.length){b.textContent=L("No pick can be saved (teams not readable).","Aucun pick à sauvegarder (équipes illisibles).");return}
LOG.unshift({id:Date.now(),mode:"f",sport:"Odds picks",twoWay:false,date:keys().d,cipher:"odds",items});
persist();renderLog();b.textContent=items.length+L(" picks saved. Results are added from the Log tab."," picks sauvegardés. Les résultats se complètent dans le Journal.");b.disabled=true};
})();
