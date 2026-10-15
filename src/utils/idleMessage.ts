import {bpsToPctLabel} from './reward';

/** 대기화면 한 줄 글자 수 상한. 태블릿 세로에서 32pt로 한 줄에 들어가는 길이. */
export const IDLE_LINE_MAX = 16;

/** 받침 유무로 을/를을 고른다. 한글이 아니면(영문·숫자 끝) '를'로 둔다. */
const objectParticle = (word: string): string => {
  const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '를';
  return code % 28 === 0 ? '를' : '을';
};

/**
 * 점주가 아무것도 안 적었을 때 대기화면에 띄울 두 줄.
 *
 * 대기화면은 카운터 앞을 지나는 모든 손님이 보는 유일한 화면이라, 브랜드
 * 슬로건보다 "모으면 뭘 주는지"를 보여주는 게 매장에 더 이득이다. 대부분의
 * 점주는 설정에 들어와 문구를 쓰지 않으므로, 이미 정해둔 적립 규칙에서 만든다.
 */
export const autoIdleLines = (config: StoreConfig): [string, string] => {
  if (config.mode === 'point') {
    if (config.pointEarnMode === 'rate' && config.rewardRateBps > 0) {
      return [
        `결제 금액의 ${bpsToPctLabel(config.rewardRateBps)}%를`,
        '포인트로 돌려드려요',
      ];
    }
    return ['방문할 때마다', '포인트가 쌓여요'];
  }

  const firstId = config.couponSequence[0];
  const reward =
    config.couponTypes.find(ct => ct.id === firstId)?.name?.trim() ||
    '무료 쿠폰';
  return [
    `스탬프 ${config.stampsPerCoupon}개 모으면`,
    `${reward}${objectParticle(reward)} 드려요`,
  ];
};

/** 대기화면에 실제로 그릴 줄. 점주 문구가 있으면 그것, 없으면 자동 문구. */
export const idleLinesOf = (config: StoreConfig): string[] => {
  const custom = (config.idleLines ?? []).map(l => l.trim()).filter(Boolean);
  return custom.length > 0 ? custom : autoIdleLines(config);
};
