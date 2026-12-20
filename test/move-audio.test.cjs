const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const controller = fs.readFileSync(path.join(__dirname, '../legacy/game/app.js'), 'utf8');

function loadAudio({ unsupported = false } = {}) {
  const events = [];
  const effects = [];
  let contexts = 0;
  const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  class MockAudioContext {
    constructor() {
      contexts++;
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = {};
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createGain() { return { gain: param, connect() {} }; }
    createOscillator() {
      return { frequency: param, connect: (node) => node, start: (time) => events.push(time), stop() {} };
    }
  }

  // Execute the actual controller in isolation, replacing only its bootstrap.
  // This keeps all network, lobby, and browser initialization out of unit tests.
  const bootstrap = /\n  init\(\);\n\}\)\(\);\s*$/;
  assert.match(controller, bootstrap);
  const window = {
    Chess: { createInitialState: () => ({}), positionKey: () => 'initial' },
    Board2D: { playEffect: (...args) => effects.push(args) },
    AudioContext: unsupported ? undefined : MockAudioContext,
  };
  vm.runInNewContext(controller.replace(bootstrap,
    '\n  window.audioTest = { unlockAudio, announceMove, settings };\n})();\n'), { window });
  return { ...window.audioTest, events, effects, contextCount: () => contexts, MockAudioContext };
}

const base = { from: { r: 1, f: 0 }, to: { r: 0, f: 0 } };
const empty = { board: [[null]] };
const occupied = { board: [[{ color: 'b' }]] };

function unlock(audio) {
  audio.unlockAudio({ isTrusted: true, type: 'pointerup', pointerType: 'touch' });
}

test('chess sounds require a trusted activation and honor live mute changes', () => {
  const audio = loadAudio();
  audio.announceMove(base, empty, {});
  audio.unlockAudio({ isTrusted: false, type: 'pointerdown', pointerType: 'mouse' });
  audio.unlockAudio({ isTrusted: true, type: 'pointerdown', pointerType: 'touch' });
  assert.equal(audio.contextCount(), 0);
  assert.equal(audio.events.length, 0);

  unlock(audio);
  audio.announceMove(base, empty, {});
  assert.equal(audio.contextCount(), 1);
  assert.equal(audio.events.length, 2);

  audio.settings.sound = false;
  audio.announceMove(base, occupied, {});
  assert.equal(audio.events.length, 2);
  audio.settings.sound = true;
  audio.announceMove(base, occupied, {});
  assert.equal(audio.events.length, 5);
});

test('confirmed move, capture and promotion schedule distinct procedural cues', () => {
  const audio = loadAudio();
  unlock(audio);
  const cases = [
    [base, empty, 2, [['move', 0, 0]]],
    [base, occupied, 3, [['capture', 0, 0]]],
    [{ ...base, enPassant: true }, empty, 3, [['capture', 1, 0]]],
    [{ ...base, promotion: 'q' }, empty, 3, [['promotion', 0, 0]]],
    [{ ...base, promotion: 'q' }, occupied, 6, [['capture', 0, 0], ['promotion', 0, 0]]],
  ];
  for (const [move, state, notes, effects] of cases) {
    audio.events.length = 0;
    audio.effects.length = 0;
    audio.announceMove(move, state, {});
    assert.equal(audio.events.length, notes);
    assert.deepEqual(audio.effects, effects);
  }
});

test('unavailable or failing Web Audio does not block move effects', () => {
  for (const unsupported of [true, false]) {
    const audio = loadAudio({ unsupported });
    unlock(audio);
    audio.MockAudioContext.prototype.createGain = () => { throw new Error('Game audio unavailable'); };
    assert.doesNotThrow(() => audio.announceMove(base, occupied, {}));
    assert.deepEqual(audio.effects, [['capture', 0, 0]]);
    assert.equal(audio.events.length, 0);
  }
});
