/**
 * 매장이 실제로 포인토를 쓰고 있는지 잰다. (읽기 전용)
 *
 * ── 왜 있나 ─────────────────────────────────────────────────────────────
 * stores 수는 "가입만 하고 멈춘 매장"까지 다 세서 부풀려진다. 그래서 두 가지를
 * 로그(=실제 적립/사용) 기준으로 따로 본다.
 *
 *   1. 지금 쓰는 매장 — 최근 7일에 기록이 있는 매장과, 그중 매일 쓰는 곳
 *   2. 새 매장이 어디서 멈추나 — 개설 시기별로 매장을 단계에 나눠 세기
 *
 * 2026-12-01에 처음 잼: 주간 활성 7곳·매일 4곳, 온보딩(3.5.0, 8/24) 전후로
 * "두 대로 적립까지 해 본 매장" 71% → 68%. 다음엔 2027 상반기 끝에 다시 잰다.
 *
 *   node scripts/activation-stats.mjs
 *   node scripts/activation-stats.mjs --cutoff 2027-01-15   # 비교 기준일 바꾸기
 *
 * ── 단계 정의 ───────────────────────────────────────────────────────────
 * 신규 손님 문서는 고객 기기에서 번호를 입력할 때만 생긴다(관리자 고객 검색은
 * 새 번호를 등록하지 않는다). 그래서 새 매장에 로그가 1건이라도 있으면 "고객
 * 기기 입력 → 관리자 적립"을 두 대로 한 번은 끝까지 해 본 것이다.
 *
 *   아무것도 안 함      users 0, logs 0
 *   번호만 입력         users ≥1, logs 0   — 관리자 쪽 적립에서 막힘
 *   셀프 테스트         logs ≥1, 손님 1~2명 — 점주 본인 번호로 찍어 보고 멈춤
 *   실사용              손님 5명 이상
 *
 * 표본이 작다(전 7곳 수준). 한두 곳 차이로 비율이 10%p 넘게 흔들리니 비율만
 * 보지 말고 곳 수를 같이 볼 것.
 */

import { createRequire } from "module";

const require = createRequire(import.meta.url);
const admin = require("../functions/node_modules/firebase-admin");
const serviceAccount = require("../serviceAccountKey.json");

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

const argCutoff = process.argv.indexOf("--cutoff");
// 온보딩이 들어간 3.5.0 빌드일. 다른 변화의 전후를 보려면 --cutoff로 바꾼다.
const CUTOFF = argCutoff > 0 ? process.argv[argCutoff + 1] : "2026-08-24";

// 데모 매장과 1호점(앱 이전부터 있던 매장)은 "새 매장" 통계에서 뺀다.
const EXCLUDED_STORES = new Set(["IADLDJ", "KB000001"]);
// 개발자 본인 계정으로 만든 테스트 매장.
const EXCLUDED_OWNERS = new Set([
  "nscRr5UIvEaHBsU6UDsc6MrN20D3",
  "0120aitl73R3M6KEn5MJSGPxv1C2",
]);

const DAY = 864e5;
const pct = (a, n) => (n ? `${Math.round((a / n) * 100)}%` : "-");

// ── 1. 지금 쓰는 매장 ───────────────────────────────────────────────────
const storeDocs = (await db.collection("stores").get()).docs;
const names = new Map(storeDocs.map((d) => [d.id, d.data().name ?? ""]));

const since = new Date(Date.now() - 7 * DAY);
const recent = await db
  .collection("logs")
  .where("timestamp", ">=", since)
  .select("store_code", "phone_number", "timestamp")
  .get();

const week = new Map();
for (const d of recent.docs) {
  const x = d.data();
  if (x.store_code === "IADLDJ") continue;
  const k = x.store_code ?? "?";
  if (!week.has(k)) week.set(k, { logs: 0, phones: new Set(), days: new Set() });
  const e = week.get(k);
  e.logs++;
  e.phones.add(x.phone_number);
  e.days.add(x.timestamp.toDate().toISOString().slice(0, 10));
}
const weekRows = [...week.entries()].sort((a, b) => b[1].phones.size - a[1].phones.size);
const daily = weekRows.filter(([, e]) => e.days.size >= 6).length;

console.log(`\n최근 7일 (${since.toISOString().slice(0, 10)} ~)  기록 있는 매장 ${weekRows.length}곳 · 매일(6일+) ${daily}곳\n`);
for (const [code, e] of weekRows) {
  console.log(
    `  ${code.padEnd(9)} ${(names.get(code) ?? "").padEnd(16)}` +
      ` 손님 ${String(e.phones.size).padStart(4)}  건 ${String(e.logs).padStart(4)}  사용일 ${e.days.size}`,
  );
}
console.log("  ※ 손님 1~2명·사용일 1~2일은 점주 테스트일 수 있다. 눈으로 볼 것.");

// ── 2. 새 매장이 어디서 멈추나 ──────────────────────────────────────────
const rows = [];
for (const s of storeDocs) {
  const d = s.data();
  if (EXCLUDED_STORES.has(s.id) || EXCLUDED_OWNERS.has(d.ownerId)) continue;
  // ownerId 없는 매장은 계정 로그인 이전(코드 로그인 시절) 것이라 비교에서 뺀다.
  if (!d.ownerId || !d.createdAt) continue;
  const logs = await db
    .collection("logs")
    .where("store_code", "==", s.id)
    .select("phone_number")
    .get();
  const users = (
    await db.collection("users").where("store_code", "==", s.id).count().get()
  ).data().count;
  rows.push({
    created: d.createdAt.slice(0, 10),
    logs: logs.size,
    phones: new Set(logs.docs.map((x) => x.data().phone_number)).size,
    users,
  });
}

const funnel = (label, list) => {
  const n = list.length;
  const none = list.filter((x) => x.users === 0 && x.logs === 0).length;
  const numberOnly = list.filter((x) => x.users > 0 && x.logs === 0).length;
  const tried = list.filter((x) => x.logs > 0).length;
  const selfTest = list.filter((x) => x.logs > 0 && x.phones <= 2).length;
  const real = list.filter((x) => x.phones >= 5).length;
  console.log(
    `  ${label.padEnd(22)} ${String(n).padStart(3)}곳 | 아무것도 안 함 ${none} (${pct(none, n)})` +
      ` | 번호만 ${numberOnly} (${pct(numberOnly, n)}) | 두 대 적립 ${tried} (${pct(tried, n)})` +
      ` | 셀프 테스트 ${selfTest} (${pct(selfTest, n)}) | 실사용 5명+ ${real} (${pct(real, n)})`,
  );
};

const recentCutoff = new Date(Date.now() - 14 * DAY).toISOString().slice(0, 10);
console.log(`\n개설 시기별 (기준일 ${CUTOFF}, 데모·본인·1호점·계정 없는 매장 제외)\n`);
funnel(`전 (~${CUTOFF})`, rows.filter((x) => x.created < CUTOFF));
funnel(`후 (${CUTOFF}~)`, rows.filter((x) => x.created >= CUTOFF));
funnel(`  └ 개설 14일 지난 곳만`, rows.filter((x) => x.created >= CUTOFF && x.created < recentCutoff));
console.log("");
