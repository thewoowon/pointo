import React, {useEffect, useMemo, useState} from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useAuth, useFirestore, useStoreConfig, useTheme} from '../../hooks';
import type {Theme} from '../../theme';
import {
  bpsToPctLabel,
  calcPointsFromAmount,
  validateRatePct,
} from '../../utils/reward';
import {IDLE_LINE_MAX, autoIdleLines} from '../../utils/idleMessage';

/** 적립률 예시에 쓰는 결제 금액. 사장님이 실제로 든 숫자를 그대로 쓴다. */
const RATE_EXAMPLE_AMOUNT = 12_000;

// styles에 바인딩한 서브컴포넌트를 한 번만 생성 (컴포넌트 안 useMemo에서 호출).
// 렌더마다 재정의하지 않으므로 Field 내부 TextInput 포커스가 유지된다.
type Styles = ReturnType<typeof createStyles>;

const createSubComponents = (styles: Styles) => {
  const Section = ({
    title,
    children,
  }: {
    title: string;
    children: React.ReactNode;
  }) => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );

  const Field = ({
    label,
    value,
    onChangeText,
    keyboardType = 'default',
    placeholder,
    maxLength,
  }: {
    label: string;
    value: string;
    onChangeText: (text: string) => void;
    keyboardType?: 'default' | 'numeric' | 'email-address';
    placeholder?: string;
    maxLength?: number;
  }) => (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholder={placeholder}
        maxLength={maxLength}
      />
    </View>
  );

  return {Section, Field};
};

const StoreSettingsScreen = ({navigation}: any) => {
  const theme = useTheme();
  const c = theme.color;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const {Section, Field} = useMemo(() => createSubComponents(styles), [styles]);
  const {storeCode} = useAuth();
  const storeConfig = useStoreConfig(storeCode);
  const {updateStoreConfig} = useFirestore(storeCode);

  const [storeMode, setStoreMode] = useState<'stamp' | 'point'>(storeConfig.mode);
  const [stampsPerCoupon, setStampsPerCoupon] = useState(
    String(storeConfig.stampsPerCoupon),
  );
  const [sessionTimeout, setSessionTimeout] = useState(
    String(storeConfig.sessionTimeoutSeconds),
  );
  const [giveRequestPush, setGiveRequestPush] = useState(
    storeConfig.giveRequestPush,
  );
  const [idleTimeout, setIdleTimeout] = useState(
    String(storeConfig.idleTimeoutMs / 1000),
  );
  const [couponExpiryDays, setCouponExpiryDays] = useState(
    String(storeConfig.couponExpiryDays ?? 180),
  );
  const [companyName, setCompanyName] = useState(storeConfig.companyName);
  const [contactEmail, setContactEmail] = useState(storeConfig.contactEmail);
  const [guideLine0, setGuideLine0] = useState(storeConfig.guideLines[0] ?? '');
  const [guideLine1, setGuideLine1] = useState(storeConfig.guideLines[1] ?? '');
  const [idleLine0, setIdleLine0] = useState(storeConfig.idleLines?.[0] ?? '');
  const [idleLine1, setIdleLine1] = useState(storeConfig.idleLines?.[1] ?? '');
  const [couponMode, setCouponMode] = useState<'single' | 'double'>(
    storeConfig.couponTypes.length >= 2 ? 'double' : 'single',
  );
  const [couponNames, setCouponNames] = useState<Record<string, string>>(
    Object.fromEntries(storeConfig.couponTypes.map(ct => [ct.id, ct.name])),
  );
  const [pointPresets, setPointPresets] = useState<PointPreset[]>(
    storeConfig.pointPresets ?? [],
  );
  const [pointUnit, setPointUnit] = useState(storeConfig.pointUnit ?? '원');
  const [pointEarnMode, setPointEarnMode] = useState<'manual' | 'rate'>(
    storeConfig.pointEarnMode ?? 'manual',
  );
  const [rewardRatePct, setRewardRatePct] = useState(
    storeConfig.rewardRateBps ? bpsToPctLabel(storeConfig.rewardRateBps) : '',
  );
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetPoints, setNewPresetPoints] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setStoreMode(storeConfig.mode);
    setStampsPerCoupon(String(storeConfig.stampsPerCoupon));
    setSessionTimeout(String(storeConfig.sessionTimeoutSeconds));
    setIdleTimeout(String(storeConfig.idleTimeoutMs / 1000));
    setGiveRequestPush(storeConfig.giveRequestPush);
    setCouponExpiryDays(String(storeConfig.couponExpiryDays ?? 180));
    setCompanyName(storeConfig.companyName);
    setContactEmail(storeConfig.contactEmail);
    setGuideLine0(storeConfig.guideLines[0] ?? '');
    setGuideLine1(storeConfig.guideLines[1] ?? '');
    setIdleLine0(storeConfig.idleLines?.[0] ?? '');
    setIdleLine1(storeConfig.idleLines?.[1] ?? '');
    setCouponMode(storeConfig.couponTypes.length >= 2 ? 'double' : 'single');
    setCouponNames(
      Object.fromEntries(storeConfig.couponTypes.map(ct => [ct.id, ct.name])),
    );
    setPointPresets(storeConfig.pointPresets ?? []);
    setPointUnit(storeConfig.pointUnit ?? '원');
    setPointEarnMode(storeConfig.pointEarnMode ?? 'manual');
    setRewardRatePct(
      storeConfig.rewardRateBps ? bpsToPctLabel(storeConfig.rewardRateBps) : '',
    );
  }, [storeConfig]);

  const handleAddPreset = () => {
    const name = newPresetName.trim();
    const pts = parseInt(newPresetPoints, 10);
    if (!name) {
      Alert.alert('입력 오류', '프리셋 이름을 입력해주세요.');
      return;
    }
    if (isNaN(pts) || pts < 1) {
      Alert.alert('입력 오류', '포인트는 1 이상이어야 합니다.');
      return;
    }
    const id = `preset_${Date.now()}`;
    setPointPresets(prev => [...prev, {id, name, points: pts}]);
    setNewPresetName('');
    setNewPresetPoints('');
  };

  const handleRemovePreset = (id: string) => {
    setPointPresets(prev => prev.filter(p => p.id !== id));
  };

  /**
   * 적립률을 입력하는 동안 실제 금액으로 환산해 보여준다.
   *
   * 사장님에게 "2%"는 감이 안 오는 숫자다. "12,000원이면 240원"이라고 해야
   * 높은지 낮은지 판단이 선다 — 이 줄이 이 섹션에서 제일 중요한 부분이다.
   */
  const rateExample = useMemo(() => {
    const rate = validateRatePct(rewardRatePct);
    if (!rate.ok) return '적립률을 입력하면 예시가 나타납니다.';
    const points = calcPointsFromAmount(RATE_EXAMPLE_AMOUNT, rate.bps);
    return `${RATE_EXAMPLE_AMOUNT.toLocaleString()}${pointUnit} 결제 → ${points.toLocaleString()}${pointUnit} 적립`;
  }, [rewardRatePct, pointUnit]);

  /**
   * 운영 모드 전환 안내. 잔액은 모드별 필드(stamps/points)로 분리돼 있어서
   * 전환 자체는 되돌릴 수 있지만, 고객이 보던 화면이 통째로 바뀌는 조작이라
   * 무엇이 멈추고 무엇이 보관되는지 한 번 짚고 넘어간다.
   */
  const confirmModeChange = (next: 'stamp' | 'point'): Promise<boolean> =>
    new Promise(resolve => {
      const body =
        next === 'point'
          ? [
              '고객 화면이 스탬프 카드에서 포인트 잔액으로 바뀝니다.',
              '',
              '• 고객이 가진 쿠폰은 보관되지만 사용 처리할 수 없습니다. 스탬프 모드로 되돌리면 다시 쓸 수 있고, 그동안에도 유효기간은 계속 흐릅니다.',
              '• 스탬프 적립과 등급 상승이 멈춥니다.',
              '• 모아둔 스탬프는 그대로 보관됩니다. 포인트와 섞이지 않습니다.',
            ].join('\n')
          : [
              '고객 화면이 포인트 잔액에서 스탬프 카드로 바뀝니다.',
              '',
              '• 고객의 포인트 잔액은 그대로 보관되며, 포인트 모드로 되돌리면 복구됩니다.',
              '• 포인트 적립과 사용을 할 수 없게 됩니다.',
              '• 스탬프는 이전에 모아둔 값부터 이어서 시작합니다.',
            ].join('\n');

      Alert.alert(
        next === 'point' ? '포인트 적립으로 전환할까요?' : '스탬프 카드로 전환할까요?',
        body,
        [
          {text: '취소', style: 'cancel', onPress: () => resolve(false)},
          {text: '전환', style: 'destructive', onPress: () => resolve(true)},
        ],
        {cancelable: true, onDismiss: () => resolve(false)},
      );
    });

  // 자리표시자로 보여줄 자동 문구. 저장 전 입력값(쿠폰 이름·스탬프 수·적립률)을
  // 따라가야 "비워두면 이렇게 나와요"가 거짓말이 되지 않는다.
  const autoIdle = autoIdleLines({
    ...storeConfig,
    mode: storeMode,
    stampsPerCoupon: parseInt(stampsPerCoupon, 10) || storeConfig.stampsPerCoupon,
    couponTypes: storeConfig.couponTypes.map(ct => ({
      ...ct,
      name: couponNames[ct.id] ?? ct.name,
    })),
    pointEarnMode,
    rewardRateBps: (() => {
      const rate = validateRatePct(rewardRatePct);
      return rate.ok ? rate.bps : storeConfig.rewardRateBps;
    })(),
  });

  const handleSave = async () => {
    const st = parseInt(sessionTimeout, 10);
    const it = parseInt(idleTimeout, 10);

    if (isNaN(st) || st < 10) {
      Alert.alert('입력 오류', '세션 유지 시간은 10초 이상이어야 합니다.');
      return;
    }
    if (isNaN(it) || it < 5) {
      Alert.alert('입력 오류', '대기화면 전환 시간은 5초 이상이어야 합니다.');
      return;
    }

    // 스탬프 모드 전용 검증 + 쿠폰 타입 결정
    let spc = storeConfig.stampsPerCoupon;
    let newCouponTypes = storeConfig.couponTypes;
    let newCouponSequence = storeConfig.couponSequence;

    if (storeMode === 'stamp') {
      spc = parseInt(stampsPerCoupon, 10);
      if (isNaN(spc) || spc < 1) {
        Alert.alert('입력 오류', '쿠폰당 스탬프 수는 1 이상이어야 합니다.');
        return;
      }

      if (couponMode === 'single') {
        const id = storeConfig.couponTypes[0]?.id ?? 'coupon_a';
        newCouponTypes = [{
          id,
          name: couponNames[id] ?? '무료 쿠폰',
          description: '무료 쿠폰이 한장 생겨요!',
        }];
        newCouponSequence = [id];
      } else {
        const idA = storeConfig.couponTypes[0]?.id ?? 'coupon_a';
        const idB = storeConfig.couponTypes[1]?.id ?? 'coupon_b';
        newCouponTypes = [
          {
            id: idA,
            name: couponNames[idA] ?? '쿠폰 A',
            description: '무료 쿠폰이 한장 생겨요!',
          },
          {
            id: idB,
            name: couponNames[idB] ?? '쿠폰 B',
            description: '무료 쿠폰이 한장 생겨요!',
          },
        ];
        newCouponSequence = [idA, idB];
      }
    }

    const ced = parseInt(couponExpiryDays, 10);
    if (isNaN(ced) || ced < 0) {
      Alert.alert('입력 오류', '쿠폰 유효기간은 0 이상이어야 합니다. (0 = 무기한)');
      return;
    }

    // 적립률은 rate 모드일 때만 본다. manual로 돌려놨는데 옛 입력값 때문에
    // 저장이 막히면 사장님 입장에선 이유를 알 수 없다.
    let rewardRateBps = storeConfig.rewardRateBps ?? 0;
    if (storeMode === 'point' && pointEarnMode === 'rate') {
      const rate = validateRatePct(rewardRatePct);
      if (!rate.ok) {
        Alert.alert('입력 오류', rate.message);
        return;
      }
      rewardRateBps = rate.bps;
    }

    const updatedConfig: StoreConfig = {
      ...storeConfig,
      mode: storeMode,
      stampsPerCoupon: spc,
      couponExpiryDays: ced,
      sessionTimeoutSeconds: st,
      idleTimeoutMs: it * 1000,
      giveRequestPush,
      companyName,
      contactEmail,
      guideLines: [guideLine0, guideLine1].filter(l => l.length > 0),
      idleLines: [idleLine0, idleLine1].map(l => l.trim()).filter(Boolean),
      couponTypes: newCouponTypes,
      couponSequence: newCouponSequence,
      levelIncrementOn: newCouponSequence[0],
      pointPresets,
      pointUnit,
      pointEarnMode,
      rewardRateBps,
    };

    // 검증을 전부 통과한 뒤에 묻는다 — 확인을 누르고 나서 입력 오류로 막히면
    // 방금 한 결정이 무의미해진다.
    if (storeMode !== storeConfig.mode) {
      const ok = await confirmModeChange(storeMode);
      if (!ok) return;
    }

    setIsSaving(true);
    try {
      await updateStoreConfig(updatedConfig);
      Alert.alert('저장 완료', '설정이 반영되었습니다.');
    } catch (error) {
      console.error('Error saving config:', error);
      Alert.alert('저장 실패', '설정 저장 중 오류가 발생했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={c.surface.normal.bg1} translucent={false} />
      <SafeAreaView style={styles.safeArea}>
        {/* 헤더 — Switcher 기준 (투명 · 중앙 타이틀) */}
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => navigation.goBack()} hitSlop={8}>
            <Text style={styles.backText}>뒤로</Text>
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>매장 설정</Text>
          </View>
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}>

          {/* ── 운영 모드 선택 ── */}
          <Section title="운영 모드">
            <View style={styles.field}>
              <View style={styles.segmentContainer}>
                <Pressable
                  onPress={() => setStoreMode('stamp')}
                  style={[
                    styles.segmentButton,
                    storeMode === 'stamp' && styles.segmentActive,
                  ]}>
                  <Text style={[
                    styles.segmentText,
                    storeMode === 'stamp' && styles.segmentTextActive,
                  ]}>스탬프 카드</Text>
                </Pressable>
                <Pressable
                  onPress={() => setStoreMode('point')}
                  style={[
                    styles.segmentButton,
                    storeMode === 'point' && styles.segmentActive,
                  ]}>
                  <Text style={[
                    styles.segmentText,
                    storeMode === 'point' && styles.segmentTextActive,
                  ]}>포인트 적립</Text>
                </Pressable>
              </View>
              <Text style={styles.segmentHint}>
                {storeMode === 'stamp'
                  ? '스탬프를 모아 쿠폰으로 교환하는 방식입니다.'
                  : '포인트(적립금)를 직접 적립하고 사용하는 방식입니다.'}
              </Text>
            </View>
          </Section>

          {/* ── 스탬프 모드 전용 섹션 ── */}
          {storeMode === 'stamp' && (
            <>
              <Section title="스탬프 시스템">
                <Field
                  label="쿠폰당 스탬프 수"
                  value={stampsPerCoupon}
                  onChangeText={setStampsPerCoupon}
                  keyboardType="numeric"
                  placeholder="10"
                />
              </Section>

              <Section title="쿠폰 설정">
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>쿠폰 모드</Text>
                  <View style={styles.segmentContainer}>
                    <Pressable
                      onPress={() => setCouponMode('single')}
                      style={[
                        styles.segmentButton,
                        couponMode === 'single' && styles.segmentActive,
                      ]}>
                      <Text style={[
                        styles.segmentText,
                        couponMode === 'single' && styles.segmentTextActive,
                      ]}>싱글 (1종류)</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setCouponMode('double');
                        const idB = storeConfig.couponTypes[1]?.id ?? 'coupon_b';
                        if (!couponNames[idB]) {
                          setCouponNames(prev => ({...prev, [idB]: '쿠폰 B'}));
                        }
                      }}
                      style={[
                        styles.segmentButton,
                        couponMode === 'double' && styles.segmentActive,
                      ]}>
                      <Text style={[
                        styles.segmentText,
                        couponMode === 'double' && styles.segmentTextActive,
                      ]}>더블 (2종류 교차)</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.segmentHint}>
                    {couponMode === 'single'
                      ? '스탬프를 모을 때마다 같은 쿠폰이 발급됩니다.'
                      : '스탬프를 모을 때마다 두 종류의 쿠폰이 번갈아 발급됩니다.'}
                  </Text>
                </View>
                <Field
                  label="쿠폰 1 이름"
                  value={couponNames[storeConfig.couponTypes[0]?.id ?? 'coupon_a'] ?? ''}
                  onChangeText={text => {
                    const id = storeConfig.couponTypes[0]?.id ?? 'coupon_a';
                    setCouponNames(prev => ({...prev, [id]: text}));
                  }}
                  placeholder="무료 쿠폰"
                />
                {couponMode === 'double' && (
                  <Field
                    label="쿠폰 2 이름"
                    value={couponNames[storeConfig.couponTypes[1]?.id ?? 'coupon_b'] ?? ''}
                    onChangeText={text => {
                      const id = storeConfig.couponTypes[1]?.id ?? 'coupon_b';
                      setCouponNames(prev => ({...prev, [id]: text}));
                    }}
                    placeholder="쿠폰 B"
                  />
                )}
                <Field
                  label="쿠폰 유효기간 (일)"
                  value={couponExpiryDays}
                  onChangeText={setCouponExpiryDays}
                  keyboardType="numeric"
                  placeholder="180"
                />
                <Text style={styles.segmentHint}>
                  {parseInt(couponExpiryDays, 10) === 0
                    ? '쿠폰 유효기간이 없습니다. (무기한)'
                    : `쿠폰 발급일로부터 ${couponExpiryDays}일 후 만료됩니다.`}
                </Text>
              </Section>
            </>
          )}

          {/* ── 포인트 모드 전용 섹션 ── */}
          {storeMode === 'point' && (
            <>
              <Section title="적립 방식">
                <View style={styles.field}>
                  <View style={styles.segmentContainer}>
                    <Pressable
                      onPress={() => setPointEarnMode('manual')}
                      style={[
                        styles.segmentButton,
                        pointEarnMode === 'manual' && styles.segmentActive,
                      ]}>
                      <Text
                        style={[
                          styles.segmentText,
                          pointEarnMode === 'manual' && styles.segmentTextActive,
                        ]}>
                        포인트 직접 입력
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setPointEarnMode('rate')}
                      style={[
                        styles.segmentButton,
                        pointEarnMode === 'rate' && styles.segmentActive,
                      ]}>
                      <Text
                        style={[
                          styles.segmentText,
                          pointEarnMode === 'rate' && styles.segmentTextActive,
                        ]}>
                        결제 금액 비례
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <Text style={styles.segmentHint}>
                  {pointEarnMode === 'manual'
                    ? '적립할 포인트를 직원이 직접 입력합니다.'
                    : '결제 금액만 입력하면 적립률을 곱해 자동으로 계산합니다.'}
                </Text>

                {pointEarnMode === 'rate' && (
                  <>
                    <Field
                      label="적립률 (%)"
                      value={rewardRatePct}
                      onChangeText={setRewardRatePct}
                      keyboardType="numeric"
                      placeholder="2"
                    />
                    <Text style={styles.rateExample}>{rateExample}</Text>
                  </>
                )}
              </Section>

              <Section title="포인트 단위">
                <Field
                  label="단위 표시"
                  value={pointUnit}
                  onChangeText={setPointUnit}
                  placeholder="원"
                />
                <Text style={styles.segmentHint}>
                  고객에게 표시되는 포인트 단위입니다. (예: 원, P, 점)
                </Text>
              </Section>

              {pointEarnMode === 'manual' && (
              <Section title="포인트 프리셋">
                <Text style={styles.segmentHint}>
                  자주 사용하는 포인트를 미리 등록하면 한 번의 터치로 적립할 수 있습니다.
                </Text>

                {pointPresets.map(preset => (
                  <View key={preset.id} style={styles.presetRow}>
                    <View style={styles.presetInfo}>
                      <Text style={styles.presetName}>{preset.name}</Text>
                      <Text style={styles.presetPoints}>
                        {preset.points.toLocaleString()}{pointUnit}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => handleRemovePreset(preset.id)}
                      style={styles.presetDeleteButton}>
                      <Text style={styles.presetDeleteText}>삭제</Text>
                    </Pressable>
                  </View>
                ))}

                <View style={styles.presetAddForm}>
                  <View style={styles.presetAddFields}>
                    <TextInput
                      style={[styles.fieldInput, {flex: 1}]}
                      value={newPresetName}
                      onChangeText={setNewPresetName}
                      placeholder="프리셋 이름"
                      placeholderTextColor={c.texticon.onNormal.lowemp}
                    />
                    <TextInput
                      style={[styles.fieldInput, {width: 100, textAlign: 'right'}]}
                      value={newPresetPoints}
                      onChangeText={setNewPresetPoints}
                      placeholder={`0${pointUnit}`}
                      placeholderTextColor={c.texticon.onNormal.lowemp}
                      keyboardType="numeric"
                    />
                  </View>
                  <Pressable onPress={handleAddPreset} style={styles.presetAddButton}>
                    <Text style={styles.presetAddButtonText}>추가</Text>
                  </Pressable>
                </View>
              </Section>
              )}
            </>
          )}

          <Section title="세션 / 타이밍">
            <Field
              label="세션 유지 시간 (초)"
              value={sessionTimeout}
              onChangeText={setSessionTimeout}
              keyboardType="numeric"
              placeholder="60"
            />
            <Field
              label="대기화면 전환 시간 (초)"
              value={idleTimeout}
              onChangeText={setIdleTimeout}
              keyboardType="numeric"
              placeholder="30"
            />
          </Section>

          <Section title="알림">
            <View style={styles.field}>
              <View style={styles.segmentContainer}>
                <Pressable
                  onPress={() => setGiveRequestPush(true)}
                  style={[
                    styles.segmentButton,
                    giveRequestPush && styles.segmentActive,
                  ]}>
                  <Text style={[
                    styles.segmentText,
                    giveRequestPush && styles.segmentTextActive,
                  ]}>받기</Text>
                </Pressable>
                <Pressable
                  onPress={() => setGiveRequestPush(false)}
                  style={[
                    styles.segmentButton,
                    !giveRequestPush && styles.segmentActive,
                  ]}>
                  <Text style={[
                    styles.segmentText,
                    !giveRequestPush && styles.segmentTextActive,
                  ]}>받지 않기</Text>
                </Pressable>
              </View>
              <Text style={styles.segmentHint}>
                {giveRequestPush
                  ? '손님이 적립을 요청하면 폰으로 알려드려요. 관리자 화면을 보고 있을 땐 보내지 않아요.'
                  : '적립 요청 알림을 보내지 않아요.'}
              </Text>
            </View>
          </Section>

          <Section title="대기화면 문구">
            <Field
              label="1줄"
              value={idleLine0}
              onChangeText={setIdleLine0}
              placeholder={autoIdle[0]}
              maxLength={IDLE_LINE_MAX}
            />
            <Field
              label="2줄"
              value={idleLine1}
              onChangeText={setIdleLine1}
              placeholder={autoIdle[1]}
              maxLength={IDLE_LINE_MAX}
            />
            <Text style={styles.segmentHint}>
              비워두면 적립 혜택을 자동으로 보여드려요.
            </Text>
          </Section>

          <Section title="안내 메시지">
            <Field label="1줄" value={guideLine0} onChangeText={setGuideLine0} />
            <Field label="2줄" value={guideLine1} onChangeText={setGuideLine1} />
          </Section>

          <Section title="회사 정보">
            <Field
              label="회사명"
              value={companyName}
              onChangeText={setCompanyName}
              placeholder="룰루랄라 컴퍼니"
            />
            <Field
              label="연락처 이메일"
              value={contactEmail}
              onChangeText={setContactEmail}
              keyboardType="email-address"
              placeholder="example@email.com"
            />
          </Section>

          <View style={{height: 24}} />
        </ScrollView>

        {/* 하단 고정 저장 CTA */}
        <View style={styles.ctaBar}>
          <Pressable
            style={[styles.saveButton, isSaving && {opacity: 0.5}]}
            onPress={handleSave}
            disabled={isSaving}>
            <Text style={styles.saveButtonText}>
              {isSaving ? '저장 중...' : '저장'}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
};

const createStyles = (theme: Theme) => {
  const c = theme.color;
  const pal = theme.palette;
  const f = theme.font;
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.surface.normal.container10,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontFamily: f.medium,
    color: c.texticon.onNormal.highestemp,
  },
  backButton: {
    position: 'absolute',
    left: 20,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  backText: {
    fontSize: 14,
    fontFamily: f.regular,
    color: c.texticon.onNormal.highestemp,
  },
  ctaBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: c.surface.normal.container10,
    borderTopWidth: 1,
    borderTopColor: pal.gray[200],
  },
  saveButton: {
    backgroundColor: c.surface.brand.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  saveButtonText: {
    fontSize: 16,
    fontFamily: f.semibold,
    color: c.etc.absolute.white,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 20,
  },
  section: {
    backgroundColor: c.surface.normal.bg1,
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  sectionTitle: {
    fontSize: 17,
    fontFamily: f.semibold,
    color: c.texticon.onNormal.highestemp,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 14,
    fontFamily: f.medium,
    color: c.texticon.onNormal.midemp,
    letterSpacing: -0.2,
  },
  fieldInput: {
    backgroundColor: c.surface.normal.container10,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    fontFamily: f.regular,
    color: c.texticon.onNormal.highestemp,
  },
  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: pal.gray[200],
    borderRadius: 10,
    padding: 3,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  segmentActive: {
    backgroundColor: c.surface.normal.bg1,
    shadowColor: c.etc.absolute.black,
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentText: {
    fontSize: 14,
    fontFamily: f.regular,
    color: c.texticon.onNormal.midemp,
  },
  segmentTextActive: {
    fontFamily: f.semibold,
    color: c.texticon.onNormal.highestemp,
  },
  segmentHint: {
    fontSize: 12,
    fontFamily: f.regular,
    color: c.texticon.onNormal.midemp,
    marginTop: 6,
    lineHeight: 18,
  },
  // 적립률 환산 예시. 힌트보다 눈에 띄어야 해서 배경을 깔고 숫자를 키운다.
  rateExample: {
    marginTop: 4,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: c.surface.normal.container10,
    fontSize: 15,
    fontFamily: f.semibold,
    color: c.texticon.onNormal.highestemp,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface.normal.container10,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  presetInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  presetName: {
    fontSize: 15,
    fontFamily: f.medium,
    color: c.texticon.onNormal.highestemp,
  },
  presetPoints: {
    fontSize: 15,
    fontFamily: f.semibold,
    color: c.surface.brand.primary,
  },
  presetDeleteButton: {
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  presetDeleteText: {
    fontSize: 13,
    fontFamily: f.medium,
    color: c.texticon.onNormal.warning,
  },
  presetAddForm: {
    gap: 10,
  },
  presetAddFields: {
    flexDirection: 'row',
    gap: 8,
  },
  presetAddButton: {
    backgroundColor: c.surface.brand.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  presetAddButtonText: {
    fontSize: 15,
    fontFamily: f.semibold,
    color: c.etc.absolute.white,
  },
  });
};

export default StoreSettingsScreen;
