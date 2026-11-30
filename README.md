# Sightline Mobile

## 팀 소개

한성대학교 산학협력프로젝트 **7분반 7팀 멋쟁이토마토**입니다.

| 이름 | 담당 |
|---|---|
| 진성원 | 프론트엔드 |
| 허현 | 프론트엔드 |
| 홍주영 | 백엔드 |
| 조윤지 | 팀장, 프로젝트 관리, 백엔드 |
| 유상완 | 백엔드 |

## 프로젝트 소개

**Sightline**은 시설 관리자가 영상에서 생성된 낙상·장기 체류 등의 감지 후보와
근거 장면을 확인하고, 조치 상태와 메모를 기록하는 관제 프로젝트입니다.
모바일 앱, 공개 API와 웹 화면, 영상·음성 AI 서비스를 나누어 관리합니다.
현장 음성 구조 요청의 보드 시연과 학습 자료는 개발문서에 정리했습니다.
AI 결과는 관리자가 확인할 후보 정보로 제공합니다.

| 저장소 | 역할 |
|---|---|
| [api](https://github.com/hs-sightline/api) | Spring Boot 공개 API, 웹 화면, 개발문서 6종 |
| [ai](https://github.com/hs-sightline/ai) | FastAPI 영상·자세·음성 분석, 기능 호출 학습 자료 |
| [mobile](https://github.com/hs-sightline/mobile) | React Native·Expo Android 관제 앱 |

## 최종 제출 문서와 버전

- [개발문서 6종 목록](https://github.com/hs-sightline/api/tree/main/docs/final)
- 제출 브랜치: `main`
- 제출 태그: `final-submission-2026-v2`
- 문서의 시험 환경과 현재 소스 구성 차이는 [문서 기준 안내](https://github.com/hs-sightline/api/tree/main/docs/final#문서와-소스의-기준)를 확인하세요.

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

## 사용하는 API

`src/api.ts`가 API 명세서의 공통 응답(`code`·`message`·`data`)을 화면용 형태로 바꿉니다. 오류는
`ApiError`로 던지며, 화면은 문구가 아니라 `code`(예: `ACTION_VERSION_CONFLICT`)로 분기합니다.

| 화면 | API |
|---|---|
| 상태·홈 건수·탭 배지 | `GET /api/mobile/state` (관제 중 0.45초, 대기 2.5초) |
| 카메라 목록·등록·삭제 | `GET·POST /api/mobile/cameras`, `DELETE /api/mobile/cameras/{camera_id}` |
| 분석 시작·일시정지·재개·종료 | `POST /api/mobile/monitoring-sessions`, `PATCH …/{session_id}` |
| 실시간 장면 | `GET …/monitoring-sessions/{session_id}/frame` (감지 박스는 서버가 그림) |
| 감지 기록·검색·필터 | `GET /api/mobile/detections` (검색·상태 필터·커서 페이지는 서버 처리) |
| 감지 상세·조치 저장·근거 장면 | `GET /api/mobile/detections/{event_id}`, `PUT …/action`, `GET …/scenes/{scene_id}/image` |
| 음성 도우미 질문 | `POST /api/mobile/assistant/conversations`, `…/turns` (늦으면 같은 질문 ID로 결과 조회) |
| 음성 인식·답변 읽기 | `POST /api/speech/transcribe`, `POST /api/speech/synthesize` (AI 서비스로 전달되는 기존 경로) |

새 감지 알림은 상태의 `server_instance_id`·`detection_revision`이 바뀔 때만 감지 목록을 다시 읽고,
처음 불러온 과거 기록에는 알림을 보내지 않습니다.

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
