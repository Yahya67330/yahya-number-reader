/* rivalry-auto.js : l'onglet Rivalité liste automatiquement les matchs du jour et calcule leur historique */
(function(){
const $=id=>document.getElementById(id);
if(!$("rvsel")||typeof RIV0==="undefined"||typeof fillRiv!=="function")return;
const FR=()=>document.documentElement.lang==="fr";
const L=(en,fr)=>FR()?fr:en;
const tick=()=>new Promise(r=>setTimeout(r,0));
const eq=(x,y)=>!!x&&!!y&&(x===y||x.includes(y)||y.includes(x));
const lgn=c=>(LGS.find(l=>l[0]===c)||[])[1]||({nba:"NBA",nhl:"NHL",mlb:"MLB",nfl:"NFL",vbw:"NCAA Volleyball (W)",vbm:"NCAA Volleyball (M)",vbiw:"Volleyball FIVB (W)",vbim:"Volleyball FIVB (M)",rtop14:"Top 14",rccup:"Champions Cup",rchal:"Challenge Cup",r6n:"Six Nations",rprem:"Premiership Rugby",rurc:"United Rugby Championship",rtest:"Rugby Tests",rwc:"Rugby World Cup"})[c]||String(c||"").toUpperCase();
let AUTO=0,BUSY=false,DONE=false;
function build(m,pool,d){
const h=m.h,a=m.a,nh=nrm(h),na=nrm(a);
const rows=pool.filter(x=>x.d<d&&((eq(x.nh,nh)&&eq(x.na,na))||(eq(x.nh,na)&&eq(x.na,nh))));
let aw=0,dd=0,bw=0,last=null,bA=null,bB=null,most=null;const lg={};
const txt=r=>r.h+" "+r.hs+"–"+r.as+" "+r.a;
rows.forEach(r=>{
const fa=eq(r.nh,nh),ga=fa?r.hs:r.as,gb=fa?r.as:r.hs,mg=ga-gb,c=lg[r.lg]||(lg[r.lg]=[lgn(r.lg),0,0,0,0]);
c[1]++;
if(mg>0){aw++;c[2]++;if(!bA||mg>bA.m)bA={m:mg,r}}else if(mg<0){bw++;c[4]++;if(!bB||-mg>bB.m)bB={m:-mg,r}}else{dd++;c[3]++}
if(!most||r.hs+r.as>most.hs+most.as)most=r;
if(!last||r.d>last.d)last=r});
const o={a:h,b:a,total:rows.length,aw,d:dd,bw,auto:true};
if(last){o.last=last.d;o.facts=[];
if(bA)o.facts.push([L("Largest win for ","Plus large victoire de ")+h,txt(bA.r),bA.r.d]);
if(bB)o.facts.push([L("Largest win for ","Plus large victoire de ")+a,txt(bB.r),bB.r.d]);
o.facts.push([L("Most goals","Plus de buts"),txt(most),most.d],[L("Latest meeting","Dernière rencontre"),txt(last),last.d]);
o.comps=Object.values(lg)}
return o}
async function sync(){
if(BUSY)return;BUSY=true;
const d=keys().d;
let fx=[],hi=[];
try{fx=(await loadLocalFixtureSources()).matches}catch(e){}
try{hi=await loadHist()}catch(e){}
const pool=fx.filter(m=>m.st==="post"&&Number.isFinite(m.hs)&&Number.isFinite(m.as)).map(m=>({d:m.date,h:m.h,a:m.a,hs:m.hs,as:m.as,lg:m.lg}))
.concat(hi.map(r=>({d:r[0],h:r[2],a:r[3],hs:r[4],as:r[5],lg:r[1]})));
pool.forEach(x=>{x.nh=nrm(x.h);x.na=nrm(x.a)});
const today=fx.filter(m=>m.date===d&&m.st!=="off"&&["nba","nhl","mlb","nfl","vbw","vbm","vbiw","vbim","rtop14","rccup","rchal","r6n","rprem","rurc","rtest","rwc"].indexOf(m.lg)<0).sort((x,y)=>lgn(x.lg).localeCompare(lgn(y.lg))||String(x.t||"").localeCompare(String(y.t||"")));
const autos=[];
for(let i=0;i<today.length;i++){if(i%5===4)await tick();autos.push(build(today[i],pool,d))}
for(let i=RIV0.length-1;i>=0;i--)if(!RIV0[i].a||RIV0[i].auto||RIV0[i].a==="Arsenal")RIV0.splice(i,1);   // retire les anciens matchs du jour et l'ancien match Arsenal v Manchester City
if(!autos.length)autos.push({a:L("No game today","Aucun match aujourd'hui"),b:"—",total:0,aw:0,d:0,bw:0,auto:true});
RIV0.unshift(...autos);AUTO=autos.length;
const keep=$("rvsel").value;
fillRiv(0);
const lb=document.querySelector('label[for="rvsel"]');
if(lb)lb.textContent=AUTO?L("Today's games (rivalry history computed automatically)","Matchs du jour (historique calculé automatiquement)"):L("Rivalry","Rivalité");
$("rvhome").value="a";renderRiv();
DONE=true;BUSY=false}
$("rvsel").onchange=()=>{if(+$("rvsel").value<AUTO)$("rvhome").value="a";renderRiv()};
document.getElementById("date").addEventListener("change",()=>{DONE=false;sync()});
$("t-r").addEventListener("click",()=>{if(!DONE)sync()});
setTimeout(sync,1500);
})();
