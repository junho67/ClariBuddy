# ClariBuddy EC2 배포 기록

2026-10-23 배포. 서버 구성과 현재 활성 기능은 이 기록 및 `/api/config`를 함께 확인합니다.

| 항목 | 값 |
| --- | --- |
| 서비스 주소 | https://13.54.221.243 |
| 상태 검사 | https://13.54.221.243/health |
| 개인정보처리방침 | https://13.54.221.243/privacy |
| 지원 페이지 | https://13.54.221.243/support |
| SSH 호스트 | ec2-13-54-221-243.ap-southeast-2.compute.amazonaws.com |
| SSH 사용자 | ubuntu |
| 서버 OS | Ubuntu 26.04.1 LTS, x86_64 |
| 실행 구성 | Node 24.22.1, Caddy 2.11.7, SQLite, Docker Compose |
| 운영자 | 최찬석 |
| 공개 지원 이메일 | rchoi2029@gmail.com |

## 현재 활성 기능

- 공인 인증서 HTTPS, HTTP에서 HTTPS로 전환
- 게스트 인증과 WSS 연습실
- 서버의 SQLite 영속 저장소와 접근 권한 검사
- 공개 개인정보처리방침, 이용약관 및 지원 페이지
- 손 추적 런타임, WASM 및 모델 파일. 모델 SHA-256은 빌드 시 검증하며 스트리밍과 gzip/zstd 압축을 적용
- 컨테이너 재시작 정책과 부팅 시 실행하는 systemd 서비스
- 일일 SQLite 백업과 30일 로컬 보관 정책

2026-10-23 추가 배포 `release-20261023-smtp-free`에서 SMTP 의존성을 제거했습니다. `ACCOUNTS_ENABLED=1`이며 ID/비밀번호/일회용 복구 키, 선택적 진도 백업, 백업 중지와 삭제, 계정 내보내기와 탈퇴, 앱 내부 문의가 활성화되어 있습니다. 게스트 연습도 가능합니다.

2026-11-04 `release-20261104-play`를 배포했습니다. 공개 계정 삭제 페이지 `/delete-account`와 `/delete-account/ko`를 추가했고, 실패 시 임시 세션 폐기까지 포함한 서버 통합 테스트 14개를 EC2에서 통과했습니다. 실제 HTTPS에서 페이지의 삭제 스크립트를 실행해 임시 검사 계정과 백업의 삭제, 이전 세션 무효화를 확인했습니다. 브라우저 제어 호스트를 사용할 수 없어 화면의 시각 검증은 수행하지 못했습니다.

같은 날 새 Anthropic 키와 Workspace ID를 비공개 환경 파일에 반영했습니다. 처음에는 API 크레딧 부족이었지만 작업 중 충전이 반영되어 실제 전사에 성공했습니다. `claude-opus-5-5`가 직접 만든 4/4 악보를 `E4q F4q G4q A4q`로 인식했습니다. `READER_ENABLED=1`을 적용한 뒤 공개 HTTPS `/api/read`에서도 동의 버전과 게스트 인증을 포함한 동일 결과를 확인했습니다. `readerEnabled=true`이며 사진/PDF 인식 메뉴를 사용할 수 있습니다. 키는 앱에 포함하지 않습니다. 이 짧은 원본 악보 검사는 복잡한 실제 악보의 정확도나 모든 PDF를 검증한 결과가 아닙니다.

## TLS

Let’s Encrypt의 공인 IP 인증서를 발급받았습니다. 공인 IP용 `shortlived` 프로필을 명시적으로 사용하며, SNI를 생략하는 IP 주소 클라이언트를 위해 `default_sni`를 지정했습니다. Caddy가 인증서와 ACME 계정 상태를 전용 볼륨에 보관하고 자동 갱신합니다.

최초 확인한 인증서의 발급자 조직은 Let’s Encrypt, 중간 발급자 CN은 YE1, SAN은 `IP Address:13.54.221.243`입니다. 최초 인증서는 2026-10-30 03:18:37 UTC까지 유효합니다. 자동 갱신 후에는 이 날짜와 인증서가 달라집니다. 로컬 CA나 인증서 검증 예외를 사용하지 않았습니다.

공식 발급 정책: https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability

## 검증

- EC2에서 Docker 이미지 빌드 후 Node 24 환경의 서버 통합 테스트 14개 통과
- 외부 네트워크에서 TLS 인증서 체인과 IP 일치 검증, `/health` 및 기능 설정 확인
- 개인정보처리방침, 이용약관 및 지원 페이지 응답 확인
- 외부 WSS에서 게스트 인증, 서버가 정한 신원, 로그아웃 후 세션 무효화와 연결 종료 확인
- 비인증 진도 요청 거부 확인. 실제 HTTPS에서 임시 검사 계정으로 가입, 백업, 내보내기, 동의 철회, 복구, 로그인, 탈퇴와 세션 폐기를 확인하고 검사 계정 삭제 완료
- 외부에서 손 추적 모델 전체 다운로드와 SHA-256 일치, JavaScript/WASM 제공 및 gzip 응답 확인. 압축 전 외부 단일 다운로드는 약 100KB/s로 측정되어 초기 다운로드가 오래 걸릴 수 있음. 서버 내부에서는 7.8MB 모델 전송을 약 0.09초에 확인
- 첫 백업 실행 및 `claribuddy-backup.timer` 활성화 확인
- 컨테이너 재생성 후 기존 SQLite와 TLS 볼륨 유지. EC2 인스턴스 자체를 재부팅하지는 않음

전체 모델을 다시 내려받아 체크섬까지 검사하려면 다음을 실행합니다. 기본 스모크 검사는 모델 스트림의 첫 데이터를 확인하며, 전체 다운로드는 네트워크 상태에 따라 오래 걸릴 수 있습니다. 테스트가 생성한 게스트 세션은 종료 후 무효화하며 토큰을 출력하거나 파일에 저장하지 않습니다.

```sh
node server/scripts/smoke.mjs https://13.54.221.243
SMOKE_FULL_MODEL=1 node server/scripts/smoke.mjs https://13.54.221.243
```

## 운영 명령

```sh
ssh -i ClariBuddy.pem ubuntu@ec2-13-54-221-243.ap-southeast-2.compute.amazonaws.com
cd /opt/claribuddy/current
sudo docker compose -p claribuddy -f compose.yaml -f compose.ip.yaml ps
sudo systemctl status claribuddy.service
sudo systemctl list-timers claribuddy-backup.timer
sudo systemctl start claribuddy-backup.service
```

애플리케이션은 `/opt/claribuddy/current`, 환경 설정은 `/opt/claribuddy/.env`, 백업은 `/opt/claribuddy/backups`입니다. 키와 환경 파일 내용을 채팅 또는 로그에 출력하지 마십시오. SSH 키는 로컬 소유자만 읽도록 권한 400으로 설정했고 Git 제외 규칙을 확인했습니다.

## 다음 활성화에 필요한 값

1. AI는 충전 반영 후 활성화 및 실제 API 전사 검증을 완료했습니다. 제공자 비용 한도와 사용량을 계속 관찰하고 여러 실제 악보와 PDF를 검사합니다. 키와 Workspace ID는 다시 전달할 필요가 없습니다.
2. 운영자가 앱 문의와 신고를 매일 확인하고 답변해야 합니다. SMTP는 사용하지 않습니다. `server/README.md`의 moderate 명령을 사용합니다.
3. App Store 출시 전 고정 주소 운영 방식을 결정합니다. 현재 IP가 Elastic IP인지 AWS 계정에서 확인하지 못했습니다. 자동 공인 IP가 바뀌면 서버 주소와 인증서, 앱 설정도 변경해야 합니다. Elastic IP 신규 연결은 기존 자동 IP를 유지하는 전환이 아니며 별도 비용이 있어 임의로 수행하지 않았습니다.
4. 다른 디스크 장애에 대비하는 외부 백업/스냅샷과 장애 알림은 별도 설정이 필요합니다. 현재 자동 백업은 같은 EC2 디스크에 저장합니다.

앱 로컬 공개 환경 설정은 위 HTTPS 주소와 지원 이메일로 갱신했습니다. EAS production 환경에도 같은 공개 값을 등록해야 하며, 서명된 앱 빌드와 스토어 제출은 이번 서버 배포에 포함하지 않았습니다.

## 개인정보처리방침 제출 페이지 보완 (2026-11-04)

`release-20261104-privacy`를 배포했습니다. Google Play 제출 URL은 https://13.54.221.243/privacy/ko 입니다. Android 패키지명, HTTPS와 해시/보안 저장소 처리, 기기 권한과 보호자 문의 설명을 보완하고 표준 HTML 문서로 공개합니다. 로그인이나 다운로드 없이 표시됩니다. 앱의 기존 동의 버전은 유지하며 신규 수집 목적이나 데이터 항목을 추가하지 않습니다. 서버 통합 테스트 14개와 배포 후 HTTPS/WSS 검사를 통과했습니다.
