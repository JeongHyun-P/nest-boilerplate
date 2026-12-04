import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { SelectQueryBuilder } from 'typeorm';

/**
 * 목록 컬럼 정렬 — 모든 페이징 목록이 같은 두 파라미터를 받는다.
 * sortBy 는 목록 응답의 필드 이름(정렬할 컬럼), sortOrder 는 방향. sortBy 가 없으면 목록 기본 정렬 그대로다.
 * 정렬 키는 목록마다 허용 목록(SortMap)으로만 받는다 — 임의 컬럼명이 SQL 에 들어가지 않게.
 */

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export interface SortQuery {
  sortBy?: string;
  sortOrder?: SortOrder;
}

/**
 * 정렬 키 → 정렬식. 문자열은 'alias.property'(엔티티 컬럼 · 조인한 엔티티 컬럼),
 * { raw } 는 계산식(서브쿼리 · COALESCE 등) — 선택 목록에 별칭으로 올려 그 별칭으로 정렬한다.
 */
export type SortExpr = string | { raw: string };
export type SortMap = Record<string, SortExpr>;

// sortBy — 허용 키를 Swagger enum 으로 보여 준다
export function SortByParam(keys: readonly string[]) {
  return applyDecorators(
    ApiPropertyOptional({ description: '정렬할 컬럼 — 목록 응답의 필드 이름. 비우면 기본 정렬', enum: keys }),
    IsOptional(),
    IsIn(keys, { message: '정렬할 컬럼이 올바르지 않습니다.' }),
  );
}

export function SortOrderParam() {
  return applyDecorators(
    ApiPropertyOptional({ description: '정렬 방향 — asc 오름차순 · desc 내림차순. sortBy 와 함께 보낸다, 비우면 asc', enum: SortOrder }),
    IsOptional(),
    IsEnum(SortOrder, { message: '정렬 방향은 asc 또는 desc 여야 합니다.' }),
  );
}

/**
 * sortBy 가 있으면 기본 정렬을 걷어내고 그 컬럼으로 정렬한다. 같은 값끼리는 tieBreaker(보통 'x.id') 내림차순으로 고정한다.
 * MySQL 은 NULL 을 가장 작은 값으로 본다 — 오름차순이면 빈 칸이 맨 위다.
 */
export function applySort<T extends object>(qb: SelectQueryBuilder<T>, query: SortQuery, sorts: SortMap, tieBreaker: string): void {
  if (!query.sortBy) return;
  const expr = sorts[query.sortBy];
  if (expr === undefined) return;
  const dir = query.sortOrder === SortOrder.DESC ? 'DESC' : 'ASC';
  if (typeof expr === 'string') {
    qb.orderBy(expr, dir);
  } else {
    const alias = `sort_${query.sortBy}`;
    qb.addSelect(expr.raw, alias).orderBy(alias, dir);
  }
  qb.addOrderBy(tieBreaker, 'DESC');
}

/**
 * 메모리에서 만든 행(계산 목록)을 정렬한다 — 값이 숫자면 숫자로, 아니면 한글 문자열 비교. null · 빈 값은 오름차순에서 맨 앞.
 * sortBy 가 없으면 받은 순서 그대로 돌려준다.
 */
export function sortRows<R extends object>(rows: R[], query: SortQuery, keys: readonly (keyof R & string)[]): R[] {
  const key = query.sortBy as (keyof R & string) | undefined;
  if (!key || !keys.includes(key)) return rows;
  const sign = query.sortOrder === SortOrder.DESC ? -1 : 1;
  const value = (r: R) => r[key] as unknown;
  return [...rows].sort((a, b) => sign * compareValues(value(a), value(b)));
}

function compareValues(a: unknown, b: unknown): number {
  const empty = (v: unknown) => v === null || v === undefined || v === '';
  if (empty(a) || empty(b)) return empty(a) === empty(b) ? 0 : empty(a) ? -1 : 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  if (Array.isArray(a) && Array.isArray(b)) return a.join(', ').localeCompare(b.join(', '), 'ko');
  return String(a).localeCompare(String(b), 'ko');
}
