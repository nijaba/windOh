// seal/windoh.js: a plugin for the Seal Spoon that lists windOh's actions and layouts.
// Loaded by Seal, not by windOh; hs/extras.js passes in rows and run.
//
// Settings (set by windOh):
//   windoh_keyword: lists everything, or what matches the text after it (default "win")
//   windoh_rows:    (text, all) => rows
//   windoh_run:     row => runs it
module.exports = {
  defaults: { keyword: 'win', rows: () => [], run: () => {} },
  query(keyword, text, ctx) { return keyword === ctx.settings.keyword ? ctx.settings.rows(text, true) : null; },
  bare(text, ctx) { return text ? ctx.settings.rows(text, false) : null; },
  select(row, ctx) { ctx.settings.run(row); },
};
