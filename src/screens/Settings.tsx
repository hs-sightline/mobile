import React, {useEffect, useState} from 'react';
import {BackHandler, KeyboardAvoidingView, Platform, Pressable, Switch, TextInput, View} from 'react-native';
import {ChevronRight, Volume2} from 'lucide-react-native';
import {api, cleanBase} from '../api';
import {DetectionSettings, Preferences} from '../types';
import {Badge, BottomBar, Button, C, Card, Chip, Emoji, EmojiName, EmojiTile, Header, Muted, Notice, Page, Row, S, T, Title} from '../ui';

type Section='main'|'notifications'|'detection'|'roi'|'server';
function ToggleRow({title,description,value,onChange,disabled=false,testID,emoji,last=false}: {title:string;description:string;value:boolean;onChange:(value:boolean)=>void;disabled?:boolean;testID?:string;emoji?:EmojiName;last?:boolean}) {
  return <View style={[{flexDirection:'row',gap:12,alignItems:'center',paddingVertical:14,paddingHorizontal:16,opacity:disabled?.5:1},!last&&{borderBottomWidth:1,borderBottomColor:C.line}]}>{emoji&&<EmojiTile name={emoji} size={42}/>}<View style={{flex:1}}><T bold style={{fontSize:15,lineHeight:23}}>{title}</T><Muted style={{fontSize:12,lineHeight:19,marginTop:2}}>{description}</Muted></View><Switch testID={testID} accessibilityLabel={title} value={value} disabled={disabled} onValueChange={onChange} trackColor={{false:'#D5DAE1',true:C.brand}} thumbColor={C.white} style={{minHeight:44,minWidth:48}}/></View>;
}
function Intro({emoji,title,description}:{emoji:EmojiName;title:string;description:string}) {
  return <View style={{flexDirection:'row',alignItems:'center',gap:12,marginTop:4}}><View style={{flex:1}}><Title>{title}</Title><Muted style={{fontSize:13}}>{description}</Muted></View><Emoji name={emoji} size={76}/></View>;
}
const sectionTitles:Record<Section,string>={main:'설정',notifications:'알림과 음성',detection:'감지 설정',roi:'관심 구역 설정',server:'분석 서버 연결'};

export function SettingsScreen({base,connected,preferences,detection,onSaveBase,onPreferences,onDetection,onVoice,onCameras,onBack}: {base:string;connected:boolean;preferences:Preferences;detection:DetectionSettings;onSaveBase:(base:string)=>Promise<void>;onPreferences:(preferences:Preferences)=>void;onDetection:(detection:DetectionSettings)=>void;onVoice:()=>void;onCameras:()=>void;onBack?:()=>void}) {
  const [section,setSection]=useState<Section>('main');
  const [address,setAddress]=useState(base);
  const [testing,setTesting]=useState(false);
  const [serverResult,setServerResult]=useState('');
  const [serverError,setServerError]=useState('');
  const [draft,setDraft]=useState<DetectionSettings>(detection);
  const [roiFields,setRoiFields]=useState<string[]>(detection.roi.map(value=>String(Math.round(value*100))));
  const [roiError,setRoiError]=useState('');
  const [saved,setSaved]=useState(false);
  useEffect(()=>setAddress(base),[base]);
  useEffect(()=>{setDraft(detection);setRoiFields(detection.roi.map(value=>String(Math.round(value*100))));},[detection]);
  useEffect(()=>{
    const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(testing)return true;
      if(section!=='main'){setSection(section==='roi'?'detection':'main');return true;}
      if(onBack){onBack();return true;}
      return false;
    });
    return()=>subscription.remove();
  },[section,testing,onBack]);
  const open=(next:Section)=>{setSaved(false);setServerResult('');setServerError('');if(next==='detection')setDraft(detection);setSection(next);};
  const preference=(key:keyof Preferences,value:boolean)=>onPreferences({...preferences,[key]:value});
  const saveServer=async()=>{
    setTesting(true);setServerError('');setServerResult('');
    try{const normalized=cleanBase(address);await api.health(normalized);await onSaveBase(normalized);setAddress(normalized);setServerResult('서버 연결을 확인하고 주소를 저장했어요.');}
    catch(error){setServerError(error instanceof Error?error.message:'연결하지 못했어요. 주소와 PC 서버 실행 상태를 확인해 주세요.');}
    finally{setTesting(false);}
  };
  const applyDetection=()=>{onDetection(draft);setSaved(true);};
  const roiValues=roiFields.map(value=>Number(value));
  const validRoi=roiFields.every(value=>value.trim()!==''&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=100)&&roiValues[0]<roiValues[2]&&roiValues[1]<roiValues[3];
  const applyRoi=()=>{
    if(!validRoi){setRoiError('0~100 사이 숫자를 입력하고, 오른쪽·아래 경계가 왼쪽·위 경계보다 크게 설정되도록 해 주세요.');return;}
    setDraft({...draft,roi:roiValues.map(value=>value/100) as [number,number,number,number]});setRoiError('');setSaved(false);setSection('detection');
  };
  const fullRoi=draft.roi.every((value,index)=>value===[0,0,1,1][index]);
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
    <Header title={sectionTitles[section]} onBack={section==='main'?undefined:()=>{if(testing)return;setSection(section==='roi'?'detection':'main');}} onVoice={section==='main'?onVoice:undefined}/>
    <Page>
      {section==='main'&&<>
        <Card onPress={()=>open('server')} accessibilityLabel="분석 서버 연결 상태" style={{padding:18,flexDirection:'row',gap:14,alignItems:'center'}}><EmojiTile name="shield" size={56} tint={connected?C.greenpale:C.amberpale}/><View style={{flex:1}}><T bold style={{fontSize:18,lineHeight:27}}>Sightline</T><Muted style={{fontSize:12,marginTop:1}}>실시간 위험 감지 · 관리자 확인</Muted><View style={{marginTop:6}}><Badge text={connected?'분석 서버 연결됨':'서버 연결 확인 필요'} tone={connected?'green':'amber'} dot/></View></View><ChevronRight size={20} color={C.subtle}/></Card>
        <T bold style={S.section}>관제</T>
        <Card style={{overflow:'hidden'}}><Row title="카메라 관리" subtitle="실시간 분석할 CCTV를 연결해요" emoji="camera" onPress={onCameras}/><Row title="감지 설정" subtitle="낙상·체류 감지와 관심 구역" emoji="gear" onPress={()=>open('detection')} last/></Card>
        <T bold style={S.section}>알림과 음성</T>
        <Card style={{overflow:'hidden'}}><Row title="알림 설정" subtitle="새로운 감지 알림과 음성 안내" emoji="bell" onPress={()=>open('notifications')} right={<View style={{flexDirection:'row',alignItems:'center',gap:4}}><Badge text={preferences.notifications?'켜짐':'꺼짐'} tone={preferences.notifications?'blue':'gray'}/><ChevronRight size={20} color={C.subtle}/></View>}/><Row title="음성으로 조회" subtitle="말로 감지 기록을 찾아보세요" emoji="mic" onPress={onVoice} last/></Card>
        <T bold style={S.section}>연결</T>
        <Card style={{overflow:'hidden'}}><Row title="분석 서버" subtitle={base} emoji="computer" onPress={()=>open('server')} last/></Card>
        <Muted style={{fontSize:11,lineHeight:18,marginTop:24,marginLeft:4}}>Sightline Android · 개발용 프로토타입{'\n'}영상 분석과 음성 인식은 연결한 PC 서버에서 처리합니다.{'\n'}3D 아이콘: Microsoft Fluent Emoji (MIT)</Muted>
      </>}
      {section==='notifications'&&<>
        <Intro emoji="bell" title={'놓치지 않도록,\n필요한 만큼'} description="작업 환경에 맞춰 알림 방식을 선택해 주세요."/>
        <T bold style={S.section}>감지 알림</T>
        <Card style={{overflow:'hidden'}}><ToggleRow emoji="siren" title="새로운 감지 알림" description="앱이 실행 중일 때 새 감지 기록을 알려요." value={preferences.notifications} onChange={value=>preference('notifications',value)} testID="preference-notifications"/>
        <ToggleRow emoji="vibration" title="진동 알림" description="새 감지 알림이 도착하면 진동을 울려요." value={preferences.vibration} onChange={value=>preference('vibration',value)} disabled={!preferences.notifications}/>
        <ToggleRow emoji="speaker" title="감지 내용을 음성으로 읽기" description="새 알림의 장소와 내용을 소리로 알려줘요." value={preferences.spokenAlerts} onChange={value=>preference('spokenAlerts',value)} disabled={!preferences.notifications} last/></Card>
        <T bold style={S.section}>음성 도우미</T>
        <Card style={{overflow:'hidden'}}><ToggleRow emoji="speech" title="조회 답변 읽어주기" description="음성 도우미의 답변을 기기 음성으로 읽어줘요." value={preferences.readAnswers} onChange={value=>preference('readAnswers',value)} last/></Card>
        <Notice>전화기 무음 모드와 음량을 확인해 주세요. 앱이 종료된 상태의 원격 푸시 알림은 아직 지원하지 않아요.</Notice>
        <Button title="음성 도우미 열기" secondary onPress={onVoice} icon={<Volume2 size={20} color={C.brand}/>}/>
      </>}
      {section==='server'&&<>
        <Intro emoji="computer" title={'분석 서버를\n연결해 주세요'} description="PC의 영상 분석과 음성 모델을 앱에서 사용해요."/>
        <Card style={{padding:18,marginTop:18}}>
          <T bold style={[S.label,{marginTop:0}]}>서버 주소</T><TextInput accessibilityLabel="분석 서버 주소" testID="server-address" value={address} onChangeText={value=>{setAddress(value);setServerResult('');setServerError('');}} autoCapitalize="none" autoCorrect={false} keyboardType="url" editable={!testing} placeholder="http://10.0.2.2:8765" placeholderTextColor={C.subtle} style={[S.input,{backgroundColor:C.bg,borderColor:C.bg}]}/>
          <View style={{flexDirection:'row',gap:8,marginTop:10,flexWrap:'wrap'}}>{[['에뮬레이터','http://10.0.2.2:8765'],['실제 휴대폰(USB)','http://127.0.0.1:8765']].map(([label,value])=><Chip key={value} label={label} selected={address===value} disabled={testing} onPress={()=>{setAddress(value);setServerResult('');setServerError('');}}/>)}</View>
          <Muted style={{marginTop:14,fontSize:12,lineHeight:20}}>실제 휴대폰은 USB 디버깅을 허용하고 PC 터미널에서 아래 명령을 실행한 뒤 연결해 주세요.</Muted>
          <View style={{backgroundColor:C.bg,borderRadius:10,paddingHorizontal:12,paddingVertical:8,marginTop:8}}><T selectable style={{fontSize:12,lineHeight:20,color:C.brandDark}}>adb reverse tcp:8765 tcp:8765</T></View>
        </Card>
        {serverError?<Notice error>{serverError}</Notice>:null}{serverResult?<Notice emoji="check">{serverResult}</Notice>:null}
        <T bold style={S.section}>연결이 되지 않는다면</T>
        <Card style={{padding:18,gap:10}}>{['PC에서 분석 서버가 켜져 있는지 확인해 주세요.','주소와 포트 번호를 다시 확인해 주세요.','실제 기기는 USB 연결과 포트 연결 명령을 확인해 주세요.'].map((text,index)=><View key={text} style={{flexDirection:'row',gap:10}}><View style={{width:22,height:22,borderRadius:11,backgroundColor:C.bluepale,alignItems:'center',justifyContent:'center'}}><T bold style={{fontSize:11,lineHeight:16,color:C.brand}}>{index+1}</T></View><T style={{flex:1,fontSize:13,lineHeight:21,color:C.body}}>{text}</T></View>)}</Card>
      </>}
      {section==='detection'&&<>
        <Intro emoji="eyes" title={'어떤 장면을\n살펴볼까요?'} description="선택한 조건은 다음 분석을 시작할 때 적용돼요."/>
        <T bold style={S.section}>감지 항목</T>
        <Card style={{overflow:'hidden'}}><ToggleRow emoji="warning" title="낙상 의심 감지" description="사람의 자세 변화를 살펴 낙상 후보를 찾아요." value={draft.detect_falls} onChange={value=>{setDraft({...draft,detect_falls:value});setSaved(false);}}/>
        <ToggleRow emoji="hourglass" title="장기 체류 감지" description="관심 구역에 일정 시간 머무는 사람을 찾아요." value={draft.detect_presence} onChange={value=>{setDraft({...draft,detect_presence:value});setSaved(false);}} last/></Card>
        <T bold style={S.section}>체류 기준 시간</T>
        <Card style={{padding:16}}><Muted style={{fontSize:12,lineHeight:19}}>선택한 시간 이상 머무르면 감지 후보로 기록해요.</Muted>
          <View style={{flexDirection:'row',gap:8,marginTop:12}}>{[15,30,60].map(seconds=><Chip key={seconds} radio label={`${seconds}초`} selected={draft.presence_seconds===seconds} disabled={!draft.detect_presence} onPress={()=>{setDraft({...draft,presence_seconds:seconds});setSaved(false);}} style={{flex:1,minHeight:46}}/>)}</View></Card>
        <T bold style={S.section}>관심 구역</T>
        <Card style={{overflow:'hidden'}}><Row title="관심 구역 설정" subtitle={fullRoi?'영상 전체 영역':'가로 '+Math.round(draft.roi[0]*100)+'~'+Math.round(draft.roi[2]*100)+'% · 세로 '+Math.round(draft.roi[1]*100)+'~'+Math.round(draft.roi[3]*100)+'%'} emoji="pin" onPress={()=>{setRoiFields(draft.roi.map(value=>String(Math.round(value*100))));setRoiError('');setSection('roi');}} last/></Card>
        <Notice>감지 결과는 관리자의 확인이 필요한 후보예요. 현장의 카메라 각도와 환경에 따라 결과가 달라질 수 있어요.</Notice>
        {saved&&<Notice emoji="check">설정을 저장했어요. 다음 분석부터 적용돼요.</Notice>}
      </>}
      {section==='roi'&&<>
        <Intro emoji="pin" title={'살펴볼 영역을\n정해 주세요'} description="영상의 왼쪽 위가 0%, 오른쪽 아래가 100%예요."/>
        <View accessibilityLabel="관심 구역 미리보기" style={{width:'100%',aspectRatio:16/10,backgroundColor:C.navy,borderRadius:18,overflow:'hidden',marginTop:20}}><View style={{position:'absolute',left:'50%',top:0,bottom:0,width:1,backgroundColor:'rgba(255,255,255,0.12)'}}/><View style={{position:'absolute',top:'50%',left:0,right:0,height:1,backgroundColor:'rgba(255,255,255,0.12)'}}/>{validRoi&&<View style={{position:'absolute',left:(roiValues[0]+'%') as any,top:(roiValues[1]+'%') as any,width:(roiValues[2]-roiValues[0]+'%') as any,height:(roiValues[3]-roiValues[1]+'%') as any,borderWidth:2,borderColor:'#6F9BFF',backgroundColor:'rgba(51,102,255,0.22)',borderRadius:6,alignItems:'center',justifyContent:'center'}}><T bold style={{color:C.white,fontSize:12}}>감지 영역</T></View>}</View>
        <Muted style={{fontSize:11,marginTop:8,marginLeft:4}}>비율을 보여주는 예시이며 실제 카메라 영상은 아니에요.</Muted>
        <Card style={{padding:16,marginTop:16,flexDirection:'row',flexWrap:'wrap',columnGap:12,rowGap:14}}>{['왼쪽 경계 (%)','위 경계 (%)','오른쪽 경계 (%)','아래 경계 (%)'].map((label,index)=><View key={label} style={{width:'47%',flexGrow:1}}><T bold style={{fontSize:13,marginBottom:6}}>{label}</T><TextInput accessibilityLabel={label} value={roiFields[index]} onChangeText={value=>{setRoiFields(roiFields.map((old,i)=>i===index?value:old));setRoiError('');}} keyboardType="decimal-pad" maxLength={5} selectTextOnFocus style={[S.input,{backgroundColor:C.bg,borderColor:C.bg}]}/></View>)}</Card>
        {roiError?<Notice error>{roiError}</Notice>:null}
        <Pressable accessibilityRole="button" onPress={()=>{setRoiFields(['0','0','100','100']);setRoiError('');}} style={{alignSelf:'center',minHeight:44,justifyContent:'center',marginTop:6}}><T style={{color:C.muted,fontSize:13,textDecorationLine:'underline'}}>영상 전체로 되돌리기</T></Pressable>
        <Muted style={{fontSize:12,textAlign:'center'}}>영역을 정한 뒤 감지 설정 화면에서 저장해 주세요.</Muted>
      </>}
    </Page>
    {section==='server'&&<BottomBar><View style={{flex:1}}><Button title={testing?'연결 확인 중':'연결 확인 후 저장'} testID="server-connect" loading={testing} onPress={saveServer}/></View></BottomBar>}
    {section==='detection'&&<BottomBar><View style={{flex:1}}><Button title="감지 설정 저장" testID="detection-save" onPress={applyDetection}/></View></BottomBar>}
    {section==='roi'&&<BottomBar><View style={{flex:1}}><Button title="이 영역으로 설정" onPress={applyRoi}/></View></BottomBar>}
  </KeyboardAvoidingView>;
}
