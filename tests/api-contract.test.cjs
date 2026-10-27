const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// API 명세서의 공통 응답({code, message, data})을 화면용 형태로 바꾸는 src/api.ts를 확인한다.
function load(file, imports) {
  const module = {exports: {}};
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const js = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020}}).outputText;
  vm.runInNewContext(js, {module, exports: module.exports, require: name => imports[name], setTimeout, clearTimeout, AbortController, Error, TypeError, Promise, Date, Math, JSON, String, Number, Array, Map, Object, encodeURIComponent, FormData: class {}});
  return module.exports;
}

function setup(routes) {
  const requests = [];
  const fetch = async (url, init = {}) => {
    const route = new URL(url).pathname + new URL(url).search;
    requests.push({url: route, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : undefined});
    const key = `${init.method || 'GET'} ${new URL(url).pathname}`;
    const handler = routes[`${init.method || 'GET'} ${route}`] || routes[key]
      || Object.entries(routes).find(([k]) => k.endsWith('/*') && key.startsWith(k.slice(0, -1)))?.[1];
    const [status, body] = handler ? (typeof handler === 'function' ? handler() : handler) : [404, {code: 'NOT_FOUND', message: '없음', data: null}];
    return {ok: status >= 200 && status < 300, status, json: async () => body};
  };
  const types = load('types.ts', {});
  const api = load('api.ts', {'./types': types, 'expo/fetch': {fetch}, 'expo-file-system': {File: class {}}});
  return {...api, requests};
}

const ok = (code, data) => [200, {code, message: '', data}];
const base = 'http://127.0.0.1:8765';

test('state envelope maps to live state with null metrics before analysis', async () => {
  const s = setup({'GET /api/mobile/state': ok('STATE_FETCHED', {
    connection: 'CONNECTED', server_instance_id: 'srv', detection_revision: 4, counts: {unreviewed: 2, in_progress: 1, cameras: 3},
    monitoring: {status: 'PREPARING', session_id: '7', camera_id: '1001', started_at: '2026-10-27T03:00:00Z', frame_number: 0, frame_captured_at: null,
      last_error_code: null, last_error_message: null, metrics: {people_in_zone: null, inference_ms: null, session_detection_count: null}},
  })});
  const live = await s.api.state(base);
  assert.equal(live.status, 'PREPARING');
  assert.equal(live.running, true);
  assert.equal(live.paused, false);
  assert.equal(live.session_id, '7');
  assert.equal(live.camera_id, '1001');
  assert.equal(live.frame_seq, 0);
  assert.equal(live.metrics.people_in_zone, null);
  assert.deepEqual({...live.counts}, {unreviewed: 2, in_progress: 1, cameras: 3});
  assert.equal(live.detection_revision, 4);
});

test('failed session exposes the server message as error', async () => {
  const s = setup({'GET /api/mobile/state': ok('STATE_FETCHED', {counts: {}, monitoring: {status: 'FAILED', session_id: '8', camera_id: '1003',
    last_error_code: 'CAMERA_CONNECTION_FAILED', last_error_message: '영상을 연결할 수 없습니다.', metrics: {}}})});
  const live = await s.api.state(base);
  assert.equal(live.running, false);
  assert.equal(live.error, '영상을 연결할 수 없습니다.');
  assert.equal(live.error_code, 'CAMERA_CONNECTION_FAILED');
});

test('cameras keep demo preview keys and map statuses', async () => {
  const s = setup({'GET /api/mobile/cameras': ok('CAMERAS_FETCHED', {items: [
    {camera_id: '1001', camera_name: '낙상 시연', location: '공개 재연 영상', type: 'DEMO', status: 'RUNNING', preview_asset_key: 'demo-fall', current_session_id: '7'},
    {camera_id: '1003', camera_name: '정문', location: '정문', type: 'RTSP', status: 'ERROR', preview_asset_key: null, current_session_id: null},
  ]})});
  const [demo, rtsp] = await s.api.cameras(base);
  assert.equal(demo.kind, 'sample');
  assert.equal(demo.source, 'fall');
  assert.equal(demo.status, 'live');
  assert.equal(demo.sessionId, '7');
  assert.equal(rtsp.kind, 'rtsp');
  assert.equal(rtsp.status, 'error');
});

test('start sends spec settings with the region in percent', async () => {
  const s = setup({'POST /api/mobile/monitoring-sessions': [201, {code: 'SESSION_STARTED', message: '', data: {session_id: '9', status: 'PREPARING'}}]});
  const id = await s.api.start(base, '1001', {roi: [0.1, 0.25, 0.9, 0.8], dwell_seconds: 3, min_people: 1, detect_falls: true, detect_presence: false, presence_seconds: 30});
  assert.equal(id, '9');
  assert.deepEqual(s.requests[0].body, {camera_id: '1001', settings: {detect_falls: true, detect_presence: false, presence_seconds: 30, roi: {left: 10, top: 25, right: 90, bottom: 80}}});
});

test('error envelope becomes ApiError with code and message', async () => {
  const s = setup({'PUT /api/mobile/detections/3/action': [409, {code: 'ACTION_VERSION_CONFLICT', message: '다른 변경사항이 있어요.', data: null}]});
  await assert.rejects(s.api.saveAction(base, '3', 'attention', '메모', 0), e => e.code === 'ACTION_VERSION_CONFLICT' && e.message === '다른 변경사항이 있어요.' && e.status === 409);
  assert.deepEqual(s.requests[0].body, {status: 'IN_PROGRESS', memo: '메모', expected_version: 0});
});

test('204 delete resolves without a body', async () => {
  const s = setup({'DELETE /api/mobile/cameras/1003': [204, null]});
  assert.equal(await s.api.removeCamera(base, '1003'), null);
});

test('detection detail becomes an incident with labelled scenes', async () => {
  const s = setup({'GET /api/mobile/detections/3': ok('DETECTION_FETCHED', {
    event_id: '3', type: 'FALL_SUSPECTED', type_label: '낙상 의심 장면', location: '1층 복도', detected_at: '2026-10-27T01:00:00+00:00',
    action_status: 'IN_PROGRESS', thumbnail_url: '/api/mobile/detections/3/scenes/1/image', ai_description: '쓰러진 자세가 이어졌습니다.',
    action: {event_id: '3', exists: true, status: 'IN_PROGRESS', memo: '현장 출동', version: 2},
    scenes: [{scene_id: '1', order: 1, relative_seconds: -2, image_url: '/api/mobile/detections/3/scenes/1/image'}, {scene_id: '2', order: 2, relative_seconds: 0, image_url: '/api/mobile/detections/3/scenes/2/image'}],
  })});
  const incident = await s.api.record(base, '3');
  assert.equal(incident.status, 'attention');
  assert.equal(incident.note, '현장 출동');
  assert.deepEqual({...incident.action}, {exists: true, version: 2});
  assert.equal(s.incidentTitle(incident), '낙상 의심 장면');
  assert.equal(s.incidentText(incident), '쓰러진 자세가 이어졌습니다.');
  assert.equal(incident.analysis.frames[0].label, '감지 2.0초 전');
  assert.equal(incident.analysis.frames[1].label, '감지 시점');
  assert.equal(s.mediaUrl(base, incident, 1), base + '/api/mobile/detections/3/scenes/2/image');
});

test('detection list passes search, status and session filters', async () => {
  const s = setup({'GET /api/mobile/detections': ok('DETECTIONS_FETCHED', {items: [], total: 0, counts: {all: 5, unreviewed: 2, in_progress: 1, resolved: 2}, next_cursor: null})});
  const page = await s.api.detections(base, {query: '낙상 ', status: 'UNREVIEWED', sessionId: '7', limit: 30});
  assert.equal(s.requests[0].url, '/api/mobile/detections?query=%EB%82%99%EC%83%81&status=UNREVIEWED&session_id=7&limit=30');
  assert.equal(page.counts.all, 5);
});

test('assistant creates a conversation and polls a slow answer by turn id', async () => {
  let polls = 0;
  const s = setup({
    'POST /api/mobile/assistant/conversations': [201, {code: 'CONVERSATION_CREATED', message: '', data: {conversation_id: '1'}}],
    'POST /api/mobile/assistant/conversations/1/turns': [201, {code: 'ASSISTANT_TURN_CREATED', message: '', data: {response_status: 'PROCESSING'}}],
    'GET /api/mobile/assistant/conversations/1/turns/*': () => { polls += 1; return ok('ASSISTANT_TURN_FETCHED', {response_status: 'SUCCEEDED', answer: '오늘 낙상 후보는 1건입니다.', engine: 'llm',
      related_detections: [{event_id: '3', location: '1층 복도', detected_at: '2026-10-27T01:00:00+00:00', type_label: '낙상 의심 장면'}]}); },
  });
  const conversation = {current: null};
  const reply = await s.api.ask(base, conversation, '오늘 낙상 후보 보여줘', '3');
  assert.equal(conversation.current, '1');
  assert.equal(reply.answer, '오늘 낙상 후보는 1건입니다.');
  assert.equal(reply.records[0].id, '3');
  assert.equal(polls, 1);
  const turn = s.requests[1].body;
  assert.match(turn.turn_id, /^[A-Za-z0-9-]+$/);
  assert.equal(turn.selected_event_id, '3');
  assert.ok(s.requests[2].url.endsWith('/turns/' + turn.turn_id));
});

test('assistant starts a new conversation when the server forgot the old one', async () => {
  const s = setup({
    'POST /api/mobile/assistant/conversations/old/turns': [404, {code: 'CONVERSATION_NOT_FOUND', message: '대화를 찾을 수 없어요.', data: null}],
    'POST /api/mobile/assistant/conversations': [201, {code: 'CONVERSATION_CREATED', message: '', data: {conversation_id: '2'}}],
    'POST /api/mobile/assistant/conversations/2/turns': [201, {code: 'ASSISTANT_TURN_CREATED', message: '', data: {response_status: 'SUCCEEDED', answer: '네', related_detections: []}}],
  });
  const conversation = {current: 'old'};
  const reply = await s.api.ask(base, conversation, '사용법 알려줘');
  assert.equal(reply.answer, '네');
  assert.equal(conversation.current, '2');
});
