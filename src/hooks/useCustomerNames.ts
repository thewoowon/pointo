import {useCallback, useEffect, useState} from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  setDoc,
} from '@react-native-firebase/firestore';

/** 이름 길이 상한. 보안 규칙(customerNames)과 같은 값이어야 한다. */
export const CUSTOMER_NAME_MAX = 20;

const EMPTY = new Map<string, string>();

/**
 * 점주가 손님에게 붙인 이름 (전화번호 → 이름). 관리자 전용.
 *
 * 골프장처럼 단골을 이름으로 기억하는 매장에서 "010 **** 5678"만으로는 누가
 * 누군지 모른다는 요청(TAB GOLF)에서 왔다. 손님 입력은 그대로 번호다 — 이름은
 * 겹치고 남이 알기 쉬워서 적립 키가 될 수 없다. 여기 이름은 표시와 검색용일 뿐이다.
 *
 * users 문서가 아니라 `stores/{code}/customerNames/{phone}`에 둔다. users는
 * 키오스크 익명 세션에 단건 조회가 열려 있어 이름이 새어나가기 때문이다.
 *
 * 여러 화면이 동시에 구독해도 Firestore SDK가 같은 쿼리의 리스너를 하나로
 * 합쳐 주므로 읽기 비용이 화면 수만큼 늘지 않는다.
 */
const useCustomerNames = (storeCode?: string | null) => {
  const [names, setNames] = useState<Map<string, string>>(EMPTY);

  useEffect(() => {
    if (!storeCode) {
      setNames(EMPTY);
      return;
    }
    const ref = collection(getFirestore(), 'stores', storeCode, 'customerNames');
    return onSnapshot(
      ref,
      snap => {
        const next = new Map<string, string>();
        snap.forEach(d => {
          const name = d.data()?.name;
          if (typeof name === 'string' && name) next.set(d.id, name);
        });
        setNames(next);
      },
      error => console.error('Error watching customer names:', error),
    );
  }, [storeCode]);

  /** 빈 문자열이면 이름을 지운다. 실패하면 false. */
  const saveName = useCallback(
    async (phone: string, raw: string): Promise<boolean> => {
      if (!storeCode) return false;
      const ref = doc(getFirestore(), 'stores', storeCode, 'customerNames', phone);
      const name = raw.trim().slice(0, CUSTOMER_NAME_MAX);
      try {
        if (name) {
          await setDoc(ref, {name, updatedAt: new Date().toISOString()});
        } else {
          await deleteDoc(ref);
        }
        return true;
      } catch (error) {
        console.error('Error saving customer name:', error);
        return false;
      }
    },
    [storeCode],
  );

  return {names, saveName};
};

export default useCustomerNames;
