// 일괄 등록 — 한 번의 INSERT · IN 조회에 싣는 행 수
export const BULK_CHUNK = 500;

// 배열을 size 개씩 자른다 — 수천 줄을 한 쿼리에 싣지 않고 묶음으로 나눠 보낼 때 쓴다
export function chunk<T>(list: T[], size = BULK_CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
