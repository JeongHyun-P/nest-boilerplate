import { Transform } from 'class-transformer';

/**
 * 쿼리스트링 불리언 변환 — 'true' / 'false' 만 boolean 으로 바꾸고 나머지는 원문을 남겨 @IsBoolean 이 거르게 한다.
 *
 * ⛔ 전역 ValidationPipe 가 enableImplicitConversion 이라 'false' 가 Boolean('false') = true 로 먼저 바뀐다.
 *    그래서 변환된 value 가 아니라 원본 obj[key] 를 읽는다. 목록 필터(?active=false 등)에 쓴다.
 */
export const ToBoolean = () =>
  Transform(({ obj, key }) => {
    const raw = obj?.[key];
    if (raw === 'true' || raw === true) return true;
    if (raw === 'false' || raw === false) return false;
    return raw;
  });
