const session = window.SunpatchSandSession;
const run = session.create();
// The original review page uses the same view as the live Sugarworks.
window.SunpatchSandView.mount(document.querySelector("#sand-demo"), session.engine(run), {
  decide: (verb, id) => session.decide(run, verb, id, true),
  step: () => session.step(run),
}).show();
