# ClariBuddy

Expo SDK 57 앱과 단일 EC2 서버로 구성합니다. 기존 작업 중이던 앱 파일은 `app/`으로 이동했습니다. Supabase는 실행 경로와 의존성에서 제거했습니다. 이전 미적용 SQL과 연결 코드는 `reference/legacy-supabase/`에 참고용으로 보존했으며 자동 데이터 이전은 수행하지 않습니다.

```text
app/                    iOS/Android 앱 소스, 자산, Expo/EAS 설정
server/                 단일 Node API, SQLite, ID와 복구 키 인증, AI 악보 인식, 연습실
  src/                  HTTP API와 WebSocket, 데이터 및 인증 처리
  deploy/               Caddy HTTPS 설정
  compose.yaml          같은 EC2에서 API와 HTTPS 프록시 실행
  scripts/              모델 설치, SQLite 백업, 신고 처리
reference/              기존 디자인과 모델 원본
```

앱은 빌드해서 스토어에 제출합니다. EC2에는 `server/`만 배포하며 앱 소스, Apple 인증 정보, 개발용 서버를 올릴 필요가 없습니다. SQLite는 서버의 영속 Docker 볼륨에 저장하며 별도 DB 서비스는 사용하지 않습니다. HTTPS, API, DB, 손 추적 파일 제공은 모두 같은 EC2에서 처리합니다. 악보 전사는 Anthropic API를 사용합니다. 계정과 문의는 SMTP 없이 EC2에서 처리합니다. 손 추적 실행 파일과 모델은 앱에 포함됩니다.

음정 분석, 카메라 영상 처리, 메트로놈, 로컬 알림과 기본 교육 콘텐츠는 기기에서 처리합니다. 이를 서버로 보내면 네트워크 지연, 오프라인 사용 불가, 오디오 및 영상 업로드가 발생하므로 옮기지 않았습니다. 사용자 데이터의 서버 백업은 선택 사항입니다.

## 로컬 실행

Node 24 이상을 사용합니다. 두 디렉토리는 각각 독립적인 `package.json`과 lockfile을 가집니다.

```sh
npm --prefix server ci
npm --prefix server run assets
npm --prefix app ci
```

서버는 `server/`에서 실행합니다. 로컬 개발 기본값은 `127.0.0.1:8787`이고 데이터는 `server/data/`에 저장합니다. 웹 테스트 시 허용 출처를 지정합니다.

```sh
cd server
ALLOWED_ORIGINS=http://localhost:8081 node src/index.mjs
```

앱은 `app/.env.example`을 `app/.env.local`로 복사하고 `app/`에서 실행합니다. 실제 휴대전화에서는 `localhost`가 전화기 자신을 가리키므로 개발 PC의 LAN 주소 또는 HTTPS 테스트 서버를 지정해야 합니다. LAN 개발 시에만 서버 `HOST=0.0.0.0`을 사용합니다.

```sh
cd app
npm start
```

계정은 ID, 비밀번호와 일회용 복구 키를 사용합니다. SMTP는 필요 없습니다. AI 미설정 시 기본 연습과 XML/MIDI 가져오기는 계속 사용합니다.

## 검사

```sh
npm --prefix server test
npm --prefix app run test:accounts
npm --prefix app run typecheck
npm --prefix app run test:repertoire
npm --prefix app run test:fingers
cd app
npx expo install --check
npx expo export --platform ios
```

Google Play 출시는 [Android 출시 준비 문서](docs/google-play-release.md)를 따릅니다. Android AAB 설정과 스토어 설명 초안은 app/에 포함합니다.

현재 검증 결과와 출시 전 수동 확인 항목은 [출시 점검 문서](docs/app-store-readiness.md), 배포와 복구 방법은 [EC2 운영 문서](server/README.md)에 기록합니다. 승인받은 EC2 배포는 진행했으며 현재 주소와 활성 기능은 [배포 기록](docs/deployment-ec2.md)에 기록했습니다. App Store 제출은 별도 단계입니다.
