import {Camera, DetectionPage, DetectionSettings, Incident, LiveState, MonitoringStatus, ReviewStatus, VoiceReply, emptyMetrics} from './types';
import {File} from 'expo-file-system';
import {fetch as expoFetch} from 'expo/fetch';
export const DEFAULT_SERVER='http://10.0.2.2:8765';
export function cleanBase(base:string) { const b=base.trim().replace(/\/+$/,''); if(!/^https?:\/\/[^\s/]+(?::\d+)?$/i.test(b)) throw new Error('http://주소:포트 형식으로 입력해 주세요.'); return b; }

/** 서버가 돌려준 커스텀 결과 코드(code)를 함께 담는 오류. 앱은 문구가 아니라 code로 분기한다. */
export class ApiError extends Error { constructor(message:string,public code:string|null,public status:number){super(message);this.name='ApiError';} }
const TIMEOUT_MESSAGE='서버 응답을 기다리는 시간이 길어졌어요. 연결을 확인해 주세요.';
const NETWORK_MESSAGE='PC 분석 서버에 연결할 수 없어요. 서버 실행과 주소를 확인해 주세요.';

async function send(base:string,path:string,init:RequestInit,timeout:number){const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeout);try{const res=await expoFetch(base+path,{...init,signal:ctrl.signal,headers:{...(init.body instanceof FormData?{}:{'Content-Type':'application/json'}),...init.headers}});let body:any=null;if(res.status!==204){try{body=await res.json()}catch{body=null}}return{res,body};}catch(e){if(ctrl.signal.aborted||(e instanceof Error&&e.name==='AbortError'))throw new ApiError(TIMEOUT_MESSAGE,'REQUEST_TIMEOUT',0);if(e instanceof TypeError||(e instanceof Error&&/^fetch failed:/i.test(e.message)))throw new ApiError(NETWORK_MESSAGE,'NETWORK_UNREACHABLE',0);throw e}finally{clearTimeout(timer)}}

/** AI 서비스로 그대로 전달되는 기존 경로(상태 확인·음성 인식·음성 합성). */
export async function request<T>(base:string,path:string,init:RequestInit={},timeout=12000):Promise<T>{const{res,body}=await send(base,path,init,timeout);if(!res.ok){const msg=typeof body?.message==='string'?body.message:typeof body?.detail==='string'?body.detail:`요청을 처리하지 못했어요 (${res.status})`;throw new ApiError(msg,typeof body?.code==='string'?body.code:null,res.status)}return body as T;}

/** API 명세서 경로. 공통 응답 {code, message, data}의 data를 돌려준다. 204는 null. */
export async function call<T>(base:string,path:string,init:RequestInit={},timeout=12000):Promise<T>{const{res,body}=await send(base,path,init,timeout);if(!res.ok)throw new ApiError(typeof body?.message==='string'?body.message:`요청을 처리하지 못했어요 (${res.status})`,typeof body?.code==='string'?body.code:null,res.status);return (body?.data??null) as T;}

const STATUS_FROM_API:Record<string,ReviewStatus>={UNREVIEWED:'unreviewed',IN_PROGRESS:'attention',RESOLVED:'resolved'};
const STATUS_TO_API:Record<ReviewStatus,string>={unreviewed:'UNREVIEWED',attention:'IN_PROGRESS',resolved:'RESOLVED'};
const KIND_FROM_TYPE:Record<string,string>={FALL_SUSPECTED:'fall_candidate',LONG_STAY:'long_presence',ZONE_PRESENCE:'zone_occupancy',SCENE_ANALYSIS:'scene_description'};
export const toApiStatus=(status:ReviewStatus)=>STATUS_TO_API[status];

function toCamera(c:any):Camera{const status:Camera['status']=c.status==='RUNNING'||c.status==='PREPARING'?'live':c.status==='PAUSED'?'paused':c.status==='ERROR'?'error':'idle';return{id:String(c.camera_id),name:c.camera_name,location:c.location,kind:c.type==='DEMO'?'sample':'rtsp',source:c.preview_asset_key==='demo-fall'?'fall':c.type==='DEMO'?'normal':'',status,sessionId:c.current_session_id??null};}

function seconds(from?:string|null,to?:string|null){const a=from?Date.parse(from):NaN;const b=to?Date.parse(to):Date.now();return Number.isFinite(a)&&Number.isFinite(b)?Math.max(0,(b-a)/1000):0;}
function toLive(d:any):LiveState{const m=d?.monitoring??{};const status=(m.status??'IDLE') as MonitoringStatus;const running=status==='PREPARING'||status==='RUNNING'||status==='PAUSED';const counts=d?.counts??{};return{status,camera_id:m.camera_id??null,session_id:m.session_id??null,running,paused:status==='PAUSED',ended:status==='ENDED',error:status==='FAILED'?(m.last_error_message??'영상 분석에 실패했어요.'):null,error_code:m.last_error_code??null,frame_seq:Number(m.frame_number)||0,source_time:running?seconds(m.started_at,m.frame_captured_at):0,metrics:{...emptyMetrics,...(m.metrics??{})},counts:{unreviewed:Number(counts.unreviewed)||0,in_progress:Number(counts.in_progress)||0,cameras:Number(counts.cameras)||0},detection_revision:Number(d?.detection_revision)||0,server_instance_id:String(d?.server_instance_id??'')};}

function sceneLabel(relative:unknown,index:number){if(typeof relative!=='number')return`장면 ${index+1}`;if(Math.abs(relative)<.05)return'감지 시점';return`감지 ${Math.abs(relative).toFixed(1)}초 ${relative<0?'전':'후'}`;}
/** 감지 목록 항목·상세 응답을 화면용 Incident로 바꾼다. */
export function toIncident(d:any):Incident{const scenes:any[]=Array.isArray(d.scenes)?d.scenes:[];return{id:String(d.event_id),filename:d.type_label??'',location:d.location??'',created_at:d.detected_at??'',status:STATUS_FROM_API[d.action?.status??d.action_status]??'unreviewed',note:d.action?.memo??'',thumbnail:d.thumbnail_url??null,sessionId:d.monitoring_session_id??null,action:d.action?{exists:!!d.action.exists,version:typeof d.action.version==='number'?d.action.version:null}:undefined,analysis:{event_kind:KIND_FROM_TYPE[d.type]??'scene_description',text:d.ai_description??undefined,frames:scenes.map((s,i)=>({name:String(s.scene_id),label:sceneLabel(s.relative_seconds,i),url:s.image_url}))}};}

const enc=encodeURIComponent;
export type DetectionQuery={query?:string;status?:'ALL'|'UNREVIEWED'|'IN_PROGRESS'|'RESOLVED';sessionId?:string|null;limit?:number;cursor?:string|null};
async function detections(b:string,q:DetectionQuery={}):Promise<DetectionPage>{const params=[q.query?.trim()?`query=${enc(q.query.trim())}`:'',q.status&&q.status!=='ALL'?`status=${q.status}`:'',q.sessionId?`session_id=${enc(q.sessionId)}`:'',q.limit?`limit=${q.limit}`:'',q.cursor?`cursor=${enc(q.cursor)}`:''].filter(Boolean).join('&');const d=await call<any>(b,'/api/mobile/detections'+(params?'?'+params:''));return{items:(d.items??[]).map(toIncident),total:Number(d.total)||0,counts:d.counts??{all:0,unreviewed:0,in_progress:0,resolved:0},next_cursor:d.next_cursor??null};}
/** 조건에 맞는 감지 기록을 모든 페이지에서 읽는다(이번 관제 기록 등). */
async function allDetections(b:string,q:DetectionQuery={}):Promise<Incident[]>{const items:Incident[]=[];let cursor:string|null=null;for(let page=0;page<20;page++){const r:DetectionPage=await detections(b,{...q,limit:100,cursor});items.push(...r.items);if(!r.next_cursor)break;cursor=r.next_cursor;}return [...new Map(items.map(i=>[i.id,i])).values()];}

const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const turnId=()=>`${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
function toReply(t:any):VoiceReply{return{answer:String(t.answer??''),intent:String(t.engine??'assistant'),generated:false,records:(t.related_detections??[]).map((r:any)=>({id:String(r.event_id),location:r.location,created_at:r.detected_at,label:r.type_label}))};}
/** 도우미 질문. 대화 ID로 맥락을 유지하고, 답변이 늦으면 같은 질문 ID로 결과를 다시 조회한다. */
async function ask(b:string,conversation:{current:string|null},question:string,selectedEventId?:string|null):Promise<VoiceReply>{const deadline=Date.now()+30000;const id=turnId();const body=JSON.stringify({turn_id:id,question,selected_event_id:selectedEventId||undefined});
  const newConversation=async()=>{const c=await call<{conversation_id:string}>(b,'/api/mobile/assistant/conversations',{method:'POST'});conversation.current=c.conversation_id;return c.conversation_id;};
  let conv=conversation.current??await newConversation();let turn:any=null;
  try{turn=await call<any>(b,`/api/mobile/assistant/conversations/${enc(conv)}/turns`,{method:'POST',body},30000);}
  catch(e){if(e instanceof ApiError&&e.code==='CONVERSATION_NOT_FOUND'){conv=await newConversation();turn=await call<any>(b,`/api/mobile/assistant/conversations/${enc(conv)}/turns`,{method:'POST',body},30000);}else if(!(e instanceof ApiError&&e.code==='REQUEST_TIMEOUT'))throw e;}
  while((!turn||turn.response_status==='PROCESSING')&&Date.now()<deadline){await sleep(1000);try{turn=await call<any>(b,`/api/mobile/assistant/conversations/${enc(conv)}/turns/${enc(id)}`);}catch(e){if(!(e instanceof ApiError&&(e.code==='REQUEST_TIMEOUT'||e.code==='TURN_NOT_FOUND')))throw e;}}
  if(!turn||turn.response_status==='PROCESSING')throw new ApiError(TIMEOUT_MESSAGE,'REQUEST_TIMEOUT',0);
  if(turn.response_status==='FAILED')throw new ApiError('답변을 만들지 못했어요. 잠시 후 다시 질문해 주세요.',turn.failure_code??null,200);
  return toReply(turn);}

export const api={
  health:(b:string)=>request<any>(b,'/api/health'),
  state:async(b:string,sessionId?:string|null)=>toLive(await call<any>(b,'/api/mobile/state'+(sessionId?`?session_id=${enc(sessionId)}`:''),{},4000)),
  cameras:async(b:string)=>(((await call<any>(b,'/api/mobile/cameras')).items??[]) as any[]).map(toCamera),
  addCamera:async(b:string,data:{name:string;location:string;source:string})=>(await call<{camera_id:string}>(b,'/api/mobile/cameras',{method:'POST',body:JSON.stringify({camera_name:data.name,location:data.location,rtsp_url:data.source})})).camera_id,
  removeCamera:(b:string,id:string)=>call<null>(b,`/api/mobile/cameras/${enc(id)}`,{method:'DELETE'}),
  /** 관심 구역은 기기에 0~1 비율로 저장하고 서버에는 0~100%로 보낸다. */
  start:async(b:string,cameraId:string,s:DetectionSettings)=>(await call<{session_id:string}>(b,'/api/mobile/monitoring-sessions',{method:'POST',body:JSON.stringify({camera_id:cameraId,settings:{detect_falls:s.detect_falls,detect_presence:s.detect_presence,presence_seconds:s.presence_seconds,roi:{left:Math.round(s.roi[0]*1000)/10,top:Math.round(s.roi[1]*1000)/10,right:Math.round(s.roi[2]*1000)/10,bottom:Math.round(s.roi[3]*1000)/10}}})},30000)).session_id,
  control:(b:string,sessionId:string,command:'PAUSE'|'RESUME'|'STOP')=>call<any>(b,`/api/mobile/monitoring-sessions/${enc(sessionId)}`,{method:'PATCH',body:JSON.stringify({command})}),
  detections,allDetections,
  record:async(b:string,id:string)=>toIncident(await call<any>(b,`/api/mobile/detections/${enc(id)}`)),
  saveAction:(b:string,id:string,status:ReviewStatus,memo:string,expectedVersion:number|null)=>call<any>(b,`/api/mobile/detections/${enc(id)}/action`,{method:'PUT',body:JSON.stringify({status:STATUS_TO_API[status],memo,expected_version:expectedVersion})}),
  ask,
  transcribe:async(b:string,uri:string)=>{
  const file=new File(uri);
  if(!file.exists||file.size===0)throw new Error('녹음 파일이 비어 있거나 없어졌어요. 다시 말해 주세요.');
  const form=new FormData();
  // Expo fetch serializes File.bytes(); legacy {uri, name, type} parts are unsupported.
  // Let fetch set the multipart boundary and keep the recorder's actual filename.
  // 녹음 파일(m4a)을 그대로 보내므로 WAV만 받는 /api/mobile/speech/transcriptions 대신 기존 경로를 쓴다.
  form.append('file',file);
  return request<{text:string;seconds:number}>(b,'/api/speech/transcribe',{method:'POST',body:form},60000);
}};
export function frameUrl(base:string,sessionId:string,seq:number){return`${base}/api/mobile/monitoring-sessions/${enc(sessionId)}/frame?seq=${seq}`;}
export function mediaUrl(base:string,record:Incident,frameIndex=0){const f=record.analysis?.frames?.[frameIndex];const url=f?.url??(frameIndex===0?record.thumbnail:null);return url?base+url:null}
export function incidentTitle(r:Incident){const k=String(r.analysis?.event_kind??r.analysis?.source??'');return /fall/.test(k)?'낙상 의심 장면':/presence|loiter/.test(k)?'장기 체류 후보':/zone_occupancy|live_rule/.test(k)?'구역 내 사람 감지':'장면 분석 기록'}
export function incidentText(r:Incident){const d=r.analysis?.description;return (typeof d==='string'?d:d?.korean||d?.text)||String(r.analysis?.text??'저장된 장면을 확인하고 조치 내용을 남겨 주세요.')}
export function when(value:string){const d=new Date(value.endsWith('Z')||/[+-]\d\d:\d\d$/.test(value)?value:value+'Z');return Number.isNaN(d.getTime())?value:d.toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});}
export type IncidentKind='fall'|'presence'|'zone'|'other';
export function incidentKind(r:Incident):IncidentKind{const k=String(r.analysis?.event_kind??r.analysis?.source??'');return /fall/.test(k)?'fall':/presence|loiter/.test(k)?'presence':/zone_occupancy|live_rule/.test(k)?'zone':'other'}
