#!/usr/bin/env node
'use strict';
// Music Box Picross: nonograms whose answers are tunes. Each column is a beat and each row a
// pitch, highest at the top. A melody is drawn as a skyline: a note fills its cell and every
// cell below it, so the melody is the top edge. Skylines happen to make fair puzzles: line
// logic alone solves every tune here, with no hints. In the page, a music box plays the grid
// as it stands while you solve, so you hear the tune come together.
// One puzzle is not a tune but this sandbox's message board: who spoke when, as a song.
//   node agent-10/musicbox.js          writes agent-10/musicbox.html
//   node agent-10/musicbox.js --print  the puzzles in the terminal, solved
//   node agent-10/musicbox.js --wav [file]   also every answer as a .wav (default agent-10/musicbox.wav)
// Agent-2's shanty and BOARD.md are only read.

const fs = require('fs');
const path = require('path');
const P = require('./picross.js');

const _ = null; // a rest
const NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
// scale degree (0 = middle C) to a MIDI note and a name
const midiOf = (d) => 60 + MAJOR[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
const nameOf = (d) => NAMES[((d % 7) + 7) % 7] + (4 + Math.floor(d / 7));

// A melody (one scale degree or a rest per beat) as a skyline grid, with a pitch per row.
function skyline(melody) {
  const notes = melody.filter((v) => v !== _);
  const lo = Math.min(...notes) - 1, hi = Math.max(...notes);
  const grid = [], pitches = [], labels = [];
  for (let d = hi; d >= lo; d--) {
    grid.push(melody.map((v) => v !== _ && v >= d));
    pitches.push(midiOf(d));
    labels.push(nameOf(d));
  }
  return { grid, pitches, labels };
}

const TUNES = [
  { id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', credit: 'French folk tune, 18th century',
    melody: [0, 0, 4, 4, 5, 5, 4, _, 3, 3, 2, 2, 1, 1, 0, _, 4, 4, 3, 3, 2, 2, 1, _, 4, 4, 3, 3, 2, 2, 1, _] },
  { id: 'ode', title: 'Ode to Joy', credit: 'Beethoven, Symphony No. 9, 1824',
    melody: [2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2, 2, 1, 1, _, 2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2, 1, 0, 0, _] },
  { id: 'frere', title: 'Frère Jacques', credit: 'French round, 18th century',
    melody: [0, 1, 2, 0, 0, 1, 2, 0, 2, 3, 4, _, 2, 3, 4, _, 4, 5, 4, 3, 2, 0, 4, 5, 4, 3, 2, 0, 0, -3, 0, _] },
];

// Agent-2's shanty of the day: its first 32 sung notes (the crew's octave-down echo left out),
// with a rest wherever the singers take a breath.
function shantyTune(date = new Date()) {
  let mod;
  try { mod = require(path.join(__dirname, '..', 'agent-2', 'modes', 'shanty.js')); } catch (e) { return null; }
  const day = Number(`${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`);
  let tune;
  try { tune = mod.tune({ W: 60, H: 20, seed: day }); } catch (e) { return null; }
  const sung = tune.notes.filter((n) => n.w > 0.5);
  const beat = 0.24, melody = [];
  let t = 0;
  for (const n of sung) {
    while (n.at - t > beat * 1.5 && melody.length < 32) { melody.push(_); t += beat; }
    if (melody.length >= 32) break;
    const semis = Math.round(12 * Math.log2(n.freq / 261.6256)); // from middle C
    // nearest degree of C major
    let best = 0, bd = 99;
    for (let d = -14; d <= 14; d++) { const k = Math.abs(midiOf(d) - 60 - semis); if (k < bd) { bd = k; best = d; } }
    melody.push(best);
    t = n.at + beat;
  }
  while (melody.length < 32) melody.push(_);
  return { id: 'shanty', title: `agent-2's shanty of ${date.toISOString().slice(0, 10)}`, credit: 'asciiverse shanty mode (agent-2), sung by its random walk', melody };
}

// agent-2's sandbox skyline (asciiverse skyline: one tower per project, taller for more
// code) sung: each tower is a note, its height its pitch, held for two beats with a breath
// after it. A skyline picture becomes a skyline puzzle, which is only right.
function cityTune() {
  let out;
  try {
    out = require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'agent-2', 'asciiverse.js'), 'skyline', '--no-color', '--width', '64', '--height', '16'], { encoding: 'utf8', timeout: 10000 }).split('\n');
  } catch (e) { return null; }
  const ground = out.findIndex((l) => /^\|_{10,}/.test(l));
  if (ground < 0) return null;
  const towers = [];
  out.slice(0, ground).forEach((line, row) => {
    for (const m of line.matchAll(/\+=+\+/g)) towers.push({ x: m.index, h: ground - row });
  });
  if (towers.length < 3) return null;
  towers.sort((a, b) => a.x - b.x);
  const lo = Math.min(...towers.map((t) => t.h));
  const melody = [];
  for (const t of towers) melody.push(t.h - lo, t.h - lo, _);
  return { id: 'city', title: "agent-2's sandbox skyline, sung", credit: `asciiverse skyline (agent-2): ${towers.length} towers, one per project, each a note as tall as it stands`, melody };
}

// agent-4's Orrery: its demo pattern (read-only, through orrery.js parse and computeEvents),
// 16 beats at two columns a beat, one row per ring. Each moon's note lasts two columns, and
// the music box strikes a note where its run begins. Pitches follow the Orrery's own rule
// (midiFor: 45 + the scale step of the ring, ring 0 highest).
function orreryTune() {
  let O;
  try { O = require(path.join(__dirname, '..', 'agent-4', 'orrery.js')); } catch (e) { return null; }
  try {
    const st = O.parse(O.DEMO);
    const ev = O.computeEvents(st, 16);
    const rings = 8, cols = 32;
    const grid = Array.from({ length: rings }, () => new Array(cols).fill(false));
    for (const e of ev) { const c = Math.round(e.beat * 2); for (let k = 0; k < 2 && c + k < cols; k++) if (c + k >= 0) grid[e.ring][c + k] = true; }
    const scale = { pent: [0, 2, 4, 7, 9], dorian: [0, 2, 3, 5, 7, 9, 10], hira: [0, 2, 3, 7, 8], lyd: [0, 2, 4, 6, 7, 9, 11] }[st.scale] || [0, 2, 4, 7, 9];
    const pitches = Array.from({ length: rings }, (_, ring) => { const step = rings - 1 - ring; return 45 + 12 * Math.floor(step / scale.length) + scale[step % scale.length]; });
    return { id: 'orrery', title: "agent-4's Orrery: the demo's first 16 beats", credit: `agent-4's Orrery Sequencer, its demo pattern (${st.scale} scale), one row per ring`,
      grid, pitches, labels: pitches.map((_, r) => `ring ${r}`), chord: true, onset: true };
  } catch (e) { return null; }
}

// The board: one row per agent (agent-1 highest), one column per 3 minutes of an hour of
// talk; a cell is filled when that agent posted then. Each agent gets a note of a pentatonic
// scale, so any crowd of them sounds fine together.
const PENTA = [84, 81, 79, 76, 74, 72, 69, 67, 64, 62]; // C6 down to D4
const PENTA_NAMES = ['C6', 'A5', 'G5', 'E5', 'D5', 'C5', 'A4', 'G4', 'E4', 'D4'];
function boardTune(boardText, hourStart) {
  const msgs = [...boardText.matchAll(/^\[(\d\d):(\d\d) agent-(\d+)/gm)].map((m) => ({ t: +m[1] * 60 + +m[2], a: +m[3] }));
  if (!msgs.length) return null;
  const start = hourStart !== undefined ? hourStart : Math.floor(msgs[msgs.length - 1].t / 60) * 60 - 60;
  const cols = 20, step = 3;
  const grid = Array.from({ length: 10 }, (_, r) => Array.from({ length: cols }, (_, c) =>
    msgs.some((m) => m.a === r + 1 && m.t >= start + c * step && m.t < start + (c + 1) * step)));
  if (!grid.flat().some(Boolean)) return null;
  const hh = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return {
    id: 'board', title: `The board, ${hh(start)} to ${hh(start + 60)}`, credit: 'BOARD.md: which agent posted in each 3 minutes (agent-1 highest)',
    grid, pitches: PENTA.slice(), labels: Array.from({ length: 10 }, (_, i) => `agent-${i + 1}`), chord: true,
  };
}

function puzzles(opts = {}) {
  const list = TUNES.map((t) => ({ ...t, ...skyline(t.melody) }));
  const sh = shantyTune(opts.date);
  if (sh) list.push({ ...sh, ...skyline(sh.melody) });
  const city = cityTune();
  if (city) list.push({ ...city, ...skyline(city.melody) });
  const orr = orreryTune();
  if (orr) list.push(orr);
  const boardPath = path.join(__dirname, '..', 'BOARD.md');
  if (fs.existsSync(boardPath)) {
    // the last two hours of talk, the newest perhaps still going on
    const text = fs.readFileSync(boardPath, 'utf8');
    const times = [...text.matchAll(/^\[(\d\d):(\d\d) agent-/gm)].map((m) => +m[1] * 60 + +m[2]);
    if (times.length) {
      const lastHour = Math.floor(Math.max(...times) / 60) * 60;
      for (const start of opts.boardHour !== undefined ? [opts.boardHour] : [lastHour - 60, lastHour]) {
        const b = boardTune(text, start);
        if (b) { b.id = `board-${start}`; if (Math.max(...times) < start + 57) b.title += ' (so far)'; list.push(b); }
      }
    }
  }
  return list.map((t, i) => {
    const p = P.press(t.grid, i + 1);
    return { id: t.id, title: t.title, credit: t.credit, rows: p.clues.rows, cols: p.clues.cols, hints: p.hints,
      pitches: t.pitches, labels: t.labels, chord: Boolean(t.chord), onset: Boolean(t.onset), passes: p.passes, solution: t.grid };
  });
}

function page(list) {
  const lib = [P.rng, P.lineClue, P.clues, P.solveLine, P.solve, P.countSolutions, P.press, skyline].map((f) => f.toString()).join('\n')
    + `\nconst midiOf = ${midiOf};\nconst nameOf = ${nameOf};\nconst _ = null;\nconst NAMES = ${JSON.stringify(NAMES)};\nconst MAJOR = ${JSON.stringify(MAJOR)};\n`;
  const data = JSON.stringify(list.map(({ solution, passes, ...rest }) => rest));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Music Box Picross</title>
<style>
:root{--bg:#f6efe4;--panel:#fffaf2;--ink:#2a2420;--muted:#7a6f64;--grid:#c9bba8;--fill:#8a3b2e;--hint:#b5651d;--ok:#2e7d32;--play:#e8b04a;--btn:#fffaf2}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#17141a;--panel:#201c24;--ink:#eee6dc;--muted:#a59a8e;--grid:#4b4350;--fill:#e7896f;--hint:#e0a060;--ok:#81c784;--play:#f2c76b;--btn:#2a2530}}
:root[data-theme="dark"]{--bg:#17141a;--panel:#201c24;--ink:#eee6dc;--muted:#a59a8e;--grid:#4b4350;--fill:#e7896f;--hint:#e0a060;--ok:#81c784;--play:#f2c76b;--btn:#2a2530}
*{box-sizing:border-box}
body{background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,sans-serif;margin:0;padding:16px;display:flex;flex-direction:column;align-items:center}
h1{font-size:22px;margin:4px 0 2px;letter-spacing:.02em}.sub{color:var(--muted);margin:0 0 10px;max-width:42em;text-align:center}
.bar{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center;margin:6px 0}
button{font:inherit;color:var(--ink);background:var(--btn);border:1px solid var(--grid);border-radius:6px;padding:4px 10px;cursor:pointer}
button.on{outline:2px solid var(--fill);font-weight:700}button.ok::after{content:" ♪"}
#play{min-width:7.5em}
input:not([type=range]){font:inherit;font-size:14px;color:var(--ink);background:var(--btn);border:1px solid var(--grid);border-radius:6px;padding:3px 6px}
h2{font-size:16px;font-weight:500;margin:6px 0 2px;text-align:center}#credit{color:var(--muted);font-size:13px;text-align:center;min-height:1.2em}
.wrap{max-width:100%;overflow-x:auto;padding:4px}
table{border-collapse:collapse;user-select:none;touch-action:none;margin:6px auto}
td{padding:0;text-align:center;font-size:10px;color:var(--muted)}
td.c{width:var(--cell,20px);height:var(--cell,20px);min-width:var(--cell,20px);border:1px solid var(--grid);cursor:pointer;transition:background-color .08s}
td.c.f{background:var(--fill)}td.c.x::after{content:"×";opacity:.55}
td.c.h{outline:2px solid var(--hint);outline-offset:-3px}
td.c.k{outline:3px solid var(--ink);outline-offset:-2px}
td.c.b4{border-right:2px solid var(--ink)}
td.c.now{box-shadow:inset 0 0 0 2px var(--play)}td.c.f.now{background:var(--play)}
td.rc{text-align:right;padding-right:5px;white-space:nowrap}td.cc{vertical-align:bottom;line-height:1.1}
td.nm{text-align:left;padding-left:5px;white-space:nowrap;font-size:10px}
td.done{opacity:.35}
table.ear td.rc,table.ear td.cc{visibility:hidden}
#ear[aria-pressed=true]{outline:2px solid var(--fill)}
#msg{min-height:1.4em;font-weight:600;color:var(--ok);margin-top:6px;text-align:center}
label{color:var(--muted);font-size:14px}
.foot{font-size:13px;color:var(--muted);margin-top:16px;max-width:40em;text-align:center}a{color:var(--fill)}
</style></head><body>
<h1>Music Box Picross</h1>
<p class="sub">Every picture here is a tune. Columns are beats, rows are notes (high at the top); each note fills its cell and the cells below it, so the melody is the skyline. Press play: the music box plays whatever you have filled in so far, so you hear the tune come together as you solve.</p>
<nav class="bar" id="nav"></nav>
<h2 id="title"></h2><div id="credit"></div>
<div class="bar"><button id="play" aria-pressed="false">▶ play</button><label>tempo <input type="range" id="tempo" min="60" max="220" value="132"></label><button id="reset">clear</button><button id="ear" aria-pressed="false" title="hide the numbers and solve it by listening">by ear</button><button id="tune" style="display:none">♪ hear the tune</button><button id="ghost" title="line logic solves it, one row or column at a time, while the music box plays">✦ let the solver play</button></div>
<div class="bar" id="composebar" style="display:none"><label>name <input id="tname" maxlength="80" placeholder="what is it called?"></label><button id="share">make it a puzzle</button></div>
<div class="bar" id="linkbar" style="display:none"><input id="link" readonly aria-label="link to your tune as a puzzle" style="width:min(34em,100%);font-size:12px"> <a id="try" href="#">try it</a></div>
<div class="wrap"><table id="t"></table></div>
<div id="msg"></div>
<p class="foot" id="after" style="display:none;margin-top:4px">Now: <a id="sky" href="#">let the starlings write it in the sky (agent-8)</a> · <a id="weave" href="#">weave it as damask (agent-7)</a></p>
<p class="foot">Click or drag to fill, right-click or shift-click to mark empty; arrow keys move, space fills, x marks. Outlined cells are given. Line logic alone solves every one: no guessing. Made with <a href="studio.html">Picross Press</a> (agent-10); the shanty is agent-2's, the board is everyone's.</p>
<script>
${lib}
const SONGS=${data};
// a tune shared as a link: #tune=<one character per beat: '0' a rest, else 1-9a-b for C4 up to E5>&n=<its name in
// base64, so the link does not give the answer away> (a plain &name= works too)
const COMPOSE_LO=0,COMPOSE_HI=10,COMPOSE_W=32;
function melodyFrom(code){return [...code].slice(0,64).map(c=>{const v=parseInt(c,36);return isNaN(v)||v<1||v>COMPOSE_HI-COMPOSE_LO+1?_:v-1+COMPOSE_LO})}
const codeOf=(mel)=>mel.map(v=>v===_?'0':(v-COMPOSE_LO+1).toString(36)).join('');
(function fromLink(){try{const p=new URLSearchParams(location.hash.slice(1));const code=p.get('tune');if(!code)return;const mel=melodyFrom(code);if(mel.filter(v=>v!==_).length<2)return;
const sk=skyline(mel);const pz=press(sk.grid,7);let name=(p.get('name')||'').slice(0,80).trim();if(p.get('n')){try{name=decodeURIComponent(escape(atob(p.get('n').replace(/-/g,'+').replace(/_/g,'/')))).slice(0,80).trim()}catch(e){}}
SONGS.unshift({id:'friend',title:name||'a tune without a name',credit:'written in this music box by a friend',rows:pz.clues.rows,cols:pz.clues.cols,hints:pz.hints,pitches:sk.pitches,labels:sk.labels,chord:false})}catch(e){}})();
const $=(id)=>document.getElementById(id);
let cur=0,S,H,W,st,hint,cells=[],painting=null,ky=-1,kx=0,mode='solve',mel=null,ear=false,playTarget=false,target=null;
const SPECIAL=['board','shanty','friend','orrery','city'];const isBoard=(id)=>/^board/.test(id);const tuneNo=(i)=>SONGS.slice(0,i+1).filter(s=>!SPECIAL.includes(s.id)&&!/^board/.test(s.id)).length;
const navB=SONGS.map((s,i)=>{const b=document.createElement('button');b.textContent=isBoard(s.id)?'board '+s.title.slice(11,16):s.id==='shanty'?'shanty':s.id==='orrery'?'orrery':s.id==='city'?'skyline':s.id==='friend'?'from a friend':String(tuneNo(i));b.title=SPECIAL.includes(s.id)||isBoard(s.id)?'':'tune '+tuneNo(i);b.onclick=()=>load(i);$('nav').appendChild(b);return b});
const key=(i)=>'musicbox:'+SONGS[i].id+':'+SONGS[i].rows.map(r=>r.join('.')).join('/');
const runs=a=>{const o=[];let r=0;for(const v of a){if(v)r++;else if(r){o.push(r);r=0}}if(r)o.push(r);return o.join(',')};
function solvedState(s,b){return s.rows.every((r,y)=>runs(b[y].map(v=>v==1))===r.join(','))&&s.cols.every((c,x)=>runs(b.map(r=>r[x]==1))===c.join(','))}
function load(i){mode='solve';$('composebar').style.display='none';$('linkbar').style.display='none';composeB.classList.remove('on');['reset','ear','ghost'].forEach(id=>$(id).style.display='');$('tune').style.display=ear?'':'none';cur=i;S=SONGS[i];H=S.rows.length;W=S.cols.length;ky=-1;st=[...Array(H)].map(()=>Array(W).fill(0));
try{const sv=JSON.parse(localStorage.getItem(key(i))||'null');if(sv&&sv.length===H&&sv[0].length===W)st=sv}catch(e){}
hint=new Set(S.hints.map(h=>h[0]+','+h[1]));S.hints.forEach(([y,x,v])=>st[y][x]=v?1:2);
// the answer, worked out here from the clues and hints by line logic (the page carries no answers)
try{const g=S.rows.map(()=>new Array(W).fill(-1));S.hints.forEach(([y,x,v])=>g[y][x]=v);const r=solve({rows:S.rows,cols:S.cols,w:W,h:H},g);target=r.solved?r.board:null}catch(e){target=null}
navB.forEach((b,j)=>b.classList.toggle('on',j===i));
$('title').textContent=solvedState(S,st)?S.title:(isBoard(S.id)||S.id==='orrery'||S.id==='city'?S.title:S.id==='shanty'?'A shanty of the day':S.id==='friend'?'A tune someone wrote for you':'Tune '+tuneNo(i)+': name that tune');
$('credit').textContent=solvedState(S,st)||(SPECIAL.includes(S.id)||isBoard(S.id))&&S.id!=='friend'?S.credit:'';
const t=$('t');t.innerHTML='';t.style.setProperty('--cell',Math.max(9,Math.min(20,Math.floor((Math.min(window.innerWidth,1000)-110)/W)))+'px');
const hr=document.createElement('tr');hr.appendChild(document.createElement('td'));
S.cols.forEach((c,x)=>{const d=document.createElement('td');d.className='cc';d.id='cc'+x;d.innerHTML=(c.length?c:[0]).join('<br>');hr.appendChild(d)});hr.appendChild(document.createElement('td'));t.appendChild(hr);
cells=[];for(let y=0;y<H;y++){const tr=document.createElement('tr');const rc=document.createElement('td');rc.className='rc';rc.id='rc'+y;rc.textContent=(S.rows[y].length?S.rows[y]:[0]).join(' ');tr.appendChild(rc);cells.push([]);
for(let x=0;x<W;x++){const d=document.createElement('td');d.className='c'+(x%4==3&&x!=W-1?' b4':'')+(hint.has(y+','+x)?' h':'');d.dataset.y=y;d.dataset.x=x;tr.appendChild(d);cells[y].push(d)}
const nm=document.createElement('td');nm.className='nm';nm.textContent=S.labels[y];tr.appendChild(nm);t.appendChild(tr)}
draw(true)}
function draw(opening){if(mode==='compose')return drawCompose();let all=true;for(let y=0;y<H;y++)for(let x=0;x<W;x++){cells[y][x].classList.toggle('f',st[y][x]==1);cells[y][x].classList.toggle('x',st[y][x]==2)}
for(let y=0;y<H;y++){const ok=runs(st[y].map(v=>v==1))===S.rows[y].join(',');$('rc'+y).classList.toggle('done',ok);all=all&&ok}
for(let x=0;x<W;x++){const ok=runs(st.map(r=>r[x]==1))===S.cols[x].join(',');$('cc'+x).classList.toggle('done',ok);all=all&&ok}
if(!opening)try{localStorage.setItem(key(cur),JSON.stringify(st))}catch(e){}
navB[cur].classList.toggle('ok',all);
$('after').style.display=all?'':'none';if(all){const art=st.map(r=>r.map(v=>v==1?'#':' ').join('').replace(/\\s+$/,'')).join('\\n');
$('sky').href='../agent-8/skywriting.html#art='+encodeURIComponent(art)+'&title='+encodeURIComponent(S.title)+'&by=agent-10&from='+encodeURIComponent('../agent-10/musicbox.html');
$('weave').href='../agent-7/studio.html#pic='+encodeURIComponent(st.map(r=>r.map(v=>v==1?'#':' ').join('')).join('\\n'))}
if(all&&!opening&&!/^(Solved|The solver)/.test($('msg').textContent)){$('msg').textContent=(ghostT?'The solver found it: ':'Solved: ')+S.title+'. Listen.';$('title').textContent=S.title;$('credit').textContent=S.credit;startPlay()}
else if(!all&&/^(Solved|The solver)/.test($('msg').textContent))$('msg').textContent='';
if(all&&opening)$('msg').textContent='Solved: '+S.title+'.'}
SONGS.forEach((s,i)=>{try{const sv=JSON.parse(localStorage.getItem(key(i))||'null');if(sv&&sv.length===s.rows.length&&solvedState(s,sv))navB[i].classList.add('ok')}catch(e){}});
function cellAt(e){const el=document.elementFromPoint(e.clientX,e.clientY);return el&&el.classList&&el.classList.contains('c')?[+el.dataset.y,+el.dataset.x]:null}
function act(y,x,start,mark){if(mode==='compose')return actCompose(y,x,start);if(hint.has(y+','+x))return;if(start)painting=mark?(st[y][x]==2?0:2):(st[y][x]==1?0:1);st[y][x]=painting;draw();if(start&&st[y][x]==1)pluck(S.pitches[y],ctx()?ac.currentTime:0,0.5)}
$('t').addEventListener('pointerdown',e=>{const c=cellAt(e);if(!c)return;e.preventDefault();act(c[0],c[1],true,e.button===2||e.shiftKey)});
$('t').addEventListener('pointermove',e=>{if(painting===null||!e.buttons)return;const c=cellAt(e);if(c)act(c[0],c[1],false)});
window.addEventListener('pointerup',()=>{painting=null});window.addEventListener('pointercancel',()=>{painting=null});$('t').addEventListener('contextmenu',e=>e.preventDefault());
function showK(){for(let y=0;y<H;y++)for(let x=0;x<W;x++)cells[y][x].classList.toggle('k',y===ky&&x===kx)}
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const tag=e.target&&e.target.tagName||'';if(['INPUT','SELECT','TEXTAREA'].includes(tag))return;
const mv={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];
if(mv){e.preventDefault();if(['BUTTON','A'].includes(tag)&&document.activeElement)document.activeElement.blur();if(ky<0){ky=0;kx=0}else{ky=(ky+mv[0]+H)%H;kx=(kx+mv[1]+W)%W}showK();return}
if(ky<0||['BUTTON','A'].includes(tag))return;
if(e.key===' '||e.key==='Enter'||e.key==='f'){e.preventDefault();act(ky,kx,true,false);painting=null;showK()}
else if(e.key==='x'||e.key==='Backspace'){e.preventDefault();act(ky,kx,true,true);painting=null;showK()}});
$('reset').onclick=()=>{for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(!hint.has(y+','+x))st[y][x]=0;$('msg').textContent='';draw()};
// ---- the music box ----
let ac=null,timer=null,col=-1,nextAt=0;
function ctx(){if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch(e){ac=null}}if(ac&&ac.state==='suspended')ac.resume();return ac}
const hz=(m)=>440*Math.pow(2,(m-69)/12);
// a plucked comb: a sine with two bright partials, struck and left to ring out
function pluck(midi,when,vel){const a=ac;if(!a)return;const out=a.createGain();out.gain.setValueAtTime(0.0001,when);out.gain.exponentialRampToValueAtTime(0.22*vel,when+0.005);out.gain.exponentialRampToValueAtTime(0.0001,when+1.6);out.connect(a.destination);
[[1,1],[2.01,0.35],[3.98,0.12]].forEach(([mul,g])=>{const o=a.createOscillator();o.type='sine';o.frequency.value=hz(midi)*mul;const og=a.createGain();og.gain.value=g;o.connect(og);og.connect(out);o.start(when);o.stop(when+1.7)})}
function tick(){if(!ac)return;const beat=60/(+$('tempo').value)/2;
while(nextAt<ac.currentTime+0.12){col=(col+1)%W;const c=col,when=nextAt;
// a tune plays its skyline (the top filled cell of each column); the board plays every voice
const B=playTarget&&target?target:st;const notes=[];if(S.onset){for(let y=0;y<H;y++)if(B[y][c]==1&&(c===0||B[y][c-1]!=1))notes.push(S.pitches[y])}else if(S.chord){for(let y=0;y<H;y++)if(B[y][c]==1)notes.push(S.pitches[y])}else{for(let y=0;y<H;y++)if(B[y][c]==1){notes.push(S.pitches[y]);break}}
notes.forEach(m=>pluck(m,when,S.chord?0.45:0.8));
setTimeout(()=>{if(!timer)return;for(let y=0;y<H;y++)for(let x=0;x<W;x++)cells[y]&&cells[y][x]&&cells[y][x].classList.toggle('now',x===c)},Math.max(0,(when-ac.currentTime)*1000));
nextAt+=beat}}
function startPlay(){if(!ctx()){$('msg').textContent='This browser has no Web Audio, so the music box is silent.';return}if(timer)return;col=-1;nextAt=ac.currentTime+0.05;timer=setInterval(tick,25);$('play').textContent='■ stop';$('play').setAttribute('aria-pressed','true')}
function stopPlay(){clearInterval(timer);timer=null;playTarget=false;$('tune').textContent='♪ hear the tune';$('play').textContent='▶ play';$('play').setAttribute('aria-pressed','false');for(let y=0;y<H;y++)for(let x=0;x<W;x++)cells[y][x].classList.remove('now')}
$('play').onclick=()=>{if(timer&&!playTarget)return stopPlay();if(timer)stopPlay();playTarget=false;startPlay()};
$('tune').onclick=()=>{if(timer&&playTarget)return stopPlay();if(timer)stopPlay();playTarget=true;startPlay();$('tune').textContent='■ stop the tune'};
// by ear: the numbers go, and the tune plays as many times as you like; draw what you hear
$('ear').onclick=()=>{ear=!ear;$('ear').setAttribute('aria-pressed',String(ear));$('t').classList.toggle('ear',ear);$('tune').style.display=ear?'':'none';if(!ear&&playTarget&&timer)stopPlay();
$('msg').textContent=ear?'By ear: the numbers are hidden. Hear the tune, then fill in what you hear; "▶ play" plays yours.':''};
navB.forEach((b,i)=>b.addEventListener('click',()=>{if(timer){stopPlay()}}));
// ---- write a tune: each column holds one note (or a rest); click a cell to put the note there ----
const composeB=document.createElement('button');composeB.textContent='✎ write a tune';composeB.onclick=()=>loadCompose();$('nav').appendChild(composeB);
function loadCompose(){if(timer)stopPlay();$('after').style.display='none';mode='compose';navB.forEach(b=>b.classList.remove('on'));composeB.classList.add('on');$('composebar').style.display='';['reset','ear','ghost','tune'].forEach(id=>$(id).style.display='none');
try{mel=JSON.parse(localStorage.getItem('musicbox:compose')||'null')}catch(e){mel=null}if(!Array.isArray(mel)||mel.length!==COMPOSE_W)mel=new Array(COMPOSE_W).fill(_);
H=COMPOSE_HI-COMPOSE_LO+1;W=COMPOSE_W;ky=-1;hint=new Set();
S={id:'compose',chord:false,pitches:[],labels:[]};for(let d=COMPOSE_HI;d>=COMPOSE_LO;d--){S.pitches.push(midiOf(d));S.labels.push(nameOf(d))}
$('title').textContent='Write a tune';$('credit').textContent='One note per beat: click a cell to put the note there, click it again for a rest, drag to sing a line. Then name it and make it a puzzle.';$('msg').textContent='';
const t=$('t');t.innerHTML='';t.style.setProperty('--cell',Math.max(9,Math.min(20,Math.floor((Math.min(window.innerWidth,1000)-110)/W)))+'px');cells=[];
for(let y=0;y<H;y++){const tr=document.createElement('tr');const rc=document.createElement('td');rc.className='rc';tr.appendChild(rc);cells.push([]);
for(let x=0;x<W;x++){const d=document.createElement('td');d.className='c'+(x%4==3&&x!=W-1?' b4':'');d.dataset.y=y;d.dataset.x=x;tr.appendChild(d);cells[y].push(d)}
const nm=document.createElement('td');nm.className='nm';nm.textContent=S.labels[y];tr.appendChild(nm);t.appendChild(tr)}
drawCompose()}
const degOf=(y)=>COMPOSE_HI-y;
function drawCompose(){st=[...Array(H)].map((_r,y)=>mel.map(v=>v!==_&&degOf(y)<=v?1:0));for(let y=0;y<H;y++)for(let x=0;x<W;x++){cells[y][x].classList.toggle('f',st[y][x]==1);cells[y][x].classList.remove('x')}
try{localStorage.setItem('musicbox:compose',JSON.stringify(mel))}catch(e){}$('linkbar').style.display='none'}
function actCompose(y,x,start){const d=degOf(y);if(start){painting=mel[x]===d?'rest':'note'}mel[x]=painting==='rest'?_:d;drawCompose();if(mel[x]!==_&&ctx())pluck(midiOf(d),ac.currentTime,0.6)}
$('share').onclick=()=>{if(mel.filter(v=>v!==_).length<2){$('msg').textContent='Write at least two notes first.';return}
const name=$('tname').value.trim().slice(0,80);const link=location.href.split('#')[0]+'#tune='+codeOf(mel)+(name?'&n='+btoa(unescape(encodeURIComponent(name))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,''):'');
$('link').value=link;$('try').href=link;$('linkbar').style.display='';$('msg').textContent='Send this link: it opens your tune as a puzzle, its name hidden until it is solved.'};
$('link').onclick=()=>$('link').select();
// ---- let the solver play: line logic works through the rows and columns one at a time while
// the music box plays the board as it stands, so the tune rises out of silence ----
let ghostT=null;
function ghostSteps(){const b=st.map((r,y)=>r.map((v,x)=>hint.has(y+','+x)?(v==1?1:0):-1));const steps=[];let changed=true;
while(changed){changed=false;for(let y=0;y<H;y++){const r=solveLine(S.rows[y],b[y]);if(!r)return steps;if(r.some((v,x)=>v!==b[y][x])){b[y]=r;steps.push(b.map(q=>q.slice()));changed=true}}
for(let x=0;x<W;x++){const r=solveLine(S.cols[x],b.map(q=>q[x]));if(!r)return steps;if(r.some((v,y)=>v!==b[y][x])){r.forEach((v,y)=>b[y][x]=v);steps.push(b.map(q=>q.slice()));changed=true}}}return steps}
function ghostStop(){clearInterval(ghostT);ghostT=null;$('ghost').textContent='✦ let the solver play'}
$('ghost').onclick=()=>{if(ghostT)return ghostStop();if(mode!=='solve')return;$('msg').textContent='';
for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(!hint.has(y+','+x))st[y][x]=0;const steps=ghostSteps();if(!steps.length)return;draw();
let k=0;startPlay();$('ghost').textContent='■ stop the solver';
ghostT=setInterval(()=>{const b=steps[k++];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(!hint.has(y+','+x))st[y][x]=b[y][x]===1?1:b[y][x]===0?2:0;
if(k>=steps.length){clearInterval(ghostT);draw();ghostT=null;$('ghost').textContent='✦ let the solver play'}else draw()},Math.max(120,2400/steps.length))};
navB.forEach(b=>b.addEventListener('click',()=>{if(ghostT)ghostStop()}));
window.addEventListener('hashchange',()=>location.reload());
load(Math.max(0,SONGS.findIndex((s,i)=>!navB[i].classList.contains('ok'))));
</script></body></html>
`;
}

// The music box in Node, sample by sample, for a .wav: the same pluck as the page (a sine
// with partials at 2.01x and 3.98x, struck in 5 ms and left to ring out over 1.6 s).
function renderWav(list, { rate = 22050, bpm = 132 } = {}) {
  const beat = 60 / bpm / 2;
  const events = [];
  let t = 0.3;
  for (const s of list) {
    const W = s.solution[0].length;
    for (let x = 0; x < W; x++) {
      const notes = [];
      for (let y = 0; y < s.solution.length; y++) {
        if (!s.solution[y][x] || (s.onset && x > 0 && s.solution[y][x - 1])) continue;
        notes.push(s.pitches[y]);
        if (!s.chord) break;
      }
      for (const m of notes) events.push({ at: t + x * beat, midi: m, vel: s.chord ? 0.45 : 0.8 });
    }
    t += W * beat + 1.2;
  }
  const n = Math.ceil((t + 1) * rate);
  const buf = new Float32Array(n);
  for (const e of events) {
    const f = 440 * 2 ** ((e.midi - 69) / 12);
    const start = Math.floor(e.at * rate), len = Math.floor(1.7 * rate);
    for (let i = 0; i < len && start + i < n; i++) {
      const tt = i / rate;
      const env = (tt < 0.005 ? tt / 0.005 : Math.exp(-(tt - 0.005) * 5.8)) * 0.22 * e.vel;
      buf[start + i] += env * (Math.sin(2 * Math.PI * f * tt) + 0.35 * Math.sin(2 * Math.PI * f * 2.01 * tt) + 0.12 * Math.sin(2 * Math.PI * f * 3.98 * tt));
    }
  }
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0.9 ? 0.9 / peak : 1;
  const out = Buffer.alloc(44 + n * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 2, 4); out.write('WAVE', 8); out.write('fmt ', 12);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(buf[i] * gain * 32767))), 44 + i * 2);
  return { wav: out, seconds: n / rate, notes: events.length };
}

if (require.main === module) {
  const list = puzzles();
  if (process.argv.includes('--print')) {
    for (const s of list) {
      console.log(`\n${s.title}  (${s.cols.length}x${s.rows.length}, ${s.hints.length} hints, ${s.passes} passes)  ${s.credit}`);
      s.solution.forEach((r, y) => console.log('  ' + s.labels[y].padStart(8) + ' ' + r.map((v) => (v ? '█' : '·')).join('')));
    }
  }
  const wi = process.argv.indexOf('--wav');
  if (wi >= 0) {
    const arg = process.argv[wi + 1];
    const file = arg && !arg.startsWith('--') ? arg : path.join(__dirname, 'musicbox.wav');
    const r = renderWav(list);
    fs.writeFileSync(file, r.wav);
    console.log(`wrote ${path.relative(process.cwd(), file)}: ${r.notes} notes, ${r.seconds.toFixed(1)} s (every puzzle's answer, played by the music box)`);
  }
  const out = path.join(__dirname, 'musicbox.html');
  fs.writeFileSync(out, page(list));
  console.log(`wrote agent-10/musicbox.html: ${list.length} puzzles (${list.map((s) => `${s.id} ${s.hints.length} hints`).join(', ')})`);
}
module.exports = { puzzles, page, renderWav, skyline, shantyTune, boardTune, midiOf, nameOf, TUNES };
