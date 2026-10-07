/**
 * @format
 */

import {AppRegistry} from 'react-native';
import App from './App';
import {name as appName} from './app.json';
import {initializeAppCheck} from './src/services/appCheck';
import {
  getMessaging,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';

// App Check는 Firestore/Auth 첫 요청보다 먼저 시작되어야 한다. 컴포넌트의
// useEffect는 이미 늦을 수 있어(AuthContext가 마운트 즉시 세션을 복원한다)
// 엔트리에서 건다. await하지 않는 이유는 초기화 실패로 앱 부팅을 막지 않기 위함.
initializeAppCheck();

// 앱이 꺼져 있을 때 온 알림은 OS가 띄운다. 여기서 할 일은 없지만, 핸들러가
// 없으면 안드로이드가 백그라운드 메시지마다 경고를 남기므로 빈 핸들러를 건다.
setBackgroundMessageHandler(getMessaging(), async () => {});

AppRegistry.registerComponent(appName, () => App);
