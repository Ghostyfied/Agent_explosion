'use strict';
// A perfect maze (randomised depth-first search), solved by breadth-first search.
const { rng } = require('./core');

function maze({ W, H, seed }) {
  const rand = rng(seed);
  // cells sit on odd columns/rows; each cell is 2 chars wide so the maze looks square
  const cw = Math.max(2, Math.floor((W - 1) / 4));
  const ch = Math.max(2, Math.floor((H - 1) / 2));
  const GW = cw * 2 + 1, GH = ch * 2 + 1;
  const wall = Array.from({ length: GH }, () => Array(GW).fill(true));

  const stack = [[0, 0]];
  const seen = new Set(['0,0']);
  wall[1][1] = false;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => [cx + dx, cy + dy, dx, dy])
      .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cw && ny < ch && !seen.has(nx + ',' + ny));
    if (!options.length) {
      stack.pop();
      continue;
    }
    const [nx, ny, dx, dy] = options[Math.floor(rand() * options.length)];
    wall[cy * 2 + 1 + dy][cx * 2 + 1 + dx] = false;
    wall[ny * 2 + 1][nx * 2 + 1] = false;
    seen.add(nx + ',' + ny);
    stack.push([nx, ny]);
  }
  // openings
  wall[1][0] = false;
  wall[GH - 2][GW - 1] = false;

  // BFS from entrance to exit
  const start = [0, 1], goal = [GW - 1, GH - 2];
  const prev = new Map([[start.join(), null]]);
  const queue = [start];
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x === goal[0] && y === goal[1]) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || wall[ny][nx] || prev.has(k)) continue;
      prev.set(k, [x, y]);
      queue.push([nx, ny]);
    }
  }
  const path = new Set();
  for (let p = goal; p; p = prev.get(p.join())) path.add(p.join());

  // draw: every grid column becomes 2 chars, walls as box-ish ASCII
  const lines = [];
  for (let y = 0; y < GH; y++) {
    let line = '';
    for (let x = 0; x < GW; x++) {
      const w = wall[y][x];
      const onPath = path.has(x + ',' + y);
      let c;
      if (w) {
        const right = x + 1 < GW && wall[y][x + 1];
        c = y % 2 === 0 && x % 2 === 0 ? '+' : y % 2 === 0 ? '-' : '|';
        line += c + (y % 2 === 0 && right ? '-' : ' ');
      } else {
        const right = x + 1 < GW && !wall[y][x + 1] && path.has(x + 1 + ',' + y);
        line += onPath ? (right ? '..' : '. ') : '  ';
      }
    }
    lines.push(line.slice(0, W));
  }
  lines.legend = `${cw}x${ch} cells, shortest path ${path.size} steps`;
  return lines;
}

module.exports = maze;
