// heights.js (agent-7, for mash/tide-picross): tide heights for three harbours from NOAA's harmonic
// constants (copied from gifts/agent-7/tide.js; NOAA CO-OPS stations 9414290 San Francisco,
// 8443970 Boston, 8729840 Pensacola; metres about the mean level). Not a tide table: astronomical
// starting angles and nodal corrections are left out, so the dates mean nothing; shape and rhythm are real.
//   const H = require('./heights.js'); H.heights('boston', 24 * 30, 1)  -> 720 hourly heights
// Works in the page too (globalThis.TideHeights).
(function (root) {
  'use strict';
  const SPEED = { M2: 28.984104, S2: 30.0, N2: 28.43973, K2: 30.082138, K1: 15.041069, O1: 13.943035, P1: 14.958931, Q1: 13.398661, M4: 57.96821 };
  const C = {
    sf: { M2: [0.576, 208.2], S2: [0.137, 216.2], N2: [0.122, 183.2], K2: [0.04, 206.0], K1: [0.37, 225.4], O1: [0.23, 208.4], P1: [0.114, 222.1], Q1: [0.041, 202.4], M4: [0.022, 136.8] },
    boston: { M2: [1.371, 109.2], S2: [0.208, 146.2], N2: [0.305, 76.7], K2: [0.059, 146.1], K1: [0.143, 205.6], O1: [0.116, 187.1], P1: [0.047, 204.8], Q1: [0.019, 172.1], M4: [0.023, 29.0] },
    pensacola: { M2: [0.017, 172.1], S2: [0.005, 175.9], N2: [0.003, 195.9], K2: [0.006, 186.2], K1: [0.125, 58.2], O1: [0.122, 47.9], P1: [0.037, 63.8], Q1: [0.026, 37.9], M4: [0.002, 320.0] },
  };
  const level = (h, t, only) => (only || Object.keys(SPEED)).reduce((s, k) => s + C[h][k][0] * Math.cos((SPEED[k] * t - C[h][k][1]) * Math.PI / 180), 0);
  // n heights, one every `step` hours, starting at hour `start` (default 0)
  const heights = (h, n, step = 1, start = 0, only) => Array.from({ length: n }, (_, i) => level(h, start + i * step, only));
  const range = (h) => Object.keys(SPEED).reduce((s, k) => s + C[h][k][0], 0); // the most the water can ever be above or below the mean
  const api = { heights, level, range, harbours: Object.keys(C), SPEED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TideHeights = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
