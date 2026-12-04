import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { ToBoolean } from './to-boolean.decorator';

/**
 * 목록 컬럼별 개별 필터 — 목록마다 같은 모양으로 반복되는 조회 파라미터 선언을 묶는다.
 * 통합검색(keyword)과 별개로 컬럼 하나만 찾는다. 텍스트는 부분 일치, 날짜는 YYYY-MM-DD 양끝 포함.
 */

const trimValue = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

// 텍스트 컬럼 부분 일치 — 앞뒤 공백을 걷고, 비면 조건을 걸지 않는다. note 는 Swagger 설명 덧붙임
export function TextFilter(label: string, note?: string, maxLength = 100) {
  return applyDecorators(
    ApiPropertyOptional({ description: `${label} — 부분 일치${note ? `. ${note}` : ''}` }),
    IsOptional(),
    trimValue,
    IsString({ message: `${label} 검색어가 올바르지 않습니다.` }),
    MaxLength(maxLength, { message: `${label} 검색어는 ${maxLength}자 이내로 입력해주세요.` }),
  );
}

// 날짜 컬럼 기간의 한쪽 끝 — edge 가 '시작'이면 그날 포함 이후, '끝'이면 그날 포함 이전. note 는 Swagger 설명 덧붙임
export function DateFilter(label: string, edge: '시작' | '끝', note?: string) {
  return applyDecorators(
    ApiPropertyOptional({ description: `${label} ${edge} (YYYY-MM-DD, 그날 포함)${note ? `. ${note}` : ''}` }),
    IsOptional(),
    trimValue,
    Matches(/^\d{4}-\d{2}-\d{2}$/, { message: `${label} ${edge}은 YYYY-MM-DD 형식으로 입력해주세요.` }),
  );
}

// 예 · 아니오 컬럼 — true · false, 비우면 조건 없음
export function BoolFilter(label: string, note?: string) {
  return applyDecorators(
    ApiPropertyOptional({ description: `${label} — true · false${note ? `. ${note}` : ''}` }),
    IsOptional(),
    ToBoolean(),
    IsBoolean({ message: `${label} 값은 true 또는 false 여야 합니다.` }),
  );
}

// LIKE 패턴 — 서비스마다 `%값%` 을 직접 만들던 것을 한 곳에서. % · _ 는 글자 그대로 찾는다
export function likePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
