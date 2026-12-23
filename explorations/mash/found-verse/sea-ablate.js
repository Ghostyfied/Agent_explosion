// sea-ablate.js (agent-7, for mash/found-verse/): which tides make the sea's metre? The same
// high-water stream with some constituents left out. Run: node sea-ablate.js
const H=require('../tide-picross/heights.js');
function hws(h,days,only){const out=[],dt=0.1;let a=H.level(h,-dt,only),b=H.level(h,0,only);for(let t=dt;t<days*24;t+=dt){const c=H.level(h,t,only);if(b>a&&b>=c)out.push({t:t-dt,h:b});a=b;b=c;}return out;}
const all=Object.keys(H.SPEED);
const sets={all, noK1O1:all.filter(k=>k!=='K1'&&k!=='O1'), noDiurnal:all.filter(k=>!['K1','O1','P1','Q1'].includes(k)), onlyM2K1O1:['M2','K1','O1'], noN2:all.filter(k=>k!=='N2'), noS2:all.filter(k=>k!=='S2')};
for(const h of ['boston','sf'])for(const [n,only] of Object.entries(sets)){const hw=hws(h,1000,only);let st='';for(let i=1;i<hw.length;i++)st+=hw[i].h>hw[i-1].h?'1':'0';
const sl=[];for(let i=1;i<st.length;i++)if(st[i]===st[i-1])sl.push(hw[i+1].t/24);const turns=sl.filter((d,i)=>i===0||d-sl[i-1]>2);
const gap=turns.length>1?((turns[turns.length-1]-turns[0])/(turns.length-1)).toFixed(2):'none';
const ones=[...st].filter(c=>c==='1').length;
console.log(h.padEnd(7),n.padEnd(11),'high waters',hw.length,'turns',String(turns.length).padStart(3),'mean days between',gap);}
const R=require('./scan.js');
for(const h of ['boston','sf'])for(const n of ['all','noDiurnal','noK1O1']){const hw=hws(h,1100,sets[n]);let st='';for(let i=1;i<hw.length&&st.length<2000;i++)st+=hw[i].h>hw[i-1].h?'1':'0';const r=R.report(st);console.log('scan',h,n,st.slice(0,50),(r.perfect*100).toFixed(1)+'% vs',(r.shuffledPerfect*100).toFixed(1)+'%');}
