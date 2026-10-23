import {useEffect, useState} from 'react';
import {doc, getFirestore, onSnapshot} from '@react-native-firebase/firestore';
import {useAuth, useFirestore, useStoreConfig} from '../../hooks';
import {toStoreUser} from '../../utils/coupons';

/**
 * 손님 한 명의 보유 현황(쿠폰·스탬프·포인트)을 실시간으로 본다.
 *
 * 적립내역 상세는 로그 한 건에서 출발해서 users 문서를 따로 들고 있지 않다.
 * 태블릿은 패널이 상주하니 그 사이 적립이 일어날 수 있어 한 번 읽기가 아니라 구독한다.
 *
 * user는 아직 못 읽었거나 문서가 없으면 null이다 (삭제된 손님의 옛 로그도 목록에 남는다).
 */
export function useCustomerBalance(phone: string) {
  const {storeCode} = useAuth();
  const storeConfig = useStoreConfig(storeCode);
  const {resolveUserDocId} = useFirestore(storeCode);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    setUser(null);
    if (!phone) return;

    let unsubscribe: (() => void) | null = null;
    let cancelled = false;

    resolveUserDocId(phone)
      .then(docId => {
        if (cancelled) return;
        unsubscribe = onSnapshot(
          doc(getFirestore(), 'users', docId),
          snap => {
            const data = snap.exists ? snap.data() : undefined;
            setUser(data ? toStoreUser(data, storeConfig) : null);
          },
          error => console.error('Error watching customer balance:', error),
        );
      })
      .catch(error => console.error('Error resolving customer doc:', error));

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
    // storeConfig가 늦게 도착하면 쿠폰 키를 다시 매핑해야 해서 재구독한다 (useGivePoint와 같은 이유).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, storeConfig]);

  return {user, storeConfig};
}
