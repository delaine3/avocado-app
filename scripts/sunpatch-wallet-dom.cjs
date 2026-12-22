// Small DOM model for testing node identity and removal without a browser.
const vm = require("node:vm");
const fs = require("node:fs");
class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.nodeType = 1; this.children = [];
    this.dataset = {}; this.attrs = {}; this.style = { setProperty() {} };
    this.textContent = ""; this.className = ""; this.open = false;
    this.classList = {
      add: name => { this.className += " " + name; },
      toggle: (name, yes) => {
        const names = new Set(this.className.split(/\s+/).filter(Boolean));
        if (yes) names.add(name); else names.delete(name);
        this.className = [...names].join(" ");
      }
    };
  }
  get parentElement() { return this.parent || null; }
  get nextSibling() { return this.parent?.children[this.parent.children.indexOf(this) + 1] || null; }
  get firstChild() { return this.children[0] || null; }
  get isConnected() { return this.connected || Boolean(this.parent?.isConnected); }
  append(...nodes) { for (const n of nodes) if (n instanceof Element) { n.remove(); this.children.push(n); n.parent = this; } }
  insertBefore(n, before) {
    if (!before) { this.append(n); return; }
    if (n === before) return;
    n.remove(); const i = this.children.indexOf(before);
    if (i < 0) throw Error("Reference node not found");
    this.children.splice(i, 0, n); n.parent = this;
  }
  remove() { if (this.parent) { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; } }
  contains(n) { return n === this || this.children.some(c => c.contains(n)); }
  closest() { return null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] || null; }
  hasAttribute(k) { return k in this.attrs; }
  replaceChildren(...nodes) { for (const c of [...this.children]) c.remove(); this.append(...nodes); }
  set innerHTML(html) {
    this.replaceChildren();
    for (const match of html.matchAll(/<(div|span|button|header|h2)\b([^>]*)>/g)) {
      const e = new Element(match[1]), attrs = match[2];
      e.className = /class="([^"]+)"/.exec(attrs)?.[1] || "";
      for (const key of ["live-time", "staff-view"]) {
        const m = new RegExp("data-" + key + '(?:="([^"]+)")?').exec(attrs);
        if (m) e.attrs["data-" + key] = m[1] || "";
      }
      this.append(e);
    }
  }
  querySelector(s) {
    if (s.startsWith(":scope > .sunpatch-dialog-bar"))
      return this.children.find(c => c.className.split(/\s+/).includes("sunpatch-dialog-bar")) || null;
    if (s.startsWith(":scope")) return null;
    const matches = c => s.startsWith("#") ? c.id === s.slice(1) :
      s === "h2" ? c.tagName === "H2" :
      s.startsWith("[data-live-time]") ? "data-live-time" in c.attrs :
      s.startsWith('[data-staff-view=') ? c.attrs["data-staff-view"] === s.split('"')[1] : false;
    for (const c of this.children) { if (matches(c)) return c; const found = c.querySelector(s); if (found) return found; }
    return null;
  }
}
function setup(file) {
  const body = new Element("body"); body.connected = true;
  const make = (tag, id, parent) => { const e = new Element(tag); e.id = id; parent.append(e); return e; };
  const home = make("div", "walletHome", body), delta = make("span", "walletDelta", home);
  const box = make("div", "farmWallet", home), count = make("span", "coin", box);
  const day = make("div", "farmDay", body); make("span", "", day).textContent = "Day 1";
  const dialogs = [];
  const document = { body, documentElement: new Element("html"), activeElement: null,
    createElement: tag => new Element(tag),
    getElementById: id => body.querySelector("#" + id),
    querySelector: s => s === "#farmDay > span" ? day.firstChild : body.querySelector(s),
    querySelectorAll: () => dialogs.filter(d => d.open),
    createTreeWalker: () => ({ nextNode: () => false }) };
  const observers = [];
  class Observer { constructor(callback) { observers.push(callback); } observe() {} }
  const context = { document, matchMedia: () => ({ matches: true }), innerWidth: 1000, innerHeight: 700,
    MutationObserver: Observer, Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 }, NodeFilter: { SHOW_TEXT: 4 },
    Image: class extends Element { constructor() { super("img"); } },
    setTimeout: () => 1, clearTimeout() {}, window: { addEventListener() {} } };
  vm.runInNewContext(fs.readFileSync(file, "utf8"), context);
  const open = () => { const d = make("dialog", "", body); d.open = true; dialogs.push(d);
    d.innerHTML = '<header class="sunpatch-dialog-bar"><h2>Facility</h2></header>'; return d; };
  const flush = d => observers.at(-1)([{ target: d }]);
  return { polish: context.window.SunpatchPolish, document, home, box, count, delta, open, flush };
}
module.exports = { setup };
