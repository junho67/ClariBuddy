현재 영어 제출 자료와 진행 상황은 [Apple 출시 문서](apple-app-store-release.md)와 `app/store/apple-app-store/en-US/`를 사용합니다. 아래 한국어 문구는 참고용 초안입니다.

# App Store Connect 입력 초안

실제 계정 소유자가 제출 전 언어, 상표, 연령 등급과 대상 국가를 확정합니다. 기능을 검증하지 않은 AI나 정확도 수치를 광고하지 않습니다.

- 이름: ClariBuddy
- 부제: 클라리넷 연습을 함께
- 카테고리: Music 또는 Education 중 실제 주 목적에 맞게 선택
- 지원 URL: https://13.54.221.243/support/ko
- 개인정보처리방침 URL: https://13.54.221.243/privacy/ko
- 이용약관 URL: https://13.54.221.243/terms/ko
- 공개 운영자: 최찬석
- 공개 문의: rchoi2029@gmail.com, 앱의 Help and support
- 저작권: 실제 권리 보유자와 연도를 확인 후 입력. 운영자명만으로 자산 권리를 추정하지 않음
- EULA: Apple 표준 EULA 사용. 별도 유료 구독 없음
- 키워드 초안: 클라리넷,연습,튜너,메트로놈,악보,음정,운지

## 설명 초안

ClariBuddy로 클라리넷 연습을 시작해 보세요. 단계별 연습, 음정 확인, 메트로놈과 악보를 한 앱에서 사용할 수 있습니다.

- 음정과 리듬을 연습하고 진도를 기록하세요.
- MusicXML과 MIDI 악보를 가져오세요.
- 카메라 손가락 보조 기능으로 운지를 살펴보세요.
- 계정 없이 기본 연습을 시작하고, 원하면 계정으로 진도를 백업하세요.
- 선택적으로 연습실에 참여하고 다른 참가자의 연습 활동을 확인하세요.

마이크와 손 영상은 기기에서 처리합니다. 인식 결과는 연습 보조용이며 부정확할 수 있습니다. 계정, 백업과 연습실에는 인터넷 연결이 필요합니다. 현금 결제와 구독은 없습니다.

AI 사진/PDF 전사는 실제 운영 검증 후 설명에 추가합니다. 제공 시에도 매 전송마다 외부 AI 처리 동의를 받습니다.

## 심사 메모 초안

기본 연습은 가입 없이 사용할 수 있습니다. 첫 실행의 안내를 지나 악기와 목표를 선택하면 시작할 수 있습니다. Stats → Settings에서 계정, 백업 및 삭제, Help and support, 개인정보처리방침과 약관을 확인할 수 있습니다.

자체 ID와 비밀번호로 가입하며 이메일 확인이나 SMTP는 사용하지 않습니다. 복구 키는 한 번 표시되고 분실 시 재발급할 수 있습니다. 계정 삭제는 Account, backups and deletion에서 비밀번호 확인 후 수행합니다. 실제 검증한 심사용 ID와 비밀번호는 App Store Connect의 비공개 테스트 계정 필드에 별도 입력합니다.

마이크는 사용자가 음정 연습을 시작할 때, 카메라는 손가락 보조 기능을 시작할 때만 요청합니다. 오디오와 영상은 분석용으로 업로드하지 않습니다. 연습실은 사용자가 참여해야 공유가 시작되고 나가면 중단됩니다. 사용자 임의 채팅은 없으며 신고와 차단을 제공합니다.

1:1 레슨(Plan 탭 또는 Settings → 1:1 lesson): 학생이 시간을 골라 신청하면 선생님(운영자)이 확정합니다. 앱 안에서는 결제하지 않습니다. 확정된 레슨에만 레슨비와 선생님 계좌가 표시되고 학생은 계좌이체로 선생님에게 직접 지불합니다. 실시간 1:1 개인 서비스이므로 App Review Guideline 3.1.3(d)에 따라 인앱결제를 사용하지 않습니다. 디지털 콘텐츠나 구독 판매는 이 버전에 없습니다.

심사 메모(영문, ASC에 붙여넣기): "1:1 lessons are live, real-time sessions between a learner and a human clarinet teacher (video call or in person). The app only sends the lesson request. No payment happens in the app; after the teacher confirms, the app shows the fee and the teacher's bank account for a direct bank transfer, as permitted for person-to-person services under Guideline 3.1.3(d). The app sells no digital content or subscriptions."

AI는 서버 제공 상태에 따라 표시됩니다. 켜져 있는 빌드에는 외부 AI 전송 동의 위치와 실제 검증 방법을 추가합니다. 문의 기능은 앱에서 전송하고 앱에서 답변을 확인합니다.

## 제출 전 값과 설문

실제 bundle ID, Apple 팀, ASC 앱, EAS project, 저작권, 실제 기기 스크린샷, 빌드 번호를 등록합니다. 정확히 현재 빌드에서 가능한 기능만 스크린샷과 설명에 포함합니다. 미성년자 대상 여부, 사용자 상호작용, 외부 콘텐츠/사용자 콘텐츠, 개인정보 관련 최신 연령 등급 문항은 이 구현과 운영 범위에 맞춰 직접 답변합니다. 임의로 최저 연령을 확정하지 않습니다.

암호화는 HTTPS와 OS 보안 저장소를 사용합니다. 수출 규정과 비면제 암호화 해당 여부는 실제 네이티브 바이너리의 SDK 구성과 배포 국가를 확인해 답변합니다. 앱 구성의 usesNonExemptEncryption 값만으로 법적 확인을 대신하지 않습니다.
