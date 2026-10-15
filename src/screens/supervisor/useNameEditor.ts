import {useEffect, useState} from 'react';
import {useAuth, useCustomerNames} from '../../hooks';

/**
 * 손님 이름 인라인 편집 상태. 고객정보 상세(적립 화면)와 적립내역 상세가 같이 쓴다.
 * 두 패널은 스타일 체계가 달라서 마크업은 각자 그리고, 상태와 저장만 여기서 공유한다.
 */
export function useNameEditor(phone: string) {
  const {storeCode} = useAuth();
  const {names, saveName} = useCustomerNames(storeCode);
  const name = names.get(phone) ?? '';

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  // 다른 손님으로 바뀌면 편집 중이던 것은 버린다
  useEffect(() => setEditing(false), [phone]);

  const start = () => {
    setDraft(name);
    setEditing(true);
  };

  const cancel = () => setEditing(false);

  const commit = async () => {
    if (saving) return;
    if (draft.trim() === name) {
      setEditing(false);
      return;
    }
    setSaving(true);
    const ok = await saveName(phone, draft);
    setSaving(false);
    if (ok) setEditing(false);
  };

  return {name, editing, draft, setDraft, saving, start, cancel, commit};
}
