const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const wav = Uint8Array.from([82, 73, 70, 70, 4, 0, 0, 0, 87, 65, 86, 69]);
const response = () => ({ok: true, arrayBuffer: async () => wav.buffer});
const flush = () => new Promise(resolve => setImmediate(resolve));

function setup(t, fetcher = async () => response()) {
  const players = [];
  const files = [];
  const requests = [];
  class File {
    constructor(_parent, name) { this.uri = `cache://${name}`; this.exists = false; files.push(this); }
    write(bytes) { this.bytes = bytes; this.exists = true; }
    delete() { this.exists = false; this.deleted = true; }
  }
  const imports = {
    'expo/fetch': {fetch: async (...args) => {requests.push(args); return fetcher(...args);}},
    'expo-file-system': {File, Paths: {cache: 'cache'}},
    'expo-audio': {
      setAudioModeAsync: async () => {},
      createAudioPlayer: uri => {
        const player = {uri, play() {this.started = true;}, pause() {this.paused = true;}, remove() {this.removed = true;}, addListener(_event, listener) {this.listener = listener; return {remove: () => {this.unsubscribed = true;}};}};
        players.push(player);
        return player;
      },
    },
  };
  const module = {exports: {}};
  const source = fs.readFileSync(path.join(__dirname, '../src/speechOutput.ts'), 'utf8');
  const js = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020}}).outputText;
  vm.runInNewContext(js, {module, exports: module.exports, require: name => imports[name], setTimeout, clearTimeout, AbortController, Uint8Array, Error, TypeError, Promise, Date, Math, JSON, String});
  t.after(() => module.exports.stopSpeech());
  return {...module.exports, players, files, requests};
}

test('TTS posts text and deletes its WAV/player after completion', async t => {
  const s = setup(t);
  const work = s.speakServer('http://localhost:8765/', '낙상 의심 장면이 있습니다.');
  await flush();
  assert.equal(s.requests[0][0], 'http://localhost:8765/api/speech/synthesize');
  assert.deepEqual(JSON.parse(s.requests[0][1].body), {text: '낙상 의심 장면이 있습니다.'});
  assert.equal(s.players[0].started, true);
  assert.equal(s.files[0].exists, true);
  s.players[0].listener({didJustFinish: true});
  await work;
  assert.equal(s.players[0].removed, true);
  assert.equal(s.players[0].unsubscribed, true);
  assert.equal(s.files[0].deleted, true);
});

test('cancel aborts a pending fetch and late response never starts audio', async t => {
  let deliver;
  const s = setup(t, () => new Promise(resolve => {deliver = resolve;}));
  const work = s.speakServer('http://localhost', '질문');
  s.stopSpeech();
  await work;
  assert.equal(s.requests[0][1].signal.aborted, true);
  deliver(response());
  await flush();
  assert.equal(s.players.length, 0);
  assert.equal(s.files.length, 0);
});

test('new speech releases old playback and only the new WAV remains', async t => {
  const s = setup(t);
  const first = s.speakServer('http://localhost', '첫 알림');
  await flush();
  const second = s.speakServer('http://localhost', '다음 알림');
  await first;
  await flush();
  assert.equal(s.players[0].removed, true);
  assert.equal(s.files[0].deleted, true);
  assert.equal(s.players[1].started, true);
  assert.equal(s.files[1].exists, true);
  s.stopSpeech();
  await second;
  assert.equal(s.files[1].deleted, true);
});

test('server error propagates without creating player or cache file', async t => {
  const s = setup(t, async () => ({ok: false, status: 503, json: async () => ({detail: '로컬 음성 모델을 사용할 수 없습니다.'})}));
  await assert.rejects(s.speakServer('http://localhost', '질문'), /로컬 음성 모델/);
  assert.equal(s.players.length, 0);
  assert.equal(s.files.length, 0);
});

test('invalid audio response is rejected before native playback', async t => {
  const s = setup(t, async () => ({ok: true, arrayBuffer: async () => Uint8Array.from([1, 2, 3]).buffer}));
  await assert.rejects(s.speakServer('http://localhost', '질문'), /올바른 음성 파일/);
  assert.equal(s.players.length, 0);
});

test('native playback error frees resources and is visible to caller', async t => {
  const s = setup(t);
  const work = s.speakServer('http://localhost', '질문');
  await flush();
  const rejection = assert.rejects(work, /음성 재생 중 오류/);
  s.players[0].listener({error: 'Decoder failure'});
  await rejection;
  assert.equal(s.files[0].deleted, true);
  assert.equal(s.players[0].removed, true);
});

test('empty text does not call the server', async t => {
  const s = setup(t);
  await s.speakServer('http://localhost', '  ');
  assert.equal(s.requests.length, 0);
});
