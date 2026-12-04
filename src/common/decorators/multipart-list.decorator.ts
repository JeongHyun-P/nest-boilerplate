import { Transform } from 'class-transformer';

// multipart 목록 칸 — 같은 키 반복 · 쉼표 이음 둘 다 받는다. asNumber 면 숫자로 바꾼다(숫자가 아니면 그대로 두어 검증에서 걸린다)
export const MultipartList = (asNumber: boolean) =>
  Transform(({ obj, key }) => {
    const raw = obj?.[key];
    if (raw === undefined || raw === null || raw === '') return undefined;
    const list = (Array.isArray(raw) ? raw : String(raw).split(',')).map((v) => String(v).trim()).filter((v) => v !== '');
    return asNumber ? list.map((v) => (Number.isFinite(Number(v)) ? Number(v) : v)) : list;
  });
