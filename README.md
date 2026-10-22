# Sightline Mobile

Sightline의 React Native(Expo) Android 애플리케이션입니다. 모바일 앱은 AI 서비스에
직접 접속하지 않고 `sightline-api`의 공개 API만 사용합니다.

## 저장소 관계

```text
Sightline Mobile → Sightline API (:8765) → Sightline AI (:8770)
```

- `hs-sightline/mobile`: 이 저장소
- `hs-sightline/api`: 공개 API와 웹 화면
- `hs-sightline/ai`: 영상·자세·음성 추론

## 준비물

- Node.js 22.13 이상
- Android Studio, Android SDK 36
- Android Studio에 포함된 JBR 21
- 실행 중인 `sightline-api`와 `sightline-ai`

## 설치

```bash
npm ci
```

네이티브 Android 프로젝트는 커밋하지 않습니다. 처음 실행할 때 `app.json`과
`plugins/`를 기준으로 생성합니다.

```bash
npx expo prebuild --platform android --no-install
```

## Windows Android 에뮬레이터 실행

먼저 별도 터미널에서 AI와 API 서비스를 실행합니다.

```text
sightline-ai:  http://127.0.0.1:8770
sightline-api: http://127.0.0.1:8765
```

그다음 Android Studio Device Manager에서 x86_64 에뮬레이터를 켜고 실행합니다.

```powershell
.\start-android.ps1
```

여러 에뮬레이터가 실행 중이면 대상을 지정합니다.

```powershell
.\start-android.ps1 -Serial emulator-5554
```

스크립트는 API 서버를 자동으로 실행하지 않습니다. API 상태를 확인한 뒤 Metro를
시작하고, 포트 8081과 8765를 에뮬레이터에 연결해 APK를 빌드·설치합니다.

## 서버 주소

- Android 에뮬레이터: `http://10.0.2.2:8765`
- `adb reverse tcp:8765 tcp:8765`를 적용한 USB 기기: `http://127.0.0.1:8765`

앱의 **설정 → 분석 서버 연결**에서 주소를 변경하고 연결을 확인할 수 있습니다.

## 검증

```bash
npm run typecheck
npm test
```

## 현재 범위

- 홈, 카메라 목록, 실시간 분석 상태
- 감지 기록과 증거 장면 조회
- 검토 상태와 조치 메모
- 음성 질의
- 감지 구역과 분석 서버 설정

현재 알림은 앱 실행 중 새 위험 후보를 알리는 Android 로컬 알림입니다. 앱 종료
상태의 원격 푸시, 다중 CCTV 운영, 독립 배포용 APK는 후속 범위입니다.
