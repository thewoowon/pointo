import React, {useMemo} from 'react';
import {Image, Modal, Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useTheme} from '../../hooks';
import type {Theme} from '../../theme';

const SEEN_KEY = '@pointo_phone_handoff_seen';

/** 이 기기에서 아직 안 봤으면 true. 한 번 보면 다시 띄우지 않는다. */
export const shouldShowPhoneHandoff = async (): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(SEEN_KEY)) !== '1';
  } catch {
    return false;
  }
};

const markSeen = async () => {
  try {
    await AsyncStorage.setItem(SEEN_KEY, '1');
  } catch {}
};

/**
 * 기기를 고객 전용으로 고정하는 순간의 안내.
 *
 * 카운터 태블릿을 손님용으로 내주면 점주는 손님 요청을 볼 화면이 없어진다.
 * 적립 요청 알림이 그 빈자리를 채우는데, 알림은 **점주 폰**에서 받아야 한다 —
 * 지금 손에 든 이 기기는 방금 손님용이 됐고 푸시 등록도 풀렸다. 그래서 여기서는
 * 권한을 묻지 않고 "폰에서 같은 계정으로 로그인하세요"만 알려준다.
 */
const PhoneHandoffModal = ({
  visible,
  email,
  onConfirm,
}: {
  visible: boolean;
  email: string | null;
  onConfirm: () => void;
}) => {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();

  const handleConfirm = async () => {
    await markSeen();
    onConfirm();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={handleConfirm}>
      <View style={styles.backdrop}>
        <View
          style={[styles.card, {marginBottom: Math.max(insets.bottom, 16)}]}>
          <Image
            source={require('../../assets/images/app-push.png')}
            style={styles.illust}
            resizeMode="contain"
          />
          <Text style={styles.title}>손님 요청은 폰으로 받아보세요</Text>
          <Text style={styles.body}>
            이 기기는 이제 손님용이에요.{'\n'}
            사장님 폰에서 포인토에 로그인하면{'\n'}
            손님이 적립을 요청할 때 알려드려요.
          </Text>
          {email ? <Text style={styles.email}>{email}</Text> : null}
          <Pressable
            onPress={handleConfirm}
            style={({pressed}) => [styles.button, pressed && styles.pressed]}>
            <Text style={styles.buttonLabel}>확인</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (t: Theme) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      justifyContent: 'flex-end',
      alignItems: 'center',
      paddingHorizontal: 16,
    },
    card: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: t.color.surface.normal.bg1,
      borderRadius: 24,
      paddingTop: 24,
      paddingHorizontal: 20,
      paddingBottom: 20,
      alignItems: 'center',
    },
    illust: {width: 220, height: 220 / (1422 / 1212), marginBottom: 16},
    title: {
      fontSize: 20,
      lineHeight: 28,
      fontFamily: t.font.semibold,
      color: t.color.texticon.onNormal.highestemp,
      textAlign: 'center',
      letterSpacing: -0.5,
    },
    body: {
      marginTop: 8,
      fontSize: 15,
      lineHeight: 23,
      fontFamily: t.font.regular,
      color: t.color.texticon.onNormal.midemp,
      textAlign: 'center',
      letterSpacing: -0.3,
    },
    email: {
      marginTop: 12,
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 8,
      overflow: 'hidden',
      backgroundColor: t.color.surface.normal.container10,
      fontSize: 14,
      fontFamily: t.font.semibold,
      color: t.color.texticon.onNormal.highemp,
    },
    button: {
      marginTop: 24,
      alignSelf: 'stretch',
      height: 56,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: t.color.surface.brand.primary,
    },
    pressed: {backgroundColor: t.palette.blue[600]},
    buttonLabel: {
      fontSize: 16,
      fontFamily: t.font.semibold,
      letterSpacing: -0.4,
      color: t.color.texticon.onBrand.onPrimary,
    },
  });

export default PhoneHandoffModal;
