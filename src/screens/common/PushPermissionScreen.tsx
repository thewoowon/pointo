import React, {useMemo, useState} from 'react';
import {
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useLayoutMode, useTheme} from '../../hooks';
import {NewXIcon} from '../../components/Icons';
import {
  getPushPermission,
  markPushPrimerSeen,
  openNotificationSettings,
  registerPushToken,
  requestPushPermission,
} from '../../services/push';
import type {Theme} from '../../theme';

/** 일러스트 원본 비율 (app-push.png 1422×1212) */
const ILLUST_RATIO = 1422 / 1212;
/** 태블릿에서 버튼·일러스트가 넓게 퍼지지 않도록 묶는 폭 (시안 기준) */
const CONTENT_MAX_WIDTH = 342;
const ILLUST_MAX_WIDTH = 400;

type Next = {name: string; params?: object};

/**
 * 알림 권한 안내.
 *
 * OS 권한 팝업은 맥락 없이 뜨면 거절되기 쉽고, iOS는 한 번 거절하면 앱에서
 * 다시 물을 수 없다. 그래서 "무엇을 알려주는지"를 먼저 보여주고, 점주가
 * '알림 받기'를 눌렀을 때만 팝업을 띄운다.
 *
 * 들어오는 길은 둘이다.
 *   - 매장 등록 완료 직후 (`next`로 다음 화면을 받는다)
 *   - 기존 점주가 내 매장에 처음 들어왔을 때 한 번 (`next` 없음 → 뒤로)
 */
const PushPermissionScreen = ({navigation, route}: any) => {
  const next: Next | undefined = route?.params?.next;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const {width} = useLayoutMode();
  const [busy, setBusy] = useState(false);

  const illustWidth = Math.min(width - 40, ILLUST_MAX_WIDTH);

  const leave = async () => {
    await markPushPrimerSeen();
    if (next) navigation.navigate(next.name, next.params);
    else navigation.goBack();
  };

  const handleAllow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // 예전에 거절한 기기는 팝업이 다시 뜨지 않는다 — 설정 앱으로 보낸다
      if ((await getPushPermission()) === 'denied') {
        openNotificationSettings();
      } else if (await requestPushPermission()) {
        await registerPushToken();
      }
    } finally {
      setBusy(false);
      await leave();
    }
  };

  return (
    <View
      style={[
        styles.container,
        {paddingTop: insets.top, paddingBottom: insets.bottom},
      ]}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Pressable onPress={leave} hitSlop={10} accessibilityLabel="닫기">
          <NewXIcon width={22} height={22} />
        </Pressable>
      </View>

      <View style={styles.body}>
        <Text style={styles.title}>
          {'앱을 보고 있지 않을 때\n고객 요청을 알려드려요.'}
        </Text>
        <Text style={styles.subtitle}>
          메시지 수신을 위해 알림 요청을 허용해주세요.
        </Text>
        <Image
          source={require('../../assets/images/app-push.png')}
          style={{width: illustWidth, height: illustWidth / ILLUST_RATIO}}
          resizeMode="contain"
        />
      </View>

      <View style={styles.footer}>
        <Pressable
          onPress={handleAllow}
          disabled={busy}
          style={({pressed}) => [
            styles.button,
            styles.primary,
            pressed && styles.primaryPressed,
          ]}>
          <Text style={[styles.label, styles.primaryLabel]}>알림 받기</Text>
        </Pressable>
        <Pressable
          onPress={leave}
          disabled={busy}
          style={({pressed}) => [
            styles.button,
            styles.secondary,
            pressed && styles.secondaryPressed,
          ]}>
          <Text style={[styles.label, styles.secondaryLabel]}>
            알림 받지 않기
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const createStyles = (t: Theme) =>
  StyleSheet.create({
    container: {flex: 1, backgroundColor: t.color.surface.normal.bg1},
    header: {height: 44, justifyContent: 'center', paddingHorizontal: 20},
    body: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 20,
    },
    title: {
      fontSize: 22,
      lineHeight: 31,
      fontFamily: t.font.semibold,
      color: t.color.texticon.onNormal.highestemp,
      textAlign: 'center',
      letterSpacing: -0.5,
    },
    subtitle: {
      marginTop: 8,
      marginBottom: 24,
      fontSize: 14,
      fontFamily: t.font.regular,
      color: t.color.texticon.onNormal.highemp,
      textAlign: 'center',
      letterSpacing: -0.3,
    },
    footer: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH + 40,
      alignSelf: 'center',
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 16,
      gap: 8,
    },
    button: {
      height: 56,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
    },
    primary: {backgroundColor: t.color.surface.brand.primary},
    primaryPressed: {backgroundColor: t.palette.blue[600]},
    secondary: {backgroundColor: t.color.surface.normal.container10},
    secondaryPressed: {backgroundColor: t.palette.slate[200]},
    label: {fontSize: 16, fontFamily: t.font.semibold, letterSpacing: -0.4},
    primaryLabel: {color: t.color.texticon.onBrand.onPrimary},
    secondaryLabel: {color: t.color.texticon.onNormal.primary},
  });

export default PushPermissionScreen;
