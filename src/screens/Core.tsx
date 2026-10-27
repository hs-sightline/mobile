import React, {useState} from 'react';
import {ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, TextInput, View} from 'react-native';
import {ChevronRight, MapPin, Plus} from 'lucide-react-native';
import {incidentKind, incidentTitle, when} from '../api';
import {Camera, Incident, LiveState} from '../types';
import {Badge, BottomBar, Button, C, Card, Emoji, EmojiName, EmojiTile, EmptyState, Header, Muted, Notice, Page, S, SectionHeader, T, Title, Tone} from '../ui';

const samplePreview = require('../../assets/sightline/fall-before.jpg');
export const kindEmoji: Record<ReturnType<typeof incidentKind>, EmojiName> = {fall:'warning', presence:'hourglass', zone:'people', other:'film'};
export const reviewEmoji: Record<Incident['status'], EmojiName> = {unreviewed:'bell', attention:'eyes', resolved:'check'};

function CameraPreview({camera,height=172}: {camera:Camera;height?:number}) {
  return <View style={{height,borderRadius:16,overflow:'hidden',backgroundColor:'#E6EAF0',alignItems:'center',justifyContent:'center'}}>
    {camera.kind==='sample'&&camera.source==='fall'?<Image source={samplePreview} accessibilityLabel="낙상 재연 시연 영상의 미리보기" resizeMode="cover" style={{width:'100%',height:'100%'}}/>:<><Emoji name="camera" size={height>140?56:44}/><Muted style={{fontSize:12,marginTop:6}}>{camera.kind==='sample'?'일상동작 시연 영상':'연결 후 실시간 화면 표시'}</Muted></>}
    {camera.status==='live'&&<View style={{position:'absolute',left:10,top:10,backgroundColor:C.red,paddingHorizontal:8,paddingVertical:3,borderRadius:6,flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:6,height:6,borderRadius:3,backgroundColor:C.white}}/><T bold style={{fontSize:10,lineHeight:16,color:C.white}}>LIVE</T></View>}
    {camera.kind==='sample'&&<View style={{position:'absolute',left:10,bottom:10,backgroundColor:'rgba(20,27,45,0.78)',paddingHorizontal:8,paddingVertical:3,borderRadius:6}}><T style={{fontSize:10,lineHeight:16,color:C.white}}>공개 재연 시연 영상</T></View>}
  </View>;
}
export function CameraStatus({camera}: {camera:Camera}) {
  const state={idle:{label:'대기',tone:'gray'},live:{label:'분석 중',tone:'green'},paused:{label:'일시 정지',tone:'amber'},error:{label:'연결 확인',tone:'red'}}[camera.status] as {label:string;tone:Tone};
  return <Badge text={state.label} tone={state.tone} dot/>;
}
export function RecordItem({record,onPress,testID,thumb}: {record:Incident;onPress:()=>void;testID?:string;thumb?:React.ReactNode}) {
  const status={unreviewed:['미확인','red'],attention:['확인 중','amber'],resolved:['처리 완료','green']}[record.status] as [string,Tone];
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={incidentTitle(record)+' 상세 보기'} onPress={onPress} style={({pressed})=>[{flexDirection:'row',gap:14,paddingVertical:14,paddingHorizontal:16,alignItems:'center',borderRadius:16},pressed&&{backgroundColor:C.bg}]}>
    {thumb??<EmojiTile name={kindEmoji[incidentKind(record)]} size={48} tint={record.status==='unreviewed'?C.redpale:C.bg}/>}
    <View style={{flex:1,gap:3}}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><T bold numberOfLines={1} style={{fontSize:15,lineHeight:23,flexShrink:1}}>{incidentTitle(record)}</T>{record.status==='unreviewed'&&<View style={{width:6,height:6,borderRadius:3,backgroundColor:C.red}}/>}</View><Muted numberOfLines={1} style={{fontSize:12,lineHeight:18}}>{record.location||'장소 정보 없음'} · {when(record.created_at)}</Muted></View>
    <Badge text={status[0]} tone={status[1]}/>
  </Pressable>;
}

export function HomeScreen({connected,cameras,records,live,counts,onCameras,onSettings,onOpenRecord,onCamera,onRecords,onAdd,onVoice}: {connected:boolean;cameras:Camera[];records:Incident[];live:LiveState;counts:LiveState['counts'];onCameras:()=>void;onSettings:()=>void;onOpenRecord:(id:string)=>void;onCamera:(camera:Camera)=>void;onRecords:()=>void;onAdd:()=>void;onVoice:()=>void}) {
  // 건수는 최근 목록이 아니라 서버의 전체 집계값(상태 조회의 counts)을 쓴다.
  const unseen={length:counts.unreviewed};
  const attention={length:counts.in_progress};
  const recent=[...records].sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,3);
  const featured=cameras.find(camera=>camera.id===live.camera_id)||cameras.find(camera=>camera.kind==='sample')||cameras[0];
  const ordered=featured?[featured,...cameras.filter(camera=>camera.id!==featured.id)]:cameras;
  const menu:{label:string;emoji:EmojiName;onPress:()=>void;testID:string}[]=[{label:'실시간 관제',emoji:'camera',onPress:onCameras,testID:'home-menu-live'},{label:'감지 기록',emoji:'clipboard',onPress:onRecords,testID:'home-menu-records'},{label:'음성 조회',emoji:'mic',onPress:onVoice,testID:'home-menu-voice'},{label:'카메라 추가',emoji:'plus',onPress:onAdd,testID:'home-menu-add'}];
  return <Page>
    <Pressable accessibilityRole="button" accessibilityLabel={connected?'분석 서버 연결됨':'분석 서버 연결 설정'} onPress={onSettings} style={{flexDirection:'row',alignItems:'center',gap:6,alignSelf:'flex-start',backgroundColor:C.white,paddingHorizontal:11,paddingVertical:5,borderRadius:999,marginBottom:14}}><View style={{width:7,height:7,borderRadius:4,backgroundColor:connected?C.green:C.amber}}/><T bold style={{fontSize:12,color:connected?C.green:C.amber}}>{connected?'분석 서버 연결됨':'서버 연결이 필요해요'}</T></Pressable>

    {unseen.length?<Card flat onPress={onRecords} testID="home-hero" accessibilityLabel={`미확인 감지 ${unseen.length}건 확인하기`} style={{padding:20,flexDirection:'row',alignItems:'center',backgroundColor:'#FFF1F1'}}>
      <View style={{flex:1}}><T bold style={{color:C.red,fontSize:13}}>지금 확인이 필요해요</T><T bold style={{fontSize:22,lineHeight:32,marginTop:4,letterSpacing:-.5}}>미확인 장면 {unseen.length}건</T><View style={{flexDirection:'row',alignItems:'center',marginTop:12,alignSelf:'flex-start',backgroundColor:C.red,paddingLeft:14,paddingRight:8,paddingVertical:7,borderRadius:999}}><T bold style={{color:C.white,fontSize:13}}>바로 확인하기</T><ChevronRight size={16} color={C.white}/></View></View>
      <Emoji name="siren" size={92}/>
    </Card>:<Card onPress={featured?()=>onCamera(featured):onCameras} testID="home-hero" accessibilityLabel="실시간 관제 열기" style={{padding:20,flexDirection:'row',alignItems:'center',backgroundColor:C.brand,boxShadow:'0px 8px 20px rgba(51,102,255,0.28)'}}>
      <View style={{flex:1}}><T bold style={{color:'#C9D7FF',fontSize:13}}>새로 확인할 장면이 없어요</T><T bold style={{fontSize:22,lineHeight:32,marginTop:4,color:C.white,letterSpacing:-.5}}>{'오늘도 현장을\n살펴보고 있어요'}</T><View style={{flexDirection:'row',alignItems:'center',marginTop:12,alignSelf:'flex-start',backgroundColor:'rgba(255,255,255,0.2)',paddingLeft:14,paddingRight:8,paddingVertical:7,borderRadius:999}}><T bold style={{color:C.white,fontSize:13}}>실시간 관제 보기</T><ChevronRight size={16} color={C.white}/></View></View>
      <Emoji name="shield" size={92}/>
    </Card>}

    <Card style={{marginTop:14,paddingVertical:18,paddingHorizontal:8,flexDirection:'row'}}>
      {menu.map(item=><Pressable key={item.label} testID={item.testID} accessibilityRole="button" accessibilityLabel={item.label} onPress={item.onPress} style={({pressed})=>[{flex:1,alignItems:'center',gap:8,paddingVertical:4,borderRadius:14},pressed&&{backgroundColor:C.bg}]}><EmojiTile name={item.emoji} size={56}/><T bold style={{fontSize:12,lineHeight:18,color:C.body}}>{item.label}</T></Pressable>)}
    </Card>

    <View style={{flexDirection:'row',gap:10,marginTop:14}}>
      {([['미확인',unseen.length,'건',unseen.length?C.red:C.ink,onRecords],['확인 중',attention.length,'건',C.ink,onRecords],['카메라',connected?counts.cameras:cameras.length,'대',C.ink,onCameras]] as const).map(([label,value,unit,color,press])=><Card key={label} onPress={press} accessibilityLabel={`${label} ${value}${unit}`} style={{flex:1,paddingVertical:14,paddingHorizontal:14}}><Muted style={{fontSize:12,lineHeight:18}}>{label}</Muted><View style={{flexDirection:'row',alignItems:'baseline',gap:2,marginTop:4}}><T bold style={{fontSize:24,lineHeight:32,color}}>{value}</T><Muted style={{fontSize:13}}>{unit}</Muted></View></Card>)}
    </View>

    {!connected&&<Notice emoji="plug">PC 분석 서버에 연결하면 카메라와 저장된 기록을 불러올 수 있어요. 상단의 연결 상태를 눌러 설정해 주세요.</Notice>}

    <SectionHeader title="실시간 관제" action="전체 보기" actionLabel="카메라 목록 보기" onAction={onCameras}/>
    {ordered.length?<ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginHorizontal:-20}} contentContainerStyle={{paddingHorizontal:20,gap:12,paddingBottom:6}}>
      {ordered.map((camera,index)=><Card key={camera.id} testID={index===0?'home-camera':'home-camera-'+camera.id} accessibilityLabel={camera.name+' 실시간 관제 열기'} onPress={()=>onCamera(camera)} style={{width:ordered.length===1?320:256,padding:10}}>
        <CameraPreview camera={camera} height={140}/>
        <View style={{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:6,paddingTop:12,paddingBottom:4}}><View style={{flex:1}}><T bold numberOfLines={1} style={{fontSize:15}}>{camera.name}</T><Muted numberOfLines={1} style={{fontSize:12,marginTop:1}}>{camera.location}</Muted></View><CameraStatus camera={camera}/></View>
      </Card>)}
    </ScrollView>:<Card onPress={onAdd} accessibilityLabel="카메라 연결하기" style={{padding:20,flexDirection:'row',alignItems:'center',gap:14}}><EmojiTile name="camera" size={52}/><View style={{flex:1}}><T bold style={{fontSize:15}}>등록된 카메라가 없어요</T><Muted style={{fontSize:12,marginTop:2}}>CCTV를 연결하고 분석을 시작해 보세요</Muted></View><ChevronRight size={20} color={C.subtle}/></Card>}

    <SectionHeader title="최근 감지 기록" action="전체 보기" actionLabel="감지 기록 전체 보기" onAction={onRecords}/>
    <Card style={{paddingVertical:4}}>
      {recent.length?recent.map(record=><RecordItem key={record.id} record={record} testID={'home-record-'+record.id} onPress={()=>onOpenRecord(record.id)}/>)
        :<View style={{alignItems:'center',paddingVertical:28,gap:10}}><Emoji name="sparkles" size={52}/><Muted style={{fontSize:13}}>새로운 위험 후보가 저장되면 여기에 표시돼요.</Muted></View>}
    </Card>
  </Page>;
}

export function CamerasScreen({cameras,connected,loading,onCamera,onAdd,onRefresh}: {cameras:Camera[];connected:boolean;loading:boolean;onCamera:(camera:Camera)=>void;onAdd:()=>void;onRefresh:()=>void}) {
  return <ScrollView keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={C.brand} colors={[C.brand]}/>} contentContainerStyle={{paddingHorizontal:20,paddingTop:6,paddingBottom:32,flexGrow:1}}>
    <Muted style={{fontSize:14}}>카메라를 선택해 실시간 분석을 시작하세요.</Muted>
    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:18,marginBottom:12}}><View style={{flexDirection:'row',gap:5}}><T bold style={{fontSize:16}}>등록된 카메라</T><T bold style={{fontSize:16,color:C.brand}}>{cameras.length}</T></View><Pressable accessibilityRole="button" accessibilityLabel="카메라 추가" testID="camera-add-open" onPress={onAdd} style={{flexDirection:'row',alignItems:'center',gap:4,minHeight:44,paddingHorizontal:12,backgroundColor:C.white,borderRadius:999,borderWidth:1,borderColor:C.line}}><Plus size={16} color={C.brand}/><T bold style={{color:C.brand,fontSize:13}}>카메라 추가</T></Pressable></View>
    {!connected&&<Notice error emoji="plug">분석 서버와 연결되지 않았어요. 설정에서 서버 주소를 확인해 주세요.</Notice>}
    {loading&&!cameras.length?<View style={S.empty}><ActivityIndicator color={C.brand} size="large"/><Muted>카메라 목록을 불러오고 있어요.</Muted></View>:cameras.length?<View style={{gap:14}}>{cameras.map(camera=><Card key={camera.id} testID={'camera-'+camera.id} accessibilityLabel={camera.name+' 관제 열기'} onPress={()=>onCamera(camera)} style={{padding:12}}>
      <CameraPreview camera={camera}/>
      <View style={{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:6,paddingTop:14,paddingBottom:4}}><View style={{flex:1}}><T bold style={{fontSize:17,lineHeight:26}}>{camera.name}</T><View style={{flexDirection:'row',alignItems:'center',gap:4,marginTop:2}}><MapPin size={13} color={C.muted}/><Muted style={{fontSize:12}}>{camera.location}</Muted></View></View><CameraStatus camera={camera}/></View>
      {camera.kind==='sample'&&<Muted style={{fontSize:11,lineHeight:18,marginTop:6,paddingHorizontal:6}}>공개 재연 영상으로 감지 흐름을 체험하는 시연 카메라입니다.</Muted>}{camera.error&&<T style={{color:C.red,fontSize:12,lineHeight:20,marginTop:6,paddingHorizontal:6}}>{camera.error}</T>}
    </Card>)}</View>:<EmptyState emoji="camera" title="연결된 카메라가 없어요" description="관제할 공간의 CCTV를 등록해 주세요." action={<Button title="카메라 연결하기" onPress={onAdd}/>}/>}
  </ScrollView>;
}

export function AddCameraScreen({onBack,onAdd}: {onBack:()=>void;onAdd:(data:{name:string;location:string;source:string})=>Promise<void>}) {
  const [name,setName]=useState('');
  const [location,setLocation]=useState('');
  const [source,setSource]=useState('');
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const save=async()=>{
    const values={name:name.trim(),location:location.trim(),source:source.trim()};
    if(!values.name||!values.location){setError('카메라 이름과 설치 장소를 입력해 주세요.');return;}
    if(!/^rtsps?:\/\/[^\s/]+(?:\/[^\s]*)?$/i.test(values.source)){setError('rtsp:// 또는 rtsps://로 시작하는 카메라 주소를 입력해 주세요.');return;}
    setLoading(true);setError('');
    try{await onAdd(values);}catch(e){setError(e instanceof Error?e.message:'카메라를 추가하지 못했어요. 서버 연결과 주소를 확인해 주세요.');}finally{setLoading(false);}
  };
  const ready=!!name.trim()&&!!location.trim()&&!!source.trim();
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}><Header title="카메라 연결" onBack={()=>{if(!loading)onBack();}}/><Page>
    <View style={{flexDirection:'row',alignItems:'center',gap:14,marginTop:4,marginBottom:6}}><View style={{flex:1}}><Title>새로운 공간을{'\n'}살펴볼게요</Title><Muted>실시간 영상을 받을 CCTV 정보를 입력해 주세요.</Muted></View><Emoji name="camera" size={76}/></View>
    <Card style={{padding:18,marginTop:18}}>
      <T bold style={[S.label,{marginTop:0}]}>카메라 이름</T><TextInput accessibilityLabel="카메라 이름" testID="camera-name" value={name} onChangeText={setName} placeholder="예: 1층 공용 복도" placeholderTextColor={C.subtle} maxLength={50} editable={!loading} style={[S.input,{backgroundColor:C.bg,borderColor:C.bg}]}/>
      <T bold style={S.label}>설치 장소</T><TextInput accessibilityLabel="카메라 설치 장소" testID="camera-location" value={location} onChangeText={setLocation} placeholder="예: 중앙관 1층" placeholderTextColor={C.subtle} maxLength={80} editable={!loading} style={[S.input,{backgroundColor:C.bg,borderColor:C.bg}]}/>
      <T bold style={S.label}>카메라 주소</T><TextInput accessibilityLabel="RTSP 카메라 주소" testID="camera-source" value={source} onChangeText={setSource} placeholder="rtsp://카메라주소/스트림" placeholderTextColor={C.subtle} maxLength={2048} autoCapitalize="none" autoCorrect={false} keyboardType="url" editable={!loading} style={[S.input,{backgroundColor:C.bg,borderColor:C.bg}]}/>
      <Muted style={{fontSize:12,lineHeight:20,marginTop:10}}>카메라 설정에서 확인한 RTSP 스트림 주소를 입력해 주세요. 분석 서버에서 접근할 수 있는 주소여야 합니다.</Muted>
    </Card>
    {error?<Notice error>{error}</Notice>:null}
    <Notice>등록한 카메라를 선택하고 분석을 시작하면 실제 스트림 연결 상태를 확인할 수 있어요.</Notice>
  </Page><BottomBar safe><View style={{flex:1}}><Button title={loading?'카메라 등록 중':'카메라 등록'} testID="camera-save" loading={loading} disabled={!ready&&!error} onPress={save}/></View></BottomBar></KeyboardAvoidingView>;
}
