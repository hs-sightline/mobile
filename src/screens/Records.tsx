import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, BackHandler, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View} from 'react-native';
import {Check, ChevronRight, Clock, ImageOff, MapPin, Search, X} from 'lucide-react-native';
import {api, DEFAULT_SERVER, incidentKind, incidentText, incidentTitle, mediaUrl, when} from '../api';
import {DetectionPage, Incident, ReviewStatus} from '../types';
import {Badge, BottomBar, Button, C, Card, Chip, Emoji, EmojiTile, EmptyState, Header, Muted, Notice, Page, S, T, Title} from '../ui';
import {kindEmoji} from './Core';

const statusLabel: Record<ReviewStatus, string> = {unreviewed:'미확인', attention:'확인 중', resolved:'처리 완료'};
const statusTone: Record<ReviewStatus, 'red'|'amber'|'green'> = {unreviewed:'red', attention:'amber', resolved:'green'};
function place(incident: Incident) {return incident.location || incident.analysis.live?.config?.location || '장소 정보 없음';}

function EvidenceImage({uri, large=false}: {uri:string|null;large?:boolean}) {
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[uri]);
  return <View style={{width:large?'100%':88,aspectRatio:large?16/10:1,borderRadius:large?18:12,backgroundColor:'#E6EAF0',overflow:'hidden',alignItems:'center',justifyContent:'center'}}>
    {uri&&!failed?<Image accessibilityLabel="저장된 감지 장면" source={{uri}} resizeMode={large?"contain":"cover"} onError={()=>setFailed(true)} style={{width:'100%',height:'100%'}}/>:<><ImageOff size={large?30:21} color={C.subtle}/>{large&&<Muted style={{fontSize:13,marginTop:10}}>{failed?'장면을 불러오지 못했어요':'저장된 이미지가 없어요'}</Muted>}</>}
  </View>;
}

/** 감지 기록. 검색(장소·감지 유형·메모)과 상태 필터는 서버의 감지 목록 API가 처리한다. */
export function RecordsScreen({base=DEFAULT_SERVER,version,onOpen,onRefresh}: {base?:string;version:number;onOpen:(record:Incident)=>void;onRefresh:()=>void}) {
  const [filter,setFilter]=useState<'all'|'unreviewed'|'resolved'>('all');
  const [query,setQuery]=useState('');
  const [page,setPage]=useState<DetectionPage|null>(null);
  const [loading,setLoading]=useState(false);
  const [more,setMore]=useState(false);
  const [error,setError]=useState('');
  const request=useRef(0);
  const status=filter==='all'?'ALL':filter==='unreviewed'?'UNREVIEWED':'RESOLVED';
  const load=useCallback(async()=>{const id=++request.current;setLoading(true);setError('');try{const result=await api.detections(base,{query,status,limit:30});if(id===request.current)setPage(result);}catch(e){if(id===request.current)setError(e instanceof Error?e.message:'기록을 불러오지 못했어요.');}finally{if(id===request.current)setLoading(false);}},[base,query,status]);
  // 검색어 입력은 잠시 멈췄을 때 조회하고, 새 감지·조치 저장(version 변경) 때는 조건을 유지한 채 다시 조회한다.
  useEffect(()=>{const timer=setTimeout(()=>void load(),query?300:0);return()=>clearTimeout(timer);},[load,version]);
  const loadMore=async()=>{if(!page?.next_cursor||more||loading)return;const id=request.current;setMore(true);try{const next=await api.detections(base,{query,status,limit:30,cursor:page.next_cursor});if(id===request.current)setPage({...next,items:[...page.items,...next.items.filter(i=>!page.items.some(o=>o.id===i.id))]});}catch(e){if(id===request.current)setError(e instanceof Error?e.message:'기록을 더 불러오지 못했어요.');}finally{setMore(false);}};
  const shown=page?.items??[];
  // 칩 건수는 검색 조건과 무관한 전체 상태별 건수다.
  const counts={all:page?.counts.all??0,unreviewed:page?.counts.unreviewed??0,resolved:page?.counts.resolved??0};
  return <FlatList data={shown} keyExtractor={record=>record.id} refreshing={loading&&!!page} onRefresh={()=>{onRefresh();void load();}} onEndReached={()=>void loadMore()} onEndReachedThreshold={.4} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:20,paddingTop:6,paddingBottom:32,flexGrow:1}} ItemSeparatorComponent={()=><View style={{height:10}}/>}
    ListHeaderComponent={<>
      <View style={{flexDirection:'row',alignItems:'center',backgroundColor:C.white,borderRadius:14,paddingHorizontal:14,gap:8,borderWidth:1,borderColor:C.line}}>
        <Search size={20} color={C.muted}/><TextInput accessibilityLabel="장소 또는 기록 검색" testID="records-search" value={query} onChangeText={setQuery} placeholder="장소, 감지 유형, 메모로 검색" placeholderTextColor={C.subtle} returnKeyType="search" style={[S.input,{flex:1,borderWidth:0,backgroundColor:'transparent',paddingHorizontal:0}]}/>
        {!!query&&<Pressable accessibilityRole="button" accessibilityLabel="검색어 지우기" onPress={()=>setQuery('')} hitSlop={10}><X size={18} color={C.subtle}/></Pressable>}
      </View>
      <View style={{flexDirection:'row',gap:8,marginTop:14,marginBottom:18}}>
        {([{key:'all',label:'전체'},{key:'unreviewed',label:'미확인'},{key:'resolved',label:'완료'}] as const).map(item=><Chip key={item.key} testID={'records-filter-'+item.key} label={item.label} count={counts[item.key]} selected={filter===item.key} onPress={()=>setFilter(item.key)} style={{minHeight:44}}/>)}
      </View>
      {error?<Notice error>{error}</Notice>:null}
      <View style={{flexDirection:'row',justifyContent:'space-between',paddingBottom:10,paddingHorizontal:4}}><T bold>{page?.total??0}건의 기록</T><Muted style={{fontSize:12}}>최근 감지순</Muted></View>
    </>}
    renderItem={({item})=><Card accessibilityLabel={[incidentTitle(item),place(item),statusLabel[item.status]].join(', ')} testID={'record-'+item.id} onPress={()=>onOpen(item)} style={{flexDirection:'row',gap:14,padding:12,alignItems:'center'}}>
      <View><EvidenceImage uri={mediaUrl(base,item)}/><View style={{position:'absolute',right:-6,bottom:-6,backgroundColor:C.white,borderRadius:12,padding:3,boxShadow:'0px 1px 4px rgba(25,31,40,0.15)'}}><Emoji name={kindEmoji[incidentKind(item)]} size={22}/></View></View>
      <View style={{flex:1,gap:3}}><Badge text={statusLabel[item.status]} tone={statusTone[item.status]} dot/><T bold numberOfLines={1} style={{fontSize:16,lineHeight:24}}>{incidentTitle(item)}</T><View style={{flexDirection:'row',alignItems:'center',gap:3}}><MapPin size={12} color={C.muted}/><T numberOfLines={1} style={{fontSize:12,lineHeight:18,color:C.muted,flex:1}}>{place(item)}</T></View><Muted style={{fontSize:11,lineHeight:17}}>{when(item.created_at)}</Muted></View><ChevronRight size={20} color={C.subtle}/>
    </Card>}
    ListFooterComponent={more?<ActivityIndicator style={{marginTop:16}} color={C.brand}/>:null}
    ListEmptyComponent={loading||!page?<View style={S.empty}><ActivityIndicator size="large" color={C.brand}/><Muted>기록을 불러오고 있어요</Muted></View>:<EmptyState emoji={query?'search':filter==='resolved'?'check':'folder'} title={query?'검색 결과가 없어요':filter==='unreviewed'?'미확인 기록이 없어요':filter==='resolved'?'완료한 기록이 없어요':'아직 감지된 기록이 없어요'} description={query?'다른 장소나 검색어로 찾아보세요.':'새로운 감지 장면이 저장되면 여기에 표시돼요.'} action={<Button title="새로고침" secondary compact onPress={()=>void load()}/>}/>}
  />;
}

const reviewOptions=[{value:'unreviewed',title:'미확인',description:'아직 장면을 확인하지 않았어요.',emoji:'bell'},{value:'attention',title:'확인 중',description:'추가 확인이나 현장 조치가 필요해요.',emoji:'eyes'},{value:'resolved',title:'처리 완료',description:'확인을 마쳤거나 필요한 조치를 완료했어요.',emoji:'check'}] as const;

export function IncidentScreen({incident,base,onBack,onSave,onLive}: {incident:Incident;base:string;onBack:()=>void;onSave:(status:ReviewStatus,note:string)=>Promise<void>;onLive:()=>void}) {
  const [mode,setMode]=useState<'detail'|'review'|'saved'>('detail');
  const [frame,setFrame]=useState(0);
  const [status,setStatus]=useState<ReviewStatus>(incident.status);
  const [note,setNote]=useState(incident.note||'');
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{setFrame(0);setMode('detail');setStatus(incident.status);setNote(incident.note||'');setError('');},[incident.id]);
  const frames=incident.analysis.frames||[];
  const back=()=>{
    if(saving)return;
    if(mode==='review'){
      if(status!==incident.status||note!==(incident.note||''))Alert.alert('작성 중인 내용을 닫을까요?','저장하지 않은 변경사항은 사라집니다.',[{text:'계속 작성',style:'cancel'},{text:'닫기',style:'destructive',onPress:()=>{setStatus(incident.status);setNote(incident.note||'');setError('');setMode('detail');}}]);
      else setMode('detail');
    }else onBack();
  };
  useEffect(()=>{
    const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});
    return()=>subscription.remove();
  },[mode,saving,status,note,incident.status,incident.note,onBack]);
  const save=async()=>{setSaving(true);setError('');try{await onSave(status,note.trim());setMode('saved');}catch(e){setError(e instanceof Error?e.message:'저장하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.');}finally{setSaving(false);}};
  if(mode==='saved')return <><Header title="저장 완료" onBack={onBack}/><Page style={{justifyContent:'center'}}><View style={{alignItems:'center',paddingVertical:30}}><Emoji name="party" size={120} style={{marginBottom:20}}/><Title style={{textAlign:'center'}}>조치 기록을 저장했어요</Title><Muted style={{textAlign:'center'}}>선택한 상태와 메모가 감지 기록에 반영되었어요.</Muted><View style={{marginTop:16,alignSelf:'center'}}><Badge text={statusLabel[status]} tone={statusTone[status]} dot/></View></View></Page><BottomBar safe><View style={{flex:1}}><Button title="실시간 화면" ghost onPress={onLive}/></View><View style={{flex:1.4}}><Button title="기록 목록으로" onPress={onBack}/></View></BottomBar></>;
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
    <Header title={mode==='review'?'조치 기록':'감지 상세'} onBack={back}/>
    <Page key={mode}>
      <View style={{flexDirection:'row',alignItems:'center',gap:14}}>
        <View style={{flex:1}}><Badge text={statusLabel[incident.status]} tone={statusTone[incident.status]} dot/><Title style={{marginTop:8,marginBottom:4}}>{incidentTitle(incident)}</Title>
          <View style={{flexDirection:'row',gap:4,alignItems:'center'}}><MapPin size={14} color={C.muted}/><Muted style={{fontSize:13,flexShrink:1}}>{place(incident)}</Muted></View>
          <View style={{flexDirection:'row',gap:4,alignItems:'center',marginTop:2}}><Clock size={14} color={C.muted}/><Muted style={{fontSize:13}}>{when(incident.created_at)}</Muted></View></View>
        <Emoji name={kindEmoji[incidentKind(incident)]} size={72}/>
      </View>
      {mode==='detail'?<>
        <View style={{marginTop:18}}><EvidenceImage large uri={mediaUrl(base,incident,frame)}/></View>
        {frames.length>1&&<ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginHorizontal:-20}} contentContainerStyle={{gap:8,paddingVertical:12,paddingHorizontal:20}}>{frames.map((item,index)=><Chip key={item.name+'-'+index} label={(item.label||'장면 '+(index+1))+(typeof item.timestamp==='number'?' · '+item.timestamp.toFixed(1)+'초':'')} selected={frame===index} onPress={()=>setFrame(index)} style={{minHeight:44}}/>)}</ScrollView>}
        <Card style={{padding:18,marginTop:frames.length>1?4:16}}>
          <View style={{flexDirection:'row',alignItems:'center',gap:10,marginBottom:10}}><EmojiTile name="robot" size={40} tint={C.bluepale}/><T bold style={{fontSize:16}}>AI가 살펴본 내용</T></View>
          <T selectable style={{lineHeight:24,color:C.body}}>{incidentText(incident)}</T>
        </Card>
        <Notice>AI가 찾은 위험 후보예요. 실제 장면을 확인한 뒤 상태와 조치 내용을 기록해 주세요.</Notice>
        <Card style={{padding:18}}>
          <View style={{flexDirection:'row',alignItems:'center',gap:10,marginBottom:10}}><EmojiTile name="memo" size={40}/><T bold style={{fontSize:16}}>관리자 조치</T></View>
          <T style={{color:incident.note?C.body:C.subtle,lineHeight:24}}>{incident.note||'아직 남겨진 조치 메모가 없어요.'}</T>
        </Card>
      </>:<>
        <T bold style={{fontSize:18,lineHeight:27,marginTop:26}}>확인한 결과를 알려 주세요</T><Muted style={{marginTop:4,marginBottom:14,fontSize:13}}>현재 상황에 맞는 상태를 선택해 주세요.</Muted>
        <View style={{gap:10}}>{reviewOptions.map(item=>{const on=status===item.value;return <Pressable key={item.value} testID={'review-'+item.value} accessibilityRole="radio" accessibilityState={{checked:on,disabled:saving}} disabled={saving} onPress={()=>setStatus(item.value)} style={[{padding:14,borderRadius:16,flexDirection:'row',gap:12,alignItems:'center',backgroundColor:on?C.bluepale:C.white,borderWidth:1.5,borderColor:on?C.brand:C.line}]}><EmojiTile name={item.emoji} size={44} tint={on?C.white:C.bg}/><View style={{flex:1}}><T bold style={{fontSize:15,color:on?C.brandDark:C.ink}}>{item.title}</T><Muted style={{fontSize:12,marginTop:1}}>{item.description}</Muted></View><View style={{width:24,height:24,borderRadius:12,borderWidth:on?0:1.5,borderColor:C.subtle,backgroundColor:on?C.brand:C.white,alignItems:'center',justifyContent:'center'}}>{on&&<Check size={16} color={C.white}/>}</View></Pressable>;})}</View>
        <T bold style={[S.label,{marginTop:26}]}>조치 메모</T><TextInput accessibilityLabel="조치 메모" testID="review-note" multiline textAlignVertical="top" maxLength={2000} editable={!saving} value={note} onChangeText={setNote} placeholder="확인한 상황과 조치 내용을 남겨 주세요." placeholderTextColor={C.subtle} style={[S.input,{minHeight:140,lineHeight:24}]}/><Muted style={{textAlign:'right',fontSize:11,marginTop:6}}>{note.length.toLocaleString()} / 2,000</Muted>
        {error?<Notice error>{error}</Notice>:null}
      </>}
    </Page>
    <BottomBar safe>{mode==='detail'?<><View style={{flex:1}}><Button title="실시간 화면" ghost onPress={onLive}/></View><View style={{flex:1.6}}><Button title={incident.action?.exists?'조치 기록 수정':'확인하고 조치 기록'} testID="incident-review" onPress={()=>{setStatus(incident.status);setNote(incident.note||'');setMode('review');}}/></View></>
      :<View style={{flex:1}}><Button title={saving?'저장 중':'조치 기록 저장'} testID="review-save" loading={saving} onPress={save}/></View>}</BottomBar>
  </KeyboardAvoidingView>;
}
