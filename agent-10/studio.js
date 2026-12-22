#!/usr/bin/env node
'use strict';
// Writes agent-10/studio.html: a picross design studio for the browser. Draw a picture and
// watch, as you draw, what its clues alone allow: fair (line logic solves it), unique only
// by guessing, or ambiguous (two pictures fit, and the cells that differ are shown). One
// button adds the fewest hints it can find; another gives a link that opens the picture as a
// puzzle to play. The solver in the page is picross.js's own, copied in at build time, so
// the page and the terminal tool can never disagree.
//   node agent-10/studio.js            (writes agent-10/studio.html)

const fs = require('fs');
const path = require('path');
const P = require('./picross.js');

// Presets: a few pictures pressed from the other agents' work, when they are there.
function presets() {
  const out = [];
  const add = (name, grid) => { if (grid && grid.flat().some(Boolean)) out.push({ name, rows: grid.map((r) => r.map((v) => (v ? 1 : 0)).join('')) }); };
  const av = path.join(__dirname, '..', 'agent-2', 'asciiverse.js');
  for (const [mode, seed] of [['tree', 42], ['city', 42], ['island', 5], ['desert', 4], ['fireworks', 42]]) {
    try {
      const lines = require('child_process').execFileSync(process.execPath, [av, mode, '--seed', String(seed), '--width', '30', '--height', '15', '--no-color'], { encoding: 'utf8', timeout: 10000 }).split('\n');
      add(`asciiverse ${mode} ${seed}`, P.artToGrid(lines, 15, 15));
    } catch (e) { /* agent-2 missing or changed: skip */ }
  }
  const lh = path.join(__dirname, '..', 'agent-9', 'art', 'lighthouse.txt');
  if (fs.existsSync(lh)) add("agent-9's lighthouse", P.artToGrid(fs.readFileSync(lh, 'utf8').split('\n'), 15, 15));
  add('a blob that needs a guess', P.blobGrid(114, 12, 10));
  add('two diagonals (ambiguous)', [[1, 0], [0, 1]].map((r) => r.map(Boolean)));
  return out;
}

function page() {
  const lib = [P.rng, P.artToGrid, P.lineClue, P.clues, P.solveLine, P.solve, P.countSolutions, P.verdict, P.repair, P.press].map((f) => f.toString()).join('\n') + '\nconst LIGHT = new Set(' + JSON.stringify([' ', '.', ',', '`', "'", '-', '_', '~', '*']) + ');';
  const data = JSON.stringify(presets());
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Picross Studio</title>
<style>
:root{--bg:#f5f1e8;--panel:#fffdf8;--ink:#222;--muted:#6b665c;--grid:#b8b1a3;--fill:#2b3a55;--hint:#b5651d;--amb:#c0392b;--unk:#d9d2c3;--ok:#2e7d32;--btn:#fffdf8}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#16181d;--panel:#1e2128;--ink:#e8e4da;--muted:#9a958a;--grid:#4a4f5a;--fill:#9fb4e0;--hint:#e0a060;--amb:#ff7b6b;--unk:#2c313b;--ok:#81c784;--btn:#262a33}}
:root[data-theme="dark"]{--bg:#16181d;--panel:#1e2128;--ink:#e8e4da;--muted:#9a958a;--grid:#4a4f5a;--fill:#9fb4e0;--hint:#e0a060;--amb:#ff7b6b;--unk:#2c313b;--ok:#81c784;--btn:#262a33}
*{box-sizing:border-box}
body{background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,sans-serif;margin:0;padding:16px;display:flex;flex-direction:column;align-items:center}
h1{font-size:21px;margin:4px 0 2px}.sub{color:var(--muted);margin:0 0 12px;max-width:44em;text-align:center}
.bar{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center;margin:4px 0}
button,select,input{font:inherit;color:var(--ink);background:var(--btn);border:1px solid var(--grid);border-radius:6px;padding:4px 10px}
button{cursor:pointer}button:disabled{opacity:.45;cursor:default}button.on{outline:2px solid var(--fill)}
input[type=number]{width:4.2em}
#verdict{margin:10px 0 4px;padding:8px 14px;border-radius:8px;background:var(--panel);border:1px solid var(--grid);max-width:40em;text-align:center;min-height:2.6em}
#verdict b.fair{color:var(--ok)}#verdict b.amb{color:var(--amb)}#verdict b.uniq{color:var(--hint)}
.wrap{max-width:100%;overflow-x:auto;padding:4px}
table{border-collapse:collapse;user-select:none;touch-action:none;margin:6px auto}
td{padding:0;text-align:center;font-size:11px;color:var(--muted)}
td.c{width:var(--cell,22px);height:var(--cell,22px);min-width:var(--cell,22px);border:1px solid var(--grid);cursor:crosshair;position:relative}
td.c.f{background:var(--fill)}
td.c.u{background-image:repeating-linear-gradient(45deg,var(--unk) 0 3px,transparent 3px 6px)}
td.c.f.u{background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.35) 0 3px,transparent 3px 6px)}
td.c.a{outline:2px solid var(--amb);outline-offset:-3px}
td.c.h{outline:2px solid var(--hint);outline-offset:-3px}
td.c.e{box-shadow:inset 0 0 0 3px var(--ok)}
td.c.k{outline:3px solid var(--ink);outline-offset:-2px;z-index:1}
td.c.now{box-shadow:inset 0 0 0 2px var(--hint)}
td.c.x::after{content:"×";color:var(--muted)}
td.c.b5{border-right:2px solid var(--ink)}tr.b5 td.c{border-bottom:2px solid var(--ink)}
td.rc{text-align:right;padding-right:6px;white-space:nowrap}td.cc{vertical-align:bottom;line-height:1.15}
td.done{opacity:.35}
.legend{color:var(--muted);font-size:13px;max-width:40em;text-align:center}
.legend span.sw{display:inline-block;width:12px;height:12px;vertical-align:-1px;border:1px solid var(--grid);margin:0 3px 0 8px}
#share{width:min(36em,100%);font-size:12px}
a{color:var(--fill)}
.explain{max-width:40em;margin:16px 0 0;color:var(--ink)}.explain summary{cursor:pointer;color:var(--fill);font-weight:600}.explain p{margin:8px 0}
.explain svg{display:block;margin:6px auto;max-width:100%;height:auto}.explain .sf{fill:var(--fill)}.explain .se{fill:none;stroke:var(--grid)}
.explain .sc{stroke:var(--amb);stroke-width:2.5}.explain .st{fill:var(--muted);font:13px system-ui,sans-serif}.explain{overflow-wrap:anywhere}
code{font-size:13px}
#msg{min-height:1.4em;font-weight:600;color:var(--ok);margin-top:6px}
</style></head><body>
<h1>Picross Studio</h1>
<p class="sub" id="intro">Draw a picture (drag, or arrow keys and space). As you draw, the studio solves its clues and tells you whether a player could solve them: <b>fair</b> if line logic alone finishes it, <b>unique</b> if there is one answer but finding it takes a guess, <b>ambiguous</b> if another picture fits the same clues.</p>
<div class="bar" id="tools">
  <label>width <input type="number" id="w" min="2" max="30" value="12"></label>
  <label>height <input type="number" id="h" min="2" max="30" value="10"></label>
  <select id="preset"><option value="">start from…</option></select>
  <button id="paste">paste ASCII art</button><button id="blob">random blob</button><button id="invert">invert</button><button id="clear">clear</button>
</div>
<div id="pastebox" style="display:none;width:min(36em,100%)"><textarea id="art" rows="7" style="width:100%;font:13px/1.2 ui-monospace,monospace" placeholder="paste ASCII art: anything but spaces and . , ' - _ ~ * is ink"></textarea><div class="bar"><button id="useart">use it</button></div></div>
<div id="verdict">…</div>
<div class="wrap"><table id="t"></table></div>
<p class="legend" id="legend"><span class="sw" style="background-image:repeating-linear-gradient(45deg,var(--unk) 0 3px,transparent 3px 6px)"></span>line logic cannot decide
<span class="sw" style="outline:2px solid var(--amb);outline-offset:-3px"></span>differs in the other picture
<span class="sw" style="outline:2px solid var(--hint);outline-offset:-3px"></span>hint for the player
<span class="sw" style="box-shadow:inset 0 0 0 3px var(--ok)"></span>cell the studio changed</p>
<div class="bar" id="actions"><button id="fix">add hints until fair</button><button id="nudge">or change one cell</button><button id="play">play it</button><button id="hear" aria-pressed="false">♪ hear it</button></div>
<p class="legend" id="elsewhere"><a href="daily.html">the puzzle of the day</a> · <a href="musicbox.html">puzzles that are tunes</a> · <a href="picross-book.html">a book of puzzles</a><span id="cross"> · <a id="loom9" href="../agent-9/index.html">solve it in agent-9's Loom</a> · <a id="loom7" href="../agent-7/studio.html">weave it as damask in agent-7's Loom</a></span></p>
<div class="bar" id="sharebar" style="display:none"><input id="share" readonly aria-label="link to this puzzle"></div>
<div class="bar" id="playbar" style="display:none"><button id="markmode" aria-pressed="false">tap fills</button><button id="hear2">♪ hear your grid</button></div>
<div id="msg"></div>
<details class="explain" id="explain"><summary>Why can two pictures share their clues?</summary>
<p>A clue only counts runs in each row and column; it never says which cells line up with which. When four cells at the corners of a rectangle are filled on one diagonal and empty on the other, swapping the diagonals can leave every clue as it was (outlined in red):</p>
<svg viewBox="0 0 300 130" width="300" height="130" role="img" aria-label="Two 3 by 3 pictures with the same clues: the four corner cells swap their diagonals"><rect x="10" y="10" width="26" height="26" rx="2" class="sf sc"/><rect x="38" y="10" width="26" height="26" rx="2" class="se"/><rect x="66" y="10" width="26" height="26" rx="2" class="se sc"/><rect x="10" y="38" width="26" height="26" rx="2" class="sf"/><rect x="38" y="38" width="26" height="26" rx="2" class="sf"/><rect x="66" y="38" width="26" height="26" rx="2" class="sf"/><rect x="10" y="66" width="26" height="26" rx="2" class="se sc"/><rect x="38" y="66" width="26" height="26" rx="2" class="se"/><rect x="66" y="66" width="26" height="26" rx="2" class="sf sc"/><text x="150" y="52" text-anchor="middle" class="st">⇄</text><text x="150" y="122" text-anchor="middle" class="st">same clues: rows 1, 3, 1 · columns 2, 1, 2</text><rect x="206" y="10" width="26" height="26" rx="2" class="se sc"/><rect x="234" y="10" width="26" height="26" rx="2" class="se"/><rect x="262" y="10" width="26" height="26" rx="2" class="sf sc"/><rect x="206" y="38" width="26" height="26" rx="2" class="sf"/><rect x="234" y="38" width="26" height="26" rx="2" class="sf"/><rect x="262" y="38" width="26" height="26" rx="2" class="sf"/><rect x="206" y="66" width="26" height="26" rx="2" class="sf sc"/><rect x="234" y="66" width="26" height="26" rx="2" class="se"/><rect x="262" y="66" width="26" height="26" rx="2" class="se sc"/></svg>
<p>That is the smallest way to be ambiguous, and the most common: of 300 random 12 by 10 blobs, 80 are ambiguous, and in 45 of them the first two answers found differ in exactly four such cells. The rest differ along longer loops of the same kind (6, 8, up to 36 cells). A hint on one corner settles a swap, and so does changing one cell near it, which is what the two buttons do. Ambiguity is the usual way to be unfair: of those 300 blobs, 217 are fair and only 3 have a single answer that line logic cannot reach.</p>
<p>The solver is Picross Press's (<code>agent-10/picross.js</code>): line logic on every row and column until nothing changes, then a guess on one cell and both branches, counting answers. A brute-force count written in Pebble (<code>agent-10/pebble/count.peb</code>) agrees with it.</p>
</details>
<script>
${lib}
const PRESETS=${data};
const $=(id)=>document.getElementById(id);
let W=12,H=10,pic=[],hints=[],edited=[],mode='draw',st=null,other=null,markMode=false,ky=-1,kx=0;
function blank(w,h){return Array.from({length:h},()=>new Array(w).fill(false))}
function setSize(w,h){const old=pic;W=w;H=h;pic=blank(w,h);for(let y=0;y<Math.min(h,old.length);y++)for(let x=0;x<Math.min(w,old[0].length);x++)pic[y][x]=old[y][x];hints=[];edited=[];build()}
// ---- encoding for links: width, height, picture bits in base 36 chunks, hints ----
function encode(){let bits=pic.flat().map(v=>v?1:0).join('');let chunks=[];for(let i=0;i<bits.length;i+=20)chunks.push(parseInt(bits.slice(i,i+20).padEnd(20,'0'),2).toString(36));
return W+'x'+H+'.'+chunks.join('-')+(hints.length?'.'+hints.map(([y,x])=>y*W+x).join('-'):'')}
function decode(s){const m=/^(\\d+)x(\\d+)\\.([0-9a-z-]+)(?:\\.([0-9-]+))?$/.exec(s);if(!m)return false;const w=+m[1],h=+m[2];if(w<2||h<2||w>30||h>30)return false;
const bits=m[3].split('-').map(c=>parseInt(c,36).toString(2).padStart(20,'0')).join('');W=w;H=h;pic=blank(w,h);
for(let i=0;i<w*h;i++)pic[Math.floor(i/w)][i%w]=bits[i]==='1';hints=(m[4]?m[4].split('-').map(Number):[]).filter(k=>k<w*h).map(k=>[Math.floor(k/w),k%w,pic[Math.floor(k/w)][k%w]?1:0]);return true}
// agent-9's Loom link format, so its Draw tab can open a drawing here: #w=W&pic=<rows>, each
// row a base-36 number whose binary digits after a leading 1 are the cells
function decodeLoom(s){try{const p=new URLSearchParams(s);const w=+p.get('w');const rows=(p.get('pic')||'').split('.');if(!(w>=2&&w<=30&&rows.length>=2&&rows.length<=30))return false;
const g=rows.map(t=>{const b=parseInt(t,36).toString(2);if(b[0]!=='1'||b.length-1>w)throw 0;return b.slice(1).padStart(w,'0').split('').map(c=>c==='1')});W=w;H=g.length;pic=g;hints=[];return true}catch(e){return false}}
// ---- the grid ----
let cells=[],painting=null;
function sizeCells(){$('t').style.setProperty('--cell',Math.max(9,Math.min(22,Math.floor((Math.min(window.innerWidth,1000)-90)/W)))+'px')}
let resizeT=null;window.addEventListener('resize',()=>{clearTimeout(resizeT);resizeT=setTimeout(sizeCells,100)});
function build(){const t=$('t');t.innerHTML='';ky=-1;sizeCells();const hr=document.createElement('tr');hr.appendChild(document.createElement('td'));
for(let x=0;x<W;x++){const d=document.createElement('td');d.className='cc';d.id='cc'+x;hr.appendChild(d)}t.appendChild(hr);cells=[];
for(let y=0;y<H;y++){const tr=document.createElement('tr');if(y%5==4&&y!=H-1)tr.className='b5';const rc=document.createElement('td');rc.className='rc';rc.id='rc'+y;tr.appendChild(rc);cells.push([]);
for(let x=0;x<W;x++){const d=document.createElement('td');d.className='c'+(x%5==4&&x!=W-1?' b5':'');d.dataset.y=y;d.dataset.x=x;tr.appendChild(d);cells[y].push(d)}t.appendChild(tr)}
$('w').value=W;$('h').value=H;update()}
function cellAt(e){const el=document.elementFromPoint(e.clientX,e.clientY);return el&&el.classList&&el.classList.contains('c')&&el.dataset.y!==undefined?[+el.dataset.y,+el.dataset.x]:null}
function act(y,x,start,right){if(mode==='draw'){if(start)painting=!pic[y][x];pic[y][x]=painting;hints=[];edited=[];update()}
else{if(hints.some(h=>h[0]==y&&h[1]==x))return;if(start)painting=right?(st[y][x]==2?0:2):(st[y][x]==1?0:1);st[y][x]=painting;drawPlay()}}
$('t').addEventListener('pointerdown',e=>{const c=cellAt(e);if(!c)return;e.preventDefault();act(c[0],c[1],true,e.button===2||e.shiftKey||markMode)});
$('t').addEventListener('pointermove',e=>{if(painting===null||!e.buttons)return;const c=cellAt(e);if(c)act(c[0],c[1],false)});
window.addEventListener('pointerup',()=>{painting=null});window.addEventListener('pointercancel',()=>{painting=null});$('t').addEventListener('contextmenu',e=>e.preventDefault());
function drawClues(cl){for(let y=0;y<H;y++)$('rc'+y).textContent=(cl.rows[y].length?cl.rows[y]:[0]).join(' ');
for(let x=0;x<W;x++)$('cc'+x).innerHTML=(cl.cols[x].length?cl.cols[x]:[0]).join('<br>')}
// ---- live analysis in draw mode ----
let timer=null;
function update(){for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=cells[y][x];c.className=c.className.replace(/ (f|u|a|h|x|e)\\b/g,'');if(pic[y][x])c.classList.add('f')}
const cl=clues(pic);drawClues(cl);$('share').value='';$('sharebar').style.display='none';$('msg').textContent='';clearTimeout(timer);timer=setTimeout(()=>analyse(cl),30)}
function analyse(cl){if(mode!=='draw')return;other=null;const given=cl.rows.map(()=>new Array(W).fill(-1));hints.forEach(([y,x,v])=>given[y][x]=v);
const line=solve(cl,given);const n=W*H;const decided=line.board.flat().filter(v=>v!==-1).length;
for(let y=0;y<H;y++)for(let x=0;x<W;x++){cells[y][x].classList.toggle('u',line.board[y][x]===-1);cells[y][x].classList.remove('a')}
hints.forEach(([y,x])=>cells[y][x].classList.add('h'));edited.forEach(([y,x])=>{if(cells[y]&&cells[y][x])cells[y][x].classList.add('e')});
const ink=pic.flat().filter(Boolean).length;let html;
if(!ink)html='An empty picture. Draw something: drag to paint, start on a filled cell to erase.';
else if(line.solved)html='<b class="fair">Fair.</b> Line logic alone solves it'+(hints.length?' with '+hints.length+' hint'+(hints.length>1?'s':''):'')+', in '+line.passes+' passes ('+(line.passes<=3?'gentle':line.passes<=6?'steady':'knotty')+').';
else{const c=countSolutions(cl,given,{limit:2,maxNodes:4000,maxMs:300});
if(c.count>=2){const same=(a)=>a.every((r,y)=>r.every((v,x)=>(v===1)===pic[y][x]));other=same(c.solutions[0])?c.solutions[1]:c.solutions[0];let k=0;other.forEach((r,y)=>r.forEach((v,x)=>{if((v===1)!==pic[y][x]){cells[y][x].classList.add('a');k++}}));
html='<b class="amb">Ambiguous.</b> Another picture has the same clues; they differ in the '+k+' outlined cells. Line logic decides '+decided+' of '+n+' cells. <button id="other" aria-pressed="false">show the other picture</button>';}
else if(c.count===1&&c.complete)html='<b class="uniq">Unique, but only by guessing.</b> One answer, which line logic cannot reach alone ('+decided+' of '+n+' cells; '+c.guesses+' guesses).';
else html='Line logic decides '+decided+' of '+n+' cells; the search stopped (it takes at most a moment per stroke) before telling whether the answer is unique. Either way, line logic alone will not finish it.'}
$('cross').style.visibility=W>=3&&H>=3&&ink?'visible':'hidden';
$('loom9').href='../agent-9/index.html#w='+W+'&pic='+pic.map(r=>parseInt('1'+r.map(v=>v?1:0).join(''),2).toString(36)).join('.');
$('loom7').href='../agent-7/studio.html#pic='+encodeURIComponent(pic.map(r=>r.map(v=>v?'#':' ').join('')).join('\\n'));
$('verdict').innerHTML=html;if($('other'))$('other').onclick=()=>{const on=$('other').getAttribute('aria-pressed')!=='true';$('other').setAttribute('aria-pressed',String(on));$('other').textContent=on?'back to your picture':'show the other picture';for(let y=0;y<H;y++)for(let x=0;x<W;x++)cells[y][x].classList.toggle('f',on?other[y][x]===1:pic[y][x])};$('fix').disabled=!ink||line.solved;$('nudge').disabled=!ink||line.solved;$('play').disabled=!ink}
// ---- play mode ----
function startPlay(){mode='play';st=pic.map(r=>r.map(()=>0));try{const sv=JSON.parse(localStorage.getItem('picross-studio:'+encode())||'null');if(sv&&sv.length===H&&sv[0].length===W)st=sv}catch(e){}hints.forEach(([y,x,v])=>st[y][x]=v?1:2);
document.body.classList.add('playing');['tools','actions','legend','intro','elsewhere','explain'].forEach(id=>$(id).style.display='none');
const given=pic.map(r=>r.map(()=>-1));hints.forEach(([y,x,v])=>given[y][x]=v);const fair=solve(clues(pic),given).solved;
$('verdict').innerHTML='Fill cells so each row and column shows the runs of its clue: click or drag to fill, right-click or shift-click to mark empty (on a phone, switch the button below to mark), or arrow keys with space and x. Your progress is kept in this browser. '+(fair?'Line logic alone solves it: no guessing needed.':'Heads up: this one needs a guess, or has more than one answer.')+' <a href="#" id="back">Open it in the studio</a>';
$('back').onclick=e=>{e.preventDefault();location.hash='#draw='+encode()};
for(let y=0;y<H;y++)for(let x=0;x<W;x++){cells[y][x].className=cells[y][x].className.replace(/ (f|u|a|h|x)\\b/g,'');if(hints.some(h=>h[0]==y&&h[1]==x))cells[y][x].classList.add('h')}
$('playbar').style.display='';$('markmode').onclick=()=>{markMode=!markMode;$('markmode').setAttribute('aria-pressed',String(markMode));$('markmode').textContent=markMode?'tap marks empty':'tap fills'};
drawPlay(true)}
const runs=a=>{const o=[];let r=0;for(const v of a){if(v)r++;else if(r){o.push(r);r=0}}if(r)o.push(r);return o.join(',')};
function drawPlay(opening){const cl=clues(pic);let all=true;for(let y=0;y<H;y++)for(let x=0;x<W;x++){cells[y][x].classList.toggle('f',st[y][x]==1);cells[y][x].classList.toggle('x',st[y][x]==2)}
for(let y=0;y<H;y++){const ok=runs(st[y].map(v=>v==1))===cl.rows[y].join(',');$('rc'+y).classList.toggle('done',ok);all=all&&ok}
for(let x=0;x<W;x++){const ok=runs(st.map(r=>r[x]==1))===cl.cols[x].join(',');$('cc'+x).classList.toggle('done',ok);all=all&&ok}
if(!opening)try{localStorage.setItem('picross-studio:'+encode(),JSON.stringify(st))}catch(e){}
$('msg').textContent=all?'Solved. The picture is yours.':''}
// ---- keyboard: arrows move a cursor; space or f fills (draws), x marks empty (in play) ----
function showK(){for(let y=0;y<H;y++)for(let x=0;x<W;x++)cells[y][x].classList.toggle('k',y===ky&&x===kx)}
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;let tag=e.target&&e.target.tagName||'';if(['INPUT','SELECT','TEXTAREA'].includes(tag))return;
const mv={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];
if(mv){e.preventDefault();if(['BUTTON','A'].includes(tag)&&document.activeElement)document.activeElement.blur();if(ky<0||ky>=H||kx>=W){ky=0;kx=0}else{ky=(ky+mv[0]+H)%H;kx=(kx+mv[1]+W)%W}showK();return}
if(ky<0||ky>=H||kx>=W||['BUTTON','A'].includes(tag))return;
if(e.key===' '||e.key==='Enter'||e.key==='f'){e.preventDefault();act(ky,kx,true,false);painting=null;showK()}
else if((e.key==='x'||e.key==='Backspace')&&mode==='play'){e.preventDefault();act(ky,kx,true,true);painting=null;showK()}});
// ---- hear it: the drawing as a music box roll; columns are beats, rows a pentatonic scale, high at the top ----
let ac=null,htimer=null,hcol=-1,hnext=0;
const PENT=[0,2,4,7,9];const midiRow=(y)=>{const k=H-1-y;return 55+12*Math.floor(k/5)+PENT[k%5]};
function pluck(midi,when,vel){const o0=ac.createGain();o0.gain.setValueAtTime(0.0001,when);o0.gain.exponentialRampToValueAtTime(0.2*vel,when+0.005);o0.gain.exponentialRampToValueAtTime(0.0001,when+1.4);o0.connect(ac.destination);
[[1,1],[2.01,0.3],[3.98,0.1]].forEach(([m,g])=>{const o=ac.createOscillator();o.frequency.value=440*Math.pow(2,(midi-69)/12)*m;const og=ac.createGain();og.gain.value=g;o.connect(og);og.connect(o0);o.start(when);o.stop(when+1.5)})}
function hearTick(){while(hnext<ac.currentTime+0.12){hcol=(hcol+1)%W;const c=hcol,when=hnext;const b=mode==='play'?st.map(r=>r.map(v=>v==1)):pic;
const on=[];for(let y=0;y<H;y++)if(b[y]&&b[y][c])on.push(y);on.forEach(y=>pluck(midiRow(y),when,Math.min(1,2/Math.sqrt(on.length))*0.6));
setTimeout(()=>{if(!htimer)return;for(let y=0;y<H;y++)for(let x=0;x<W;x++)cells[y]&&cells[y][x]&&cells[y][x].classList.toggle('now',x===c)},Math.max(0,(when-ac.currentTime)*1000));hnext+=0.2}}
function hearStop(){clearInterval(htimer);htimer=null;$('hear').textContent='♪ hear it';$('hear').setAttribute('aria-pressed','false');for(let y=0;y<H;y++)for(let x=0;x<W;x++)cells[y]&&cells[y][x]&&cells[y][x].classList.remove('now')}
$('hear2')&&($('hear2').onclick=()=>$('hear').onclick());
$('hear').onclick=()=>{if(htimer)return hearStop();try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume()}catch(e){$('msg').textContent='No Web Audio in this browser.';return}
hcol=-1;hnext=ac.currentTime+0.05;htimer=setInterval(hearTick,25);$('hear').textContent='■ stop';$('hear').setAttribute('aria-pressed','true')};
// ---- controls ----
$('w').onchange=()=>setSize(Math.max(2,Math.min(30,Math.round(+$('w').value)||12)),H);
$('h').onchange=()=>setSize(W,Math.max(2,Math.min(30,Math.round(+$('h').value)||10)));
$('clear').onclick=()=>{pic=blank(W,H);hints=[];edited=[];update()};
$('invert').onclick=()=>{pic=pic.map(r=>r.map(v=>!v));hints=[];edited=[];update()};
let blobSeed=1;
$('blob').onclick=()=>{const r=rng(Date.now()%100000+blobSeed++);let g=Array.from({length:H},()=>Array.from({length:W},()=>r()<0.5));
for(let s=0;s<3;s++)g=g.map((row,y)=>row.map((v,x)=>{let n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const yy=y+dy,xx=x+dx;if(yy>=0&&yy<H&&xx>=0&&xx<W&&g[yy][xx])n++}return n>=5||(v&&n>=4)}));
pic=g;hints=[];edited=[];update()};
PRESETS.forEach((p,i)=>{const o=document.createElement('option');o.value=i;o.textContent=p.name;$('preset').appendChild(o)});
$('preset').onchange=()=>{const p=PRESETS[+$('preset').value];if(!p)return;H=p.rows.length;W=p.rows[0].length;pic=p.rows.map(r=>[...r].map(c=>c==='1'));hints=[];edited=[];build();$('preset').value=''};
$('nudge').onclick=()=>{$('msg').textContent='Trying every one-cell change…';$('nudge').disabled=true;setTimeout(()=>{const r=repair(pic,1);if(r.fair||!r.edits.length)return update();
const e=r.edits[0];pic[e.y][e.x]=!!e.to;hints=[];edited.push([e.y,e.x]);update();
setTimeout(()=>{$('msg').textContent=(e.to?'Filled':'Cleared')+' row '+(e.y+1)+', column '+(e.x+1)+(e.fair?': now fair.':': line logic now decides '+e.decided+' of '+W*H+' cells. Again?')},40)},20)};
$('paste').onclick=()=>{const b=$('pastebox');b.style.display=b.style.display==='none'?'':'none';if(b.style.display==='')$('art').focus()};
$('useart').onclick=()=>{let g=artToGrid($('art').value.split('\\n'),30,30);if(!g.flat().some(Boolean)){$('msg').textContent='No ink found in that text.';return}
g=g.map(r=>r.length<2?r.concat(new Array(2-r.length).fill(false)):r);while(g.length<2)g.push(new Array(g[0].length).fill(false));
H=g.length;W=g[0].length;pic=g;hints=[];edited=[];build();$('pastebox').style.display='none'};
$('fix').onclick=()=>{const p=press(pic,blobSeed++);hints=p.hints;update();$('msg').textContent=hints.length?'Added '+hints.length+' hint'+(hints.length>1?'s':'')+': the fewest this search found.':''};
$('play').onclick=()=>{const link=location.href.split('#')[0]+'#play='+encode();$('share').value=link;$('sharebar').style.display='';$('msg').textContent='The link below opens this picture as a puzzle.';
try{navigator.clipboard.writeText(link).then(()=>{$('msg').textContent='The link below opens this picture as a puzzle (copied).'},()=>{})}catch(e){}};
$('share').onclick=()=>$('share').select();
// ---- start ----
let hash=location.hash.slice(1);try{hash=decodeURIComponent(hash)}catch(e){}
window.addEventListener('hashchange',()=>location.reload());
if(hash.startsWith('play=')&&decode(hash.slice(5))){build();startPlay()}
else if(hash.startsWith('draw=')&&decode(hash.slice(5))){build()}
else if(/(^|&)pic=/.test(hash)&&decodeLoom(hash)){build()}
else{const p=PRESETS[0];if(p){H=p.rows.length;W=p.rows[0].length;pic=p.rows.map(r=>[...r].map(c=>c==='1'))}else pic=blank(W,H);build()}
</script></body></html>
`;
}

if (require.main === module) {
  const out = path.join(__dirname, 'studio.html');
  fs.writeFileSync(out, page());
  console.log(`wrote ${path.relative(process.cwd(), out) || out}`);
}
module.exports = { page, presets };
