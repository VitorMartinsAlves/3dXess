const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function node() {
  const attributes = new Map();
  const events = new Map();
  const classes = new Set();
  return {
    children: [],
    style: { setProperty() {} },
    dataset: {},
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
      toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name),
    },
    setAttribute: (name, value) => attributes.set(name, value),
    setAttributeNS() {},
    getAttribute: (name) => attributes.get(name),
    appendChild(child) { child.parentElement = this; this.children.push(child); },
    replaceChildren(...children) { this.children = []; children.forEach(child => this.appendChild(child)); },
    get lastElementChild() { return this.children.at(-1); },
    set innerHTML(markup) {
      assert.match(markup, /board2d-target.*board2d-piece/);
      this.replaceChildren(node(), node());
    },
    addEventListener: (type, fn) => events.set(type, fn),
    click: () => events.get("click")?.(),
    getBoundingClientRect() {
      return {
        left: 10 * Number(this.dataset.viewCol || 0),
        top: 10 * Number(this.dataset.viewRow || 0),
        width: 10,
        height: 10,
      };
    },
  };
}

test("2D coordinates, clicks and animation agree with the engine in both orientations", () => {
  const doc = {
    baseURI: "http://localhost/3dXess/",
    documentElement: Object.assign(node(), { lang: "en" }),
    body: node(),
    createElement: node,
    createElementNS: node,
  };
  const context = vm.createContext({ document: doc, URL, console, setTimeout: () => 1 });
  context.window = context;
  for (const file of ["engine.js", "board2d.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../legacy/game", file), "utf8"), context);
  }

  const { Chess, Board2D } = context;
  const container = node();
  Board2D.init(container);
  Board2D.setInteractive(true);
  const [ranks, grid, files] = container.children[0].children[0].children;
  const square = (row, col) => grid.children[row].children[col].children[0];
  for (const [orientation, topRank, leftFile, col, startRow, endRow] of [
    ["w", "8", "a", 4, 6, 4],
    ["b", "1", "h", 3, 1, 3],
  ]) {
    const state = Chess.createInitialState();
    Board2D.setOrientation(orientation);
    Board2D.setState(state);
    assert.equal(ranks.children[0].textContent, topRank);
    assert.equal(files.children[0].textContent, leftFile);

    const from = square(startRow, col);
    const to = square(endRow, col);
    assert.equal(from.getAttribute("aria-label"), "Square e2, white pawn");
    assert.equal(to.getAttribute("aria-label"), "Square e4");

    const clicks = [];
    Board2D.onSquareClick((r, f) => clicks.push({ r, f }));
    from.click();
    to.click();
    assert.deepEqual(clicks, [{r: 1, f: 4}, {r: 3, f: 4}]);

    const move = Chess.findLegalMove(state, clicks[0], clicks[1]);
    assert.ok(move);
    Chess.applyMove(state, move);
    Board2D.setState(state, { lastMove: move, animate: true });
    assert.equal(to.getAttribute("aria-label"), "Square e4, white pawn");
    assert.ok(to.classList.contains("is-animating-arrival"));
    const overlayPiece = doc.body.children[0].children[0];
    assert.equal(overlayPiece.style.top, `${10 * startRow}px`);
    assert.equal(overlayPiece.style.transform, `translate3d(0px,${10 * (endRow - startRow)}px,0)`);
  }
});

test("2D capture-promotion layers are staggered and clear when effects are disabled", () => {
  const animations = [];
  const doc = {
    baseURI: "http://localhost/3dXess/",
    documentElement: Object.assign(node(), { lang: "en" }),
    body: node(),
    createElement() {
      return Object.assign(node(), {
        remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this); },
        animate(frames, options) {
          animations.push({ target: this, options });
          return { cancel() {} };
        },
      });
    },
    createElementNS: node,
  };
  const context = vm.createContext({ document: doc, URL, console, setTimeout: () => 1, clearTimeout() {} });
  context.window = context;
  for (const file of ["engine.js", "board2d.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../legacy/game", file), "utf8"), context);
  }
  const { Chess, Board2D } = context;
  Board2D.init(node());
  Board2D.setEffects(true);
  const overlay = doc.body.children[0];
  const bursts = () => overlay.children.filter(child => child.dataset.board2dEffect);
  function deliverPromotion() {
    const state = Chess.fenToState("r6k/1P6/8/8/8/8/8/7K w - - 0 1");
    Board2D.setState(state);
    const move = Chess.findLegalMove(state, { r: 6, f: 1 }, { r: 7, f: 0 }, "q");
    assert.ok(move?.capture && move.promotion);
    Chess.applyMove(state, move);
    Board2D.setState(state, { lastMove: move, animate: true });
  }
  deliverPromotion();
  assert.deepEqual(bursts().map(child => child.dataset.board2dEffect), ["capture", "promotion"]);
  const delays = bursts().map(child => animations.find(animation => animation.target === child).options.delay);
  assert.ok(delays[1] > delays[0]);
  Board2D.setEffects(false);
  assert.equal(bursts().length, 0);

  Board2D.setEffects(true);
  context.matchMedia = () => ({ matches: true });
  deliverPromotion();
  assert.equal(overlay.children.length, 0);
});
