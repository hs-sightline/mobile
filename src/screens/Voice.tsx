import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, AppState, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ChevronRight, Mic, Send, Square, Volume2, X} from 'lucide-react-native';
import {AudioModule, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, type AudioRecorder, type RecordingStatus} from 'expo-audio';
import {File} from 'expo-file-system';
import {api, when} from '../api';
import {Button, C, Emoji, EmojiName, EmojiTile, Muted, Notice, S, T} from '../ui';
import {VoiceReply} from '../types';
import {speakServer, stopSpeech} from '../speechOutput';

type Phase = 'idle' | 'preparing' | 'listening' | 'transcribing' | 'querying';
type Props = {
  visible: boolean;
  base: string;
  /** 감지 상세에서 열었으면 그 기록의 ID. "이 알림 왜 떴어" 같은 질문의 대상이 된다. */
  selectedEventId: string | null;
  readAnswers: boolean;
  onClose: () => void;
  onOpenRecord: (id: string) => void;
};
const suggestions: {text: string; emoji: EmojiName}[] = [{text: '확인할 감지 기록 알려줘', emoji: 'clipboard'}, {text: '최근 낙상 감지 기록 보여줘', emoji: 'warning'}, {text: '지금 화면 상황 알려줘', emoji: 'camera'}];

export function VoiceSheet({visible, base, selectedEventId, readAnswers, onClose, onOpenRecord}: Props) {
  const insets = useSafeAreaInsets();
  const recordingStatus = useRef<(status: RecordingStatus) => void>(() => {});
  const recorderRef = useRef<AudioRecorder | null>(null);
  const recorderSubscription = useRef<{remove: () => void} | null>(null);
  const preparePending = useRef<Promise<void> | null>(null);
  const [durationMillis, setDurationMillis] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<VoiceReply | null>(null);
  const [asked, setAsked] = useState('');
  const [error, setError] = useState('');
  const [hint, setHint] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const mounted = useRef(true);
  // 시트를 연 동안 같은 대화 ID로 질문 맥락을 유지한다.
  const conversation = useRef<string | null>(null);
  const visibleRef = useRef(visible);
  const phaseRef = useRef<Phase>('idle');
  const generation = useRef(0);
  const speechGeneration = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopPending = useRef<Promise<string | null> | null>(null);
  const awaitingPermission = useRef(false);
  const permissionResume = useRef<((active: boolean) => void) | null>(null);
  const appState = useRef(AppState.currentState);
  const finishRef = useRef<() => Promise<void>>(async () => {});
  visibleRef.current = visible;

  const changePhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    if (mounted.current) setPhase(next);
  }, []);
  const alive = useCallback((id: number) => mounted.current && visibleRef.current && generation.current === id && appState.current !== 'background', []);
  const clearRecordingTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const removeRecording = useCallback((uri: string | null) => {
    if (!uri) return;
    try { const file = new File(uri); if (file.exists) file.delete(); } catch {}
  }, []);

  // A shared stop promise prevents close/background and a button press stopping twice.
  const releaseRecorder = useCallback(async () => {
    if (stopPending.current) return stopPending.current;
    const recorder = recorderRef.current;
    const preparation = preparePending.current;
    recorderRef.current = null;
    recorderSubscription.current?.remove();
    recorderSubscription.current = null;
    const stopping = (async () => {
      let uri: string | null = null;
      // Wait for a native prepare already in progress before releasing its object.
      if (preparation) await preparation.catch(() => {});
      try {
        if (recorder?.isRecording) await recorder.stop();
        uri = recorder?.uri || null;
      } catch {}
      finally { try { recorder?.release(); } catch {} }
      try { await setAudioModeAsync({allowsRecording: false, shouldPlayInBackground: false}); } catch {}
      return uri;
    })();
    stopPending.current = stopping;
    try { return await stopping; } finally { if (stopPending.current === stopping) stopPending.current = null; }
  }, []);

  const cancelWork = useCallback(() => {
    generation.current += 1;
    speechGeneration.current += 1;
    awaitingPermission.current = false;
    permissionResume.current?.(false);
    clearRecordingTimer();
    stopSpeech();
    changePhase('idle');
    if (mounted.current) setSpeaking(false);
    void releaseRecorder().then(uri => removeRecording(uri));
  }, [changePhase, clearRecordingTimer, releaseRecorder, removeRecording]);

  useEffect(() => {
    if (phase !== 'listening') return;
    const interval = setInterval(() => {
      try { const state = recorderRef.current?.getStatus(); if (state) setDurationMillis(state.durationMillis); } catch {}
    }, 200);
    return () => clearInterval(interval);
  }, [phase]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; cancelWork(); };
  }, [cancelWork]);
  useEffect(() => {
    if (!visible) cancelWork();
  }, [visible, cancelWork]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', next => {
      appState.current = next;
      if (next === 'active') permissionResume.current?.(true);
      if (next === 'background') {
        // Android's permission Activity temporarily backgrounds our Activity.
        // No recorder exists yet, so preserve this explicit user-initiated request.
        if (awaitingPermission.current) return;
        const interrupted = phaseRef.current !== 'idle';
        cancelWork();
        if (visibleRef.current && interrupted) setHint('앱을 나가서 음성 입력을 중단했어요. 다시 말하거나 직접 입력해 주세요.');
      }
    });
    return () => listener.remove();
  }, [cancelWork]);
  useEffect(() => {
    cancelWork();
    setReply(null);
    setAsked('');
    setError('');
  }, [base, cancelWork]);

  async function playAnswer(answer: string, id: number) {
    if (!alive(id)) return;
    const speechId = ++speechGeneration.current;
    setSpeaking(true);
    try { await speakServer(base, answer); }
    catch (e) { if (alive(id) && speechGeneration.current === speechId) setError(e instanceof Error ? e.message : '답변을 소리로 읽지 못했어요.'); }
    finally { if (alive(id) && speechGeneration.current === speechId) setSpeaking(false); }
  }

  async function ask(value = question) {
    const input = value.trim();
    if (!input || phaseRef.current !== 'idle' || !visibleRef.current) return;
    const id = ++generation.current;
    stopSpeech();
    setSpeaking(false);
    changePhase('querying');
    setQuestion(input);
    setAsked(input);
    setReply(null);
    setError('');
    setHint('');
    try {
      const answer = await api.ask(base, conversation, input, selectedEventId);
      if (!alive(id)) return;
      setReply(answer);
      changePhase('idle');
      if (readAnswers) void playAnswer(answer.answer, id);
    } catch (e) {
      if (alive(id)) setError(e instanceof Error ? e.message : '질문을 처리하지 못했어요.');
    } finally { if (alive(id)) changePhase('idle'); }
  }

  async function finishRecording() {
    if (phaseRef.current !== 'listening') return;
    const id = generation.current;
    changePhase('transcribing');
    clearRecordingTimer();
    let uri: string | null = null;
    try {
      uri = await releaseRecorder();
      if (!alive(id)) return;
      if (!uri) throw new Error('녹음 파일을 만들지 못했어요. 다시 말해 주세요.');
      const result = await api.transcribe(base, uri);
      if (!alive(id)) return;
      const text = result.text.trim();
      if (!text) throw new Error('말씀하신 내용을 인식하지 못했어요. 마이크에 가까이 대고 다시 말해 주세요.');
      setQuestion(text);
      setHint('인식한 문장을 확인해 주세요. 잘못 들은 부분을 고친 후 질문할 수 있어요.');
    } catch (e) {
      if (alive(id)) setError(e instanceof Error ? e.message : '음성을 인식하지 못했어요.');
    } finally {
      removeRecording(uri);
      if (alive(id)) changePhase('idle');
    }
  }
  finishRef.current = finishRecording;
  recordingStatus.current = status => {
    if (!visibleRef.current || !mounted.current) return;
    if (status.hasError && phaseRef.current !== 'idle') {
      cancelWork();
      setError('마이크 녹음이 중단되었어요. 다른 앱의 마이크 사용을 확인하거나 직접 입력해 주세요.');
    } else if (status.isFinished && phaseRef.current === 'listening') {
      void finishRef.current();
    }
  };

  async function startRecording() {
    if (phaseRef.current !== 'idle' || !visibleRef.current) return;
    const id = ++generation.current;
    changePhase('preparing');
    setError('');
    setHint('');
    setSpeaking(false);
    setDurationMillis(0);
    stopSpeech();
    try {
      if (stopPending.current) await stopPending.current;
      if (!alive(id)) return;
      awaitingPermission.current = true;
      let permission;
      try {
        permission = await requestRecordingPermissionsAsync();
        if (!mounted.current || !visibleRef.current || generation.current !== id) return;
        // The permission result can precede Android's resume event. Continue the
        // same tap when our Activity resumes; never start recording in background.
        if (AppState.currentState !== 'active') {
          await new Promise<void>((resolve, reject) => {
            const timeout = setTimeout(() => finish(false), 4000);
            function finish(active: boolean) {
              clearTimeout(timeout);
              if (permissionResume.current === finish) permissionResume.current = null;
              active ? resolve() : reject(new Error('앱으로 돌아온 후 말하기를 다시 눌러 주세요.'));
            }
            permissionResume.current = finish;
            if (AppState.currentState === 'active') finish(true);
          });
        }
        appState.current = AppState.currentState;
      } finally { awaitingPermission.current = false; }
      if (!alive(id)) return;
      if (!permission.granted) {
        throw new Error(permission.canAskAgain
          ? '마이크 권한이 허용되지 않았어요. 권한을 허용하거나 직접 입력해 주세요.'
          : '마이크 권한이 꺼져 있어요. 휴대폰 설정 → 앱 → Sightline → 권한에서 마이크를 허용해 주세요. 직접 입력도 가능해요.');
      }
      await setAudioModeAsync({allowsRecording: true, playsInSilentMode: true, shouldPlayInBackground: false});
      if (!alive(id)) { await releaseRecorder(); return; }
      if (AppState.currentState !== 'active') throw new Error('앱으로 돌아온 후 말하기를 다시 눌러 주세요.');
      // The Android constructor needs a current Activity. Keep it out of render so
      // a resume/Fast Refresh race is recoverable through the normal error UI.
      const options = RecordingPresets.HIGH_QUALITY;
      const platformOptions = Platform.OS === 'ios' ? options.ios : Platform.OS === 'android' ? options.android : options.web;
      const recorder = new AudioModule.AudioRecorder({...options, ...platformOptions});
      recorderRef.current = recorder;
      recorderSubscription.current = recorder.addListener('recordingStatusUpdate', status => recordingStatus.current(status));
      const preparation = recorder.prepareToRecordAsync(options);
      preparePending.current = preparation;
      try { await preparation; } finally { if (preparePending.current === preparation) preparePending.current = null; }
      if (!alive(id)) { await releaseRecorder(); return; }
      recorder.record({forDuration: 20});
      changePhase('listening');
      timer.current = setTimeout(() => { void finishRef.current(); }, 20100);
    } catch (e) {
      if (mounted.current && visibleRef.current && generation.current === id) {
        await releaseRecorder();
        if (!mounted.current || !visibleRef.current || generation.current !== id) return;
        const message = e instanceof Error ? e.message : '';
        setError(/activity|AudioRecorder\.constructor/i.test(message) ? '음성 입력 화면을 준비하지 못했어요. 잠시 후 말하기를 다시 눌러 주세요. 직접 입력도 가능해요.' : message || '녹음을 시작하지 못했어요. 직접 입력해 주세요.');
        changePhase('idle');
      }
    }
  }

  function close() { cancelWork(); onClose(); }
  const busy = phase !== 'idle';
  const listening = phase === 'listening';
  const progress = phase === 'preparing' ? '마이크를 준비하고 있어요' : phase === 'transcribing' ? '말씀하신 내용을 글로 옮기고 있어요' : phase === 'querying' ? '관련 기록을 확인하고 있어요' : '';

  return <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
    <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable accessibilityLabel="음성 도우미 닫기" accessibilityRole="button" onPress={close} style={StyleSheet.absoluteFill}/>
      <View style={[styles.sheet, {paddingBottom: Math.max(insets.bottom, 14), maxHeight: '94%'}]}>
        <View style={styles.handle}/>
        <View style={styles.heading}>
          <View style={{flex: 1}}><T bold style={{fontSize: 20, lineHeight: 30}}>음성 도우미</T><Muted style={{fontSize: 12}}>말하거나 입력해서 관제 기록을 확인하세요</Muted></View>
          <Pressable accessibilityLabel="닫기" accessibilityRole="button" onPress={close} style={styles.close}><X size={22} color={C.muted}/></Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {!reply && phase !== 'querying' && !listening && <>
            <View style={styles.intro}><Emoji name="mic" size={88}/><T bold style={{fontSize: 20, lineHeight: 30, textAlign: 'center', marginTop: 10}}>어떤 기록이 궁금하세요?</T><Muted style={{textAlign: 'center', marginTop: 4, fontSize: 13}}>감지 기록과 현재 관제 상태를 빠르게 찾아드릴게요.</Muted></View>
            <T bold style={{fontSize: 13, color: C.muted, marginBottom: 8}}>이렇게 물어보세요</T>
            <View style={{gap: 8, marginBottom: 18}}>{suggestions.map(s => <Pressable key={s.text} accessibilityRole="button" disabled={busy} onPress={() => void ask(s.text)} style={({pressed}) => [styles.suggestion, {opacity: busy ? .45 : 1}, pressed && {backgroundColor: C.bluepale}]}><Emoji name={s.emoji} size={28}/><T bold style={{flex: 1, fontSize: 14, color: C.body}}>{s.text}</T><ChevronRight size={18} color={C.subtle}/></Pressable>)}</View>
          </>}
          {asked && (reply || phase === 'querying') && <View style={styles.question}><T style={{color: C.white}}>{asked}</T></View>}
          {reply && <View style={{flexDirection: 'row', gap: 10, marginBottom: 18}}>
            <EmojiTile name="robot" size={40} tint={C.bluepale}/>
            <View style={{flex: 1}}>
              <View style={styles.answer}><T bold style={{fontSize: 16, lineHeight: 26}}>{reply.answer}</T></View>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => { if (speaking) {speechGeneration.current += 1; stopSpeech(); setSpeaking(false);} else {setError(''); void playAnswer(reply.answer, generation.current);} }} style={styles.speechButton}><Volume2 size={16} color={C.brand}/><T bold style={{color: C.brand, fontSize: 13}}>{speaking ? '읽기 중지' : '답변 다시 듣기'}</T></Pressable>
              {!!reply.records?.length && <View style={{gap: 8, marginTop: 4}}>{reply.records.map(record => <Pressable key={record.id} accessibilityRole="button" onPress={() => {close(); onOpenRecord(record.id);}} style={({pressed}) => [styles.record, pressed && {backgroundColor: C.bg}]}><Emoji name="film" size={28}/><View style={{flex: 1}}><T bold style={{fontSize: 14}}>감지 장면 확인</T><Muted style={{fontSize: 12, marginTop: 1}}>{[record.location, record.created_at ? when(record.created_at) : null].filter(Boolean).join(' · ') || '저장된 기록 열기'}</Muted></View><ChevronRight size={18} color={C.brand}/></Pressable>)}</View>}
            </View>
          </View>}
          {listening && <View style={styles.listening}><View style={styles.pulse}><Emoji name="mic" size={72}/></View><T bold style={{color: C.red, fontSize: 18, marginTop: 14}}>듣고 있어요 · {Math.min(20, Math.floor(durationMillis / 1000))}초</T><View style={styles.meter}><View style={{width: `${Math.min(100, durationMillis / 200)}%`, height: '100%', backgroundColor: C.red, borderRadius: 3}}/></View><Muted style={{textAlign: 'center', marginTop: 8, fontSize: 13}}>말씀을 마치면 정지를 눌러 주세요. 최대 20초까지 녹음해요.</Muted></View>}
          {!!progress && <View style={styles.progress}><ActivityIndicator color={C.brand}/><T style={{color: C.muted, flex: 1}}>{progress}</T></View>}
          {!!error && <Notice error>{error}</Notice>}
          {!!hint && <Notice>{hint}</Notice>}
          <View style={styles.composer}>
            <TextInput testID="voice-question" accessibilityLabel="음성 도우미 질문" editable={!busy} value={question} onChangeText={setQuestion} multiline maxLength={500} placeholder="예: 확인할 감지 기록 알려줘" placeholderTextColor={C.subtle} style={[S.input, {flex: 1, minHeight: 52, maxHeight: 120, borderWidth: 0, backgroundColor: 'transparent', textAlignVertical: 'top', paddingHorizontal: 4}]}/>
            <Pressable testID="voice-send" accessibilityRole="button" accessibilityLabel="질문하기" accessibilityState={{disabled: busy || !question.trim(), busy: phase === 'querying'}} disabled={busy || !question.trim()} onPress={() => void ask()} style={[styles.send, {opacity: busy || !question.trim() ? .35 : 1}]}>{phase === 'querying' ? <ActivityIndicator color={C.white}/> : <Send size={18} color={C.white}/>}</Pressable>
          </View>
          <View style={{marginTop: 12}}><Button title={listening ? '말하기 완료' : '눌러서 말하기'} danger={listening} disabled={busy && !listening} icon={listening ? <Square size={16} fill={C.white} color={C.white}/> : <Mic size={19} color={C.white}/>} onPress={() => {void (listening ? finishRecording() : startRecording());}} testID="voice-record"/></View>
          <Muted style={{fontSize: 11, lineHeight: 18, marginTop: 12, textAlign: 'center'}}>마이크는 말하기를 누를 때만 켜져요. 음성 인식과 답변 생성은 연결된 PC에서 처리해요.</Muted>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: {flex: 1, backgroundColor: 'rgba(20,27,45,.42)', justifyContent: 'flex-end'},
  sheet: {backgroundColor: C.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden'},
  handle: {width: 40, height: 5, borderRadius: 3, backgroundColor: C.line, alignSelf: 'center', marginTop: 10},
  heading: {paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, flexDirection: 'row', alignItems: 'center'},
  close: {width: 40, height: 40, borderRadius: 20, backgroundColor: C.bg, justifyContent: 'center', alignItems: 'center'},
  content: {paddingHorizontal: 20, paddingBottom: 8, paddingTop: 8},
  intro: {alignItems: 'center', paddingTop: 4, paddingBottom: 20},
  suggestion: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: C.bg, borderRadius: 14, minHeight: 52},
  question: {alignSelf: 'flex-end', backgroundColor: C.brand, borderRadius: 18, borderBottomRightRadius: 4, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 16, maxWidth: '86%'},
  answer: {backgroundColor: C.bg, borderRadius: 18, borderTopLeftRadius: 4, padding: 14},
  speechButton: {minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start'},
  record: {flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: C.line},
  listening: {alignItems: 'center', paddingVertical: 16},
  pulse: {width: 120, height: 120, borderRadius: 60, backgroundColor: C.redpale, alignItems: 'center', justifyContent: 'center', borderWidth: 8, borderColor: '#FFE0E0'},
  meter: {width: '70%', height: 6, borderRadius: 3, backgroundColor: C.bg, marginTop: 10, overflow: 'hidden'},
  progress: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16},
  composer: {flexDirection: 'row', alignItems: 'flex-end', gap: 8, backgroundColor: C.bg, borderRadius: 18, paddingLeft: 10, paddingRight: 6, paddingVertical: 6},
  send: {width: 44, height: 44, borderRadius: 22, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center', marginBottom: 4},
});
