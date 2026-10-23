import dayjs from 'dayjs';
import type {Theme} from '../../theme';

// 적립내역 화면 공용 표시 규칙 (마스킹 + pill 색). MainScreen·바텀시트·상세뷰가 공유.

/** 상세/시트용 마스킹 표기. 예) 01012345678 → '010 **** 5678' */
export const maskPhone = (phone: string): string => {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 7) return digits;
  const head = digits.slice(0, 3);
  const tail = digits.slice(-4);
  return `${head} **** ${tail}`;
};

/**
 * pill 문구. 보통은 `적립 3`처럼 수량까지 붙인다.
 *
 * 쿠폰 사용만 예외 — stamp가 0으로 기록돼서 수량을 붙이면 `사용 0`이 된다.
 * 0장 쓴 게 아니라 스탬프 증감이 없는 거라, 이 경우엔 라벨만 쓴다.
 * 무슨 쿠폰이 몇 장 나갔는지는 note에 남아 있고 상세에서 보여준다.
 */
export const logPillText = (log: Log, label: string): string =>
  log.stamp === 0 ? label : `${label} ${log.stamp}`;

/**
 * 로그 한 건을 한 줄로 설명한다.
 *
 * 예전엔 적립 건을 무조건 '스탬프 적립'으로 적었다. 포인트 매장에서도 그렇게
 * 나와 이미 어긋나 있었는데, 금액 비례 적립이 생기면서 더 곤란해졌다 —
 * `note`에 "12,000원 결제 · 240원 적립"처럼 근거가 되는 금액이 담기는데
 * 그걸 버리고 고정 문구를 쓰면, 정작 사장님이 확인하고 싶은 값이 안 보인다.
 *
 * 그래서 note가 있으면 note를 쓴다. note가 비는 것은 옛 스탬프 적립 로그뿐이라
 * 폴백은 mode로 가른다.
 */
export const logSummary = (log: Log): string => {
  const note = log.note?.trim();
  if (note) return note;
  if (log.action === 'stamp_used') return '사용';
  return log.mode === 'point' ? '포인트 적립' : '스탬프 적립';
};

export type LogActionStyle = {
  /** '적립' | '사용' */
  label: string;
  bg: string;
  fg: string;
};

/**
 * pill 색 체계 — 사용=블루 / 적립=주황 (적립하기 버튼 주황과 한 세트).
 * 기존 green(적립)은 폐기.
 */
export const logActionStyle = (
  action: string,
  theme: Theme,
): LogActionStyle => {
  const isEarn = action === 'stamp_saved';
  return isEarn
    ? {
        label: '적립',
        bg: theme.palette.orange[100],
        fg: theme.palette.orange[400],
      }
    : {
        label: '사용',
        bg: theme.palette.blue[100],
        fg: theme.color.texticon.onNormal.primary,
      };
};

export type VisitSummary = {
  /** 적립이든 사용이든 기록이 남은 날의 수. 하루에 적립하고 쓰면 1회다. */
  visits: number;
  firstVisit: Date | null;
  lastVisit: Date | null;
  /** 포인트 적립 합계. 포인트 모드 로그만 센다. */
  pointsEarned: number;
};

/**
 * 손님 한 명의 로그 → 방문 요약.
 *
 * 첫 방문은 가입일(created_at)과 가장 오래된 로그 중 이른 쪽이다. 로그 조회에
 * 상한이 있어 아주 오래된 단골은 로그만으론 첫 방문이 늦게 잡힌다.
 *
 * 누적 사용은 세지 않는다. 2026-04-16 이전 로그는 사용 시 스탬프를 직접 깎던
 * 모델이라 지금 로그와 같은 잣대로 더할 수 없다.
 */
export const summarizeVisits = (
  logs: Log[],
  storeMode: StoreConfig['mode'],
  createdAt?: string,
): VisitSummary => {
  const days = new Set<string>();
  let first: Date | null = createdAt ? new Date(createdAt) : null;
  let last: Date | null = null;
  let pointsEarned = 0;

  for (const log of logs) {
    const at = new Date(log.timestamp);
    days.add(dayjs(at).format('YYYY-MM-DD'));
    if (!first || at < first) first = at;
    if (!last || at > last) last = at;
    // mode가 없는 옛 로그는 매장의 현재 모드로 본다 (LogMode 주석 참고)
    if (log.action === 'stamp_saved' && (log.mode ?? storeMode) === 'point') {
      pointsEarned += Number(log.stamp) || 0;
    }
  }

  return {visits: days.size, firstVisit: first, lastVisit: last, pointsEarned};
};
