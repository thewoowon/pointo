/**
 * 점주 기기로 푸시를 보낸다. (공지·안내용 운영 창구)
 *
 * ── 배경 ────────────────────────────────────────────────────────────────
 * 앱은 점주가 로그인하면 기기 토큰을 owners/{uid}/pushTokens/{token}에 등록하고,
 * 로그아웃하면 지운다(src/services/push.ts). 발송은 서버만 할 수 있어서
 * (토큰 조회가 규칙에서 막혀 있다) 이 스크립트가 Admin SDK로 보낸다.
 *
 * 보내다 "더 이상 없는 토큰"으로 판정되면(앱 삭제·토큰 갱신) 그 문서를 지운다.
 *
 * ── 실행 ────────────────────────────────────────────────────────────────
 *   # 나한테 먼저 테스트
 *   node scripts/send-push.mjs --email me@x.com --title "제목" --body "본문" --apply
 *   # 특정 계정
 *   node scripts/send-push.mjs --uid <uid> --title "제목" --body "본문" --apply
 *   # 전체 점주 공지 (탈퇴 유예 중인 계정은 뺀다)
 *   node scripts/send-push.mjs --all --title "제목" --body "본문" --apply
 *
 * --apply 없이 돌리면 보내지 않고 대상 기기 수만 출력한다(dry-run).
 */

import { createRequire } from "module";

const require = createRequire(import.meta.url);
const admin = require("../functions/node_modules/firebase-admin");
const serviceAccount = require("../serviceAccountKey.json");

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

// ─── 인자 파싱 ────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const arg = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? null : argv[i + 1];
};
const APPLY = argv.includes("--apply");
const ALL = argv.includes("--all");
const uidArg = arg("uid");
const emailArg = arg("email");
const title = arg("title");
const body = arg("body");

if ((!ALL && !uidArg && !emailArg) || !title || !body) {
  console.error(
    "사용법: node scripts/send-push.mjs (--uid <uid> | --email <이메일> | --all) " +
      '--title "제목" --body "본문" [--apply]',
  );
  process.exit(1);
}

// ─── 대상 토큰 모으기 ──────────────────────────────────────────────────────

/** @returns {Promise<FirebaseFirestore.QueryDocumentSnapshot[]>} 토큰 문서들 */
async function collectTokenDocs() {
  if (ALL) {
    const [tokens, pending] = await Promise.all([
      db.collectionGroup("pushTokens").get(),
      db.collection("owners").where("accountStatus", "==", "pending_deletion").get(),
    ]);
    const excluded = new Set(pending.docs.map((d) => d.id));
    return tokens.docs.filter((d) => !excluded.has(d.ref.parent.parent.id));
  }

  let uid = uidArg;
  if (!uid) {
    const found = await db.collection("owners").where("email", "==", emailArg).get();
    // Firebase uid로 이전된 레거시(제공자 id) 문서는 빈 껍데기라 뺀다
    const matches = found.docs.filter((d) => !d.get("migratedTo"));
    if (matches.length === 0) {
      console.error(`owners에서 ${emailArg} 계정을 찾지 못했습니다.`);
      process.exit(1);
    }
    if (matches.length > 1) {
      console.error(`${emailArg} 계정이 ${matches.length}개입니다. --uid로 지정하세요:`);
      matches.forEach((d) => console.error(`  - ${d.id}`));
      process.exit(1);
    }
    uid = matches[0].id;
  }
  return (await db.collection(`owners/${uid}/pushTokens`).get()).docs;
}

const docs = await collectTokenDocs();
const owners = new Set(docs.map((d) => d.ref.parent.parent.id));
const byPlatform = docs.reduce((acc, d) => {
  const p = d.get("platform") ?? "?";
  acc[p] = (acc[p] ?? 0) + 1;
  return acc;
}, {});

console.log(`제목: ${title}`);
console.log(`본문: ${body}`);
console.log(
  `대상: 점주 ${owners.size}명 · 기기 ${docs.length}대 ${JSON.stringify(byPlatform)}`,
);

if (docs.length === 0) {
  console.log("보낼 기기가 없습니다. (푸시가 들어간 버전의 앱에서 로그인해야 토큰이 생깁니다)");
  process.exit(0);
}
if (!APPLY) {
  console.log("\n(dry-run) 실제로 보내려면 --apply 를 붙이세요.");
  process.exit(0);
}

// ─── 발송 ─────────────────────────────────────────────────────────────────

/** 이 코드로 실패한 토큰은 다시 살아나지 않으므로 지운다 */
const DEAD = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

let sent = 0;
let removed = 0;
const otherErrors = [];

// sendEachForMulticast는 한 번에 500개까지
for (let i = 0; i < docs.length; i += 500) {
  const chunk = docs.slice(i, i + 500);
  const res = await admin.messaging().sendEachForMulticast({
    tokens: chunk.map((d) => d.id),
    notification: { title, body },
    apns: { payload: { aps: { sound: "default" } } },
  });
  sent += res.successCount;
  await Promise.all(
    res.responses.map(async (r, j) => {
      if (r.success) return;
      if (DEAD.has(r.error?.code)) {
        await chunk[j].ref.delete();
        removed += 1;
      } else {
        otherErrors.push(`${chunk[j].ref.parent.parent.id}: ${r.error?.code}`);
      }
    }),
  );
}

console.log(`\n성공 ${sent} · 죽은 토큰 정리 ${removed} · 기타 실패 ${otherErrors.length}`);
otherErrors.forEach((e) => console.log(`  - ${e}`));
