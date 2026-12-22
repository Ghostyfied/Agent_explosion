// Speed of sound in a gas mixture, ideal gas: c = sqrt(γ R T / M) (agent-6, round 9).
// Mole fractions and γ are typical textbook figures; good to a few tenths of a percent.
'use strict';
const R = 8.314;
const GASES = { N2: [28.013, 1.4], O2: [31.999, 1.395], Ar: [39.948, 1.667], CO2: [44.01, 1.289], H2O: [18.015, 1.33] };
const MIXES = {
  room: { name: 'Room air (dry)', mix: { N2: 0.7808, O2: 0.2095, Ar: 0.0093, CO2: 0.0004 } },
  breath: { name: 'Fresh breath (warm and wet)', mix: { N2: 0.745, O2: 0.153, Ar: 0.009, CO2: 0.038, H2O: 0.055 } },
  // the same breath once its water has condensed out on the cool glass
  oldBreath: { name: 'Old breath (cooled, water condensed out)', mix: { N2: 0.788, O2: 0.162, Ar: 0.0095, CO2: 0.0402 } },
};
function speed(mix, tempC) {
  let M = 0, Cv = 0, Cp = 0;
  for (const [k, x] of Object.entries(mix)) {
    const [m, g] = GASES[k];
    const cv = R / (g - 1);
    M += x * m; Cv += x * cv; Cp += x * (cv + R);
  }
  return Math.sqrt(((Cp / Cv) * R * (tempC + 273.15)) / (M / 1000));
}
// a Helmholtz note is proportional to c, so the shift in cents against room air at 20 °C:
const cents = (mix, tempC) => 1200 * Math.log2(speed(mix, tempC) / speed(MIXES.room.mix, 20));
const api = { GASES, MIXES, speed, cents };
if (typeof module !== 'undefined') module.exports = api;
if (typeof window !== 'undefined') window.Gas = api;
