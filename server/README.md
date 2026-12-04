# 단일 EC2 운영

API, SQLite DB와 Caddy를 EC2 한 대에 둡니다. 외부로 공개하는 포트는 80과 443입니다. SQLite 포트는 없으며 Node 포트 8787도 인터넷에 공개하지 않습니다. Docker Compose의 두 컨테이너가 같은 서버에서 동작합니다. 여러 API 복제본은 사용하지 마십시오. 실시간 연습실은 프로세스 메모리에 있고 DB는 단일 노드 운영용입니다.

## 배포 준비

1. EC2 Linux에 Docker Engine과 Compose 플러그인을 설치하고, 도메인의 DNS를 EC2의 고정 공인 주소로 연결합니다. AWS 보안 그룹은 80/443과 운영자에게 제한한 SSH만 허용합니다. EBS 암호화를 사용합니다.
2. 이 디렉토리를 EC2에 복사합니다. `.env.example`을 `.env`로 복사하고 모든 예제 값을 실제 값으로 교체합니다. `.env` 권한은 운영자만 읽을 수 있게 설정합니다. Git이나 앱 빌드에 넣지 않습니다.
3. `PUBLIC_URL`과 `DOMAIN`은 같은 실제 HTTPS 도메인으로, `OPERATOR_NAME`과 `SUPPORT_EMAIL`은 실제 운영 주체와 연락처로 설정합니다. `ALLOWED_ORIGINS`에는 허용할 웹 출처만 쉼표로 나열합니다. 기본 네이티브 앱에는 웹 출처 허용이 필요하지 않습니다. 카메라 WebView의 가상 출처는 모델 파일에만 허용됩니다.
4. SMTP는 필요 없습니다. 자체 ID와 비밀번호, 일회용 복구 키로 계정을 관리합니다. 복구 키와 비밀번호를 모두 분실하면 복구할 수 없습니다.
5. 사진/PDF 인식을 제공하려면 `ANTHROPIC_API_KEY`와 사용 가능한 `READER_MODEL`을 설정합니다. 기본 모델은 기존 구현과 같은 `claude-opus-5-5`입니다. 사용자 범위 키는 `ANTHROPIC_WORKSPACE_ID`도 필수입니다. 키나 Workspace ID가 없으면 해당 기능만 일시 사용 불가로 응답하며 MusicXML/MIDI 가져오기는 계속 동작합니다. 출시 전 실제 악보와 실제 API로 확인해야 합니다.
6. 백업용 `backups/` 디렉토리를 만들고 컨테이너의 Node 사용자 UID 1000이 쓸 수 있도록 준비합니다. 다른 사용자에게 읽기 권한을 주지 마십시오. 예: `sudo install -d -m 700 -o 1000 -g 1000 backups`.

다음 명령은 실제 배포를 수행하므로 운영자가 검토 후 실행합니다.

```sh
docker compose config --quiet
docker compose up --build -d
docker compose ps
```

도메인은 기본 Caddyfile을 사용합니다. 공인 IP만 사용하는 경우 `compose.ip.yaml`을 함께 적용해 Let’s Encrypt의 shortlived 프로필로 공인 IP 인증서를 발급받습니다. 기본 IP 자동 인증서는 로컬 CA가 될 수 있으므로 `Caddyfile.ip`의 명시적 ACME 설정을 사용해야 합니다.

Caddy가 공개 DNS 또는 공인 IP의 ACME 검증을 통해 TLS 인증서를 발급합니다. DNS, 방화벽과 도메인이 유효해야 합니다. HTTP API에 인터넷에서 직접 접근하도록 포트를 추가하지 마십시오. `TRUST_PROXY=1`은 이 구성처럼 Caddy만 API에 접근할 때만 사용합니다. 프록시가 추가한 마지막 주소를 사용하므로 클라이언트가 넣은 X-Forwarded-For 값은 신뢰하지 않습니다.

## 출시 전 운영 확인

- 외부 네트워크에서 `/health`, `/privacy`, `/terms`, `/support`가 정상인지 확인합니다. `/health`는 DB 접근만 확인하며 AI 가용성을 보증하지 않습니다.
- iPhone의 앱 빌드에서 가입, 일회용 복구 키 표시, 로그인, 키 기반 비밀번호 복구와 세션 만료를 확인합니다.
- 두 계정의 진도가 서로 보이지 않는지, 두 기기에서 같은 진도를 수정할 때 충돌 안내가 나오는지 확인합니다.
- AI 사용량 제한과 제공자 비용 한도를 설정합니다. 기본 제한은 IP 및 사용자별 하루 10회, 전체 하루 100회와 동시 2회입니다. 실패 시도도 횟수에 포함합니다. 최초 시도부터 24시간 단위입니다.
- 긴 PDF 요청은 최대 120초입니다. 제공자 호출은 자동 재시도하지 않으며, 연결 종료 시 취소합니다. 원본 업로드는 파일이나 DB로 저장하지 않습니다.
- 앱 내 삭제 후 계정, 세션, 진도와 관련 신고 및 차단 레코드가 제거되는지 확인합니다. 계정 삭제는 비밀번호 재입력을 요구합니다.

## 백업과 복구

실행 중 DB는 SQLite backup API로 일관성 있게 복사합니다. 실행 중인 `.sqlite` 파일만 `cp`하는 방식은 WAL 내용을 누락할 수 있습니다.

```sh
docker compose exec -T api npm run backup
```

운영자는 위 작업을 매일 예약하고 실패를 모니터링해야 합니다. 스크립트는 30일이 지난 로컬 백업을 삭제합니다. EC2 한 대와 같은 디스크에 있는 백업만으로는 인스턴스/디스크 장애를 복구할 수 없습니다. 별도 암호화 EBS 스냅샷 등 보관 정책을 설정하고 30일 이내 만료를 맞추십시오. 이는 별도 애플리케이션 서버나 관리형 DB를 요구하지 않습니다. 개인정보처리방침의 백업 보관 기간과 실제 보관 정책이 일치해야 합니다.

복구는 운영 승인 후 진행합니다. API를 중지하고 기존 볼륨을 보존한 뒤 검증한 백업을 새 볼륨에 복원합니다. 오래된 DB의 `-wal`이나 `-shm` 파일을 새 백업과 섞지 마십시오. `PRAGMA integrity_check`를 확인하고, 복구 전에 백업 이후 삭제된 계정을 재삭제해야 합니다. 삭제 기록은 별도의 접근 제한 운영 기록으로 관리하며 계정을 되살리지 않습니다. 복구 전 세션 테이블을 비워 이전 토큰이 재활성화되지 않게 하고, API를 다시 시작해 로그인과 진도를 확인합니다. 복구 절차는 먼저 테스트 환경에서 연습하십시오.

## 신고 처리

```sh
docker compose exec -T api npm run moderate -- reports
docker compose exec -T api npm run moderate -- review REPORT_ID
docker compose exec -T api npm run moderate -- ban TARGET_ID
```

보고서는 공개 API로 노출하지 않습니다. 운영자는 매일 신고와 앱 문의를 확인하고 신속히 대응합니다. 차단은 사용자 간 상호 가시성과 응원을 차단합니다. 신고도 즉시 해당 참가자를 차단합니다. 고정 닉네임, 허용된 아바타와 이모지만 서버에서 받으며 사용자 입력 이름이나 악보 제목을 공개하지 않습니다. 익명 사용자는 차단 후 새 세션을 만들 수 있으므로 반복 악용 시 운영자가 네트워크 차단과 서비스 제한을 검토해야 합니다.

## 운영 한계

단일 EC2는 장애 시 전체 온라인 기능이 멈춥니다. 프로세스 재시작 시 연습실 접속은 사라지고 앱이 재연결합니다. SQLite 데이터는 볼륨에 남습니다. 기본 연습은 기기 저장을 사용합니다. 현재 다중 기기 동시 수정은 자동 병합하지 않고 충돌을 알려 사용자가 한쪽을 선택하게 합니다. 장애 알림, 비용 알림, TLS 만료, 디스크 사용량 및 미처리 문의는 실제 운영 환경에서 설정해야 합니다.

## 기능 설정

`ACCOUNTS_ENABLED=1`이면 SMTP 없이 가입과 백업이 가능합니다. `0`은 운영자가 계정 기능을 끄는 선택입니다. AI는 키, 사용자 범위 키의 Workspace ID, 사용 가능한 모델이 필요합니다. `READER_ENABLED=0`으로 별도로 비활성화할 수 있습니다. 앱은 서버 상태에 따라 AI 메뉴를 감춥니다.

앱 문의 처리:

```sh
docker compose exec -T api npm run moderate -- summary
docker compose exec -T api npm run moderate -- tickets
docker compose exec -T api npm run moderate -- ticket TICKET_ID
# 답변 파일은 컨테이너가 읽을 수 있는 제한된 경로에 준비
docker compose exec -T api npm run moderate -- respond TICKET_ID /tmp/reply.txt
```

`ticket` 출력은 비공개 사용자 문의이므로 공개 로그에 남기지 않습니다. 답변은 사용자가 앱의 Help and support에서 새로 고침하면 보입니다. 안전 신고는 24시간 이내 검토하며 summary의 over24Hours를 매일 확인합니다.

80번만 열린 최초 설치에는 `SERVICE_MODE=setup`과 `compose.setup.yaml`을 사용할 수 있습니다. 이 모드는 상태 페이지와 건강 검사만 제공하고 인증, 업로드, 사용자 콘텐츠와 WebSocket을 받지 않습니다. HTTPS 서비스를 준비하면 live 모드로 전환합니다.

## 현재 EC2 설치 경로

- 실행 경로: `/opt/claribuddy/current` (버전별 `releases/` 디렉토리의 심볼릭 링크)
- 환경 파일: `/opt/claribuddy/.env` (서버에서만 수정, 권한 600)
- 백업: `/opt/claribuddy/backups` (권한 700)
- SQLite: Docker 볼륨 `claribuddy_database`
- 시작/중지와 부팅 복구: `claribuddy.service`
- 매일 03:15 UTC 이후 10분 이내 백업: `claribuddy-backup.timer`
- TLS: Caddy의 자동 갱신, 인증서와 계정 키는 전용 Docker 볼륨에 유지

이 설치에서는 아래 명령처럼 IP용 설정을 항상 함께 사용합니다.

```sh
cd /opt/claribuddy/current
sudo docker compose -p claribuddy -f compose.yaml -f compose.ip.yaml ps
sudo systemctl status claribuddy.service
sudo systemctl list-timers claribuddy-backup.timer
sudo systemctl start claribuddy-backup.service
```

AI 키와 Workspace ID는 SSH 접속 후 서버의 환경 파일에 직접 입력합니다. 환경 파일 내용, 인증서 개인키, 세션 및 SSH 개인키를 로그나 채팅으로 출력하지 마십시오. 설정을 바꾼 뒤 적용합니다.

```sh
sudo docker compose -p claribuddy -f compose.yaml -f compose.ip.yaml up -d --force-recreate api
```

현재 IP가 고정 공인 IP인지 AWS 콘솔에서 확인해야 합니다. 자동 공인 IPv4 주소는 중지 후 다시 시작하면 바뀔 수 있습니다. 주소를 바꾸면 서버 설정, 인증서와 앱 빌드의 API 주소도 갱신해야 합니다. Elastic IP를 새로 연결할 때 기존 자동 공인 IP를 그대로 전환할 수는 없으며 비용도 발생하므로 별도로 판단하십시오. 공식 안내: https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/elastic-ip-addresses-eip.html

공인 IP 인증서의 짧은 유효기간과 자동 갱신 근거: https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability

## iOS 심사 대비 DNS 주소

현재 `compose.ip.yaml` 구성은 기존 IP HTTPS 주소와 `https://13-54-221-243.sslip.io`를 함께 제공합니다. `DOMAIN`은 기존 IP를 유지하고 `API_DOMAIN`은 추가 DNS 이름입니다. EC2의 기본 compute.amazonaws.com 이름은 인증기관 정책상 인증서 발급이 거부되어 사용하지 않습니다. sslip.io는 별도 DNS 사업자이므로 향후 소유 도메인을 확보하면 교체하고 기존 배포 앱 주소도 유지해야 합니다. EC2를 중지해 공인 IP가 바뀌면 양쪽 주소가 무효가 될 수 있으므로 현재 주소를 유지해야 합니다. DNS 이름과 TLS 검사 통과는 실제 iPhone의 IPv6 전용망 검증을 대체하지 않습니다.
