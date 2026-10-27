import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,BackHandler,Pressable,StyleSheet,Vibration,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import {useFonts,NotoSansKR_400Regular,NotoSansKR_700Bold} from '@expo-google-fonts/noto-sans-kr';
import {Cctv,ClipboardList,House,Settings,X} from 'lucide-react-native';
import {api,ApiError,cleanBase,DEFAULT_SERVER,incidentTitle} from './src/api';
import {Camera,DetectionSettings,emptyLive,Incident,initialDetection,initialPreferences,LiveState,Preferences,ReviewStatus} from './src/types';
import {C,Emoji,Header,T} from './src/ui';
import {RecordsScreen,IncidentScreen} from './src/screens/Records';
import {SettingsScreen} from './src/screens/Settings';
import {VoiceSheet} from './src/screens/Voice';
import {HomeScreen,CamerasScreen,AddCameraScreen} from './src/screens/Core';
import {LiveScreen} from './src/screens/Live';
import {speakServer,stopSpeech} from './src/speechOutput';

type Screen='home'|'cameras'|'live'|'records'|'settings'|'detail'|'add';
const STORE='sightline.native.v1';
Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:false,shouldSetBadge:false})});
export default function App(){const[loaded,fontError]=useFonts({NotoSansKR_400Regular,NotoSansKR_700Bold});return <SafeAreaProvider><StatusBar style="dark"/>{loaded||fontError?<Sightline/>:<View style={{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:C.white}}><ActivityIndicator color={C.brand}/></View>}</SafeAreaProvider>}

function Sightline(){
 const[base,setBase]=useState(DEFAULT_SERVER),[prefs,setPrefs]=useState<Preferences>(initialPreferences),[detection,setDetection]=useState<DetectionSettings>(initialDetection),[ready,setReady]=useState(false);
 const[screen,setScreen]=useState<Screen>('home'),[cameras,setCameras]=useState<Camera[]>([]),[records,setRecords]=useState<Incident[]>([]),[sessionRecords,setSessionRecords]=useState<Incident[]>([]),[recordsVersion,setRecordsVersion]=useState(0),[live,setLive]=useState<LiveState>(emptyLive),[selected,setSelected]=useState<Camera|null>(null),[detail,setDetail]=useState<Incident|null>(null);
 const[connected,setConnected]=useState(false),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[voice,setVoice]=useState(false),[error,setError]=useState(''),[foreground,setForeground]=useState(true);
 const eventIds=useRef(new Set<string>()),seeded=useRef(false),revision=useRef(''),liveRef=useRef(live),prefsRef=useRef(prefs),voiceRef=useRef(voice),baseRef=useRef(base);
 liveRef.current=live;prefsRef.current=prefs;voiceRef.current=voice;baseRef.current=base;
 const insets=useSafeAreaInsets();
 useEffect(()=>{AsyncStorage.getItem(STORE).then(raw=>{if(raw){const v=JSON.parse(raw);if(v.base)setBase(cleanBase(v.base));if(v.preferences)setPrefs({...initialPreferences,...v.preferences});if(v.detection)setDetection({...initialDetection,...v.detection});}}).catch(()=>{}).finally(()=>setReady(true));},[]);
 useEffect(()=>{if(ready)AsyncStorage.setItem(STORE,JSON.stringify({base,preferences:prefs,detection})).catch(()=>setError('설정을 저장하지 못했어요. 저장 공간을 확인해 주세요.'));},[base,prefs,detection,ready]);
 // 카메라 카드에 현재 관제의 실패 사유를 붙인다.
 const withErrors=(cs:Camera[],s:LiveState)=>cs.map(c=>c.status==='error'&&c.id===s.camera_id?{...c,error:s.error}:c);
 // 앱 실행·복귀 시 상태·카메라·최근 감지를 조회한다. 이때 이미 있던 기록에는 알림을 보내지 않는다.
 const refresh=useCallback(async(server=base)=>{setLoading(true);try{const[h,s,c,r]=await Promise.all([api.health(server),api.state(server),api.cameras(server),api.detections(server,{limit:20})]);if(h.app!=='sightline')throw new Error('Sightline 분석 서버 주소를 확인해 주세요.');setCameras(withErrors(c,s));setRecords(r.items);r.items.forEach(i=>eventIds.current.add(i.id));if(s.session_id){const own=await api.allDetections(server,{sessionId:s.session_id});own.forEach(i=>eventIds.current.add(i.id));setSessionRecords(own)}else setSessionRecords([]);seeded.current=true;revision.current=s.server_instance_id+':'+s.detection_revision;setLive(s);setRecordsVersion(v=>v+1);setConnected(true);setError('');return true;}catch(e){setConnected(false);setError((e as Error).message);return false;}finally{setLoading(false)}},[base]);
 useEffect(()=>{if(ready)void refresh();},[ready,refresh]);
 const openRecord=useCallback(async(id:string)=>{try{const r=await api.record(baseRef.current,id);setDetail(r);setScreen('detail');setVoice(false)}catch(e){setError((e as Error).message)}},[]);
 useEffect(()=>{const sub=Notifications.addNotificationResponseReceivedListener(r=>{const id=r.notification.request.content.data?.recordId;if(typeof id==='string')void openRecord(id)});return()=>sub.remove();},[openRecord]);
 useEffect(()=>{const sub=AppState.addEventListener('change',state=>{const active=state==='active';setForeground(active);if(!active){stopSpeech();const sid=liveRef.current.session_id;if(liveRef.current.running&&sid)api.control(baseRef.current,sid,'STOP').catch(()=>{});}else void refresh();});return()=>sub.remove()},[refresh]);
 useEffect(()=>{if(!ready||!foreground)return;let cancelled=false;let timer:ReturnType<typeof setTimeout>;async function poll(){try{const next=await api.state(base);if(cancelled)return;const prev=liveRef.current;const changed=next.status!==prev.status||next.session_id!==prev.session_id||next.error!==prev.error;setLive(next);setConnected(true);if(changed){const cs=await api.cameras(base);if(cancelled)return;setCameras(withErrors(cs,next));if(next.session_id!==prev.session_id)setSessionRecords([])}
  // 상태의 server_instance_id·detection_revision이 바뀌었을 때만 감지 목록을 다시 읽는다.
  const rev=next.server_instance_id+':'+next.detection_revision;if(rev!==revision.current){revision.current=rev;const[recent,own]=await Promise.all([api.detections(base,{limit:20}),next.session_id?api.allDetections(base,{sessionId:next.session_id}):Promise.resolve([] as Incident[])]);if(cancelled)return;setRecords(recent.items);setSessionRecords(own);setRecordsVersion(v=>v+1);
  const fresh=[...own,...recent.items].filter(i=>!eventIds.current.has(i.id));[...own,...recent.items].forEach(i=>eventIds.current.add(i.id));const record=seeded.current?fresh.find(r=>/fall|presence|loiter/.test(String(r.analysis.event_kind))):undefined;seeded.current=true;if(record){const text=`${record.location}에 확인이 필요한 ${incidentTitle(record)}이 있어요.`;if(prefsRef.current.notifications&&prefsRef.current.vibration)Vibration.vibrate([0,180,120,180]);if(prefsRef.current.notifications)await Notifications.scheduleNotificationAsync({content:{title:'Sightline · 확인이 필요한 장면',body:text,data:{recordId:record.id}},trigger:null}).catch(()=>{});if(prefsRef.current.notifications&&prefsRef.current.spokenAlerts&&!voiceRef.current)void speakServer(base,text).catch(()=>setError('음성 알림을 재생하지 못했어요. 감지 기록에서 장면을 확인해 주세요.'));}}
 }catch(e){if(!cancelled){setConnected(false);if(liveRef.current.running)setError((e as Error).message)}}finally{if(!cancelled)timer=setTimeout(poll,liveRef.current.running?450:2500)}}void poll();return()=>{cancelled=true;clearTimeout(timer)}},[base,ready,foreground]);
 const back=useCallback(()=>{if(voice){setVoice(false);return true}if(screen==='detail'||screen==='settings')return false;if(screen==='live'||screen==='add'){setScreen('cameras');return true}if(screen!=='home'){setScreen('home');return true}return false},[screen,voice]);
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',back);return()=>sub.remove()},[back]);
 async function savePreferences(next:Preferences){if(next.notifications&&!prefs.notifications){try{await Notifications.setNotificationChannelAsync('default',{name:'위험 후보 알림',importance:Notifications.AndroidImportance.HIGH});const p=await Notifications.requestPermissionsAsync();if(p.status!=='granted'){Alert.alert('알림 권한이 필요해요','기기 설정에서 Sightline 알림을 허용해 주세요.');next={...next,notifications:false};}}catch(e){setError((e as Error).message);next={...next,notifications:false}}}setPrefs(next);}
 async function saveBase(value:string){const valid=cleanBase(value);const sid=liveRef.current.session_id;if(liveRef.current.running&&sid)await api.control(base,sid,'STOP');const h=await api.health(valid);if(h.app!=='sightline')throw new Error('Sightline 서버가 아니에요. 주소를 확인해 주세요.');await api.cameras(valid);eventIds.current.clear();seeded.current=false;revision.current='';setLive(emptyLive);setSessionRecords([]);setBase(valid);await refresh(valid);}
 // 한 번에 카메라 1대. 다른 카메라를 시작하면 서버가 기존 모바일 관제를 종료한다.
 async function startCamera(camera:Camera){setBusy(true);setError('');try{await api.start(base,camera.id,detection);setSessionRecords([]);const s=await api.state(base);setLive(s);setCameras(withErrors(await api.cameras(base),s));setConnected(true)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function control(action:'pause'|'resume'|'stop'){const sid=liveRef.current.session_id;if(!sid)return;setBusy(true);setError('');try{await api.control(base,sid,action==='pause'?'PAUSE':action==='resume'?'RESUME':'STOP');const s=await api.state(base);setLive(s);setCameras(withErrors(await api.cameras(base),s))}catch(e){setError((e as Error).message);try{setLive(await api.state(base))}catch{}}finally{setBusy(false)}}
 const choose=(c:Camera)=>{setSelected(c);setScreen('live');setError('')};
 const activeTab=screen==='detail'?'records':screen==='add'||screen==='live'?'cameras':screen;
 const showTabs=!['detail','add'].includes(screen);
 // 홈 미확인 카드와 기록 탭 배지는 상태 조회의 같은 집계값을 쓴다.
 const unseenCount=live.counts.unreviewed;
 return <SafeAreaView style={{flex:1,backgroundColor:C.bg}} edges={['top','left','right']}>
  {screen==='home'&&<Header title="Sightline" onVoice={()=>setVoice(true)}/>}
  {screen==='cameras'&&<Header title="실시간 관제" onVoice={()=>setVoice(true)}/>}
  {screen==='records'&&<Header title="감지 기록" onVoice={()=>setVoice(true)}/>}
  {error&&<Pressable accessibilityRole="button" accessibilityLabel="오류 안내 닫기" onPress={()=>setError('')} style={{marginHorizontal:16,marginBottom:8,paddingHorizontal:14,paddingVertical:11,borderRadius:14,backgroundColor:C.redpale,flexDirection:'row',alignItems:'center',gap:10}}><Emoji name="warning" size={22}/><T style={{color:C.red,fontSize:12,lineHeight:19,flex:1}}>{error}</T><X size={18} color={C.red}/></Pressable>}
  <View style={{flex:1}}>
  {screen==='home'&&<HomeScreen connected={connected} cameras={cameras} records={records} live={live} counts={live.counts} onCameras={()=>setScreen('cameras')} onSettings={()=>setScreen('settings')} onOpenRecord={id=>void openRecord(id)} onCamera={choose} onRecords={()=>setScreen('records')} onAdd={()=>setScreen('add')} onVoice={()=>setVoice(true)}/>}
  {screen==='cameras'&&<CamerasScreen cameras={cameras} connected={connected} loading={loading} onCamera={choose} onAdd={()=>setScreen('add')} onRefresh={()=>void refresh()}/>}
  {screen==='live'&&selected&&<LiveScreen camera={cameras.find(c=>c.id===selected.id)??selected} live={live.camera_id===selected.id?live:emptyLive} sessionRecords={live.camera_id===selected.id?sessionRecords:[]} base={base} busy={busy} onBack={()=>setScreen('cameras')} onVoice={()=>setVoice(true)} onStart={()=>void startCamera(selected)} onControl={a=>void control(a)} onSettings={()=>setScreen('settings')} onRecord={id=>void openRecord(id)} onDelete={selected.kind==='rtsp'?()=>Alert.alert('카메라 삭제','등록된 카메라를 삭제할까요?',[{text:'취소',style:'cancel'},{text:'삭제',style:'destructive',onPress:()=>{void api.removeCamera(base,selected.id).then(()=>{setSelected(null);setScreen('cameras');void refresh()}).catch(e=>setError(e.message))}}]):undefined}/>}
  {screen==='records'&&<RecordsScreen base={base} version={recordsVersion} onOpen={r=>void openRecord(r.id)} onRefresh={()=>void refresh()}/>}
  {screen==='detail'&&detail&&<IncidentScreen incident={detail} base={base} onBack={()=>setScreen('records')} onLive={()=>setScreen('cameras')} onSave={async(status:ReviewStatus,note:string)=>{try{await api.saveAction(base,detail.id,status,note,detail.action?.exists?detail.action.version:null);}catch(e){
   // 다른 기기에서 먼저 저장했으면 최신 version을 다시 읽어 두고, 입력한 내용은 화면에 남긴다.
   if(e instanceof ApiError&&e.code==='ACTION_VERSION_CONFLICT')api.record(base,detail.id).then(setDetail).catch(()=>{});throw e;}
  const saved=await api.record(base,detail.id);setDetail(saved);setRecords(prev=>prev.map(r=>r.id===saved.id?saved:r));setRecordsVersion(v=>v+1);}}/>}
  {screen==='settings'&&<SettingsScreen onBack={()=>setScreen('home')} base={base} connected={connected} preferences={prefs} detection={detection} onSaveBase={saveBase} onPreferences={p=>void savePreferences(p)} onDetection={d=>{setDetection(d);if(live.running)Alert.alert('감지 설정 저장','다음 분석 시작부터 새 설정을 적용합니다.')}} onVoice={()=>setVoice(true)} onCameras={()=>setScreen('cameras')}/>}
  {screen==='add'&&<AddCameraScreen onBack={()=>setScreen('cameras')} onAdd={async data=>{const id=await api.addCamera(base,data);const cs=await api.cameras(base);setCameras(withErrors(cs,liveRef.current));const c=cs.find(x=>x.id===id);if(c)choose(c);else setScreen('cameras')}}/>}
  </View>
  {showTabs&&<View style={[A.tabs,{paddingBottom:Math.max(insets.bottom,9)}]}>{([{key:'home',label:'홈',Icon:House},{key:'cameras',label:'실시간',Icon:Cctv},{key:'records',label:'기록',Icon:ClipboardList},{key:'settings',label:'설정',Icon:Settings}] as const).map(({key,label,Icon})=><Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected:activeTab===key}} testID={`tab-${key}`} key={key} onPress={()=>setScreen(key)} style={A.tab}><Icon size={24} strokeWidth={activeTab===key?2.4:1.8} color={activeTab===key?C.ink:C.subtle}/><T bold={activeTab===key} style={{fontSize:11,lineHeight:16,color:activeTab===key?C.ink:C.subtle}}>{label}</T>{key==='records'&&unseenCount>0&&<View style={A.dot}><T bold style={{fontSize:9,lineHeight:13,color:C.white}}>{unseenCount>99?'99+':unseenCount}</T></View>}</Pressable>)}</View>}
  {voice&&<VoiceSheet visible={voice} base={base} selectedEventId={screen==='detail'?detail?.id??null:null} readAnswers={prefs.readAnswers} onClose={()=>setVoice(false)} onOpenRecord={id=>void openRecord(id)}/>}
 </SafeAreaView>
}
const A=StyleSheet.create({tabs:{flexDirection:'row',borderTopWidth:1,borderTopColor:C.line,paddingTop:8,backgroundColor:C.white},tab:{flex:1,alignItems:'center',justifyContent:'center',gap:3,minHeight:56},dot:{position:'absolute',top:0,left:'52%',minWidth:17,height:17,paddingHorizontal:4,borderRadius:9,backgroundColor:C.red,alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:C.white}});
