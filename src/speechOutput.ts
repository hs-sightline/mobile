import {createAudioPlayer, setAudioModeAsync, type AudioPlayer} from 'expo-audio';
import {File, Paths} from 'expo-file-system';
import {fetch as expoFetch} from 'expo/fetch';

let current: {cancel: () => void} | null = null;

/** Cancel playback, its network request, and the temporary WAV together. */
export function stopSpeech(): void {
  current?.cancel();
}

/** Uses the PC server's local TTS. Resolves on completion or intentional cancellation. */
export function speakServer(base: string, text: string): Promise<void> {
  stopSpeech();
  if (!text.trim()) return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    const controller = new AbortController();
    let file: File | null = null;
    let player: AudioPlayer | null = null;
    let subscription: {remove: () => void} | null = null;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const operation = {cancel: () => finish()};

    function finish(error?: Error) {
      if (settled) return;
      settled = true;
      controller.abort();
      if (timer) clearTimeout(timer);
      subscription?.remove();
      try { player?.pause(); player?.remove(); } catch { /* Already released by native audio. */ }
      try { if (file?.exists) file.delete(); } catch { /* The OS can evict cached files. */ }
      if (current === operation) current = null;
      error ? reject(error) : resolve();
    }
    current = operation;
    timer = setTimeout(() => finish(new Error('음성 생성 시간이 길어졌어요. 잠시 후 다시 들어 주세요.')), 35000);

    void (async () => {
      try {
        const response = await expoFetch(`${base.replace(/\/+$/, '')}/api/speech/synthesize`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({text}),
          signal: controller.signal,
        });
        if (settled) return;
        if (!response.ok) {
          let message = `음성을 만들지 못했어요 (${response.status}).`;
          try { const body = await response.json(); if (typeof body.detail === 'string') message = body.detail; } catch {}
          throw new Error(message);
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (settled) return;
        if (bytes.length < 12 || String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF') {
          throw new Error('서버에서 올바른 음성 파일을 받지 못했어요.');
        }
        file = new File(Paths.cache, `sightline-voice-${Date.now()}-${Math.random().toString(36).slice(2)}.wav`);
        file.write(bytes);
        await setAudioModeAsync({allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: false});
        if (settled) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => finish(new Error('음성을 재생하지 못했어요. 다시 시도해 주세요.')), 15000);
        player = createAudioPlayer(file.uri, {updateInterval: 250});
        let playbackStarted = false;
        subscription = player.addListener('playbackStatusUpdate', status => {
          if (status.error) { finish(new Error('음성 재생 중 오류가 발생했어요. 다시 시도해 주세요.')); return; }
          if (status.didJustFinish) { finish(); return; }
          if (status.playing && !playbackStarted) {
            playbackStarted = true;
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => finish(new Error('음성 재생이 중단되었어요. 다시 들어 주세요.')), Math.max(30000, status.duration * 1000 + 15000));
          }
        });
        player.play();
      } catch (error) {
        if (settled) return;
        finish(error instanceof TypeError
          ? new Error('음성 서버에 연결할 수 없어요. PC 서버와 연결을 확인해 주세요.')
          : error instanceof Error ? error : new Error('음성을 재생하지 못했어요.'));
      }
    })();
  });
}
