# Google Play 출시 준비

2026-11-04 기준입니다. Android용 출시 준비를 우선하며 `app/`만 빌드하고 `server/`는 EC2에서 운영합니다. iOS 설정도 보존합니다. 코드 검사나 JavaScript export는 서명된 AAB 생성 또는 Play 심사 승인을 의미하지 않습니다.

## 구현한 변경

- production Android는 AAB, preview는 직접 설치용 APK. 제출 기본값은 internal 트랙의 draft이며 자동 공개하지 않습니다.
- Android 출시 검사에서 영구 패키지명을 요구하며 iOS bundle ID를 Android 빌드의 필수 조건으로 요구하지 않습니다.
- 기본 연습은 계정 없이 가능. 자체 ID, 비밀번호, 복구 키로 가입과 복구. SMTP 불필요.
- 앱 내 계정 삭제와 별도로 설치 없이 이용하는 웹 삭제 경로 제공: https://13.54.221.243/delete-account/ko (영어는 /delete-account). ID/비밀번호로 인증 후 운영 DB의 계정과 관련 데이터를 즉시 삭제. 실패 시 임시 로그인 세션 폐기. 비밀번호나 토큰은 브라우저 저장소에 보관하지 않음.
- 마이크/카메라는 기기 처리. 사진은 시스템 선택기 사용. READ_MEDIA_IMAGES/VIDEO, 외부 저장소, 전화 상태, 블루투스, 정확한 알람, 화면 오버레이 권한 제거. 백그라운드 오디오 서비스도 제거. 선택한 연습 알림은 로컬 알림으로 유지.
- 평문 HTTP와 Android OS 자동 백업 비활성화. 사용자 동의 기반 서버 백업은 별도로 제공.
- 손 추적 JS/WASM/model 앱 번들 포함. 원격 실행 코드 다운로드 의존 없음.
- 앱 내 지원과 연습실 신고/차단. AI 결과 화면에 문제 신고 경로 추가, 원본 이미지나 결과는 신고에 자동 첨부하지 않음.
- 한국어/영어 정책을 오프라인 포함하며 실제 운영자 최찬석과 지원 연락처 제공.

## 현재 서버와 AI

운영 주소는 https://13.54.221.243 입니다. API, SQLite, Caddy와 백업 타이머가 같은 EC2에서 실행됩니다. 새 웹 삭제 페이지도 이 서버에 배포했습니다. 배포 증거는 [EC2 기록](deployment-ec2.md)에 기록합니다.

키와 Workspace ID는 서버의 비공개 환경 파일에 있습니다. 최초 호출은 크레딧 부족이었지만 작업 중 충전이 반영되어 실제 전사에 성공했습니다. 직접 만든 원본 4음 악보를 `E4q F4q G4q A4q`로 인식했고, `READER_ENABLED=1` 적용 후 공개 HTTPS `/api/read`에서 게스트 인증과 전송 동의를 포함한 응답도 확인했습니다. 사진/PDF AI 메뉴는 활성화되어 있습니다. 이 검사로 모든 악보의 정확도를 보장하지 않습니다. 긴 PDF, 여러 사진, 실제 Android의 선택/취소와 시간 초과 검증은 별도로 남습니다.

## 빌드와 제출

영구 Android 패키지명은 처음 업로드하면 바꿀 수 없으므로 기존 Play 앱이 있으면 그 값을 사용합니다. 운영자가 `com.claribuddy`로 확정했으며 앱과 production/preview 설정에 반영했습니다. 두 부분으로 된 이 패키지명도 유효합니다.

EAS 소유자 계정으로 로그인하고 프로젝트를 연결합니다. EAS 로그인 후 소유자 프로젝트 연결을 완료했습니다. Android Studio의 Java와 공식 Android SDK/NDK를 이용하는 로컬 서명 AAB 빌드 경로를 추가했습니다. 현재 앱은 EAS가 생성한 업로드 키를 사용하므로 EAS production 빌드를 사용합니다. 로컬 스크립트는 연결된 EAS 프로젝트에서 별도 키 생성을 차단합니다. 키를 옮겨 로컬 빌드하려면 소유자가 동일한 기존 키를 별도로 구성해야 합니다.

```sh
cd app
npx eas-cli login
npx eas-cli init
# 동적 app.config.js에는 연결한 프로젝트의 ID를 EAS_PROJECT_ID로 제공 가능
# ANDROID_PACKAGE_NAME을 실제 등록할 값으로 로컬/EAS production 환경에 설정
npm run release:android:check
npm run check:android:privacy
npx eas-cli build --platform android --profile production
```

`app/assets/rights.json`의 기존 그림, 3D 모델, 악보 편곡과 외부 UI 라이선스에 대한 재배포 근거가 확인되어야 공개 배포를 진행합니다. 실제 근거를 evidence에 기록하고 status를 verified로 변경합니다. 자동 통과시키거나 권리를 추정하지 않습니다. API 키는 EAS 앱 환경에 넣지 않습니다. 공개 API와 운영자 연락처는 eas.json에 설정되어 있습니다.

첫 AAB는 Play Console에서 직접 업로드해야 합니다. Google Play Developer API는 최초 업로드를 대신할 수 없습니다. 이후 EAS Submit을 사용하려면 소유자가 Play 권한을 부여한 서비스 계정과 API 설정이 필요합니다. 서비스 계정 JSON이나 업로드 키를 Git/앱에 넣지 않습니다. 네이티브 템플릿의 debug 서명 bundleRelease를 스토어용으로 사용하지 말고 EAS production 서명을 사용합니다.

```sh
# 최초 업로드와 API 권한 설정 후에만 사용
npx eas-cli submit --platform android --profile production --latest
```

## Play Console 작성 자료

한국어와 영어 이름, 짧은 설명, 전체 설명, 출시 노트는 `app/store/google-play/`에 있습니다. 사진/PDF의 선택적 AI 전사 설명을 포함했습니다. 전송마다 외부 AI 동의를 받으며 인식 정확도를 보장하지 않습니다.

- 앱 이름: ClariBuddy, 분류는 Music & Audio 또는 Education 중 실제 주 목적에 맞춰 확정
- 개인정보처리방침: https://13.54.221.243/privacy/ko
- 계정 삭제 URL: https://13.54.221.243/delete-account/ko
- 지원: https://13.54.221.243/support/ko / rchoi2029@gmail.com
- 광고: 없음. 유료 디지털 상품과 구독: 없음
- 앱 접근 권한: 계정 없이 기본 경로, 계정 검사에 필요한 실제 심사용 ID/비밀번호는 Play의 비공개 앱 접근 권한 필드에 입력. Git 문서에는 저장하지 않음
- 콘텐츠 등급: 실제 앱과 연습실 상호작용에 따라 IARC 설문 작성. 등급을 임의로 확정하지 않음
- 대상 연령: 실제 운영 대상 확정 필요. 아동 대상에 해당하면 Families 정책을 별도로 충족해야 함. Apple Kids Category 비대상이라는 사실만으로 Google Families 요구가 해소되지 않음
- 개인 신규 계정: 2023-11-13 이후 생성된 개인 계정은 일반적으로 12명 이상 테스터가 14일 연속 참여한 비공개 테스트 후 production 접근 신청 필요. Console이 해당 계정에 표시하는 조건을 확인
- 그래픽: 512×512 Play 아이콘, 1024×500 feature graphic, 실제 Android 기기/에뮬레이터 스크린샷을 준비. 웹 화면이나 합성 이미지를 실제 Android 스크린샷으로 제출하지 않음. 기존 아이콘의 권리부터 확인

## Data safety 작성 근거

최종 빌드에 들어가는 모든 SDK와 활성 데이터 흐름을 함께 확인해야 합니다. 아래는 코드에 따른 초안이며 Console의 최신 분류로 기입합니다.

| 정보 | 수집과 용도 |
| --- | --- |
| User IDs | 계정 ID와 서버가 만든 계정/게스트 식별자. 인증, 온라인 기능과 악용 방지. 기본 기기 내 연습에는 선택적 |
| App activity / App interactions | 동의 후 업로드하는 연습 진도와 사용 설정. 계정 백업 기능 |
| Other user-generated content | 선택적으로 백업하는 악보 음표/제목/파일명, 문의와 신고 내용. 앱 기능과 고객지원 |
| Photos와 Files and docs | AI 활성화 시 전송 동의한 악보 사진/PDF. 선택적 앱 기능. EC2는 메모리 처리하지만 제공자 일반 30일 보관 및 예외가 있어 전체 흐름을 일시 처리로 단정하지 않음 |
| Audio files / Video | 음정 분석 소리와 손 영상은 기기에서만 처리. 현재 이 분석을 위한 서버 수집 없음 |
| 네트워크 식별 정보 | 요청 전달에 IP 사용, 요청 제한용 해시 최대 24시간. 위치 추정, 광고와 추적에 사용하지 않음 |

HTTPS 전송, 선택적 백업 동의, 사용자 계정 삭제를 제공합니다. AWS/Anthropic 전달이 서비스 제공자 예외 또는 사용자 동의 예외에 해당하는지는 실제 계약과 사용을 확인하고 Google 정의에 따라 판정해야 합니다. 제3자로 전송한다는 이유만으로 모두 공유로, 혹은 제공자라는 이유만으로 무조건 비공유로 답하지 않습니다. 문의에 사용자가 직접 입력한 개인정보도 실제 운영 기준으로 검토합니다.

## 바이너리 검증과 출시 조건

- 현재 설치된 React Native의 Android target/compile 기본값은 API 36. Google의 현재 신규 제출 요구 API 36 이상을 만족하는지 최종 AAB manifest에서 다시 확인
- EAS production AAB의 올바른 패키지, 새 versionCode, 업로드 서명과 Play App Signing 확인
- 모든 64비트 native .so의 16KB ELF/ZIP 정렬 및 16KB 기기 구동 확인. 소스 버전만으로 호환 통과라고 판단하지 않음
- 최종 merged manifest에서 불필요한 라이브러리 권한과 서비스가 남지 않는지 확인. 소스 introspection만으로 바이너리 검증을 대신하지 않음
- 실제 Android에서 마이크/카메라 권한 거부와 재허용, 시스템 사진 선택, 문서 선택, 알림, 공유, 뒤로 가기, 회전, 배경 전환, 오프라인, 저사양 성능 확인
- 최소 두 기기의 계정 격리, 백업 충돌, 복구 키와 탈퇴, 웹 삭제 확인
- 앱 의존성 audit의 SDK57 CLI 계열 경고는 SDK58 강제 업그레이드로 숨기지 않음. 서버 운영 의존성은 별도 검사
- 고정 공인 IP 여부, TLS 자동 갱신, 디스크/비용/장애 알림, 외부 백업과 매일 문의 검토는 운영 책임. 현재 IP를 바꾸면 앱 API 설정도 갱신해야 함

## 공식 근거

- https://docs.expo.dev/versions/v57.0.0/
- https://docs.expo.dev/submit/android/
- https://support.google.com/googleplay/android-developer/answer/11926878
- https://support.google.com/googleplay/android-developer/answer/13327111
- https://support.google.com/googleplay/android-developer/answer/10787469
- https://support.google.com/googleplay/android-developer/answer/14151465
- https://support.google.com/googleplay/android-developer/answer/14094294
- https://support.google.com/googleplay/android-developer/answer/9866151
- https://developer.android.com/guide/practices/page-sizes

## 이번 작업의 검증 결과

- EC2 새 이미지에서 통합 테스트 14개 통과, 배포 후 HTTPS와 WSS smoke 통과
- 공개 삭제 페이지의 스크립트를 실제 HTTPS API에 연결하여 자체 검사 계정과 백업 삭제, 비밀번호 필드 초기화 및 기존 세션 무효화 확인
- 충전 반영 후 Anthropic 실제 호출 및 공개 API의 원본 악보 전사 성공, AI 활성화
- 앱 TypeScript, 계정 연동 테스트, SDK 의존성 버전 검사, Android 권한 introspection 통과
- Android 네이티브 prebuild와 Android JavaScript export (`--no-bytecode`) 통과. 기본 Hermes export는 로컬 hermesc가 약 76초 뒤 SIGKILL로 종료되어 실패. 서명 AAB와 기기 검증은 별도
- 이후 EAS 로그인과 소유자 프로젝트 연결, 영구 패키지명 `com.claribuddy` 확정을 완료했습니다. 자산 권리 근거는 공개 배포 전 별도 확인 항목으로 남기며 AAB 파일 생성과 구분합니다.
- 브라우저 제어 호스트가 없어 이번 변경 화면의 시각 검증은 수행하지 못함. 웹 삭제 기능의 네트워크 동작과 실패 경로는 별도 검증
- 서버 audit 취약점 0개. 앱 audit은 15개(낮음 2, 보통 10, 높음 3), 높은 항목은 Expo CLI/node-forge/zod 계열. SDK58 강제 전환을 적용하지 않음

## 확정된 빌드 경로

EAS production AAB를 사용합니다. 생성된 업로드 키는 EAS에서 유지하며 새 로컬 키로 바꾸지 않습니다. 산출물은 `app/artifacts/`에 내려받습니다. 자산 권리 기록은 미확인 상태를 유지하며 파일 생성이 권리 확인이나 공개 배포 승인을 뜻하지 않습니다.

2026-11-04: 사용자 확정 패키지 `com.claribuddy`, EAS 프로젝트 연결 완료. production 빌드 versionCode 2, 업로드 키는 EAS에서 생성해 관리합니다. EAS 키를 다른 로컬 키로 바꾸지 않습니다. 빌드 완료 후 Google bundletool과 jarsigner로 산출물을 검증합니다.

## 생성한 업로드 파일

2026-11-04 EAS production 빌드가 성공했습니다.

- 파일: `app/artifacts/claribuddy-1.0.0-v2.aab`
- 패키지: `com.claribuddy`
- 앱 버전: 1.0.0, versionCode: 2, target SDK: 36
- 크기: 75,546,373 bytes (약 72.0 MiB)
- 빌드 ID: `e41df0c6-8ff0-42ec-9fff-9b72286bd98e`
- Google bundletool validate 통과, JAR 서명 검증 통과, debug 서명/디버그 모드 아님
- ARM64 포함 및 64비트 native 라이브러리 42개의 16KB ELF 정렬 확인
- 최종 merged manifest에서 지정한 제한 권한 제거, HTTP/자동 백업 비활성화 확인
- 검증 보고서: `app/artifacts/claribuddy-1.0.0-v2.verification.json`
- SHA-256: `f3baac0c69f18a7b765422545b3e4de992a9d2bae54dbea3f528ef7eb1af748f`

실제 Android 기기에서 설치와 주요 기능을 확인한 뒤 공개 배포합니다. ELF 정렬 검사는 16KB 기기의 실제 실행 검증을 대신하지 않습니다. Play App Signing 설정과 스토어 심사는 별도입니다. 이후 업데이트도 이 EAS 프로젝트의 기존 업로드 키를 유지합니다.
