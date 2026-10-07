import './gesture-handler.native';
import React, {useEffect} from 'react';

import {NavigationContainer} from '@react-navigation/native';
import {BottomSheetModalProvider} from '@gorhom/bottom-sheet';

import Toast, {BaseToast, ToastConfig} from 'react-native-toast-message';

import {AuthProvider, ThemeProvider} from './src/contexts';
import RootNavigator from './src/navigation/RootNavigator';
import MyCustomToast from './src/components/MyCustomToast';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {configureGoogle} from './src/services/auth';
import {usePushNotifications} from './src/hooks';

// Custom ToastConfig
const toastConfig: ToastConfig = {
  success: (props: any) => <BaseToast {...props} />,
  error: (props: any) => <BaseToast {...props} />,
  info: (props: any) => <BaseToast {...props} />,
  custom_type: (props: any) => <MyCustomToast {...props} />,
};

function App(): React.JSX.Element {
  // 구글 OAuth는 signIn 전에 반드시 configure가 선행되어야 한다. 앱 시작 시 1회.
  useEffect(() => {
    configureGoogle().catch(() => {});
  }, []);
  usePushNotifications();

  return (
    <GestureHandlerRootView style={{flex: 1}}>
      <BottomSheetModalProvider>
        <NavigationContainer
        theme={{
          dark: false,
          colors: {
            primary: '#FF6B6B',
            background: '#FFFFFF',
            card: '#FFFFFF',
            text: '#000000',
            border: '#E5E5E5',
            notification: '#FF6B6B',
          },
          fonts: {
            regular: {
              fontFamily: 'Pretendard-Regular',
              fontWeight: 'normal',
            },
            medium: {
              fontFamily: 'Pretendard-Medium',
              fontWeight: 'normal',
            },
            bold: {
              fontFamily: 'Pretendard-Bold',
              fontWeight: 'normal',
            },
            heavy: {
              fontFamily: 'Pretendard-ExtraBold',
              fontWeight: 'normal',
            },
          },
        }}>
          <RootNavigator />
        </NavigationContainer>
        <Toast config={toastConfig} />
      </BottomSheetModalProvider>
    </GestureHandlerRootView>
  );
}

export default function RootApp() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </AuthProvider>
  );
}
