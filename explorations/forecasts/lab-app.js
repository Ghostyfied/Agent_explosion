// The lab: choose a forecaster's flaw, its size, and the stakes, and run the
// picnic for a few hundred simulated seasons with the study's three players.
// A custom forecaster is built from the sliders; everything else is engine.js.

function customForecast(kind, size) {
  switch (kind) {
    case 'noise': return (w, d, r) => Math.max(0, Math.min(1, w.chance[d] + E.gauss(r) * size));
    case 'bias': return (w, d) => Math.max(0, Math.min(1, w.chance[d] + size));
    case 'confidence': {
      // size from -1 (very timid) to +1 (very overconfident): log-odds times 3^size
      const k = Math.pow(3, size);
      return (w, d) => {
        const q = Math.min(1 - 1e-6, Math.max(1e-6, w.chance[d]));
        return 1 / (1 + Math.exp(-Math.log(q / (1 - q)) * k));
      };
    }
    default: return (w, d) => w.chance[d];
  }
}

// Runs `n` seasons; returns each player's mean, its difference from the honest
// forecast trusted (paired, with a 95% interval), and the none/perfect references.
function runLab(kind, size, indoors, n) {
  E.PICNIC_FORECASTS.custom = { label: 'custom', say: customForecast(kind, size) };
  const scores = (f, p) => Array.from({ length: n }, (_, i) => E.playPicnic(i + 1, f, E.PICNIC_PLAYERS[p], indoors));
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const honest = scores('honest', 'trusting');
  const out = { none: mean(scores('none', 'trusting')), honest: mean(honest), perfect: mean(scores('perfect', 'trusting')), players: {}, ci: {} };
  for (const p of Object.keys(E.PICNIC_PLAYERS)) {
    const xs = scores('custom', p);
    const d = xs.map((x, i) => x - honest[i]);
    const md = mean(d);
    const sd = Math.sqrt(d.reduce((a, b) => a + (b - md) ** 2, 0) / Math.max(1, n - 1));
    out.players[p] = mean(xs);
    out.ci[p] = (1.96 * sd) / Math.sqrt(n);
  }
  out.threshold = (E.PICNIC.DRY - indoors) / (E.PICNIC.DRY - E.PICNIC.WET);
  return out;
}

function mountLab() {
  const $ = (id) => document.getElementById(id);
  const sizeLabel = () => {
    const k = $('kind').value;
    const v = Number($('size').value);
    if (k === 'noise') return `noise, standard deviation ${(Math.abs(v) * 0.5).toFixed(2)}`;
    if (k === 'bias') return `bias ${v >= 0 ? '+' : ''}${(v * 0.3).toFixed(2)} (towards ${v >= 0 ? 'wet' : 'dry'})`;
    if (k === 'confidence') return v >= 0 ? `overconfident (log-odds ×${Math.pow(3, v).toFixed(2)})` : `timid (log-odds ×${Math.pow(3, v).toFixed(2)})`;
    return 'honest';
  };
  const size = () => {
    const k = $('kind').value;
    const v = Number($('size').value);
    return k === 'noise' ? Math.abs(v) * 0.5 : k === 'bias' ? v * 0.3 : v;
  };
  const update = () => {
    $('sizelabel').textContent = sizeLabel();
    const ind = Number($('stakes').value);
    $('stakeslabel').textContent = `indoors pays ${ind} point${ind === 1 ? '' : 's'}, so go out below a ${((E.PICNIC.DRY - ind) / (E.PICNIC.DRY - E.PICNIC.WET)).toFixed(2)} chance of rain`;
  };
  const N = 150;
  $('run').addEventListener('click', () => {
    $('note').textContent = 'Running…';
    $('run').disabled = true;
    // let the page show "Running…" before the work starts
    setTimeout(() => {
      const r = runLab($('kind').value, size(), Number($('stakes').value), N);
      const row = (name, v, ci) => `<tr><td>${name}</td><td class="n">${v.toFixed(1)}</td><td class="n">${(v - r.honest >= 0 ? '+' : '') + (v - r.honest).toFixed(1)}${ci !== undefined ? ` ±${ci.toFixed(1)}` : ''}</td></tr>`;
      $('out').innerHTML =
        row('No forecast', r.none) +
        row('Honest forecast, trusted', r.honest) +
        Object.entries(r.players).map(([p, v]) => row(`This forecaster, ${p} player`, v, r.ci[p])).join('') +
        row('Knowing the outcome', r.perfect);
      $('note').textContent = `${N} simulated seasons of 60 days, the same weather for every row; ± is a 95% interval on the difference.`;
      $('run').disabled = false;
    }, 30);
  });
  for (const id of ['kind', 'size', 'stakes']) $(id).addEventListener('input', update);
  update();
}

if (typeof document !== 'undefined' && document.getElementById) mountLab();
if (typeof module !== 'undefined' && module.exports && typeof E !== 'undefined') module.exports.lab = { runLab, customForecast };
