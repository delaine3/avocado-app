// Minimal facility data for exercising the real dialog and wallet in a browser.
const farm = { coins: 50000, unlocked: 24, grocery: SunpatchGroceryModule.initial(),
  operations: { driver: { groceryRoute: false } }, logistics: SunpatchLogistics.initial(),
  market: { stock: {} }, bakery: { pantry: {}, products: {}, licenses: {}, factories: {} },
  juicery: { finished: {}, tier: 0 } };
window.SunpatchBakery = { RECIPES: {}, PROCESSING: {}, FACILITIES: {}, STAFF: Object.fromEntries(["groceryCashier","groceryStocker","groceryClerk","groceryManager"].map(id=>[id,{role:id}])) ,
  staffStatus: () => "off" };
window.SunpatchJuicery = { PRODUCTS: {} };
window.SunpatchBakeryArt = { customers: [], fallback: () => "" };
const rules = window.SunpatchSimple = {
  CROPS: {}, production: { product: () => null, unit: () => 10, MARKET_INGREDIENTS: {},
    isConfectionery: () => false, stockTotals: (f, from) => from==="market"?f.market.stock:from==="pantry"?f.bakery.pantry:f.grocery.backroom, stockBalance: () => ({ total: 0 }) },
  artisan: { total: () => 0, lots: () => [] },
  operations: { hoursQuote: () => null, opening: () => ({ label: "Day" }) },
  affordability: (f, cost) => ({ ok: f.coins >= cost }),
  recordCoins: (f, amount) => { f.coins += amount; }
};
rules.grocery = SunpatchGroceryModule.create(rules);
rules.logistics = SunpatchLogistics.create(rules);
window.addEventListener("load", async () => {
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  try {
    const polish = SunpatchPolish, box = document.getElementById("farmWallet");
    const delta = document.getElementById("walletDelta"), count = document.getElementById("coin");
    polish.wallet(farm.coins);
    const ui = SunpatchGroceryUI.mount({ getFarm: () => farm,
      onChange: () => polish.wallet(farm.coins), onStaff: () => {} });
    ui.open();
    await tick();
    const dialog = document.querySelector("dialog.grocery-dialog"), scene=document.querySelector(".grocery-scene");
    const click = (action, value) => {
      const button = [...(dialog.open?dialog:scene).querySelectorAll("[data-g-action]")].find(b =>
        b.dataset.gAction === action && (value === undefined || b.dataset.value === value));
      check(button && !button.disabled, "Missing button " + action);
      button.click();
    };
    const verify = () => {
      check(document.getElementById("farmWallet") === box, "Wallet identity lost");
      check(document.getElementById("walletDelta") === delta, "Delta identity lost");
      check(box.querySelector("#coin") === count, "Count identity lost");
      check(count.textContent === farm.coins.toLocaleString(), "Wrong balance");
      check((dialog.open?dialog:document.getElementById("walletHome")).contains(box), "Wallet not at expected location");
      check(document.querySelectorAll("#farmWallet").length === 1, "Duplicate wallet");
    };
    verify();
    click("buy"); await tick();
    verify();
    check(farm.coins === 36000 && farm.grocery.level === 1, "Purchase charged incorrectly");
    check(!rules.grocery.buy(farm).ok && farm.coins === 36000, "Duplicate purchase charged");
    for (let i = 0; i < 4; i++) {
      click("manage"); await tick(); verify();
      for(const tab of ["pricing","routing","upgrades","dashboard"]){click("tab",tab);verify();}
      click("tab", "upgrades"); verify();
      click("close"); await tick(); ui.render(); verify();
    }
    click("manage"); await tick(); click("tab", "upgrades"); click("upgrade"); verify();
    check(farm.coins === 10000 && farm.grocery.level === 2, "Upgrade charged incorrectly");
    const other = document.createElement("dialog");
    document.body.append(other);
    polish.replaceDialogContent(other, '<header class="sunpatch-dialog-bar"><h2>Training</h2></header>');
    other.showModal(); await tick();
    for (let i = 0; i < 3; i++) {
      polish.replaceDialogContent(other, '<header class="sunpatch-dialog-bar"><h2>Training</h2></header>');
      check(other.contains(box) && other.contains(delta), "Nested dialog lost wallet");
    }
    other.close(); await tick(); verify();
    // Recover even if a legacy renderer has detached the shared nodes.
    box.remove(); delta.remove(); count.remove(); polish.wallet(farm.coins); verify();
    click("close"); await tick();
    check(document.getElementById("walletHome").contains(box), "Wallet not returned home");
    ui.close(); ui.open(); await tick(); verify();
    document.getElementById("result").textContent = "PASS";
  } catch (error) {
    document.getElementById("result").textContent = "FAIL " + error.stack;
  }
});

