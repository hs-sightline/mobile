import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Image, Pressable, StyleSheet, View} from 'react-native';
import {ChevronRight, MapPin, Pause, Play, Square} from 'lucide-react-native';
import {Camera, LiveState} from '../types';
import {Badge, BottomBar, Button, C, Card, Emoji, EmojiName, EmojiTile, Header, Muted, Notice, Page, SectionHeader, T} from '../ui';
import {when} from '../api';

type Props = {
  camera: Camera;
  live: LiveState;
  base: string;
  busy: boolean;
  onBack: () => void;
  onVoice: () => void;
  onStart: () => void;
  onControl: (action: 'pause' | 'resume' | 'stop') => void;
  onSettings: () => void;
  onRecord: (id: string) => void;
  onDelete?: () => void;
};

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const elapsed = (seconds: number) => `${Math.floor(Math.max(0, seconds) / 60).toString().padStart(2, '0')}:${Math.floor(Math.max(0, seconds) % 60).toString().padStart(2, '0')}`;

export function LiveScreen({camera, live, base, busy, onBack, onVoice, onStart, onControl, onSettings, onRecord, onDelete}: Props) {
  const [viewportWidth, setViewportWidth] = useState(0);
  const [failedUri, setFailedUri] = useState('');
  const [loadedUri, setLoadedUri] = useState('');
  const ownSession = live.camera_id === camera.id;
  const running = ownSession && live.running;
  const paused = running && live.paused;
  const ended = ownSession && live.ended;
  const error = (ownSession && live.error) || camera.error || '';
  const result = ownSession ? live.result : null;
  const hasFrame = ownSession && live.frame_seq > 0;
  const frameUri = `${base}/api/mobile/frame.jpg?seq=${live.frame_seq}&session=${encodeURIComponent(live.session_id || '')}`;
  const frameFailed = failedUri === frameUri;
  const showFrame = hasFrame && !frameFailed;
  const showFallPreview = camera.kind === 'sample' && camera.source === 'fall' && !hasFrame && !running && !busy && !error && !frameFailed;
  const waitingForFrame = (running || busy) && !hasFrame && !error && !frameFailed;
  const events = result?.events || [];
  const latest = events.length ? events[events.length - 1] : null;
  const latestId = latest?.id || latest?.event_id;
  const people = typeof result?.rule?.people_in_zone === 'number' ? result.rule.people_in_zone : null;
  const inference = typeof result?.inference_ms === 'number' && Number.isFinite(result.inference_ms) ? Math.round(result.inference_ms) : null;
  const analyzedSeq = Number(result?.seq);
  const fresh = running && !paused && !error && showFrame && loadedUri === frameUri && Number.isFinite(analyzedSeq) && Math.abs(live.frame_seq - analyzedSeq) <= 2;
  const imageRatio = result && result.width > 0 && result.height > 0 ? result.width / result.height : 16 / 9;
  const viewportHeight = viewportWidth * 9 / 16;
  const imageWidth = Math.min(viewportWidth, viewportHeight * imageRatio);
  const imageHeight = imageWidth / imageRatio;
  const offsetX = (viewportWidth - imageWidth) / 2;
  const offsetY = (viewportHeight - imageHeight) / 2;
  const status = error || frameFailed ? '연결 확인 필요' : waitingForFrame ? '영상 준비 중' : paused ? '분석 일시정지' : running ? camera.kind === 'sample' ? '시연 분석 중' : 'LIVE · 분석 중' : ended ? '시연 종료' : '연결 대기';

  useEffect(() => {setLoadedUri(''); setFailedUri('');}, [camera.id, live.session_id]);

  const statusTone = error || frameFailed ? 'red' : paused ? 'amber' : running ? 'green' : busy ? 'blue' : 'gray';
  const metric = (emoji: EmojiName, label: string, value: string) => <Card style={styles.metric}><Emoji name={emoji} size={30}/><Muted style={styles.metricLabel}>{label}</Muted><T bold style={styles.metricValue}>{value}</T></Card>;

  return <View style={{flex: 1, backgroundColor: C.bg}}>
    <Header title="실시간 관제" onBack={onBack} onVoice={onVoice}/>
    <Page>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14}}>
        <View style={{flex: 1}}><T bold style={{fontSize: 22, lineHeight: 32, letterSpacing: -.5}}>{camera.name}</T><View style={{flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2}}><MapPin size={13} color={C.muted}/><Muted style={{fontSize: 13}}>{camera.location}</Muted></View></View>
        <Badge text={status} tone={statusTone} dot/>
      </View>

      <View style={styles.video} onLayout={event => setViewportWidth(event.nativeEvent.layout.width)}>
        {showFrame ? <Image accessibilityLabel={`${camera.name}의 현재 영상`} source={{uri: frameUri}} fadeDuration={0} resizeMode="contain" style={StyleSheet.absoluteFill} onLoad={() => setLoadedUri(frameUri)} onError={() => setFailedUri(frameUri)}/>
          : showFallPreview ? <Image accessibilityLabel="낙상 재연 시연 영상의 미리보기" source={require('../../assets/sightline/fall-before.jpg')} resizeMode="contain" style={StyleSheet.absoluteFill}/>
          : <View style={styles.videoEmpty}><Emoji name={frameFailed || error ? 'plug' : 'camera'} size={56}/><T style={{color: '#C3CBD8', marginTop: 10, textAlign: 'center', fontSize: 13}}>{frameFailed ? '현재 장면을 불러오지 못했어요' : error ? '영상 연결을 확인해 주세요' : waitingForFrame ? '첫 장면을 기다리고 있어요' : camera.kind === 'sample' ? '일상동작 시연 영상' : '분석을 시작하면 영상이 표시돼요'}</T></View>}
        {fresh && result?.detections.map((detection, i) => {
          if (!Array.isArray(detection.box) || detection.box.length < 4 || !detection.box.every(Number.isFinite)) return null;
          const [left, top, right, bottom] = detection.box.map(clamp);
          if (right <= left || bottom <= top) return null;
          return <View key={`${i}-${detection.label}`} pointerEvents="none" style={{position: 'absolute', left: offsetX + left * imageWidth, top: offsetY + top * imageHeight, width: (right - left) * imageWidth, height: (bottom - top) * imageHeight, borderColor: '#6F9BFF', borderWidth: 2, borderRadius: 4}}/>;
        })}
        <View style={[styles.videoLabel, running && !paused && !error && {backgroundColor: C.red}]}><View style={{width: 6, height: 6, borderRadius: 3, backgroundColor: running && !paused ? C.white : '#CDD6E0'}}/><T bold style={{fontSize: 10, lineHeight: 16, color: C.white}}>{frameFailed || error ? '영상 수신 오류' : showFrame ? running && !paused ? 'LIVE' : camera.kind === 'sample' ? '공개 재연 영상' : '카메라 영상' : showFallPreview ? '낙상 시연 미리보기' : waitingForFrame ? '영상 준비 중' : camera.kind === 'sample' ? '시연 영상 대기' : '카메라 연결 대기'}</T></View>
        {hasFrame && <View style={styles.timeLabel}><T bold style={{fontSize: 11, lineHeight: 16, color: C.white}}>{elapsed(live.source_time)}</T></View>}
        {waitingForFrame && <View style={styles.loading}><ActivityIndicator color={C.white}/><T style={{fontSize: 12, color: C.white}}>영상과 분석 모델을 준비하고 있어요</T></View>}
      </View>
      <Muted style={{fontSize: 11, lineHeight: 18, marginTop: 8, marginLeft: 4}}>{hasFrame ? `${camera.kind === 'sample' ? '시연 재생' : '연결 시간'} ${elapsed(live.source_time)}${paused ? ' · 영상 수신 중, 분석은 멈춤' : !running ? ' · 마지막 수신 장면' : ' · PC에서 분석'}` : camera.kind === 'sample' ? '실제 사고 영상이 아닌 공개 재연 영상입니다.' : '등록한 카메라의 영상을 PC에서 분석합니다.'}</Muted>
      {frameFailed && <Notice error>현재 영상 장면을 불러오지 못했어요. PC 서버와 카메라 연결을 확인해 주세요.</Notice>}
      {!!error && <Notice error>{error}</Notice>}
      {paused && <Notice emoji="pause">영상은 계속 수신하지만 새로운 위험 후보를 분석하지 않아요. 분석 재개를 눌러 주세요.</Notice>}
      {ended && !error && <Notice emoji="film">시연 영상이 끝났어요. 저장된 감지 장면을 확인하거나 처음부터 다시 분석할 수 있어요.</Notice>}

      <View style={{flexDirection: 'row', gap: 10, marginTop: 14}}>
        {metric('people', '구역 내 인원', running && !paused && people !== null ? `${people}명` : '—')}
        {metric('robot', '추론 시간', running && !paused && inference !== null ? `${inference}ms` : '—')}
        {metric('bell', '이번 감지', `${events.length}건`)}
      </View>

      <Card onPress={busy ? undefined : onSettings} accessibilityLabel="감지 조건 및 관심 구역" style={{marginTop: 12, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: busy ? .5 : 1}}><EmojiTile name="gear" size={44}/><View style={{flex: 1}}><T bold style={{fontSize: 15}}>감지 조건 및 관심 구역</T><Muted style={{fontSize: 12, lineHeight: 18, marginTop: 2}}>분석 시작 시 설정한 조건을 적용해요</Muted></View><ChevronRight size={20} color={C.subtle}/></Card>

      <SectionHeader title="이번 관제 기록" count={events.length}/>
      {latestId ? <>
        <Card flat onPress={() => onRecord(latestId)} accessibilityLabel="최근 감지 장면 확인" testID="live-latest-record" style={styles.alert}><Emoji name="siren" size={52}/><View style={{flex: 1}}><T bold style={{fontSize: 16, color: C.red}}>확인할 감지 장면이 있어요</T><T style={{fontSize: 12, lineHeight: 19, color: C.body, marginTop: 3}}>장면을 직접 확인하고 조치 내용을 남겨 주세요.</T></View><ChevronRight color={C.red} size={22}/></Card>
        <Card style={{paddingVertical: 4, marginTop: 10}}>{[...events].reverse().slice(0, 4).map((event, index, list) => {
          const id = event.id || event.event_id;
          if (!id) return null;
          const date = typeof event.created_at === 'string' ? when(event.created_at) : null;
          return <Pressable key={id} accessibilityRole="button" onPress={() => onRecord(id)} style={({pressed}) => [styles.record, index < list.length - 1 && {borderBottomWidth: 1, borderBottomColor: C.line}, pressed && {backgroundColor: C.bg}]}><EmojiTile name={index === 0 ? 'film' : 'folder'} size={40}/><View style={{flex: 1}}><T bold style={{fontSize: 14}}>{index === 0 ? '최근 감지 기록' : '저장된 감지 기록'}</T><Muted style={{fontSize: 11, lineHeight: 18, marginTop: 1}}>{date || camera.location}</Muted></View><ChevronRight size={19} color={C.subtle}/></Pressable>;
        })}</Card>
      </> : <Card style={{alignItems: 'center', paddingVertical: 26, paddingHorizontal: 20, gap: 8}}><Emoji name="sparkles" size={52}/><T bold>아직 저장된 감지 장면이 없어요</T><Muted style={{fontSize: 12, textAlign: 'center'}}>설정한 조건에 해당하는 장면이 감지되면 이곳에 기록돼요.</Muted></Card>}
      <Muted style={{fontSize: 11, lineHeight: 18, marginTop: 20, marginLeft: 4}}>감지 결과는 확인이 필요한 후보입니다. 관리자가 실제 장면을 확인해 주세요.{'\n'}앱이 백그라운드로 가면 관제가 종료됩니다.</Muted>
      {camera.kind === 'sample' && <Muted style={{fontSize: 10, lineHeight: 17, marginTop: 6, marginLeft: 4}}>시연 자료: GMDCSA24 공개 재연 영상 · MIT 라이선스</Muted>}
      {!!onDelete && camera.kind === 'rtsp' && <Pressable accessibilityRole="button" disabled={running || busy} onPress={onDelete} style={{paddingVertical: 18, marginLeft: 4, alignSelf: 'flex-start', opacity: running || busy ? .4 : 1}}><T style={{color: C.red, fontSize: 12, textDecorationLine: 'underline'}}>카메라 등록 삭제</T></Pressable>}
    </Page>
    <BottomBar>
      {!running ? <View style={{flex: 1}}><Button title={ended ? '시연 다시 시작' : error ? '다시 연결하고 분석' : '분석 시작'} loading={busy} icon={<Play size={18} color={C.white} fill={C.white}/>} onPress={onStart} testID="live-start"/></View>
        : <><View style={{flex: 1}}><Button title={paused ? '분석 재개' : '일시정지'} loading={busy} secondary={!paused} icon={paused ? <Play size={18} color={C.white} fill={C.white}/> : <Pause size={18} color={C.brand}/>} onPress={() => onControl(paused ? 'resume' : 'pause')} testID="live-pause"/></View><View style={{flex: 1}}><Button title="관제 종료" ghost disabled={busy} icon={<Square size={15} color={C.body}/>} onPress={() => onControl('stop')} testID="live-stop"/></View></>}
    </BottomBar>
  </View>;
}

const styles = StyleSheet.create({
  video: {width: '100%', aspectRatio: 16 / 9, backgroundColor: C.navy, borderRadius: 20, overflow: 'hidden'},
  videoEmpty: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12},
  videoLabel: {position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(20,27,45,.72)', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7},
  timeLabel: {position: 'absolute', top: 12, right: 12, backgroundColor: 'rgba(20,27,45,.72)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7},
  loading: {position: 'absolute', bottom: 12, left: 12, right: 12, flexDirection: 'row', gap: 9, backgroundColor: 'rgba(20,27,45,.78)', padding: 10, borderRadius: 10},
  metric: {flex: 1, paddingVertical: 14, paddingHorizontal: 12, alignItems: 'flex-start', gap: 2},
  metricLabel: {fontSize: 11, lineHeight: 17, marginTop: 6},
  metricValue: {fontSize: 18, lineHeight: 27},
  alert: {flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFF1F1', padding: 16},
  record: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14},
});
