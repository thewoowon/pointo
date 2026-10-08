# 3.8.0 (빌드 1) — 제출 준비

라이브 버전은 **3.7.0**.

이번 버전의 중심은 **적립 요청 알림**이다. 카운터 태블릿은 고객 모드로 두고
점주는 폰만 들고 있는 매장에서, 손님이 번호를 넣어도 관리자 화면을 보고 있지
않으면 알 길이 없었다. 이제 점주 폰으로 푸시가 가고, 누르면 적립 화면이 열린다.

| 항목 | 값 |
|---|---|
| `package.json` | 3.8.0 |
| iOS `MARKETING_VERSION` | 3.8.0 (Debug/Release 둘 다) |
| iOS `CURRENT_PROJECT_VERSION` | 1 (버전 문자열이 바뀌었으므로 1부터) |
| Android `versionName` / `versionCode` | 3.8.0 / 2 (3.7.0이 1 — Play는 계속 올라가야 한다) |

---

## 들어간 것

### 사용자가 보는 변화

- **적립 요청 알림** — 손님이 키오스크에 번호를 넣으면 점주 폰으로
  "010-****-1234 고객이 적립을 요청했어요." 알림. 누르면 그 매장 관리자 화면 →
  적립 시트. 어느 기기든 그 매장 관리자 화면이 켜져 있으면 보내지 않는다
  (서버가 5초 기다려 `admin_seen_at`을 본다).
- **알림 권한 안내 화면** — 매장 등록 직후, 그리고 기존 점주는 내 매장에 처음
  들어올 때 한 번. 권한 팝업은 여기서 '알림 받기'를 눌렀을 때만 뜬다.
- **고객 전용 고정 시 안내** — "손님 요청은 폰으로 받아보세요" 카드를 한 번.
  고정한 기기는 푸시 등록이 풀린다(손님 앞에 점주 알림이 뜨지 않게).
- **매장 설정 → 알림** — 적립 요청 알림 받기/받지 않기. 기본은 받기.

### 조용한 수정

- **적립 모달 닫기 버튼이 노치 밑으로 들어가던 문제** — 라테라스(iPhone 18 Pro,
  iOS 27.0) 제보. Modal 안 SafeAreaView가 인셋을 0으로 재던 것. 개인정보
  처리방침 모달도 같이.

### 서버

- `onGiveRequested` 신규, `purgeDeletedOwners`가 하위 `pushTokens`까지 삭제.
- 규칙: `owners/{uid}/pushTokens/{token}` 추가 (본인만 쓰기·삭제, 읽기 금지).
- **둘 다 이미 배포 완료** (2026-10-08). 실기기 왕복 테스트도 끝났다.

---

## 마이그레이션

**없다.** `giveRequestPush` 기본값이 `true`라 키가 없는 매장도 켜진 상태로 본다.
푸시는 알림을 허용한 3.8.0 기기에만 가므로, 업데이트 전 기기에는 아무 변화가 없다.

---

## App Store "이번 버전의 새로운 기능" (한국어)

```
앱을 보고 있지 않을 때도, 손님 요청을 알려드려요

카운터 태블릿은 손님용으로 두고, 사장님은 폰만 들고 계세요.
손님이 번호를 입력하면 폰으로 바로 알려드리고,
알림을 누르면 적립 화면이 열려요.

• 관리자 화면을 보고 계실 땐 알림을 보내지 않아요.
• 매장 설정 > 알림에서 언제든 끌 수 있어요.
• 적립 화면의 닫기 버튼이 화면 위쪽에 가려지던 문제를 고쳤어요.
```

---

## App Review Notes (English — App Store Connect에 그대로 붙여넣기)

```
Pointo is a loyalty app for small shops in Korea. It replaces the paper
stamp cards a shop hands out to its customers. A shop can run either
stamps (one per visit) or points (a balance), and chooses which.

A shop typically uses two devices: a tablet at the counter that faces
customers ("customer mode", where they type their phone number) and the
owner's device ("owner mode", where stamps or points are given).

NEW IN THIS VERSION

1) Earn-request notifications for the owner.

   When a customer types their number on the counter device, the owner's
   phone receives a push notification:
     "010-****-1234 고객이 적립을 요청했어요."
     (Customer 010-****-1234 has requested to earn.)
   Tapping it opens that store in owner mode with the earning screen
   already showing. The customer's number is masked in the notification.

   Notifications are entirely optional. The app works the same without
   them, and no notification is sent while an owner screen for that
   store is open, because the earning screen appears there by itself.

2) We explain notifications before asking for permission.

   The system permission prompt is never shown on its own. A screen first
   explains what the notifications are for, with two equal choices:
   "알림 받기" (Turn on notifications), which then shows the system
   prompt, and "알림 받지 않기" (No thanks), which simply continues.
   Declining has no effect on any other feature. This screen appears once,
   right after a store is registered (step 3 of GETTING IN below).

3) A notification setting per store.

   Owner mode → gear icon in the header → "매장 설정" (Store settings) →
   "알림" (Notifications) → "받기" (On) / "받지 않기" (Off) → "저장" (Save).

4) A layout fix: the close button of the earning screen could sit under
   the status bar on some iPhones.

TO SEE A NOTIFICATION (needs two devices)

   a. Device A: sign in, open the store, choose "관리자용" (Owner), and
      accept notifications if you have not already. Then send the app to
      the background or lock the screen.
   b. Device B: sign in with the same account, open the same store and
      choose "고객용" (Customer). Type any number, e.g. 010-0000-0000,
      and tap "확인" (OK).
   c. Device A receives the notification within about 5 seconds.

   If only one device is available, the rest of the app can be reviewed
   fully in owner mode; the notification is the only part that needs a
   second device.

   Data stored for this feature: a push token per device, the platform
   (iOS/Android) and the app version. The token is removed when the owner
   signs out. Nothing is sent to customers, and no marketing notifications
   are sent.

GETTING IN

  1. Launch → the onboarding guide appears → "완료" (Done) →
     "애플로 계속하기" (Continue with Apple).
  2. The "내 매장" (My Stores) screen will be empty for a new account.
     Tap "새 매장 등록" (Register new store). Any store name and phone
     number will do — the store is created immediately, with no
     approval step.
  3. Tap "바로 시작" (Start now). The notification screen described in
     (2) appears — either choice continues. The onboarding guide then
     appears once more → "완료" (Done). You will land on "내 매장"
     (My Stores).
  4. Tap the store, then choose "관리자용" (Owner).

Owner mode covers every feature of the app. Wherever a customer phone
number is asked for, any fictitious number works (e.g. 010-0000-0000).

LOCKING A DEVICE TO CUSTOMER MODE SETS A PIN

In the same menu, "이 기기를 고객 전용으로 고정" (Lock this device to
customer use) keeps the device on the customer screen and asks you to set
a 4-digit PIN first. That PIN is required to leave customer mode, and
there is no master PIN — please note it down. A one-time card then
suggests receiving requests on the owner's phone; tap "확인" (OK).
Plain "고객용" (Customer) does not lock the device or ask for a PIN.

ACCOUNT DELETION

"내 매장" (My Stores) → settings icon in the header → "회원 탈퇴"
(Delete account). The account is deactivated at once and permanently
deleted after a 30-day grace period.
```

---

## 제출 전 체크리스트

### 이미 끝난 것

1. Firestore 규칙(`pushTokens`) 배포 — 운영 규칙과 diff로 확인 후 배포.
2. Functions(`onGiveRequested`, `purgeDeletedOwners`) 배포.
3. Firebase 콘솔 APNs 인증 키(.p8) 업로드.
4. 실기기 왕복 테스트.

### 빌드

5. Xcode → Signing & Capabilities에 **Push Notifications**, **Background
   Modes → Remote notifications**가 보이는지 확인 → Archive → 3.8.0 (1).
   entitlements 파일의 `aps-environment`는 `development`지만, 배포용으로
   내보낼 때 Xcode가 `production`으로 바꿔 서명한다.
6. Android: `./gradlew bundleRelease` → 3.8.0 / versionCode 2.
   **`clean`을 같은 명령에 붙이지 말 것** (3.7.0 문서 참고). 청소가 필요하면
   `./gradlew clean`을 따로 돌린다.

   빌드 뒤 버전 확인:
   ```
   grep -oE 'android:version(Code|Name)="[^"]*"' \
     android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml
   ```

### 출시 후

7. 기존 점주가 업데이트하면 내 매장에서 알림 안내가 한 번 뜬다. 며칠 뒤
   `node scripts/send-push.mjs --all --title t --body b` (dry-run)으로 등록된
   기기 수를 보면 허용률을 가늠할 수 있다. `--apply`는 붙이지 말 것.

---

## 이번에 하지 않은 것

- **안드로이드 전용 알림 아이콘 없음.** 앱 아이콘을 그대로 쓴다. 기기에 따라
  흰 사각형으로 보일 수 있다.
- **알림 외 푸시 콘텐츠 없음.** 첫 적립 유도·하루 마감 리포트는 후보로만 남긴다.
- **웹 QR 적립 경로는 미검증.** 웹도 세션을 `{phone, onboarding}`으로 바꾸면
  같은 알림이 간다.
