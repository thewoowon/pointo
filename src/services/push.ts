/**
 * 점주 기기 푸시(FCM) 토큰 관리.
 *
 * 앱을 까는 사람은 점주뿐이라(손님은 키오스크·웹) 푸시 대상도 점주 기기다.
 * 토큰은 계정이 아니라 **기기 단위**로 `owners/{uid}/pushTokens/{token}`에 둔다 —
 * 한 계정이 매장 기기·개인 폰 여러 대에 로그인할 수 있고, 한 기기에 여러 계정이
 * 번갈아 로그인할 수도 있기 때문이다.
 *
 * 발송은 서버(Functions/스크립트)만 한다. 보내다 무효로 판정된 토큰은 서버가
 * 지우므로, 여기서는 "로그인하면 등록, 로그아웃하면 해제"만 지키면 된다.
 */

import {Linking, PermissionsAndroid, Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AuthorizationStatus,
  deleteToken,
  getMessaging,
  getToken,
  hasPermission,
  onTokenRefresh,
  requestPermission,
} from '@react-native-firebase/messaging';
import {
  deleteDoc,
  doc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from '@react-native-firebase/firestore';
import {getAuth} from '@react-native-firebase/auth';
import {APP_VERSION} from '../constants';

/** 점주(비익명) 세션의 uid. 익명 키오스크 세션은 푸시 대상이 아니다. */
const ownerUid = (): string | null => {
  const user = getAuth().currentUser;
  return user && !user.isAnonymous ? user.uid : null;
};

const tokenRef = (uid: string, token: string) =>
  doc(getFirestore(), 'owners', uid, 'pushTokens', token);

const saveToken = async (uid: string, token: string) => {
  await setDoc(
    tokenRef(uid, token),
    {
      platform: Platform.OS,
      appVersion: APP_VERSION,
      updatedAt: serverTimestamp(),
    },
    {merge: true},
  );
};

export type PushPermission = 'granted' | 'denied' | 'undetermined';

const isGranted = (status: number) =>
  status === AuthorizationStatus.AUTHORIZED ||
  status === AuthorizationStatus.PROVISIONAL;

/**
 * 지금 알림 권한 상태. **OS 팝업을 띄우지 않는다.**
 *
 * 안드로이드 13+는 "아직 안 물음"과 "거절"을 구별해 주지 않아서 허용이 아니면
 * 전부 undetermined로 본다. 다시 요청했을 때 OS가 조용히 거절하면 그때 denied다.
 */
export const getPushPermission = async (): Promise<PushPermission> => {
  if (Platform.OS === 'android') {
    // 안드로이드 13(API 33)부터 알림이 런타임 권한이 됐다. 그 아래는 기본 허용.
    if (Platform.Version < 33) return 'granted';
    const ok = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    return ok ? 'granted' : 'undetermined';
  }
  const status = await hasPermission(getMessaging());
  if (isGranted(status)) return 'granted';
  return status === AuthorizationStatus.NOT_DETERMINED
    ? 'undetermined'
    : 'denied';
};

/**
 * OS 권한 팝업을 띄운다. 알림 안내 화면(PushPermissionScreen)에서만 부른다 —
 * 맥락 없이 뜬 팝업은 거절되기 쉽고, iOS는 한 번 거절하면 다시 물을 수 없다.
 */
export const requestPushPermission = async (): Promise<boolean> => {
  if (Platform.OS === 'android') {
    if (Platform.Version < 33) return true;
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  return isGranted(await requestPermission(getMessaging()));
};

/** 이미 거절한 권한은 앱에서 다시 물을 수 없어 설정 앱으로 보낸다 */
export const openNotificationSettings = () => {
  Linking.openSettings().catch(() => {});
};

// ─── 알림 안내 화면 노출 기록 (기기 단위) ──────────────────────────────────

const PRIMER_KEY = '@pointo_push_primer_seen';

/** 안내 화면을 띄울 차례인가 — 한 번 본 기기, 이미 정해진 권한이면 띄우지 않는다 */
export const shouldShowPushPrimer = async (): Promise<boolean> => {
  try {
    if ((await AsyncStorage.getItem(PRIMER_KEY)) === '1') return false;
    return (await getPushPermission()) === 'undetermined';
  } catch {
    return false;
  }
};

export const markPushPrimerSeen = async () => {
  try {
    await AsyncStorage.setItem(PRIMER_KEY, '1');
  } catch {}
};

/**
 * 로그인한 점주 기기를 푸시 대상으로 등록한다. 실패해도 앱 흐름은 막지 않는다.
 * **권한을 묻지 않는다** — 이미 허용된 기기만 등록한다(묻는 건 안내 화면의 몫).
 * 토큰이 갱신되면 따라서 다시 저장하도록 구독을 돌려준다.
 */
export const registerPushToken = async (): Promise<(() => void) | null> => {
  const uid = ownerUid();
  if (!uid) return null;
  try {
    if ((await getPushPermission()) !== 'granted') return null;
    const messaging = getMessaging();
    await saveToken(uid, await getToken(messaging));
    return onTokenRefresh(messaging, token => {
      const current = ownerUid();
      if (current) saveToken(current, token).catch(() => {});
    });
  } catch {
    return null;
  }
};

/**
 * 로그아웃 직전에 부른다 — **Firebase 세션이 살아있을 때여야** 규칙을 통과해
 * 내 토큰 문서를 지울 수 있다. 토큰 자체도 폐기해서, 다음에 이 기기로 로그인하는
 * 계정은 새 토큰을 받고 이전 계정 앞으로 간 발송은 무효 처리된다.
 */
export const unregisterPushToken = async (): Promise<void> => {
  const uid = ownerUid();
  if (!uid) return;
  try {
    const messaging = getMessaging();
    const token = await getToken(messaging);
    await deleteDoc(tokenRef(uid, token));
    await deleteToken(messaging);
  } catch {
    // 지우지 못한 토큰은 서버가 발송 실패 때 정리한다
  }
};
