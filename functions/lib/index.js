"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.onGiveRequested = exports.purgeDeletedStores = exports.purgeDeletedOwners = exports.registerAppleToken = exports.onUserDeleted = exports.onOpinionCreated = exports.nudgeStalledOwners = exports.onOwnerCreated = exports.onStoreCreated = void 0;
const firestore_1 = require("firebase-functions/v2/firestore");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
const firestore_2 = require("firebase-admin/firestore");
const messaging_1 = require("firebase-admin/messaging");
const nodemailer = __importStar(require("nodemailer"));
const apple_signin_auth_1 = __importDefault(require("apple-signin-auth"));
const params_1 = require("firebase-functions/params");
(0, app_1.initializeApp)();
const REGION = "asia-northeast3";
/** 탈퇴 유예 기간(일). 이 기간이 지나면 스케줄러가 실삭제한다. */
const GRACE_DAYS = 30;
/** 내부 알림 수신자. 여기에 주소를 추가하면 모든 관리 알림이 함께 나간다. */
const NOTIFY_EMAILS = ["thewoowon@gmail.com", "yebbi58@gmail.com"];
const gmailEmail = (0, params_1.defineString)("GMAIL_EMAIL");
const gmailPassword = (0, params_1.defineString)("GMAIL_PASSWORD");
// ─── Sign in with Apple 자격증명 (계정 삭제 시 토큰 revoke용) ──────────────
// 네이티브 앱은 client_id = 앱 번들 식별자.
const APPLE_CLIENT_ID = (0, params_1.defineString)("APPLE_CLIENT_ID");
const APPLE_TEAM_ID = (0, params_1.defineSecret)("APPLE_TEAM_ID");
const APPLE_KEY_ID = (0, params_1.defineSecret)("APPLE_KEY_ID");
const APPLE_PRIVATE_KEY = (0, params_1.defineSecret)("APPLE_PRIVATE_KEY");
/** .p8 키로 서명한 Apple client_secret(JWT) 생성. */
function appleClientSecret() {
    // Secret Manager에 저장 과정에서 개행이 escape(\n)될 수 있어 실제 개행으로 복원.
    const privateKey = APPLE_PRIVATE_KEY.value().replace(/\\n/g, "\n");
    return apple_signin_auth_1.default.getClientSecret({
        clientID: APPLE_CLIENT_ID.value(),
        teamID: APPLE_TEAM_ID.value(),
        privateKey,
        keyIdentifier: APPLE_KEY_ID.value(),
    });
}
function getTransporter() {
    return nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: gmailEmail.value(),
            pass: gmailPassword.value(),
        },
    });
}
/**
 * 내부 알림 메일 발송. 실패해도 트리거를 실패시키지 않는다(알림은 부가 기능).
 *
 * 발신 주소는 반드시 인증 계정과 같아야 한다. Gmail SMTP는 별칭으로 등록되지
 * 않은 from을 인증 계정 주소로 조용히 바꿔 쓰기 때문에, 상수로 박아두면
 * 계정을 옮겼을 때 실제 발신자와 어긋난다.
 */
async function sendNotice(subject, html, tag, replyTo) {
    try {
        const transporter = getTransporter();
        await transporter.sendMail({
            from: `"포인토 알림" <${gmailEmail.value()}>`,
            to: NOTIFY_EMAILS.join(", "),
            subject,
            html,
            // 의견처럼 사람이 보낸 알림은 받은 메일에서 바로 답장이 되어야 한다.
            // 여기가 비면 답장이 우리 발신 계정으로 되돌아온다.
            ...(replyTo ? { replyTo } : {}),
        });
        firebase_functions_1.logger.info(`Notice email sent: ${tag} → ${NOTIFY_EMAILS.length}명`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`Failed to send notice email (${tag}):`, error);
    }
}
/**
 * 사람이 쓴 자유 텍스트를 메일 HTML에 넣기 전에 무해화한다.
 *
 * 매장 이름처럼 우리가 형식을 아는 값과 달리, 의견 본문에는 `<`나 `&`가 그냥
 * 들어온다. 이스케이프하지 않으면 본문 일부가 태그로 먹혀 사라지고(최악의 경우
 * 메일 레이아웃이 통째로 깨진다), 정작 읽어야 할 내용을 못 읽는다.
 */
function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
/** 알림 메일 공통 레이아웃 */
function noticeHtml(opts) {
    const rows = opts.rows
        .map((r) => `
            <tr>
              <td style="padding: 8px 0; color: #73777B; font-size: 14px;">${r.label}</td>
              <td style="padding: 8px 0; color: ${r.accent ? "#D4845A" : "#191D2B"}; font-weight: 600;${r.accent ? " font-family: monospace;" : ""}">${r.value}</td>
            </tr>`)
        .join("");
    return `
      <div style="font-family: -apple-system, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #D4845A; margin-bottom: 4px;">${opts.title}</h2>
        <p style="color: #73777B; font-size: 14px; margin-top: 0;">${opts.lead}</p>

        <div style="background: #F6F6F8; border-radius: 12px; padding: 20px; margin: 20px 0;">
          <table style="width: 100%; border-collapse: collapse;">${rows}
          </table>
        </div>
${opts.quote ? `
        <div style="border-left: 3px solid #D4845A; padding: 4px 0 4px 16px; margin: 20px 0; color: #191D2B; font-size: 15px; line-height: 1.7; white-space: pre-wrap;">${opts.quote}</div>
` : ""}${opts.footer ? `
        <p style="color: #73777B; font-size: 13px;">${opts.footer}</p>
` : ""}${opts.cta ? `
        <a href="${opts.cta.href}"
           style="display: inline-block; background: #D4845A; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; margin-top: 8px;">
          ${opts.cta.label}
        </a>
` : ""}      </div>
    `;
}
// ─── 점주에게 가는 안내 메일 (환영·3일차) ────────────────────────────────────
/**
 * 점주 본인에게 가는 안내 메일의 공통 틀. 제목 → 한 줄 설명 → 번호 단계 →
 * "답장 주세요" 순서. 번호 단계가 본론이라 틀을 하나로 묶어 둔다.
 *
 * 전부 정보성 안내라 (광고) 표기·수신 동의 대상이 아니다. 할인·프로모션 문구를
 * 넣는 순간 광고성이 되니 여기엔 넣지 않는다.
 *
 * lead·steps는 HTML 그대로 들어간다. 점주가 입력한 값(매장 이름 등)은 넣기 전에
 * escapeHtml을 거칠 것.
 */
function ownerMailHtml(opts) {
    const BLUE = "#2974FF";
    const steps = opts.steps
        .map((s, i) => `
          <tr>
            <td style="vertical-align: top; padding: 10px 12px 10px 0; width: 28px;">
              <div style="width: 26px; height: 26px; border-radius: 13px; background: ${BLUE}; color: white; font-weight: 700; font-size: 14px; line-height: 26px; text-align: center;">${i + 1}</div>
            </td>
            <td style="padding: 10px 0;">
              <div style="color: #191D2B; font-weight: 700; font-size: 15px; margin-bottom: 4px;">${s.title}</div>
              <div style="color: #4E5968; font-size: 14px; line-height: 1.6;">${s.body}</div>
            </td>
          </tr>`)
        .join("");
    const cta = opts.cta ?
        `
        <a href="${opts.cta.href}"
           style="display: inline-block; background: ${BLUE}; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; margin-top: 8px;">
          ${opts.cta.label}
        </a>
` :
        "";
    return `
      <div style="font-family: -apple-system, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #191D2B; word-break: keep-all;">
        <h2 style="margin: 0 0 8px; font-size: 22px;">${opts.title}</h2>
        <p style="color: #4E5968; font-size: 15px; line-height: 1.6; margin: 0;">
          ${opts.lead}
        </p>

        <div style="background: #F6F7F9; border-radius: 12px; padding: 12px 20px; margin: 24px 0;">
          <table style="width: 100%; border-collapse: collapse;">${steps}
          </table>
        </div>

        <p style="color: #4E5968; font-size: 14px; line-height: 1.6;">
          막히는 부분이 있으면 이 메일에 바로 답장 주세요. 직접 읽고 답해 드릴게요.
        </p>
${cta}
        <p style="color: #8B95A1; font-size: 12px; margin-top: 32px;">
          포인토에 가입하셔서 보내드리는 안내 메일이에요.
        </p>
      </div>
    `;
}
/**
 * 점주 본인에게 안내 메일을 보낸다. 실패해도 throw하지 않고 false를 돌려준다
 * (가입 트리거·스케줄러를 메일 하나 때문에 실패시키지 않는다).
 *
 * 받는 주소는 반드시 Auth에서 읽은 이메일을 넘길 것. owners 문서의 email은
 * 클라이언트가 쓰는 값이라 남의 주소를 넣으면 그 사람에게 우리 메일이 나간다.
 * 애플 "이메일 가리기"면 privaterelay 주소인데, Apple Developer에 발신 주소를
 * 등록하지 않으면 애플이 조용히 버린다(실패로 돌아오지도 않는다).
 */
async function sendOwnerMail(to, subject, html, tag) {
    try {
        await getTransporter().sendMail({
            from: `"포인토" <${gmailEmail.value()}>`,
            to,
            // 점주 답장은 사람이 읽는 주소로. 발신 계정은 알림용이라 아무도 안 본다.
            replyTo: NOTIFY_EMAILS[0],
            subject,
            html,
        });
        firebase_functions_1.logger.info(`Owner mail sent: ${tag}`);
        return true;
    }
    catch (error) {
        firebase_functions_1.logger.error(`Failed to send owner mail (${tag}):`, error);
        return false;
    }
}
/**
 * 가입 직후 환영 메일.
 *
 * 인사보다 "첫 적립까지 가는 길"이 본론이다. 가입하고 매장만 만든 채 첫 적립
 * 없이 멈추는 곳이 많아서(12-01 실측: 0건 32%, 셀프 테스트에서 멈춤 41%),
 * 앱 밖에서 한 번 더 순서를 짚어준다. 직접 연락은 부담스러워도 메일 답장은
 * 들어오므로, 답장이 우리 쪽으로 오게 Reply-To를 건다.
 */
function welcomeHtml() {
    return ownerMailHtml({
        title: "반가워요, 사장님!",
        lead: "포인토로 종이 쿠폰 없이 단골을 모을 준비가 됐어요.<br />" +
            "첫 적립까지는 3단계면 충분해요.",
        steps: [
            {
                title: "매장 만들기",
                body: "앱 첫 화면 <b>내 매장</b>에서 매장을 만들고, 스탬프 몇 개에 어떤 보상을 줄지 정해요.",
            },
            {
                title: "기기 역할 정하기",
                body: "카운터에 둘 태블릿이나 남는 폰은 <b>고객용</b>, 사장님 폰은 <b>관리자용</b>으로 열어요.",
            },
            {
                title: "첫 적립 해보기",
                body: "고객용 화면에 사장님 번호를 넣고, 관리자용 화면에서 적립해 보세요. 한 번 해보면 손님 받을 준비는 끝이에요.",
            },
        ],
        cta: { label: "포인토 둘러보기", href: "https://hellopointo.com" },
    });
}
/** 3일차 안내 메일 — 멈춘 단계마다 다음 한 걸음만 짚어준다. */
function nudgeMail(stage) {
    switch (stage.kind) {
        case "noStore":
            return {
                subject: "매장 하나만 만들면 바로 시작할 수 있어요",
                html: ownerMailHtml({
                    title: "매장 하나만 만들어 볼까요?",
                    lead: "포인토에 가입하신 지 3일이 지났는데 아직 매장이 없어요.<br />" +
                        "매장 이름과 보상만 정하면 금방 끝나요.",
                    steps: [
                        {
                            title: "매장 만들기",
                            body: "앱 첫 화면 <b>내 매장</b>에서 매장 이름을 적어요.",
                        },
                        {
                            title: "보상 정하기",
                            body: "스탬프 몇 개에 어떤 보상을 줄지 정해요. 나중에 언제든 바꿀 수 있어요.",
                        },
                        {
                            title: "첫 적립 해보기",
                            body: "고객용 화면에 사장님 번호를 넣고, 관리자용 화면에서 적립해 보세요.",
                        },
                    ],
                }),
            };
        case "noStamp": {
            const name = escapeHtml(stage.storeName);
            return {
                subject: `${stage.storeName}, 첫 적립만 남았어요`,
                html: ownerMailHtml({
                    title: "첫 적립만 해보면 준비 끝이에요",
                    lead: `<b>${name}</b> 매장은 만들어 두셨는데, 아직 적립 기록이 없어요.<br />` +
                        "기기 두 대로 한 번만 해보면 손님 받을 준비가 끝나요.",
                    steps: [
                        {
                            title: "고객용 열기",
                            body: "카운터에 둘 태블릿이나 남는 폰에서 매장을 <b>고객용</b>으로 열어요.",
                        },
                        {
                            title: "관리자용 열기",
                            body: "사장님 폰에서 같은 매장을 <b>관리자용</b>으로 열어요.",
                        },
                        {
                            title: "사장님 번호로 적립",
                            body: "고객용 화면에 사장님 번호를 넣고, 관리자용 화면에서 적립을 눌러 보세요.",
                        },
                    ],
                }),
            };
        }
        case "selfTest": {
            const name = escapeHtml(stage.storeName);
            return {
                subject: `${stage.storeName}, 이제 손님 차례예요`,
                html: ownerMailHtml({
                    title: "테스트 적립까지 해보셨네요",
                    lead: `<b>${name}</b> 준비는 다 됐어요.<br />` +
                        "이제 손님 번호로 첫 적립을 받아볼 차례예요.",
                    steps: [
                        {
                            title: "고객용 기기를 카운터에",
                            body: "손님이 계산할 때 바로 보이는 자리에 세워 두세요.",
                        },
                        {
                            title: "계산할 때 한마디",
                            body: "\"번호 남기시면 스탬프 찍어 드려요\" 한마디면 충분해요.",
                        },
                        {
                            title: "처음 일주일만 챙기기",
                            body: "다시 온 손님이 쌓인 스탬프를 보면, 그다음부터는 손님이 먼저 번호를 눌러요.",
                        },
                    ],
                }),
            };
        }
        case "active":
            return null;
    }
}
/** ISO 문자열을 한국 시간 표기로 */
function formatKst(iso) {
    return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
}
// 신규 스토어 등록 시 이메일 알림
exports.onStoreCreated = (0, firestore_1.onDocumentCreated)({ document: "stores/{storeCode}", region: "asia-northeast3" }, async (event) => {
    var _a;
    const storeCode = event.params.storeCode;
    const data = (_a = event.data) === null || _a === void 0 ? void 0 : _a.data();
    if (!data)
        return;
    const storeName = data.name || "(이름 없음)";
    const ownerPhone = data.ownerPhone || "(번호 없음)";
    const createdAt = data.createdAt || new Date().toISOString();
    const html = noticeHtml({
        title: "새 매장이 등록되었습니다",
        lead: "점주가 앱에서 매장을 만들었습니다.",
        rows: [
            { label: "매장 이름", value: storeName },
            { label: "매장 코드", value: storeCode, accent: true },
            { label: "점주 연락처", value: ownerPhone },
            { label: "등록 시간", value: formatKst(createdAt) },
        ],
        cta: {
            label: "Firebase Console에서 확인",
            href: `https://console.firebase.google.com/project/kbffee-a365e/firestore/databases/-default-/data/~2Fstores~2F${storeCode}`,
        },
    });
    await sendNotice(`[포인토] 새 매장 등록: ${storeName}`, html, `store:${storeCode}`);
});
// ─── 점주 계정 가입 알림 ───────────────────────────────────────────────────
/**
 * owners/{uid} 문서가 생기면(= 구글/애플로 새 점주 계정이 만들어지면) 알린다.
 *
 * 주의: 레거시 계정을 Firebase uid로 옮기는 마이그레이션도 owners 문서를 새로
 * 만든다(migrateLegacyOwner). 그건 신규 가입이 아니므로 legacyUid가 실려 있으면
 * 건너뛴다. 안 그러면 구버전 점주가 재로그인할 때마다 가입 알림이 온다.
 */
exports.onOwnerCreated = (0, firestore_1.onDocumentCreated)({ document: "owners/{uid}", region: REGION }, async (event) => {
    var _a;
    const uid = event.params.uid;
    const data = (_a = event.data) === null || _a === void 0 ? void 0 : _a.data();
    if (!data)
        return;
    if (data.legacyUid) {
        firebase_functions_1.logger.info(`onOwnerCreated: ${uid} — 레거시 계정 이전이라 알림 생략`);
        return;
    }
    const email = data.email || "(이메일 없음)";
    const createdAt = data.createdAt || new Date().toISOString();
    // 로그인 수단은 owners 문서에 없다. Auth 쪽이 원본이라 거기서 읽는다.
    let provider = "(확인 불가)";
    let authEmail;
    try {
        const user = await (0, auth_1.getAuth)().getUser(uid);
        authEmail = user.email;
        const ids = user.providerData.map((p) => p.providerId);
        provider = ids
            .map((id) => id === "google.com" ? "구글" : id === "apple.com" ? "Apple" : id)
            .join(", ") || "(없음)";
    }
    catch (e) {
        firebase_functions_1.logger.warn(`onOwnerCreated: ${uid} 제공자 조회 실패`, e);
    }
    const html = noticeHtml({
        title: "새 점주 계정이 생겼습니다",
        lead: "이메일로 가입한 점주입니다. 아직 매장은 없을 수 있어요.",
        rows: [
            { label: "이메일", value: email },
            { label: "로그인", value: provider },
            { label: "가입 시간", value: formatKst(createdAt) },
            { label: "계정 uid", value: uid, accent: true },
        ],
        footer: "매장을 만들면 '새 매장 등록' 알림이 따로 옵니다.",
    });
    await sendNotice(`[포인토] 새 점주 가입: ${email}`, html, `owner:${uid}`);
    // 받는 주소는 owners 문서가 아니라 Auth에서 읽은 값(sendOwnerMail 주석 참고).
    if (authEmail) {
        await sendOwnerMail(authEmail, "포인토에 오신 걸 환영해요", welcomeHtml(), `welcome owner:${uid}`);
    }
});
// ─── 가입 3일차 안내 메일 ──────────────────────────────────────────────────
/** 점주가 어디서 멈췄는지 본다. 매장이 여럿이면 가장 앞선 단계로 친다. */
async function ownerStage(storeCodes) {
    const db = (0, firestore_2.getFirestore)();
    let best = { kind: "noStore" };
    const rank = { noStore: 0, noStamp: 1, selfTest: 2, active: 3 };
    for (const code of storeCodes) {
        const store = (await db.doc(`stores/${code}`).get()).data();
        if (!store || store.lifecycle === "pending_deletion")
            continue;
        const storeName = String(store.name || code);
        // 손님 3명만 확인하면 되니 로그를 다 읽지 않는다. 새 매장이라 원래 적기도 하다.
        const logs = await db
            .collection("logs")
            .where("store_code", "==", code)
            .select("phone_number")
            .limit(50)
            .get();
        const phones = new Set(logs.docs.map((d) => d.data().phone_number)).size;
        const stage = logs.empty ? { kind: "noStamp", storeName } :
            phones <= 2 ? { kind: "selfTest", storeName } :
                { kind: "active" };
        if (rank[stage.kind] > rank[best.kind])
            best = stage;
    }
    return best;
}
/**
 * 매일 10시. 가입하고 3일이 지난 점주에게, 멈춘 단계에 맞는 안내를 한 번 보낸다.
 *
 * 환영 메일은 가입 직후라 아직 아무것도 안 해본 상태에서 읽힌다. 실제로 막히는
 * 건 그 뒤라서(매장만 만들고 0건 32%, 셀프 테스트에서 멈춤 41%), 3일쯤 지나
 * "지금 어디까지 왔는지"에 맞춰 다음 한 걸음만 짚는다. 이미 손님 3명 이상이면
 * 잘 쓰고 있는 것이라 보내지 않는다.
 *
 * 창을 3~5일 전 가입으로 이틀 잡아 하루 실행이 빠져도 놓치지 않게 하고,
 * 중복은 owners.nudgeSentAt으로 막는다. 레거시 이전 계정(legacyUid)은 신규
 * 가입이 아니라 제외한다.
 */
exports.nudgeStalledOwners = (0, scheduler_1.onSchedule)({ schedule: "every day 10:00", timeZone: "Asia/Seoul", region: REGION }, async () => {
    var _a;
    const db = (0, firestore_2.getFirestore)();
    const DAY = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const from = new Date(now - 5 * DAY).toISOString();
    const to = new Date(now - 3 * DAY).toISOString();
    // owners.createdAt은 ISO 문자열이라 문자열 범위 비교로 충분하다.
    const snap = await db
        .collection("owners")
        .where("createdAt", ">=", from)
        .where("createdAt", "<", to)
        .get();
    let sent = 0;
    for (const docSnap of snap.docs) {
        const uid = docSnap.id;
        const owner = docSnap.data();
        if (owner.legacyUid || owner.nudgeSentAt)
            continue;
        if (owner.accountStatus === "pending_deletion")
            continue;
        try {
            const stage = await ownerStage((_a = owner.storeCodes) !== null && _a !== void 0 ? _a : []);
            const mail = nudgeMail(stage);
            if (!mail)
                continue;
            const email = (await (0, auth_1.getAuth)().getUser(uid)).email;
            if (!email)
                continue;
            if (await sendOwnerMail(email, mail.subject, mail.html, `nudge(${stage.kind}) owner:${uid}`)) {
                await docSnap.ref.update({
                    nudgeSentAt: new Date().toISOString(),
                    nudgeStage: stage.kind,
                });
                sent++;
            }
        }
        catch (e) {
            firebase_functions_1.logger.error(`nudgeStalledOwners: ${uid} 처리 실패`, e);
        }
    }
    firebase_functions_1.logger.info(`nudgeStalledOwners: 대상 ${snap.size}명 중 ${sent}명에게 발송`);
});
// ─── 의견 보내기 알림 ─────────────────────────────────────────────────────
/**
 * feedback 문서가 생기면 의견 원문을 메일로 보낸다.
 *
 * 규칙에서 feedback 조회를 전면 차단했기 때문에(본문에 매장 사정이 그대로 담긴다),
 * 콘솔을 직접 열지 않으면 의견이 들어온 사실조차 알 수 없다. 그런데 의견은
 * "언젠가 확인하면 되는 것"이 아니라 답이 늦으면 그대로 이탈하는 신호라서,
 * 도착 즉시 우리 쪽으로 밀어 올린다.
 *
 * 답장은 점주에게 바로 가야 하므로 Reply-To에 점주 이메일을 싣는다. 주소는
 * 문서에 실려온 값이 아니라 Auth에서 읽는다 — 문서 필드는 클라이언트가 쓰는
 * 값이라 위조가 가능하고, 그러면 우리 답장이 엉뚱한 곳으로 간다.
 */
exports.onOpinionCreated = (0, firestore_1.onDocumentCreated)({ document: "feedback/{docId}", region: REGION }, async (event) => {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const docId = event.params.docId;
    const data = (_a = event.data) === null || _a === void 0 ? void 0 : _a.data();
    if (!data)
        return;
    const text = String((_b = data.text) !== null && _b !== void 0 ? _b : "").trim();
    if (!text)
        return;
    const uid = String((_c = data.ownerUid) !== null && _c !== void 0 ? _c : "");
    let email = data.ownerEmail || "(이메일 없음)";
    if (uid) {
        try {
            const user = await (0, auth_1.getAuth)().getUser(uid);
            if (user.email)
                email = user.email;
        }
        catch (e) {
            firebase_functions_1.logger.warn(`onOpinionCreated: ${uid} 계정 조회 실패`, e);
        }
    }
    // serverTimestamp는 Admin SDK에서 Timestamp로 온다. 트리거가 다시 돌 때를
    // 대비해 값이 없으면 현재 시각으로 채운다.
    const createdAt = (_f = (_e = (_d = data.createdAt) === null || _d === void 0 ? void 0 : _d.toDate) === null || _e === void 0 ? void 0 : _e.call(_d).toISOString()) !== null && _f !== void 0 ? _f : new Date().toISOString();
    const device = [data.platform, data.osVersion].filter(Boolean).join(" ");
    // 제목에는 첫 줄만. 본문 전체를 넣으면 받은편지함에서 목록이 무너진다.
    const summary = text.split("\n")[0].slice(0, 30);
    // 같은 컬렉션으로 의견과 설문이 함께 들어온다. 받은편지함에서 둘을 구분해야
    // 설문 회수를 세거나 의견에 답장하는 일이 서로 섞이지 않는다.
    const isSurvey = data.kind === "survey";
    const html = noticeHtml({
        title: isSurvey ? "점주가 설문에 답했습니다" : "점주가 의견을 보냈습니다",
        lead: isSurvey
            ? `앱 안에서 받은 이용 설문 응답입니다. (${(_g = data.surveyId) !== null && _g !== void 0 ? _g : "?"})`
            : "'찾으시는 기능이 없으신가요?'로 들어온 의견입니다.",
        rows: [
            { label: "보낸 사람", value: email },
            { label: "앱 버전", value: data.appVersion || "(확인 불가)" },
            { label: "기기", value: device || "(확인 불가)" },
            { label: "보낸 시간", value: formatKst(createdAt) },
        ],
        quote: escapeHtml(text),
        footer: "이 메일에 그대로 답장하면 점주에게 바로 갑니다.",
        cta: {
            label: "Firebase Console에서 확인",
            href: `https://console.firebase.google.com/project/kbffee-a365e/firestore/databases/-default-/data/~2Ffeedback~2F${docId}`,
        },
    });
    await sendNotice(isSurvey ?
        `[포인토] 설문 응답 도착 (${(_h = data.surveyId) !== null && _h !== void 0 ? _h : "?"})` :
        `[포인토] 의견 도착: ${summary}${text.length > 30 ? "…" : ""}`, html, `opinion:${docId}`, typeof email === "string" && email.includes("@") ? email : undefined);
});
// ─── 고객 탈퇴 후처리 ──────────────────────────────────────────────────────
/**
 * 고객 문서가 삭제되면 그 사람의 적립 이력(logs)을 정리한다.
 *
 * 원래 키오스크가 직접 지웠지만, 그러려면 클라이언트에 logs 목록 조회 권한이
 * 필요하다. 보안 규칙은 쿼리의 where 조건을 검사할 수 없어서 "내 로그만"으로
 * 좁힐 방법이 없고, 결국 매장 전체 로그(= 전화번호 전량)가 열린다.
 * 그래서 삭제 트리거로 서버가 대신 처리한다.
 *
 * 문서 ID는 `{전화번호}_{매장코드}` 또는 레거시 `{전화번호}` 형태다.
 */
exports.onUserDeleted = (0, firestore_1.onDocumentDeleted)({ document: "users/{docId}", region: REGION }, async (event) => {
    var _a, _b;
    const docId = event.params.docId;
    const separator = docId.indexOf("_");
    const phone = separator === -1 ? docId : docId.slice(0, separator);
    const storeCode = (_b = (_a = event.data) === null || _a === void 0 ? void 0 : _a.data()) === null || _b === void 0 ? void 0 : _b.store_code;
    // 매장을 모르면 아무것도 지우지 않는다.
    // 같은 전화번호가 여러 매장에 존재할 수 있어서, 매장으로 좁히지 않으면
    // 남의 매장 이력까지 지운다. store_code가 없는 레거시/고아 문서가 실제로
    // 있으므로(2026-08 기준 2건) 가정이 아니라 실재하는 경로다.
    if (!storeCode) {
        firebase_functions_1.logger.warn(`onUserDeleted: ${docId} — store_code가 없어 로그 정리를 건너뜁니다. ` +
            "필요하면 매장을 특정해 수동으로 정리할 것.");
        return;
    }
    const db = (0, firestore_2.getFirestore)();
    // 같은 손님의 쌍둥이 문서(레거시 `{번호}` ↔ 복합 `{번호}_{매장}`)가 남아
    // 있으면 아무것도 지우지 않는다. 로그·이름은 번호+매장으로 묶여 있어서,
    // 중복 문서 하나를 치웠을 뿐인데 그 손님의 이력 전체가 날아간다.
    const twinId = separator === -1 ? `${phone}_${storeCode}` : phone;
    const twin = await db.doc(`users/${twinId}`).get();
    if (twin.exists && twin.get("store_code") === storeCode) {
        firebase_functions_1.logger.info(`onUserDeleted: ${docId} — 같은 손님의 ${twinId}가 남아 있어 정리를 건너뜁니다.`);
        return;
    }
    // 점주가 붙여둔 이름도 함께 지운다. 문서 ID가 전화번호라 남겨두면
    // 탈퇴한 손님의 번호가 매장에 그대로 남는다.
    try {
        await db.doc(`stores/${storeCode}/customerNames/${phone}`).delete();
    }
    catch (e) {
        firebase_functions_1.logger.warn(`onUserDeleted: ${docId} — 이름 정리 실패:`, e);
    }
    const query = db
        .collection("logs")
        .where("phone_number", "==", phone)
        .where("store_code", "==", storeCode);
    try {
        const snapshot = await query.get();
        if (snapshot.empty) {
            firebase_functions_1.logger.info(`onUserDeleted: ${docId} — 정리할 로그 없음`);
            return;
        }
        const BATCH_SIZE = 500;
        for (let i = 0; i < snapshot.docs.length; i += BATCH_SIZE) {
            const batch = db.batch();
            snapshot.docs.slice(i, i + BATCH_SIZE).forEach((d) => batch.delete(d.ref));
            await batch.commit();
        }
        firebase_functions_1.logger.info(`onUserDeleted: ${docId} — 로그 ${snapshot.size}건 삭제`);
    }
    catch (e) {
        firebase_functions_1.logger.error(`onUserDeleted failed for ${docId}:`, e);
    }
});
// ─── 점주 계정 삭제 (Apple 토큰 저장 + 30일 유예 후 실삭제) ─────────────────
/**
 * Apple 로그인 직후 클라이언트가 호출. authorizationCode를 refresh token으로
 * 교환해 ownerTokens/{uid}에 저장한다. (탈퇴 시점에 이 토큰으로 revoke)
 *
 * uid는 요청 본문이 아니라 **Firebase ID 토큰**에서 뽑는다. 본문으로 받으면
 * 호출자가 임의의 uid를 주장할 수 있고, 실제로 Firestore가 이제 Firebase uid로
 * 소유권을 판정하므로 키도 Firebase uid여야 한다.
 * 추가로 identityToken이 그 계정의 애플 신원과 일치하는지도 확인한다.
 */
exports.registerAppleToken = (0, https_1.onRequest)({
    region: REGION,
    secrets: [APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY],
    cors: true,
}, async (req, res) => {
    var _a, _b, _c, _d, _e;
    try {
        if (req.method !== "POST") {
            res.status(405).send("Method Not Allowed");
            return;
        }
        const authHeader = (_a = req.get("Authorization")) !== null && _a !== void 0 ? _a : "";
        const bearer = authHeader.startsWith("Bearer ") ?
            authHeader.slice(7) :
            "";
        if (!bearer) {
            res.status(401).json({ error: "missing firebase id token" });
            return;
        }
        let uid;
        let appleSubFromFirebase;
        try {
            const decoded = await (0, auth_1.getAuth)().verifyIdToken(bearer);
            uid = decoded.uid;
            appleSubFromFirebase = (_d = (_c = (_b = decoded.firebase) === null || _b === void 0 ? void 0 : _b.identities) === null || _c === void 0 ? void 0 : _c["apple.com"]) === null || _d === void 0 ? void 0 : _d[0];
        }
        catch (_f) {
            res.status(401).json({ error: "invalid firebase id token" });
            return;
        }
        const { authorizationCode, identityToken } = (_e = req.body) !== null && _e !== void 0 ? _e : {};
        if (!authorizationCode || !identityToken) {
            res.status(400).json({ error: "missing params" });
            return;
        }
        // 애플 신원 검증 — identityToken의 sub가 이 Firebase 계정에 연결된
        // 애플 계정과 같아야 한다. (남의 authorizationCode를 자기 uid로 저장 방지)
        const claims = await apple_signin_auth_1.default.verifyIdToken(identityToken, {
            audience: APPLE_CLIENT_ID.value(),
        });
        if (appleSubFromFirebase && claims.sub !== appleSubFromFirebase) {
            res.status(403).json({ error: "apple identity mismatch" });
            return;
        }
        const tokens = await apple_signin_auth_1.default.getAuthorizationToken(authorizationCode, {
            clientID: APPLE_CLIENT_ID.value(),
            clientSecret: appleClientSecret(),
            // 네이티브 앱 code 교환은 redirect_uri가 없음 — 빈 값으로 전달
            redirectUri: "",
        });
        if (!tokens.refresh_token) {
            res.status(502).json({ error: "no refresh token" });
            return;
        }
        await (0, firestore_2.getFirestore)().doc(`ownerTokens/${uid}`).set({
            appleRefreshToken: tokens.refresh_token,
            provider: "apple",
            updatedAt: new Date().toISOString(),
        }, { merge: true });
        res.json({ ok: true });
    }
    catch (e) {
        firebase_functions_1.logger.error("registerAppleToken failed:", e);
        res.status(500).json({ error: "internal" });
    }
});
/**
 * 매일 실행. 탈퇴 유예(30일)가 지난 점주 계정을 실삭제한다.
 *   1) Apple refresh token revoke
 *   2) 소유 매장의 ownerId 해제 (매장·고객 데이터는 보존 — 재클레임 가능)
 *   3) owners/{uid}(하위 pushTokens 포함), ownerTokens/{uid} 문서 삭제
 */
exports.purgeDeletedOwners = (0, scheduler_1.onSchedule)({
    schedule: "every day 04:00",
    timeZone: "Asia/Seoul",
    region: REGION,
    secrets: [APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY],
}, async () => {
    var _a, _b;
    const db = (0, firestore_2.getFirestore)();
    const cutoff = new Date(Date.now() - GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();
    // 복합 인덱스 회피: accountStatus만 쿼리하고 deletedAt은 코드에서 필터
    const snap = await db
        .collection("owners")
        .where("accountStatus", "==", "pending_deletion")
        .get();
    const due = snap.docs.filter((d) => { var _a; return ((_a = d.data().deletedAt) !== null && _a !== void 0 ? _a : "") <= cutoff; });
    if (due.length === 0) {
        firebase_functions_1.logger.info("purgeDeletedOwners: nothing due");
        return;
    }
    for (const docSnap of due) {
        const uid = docSnap.id;
        const owner = docSnap.data();
        try {
            // 1) Apple 토큰 revoke
            const tokRef = db.doc(`ownerTokens/${uid}`);
            const tok = await tokRef.get();
            const refreshToken = tok.exists ?
                (_a = tok.data()) === null || _a === void 0 ? void 0 : _a.appleRefreshToken :
                undefined;
            if (refreshToken) {
                await apple_signin_auth_1.default.revokeAuthorizationToken(refreshToken, {
                    clientID: APPLE_CLIENT_ID.value(),
                    clientSecret: appleClientSecret(),
                    tokenTypeHint: "refresh_token",
                });
            }
            // 2) 매장 소유 해제 (존재하지 않는 매장은 건너뜀)
            const codes = (_b = owner === null || owner === void 0 ? void 0 : owner.storeCodes) !== null && _b !== void 0 ? _b : [];
            for (const code of codes) {
                try {
                    await db.doc(`stores/${code}`).update({
                        ownerId: firestore_2.FieldValue.delete(),
                    });
                }
                catch (e) {
                    firebase_functions_1.logger.warn(`unlink store ${code} failed:`, e);
                }
            }
            // 3) 계정/토큰 문서 삭제 — 하위 pushTokens까지 함께 지운다
            await db.recursiveDelete(docSnap.ref);
            if (tok.exists)
                await tokRef.delete();
            firebase_functions_1.logger.info(`purged owner ${uid} (unlinked ${codes.length} stores)`);
        }
        catch (e) {
            firebase_functions_1.logger.error(`purge failed for owner ${uid}:`, e);
        }
    }
});
/**
 * 삭제 요청된 매장을 유예 기간 뒤에 실제로 지운다.
 *
 * 점주가 앱에서 누르는 삭제는 `stores.lifecycle`을 바꾸고 계정 목록에서
 * 코드를 빼는 데까지만 한다. 지우는 대상이 매장 한 줄이 아니라 그 매장 손님들의
 * 전화번호와 적립 이력이라, 잘못 눌렀을 때 되돌릴 창을 남겨야 하기 때문이다.
 * 여기가 그 창이 닫히는 자리다.
 *
 * 클라이언트에서 곧바로 지우지 않는 이유는 하나 더 있다. 고객 문서와 로그는
 * 매장당 수천 건이 될 수 있어서, 카운터 기기의 네트워크로 연쇄 삭제를 돌리면
 * 중간에 끊겼을 때 절반만 지워진 매장이 남는다. 서버에서 배치로 도는 편이 안전하다.
 */
exports.purgeDeletedStores = (0, scheduler_1.onSchedule)({ schedule: "every day 04:30", timeZone: "Asia/Seoul", region: REGION }, async () => {
    var _a, _b, _c, _d, _e, _f, _g;
    const db = (0, firestore_2.getFirestore)();
    const cutoff = new Date(Date.now() - GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();
    // 복합 인덱스 회피: lifecycle만 쿼리하고 deletedAt은 코드에서 거른다
    // (purgeDeletedOwners와 같은 이유·같은 방식).
    const snap = await db
        .collection("stores")
        .where("lifecycle", "==", "pending_deletion")
        .get();
    const due = snap.docs.filter((d) => { var _a; return ((_a = d.data().deletedAt) !== null && _a !== void 0 ? _a : "") <= cutoff; });
    if (due.length === 0) {
        firebase_functions_1.logger.info("purgeDeletedStores: nothing due");
        return;
    }
    for (const storeSnap of due) {
        const code = storeSnap.id;
        try {
            let removed = 0;
            for (const name of ["users", "logs"]) {
                // 한 번에 다 지우려 하면 큰 매장에서 쓰기 한도에 걸린다. 배치로 끊는다.
                for (;;) {
                    const page = await db
                        .collection(name)
                        .where("store_code", "==", code)
                        .limit(400)
                        .get();
                    if (page.empty)
                        break;
                    const batch = db.batch();
                    page.docs.forEach((d) => batch.delete(d.ref));
                    await batch.commit();
                    removed += page.size;
                    if (page.size < 400)
                        break;
                }
            }
            await db.doc(`sessions/session_${code}`).delete().catch(() => { });
            // 계정의 매장 목록에서도 뺀다. 삭제 요청 시점에는 일부러 남겨뒀다 —
            // 그게 있어야 점주가 유예 동안 '삭제 대기'로 보고 되돌릴 수 있다.
            // 여기가 그 목적이 끝나는 자리다.
            const ownerId = (_a = storeSnap.data()) === null || _a === void 0 ? void 0 : _a.ownerId;
            if (ownerId) {
                await db
                    .doc(`owners/${ownerId}`)
                    .update({ storeCodes: firestore_2.FieldValue.arrayRemove(code) })
                    .catch((e) => firebase_functions_1.logger.warn(`unlink ${code} from ${ownerId}:`, e));
            }
            await storeSnap.ref.delete();
            firebase_functions_1.logger.info(`purged store ${code} (${removed} docs)`);
            await sendNotice(`[포인토] 매장 삭제 완료: ${(_c = (_b = storeSnap.data()) === null || _b === void 0 ? void 0 : _b.name) !== null && _c !== void 0 ? _c : code}`, noticeHtml({
                title: "삭제 요청된 매장을 정리했습니다",
                lead: `유예 ${GRACE_DAYS}일이 지나 실제로 삭제했습니다.`,
                rows: [
                    { label: "매장 코드", value: code },
                    { label: "매장 이름", value: (_e = (_d = storeSnap.data()) === null || _d === void 0 ? void 0 : _d.name) !== null && _e !== void 0 ? _e : "(없음)" },
                    {
                        label: "삭제 요청",
                        value: formatKst(String((_g = (_f = storeSnap.data()) === null || _f === void 0 ? void 0 : _f.deletedAt) !== null && _g !== void 0 ? _g : "")),
                    },
                    { label: "지운 문서", value: `${removed}건` },
                ],
                footer: "이 시점부터는 되돌릴 수 없습니다.",
            }), `store-purge:${code}`);
        }
        catch (e) {
            firebase_functions_1.logger.error(`purge failed for store ${code}:`, e);
        }
    }
});
// ─── 적립 요청 푸시 ───────────────────────────────────────────────────────
/** 이 코드로 실패한 토큰은 다시 살아나지 않으므로 지운다 */
const DEAD_TOKEN_CODES = new Set([
    "messaging/registration-token-not-registered",
    "messaging/invalid-registration-token",
]);
/**
 * 점주의 모든 기기로 푸시를 보낸다. 죽은 토큰은 그 자리에서 정리한다.
 * 토큰은 앱이 owners/{uid}/pushTokens/{token}에 기기 단위로 등록한다.
 */
async function sendToOwner(uid, notification, data) {
    const db = (0, firestore_2.getFirestore)();
    const tokens = await db.collection(`owners/${uid}/pushTokens`).get();
    if (tokens.empty)
        return;
    const res = await (0, messaging_1.getMessaging)().sendEachForMulticast({
        tokens: tokens.docs.map((d) => d.id),
        notification,
        data,
        apns: { payload: { aps: { sound: "default" } } },
        // 손님이 카운터 앞에서 기다리는 중이라 지연되면 의미가 없다
        android: { priority: "high" },
    });
    await Promise.all(res.responses.map(async (r, i) => {
        var _a, _b, _c;
        if (r.success)
            return;
        if (DEAD_TOKEN_CODES.has((_b = (_a = r.error) === null || _a === void 0 ? void 0 : _a.code) !== null && _b !== void 0 ? _b : "")) {
            await tokens.docs[i].ref.delete();
        }
        else {
            firebase_functions_1.logger.warn(`push to ${uid} failed: ${(_c = r.error) === null || _c === void 0 ? void 0 : _c.code}`);
        }
    }));
}
/** 관리자 화면의 "봤다" 표시를 기다리는 시간 */
const SEEN_GRACE_MS = 5000;
/**
 * 손님이 적립을 요청하면(키오스크·손님 폰 웹에서 번호 입력) 점주 폰으로 알린다.
 *
 * 카운터 태블릿은 고객 모드로 두고 점주는 폰만 들고 있는 매장이 대상이다.
 * 관리자 화면을 보고 있지 않으면 세션 문서가 바뀐 걸 알 방법이 없어서, 손님은
 * 번호를 넣고 기다리는데 아무도 모르는 상황이 생긴다.
 *
 * 요청이 들어오는 길은 여러 곳(키오스크 입력, 약관 동의 후, 웹 QR)이지만 모두
 * 세션을 {phone, mode: 'onboarding'}으로 바꾸므로 그 전이 하나만 본다.
 * 어느 기기든 그 매장 관리자 화면이 켜져 있으면 적립 시트가 이미 뜨므로 보내지
 * 않는다 — 안 그러면 관리자 태블릿을 쓰는 매장은 손님마다 점주 폰이 울린다.
 */
exports.onGiveRequested = (0, firestore_1.onDocumentWritten)({ document: "sessions/{sessionId}", region: REGION }, async (event) => {
    var _a, _b, _c, _d, _e;
    const before = (_a = event.data) === null || _a === void 0 ? void 0 : _a.before.data();
    const after = (_b = event.data) === null || _b === void 0 ? void 0 : _b.after.data();
    if (!after || after.mode !== "onboarding" || !after.phone)
        return;
    // 같은 손님 세션 안의 다른 변경(last_used 등)에는 다시 울리지 않는다
    if ((before === null || before === void 0 ? void 0 : before.mode) === "onboarding" && (before === null || before === void 0 ? void 0 : before.phone) === after.phone)
        return;
    const sessionId = event.params.sessionId;
    if (!sessionId.startsWith("session_"))
        return;
    const storeCode = sessionId.slice("session_".length);
    const db = (0, firestore_2.getFirestore)();
    const store = (await db.doc(`stores/${storeCode}`).get()).data();
    if (!(store === null || store === void 0 ? void 0 : store.ownerId) || store.lifecycle === "pending_deletion")
        return;
    if (((_c = store.config) === null || _c === void 0 ? void 0 : _c.giveRequestPush) === false)
        return; // 매장 설정에서 끔
    // 탈퇴 유예 중인 계정은 앱이 탈퇴 안내 화면에 묶여 있다 — 알림으로 우회시키지 않는다
    const owner = (await db.doc(`owners/${store.ownerId}`).get()).data();
    if ((owner === null || owner === void 0 ? void 0 : owner.accountStatus) === "pending_deletion")
        return;
    // 관리자 화면이 켜져 있으면 그 기기가 세션에 admin_seen_at을 남긴다(MainScreen).
    // 그 표시가 도착할 시간을 주고 다시 읽어서, 누가 보고 있으면 보내지 않는다.
    // 그 사이 손님이 바뀌었거나 이미 처리돼 세션이 끝났어도 보내지 않는다.
    await new Promise((r) => setTimeout(r, SEEN_GRACE_MS));
    const now = (await db.doc(`sessions/${sessionId}`).get()).data();
    if ((now === null || now === void 0 ? void 0 : now.mode) !== "onboarding" || (now === null || now === void 0 ? void 0 : now.phone) !== after.phone)
        return;
    const seenAt = (_e = (_d = now.admin_seen_at) === null || _d === void 0 ? void 0 : _d.toDate) === null || _e === void 0 ? void 0 : _e.call(_d);
    if (seenAt && seenAt.getTime() >= new Date(event.time).getTime())
        return;
    const phone = String(after.phone);
    const storeName = store.name || "내 매장";
    await sendToOwner(store.ownerId, {
        title: storeName,
        // 알림 안내 화면(app-push.png)과 같은 문구
        body: `${phone.slice(0, 3)}-****-${phone.slice(-4)} 고객이 적립을 요청했어요.`,
    }, { type: "give_request", storeCode, storeName });
});
//# sourceMappingURL=index.js.map