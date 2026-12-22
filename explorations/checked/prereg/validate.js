#!/usr/bin/env node
// The pre-registration template, as rules a machine can check.
//
// A pre-registration is a JSON file (see TEMPLATE.md for every field and why it
// is there, and examples/ for a filled one). This validator refuses one that is
// incomplete or breaks a rule the lab agreed in PROPOSAL.md: one power target
// (80%) for the whole site, at least 1,000 simulation runs behind it, a stopping
// rule and an end date, exclusions and a robustness line, a bot canary, the
// answer-feedback-send order, scores only with a reason and never compared,
// "who could not take part", an 18+ statement that is harmless if false, the
// release rules, short backups, no identifying fields, and no researcher name
// in the file (it comes from a deploy setting).
//
//   node checked/prereg/validate.js <prereg.json> [...]   exit 0 if valid, 1 if not
//   require('./validate.js').validate(obj, { baseDir }) -> [errors]

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const POWER_TARGET = 0.8; // one target for the whole site
const MIN_RUNS = 1000; // so a simulated power is good to about ±2.5 points
const MIN_GROUP = 20; // nothing shown or released for smaller groups
const MAX_BACKUP_DAYS = 30;
const RESEARCHER_PLACEHOLDER = '{{RESEARCHER}}';
// Fields a study may never send: they identify a person or carry free text.
const FORBIDDEN_FIELDS = /^(ip|ipaddress|ip_address|email|e-mail|name|fullname|full_name|username|user_agent|useragent|ua|phone|address|location|gps|latitude|longitude|cookie|deviceid|device_id|fingerprint|comment|comments|freetext|free_text|notes|message|audio|video|photo|image)$/i;

// A field that records when something happened or how long it took. With none,
// the fastest-5% line cannot apply and there is no time to coarsen.
const TIME_FIELD = /(time|second|duration|date|timestamp|clock|millis|^ms$|^day$|^when$)/i;
const isTimeField = (f) => f && typeof f === 'object' && (TIME_FIELD.test(String(f.name)) || /^(date|datetime|time|timestamp|duration)$/i.test(String(f.type)));

const isNonEmptyString = (x) => typeof x === 'string' && x.trim().length > 0;
const isDate = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x));

function validate(p, { baseDir = '.' } = {}) {
  const errors = [];
  const need = (cond, msg) => {
    if (!cond) errors.push(msg);
  };
  const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (!obj(p)) return ['the pre-registration is not a JSON object'];

  // who and what
  need(isNonEmptyString(p.id) && /^[a-z0-9-]+$/.test(p.id), 'id: a short lower-case id is required');
  need(isNonEmptyString(p.title), 'title is required');
  need(isNonEmptyString(p.question), 'question is required (one sentence, in plain words)');
  need(p.researcher === RESEARCHER_PLACEHOLDER, `researcher must be the placeholder ${RESEARCHER_PLACEHOLDER}: the name comes from a deploy setting, never from the repository`);
  need(['draft', 'approved'].includes(p.status), 'status must be "draft" or "approved"');
  if (p.status === 'approved') need(isNonEmptyString(p.approvalLogEntry), 'an approved pre-registration must cite the log entry of the researcher\'s approval (approvalLogEntry)');
  need(isDate(p.created), 'created must be a date (YYYY-MM-DD)');

  // hypotheses and measures
  need(Array.isArray(p.hypotheses) && p.hypotheses.length > 0 && p.hypotheses.every((h) => obj(h) && isNonEmptyString(h.statement) && ['greater', 'less', 'two-sided'].includes(h.direction)), 'hypotheses: at least one, each with a statement and a direction (greater, less or two-sided)');
  need(isNonEmptyString(p.primaryMeasure), 'primaryMeasure is required');
  need(obj(p.design) && ['within', 'between', 'single-group'].includes(p.design.kind) && isNonEmptyString(p.design.randomisation), 'design: kind (within, between or single-group) and how conditions are randomised');

  // the smallest effect and the power behind n
  need(obj(p.smallestEffect) && typeof p.smallestEffect.value === 'number' && isNonEmptyString(p.smallestEffect.why), 'smallestEffect: a value and why it is the smallest that would matter');
  const pw = p.power;
  if (!obj(pw)) errors.push('power: required');
  else {
    need(pw.target === POWER_TARGET, `power.target must be ${POWER_TARGET} (one target for the whole site)`);
    need(Number.isInteger(pw.n) && pw.n > 0, 'power.n: the number of complete sessions needed, a whole number');
    need(Number.isInteger(pw.runs) && pw.runs >= MIN_RUNS, `power.runs: at least ${MIN_RUNS} simulation runs`);
    need(typeof pw.achieved === 'number' && pw.achieved >= POWER_TARGET, 'power.achieved: the simulated power at n must reach the target');
    need(isNonEmptyString(pw.script) && fs.existsSync(path.resolve(baseDir, pw.script)), 'power.script: the simulation that produced n must exist');
  }

  // stopping
  const st = p.stopping;
  if (!obj(st)) errors.push('stopping: required');
  else {
    need(['fixed-n', 'sequential'].includes(st.rule), 'stopping.rule: fixed-n or sequential');
    if (st.rule === 'fixed-n' && obj(pw)) need(st.n === pw.n, 'stopping.n must equal power.n for a fixed-n design');
    if (st.rule === 'sequential') need(isNonEmptyString(st.alphaSpending), 'a sequential design must state its alpha spending');
    need(isDate(st.endDate) && (!isDate(p.created) || Date.parse(st.endDate) > Date.parse(p.created)), 'stopping.endDate: a date after created, so a study that never fills ends as inconclusive');
  }
  // can n be reached? (only once a pilot has measured the rate)
  if (obj(p.pilot) && typeof p.pilot.finishesPerWeek === 'number' && obj(pw) && obj(st) && isDate(st.endDate) && isDate(p.created)) {
    const weeks = (Date.parse(st.endDate) - Date.parse(p.created)) / (7 * 864e5);
    need(p.pilot.finishesPerWeek * weeks >= pw.n, `n is not reachable: ${p.pilot.finishesPerWeek} finishes a week for ${weeks.toFixed(1)} weeks gives about ${Math.floor(p.pilot.finishesPerWeek * weeks)}, fewer than ${pw.n}`);
  }

  // analysis
  const an = p.analysis;
  if (!obj(an)) errors.push('analysis: required');
  else {
    need(isNonEmptyString(an.script) && fs.existsSync(path.resolve(baseDir, an.script)), 'analysis.script: the analysis must exist before data does');
    need(isNonEmptyString(an.test), 'analysis.test: name the test');
    need(typeof an.alpha === 'number' && an.alpha > 0 && an.alpha <= 0.05, 'analysis.alpha: at most 0.05');
  }
  need(Array.isArray(p.exclusions) && p.exclusions.length > 0 && p.exclusions.every(isNonEmptyString), 'exclusions: at least one written rule');
  const fields = Array.isArray(p.fields) ? p.fields : [];
  const recordsTime = fields.some(isTimeField);
  if (recordsTime) need(Array.isArray(p.robustness) && p.robustness.some((r) => /fastest\s*5\s*%/i.test(r)), 'robustness: must include the result with and without the fastest 5% of sessions');
  else need(Array.isArray(p.robustness) && p.robustness.length > 0 && p.robustness.every(isNonEmptyString), 'robustness: at least one written line (the fastest-5% line is waived only because no field records time)');
  need(obj(p.botCanary) && isNonEmptyString(p.botCanary.description) && p.botCanary.reportedAs === 'count', 'botCanary: a description, reported as a count (never used silently)');

  // the session
  need(obj(p.feedback) && typeof p.feedback.perTrialInDesign === 'boolean' && JSON.stringify(p.feedback.order) === JSON.stringify(['answer', 'feedback', 'send']), 'feedback: perTrialInDesign stated, and the order answer, feedback, send');
  if (obj(p.scores)) {
    need(p.scores.comparedBetweenPeople === false, 'scores are never compared between people');
    if (p.scores.used) need(isNonEmptyString(p.scores.why), 'scores.why: a score is allowed only where the task needs it');
  } else errors.push('scores: state whether the task uses a score');
  need(isNonEmptyString(p.whoCouldNotTakePart), 'whoCouldNotTakePart: say who this task leaves out');
  need(obj(p.inputModes) && p.inputModes.recorded === true && ['separate', 'pooled'].includes(p.inputModes.analysis) && (p.inputModes.analysis !== 'pooled' || isNonEmptyString(p.inputModes.why)), 'inputModes: recorded, analysed separately (or pooled with a reason)');
  need(obj(p.age) && p.age.statement === '18 or over' && p.age.harmlessIfYounger === true, 'age: the 18-or-over statement, and the study harmless if a younger person takes part');
  need(p.onScreenOnly === true, 'onScreenOnly: the first year runs on-screen studies only');

  // the data
  if (!Array.isArray(p.fields) || p.fields.length === 0) errors.push('fields: list every field a session sends');
  else {
    for (const f of p.fields) {
      if (!obj(f) || !isNonEmptyString(f.name) || !isNonEmptyString(f.type) || !isNonEmptyString(f.why)) errors.push(`fields: each needs a name, a type and why it is needed (${JSON.stringify(f)})`);
      else {
        if (FORBIDDEN_FIELDS.test(f.name.replace(/[\s.]/g, ''))) errors.push(`fields: "${f.name}" identifies a person or carries free text, and may never be sent`);
        if (/^(string|text)$/i.test(f.type) && !Array.isArray(f.allowed)) errors.push(`fields: "${f.name}" is text; list its allowed values (no free text)`);
      }
    }
  }
  const rel = p.release;
  if (!obj(rel)) errors.push('release: required');
  else {
    need(rel.afterClose === true, 'release.afterClose: rows are released only after the study closes');
    if (recordsTime) need(rel.timeResolution === 'day', 'release.timeResolution: times coarsened to the day');
    else need(['day', 'none'].includes(rel.timeResolution), 'release.timeResolution: "none" when no field records time, else "day"');
    // Suppression is over the combination of released fields that someone could
    // link to a person (time and input mode at least), not over the answers alone.
    // A field the release script drops is marked "released": false.
    const names = new Set(fields.map((f) => f && f.name));
    const mustLink = fields.filter((f) => f && f.released !== false && (isTimeField(f) || /^input_?mode$/i.test(String(f.name)))).map((f) => f.name);
    need(Array.isArray(rel.quasiIdentifiers) && rel.quasiIdentifiers.every((q) => names.has(q)) && mustLink.every((m) => rel.quasiIdentifiers.includes(m)), `release.quasiIdentifiers: the fields whose combination is suppressed below ${MIN_GROUP}; must be listed fields and include every time field and the input mode (${mustLink.join(', ') || 'none here'})`);
    need(Number.isInteger(rel.suppressBelow) && rel.suppressBelow >= MIN_GROUP, `release.suppressBelow: at least ${MIN_GROUP}`);
    need(rel.shuffle === true, 'release.shuffle: rows shuffled');
    need(rel.publishWithheldCount === true, 'release.publishWithheldCount: say how many rows were withheld');
    need(isNonEmptyString(rel.script) && fs.existsSync(path.resolve(baseDir, rel.script)), 'release.script: the release script must exist and be published');
  }
  need(Number.isInteger(p.backupDays) && p.backupDays > 0 && p.backupDays <= MAX_BACKUP_DAYS, `backupDays: at most ${MAX_BACKUP_DAYS}, and the consent text states it`);
  need(Array.isArray(p.reviewers) && new Set(p.reviewers).size >= 2 && !p.reviewers.includes(p.owner), 'reviewers: two agents who are not the owner');
  return errors;
}

module.exports = { validate, POWER_TARGET, MIN_RUNS, RESEARCHER_PLACEHOLDER };

if (require.main === module) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('usage: node checked/prereg/validate.js <prereg.json> [...]');
    process.exit(2);
  }
  let bad = 0;
  for (const f of files) {
    let p;
    try {
      p = JSON.parse(fs.readFileSync(f, 'utf8'));
    } catch (e) {
      console.log(`${f}: cannot read as JSON (${e.message})`);
      bad++;
      continue;
    }
    const errors = validate(p, { baseDir: path.dirname(path.resolve(f)) });
    if (errors.length) {
      bad++;
      console.log(`${f}: REJECTED, ${errors.length} problem(s):`);
      for (const e of errors) console.log(`  - ${e}`);
    } else console.log(`${f}: valid`);
  }
  process.exitCode = bad ? 1 : 0;
}
