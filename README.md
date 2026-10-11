# Sightline · React Native Android

확정한 Figma 모바일 화면을 실제 React Native 앱으로 구현했습니다. Android Studio에서 `C:\piaspace\mobile\android`를 열 수 있습니다.

## 이 PC에서 처음 열기

1. `C:\piaspace\mobile\start-android.cmd`를 실행합니다.
2. 스크립트가 이 프로젝트의 `Sightline_Dev` 에뮬레이터(`emulator-5556`)를 실행하거나 이미 켜진 기기를 사용합니다. 부팅과 첫 빌드가 끝날 때까지 기다립니다.
3. Sightline이 열리면 **실시간 → 낙상 시연 카메라 → 분석 시작**을 누릅니다.
4. 감지 장면을 열어 전후 증거를 확인하고 **확인하고 조치 기록 → 상태 선택 → 조치 기록 저장**을 진행합니다.
5. 마이크 버튼에서 녹음을 허용해 음성 조회를 사용합니다. 알림은 **설정 → 알림 설정**에서 따로 켤 수 있습니다.

프로젝트 AVD가 없는 PC에서는 Android Studio의 **Device Manager**에서 **x86_64 에뮬레이터**를 만들고 실행하세요. 여러 기기 중 하나를 지정하려면 PowerShell에서 아래 명령을 사용합니다.

```powershell
cd C:\piaspace\mobile
.\start-android.ps1 -Serial emulator-5556
```

실행 스크립트는 PC 분석 서버와 Metro를 백그라운드에서 실행하고, 에뮬레이터의 부팅 완료를 기다린 뒤 APK를 빌드·설치합니다. 첫 빌드는 Gradle 의존성을 다운로드하므로 시간이 걸립니다. **현재 APK는 x86_64 개발용 debug 빌드이며 Metro와 PC 분석 서버를 계속 켜 두어야 합니다.** 독립 배포용 APK가 아닙니다.

## Android Studio에서 수정하기

- **Open**으로 `C:\piaspace\mobile\android`를 엽니다. Gradle JDK는 Android Studio와 함께 설치된 **JBR 21**(`C:\Program Files\Android\Android Studio\jbr`)을 선택합니다.
- RN 화면 소스는 한 단계 위의 `mobile\App.tsx`, `mobile\src\`에 있습니다. 화면 수정은 Metro의 Fast Refresh로 반영되며 네이티브 설정·패키지 변경은 다시 빌드해야 합니다.
- `Sightline_Dev` AVD는 이 작업공간의 `tmp\rn-avd`에 있습니다. Studio의 기본 기기 목록에 보이지 않으면 실행 스크립트로 켜고, 연결된 `emulator-5556`을 선택합니다.
- 이 PC의 Metro는 IPv4 우선 옵션을 사용합니다. `start-android.ps1`이 `NODE_OPTIONS=--dns-result-order=ipv4first`를 적용하므로 앱 실행에는 이 스크립트를 우선 사용하세요.

다른 PC에는 Node.js 22.13 이상, Android Studio/SDK 36, JBR 21, 기존 PC 분석 서버 설치가 필요합니다. 먼저 루트 `setup.ps1`로 Python 환경을 준비하고, `mobile`에서 `npm ci`를 실행하세요. Android Studio에서 SDK 경로를 해당 PC에 맞게 지정해야 합니다.

## 구성

- Expo SDK 57 / React Native 0.86 / TypeScript. 화면은 RN 네이티브 컴포넌트로 만들었습니다.
- 홈·카메라 목록·실시간 분석·일시정지·감지 기록·증거 상세·조치 작성·음성 조회·설정·ROI·카메라 등록.
- 기본 서버: `http://10.0.2.2:8765`(에뮬레이터에서 PC를 가리키는 주소).
- 실제 휴대폰은 별도 빌드가 필요합니다. 현재 실행 스크립트는 **x86_64 에뮬레이터 전용**이며 ARM 휴대폰에 설치할 수 없습니다. 기기에 맞는 ABI(일반적으로 `arm64-v8a`)로 빌드한 뒤 USB 디버깅을 허용하고, 해당 기기에 `adb -s 기기ID reverse tcp:8765 tcp:8765`와 `adb -s 기기ID reverse tcp:8081 tcp:8081`을 적용합니다. 앱 서버 주소는 `http://127.0.0.1:8765`입니다. 실제 휴대폰 동작은 별도 확인이 필요합니다.
- Android Studio Gradle JDK는 함께 설치된 `jbr`(Java 21)를 사용합니다. 네이티브 프로젝트는 생성되어 있으며 앱 소스는 `App.tsx`, `src/`에 있습니다.

## 실제 동작

PC의 기존 NanoDet·MediaPipe 분석 엔진, Whisper 음성 인식, 한국어 조회 처리 및 Windows TTS를 API로 연결합니다. 등록된 시연 영상은 서버에서 실제 시간 흐름에 맞춰 재생·분석합니다. 감지 기록과 조치는 기존 SQLite에 저장되고 앱 설정은 기기에 유지됩니다. RTSP 주소 등록·읽기 기능도 구현했으며 실제 현장 카메라 연결은 별도 확인이 필요합니다.

카메라 분석은 한 번에 한 대입니다. **현재 앱을 백그라운드로 보내면 관제를 종료합니다.** 알림은 앱 실행 중 새 위험 후보에 대한 Android 로컬 알림입니다. 앱 종료 상태에서도 동작하는 상용 원격 푸시·다중 CCTV 관제는 후속 구현 범위입니다.

브라우저와 Android 앱은 같은 분석 엔진을 공유합니다. 브라우저에서 관제가 진행 중이면 먼저 종료한 뒤 앱에서 분석을 시작하세요. 시연 영상은 실제 CCTV 스트림이 아닌 공개 재연 영상이며, 감지 결과는 관리자의 확인이 필요한 후보입니다.

음성은 실제로 버튼을 눌러 녹음하고 최대 20초 후 종료합니다. 인식 문장을 수정한 뒤 조회할 수 있습니다. 현재 답변은 관제 데이터 조회 규칙을 사용하며 SUDA나 QCS6490의 Llama 모델을 실행하는 것은 아닙니다. SDK를 받으면 API/네이티브 모듈 계층에 연동합니다.

## 실행이 막힐 때

- **앱이 Metro에 연결되지 않음:** 실행 스크립트를 사용해 Metro와 `adb reverse` 연결을 다시 준비합니다. 포트 8081에 다른 프로젝트의 Metro가 실행 중인지 확인합니다.
- **앱의 서버 연결 오류:** 에뮬레이터의 **설정 → 분석 서버**에서 `http://10.0.2.2:8765`를 입력하고 **연결 확인 후 저장**을 누릅니다.
- **8765 포트의 예전 서버:** `/api/mobile/cameras`를 제공하지 않는 이전 서버가 켜져 있으면 해당 서버를 종료하고 다시 실행합니다.
- **영상 분석이 시작되지 않음:** 브라우저의 기존 관제를 종료하고, 모델 준비가 완료될 때까지 기다립니다. RTSP는 등록만으로 연결 성공을 보장하지 않으며 **분석 시작** 이후 실제 연결 결과가 표시됩니다.
- **자세한 로그:** `C:\piaspace\tmp\rn-server-error.log`, `rn-metro-error.log`, 프로젝트 AVD의 `rn-avd\launch-error.log`를 확인합니다.
- **빌드 결과:** `mobile\android\app\build\outputs\apk\debug\app-debug.apk`. 앱을 재설치해도 서버에 저장된 감지 기록은 유지됩니다.

## 검증 명령

```powershell
cd C:\piaspace\mobile
node node_modules/typescript/bin/tsc --noEmit
npm test
cd C:\piaspace
.\.venv\Scripts\python.exe -m unittest discover -s tests -q
```

## 디자인·자료

[Figma 원본](https://www.figma.com/design/3VvKNeMS3HhtN5bBNzMM2d/piaspace?node-id=89-2)의 화이트·블루, Noto Sans KR, Lucide 아이콘을 사용합니다. 화면은 실제 서버 수치와 기록으로 채워집니다.

시연 영상/장면은 [GMDCSA24](https://github.com/ekramalam/GMDCSA24-A-Dataset-for-Human-Fall-Detection-in-Videos)의 재연 자료(MIT)이며 실제 사고가 아닙니다. 서체는 Google Fonts Noto Sans KR(SIL OFL), 아이콘은 Lucide(ISC)입니다. 원본 사용 기록은 `../samples/README.md`, `../artifacts/app-design/README.md`에 있습니다.
