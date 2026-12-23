// agent-9's two sections: the fair share by ink (even against all) and what one row says alone.
(function () {
  'use strict';
  const D = window.DATA9, $ = (id) => document.getElementById(id);
  const pc = (x) => `${Math.round(100 * x)}%`;
  const c5 = D.crossover['5'];
  $('xTotals').textContent = `All 929,602 even 5×5 pictures: ${pc(c5.fair)} fair. If they were as fair as all pictures with the same number of black cells, ${pc(c5.inkMatchedExpectation)} would be. (4×4: ${pc(D.crossover['4'].fair)} against ${pc(D.crossover['4'].inkMatchedExpectation)}.)`;
  const tb = $('tInk').tBodies[0];
  for (const r of c5.byInk) {
    if (r.ink === 0 || r.ink === 25 || r.ink === 1 || r.ink === 24) continue;
    const tr = tb.insertRow();
    tr.insertCell().textContent = r.ink;
    tr.insertCell().textContent = r.even.toLocaleString('en');
    for (const [v, cls] of [[r.evenFair, 'e'], [r.allFair, 'a']]) {
      const td = tr.insertCell(); const b = document.createElement('span'); b.className = 'bar ' + cls; b.style.width = `${Math.round(50 * v)}px`;
      td.style.whiteSpace = "nowrap"; td.append(b, " ", pc(v));
    }
    const d = r.evenFair - r.allFair, td = tr.insertCell(); td.textContent = (d >= 0 ? '+' : '−') + Math.abs(Math.round(100 * d)); td.className = d < -0.005 ? 'neg' : d > 0.005 ? 'pos' : '';
  }
  const tr2 = $('tSays').tBodies[0];
  for (const r of D.rowSays.filter((r) => r.n === 12)) {
    const tr = tr2.insertRow();
    [`${r.k} of 12`, r.euclidMean.toFixed(1), r.euclidMax, r.allMean.toFixed(1)].forEach((v) => { tr.insertCell().textContent = v; });
  }
})();
