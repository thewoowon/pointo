// useStoreConfig가 끌고 오는 네이티브 모듈. 여기선 기본 설정값만 필요하다.
jest.mock('@react-native-firebase/firestore', () => ({}));

import {autoIdleLines, idleLinesOf} from '../src/utils/idleMessage';
import {DEFAULT_STORE_CONFIG} from '../src/hooks/useStoreConfig';

const withCoupon = (name: string): StoreConfig => ({
  ...DEFAULT_STORE_CONFIG,
  couponTypes: [{id: 'coupon_a', name, description: ''}],
  couponSequence: ['coupon_a'],
});

describe('autoIdleLines', () => {
  it.each([
    ['무료 쿠폰', '무료 쿠폰을 드려요'], // 받침 있음
    ['라멘 한 그릇', '라멘 한 그릇을 드려요'],
    ['토핑 추가', '토핑 추가를 드려요'], // 받침 없음
    ['게임 1회', '게임 1회를 드려요'],
    ['VIP', 'VIP를 드려요'], // 한글이 아니면 '를'
  ])('스탬프 매장: %s → %s', (name, second) => {
    expect(autoIdleLines(withCoupon(name))).toEqual([
      '스탬프 10개 모으면',
      second,
    ]);
  });

  it('쿠폰 이름이 비면 무료 쿠폰으로', () => {
    expect(autoIdleLines(withCoupon('  '))[1]).toBe('무료 쿠폰을 드려요');
  });

  it('포인트 적립률 매장은 적립률을 보여준다', () => {
    expect(
      autoIdleLines({
        ...DEFAULT_STORE_CONFIG,
        mode: 'point',
        pointEarnMode: 'rate',
        rewardRateBps: 250,
      }),
    ).toEqual(['결제 금액의 2.5%를', '포인트로 돌려드려요']);
  });

  it('포인트 수동 매장은 숫자 없이', () => {
    expect(
      autoIdleLines({...DEFAULT_STORE_CONFIG, mode: 'point'}),
    ).toEqual(['방문할 때마다', '포인트가 쌓여요']);
  });
});

describe('idleLinesOf', () => {
  it('점주 문구가 있으면 그대로 쓴다', () => {
    expect(
      idleLinesOf({...DEFAULT_STORE_CONFIG, idleLines: ['오늘 신메뉴', '']}),
    ).toEqual(['오늘 신메뉴']);
  });

  it('공백뿐이면 자동 문구로 돌아간다', () => {
    expect(
      idleLinesOf({...DEFAULT_STORE_CONFIG, idleLines: [' ', '']}),
    ).toEqual(autoIdleLines(DEFAULT_STORE_CONFIG));
  });
});
