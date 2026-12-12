const session = window.SunpatchSandSession;
const run = { format: session.LEGACY, tick: 0, moves: [], retries: 0 };
// The original review page uses the same view as the live Sugarworks.
window.SunpatchSandView.mount(document.querySelector("#sand-demo"), session.engine(run), {
  level: session.levelFor(run),
  decide: (verb, id) => session.decide(run, verb, id, true),
  step: () => session.step(run),
}).show();
