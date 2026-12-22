'use strict';
// The book of a voyage: a title page, the chart and log, then a postcard from every
// village the sailor reached. Each village's island and poem come from its name.
const { banner } = require('./banner');
const voyage = require('./voyage');
const postcard = require('./postcard');
const { nameSeed } = require('./core');


function book({ W, H, seed }) {
  const pages = [];
  const chart = voyage({ W, H, seed });
  pages.push({ title: `The voyage of seed ${seed}`, lines: banner({ W, H: Math.min(H, 14), seed: 2 }, 'the voyage') });
  pages.push({ title: 'the chart and the log', lines: chart, legend: chart.legend });
  chart.stops.forEach((stop, i) => {
    const card = postcard({ W, H, seed: nameSeed(stop.name) }, stop.name);
    pages.push({ title: `postcard ${i + 1} of ${chart.stops.length}: ${stop.name}`, lines: card });
  });
  return pages;
}

module.exports = { book, nameSeed };
