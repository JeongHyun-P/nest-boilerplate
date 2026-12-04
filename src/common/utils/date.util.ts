/**
 * 날짜 포맷 유틸.
 *
 * ⛔ toISOString() 을 쓰지 않는다. UTC 로 바꾸면서 한국 시간 자정 무렵의 날짜가 하루 밀린다
 *    (KST 9/18 00:30 → UTC 9/17). 화면에 보이는 날짜는 로컬 기준이어야 한다.
 * 원시 SQL 은 DATE 컬럼을 Date 객체로, 엔티티 조회는 문자열로 돌려주므로 둘 다 받는다.
 */
export function toDateString(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value).slice(0, 10);
}

// 오늘 (YYYY-MM-DD, 로컬 기준)
export function todayString(): string {
  return toDateString(new Date()) as string;
}

// n일 전 (YYYY-MM-DD, 로컬 기준)
export function daysAgoString(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toDateString(d) as string;
}
