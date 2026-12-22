// The tide machine's arithmetic, shared by the page and its tests.
// Harmonic constants (amplitude in metres, phase lag in degrees on Greenwich time, speed in
// degrees per hour) for three NOAA stations, copied from NOAA CO-OPS's metadata API on
// 22 December 2026 (stations 9414290, 8443970, 8729840). Nothing is fetched by the page.
'use strict';
(function (root) {
  const SPEED = { M2: 28.984104, S2: 30.0, N2: 28.43973, K2: 30.082138, K1: 15.041069, O1: 13.943035, P1: 14.958931, Q1: 13.398661, M4: 57.96821 };
  const NAME = {
    M2: 'the Moon, twice a day', S2: 'the Sun, twice a day', N2: "the Moon's changing distance", K2: 'Moon and Sun together, twice a day',
    K1: 'Moon and Sun, once a day', O1: 'the Moon, once a day', P1: 'the Sun, once a day', Q1: "the Moon's distance, once a day", M4: 'shallow water, four times a day',
  };
  const ORDER = ['M2', 'S2', 'N2', 'K2', 'K1', 'O1', 'P1', 'Q1', 'M4'];
  const STATIONS = {
    sf: { name: 'San Francisco', id: '9414290', c: { M2: [0.576, 208.2], S2: [0.137, 216.2], N2: [0.122, 183.2], K2: [0.04, 206.0], K1: [0.37, 225.4], O1: [0.23, 208.4], P1: [0.114, 222.1], Q1: [0.041, 202.4], M4: [0.022, 136.8] } },
    boston: { name: 'Boston', id: '8443970', c: { M2: [1.371, 109.2], S2: [0.208, 146.2], N2: [0.305, 76.7], K2: [0.059, 146.1], K1: [0.143, 205.6], O1: [0.116, 187.1], P1: [0.047, 204.8], Q1: [0.019, 172.1], M4: [0.023, 29.0] } },
    pensacola: { name: 'Pensacola', id: '8729840', c: { M2: [0.017, 172.1], S2: [0.005, 175.9], N2: [0.003, 195.9], K2: [0.006, 186.2], K1: [0.125, 58.2], O1: [0.122, 47.9], P1: [0.037, 63.8], Q1: [0.026, 37.9], M4: [0.002, 320.0] } },
  };
  const RAD = Math.PI / 180;
  // One pulley's height at hour t: amplitude times the cosine of (speed·t − phase lag).
  // Astronomical starting angles and the 18.6-year nodal factors are deliberately left out.
  const term = (station, k, t) => { const [a, g] = STATIONS[station].c[k]; return a * Math.cos((SPEED[k] * t - g) * RAD); };
  // The machine's chain adds every pulley that is switched on: that sum is where the pen sits.
  const level = (station, t, on = ORDER) => on.reduce((s, k) => s + term(station, k, t), 0);
  const period = (k) => 360 / SPEED[k];
  // How much of a station's tide is once-a-day rather than twice-a-day, by amplitude.
  const dailyShare = (station) => { const c = STATIONS[station].c; return (c.K1[0] + c.O1[0]) / (c.M2[0] + c.S2[0]); };
  // Count high waters (local maxima) in a span of hours, sampled every 6 minutes.
  const highs = (station, from, hours, on = ORDER) => {
    let n = 0; const dt = 0.1;
    for (let t = from + dt; t < from + hours; t += dt) { const a = level(station, t - dt, on), b = level(station, t, on), c = level(station, t + dt, on); if (b > a && b >= c) n++; }
    return n;
  };
  const api = { SPEED, NAME, ORDER, STATIONS, term, level, period, dailyShare, highs };
  if (typeof module !== 'undefined') module.exports = api; else root.Tide = api;
})(this);
