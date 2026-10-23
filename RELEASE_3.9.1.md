# 3.9.1 (빌드 1) — 제출 준비

라이브 버전은 **3.9.0**.

이번 버전은 하나다. TAB GOLF의 두 번째 요청에서 왔다.

- **적립내역 상세의 손님 요약** — 손님을 누르면 "이분이 얼마나 오신 분인지"가 바로 보인다.

| 항목 | 값 |
|---|---|
| `package.json` | 3.9.1 |
| iOS `MARKETING_VERSION` | 3.9.1 (Debug/Release 둘 다) |
| iOS `CURRENT_PROJECT_VERSION` | 1 (버전 문자열이 바뀌었으므로 1부터) |
| Android `versionName` / `versionCode` | 3.9.1 / 4 (3.9.0이 3 — Play는 계속 올라가야 한다) |

---

## 들어간 것

### 사용자가 보는 변화

- **손님 요약** — 적립내역에서 한 건을 누르면 번호·이름 아래에 세 칸이 뜬다.
  - 스탬프 매장: 보유 쿠폰 · 스탬프 `7 / 10` · 방문 `38회`
  - 포인트 매장: 보유 포인트 · 누적 적립 · 방문
  - 그 아래 "첫 방문 3월 12일 · 마지막 방문 10월 20일" (올해가 아니면 연도를 붙인다)

  보유 현황은 고객 문서를 구독하므로 태블릿에 패널을 띄워 둔 사이 적립이 일어나도
  바로 바뀐다. 방문은 기록이 남은 날짜 수다(하루에 적립하고 써도 1회). 첫 방문은
  가입일과 가장 오래된 로그 중 이른 쪽이다. "고객 전체내역"에도 같은 요약이 뜬다.

### 조용한 변화

- **손님별 로그 상한 50 → 500건.** 방문을 로그로 세기 때문에 단골이 잘리지 않게 했다.
  "고객 전체내역"이 50건에서 끊기던 것도 같이 풀렸다. 쿼리는 그대로라 인덱스 변경은 없다.
- 보유 현황 정규화(쿠폰 키 매핑 + 만료 제외)를 `toStoreUser` 하나로 묶어 적립 화면과
  적립내역 상세가 같이 쓴다. 두 화면의 숫자가 어긋나지 않게 하려는 것이다.

### 서버

**없다.** 규칙·Functions 변경이 없어 배포 순서를 신경 쓸 필요가 없다.

---

## 마이그레이션

**없다.** 기존 필드만 읽는다. 누적 사용량은 일부러 뺐다 — 2026-04-16 이전 로그는
사용 시 스탬프를 직접 깎던 모델이라 지금 로그와 같은 잣대로 더할 수 없다.

---

## App Store "이번 버전의 새로운 기능" (한국어)

```
이 손님, 얼마나 오셨더라?

적립내역에서 손님을 누르면 보유 쿠폰·스탬프(포인트 매장은 보유 포인트와 누적 적립),
방문 횟수, 첫 방문일을 한눈에 볼 수 있어요.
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

A customer summary in the earning history.

   In owner mode, tapping an entry in the history list now shows, under
   the customer's number and name, what they hold (coupons and current
   stamps, or a point balance and total points earned), how many times
   they have visited, and their first and last visit dates.

TO TRY IT (one device is enough)

   a. In "내 매장" (My Stores), tap the store and choose "고객용"
      (Customer). Type 010-0000-0000, tap "확인" (OK) and agree to the
      terms. This creates a customer.
   b. Tap "나가기" (Exit) at the bottom of the customer screen, then open
      the same store as "관리자용" (Owner). Find the customer with
      customer search ("고객 찾아 적립" on phones, the magnifier icon on
      tablets) and give a stamp.
   c. Tap the new entry in the history list. The summary appears below
      the phone number.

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

### 빌드 전

1. 손님 요약 실기기 확인 — 스탬프 매장 하나, 포인트 매장 하나. 태블릿(우측 패널)과
   폰(전체 화면) 둘 다. 큰 포인트(예: 340,000원)가 칸에서 잘리지 않는지.

### 빌드

2. Xcode → Archive → 3.9.1 (1).
3. Android: `./gradlew bundleRelease` → 3.9.1 / versionCode 4.
   **`clean`을 같은 명령에 붙이지 말 것** (3.7.0 문서 참고). 청소가 필요하면
   `./gradlew clean`을 따로 돌린다.

   빌드 뒤 버전 확인:
   ```
   grep -oE 'android:version(Code|Name)="[^"]*"' \
     android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml
   ```

### 출시 후

4. **KB000001 태블릿이 3.9.0 이상인지 확인.** 3.9.0의 중복 가입 수정이 이 기기에
   들어가야 막힌다. 아직이면 이번에 같이 올린다.
5. TAB GOLF에 안내: "적립내역에서 손님을 누르면 보유 현황과 방문 횟수가 보여요."
