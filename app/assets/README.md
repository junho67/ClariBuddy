# 3D 모델 넣는 곳

`clarinet.glb`는 ClariBuddy가 직접 만든 클라리넷 모델입니다. Blender 스크립트
`scripts/blender/build_clarinet.py`가 모든 형상을 코드로 만들어 내보냅니다.
파일이 없으면 코드로 생성한 절차적 모델을 그대로 쓰므로 앱은 정상 동작합니다.

## 다시 만들기

    Blender -b -P scripts/blender/build_clarinet.py -- export assets/clarinet.glb
    node scripts/build-clarinet-page.mjs

`build-clarinet-page.mjs`를 다시 돌려야 앱에 반영됩니다(웹 개발 서버는 `--clear`로 재시작).

같은 스크립트로 렌더와 비교용 이미지도 만들 수 있습니다:

    Blender -b -P scripts/blender/build_clarinet.py -- render <폴더> [샘플 수] [full,joint,keys,front,hero]
    Blender -b -P scripts/blender/build_clarinet.py -- compare <폴더>

## 모델에 담긴 정보

- 노드마다 extras: 나무 부분은 `wood`, 운지 키는 `key`와 `role`(`touch`/`arm`),
  리드와 패드는 `finish`(`reed`/`pad`).
- 씬 extras: 높이(10.48), 바깥 반지름 `profile`, 키마다 위치 `anchors`
  (`y`, `angle`, `r`, 축 `pivot`, 손가락 옆면으로 누르는 키는 손끝 위치 `reach`),
  관절 높이 `joints`(베이스 클라리넷이 목과 벨을 맞출 때 씀).
- 조립 튜토리얼은 부품을 분해해야 하므로 계속 절차적 모델을 사용합니다.
