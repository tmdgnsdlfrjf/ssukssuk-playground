# 쑥쑥 놀이터

3~5살 아이들이 영어·한글·숫자를 따라쓰고, 색칠하고, 세어 보는 놀이 앱입니다.
하나의 코드로 웹앱(PWA)과 안드로이드 앱(APK)을 함께 만듭니다. 회원가입이나 서버가 없고, 진행 기록은 그 기기에만 저장됩니다.

## 놀이

- 영어 A–Z: 따라쓰기, 단어 그림, 색칠
- 한글 자음·쌍자음·모음: 따라쓰기, 색칠
- 숫자 1–20: 따라쓰기, 세기, 풍선 찾기
- 글자와 단어를 소리로 읽어 주고, 잘하면 칭찬 소리와 스티커를 줍니다.

## 개발

```bash
npm install
npm run dev
```

웹 빌드: `npm run build` (먼저 `pyftsubset`으로 글꼴을 줄입니다. fonttools와 brotli가 필요합니다.)

따라쓰기 화살표(획순)는 `tools/stroke_spec.py`에 적고 `python3 tools/build_strokes.py`로 `src/strokes.json`을 다시 만듭니다. (Pillow, numpy, scipy, scikit-image 필요)

`main` 브랜치에 푸시하면 GitHub Actions가 웹앱을 GitHub Pages에 배포합니다.

## 안드로이드 APK

Android SDK와 JDK 21이 필요합니다. `android/local.properties`에 `sdk.dir`를 적고 실행합니다.

```bash
npm run apk
```

릴리스 서명은 `signing/keystore.properties`(저장소에 올리지 않음)가 있을 때만 적용됩니다.
같은 앱으로 업데이트하려면 처음 서명한 키를 계속 써야 합니다.

## 집 전용 빌드 (선택)

가족이 가진 캐릭터 그림을 넣은 APK를 따로 만들 수 있습니다. 그림과 목록은 `private/`에 두며, 이 폴더는 저장소에 올라가지 않습니다.

- `private/characters.json`: `[{ "id": "...", "name": "...", "file": "....webp" }]`
- `private/characters/*.webp`: 배경이 투명한 그림

```bash
npm run apk:home
```

결과물은 `release/ssukssuk-home.apk`입니다. 이 APK에는 그림이 들어 있으니 다른 사람에게 보내지 마세요.
공개 웹사이트와 `npm run apk`에는 캐릭터가 들어가지 않습니다.
