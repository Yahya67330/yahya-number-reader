/* best-picks.js : onglet « $ Meilleurs paris ».
   - Une sélection par compétition, tous sports confondus : la plus forte probabilité parmi les matchs à venir
     (football : consensus des bookmakers sinon modèle Elo, via auto-analysis.js ; autres sports : consensus des cotes chargées).
   - Un cheval par course hippique du jour, marqué $ : le premier de l'ordre Benter (benter-model.json).
     * = en plus, valeur positive : probabilité Benter × cote > 1 + 5 %.
   - Couleur de confiance (vert / orange / gris) et explication « Pourquoi ce pari ? » sous chaque choix.
   Expose window.NumberReaderBest, réutilisé par l'accueil (ui.js).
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
/* Intervalle de confiance à 95 % (Wilson) d'un taux de réussite mesuré sur n matchs, pour signaler les petits échantillons. */
const ciTxt=(rate,n)=>{const w=P&&P.wilson?P.wilson(Math.round(rate*n),n):null;return w?" ["+pct(w.lo)+"–"+pct(w.hi)+"]":"";};
const num=(x,d=1)=>FR()?x.toFixed(d).replace(".",","):x.toFixed(d);
const WINDOW_DAYS=3,VALUE_EDGE=0.05;
const addDays=(d,n)=>{const t=new Date(d+"T12:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
const lgName=c=>{try{return (LGS.find(l=>l[0]===c)||[])[1]||String(c||"").toUpperCase()}catch(e){return String(c||"")}};

/* Confiance : sports (issue d'un match) et courses (un cheval parmi beaucoup) n'ont pas la même échelle. */
function confClass(p,kind){
const hi=kind==="horse"?0.40:0.65,mid=kind==="horse"?0.25:0.50;
return p>=hi?"conf-hi":p>=mid?"conf-mid":"conf-lo"}
function legend(kind){
return '<p class="conf-legend">'+(kind==="horse"
?'<span class="conf-hi">≥ 40%</span><span class="conf-mid">25–40%</span><span class="conf-lo">&lt; 25%</span> '+E(L("chance of winning the race","chance de gagner la course"))
:'<span class="conf-hi">≥ 65%</span><span class="conf-mid">50–65%</span><span class="conf-lo">&lt; 50%</span> '+E(L("confidence","confiance")))+'</p>'}
/* ===== Numérologie et gématrie (affichées à part : elles ne changent pas le choix) ===== */
const A=window.NumberReaderAnalysis;
const redN=n=>{n=Math.abs(Math.round(n));while(n>9)n=String(n).split("").reduce((a,d)=>a+ +d,0);return n};
function dateKeys(d){const [y,m,da]=d.split("-").map(Number),root=redN(d.replace(/-/g,"").split("").reduce((a,x)=>a+ +x,0));return {root,set:new Set([root,redN(da),redN(m)])}}
const SYS=[["ordinal","ordinal","ordinal"],["reduction","reduction","réduction"],["reverse","reverse","inversé"],["sumerian","Sumerian","sumérien"],["pythagorean","Pythagorean","pythagoricien"],["chaldean","Chaldean","chaldéen"]];
function gematria(name,d){
const k=dateKeys(d),parts=[];let hits=0;
SYS.forEach(([id,en,fr])=>{let total=null;
try{if(id==="pythagorean"||id==="chaldean"){if(A)total=A.nameNumerology(name,id).total}else if(typeof val==="function")total=val(name,id)}catch(e){}
if(total==null||!total)return;const r=redN(total),hit=k.set.has(r);if(hit)hits++;
parts.push(L(en,fr)+" "+total+"→"+r+(hit?" ✓":""))});
if(!parts.length)return "";
return L("Gematria of ","Gématrie de ")+name+" : "+parts.join(" · ")+" — "+hits+"/"+parts.length+L(" on a date key ("," sur une clé du jour (")+[...k.set].sort((a,b)=>a-b).join(", ")+")."}
const NUM_NOTE=()=>L("Numerology and gematria are shown for information: measured on the history, they do not improve the picks, so they do not change them.","Numérologie et gématrie données à titre indicatif : mesurées sur l’historique, elles n’améliorent pas les choix, elles ne les changent donc pas.");
/* Mesures sur l'historique (voir README, « Précision mesurée »). */
const MEASURED={
horseMoney:()=>L("Measured on 5,226 races: when the favourite also has the biggest odds drop, it wins 41% of the time (440 races), against 27% otherwise.","Mesuré sur 5 226 courses : quand le favori a aussi la plus forte baisse de cote, il gagne 41 % du temps (440 courses), contre 27 % sinon."),
horseNum:()=>L("Numerology (horse + driver + trainer + number, /19) measured on 5,239 races: the best score wins 12.6% of the time, against 13.4% by chance, so no effect.","Numérologie (cheval + driver + entraîneur + numéro, /19) mesurée sur 5 239 courses : le meilleur score gagne 12,6 % du temps, contre 13,4 % au hasard : aucun effet."),
footMoney:()=>L("Odds movement: only 13 finished matches with an odds history so far, too few to measure; it fills in every day.","Variation des cotes : seulement 13 matchs terminés avec historique de cotes pour l’instant, trop peu pour mesurer ; cela se remplit chaque jour."),
footNum:()=>L("Numerology measured on 7,523 matches: no gain (the model is right 50.6% of the time when numerology agrees, 49.9% when it does not).","Numérologie mesurée sur 7 523 matchs : aucun gain (le modèle a raison 50,6 % du temps quand elle est d’accord, 49,9 % sinon).")};
/* ===== Variations de cotes (où vont les mises) ===== */
let TRENDS=null,TRENDS_N=-1;
function trends(){
try{if(typeof oddsRecords==="undefined"||!A)return [];if(TRENDS_N!==oddsRecords.length){TRENDS=A.aggregateOddsTrends(oddsRecords);TRENDS_N=oddsRecords.length}return TRENDS||[]}catch(e){return []}}
function moveLine(first,last,who,n,since){
const mv=(last/first-1)*100,abs=Math.abs(mv).toFixed(0);
const head=L("Odds ","Cote ")+num(first,2)+" → "+num(last,2)+" ("+(mv>0?"+":"−")+abs+" %"+(n?L(", "+n+" bookmaker(s)",", "+n+" bookmaker(s)"):"")+(since?L(" since "," depuis le ")+since:"")+")";
if(Math.abs(mv)<1)return head+L(": stable, no clear money movement."," : stable, pas de mouvement net des mises.");
return head+(mv<0?L(": the odds are shortening, money is coming in on "+who+"."," : la cote baisse, les mises arrivent sur "+who+"."):L(": the odds are drifting, less money on "+who+"."," : la cote monte, moins de mises sur "+who+"."))}
function footballMove(m,i){
const sel=i===1?null:(i===0?m.h:m.a);
const t=trends().find(t=>{if(t.sport!=="Football"||!Number.isFinite(t.movementPct))return false;const e=P.parseEvent(t.event);
if(!e.home||!P.sameTeam(e.home,m.h)||!P.sameTeam(e.away,m.a)||(e.date&&e.date!==m.date))return false;
return sel?P.sameTeam(t.selection,sel):/^(draw|x|nul|match nul|tie)$/i.test(String(t.selection).trim())});
if(!t||!t.firstAverage||!t.latestMovementAverage)return "";
return moveLine(t.firstAverage,t.latestMovementAverage,sel||L("the draw","le nul"),t.movementSourceCount,String(t.firstObserved).slice(0,10))}
/* ===== Comparaison des signaux : logique du marché / modèle, variation des cotes, numérologie-gématrie ===== */
function numHits(name,d,n){
const k=dateKeys(d);let h=0;
SYS.forEach(([id])=>{let t=null;try{if(id==="pythagorean"||id==="chaldean"){if(A)t=A.nameNumerology(name,id).total}else if(typeof val==="function")t=val(name,id)}catch(e){}if(t&&k.set.has(redN(t)))h++});
if(Number.isFinite(n)&&k.set.has(redN(n)))h++;
return h}
/* Équation complète d'un partant : cheval (6 systèmes) + driver/jockey (6) + entraîneur (6) + numéro (1) = /19. */
function score19(r,d){
const hc=numHits(r.name,d),hj=r.j?numHits(r.j,d):0,ht=r.t?numHits(r.t,d):0,k=dateKeys(d),hn=k.set.has(redN(r.n))?1:0;
let ord=null;try{if(typeof val==="function")ord=val(r.name,"ordinal")}catch(e){}
return {n:r.n,name:r.name,j:r.j||"",t:r.t||"",hc,hj,ht,hn,tot:hc+hj+ht+hn,ord}}
function footballMoves(m){
const out=[null,null,null];
trends().forEach(t=>{if(t.sport!=="Football"||!Number.isFinite(t.movementPct))return;const e=P.parseEvent(t.event);
if(!e.home||!P.sameTeam(e.home,m.h)||!P.sameTeam(e.away,m.a)||(e.date&&e.date!==m.date))return;
const j=P.sameTeam(t.selection,m.h)?0:P.sameTeam(t.selection,m.a)?2:/^(draw|x|nul|match nul|tie)$/i.test(String(t.selection).trim())?1:-1;
if(j>=0)out[j]=t.movementPct});
return out}
/* Un signal : {sig, pick (ce qu'il désigne), agree : true / false / null (neutre)} */
function compareFootball(m,i,pr,d){
const lab=[m.h,L("Draw","Nul"),m.a],rows=[];
rows.push({sig:pr.source==="market"?L("Market logic (bookmakers)","Logique du marché (bookmakers)"):L("Model logic (Elo)","Logique du modèle (Elo)"),pick:lab[i]+" "+pct(pr.probs[i]),agree:true,proven:true});
const mv=footballMoves(m);
if(mv.some(x=>x!=null)){let j=-1;mv.forEach((x,k)=>{if(x!=null&&x<-1&&(j<0||x<mv[j]))j=k});
rows.push({sig:L("Odds movement (money)","Variation des cotes (mises)"),pick:j<0?L("no clear move","pas de mouvement net"):lab[j]+" "+mv[j].toFixed(0)+" %",agree:j<0?null:j===i,note:MEASURED.footMoney})}
else rows.push({sig:L("Odds movement (money)","Variation des cotes (mises)"),pick:L("no odds history","pas d’historique de cotes"),agree:null,note:MEASURED.footMoney});
const hh=numHits(m.h,m.date),ha=numHits(m.a,m.date),nj=hh>ha?0:ha>hh?2:1;
rows.push({sig:L("Numerology / gematria","Numérologie / gématrie"),pick:(nj===1?L("Draw (equal)","Nul (égalité)"):lab[nj])+" · "+hh+"–"+ha+L(" key hits"," clés"),agree:nj===i,note:MEASURED.footNum});
return rows}
function compareHorse(rs,rows,top,d){
const out=[{sig:L("Model + market logic (Benter)","Logique modèle + marché (Benter)"),pick:"n° "+top.n+" "+pct(top.p),agree:true,proven:true}];
const mv=rs.filter(r=>r.ref>1&&r.o>1).map(r=>({n:r.n,mv:(r.o/r.ref-1)*100})).sort((a,b)=>a.mv-b.mv);
if(mv.length&&mv[0].mv<-1)out.push({sig:L("Odds movement (money)","Variation des cotes (mises)"),pick:"n° "+mv[0].n+" "+mv[0].mv.toFixed(0)+" %",agree:mv[0].n===top.n,proven:true,note:MEASURED.horseMoney});
else out.push({sig:L("Odds movement (money)","Variation des cotes (mises)"),pick:mv.length?L("no clear move","pas de mouvement net"):rs.some(r=>r.ref>1)?L("morning odds only so far","seulement la cote du matin pour l’instant"):L("no odds yet","pas encore de cotes"),agree:null,proven:true,note:MEASURED.horseMoney});
if(d){const sc=rs.map(r=>({n:r.n,h:score19(r,d).tot})),mx=Math.max(...sc.map(x=>x.h)),best=sc.filter(x=>x.h===mx).map(x=>x.n);
out.push({sig:L("Numerology / gematria (/19)","Numérologie / gématrie (/19)"),pick:"n° "+best.slice(0,4).join(", ")+(best.length>4?"…":"")+" · "+mx+"/19",agree:mx>0&&best.includes(top.n),note:MEASURED.horseNum})}
return out}
function compareMarkup(rows){
const all=rows.filter(r=>r.agree===true).length,pr=rows.filter(r=>r.proven),yes=pr.filter(r=>r.agree===true).length;
const strong=pr.length>=2&&yes===pr.length;
const cls=strong?"conf-hi":all>=2?"conf-mid":"conf-lo";
const badge=strong?L("proven signals aligned","signaux prouvés alignés"):all+"/"+rows.length+" "+L("agree","d’accord");
const notes=[...new Set(rows.filter(r=>r.note).map(r=>r.note()))];
return '<div class="bp-cmp"><div class="bp-cmp-head">'+E(L("Signal comparison","Comparaison des signaux"))+' <span class="bp-agree '+cls+'">'+(strong?"★ ":"")+E(badge)+'</span></div><table><tbody>'+
rows.map(r=>'<tr><td>'+E(r.sig)+(r.proven?"":' <small>'+E(L("(no proven effect)","(effet non prouvé)"))+'</small>')+'</td><td>'+E(r.pick)+'</td><td class="'+(r.agree===true?"hit":r.agree===false?"miss":"")+'">'+(r.agree===true?"✓":r.agree===false?"✗":"–")+'</td></tr>').join("")+'</tbody></table>'+
(notes.length?'<div class="why">'+notes.map(E).join("<br>")+'</div>':"")+'</div>'}
const explain=lines=>lines.length?'<details class="bp-why"><summary>'+E(L("Why this bet?","Pourquoi ce pari ?"))+'</summary><ul>'+lines.map(l=>'<li>'+E(l)+'</li>').join("")+'</ul></details>':"";

/* ===== Onglet ===== */
const btn=document.createElement("button");
btn.setAttribute("role","tab");btn.id="t-b";btn.setAttribute("aria-controls","p-b");btn.setAttribute("aria-selected","false");btn.tabIndex=-1;
$("t-f").before(btn);
const sec=document.createElement("section");sec.id="p-b";sec.className="hide";sec.setAttribute("role","tabpanel");sec.setAttribute("aria-labelledby","t-b");
$("p-f").before(sec);
// Onglet séparé pour les paris hippiques (à part du sport).
const btnh=document.createElement("button");
btnh.setAttribute("role","tab");btnh.id="t-k";btnh.setAttribute("aria-controls","p-k");btnh.setAttribute("aria-selected","false");btnh.tabIndex=-1;
btn.after(btnh);
const sech=document.createElement("section");sech.id="p-k";sech.className="hide";sech.setAttribute("role","tabpanel");sech.setAttribute("aria-labelledby","t-k");
sec.after(sech);
function shell(){
btn.textContent=L("$ Sports bets","$ Paris sportifs");
btnh.textContent=L("$ Horse bets","$ Paris hippiques");
sec.innerHTML='<h2>'+E(L("$ Best sports bets of the day","$ Meilleurs paris sportifs du jour"))+'</h2>'+
'<p class="note">'+E(L("One pick per competition, all sports, marked $. It is the most likely outcome according to the measured models (bookmaker consensus, Elo). * = value: the estimated probability beats the odds by at least 5%. Not a certainty, not betting advice: bet only what you can afford to lose. Horse racing has its own tab, “$ Horse bets”.",
"Un pick par compétition, tous sports confondus, marqués $. C’est l’issue la plus probable selon les modèles mesurés (consensus des bookmakers, Elo). * = valeur : la probabilité estimée dépasse la cote d’au moins 5 %. Ce n’est ni une certitude ni un conseil de pari : ne misez que ce que vous pouvez perdre. Les courses hippiques ont leur propre onglet, « $ Paris hippiques »."))+'</p>'+
'<div class="card" id="bp-sports"><h3>'+E(L("Sports: best pick per competition","Sports : meilleur pick par compétition"))+'</h3>'+legend("sport")+'<div id="bp-sports-out"></div></div>';
sech.innerHTML='<h2>'+E(L("$ Best horse bets of the day","$ Meilleurs paris hippiques du jour"))+'</h2>'+
'<p class="note">'+E(L("One horse per race, marked $: the first of the Benter order (model + market odds). * = value: the estimated probability beats the odds by at least 5%. Not a certainty, not betting advice: bet only what you can afford to lose. Tap “Open” for the full race analysis in the Races tab.",
"Un cheval par course, marqué $ : le premier de l’ordre Benter (modèle + cotes du marché). * = valeur : la probabilité estimée dépasse la cote d’au moins 5 %. Ce n’est ni une certitude ni un conseil de pari : ne misez que ce que vous pouvez perdre. Touchez « Ouvrir » pour l’analyse complète de la course dans l’onglet Courses."))+'</p>'+
'<div class="card" id="bp-horses"><h3>'+E(L("Horse racing: best horse per race","Courses hippiques : meilleur cheval par course"))+'</h3>'+legend("horse")+'<div id="bp-horses-out"></div></div>'}
shell();
const _tab=window.tab;
window.tab=function(w){_tab(w);
const onB=w==="b";sec.classList.toggle("hide",!onB);btn.setAttribute("aria-selected",onB);btn.tabIndex=onB?0:-1;if(onB)renderSports();
const onK=w==="k";sech.classList.toggle("hide",!onK);btnh.setAttribute("aria-selected",onK);btnh.tabIndex=onK?0:-1;if(onK)renderHorses()};
btn.onclick=()=>window.tab("b");
btnh.onclick=()=>window.tab("k");

/* ===== Sports ===== */
/* Forme : 5 derniers résultats de l'équipe avant la date (V/N/D en français, W/D/L en anglais). */
function form(team,before,finished){
const out=[];
for(let i=finished.length-1;i>=0&&out.length<12;i--){const m=finished[i];if(m.date>=before)continue;
const home=P.sameTeam(m.h,team),away=!home&&P.sameTeam(m.a,team);if(!home&&!away)continue;
const gf=home?m.hs:m.as,ga=home?m.as:m.hs;out.push({date:m.date,r:gf>ga?"W":gf===ga?"D":"L"})}
return out.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map(x=>FR()?{W:"V",D:"N",L:"D"}[x.r]:x.r).join(" ")}
function footballWhy(x,finished){
const m=x.m,pr=x.pr,lab=[m.h,L("the draw","le nul"),m.a],i=x.i,lines=[];
if(pr.source==="market")lines.push(L(pr.books+" bookmakers give "+lab[i]+" "+pct(pr.probs[i])+" once their margin is removed (fair odds "+num(1/pr.probs[i],2)+").",
pr.books+" bookmakers donnent "+pct(pr.probs[i])+" à "+lab[i]+", marge retirée (cote juste "+num(1/pr.probs[i],2)+")."));
if(pr.elo&&pr.elo.ratings)lines.push(L("Elo strength (from past results): "+m.h+" "+pr.elo.ratings[0]+" vs "+m.a+" "+pr.elo.ratings[1]+", plus 40 points for playing at home"+(pr.elo.reliable?".":" (few past matches: less reliable)."),
"Force Elo (tirée des anciens résultats) : "+m.h+" "+pr.elo.ratings[0]+" contre "+m.a+" "+pr.elo.ratings[1]+", plus 40 points pour l’équipe à domicile"+(pr.elo.reliable?".":" (peu de matchs connus : moins fiable).")));
if(pr.elo&&pr.elo.attack)lines.push(L("Goals model (40% of the Elo prediction): attack "+m.h+" "+num(pr.elo.attack[0],2)+", "+m.a+" "+num(pr.elo.attack[1],2)+" · defence (goals conceded, lower is better) "+m.h+" "+num(pr.elo.defence[0],2)+", "+m.a+" "+num(pr.elo.defence[1],2)+"; 1 = league average.",
"Modèle de buts (40 % de la prédiction Elo) : attaque "+m.h+" "+num(pr.elo.attack[0],2)+", "+m.a+" "+num(pr.elo.attack[1],2)+" · défense (buts encaissés, plus bas = mieux) "+m.h+" "+num(pr.elo.defence[0],2)+", "+m.a+" "+num(pr.elo.defence[1],2)+" ; 1 = moyenne de la ligue."));
const fh=form(m.h,m.date,finished),fa=form(m.a,m.date,finished);
if(fh||fa)lines.push(L("Last 5 results (most recent first): ","5 derniers résultats (le plus récent d’abord) : ")+m.h+" "+(fh||"—")+" · "+m.a+" "+(fa||"—"));
const sorted=pr.probs.slice().sort((a,b)=>b-a);
lines.push(L("Gap with the next most likely outcome: "+Math.round((sorted[0]-sorted[1])*100)+" points. The bigger the gap, the clearer the pick.","Écart avec l’issue suivante : "+Math.round((sorted[0]-sorted[1])*100)+" points. Plus l’écart est grand, plus le choix est net."));
const mv=footballMove(m,i);if(mv)lines.push(mv);
if(i!==1){const g=gematria(lab[i],m.date);if(g)lines.push(g)}
try{if(A){const co=A.analyzeFootballMatch(m.h,m.a,[],m.date);lines.push(L("Match numerology: "+co.teamScore+" team coincidence(s) with the date.","Numérologie du match : "+co.teamScore+" coïncidence(s) d’équipe avec la date."))}}catch(e){}
lines.push(NUM_NOTE());
if(pr.score)lines.push(L("Most likely score ","Score le plus probable ")+pr.score.top[0].h+"–"+pr.score.top[0].a+L(", expected goals ",", buts attendus ")+num(pr.score.lh)+"–"+num(pr.score.la)+".");
return lines}
/* Seuil de réussite mesurée pour proposer un pari $ dans les sports sans nul (NHL et MLB l'atteignent rarement). */
const MIN_RATE=0.70;
const otherSport=lg=>({vbiw:L("Volleyball","Volley-ball"),vbim:L("Volleyball","Volley-ball"),vbw:L("Volleyball","Volley-ball"),vbm:L("Volleyball","Volley-ball"),nba:L("Basketball","Basket-ball"),nhl:L("Ice hockey","Hockey sur glace"),mlb:L("Baseball","Baseball"),nfl:L("American football","Football américain")})[lg]||(/^r/.test(lg)&&P&&P.WL_GROUP[lg]==="rugby"?"Rugby":lg);
function otherWhy(x){
const m=x.m,r=x.pr.win,team=x.i===0?m.h:m.a,lines=[];
lines.push(L("Elo strength (from past results): "+m.h+" "+r.ratings[0]+" ("+r.games[0]+" matches) vs "+m.a+" "+r.ratings[1]+" ("+r.games[1]+" matches), home side favoured slightly.",
"Force Elo (tirée des anciens résultats) : "+m.h+" "+r.ratings[0]+" ("+r.games[0]+" matchs) contre "+m.a+" "+r.ratings[1]+" ("+r.games[1]+" matchs), léger avantage à domicile."));
lines.push(L("Measured: when this model was this confident in this sport, it was right "+pct(r.measured.rate)+ciTxt(r.measured.rate,r.measured.n)+" of the time ("+r.measured.n+" past matches, predicted before each match; the bracket is the 95% confidence interval).",
"Mesuré : quand ce modèle donnait ce niveau de confiance dans ce sport, il avait raison "+pct(r.measured.rate)+ciTxt(r.measured.rate,r.measured.n)+" du temps ("+r.measured.n+" matchs passés, prédits avant chaque match ; entre crochets, l’intervalle de confiance à 95 %)."));
if(r.sport)lines.push(L("All matches in this sport: "+pct(r.sport.rate)+" winners found.","Tous les matchs de ce sport : "+pct(r.sport.rate)+" de vainqueurs trouvés."));
lines.push(L("Gap with the other outcome: "+Math.round(Math.abs(2*x.p-1)*100)+" points. The bigger the gap, the clearer the pick.","Écart avec l’autre issue : "+Math.round(Math.abs(2*x.p-1)*100)+" points. Plus l’écart est grand, plus le choix est net."));
const g=gematria(team,m.date);if(g){lines.push(g);lines.push(NUM_NOTE())}
return lines}
/* Comparaison des signaux pour les sports sans nul (modèle Elo vs numérologie-gématrie). */
function compareOther(x){
const m=x.m,lab=[m.h,"",m.a],i=x.i,rows=[];
rows.push({sig:L("Model logic (Elo)","Logique du modèle (Elo)"),pick:lab[i]+" "+pct(x.p),agree:true,proven:true});
const hh=numHits(m.h,m.date),ha=numHits(m.a,m.date),nj=hh>ha?0:ha>hh?2:1;
rows.push({sig:L("Numerology / gematria","Numérologie / gématrie"),pick:(nj===1?L("Even","Égalité"):lab[nj])+" · "+hh+"–"+ha+L(" key hits"," clés"),agree:nj===i,note:NUM_NOTE});
return rows}
async function sportsPicks(d,days){
const out=[],end=addDays(d,(days||WINDOW_DAYS)-1);
const NP=window.NumberReaderPredict;
if(NP&&P){
const D=await NP.loadData(),pred=await NP.predictor(d);
const ms=D.fx.filter(m=>m.date>=d&&m.date<=end&&m.st!=="off"&&m.h&&m.a);
const best=new Map();
ms.forEach(m=>{const pr=pred(m.h,m.a,m.date,m.lg);if(!pr)return;
const i=P.argmax(pr.probs),p=pr.probs[i];
const cur=best.get(m.lg);if(!cur||p>cur.p)best.set(m.lg,{sport:"Football",comp:lgName(m.lg),m,i,p,pr,res:NP.resultOf(m)})});
best.forEach(x=>{x.why=footballWhy(x,D.finished);x.cmp=compareFootball(x.m,x.i,x.pr,d);out.push(x)})}
// sports sans nul : modèle Elo victoire/défaite, gardé seulement là où il a fait ses preuves
try{if(NP.winPredictor){const W=await NP.winPredictor(d),D=await NP.loadData(),bw=new Map();
D.fx.filter(m=>m.date>=d&&m.date<=end&&m.st!=="off"&&m.h&&m.a&&P.WL_GROUP[m.lg]).forEach(m=>{
const r=W.predict(m.lg,m.h,m.a);if(!r||!r.reliable||!r.measured||r.measured.rate<MIN_RATE)return;
const i=r.p>=0.5?0:2,p=Math.max(r.p,1-r.p),k=m.lg+"|"+(m.comp||"");
const cur=bw.get(k);if(!cur||p>cur.p)bw.set(k,{sport:otherSport(m.lg),comp:otherSport(m.lg)+" · "+(m.comp||lgName(m.lg)),m,i,p,pr:{probs:r.probs,source:"elo",win:r},res:NP.resultOf(m)})});
bw.forEach(x=>{x.why=otherWhy(x);x.cmp=compareOther(x);out.push(x)})}}catch(e){}
// autres sports (CSV ou flux publiés) : consensus des cotes
try{
if(P&&typeof oddsRecords!=="undefined"){
const best=new Map();
P.consensusFromRecords(oddsRecords).filter(c=>c.sport!=="Football"&&(!c.date||(c.date>=d&&c.date<=end))).forEach(c=>{
const i=P.argmax(c.probs),comp=String(c.market).split(" · ")[1]||c.sport,k=c.sport+"|"+comp;
const cur=best.get(k);if(!cur||c.probs[i]>cur.p)best.set(k,{sport:c.sport,comp,c,i,p:c.probs[i],edge:c.best[i].odds*c.probs[i]-1,odds:c.best[i].odds})});
best.forEach(x=>{const c=x.c;const g=gematria(c.selections[x.i],c.date||d);x.why=[L(c.books+" bookmaker(s) give "+c.selections[x.i]+" "+pct(x.p)+" once the margin is removed (fair odds "+num(1/x.p,2)+").",c.books+" bookmaker(s) donnent "+pct(x.p)+" à "+c.selections[x.i]+", marge retirée (cote juste "+num(1/x.p,2)+")."),
L("Best price available: "+num(x.odds,2)+(x.edge>VALUE_EDGE?", above the fair odds (value).":"."),"Meilleure cote disponible : "+num(x.odds,2)+(x.edge>VALUE_EDGE?", au-dessus de la cote juste (valeur).":"."))].concat(g?[g,NUM_NOTE()]:[]);out.push(x)})}}catch(e){}
return out.sort((a,b)=>a.sport.localeCompare(b.sport)||b.p-a.p)}
function sportItem(x){
if(x.m){const m=x.m,lab=[m.h,L("Draw","Nul"),m.a][x.i],call=x.i===1?L("Draw","Match nul"):L(lab+" to win",lab+" gagne");
const src=x.pr.source==="market"?L("bookmakers","bookmakers")+" ("+x.pr.books+")":L("Elo model","modèle Elo");
const res=x.res>=0?' · <span class="'+(x.res===x.i?"hit":"miss")+'">'+E(L("final ","final ")+m.hs+"–"+m.as+(x.res===x.i?" ✓":" ✗"))+'</span>':"";
return '<li class="'+confClass(x.p)+'"><span class="bp-sign">$</span><b>'+E(x.comp)+'</b> · '+E(m.h+" v "+m.a)+'<div class="call"><span class="'+confClass(x.p)+'">'+E(call)+' · '+pct(x.p)+'</span><span class="pred-src">'+E(m.date+(m.t?" "+m.t:"")+" · "+src)+'</span></div>'+(res?'<div class="why">'+res+'</div>':"")+(x.cmp?compareMarkup(x.cmp):"")+explain(x.why||[])+'</li>'}
const c=x.c,ev=c.home&&c.away?c.home+" v "+c.away:c.event,val=x.edge>VALUE_EDGE;
return '<li class="'+confClass(x.p)+'"><span class="bp-sign">$</span><b>'+E(x.sport+" · "+x.comp)+'</b> · '+E(ev)+(val?'<span class="bp-star" title="'+E(L("value","valeur"))+'">*</span>':"")+'<div class="call"><span class="'+confClass(x.p)+'">'+E(c.selections[x.i])+' · '+pct(x.p)+'</span><span class="pred-src">'+E((c.date||"")+" · "+L("best odds ","meilleure cote ")+num(x.odds,2))+'</span></div>'+explain(x.why||[])+'</li>'}
function sportsMarkup(list,d){
if(!list.length)return '<p class="why">'+E(L("No upcoming match between "+d+" and "+addDays(d,WINDOW_DAYS-1)+" in the local files.","Aucun match à venir entre le "+d+" et le "+addDays(d,WINDOW_DAYS-1)+" dans les fichiers locaux."))+'</p>';
return '<p class="why">'+E(L("Matches from "+d+" to "+addDays(d,WINDOW_DAYS-1)+".","Matchs du "+d+" au "+addDays(d,WINDOW_DAYS-1)+"."))+'</p><ul class="bp-list">'+list.map(sportItem).join("")+'</ul>'}

/* ===== Courses ===== */
let MODEL=null,MODEL_P=null;
const loadModel=()=>MODEL_P||(MODEL_P=fetch("benter-model.json",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(m=>MODEL=m).catch(()=>null));
function toModel(x){return {n:x.n,name:x.name,o:x.odds,or:x.odds>1?x.odds:x.oddsRef,ref:x.oddsRef,m:x.music,nc:x.nc,nv:x.nv,npl:x.npl,g:x.g,gy:x.gy,gp:x.gp,a:x.age,s:x.sex,j:x.jockey,t:x.trainer,df:x.df,hd:x.hd,c:x.c,av:x.av}}
/* Meilleur cheval : premier de l'ordre Benter. rs = partants au format du modèle (races.json → toModel, ou archive). */
function bestOf(rs,race,model,d){
if(rs.length<2||!B||!model)return null;
const rows=B.predictRace(rs,race,model,{lang:FR()?"fr":"en"}).sort((a,b)=>b.p-a.p);
const top=rows[0],run=rs.find(r=>r.n===top.n)||{};
const b=Object.assign({},top,{value:top.edge!=null&&top.edge>VALUE_EDGE,runners:rs.length,second:rows[1],order:rows.slice(0,5).map(r=>r.n),pvec:rows.map(r=>({n:r.n,name:r.name,p:r.p}))});
const lines=[L("Benter probability "+pct(top.p)+" (model alone "+pct(top.fundamental)+(top.market!=null?", odds alone "+pct(top.market):", no odds yet")+").",
"Probabilité Benter "+pct(top.p)+" (modèle seul "+pct(top.fundamental)+(top.market!=null?", cotes seules "+pct(top.market):", pas encore de cotes")+").")];
const plus=top.reasons.filter(r=>r.v>0).map(r=>r.label),minus=top.reasons.filter(r=>r.v<0).map(r=>r.label);
if(plus.length)lines.push(L("Strong points: ","Points forts : ")+plus.join(", ")+".");
if(minus.length)lines.push(L("Weak point: ","Point faible : ")+minus.join(", ")+".");
if(run.m)lines.push(L("Recent runs (music, most recent first): ","Dernières courses (musique, la plus récente d’abord) : ")+String(run.m).replace(/\(\d+\)/g," ").match(/[0-9DATR][a-z]?/gi).slice(0,5).join(" ")+".");
if(top.odds)lines.push(L("Odds "+num(top.odds)+" vs fair odds "+num(top.fair)+(b.value?": the odds pay more than the estimated chance (value *).":": the odds pay less than the estimated chance, no value."),
"Cote "+num(top.odds)+" contre cote juste "+num(top.fair)+(b.value?" : la cote paie plus que la chance estimée (valeur *).":" : la cote paie moins que la chance estimée, pas de valeur.")));
if(run.ref>1&&run.o>1&&run.ref!==run.o)lines.push(moveLine(run.ref,run.o,L("this horse","ce cheval"),0,"")+L(" (morning reference odds → latest PMU odds)"," (cote de référence du matin → dernière cote PMU)"));
const drops=rs.filter(r=>r.ref>1&&r.o>1).map(r=>({r,mv:r.o/r.ref-1})).sort((a,b)=>a.mv-b.mv);
if(drops.length&&drops[0].mv<-0.1)lines.push(L("Biggest odds drop of the race (where the money goes): no. "+drops[0].r.n+" "+drops[0].r.name+" "+num(drops[0].r.ref)+" → "+num(drops[0].r.o)+".","Plus forte baisse de cote de la course (là où vont les mises) : n° "+drops[0].r.n+" "+drops[0].r.name+" "+num(drops[0].r.ref)+" → "+num(drops[0].r.o)+"."));
if(d){const k=dateKeys(d),g=gematria(top.name,d);if(g)lines.push(g);
lines.push(L("Number "+top.n+" reduces to "+redN(top.n)+(k.set.has(redN(top.n))?", a date key ✓.":", not a date key."),"Le numéro "+top.n+" se réduit à "+redN(top.n)+(k.set.has(redN(top.n))?", une clé du jour ✓.":", pas une clé du jour.")));
lines.push(NUM_NOTE())}
if(rows[1])lines.push(L("Next: no. "+rows[1].n+" "+rows[1].name+" at "+pct(rows[1].p)+".","Suivant : n° "+rows[1].n+" "+rows[1].name+" à "+pct(rows[1].p)+"."));
b.why=lines;b.cmp=compareHorse(rs,rows,top,d);return b}
/* Non-partants : écartés de tous les calculs (Benter, cotes, Kelly, numérologie) et affichés à part. */
const nonRunners=c=>(c.runners||[]).filter(x=>x.np);
function npLine(c){const np=nonRunners(c);return np.length?'<div class="why np-line">🚫 '+E(L("Non-runner"+(np.length>1?"s":"")+" (removed from the calculation): ","Non-partant"+(np.length>1?"s":"")+" (retiré"+(np.length>1?"s":"")+" du calcul) : ")+np.map(x=>"n° "+x.n+" "+x.name).join(", "))+'</div>':""}
function bestHorse(c,model,d){const b=bestOf((c.runners||[]).filter(x=>!x.np).map(toModel),c,model,d);if(b){b.quinte=!!c.quinte;b.nonRunners=nonRunners(c).map(x=>x.n);if(b.nonRunners.length)b.why.push(L("Non-runners removed before the calculation: no. ","Non-partants retirés avant le calcul : n° ")+b.nonRunners.join(", ")+".")}return b}
/* ===== Synthèse : les trois méthodes réunies en une seule recommandation ===== */
/* 1) ligne « 3 méthodes en 1 » : Benter (modèle + marché, seul avantage prouvé) guidé, confirmé ou non par
      les mises (prouvé) ; la numérologie est montrée mais pas comptée (effet non prouvé).
   2) conseil par type de pari : à partir des SEULES probabilités de victoire Benter, on estime la chance de
      chaque pari PMU avec le modèle de Harville (on simule l'arrivée : P(i gagne)=p_i, on retire le gagnant,
      on recommence), et on adapte les types proposés et le nombre de places au nombre de partants. */
function harvilleProbs(pvec,runners){
const cand=pvec.slice(0,Math.min(pvec.length,9)),q=cand.map(r=>r.p),n=cand.length;
const P={win:0,plc2:0,plc3:0,cpG:0,cpP:0,trio:0,deux4:0,m4:0,q5:0};
const used=new Array(n).fill(false),seq=[],K=Math.min(5,n);
(function dfs(prob,sum){
if(seq.length>=K)return;
for(let i=0;i<n;i++){if(used[i])continue;const den=1-sum;if(den<=1e-9)continue;
const pp=prob*q[i]/den;seq.push(i);used[i]=true;const dd=seq.length,st=new Set(seq);
if(dd===1){if(i===0){P.win+=pp;P.plc2+=pp;P.plc3+=pp}}
else if(dd===2){if(st.has(0)&&st.has(1))P.cpG+=pp;if(seq[1]===0){P.plc2+=pp;P.plc3+=pp}}
else if(dd===3){if(st.has(0)&&st.has(1)&&st.has(2))P.trio+=pp;if(st.has(0)&&st.has(1))P.cpP+=pp;if(seq[2]===0)P.plc3+=pp}
else if(dd===4){let ov=0;for(let x=0;x<4;x++)if(st.has(x))ov++;if(ov>=2)P.deux4+=pp;if(ov===4)P.m4+=pp}
else if(dd===5){let ov=0;for(let x=0;x<5;x++)if(st.has(x))ov++;if(ov===5)P.q5+=pp}
dfs(pp,sum+q[i]);used[i]=false;seq.pop()}
})(1,0);
return P}
function betAdvice(b){
if(!b.pvec||b.pvec.length<2)return "";
const P=harvilleProbs(b.pvec,b.runners),R=b.runners,nm=b.pvec,name=i=>nm[i]?"n° "+nm[i].n:"",places=R>=8?3:2;
const col=p=>p>=0.6?"#8fd0b0":p>=0.35?"#f2c271":"#a7a2b5";
const rows=[
{k:"g",lab:L("Win (Simple Gagnant)","Simple Gagnant"),p:P.win,sel:name(0),av:R>=2},
{k:"p",lab:L("Place (Simple Placé, top "+places+")","Simple Placé ("+places+" places)"),p:places===3?P.plc3:P.plc2,sel:name(0),av:R>=4},
{k:"cpp",lab:L("Couplé Placé","Couplé Placé"),p:P.cpP,sel:name(0)+" + "+name(1),av:R>=8},
{k:"cpg",lab:L("Couplé Gagnant","Couplé Gagnant"),p:P.cpG,sel:name(0)+" + "+name(1),av:R>=8},
{k:"t",lab:L("Trio","Trio"),p:P.trio,sel:[0,1,2].map(name).join(" "),av:R>=8},
{k:"2s4",lab:L("2 out of 4","2 sur 4"),p:P.deux4,sel:[0,1,2,3].map(name).join(" "),av:R>=8},
{k:"m4",lab:L("Multi (base 4)","Multi (base 4)"),p:P.m4,sel:[0,1,2,3].map(name).join(" "),av:!!b.quinte||R>=14},
{k:"q5",lab:L("Quinté+ (any order)","Quinté+ (désordre)"),p:P.q5,sel:[0,1,2,3,4].map(name).join(" "),av:!!b.quinte}];
const avail=rows.filter(r=>r.av&&r.sel.indexOf("undefined")<0&&!/n° $/.test(r.sel)),has=k=>avail.some(r=>r.k===k);
let rec=P.win>=0.40&&has("g")?"g":has("p")&&(places===3?P.plc3:P.plc2)>=0.55?"p":has("cpp")&&P.cpP>=0.5?"cpp":has("p")?"p":"g";
const td="padding:3px 4px;border-top:1px solid rgba(255,255,255,.05)";
return '<div style="margin-top:8px;padding:8px 10px;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.02);font-size:13px">'+
'<div style="font-weight:700;margin-bottom:4px">🎯 '+E(L("Suggested bets","Conseil de jeu"))+' <span class="pred-src">'+E(R+L(" runners · "+places+" places paid"," partants · "+places+" places payées"))+'</span></div>'+
'<table style="width:100%;border-collapse:collapse"><tbody>'+
avail.map(r=>'<tr'+(r.k===rec?' style="background:rgba(117,182,153,.1)"':"")+'><td style="'+td+'">'+(r.k===rec?"★ ":"")+E(r.lab)+'</td><td style="'+td+';color:var(--muted)">'+E(r.sel)+'</td><td style="'+td+';text-align:right"><b style="color:'+col(r.p)+'">'+pct(r.p)+'</b></td></tr>').join("")+
'</tbody></table><div class="why" style="margin-top:4px">'+E(L("Estimated chance the bet lands, from the Benter win probabilities (Harville model). Which bets and how many places are actually offered depend on the PMU programme and the declared field. Not betting advice.","Chance estimée que le pari passe, d’après les probabilités de victoire Benter (modèle de Harville). Les paris réellement proposés et le nombre de places dépendent du programme PMU et du nombre de partants déclarés. Pas un conseil de pari."))+'</div></div>'}
function synthHorse(b){
const cmp=b.cmp||[];if(!cmp.length)return "";
const steamR=cmp[1],numR=cmp[2],proven=cmp.filter(r=>r.proven),pa=proven.filter(r=>r.agree===true);
const aligned=proven.length>=2&&pa.length===proven.length;
const col=aligned?"#75b699":b.p>=0.25?"#e0a54a":"#6f6a7d";
const bits=[L("Benter (model + market) ","Benter (modèle + marché) ")+"n° "+b.n+" "+pct(b.p)];
if(steamR)bits.push(steamR.agree===true?L("money confirms","les mises confirment"):steamR.agree===false?L("money leans elsewhere","les mises penchent ailleurs"):L("no clear money move","pas de mouvement net des mises"));
if(numR)bits.push(L("numerology ","numérologie ")+(numR.agree===true?L("agrees","d’accord"):L("disagrees","pas d’accord"))+L(" (not counted)"," (non compté)"));
const verdict=aligned?L("Proven signals aligned — measured 41% wins when the favourite also has the biggest odds drop (vs 27%).","Signaux prouvés alignés — mesuré 41 % de victoires quand le favori a aussi la plus forte baisse de cote (contre 27 %).")
:steamR&&steamR.agree===false?L("Model leads but the money prefers another runner: more caution.","Le modèle guide mais les mises préfèrent un autre partant : prudence accrue.")
:L("Model-led pick (the only method with a proven edge); numerology is shown but not counted.","Choix guidé par le modèle (seule méthode à l’avantage prouvé) ; la numérologie est montrée mais non comptée.");
return '<div class="why" style="margin-top:8px;padding:6px 10px;border-left:3px solid '+col+';background:rgba(255,255,255,.02);border-radius:8px"><b>🔗 '+E(L("3 methods in one","3 méthodes en 1"))+' :</b> '+E(bits.join(" · "))+'<br>'+E(verdict)+'</div>'}
function horseLine(b){
return '<div class="call"><span class="'+confClass(b.p,"horse")+'"><span class="bp-sign">$</span>'+E("n° "+b.n+" "+b.name)+(b.value?'<span class="bp-star" title="'+E(L("value","valeur"))+'">*</span>':"")+' · '+pct(b.p)+'</span><span class="pred-src">'+E((b.odds?L("odds ","cote ")+num(b.odds)+" · ":"")+L("fair odds ","cote juste ")+num(b.fair)+" · "+b.runners+L(" runners"," partants"))+'</span></div>'+synthHorse(b)+betAdvice(b)+(b.cmp?'<details class="bp-why"><summary>'+E(L("Method by method","Détail par méthode"))+'</summary>'+compareMarkup(b.cmp)+'</details>':"")+explain(b.why)}
let RACES=null;
async function racesFile(){if(!RACES)RACES=fetch("races.json",{cache:"no-store"}).then(r=>r.ok?r.json():null).catch(()=>null);const j=await RACES;RACES=null;return j}
let DAY=null;
async function horsesMarkup(d){
const j=await racesFile();
const day=j&&j.days&&j.days[d];
if(!day||!(day.reunions||[]).length){DAY=null;return '<p class="why">'+E(L("No races for "+d+" in races.json.","Aucune course le "+d+" dans races.json."))+(j&&j.days?E(L(" Dates available: "," Dates disponibles : ")+Object.keys(j.days).sort().join(", ")):"")+'</p>'}
DAY=day;
const model=await loadModel();
if(!model)return '<p class="why">'+E(L("The Benter model (benter-model.json) is not available.","Le modèle Benter (benter-model.json) n’est pas disponible."))+'</p>';
let h="";
day.reunions.forEach((u,ui)=>{
h+='<h4>'+E("R"+u.num+" · "+u.hip+(u.pays?" ("+u.pays+")":""))+'</h4><ul class="bp-list">';
u.courses.forEach((c,ci)=>{const b=bestHorse(c,model,d);
h+='<li'+(b?' class="'+confClass(b.p,"horse")+'"':"")+'><b>'+E("C"+c.n+" · "+(c.time||"")+" · "+c.name)+'</b>'+(c.quinte?' <span class="hit">★ Quinté+</span>':"")+
'<button class="ghost bp-go" type="button" data-u="'+ui+'" data-c="'+ci+'">'+E(L("Open","Ouvrir"))+'</button>'+
(b?horseLine(b):'<div class="why">'+E(L("Not enough runners.","Pas assez de partants."))+'</div>')+npLine(c)+'</li>'});
h+='</ul>'});
return h}
/* Ouvre une course dans l'onglet Courses. day = jour de races.json. */
function openRace(day,ui,ci){
if(!day)return;
window.tab("h");
try{
if(RU!==day.reunions){RU=day.reunions;
$("rnsel").innerHTML=RU.map((u,i)=>'<option value="'+i+'">'+E("R"+u.num+" · "+u.hip+" ("+(u.pays||"")+") · "+u.courses.length+" races"+(u.courses.some(c=>c.quinte)?" · ★ Quinté+":""))+'</option>').join("");
$("rcbox").classList.remove("hide")}
$("rnsel").value=String(ui);fillC3();$("rcsel").value=String(ci);pickC3();
$("rcsel").dispatchEvent(new Event("change"));
if(typeof runHorses==="function")runHorses()}catch(e){}}
/* Tableau « équation numérologique » d'une course + historique des numéros et paires (benter-model.json). */
/* Ordre du modèle (Benter) ; deux chevaux voisins à moins de 15 % d'écart de probabilité sont départagés par
   le score /19 puis par la paire historique avec le cheval de tête. Ailleurs, l'ordre du modèle n'est pas touché. */
function combinedScenario(rows19,benterRows,pairs){
if(!benterRows||benterRows.length<2)return null;
const S=new Map(rows19.map(r=>[r.n,r.tot])),B=benterRows.slice().sort((a,b)=>b.p-a.p).slice(0,Math.min(8,benterRows.length));
const lift=(a,b)=>{const x=pairs[Math.min(a,b)+"-"+Math.max(a,b)];return x&&x[1]>=5?x[0]/x[1]:1};
const o=B.map(r=>({n:r.n,p:r.p})),swaps=[];
for(let i=0;i<Math.min(4,o.length-1);i++){const a=o[i],b=o[i+1];if(b.p<a.p*0.85)continue;
const head=i===0?null:o[0].n,sa=(S.get(a.n)||0)+(head&&lift(head,a.n)>1.2?1:0),sb=(S.get(b.n)||0)+(head&&lift(head,b.n)>1.2?1:0);
if(sb>sa){o[i]=b;o[i+1]=a;swaps.push(b.n+" > "+a.n)}}
const top=o[0].n,cand=o.slice(1,5).map(r=>({n:r.n,lift:lift(top,r.n)})).filter(x=>x.lift>1).sort((a,b)=>b.lift-a.lift);
return {order:o.slice(0,5).map(r=>r.n),swaps,partner:cand[0]||null}}
function equationMarkup(c,d,model,benterRows){
const rs=(c.runners||[]).filter(x=>!x.np).map(toModel);if(rs.length<2)return "";
const k=dateKeys(d),rows=rs.map(r=>score19(r,d)).sort((a,b)=>b.tot-a.tot||a.n-b.n);
const P=new Map((benterRows||[]).map(r=>[r.n,r.p]));
const disc=String(c.disc||""),nums=model&&model.numbers&&model.numbers[disc]||{},pairs=model&&model.pairs&&model.pairs[disc]||{};
const idx=n=>{const x=nums[n];return x&&x[1]>0?x[0]/x[1]:null};
const dg=d.replace(/-/g,"").split(""),dsum=dg.join("+")+" = "+dg.reduce((a,x)=>a+ +x,0);
let h='<details class="bp-why" open><summary>'+E(L("Numerological equation (gematria /19) and number history","Équation numérologique (gématrie /19) et historique des numéros"))+'</summary>'+
'<p class="why">'+E(L("Date ","Date ")+d.split("-").reverse().join("/")+" : "+dsum+" → "+k.root+L(" · day "," · jour ")+(+d.slice(8))+" → "+redN(+d.slice(8))+L(" · month "," · mois ")+(+d.slice(5,7))+" → "+redN(+d.slice(5,7))+L(" → date keys "," → clés du jour ")+[...k.set].sort((a,b)=>a-b).join(", ")+". "+
L("Each name (horse, driver, trainer) is computed in 6 systems (ordinal, reduction, reverse, Sumerian, Pythagorean, Chaldean); a value scores when it reduces to a key; +1 if the number reduces to a key.","Chaque nom (cheval, driver, entraîneur) est calculé sur 6 systèmes (ordinal, réduction, inversé, sumérien, pythagoricien, chaldéen) ; une valeur compte quand elle se réduit à une clé ; +1 si le numéro se réduit à une clé."))+'</p>'+
'<div class="bk-table-wrap"><table class="calib bk-table"><thead><tr><th>'+E(L("No.","N°"))+'</th><th>'+E(L("Horse (ordinal)","Cheval (ordinal)"))+'</th><th>'+E(L("Horse","Cheval"))+'</th><th>'+E(L("Driver/jockey","Driver/jockey"))+'</th><th>'+E(L("Trainer","Entraîneur"))+'</th><th>'+E(L("No.","N°"))+'</th><th>/19</th><th>Benter</th><th>'+E(L("No. history","Historique n°"))+'</th></tr></thead><tbody>'+
rows.map((r,i)=>{const ix=idx(r.n);return '<tr'+(i===0||r.tot===rows[0].tot?' class="bk-bet"':"")+'><td>'+r.n+'</td><td style="text-align:left">'+E(r.name)+(r.ord?' <small>('+r.ord+" → "+redN(r.ord)+')</small>':"")+'</td><td>'+r.hc+'/6</td><td style="text-align:left">'+E(r.j)+" "+r.hj+'/6</td><td style="text-align:left">'+E(r.t)+" "+r.ht+'/6</td><td>'+(r.hn?"✓":"–")+'</td><td><b>'+r.tot+'</b></td><td>'+(P.has(r.n)?pct(P.get(r.n)):"—")+'</td><td>'+(ix==null?"—":"×"+num(ix,2))+'</td></tr>'}).join("")+
'</tbody></table></div>';
// paires historiques parmi les partants de la course
const run=rs.map(r=>r.n).sort((a,b)=>a-b),pl=[];
for(let i=0;i<run.length;i++)for(let j=i+1;j<run.length;j++){const x=pairs[run[i]+"-"+run[j]];if(x&&x[1]>=5)pl.push({p:run[i]+"–"+run[j],o:x[0],e:x[1],lift:x[0]/x[1]})}
pl.sort((a,b)=>b.lift-a.lift);
if(pl.length)h+='<p class="why"><b>'+E(L("Number pairs most often in the first 2 ("+disc+"): ","Paires de numéros le plus souvent dans les 2 premiers ("+disc+") : "))+'</b>'+E(pl.slice(0,5).map(x=>x.p+" ×"+num(x.lift,2)+" ("+x.o+L(" times, "," fois, ")+num(x.e,1)+L(" expected)"," attendues)")).join(" · "))+'</p>';
h+='<p class="why">'+E(L("“No. history” = wins of this number in "+disc+" / wins expected by chance (×1.00 = normal); it reflects the starting position and is already almost fully priced by the odds. Pairs: the most frequent pairs of one period do not repeat in the next (×1.4–2.5 then ×1.15), so they are chance. ","« Historique n° » = victoires de ce numéro en "+disc+" / victoires attendues au hasard (×1,00 = normal) ; cela reflète la position de départ et c’est déjà presque entièrement dans les cotes. Paires : les paires les plus fréquentes d’une période ne se répètent pas sur la suivante (×1,4 à 2,5 puis ×1,15) : c’est du hasard. ")+MEASURED.horseNum())+'</p></details>';
// scénario combiné : ordre du modèle, départagé par numérologie et paires seulement là où le modèle hésite
const sc=combinedScenario(rows,benterRows,pairs);
if(sc)h+='<p class="why"><b>'+E(L("Combined scenario (model + numerology + pairs): ","Scénario combiné (modèle + numérologie + paires) : "))+'</b>'+E(sc.order.join(" – "))+(sc.swaps.length?E(L(" · tie-breaks: "," · départages : ")+sc.swaps.join(", ")):E(L(" · same as the model (no close call)"," · identique au modèle (aucun écart serré)")))+(sc.partner?'<br>'+E(L("Best historical partner of no. "+sc.order[0]+": no. "+sc.partner.n+" (×"+num(sc.partner.lift,2)+" in the first 2)","Meilleur partenaire historique du n° "+sc.order[0]+" : n° "+sc.partner.n+" (×"+num(sc.partner.lift,2)+" dans les 2 premiers)")):"")+'</p>'+
'<p class="why">'+E(L("Measured on 4,951 races: when the two favourites are close, breaking the tie by numerology finds the winner 21.4% of the time vs 20.6% for the model alone (967 races) — no loss, no proven gain. Numerology alone: 10.4% vs 9.7% at random. The $ bet stays on the model.",
"Mesuré sur 4 951 courses : quand les deux favoris sont serrés, départager par la numérologie trouve le gagnant 21,4 % du temps contre 20,6 % pour le modèle seul (967 courses) : pas de perte, pas de gain prouvé. Numérologie seule : 10,4 % contre 9,7 % au hasard. Le pari $ reste celui du modèle."))+'</p>';
return h}
/* Onglet Sports : prédiction de chaque match chargé (sports sans nul), avec la réussite mesurée. */
async function sportsPred(ms,d){
let box=document.getElementById("sppred");
if(!box){box=document.createElement("div");box.id="sppred";const st=document.getElementById("spst");if(!st)return;st.after(box)}
box.innerHTML="";
const NP=window.NumberReaderPredict;if(!NP||!NP.winPredictor||!P||!ms||!ms.length)return;
const W=await NP.winPredictor(d);
const rows=ms.map(m=>({m,r:W.predict(m.lg,m.h,m.a)})).filter(o=>o.r).sort((a,b)=>Math.max(b.r.p,1-b.r.p)-Math.max(a.r.p,1-a.r.p));
if(!rows.length)return;
const cls=r=>!r.reliable||!r.measured?"conf-lo":r.measured.rate>=0.8?"conf-hi":r.measured.rate>=MIN_RATE?"conf-mid":"conf-lo";
const sp=rows[0].r.sport;
const teams=[...new Set(rows.flatMap(({m})=>[m.h,m.a]))].sort((a,b)=>a.localeCompare(b));
let TM=(document.getElementById("sp-tm")||{}).value||"all";
const render=()=>{
const list=rows.filter(({m})=>TM==="all"||m.h===TM||m.a===TM);
box.innerHTML='<h3>'+E(L("Model prediction","Prédiction du modèle"))+'</h3><p class="why">'+E(L("Elo win/loss model learnt from past results. “Right X%” is how often it was right at that confidence level (measured on past matches, each predicted before it was played)."+(sp?" Whole sport: "+pct(sp.rate)+" winners found.":""),
"Modèle Elo victoire/défaite appris sur les anciens résultats. « Réussi X % » indique combien de fois il avait raison à ce niveau de confiance (mesuré sur les matchs passés, chacun prédit avant d’être joué)."+(sp?" Sur tout ce sport : "+pct(sp.rate)+" de vainqueurs trouvés.":"")))+'</p>'+
'<div class="toolbar"><div><label for="sp-tm">'+E(L("Team","Équipe"))+'</label><select id="sp-tm"><option value="all">'+E(L("All teams","Toutes les équipes"))+' ('+teams.length+')</option>'+teams.map(t=>'<option value="'+E(t)+'"'+(t===TM?" selected":"")+'>'+E(t)+'</option>').join("")+'</select></div></div>'+
'<ul class="bp-list">'+
list.map(({m,r})=>{const fav=r.p>=0.5?m.h:m.a,p=Math.max(r.p,1-r.p),c=cls(r),best=c!=="conf-lo"&&r.measured.rate>=MIN_RATE;
const res=NP.resultOf(m),ok=res<0?"":' · <span class="'+((res===0)===(r.p>=0.5)?"hit":"miss")+'">'+E(m.hs+"–"+m.as+((res===0)===(r.p>=0.5)?" ✓":" ✗"))+'</span>';
return '<li class="'+c+'">'+(best?'<span class="bp-sign">$</span>':"")+'<b>'+E(m.h+" v "+m.a)+'</b>'+(m.comp?' <span class="pred-src">'+E(m.comp)+'</span>':"")+
'<div class="call"><span class="'+c+'">'+E(L(fav+" to win",fav+" gagne")+" · "+pct(p))+'</span><span class="pred-src">'+E(r.reliable&&r.measured?L("right ","réussi ")+pct(r.measured.rate)+ciTxt(r.measured.rate,r.measured.n)+L(" of the time"," du temps"):L("few past matches: unreliable","peu de matchs connus : peu fiable"))+'</span>'+ok+'</div></li>'}).join("")+'</ul>';
const s=document.getElementById("sp-tm");if(s)s.onchange=()=>{TM=s.value;render()};};
render()}
window.NumberReaderBest={sportsPred,equationMarkup,score19,npLine,nonRunners,compareMarkup,VALUE_EDGE,confClass,legend,explain,sportsPicks,sportItem,bestOf,bestHorse,horseLine,toModel,loadModel,racesFile,openRace,addDays,lgName};

/* ===== Rendu ===== */
let RUN=0;
async function renderSports(){
const run=++RUN,d=keys().d,so=$("bp-sports-out");if(!so)return;
so.innerHTML='<p class="why">'+E(L("Calculating…","Calcul…"))+'</p>';
const s=await sportsPicks(d).then(l=>sportsMarkup(l,d)).catch(e=>'<p class="why">'+E(L("Could not compute the picks: ","Impossible de calculer les picks : ")+(e.message||e))+'</p>');
if(run!==RUN)return;so.innerHTML=s}
let RUNH=0;
async function renderHorses(){
const run=++RUNH,d=keys().d,ho=$("bp-horses-out");if(!ho)return;
ho.innerHTML='<p class="why">'+E(L("Calculating…","Calcul…"))+'</p>';
const h=await horsesMarkup(d).catch(e=>'<p class="why">'+E(L("Could not load the races: ","Impossible de charger les courses : ")+(e.message||e))+'</p>');
if(run!==RUNH)return;ho.innerHTML=h;
const day=DAY;ho.querySelectorAll(".bp-go").forEach(b=>b.onclick=()=>openRace(day,+b.dataset.u,+b.dataset.c))}
function renderActive(){if(!sec.classList.contains("hide"))renderSports();if(!sech.classList.contains("hide"))renderHorses()}
$("date").addEventListener("change",renderActive);
["lang-en","lang-fr"].forEach(id=>{const b=$(id);if(b)b.addEventListener("click",()=>{shell();renderActive()})});
loadModel();
})();
