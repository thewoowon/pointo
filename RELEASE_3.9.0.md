# 3.9.0 (빌드 1) — 제출 준비

라이브 버전은 **3.8.0**.

이번 버전은 세 가지다. 앞의 둘은 점주 요청에서, 셋째는 실제 장애에서 왔다.

- **손님 이름 붙이기** — TAB GOLF 요청. 번호만으로는 단골을 알아보기 어렵다.
- **대기화면 혜택 문구** — 모든 매장에 같은 슬로건이 떠 있어 매장에는 쓸모가 없었다.
- **조회 오류가 중복 가입으로 이어지던 버그** — KB000001에서 2명의 쿠폰이 안 보이게
  됐다(복구 완료). 매장 기기가 업데이트돼야 막히므로 **이번 제출에서 가장 급하다.**

| 항목 | 값 |
|---|---|
| `package.json` | 3.9.0 |
| iOS `MARKETING_VERSION` | 3.9.0 (Debug/Release 둘 다) |
| iOS `CURRENT_PROJECT_VERSION` | 1 (버전 문자열이 바뀌었으므로 1부터) |
| Android `versionName` / `versionCode` | 3.9.0 / 3 (3.8.0이 2 — Play는 계속 올라가야 한다) |

---

## 들어간 것

### 사용자가 보는 변화

- **손님 이름 붙이기** — 점주가 손님 번호에 이름을 붙이면 적립내역 목록·로그 상세·
  적립 화면·고객 검색에 `김프로님 · 5678`처럼 보인다. 고객 검색은 이름으로도 찾는다
  (숫자만 치면 번호, 글자가 섞이면 이름). 이름은 고객정보 상세(적립 화면)와 적립내역
  상세에서 그 자리에서 고친다. 손님 입력은 그대로 번호다 — 이름은 겹치고 남이 알기
  쉬워서 적립 키가 될 수 없다.
- **대기화면 혜택 문구** — "함께 모으는 즐거움" 자리에 매장 혜택을 띄운다. 비워두면
  적립 규칙으로 자동 생성한다.
  - 스탬프: "스탬프 10개 모으면 / 무료 쿠폰을 드려요" (쿠폰 이름 받침에 맞춰 을/를)
  - 포인트 적립률: "결제 금액의 2.5%를 / 포인트로 돌려드려요"
  - 포인트 직접 입력: "방문할 때마다 / 포인트가 쌓여요"

  매장 설정 → 대기화면 문구에서 두 줄(각 16자)까지 직접 쓸 수 있다. `Pointo`
  워드마크는 유지한다.

### 조용한 수정

- **조회 오류 시 중복 가입** — 키오스크가 번호 조회에 실패하면 이제 "잠시 후 다시
  시도해주세요"만 띄운다. 예전엔 `getUser`가 실패도 "없는 번호"로 돌려줘서 약관
  화면이 떴고, 동의하면 백지 복합 문서가 생겨 기존 쿠폰·레벨이 가려졌다.

### 서버 (배포 완료)

- 규칙: `stores/{code}/customerNames/{phone}` 추가. 그 매장 점주만 읽고 쓴다.
  `users`에 두지 않은 이유는 키오스크 익명 세션에 단건 조회가 열려 있어서다.
  (2026-10-15 배포)
- `onUserDeleted`: 손님 삭제 시 이름도 지운다. 같은 손님의 쌍둥이 문서(레거시↔복합)가
  남아 있으면 로그·이름을 지우지 않는다. (2026-10-16 배포)

---

## 마이그레이션

**없다.** `idleLines`가 없는 매장은 적립 규칙으로 문구를 만들므로, 업데이트한 기기부터
대기화면이 매장 혜택으로 바뀐다. 손님 이름은 새 컬렉션이라 기존 데이터를 건드리지 않는다.
구버전 기기는 이름이 안 보일 뿐 그대로 동작한다.

---

## App Store "이번 버전의 새로운 기능" (한국어)

```
단골 손님, 이제 이름으로 알아보세요

적립내역에서 손님을 누르고 이름을 붙여보세요.
번호 대신 이름으로 보이고, 고객 검색에서도 이름으로 바로 찾을 수 있어요.

• 대기화면에 우리 매장 혜택이 보여요. 매장 설정에서 문구를 직접 바꿀 수도 있어요.
• 인터넷이 불안정할 때 기존 손님이 새 손님으로 가입되던 문제를 고쳤어요.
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

1) Names for customers.

   The owner can attach a name to a customer's phone number, e.g.
   "김프로님". The name is shown next to the number in the earning
   history, the history detail, the earning screen and customer search,
   and customer search also finds customers by name. Names are visible
   only to the store's owner; customers still identify themselves by
   phone number.

   In owner mode, tap an entry in the history list → "이름 붙이기"
   (Add a name) → type a name → "저장" (Save). A new store has no
   customers yet, so please create one first (TO TRY IT, below).

2) Store benefits on the idle screen.

   When the customer screen is left alone, it shows the store's reward,
   generated from the store's own stamp rule, e.g.
     "스탬프 10개 모으면 / 무료 쿠폰을 드려요"
     (Collect 10 stamps / and get a free coupon)
   The owner can write their own two lines in owner mode → gear icon in
   the header → "매장 설정" (Store settings) → "대기화면 문구" (Idle
   screen text) → "저장" (Save). Left empty, the generated text is used.

3) A fix: if the network failed while a returning customer's number was
   being looked up, the app could treat them as a new customer. It now
   asks them to try again.

TO TRY IT (one device is enough)

   a. In "내 매장" (My Stores), tap the store and choose "고객용"
      (Customer). Type 010-0000-0000, tap "확인" (OK) and agree to the
      terms. This creates a customer.
   b. Leave the screen untouched to see the idle screen. It appears after
      5 minutes by default; to see it sooner, first set
      "대기화면 전환 시간 (초)" (Idle screen delay, seconds) to 5 in
      Store settings. Tap anywhere to return.
   c. Tap "나가기" (Exit) at the bottom of the customer screen, then open
      the same store as "관리자용" (Owner). Find the customer with
      customer search ("고객 찾아 적립" on phones, the magnifier icon on
      tablets) and give a stamp. The visit now appears in the history
      list, where a name can be added as in (1).

GETTING IN

  1. Launch → the onboarding guide appears → "완료" (Done) →
     "애플로 계속하기" (Continue with Apple).
  2. The "내 매장" (My Stores) screen will be empty for a new account.
     Tap "새 매장 등록" (Register new store). Any store name and phone
     number will do — the store is created immediately, with no
     approval step.
  3. Tap "바로 시작" (Start now). A screen explaining notifications
     appears — either choice continues. The onboarding guide then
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

1. Firestore 규칙(`customerNames`) 배포 — 운영 규칙과 diff로 확인 후 배포.
2. Functions(`onUserDeleted` 이름 정리·쌍둥이 가드) 배포.
3. 이름 붙이기·대기화면 문구 실기기 확인.
4. 중복 고객 2명 병합 복구 (`scripts/merge-duplicate-users.mjs`, 레거시는 `mergedInto` 표시만).

### 빌드

5. Xcode → Archive → 3.9.0 (1).
6. Android: `./gradlew bundleRelease` → 3.9.0 / versionCode 3.
   **`clean`을 같은 명령에 붙이지 말 것** (3.7.0 문서 참고). 청소가 필요하면
   `./gradlew clean`을 따로 돌린다.

   빌드 뒤 버전 확인:
   ```
   grep -oE 'android:version(Code|Name)="[^"]*"' \
     android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml
   ```

### 출시 후

7. **KB000001 태블릿부터 업데이트.** 중복 가입이 실제로 난 매장이다. 업데이트 전까지는
   같은 일이 다시 생길 수 있으니, 그사이 "쿠폰이 사라졌다" 제보가 오면
   `node scripts/merge-duplicate-users.mjs` dry-run부터 돌린다. **고객 문서를 콘솔에서
   직접 지우지 말 것.**
8. TAB GOLF에 안내: "적립내역에서 손님을 누르면 이름을 붙일 수 있어요. 고객 검색에서
   이름으로도 찾을 수 있어요."

---

## 이번에 하지 않은 것

- **손님이 이름으로 적립(A안).** TAB GOLF가 함께 요청했지만, 이름은 겹치고 남이 알기
  쉬워 남의 스탬프를 쓸 수 있게 된다. 이름 검색으로 대신한다.
- **대기화면 이미지 업로드.** Firebase Storage와 네이티브 의존성이 필요하다. 점주
  요청이 2~3건 쌓이면 다시 본다.
