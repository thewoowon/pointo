import {useCallback, useEffect, useRef, useState} from 'react';
import Toast from 'react-native-toast-message';
import {
  getInitialNotification,
  getMessaging,
  onMessage,
  onNotificationOpenedApp,
} from '@react-native-firebase/messaging';
import type {FirebaseMessagingTypes} from '@react-native-firebase/messaging';
import useAuth from './useAuth';
import {registerPushToken} from '../services/push';

type RemoteMessage = FirebaseMessagingTypes.RemoteMessage;

/** 손님이 적립을 요청했다는 알림 (functions: onGiveRequested) */
const giveRequestOf = (message: RemoteMessage | null) => {
  const data = message?.data;
  if (data?.type !== 'give_request' || typeof data.storeCode !== 'string') {
    return null;
  }
  return {
    storeCode: data.storeCode,
    storeName: typeof data.storeName === 'string' ? data.storeName : null,
  };
};

/**
 * 점주 푸시 수명주기. 앱 루트(AuthProvider 안)에서 한 번만 쓴다.
 *
 * 컨셉은 "앱을 보고 있지 않을 때 손님 요청을 알려준다"이다. 카운터 태블릿은
 * 고객 모드로 두고 점주는 폰만 들고 있는 매장에서, 손님이 번호를 넣으면 폰으로
 * 알림이 오고 누르면 그 매장 관리자 화면으로 들어가 적립 시트가 뜬다.
 *
 * - 점주가 로그인해 있고 권한이 이미 허용된 기기면 토큰을 등록한다. 권한을 묻는
 *   건 알림 안내 화면(PushPermissionScreen)뿐이다. 해제는 signOutOwner와 고객 모드
 *   잠금(SwitcherScreen)이 한다. 손님 앞 화면에선 등록하지 않는다.
 * - 앱이 켜져 있을 때 온 알림은 OS가 배너를 띄우지 않는다(iOS·안드로이드 기본값).
 *   그래서 관리자 화면에서는 토스트로 보여주고, **손님 앞 화면(고객 모드)에서는
 *   아무것도 띄우지 않는다** — 키오스크에 점주용 알림이 뜨면 안 된다.
 *   그 매장 관리자 화면을 이미 보고 있으면 적립 시트가 뜨므로 토스트도 생략한다.
 */
const usePushNotifications = () => {
  const {
    ownerUid,
    isAuthenticated,
    isLoading,
    mode,
    storeCode,
    deviceLock,
    initStoreCode,
    setStoreName,
    setMode,
    setIsAuthenticated,
  } = useAuth();

  const customerFacing =
    !!deviceLock.lockedStoreCode || (isAuthenticated && mode === 'client');
  // 구독을 매번 새로 걸지 않도록 최신 값은 ref로 읽는다
  const viewRef = useRef({customerFacing, isAuthenticated, mode, storeCode});
  viewRef.current = {customerFacing, isAuthenticated, mode, storeCode};

  useEffect(() => {
    if (!ownerUid || customerFacing) return;
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;
    registerPushToken().then(unsub => {
      if (cancelled) unsub?.();
      else unsubscribe = unsub;
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [ownerUid, customerFacing]);

  /** 요청이 온 매장의 관리자 화면으로 들어간다 (스위처의 enterMode와 같은 전환) */
  const openStore = useCallback(
    (code: string, name: string | null) => {
      if (viewRef.current.customerFacing) return;
      initStoreCode(code);
      setStoreName(name);
      setMode('supervisor');
      setIsAuthenticated(true);
    },
    [initStoreCode, setStoreName, setMode, setIsAuthenticated],
  );

  // 알림을 눌러 앱이 열린 경우. 꺼진 상태에서 열렸으면 세션 복원이 끝난 뒤에
  // 처리해야 하므로(복원이 매장 상태를 덮어쓴다) 일단 담아둔다.
  const [tapped, setTapped] = useState<ReturnType<typeof giveRequestOf>>(null);

  useEffect(() => {
    const messaging = getMessaging();
    getInitialNotification(messaging).then(m => setTapped(giveRequestOf(m)));
    return onNotificationOpenedApp(messaging, m => setTapped(giveRequestOf(m)));
  }, []);

  useEffect(() => {
    if (!tapped || isLoading || !ownerUid) return;
    openStore(tapped.storeCode, tapped.storeName);
    setTapped(null);
  }, [tapped, isLoading, ownerUid, openStore]);

  useEffect(() => {
    return onMessage(getMessaging(), message => {
      const view = viewRef.current;
      if (view.customerFacing) return;

      const request = giveRequestOf(message);
      if (
        request &&
        view.isAuthenticated &&
        view.mode === 'supervisor' &&
        view.storeCode === request.storeCode
      ) {
        return; // 지금 보고 있는 매장 — 적립 시트가 이미 떴다
      }

      const {title, body} = message.notification ?? {};
      if (!title && !body) return;
      Toast.show({
        type: 'info',
        text1: title ?? body,
        text2: title ? body : undefined,
        onPress: request
          ? () => {
              Toast.hide();
              openStore(request.storeCode, request.storeName);
            }
          : undefined,
      });
    });
  }, [openStore]);
};

export default usePushNotifications;
