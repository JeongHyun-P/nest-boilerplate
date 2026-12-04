import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

// Public API 데코레이터 - 인증 없이 접근 허용
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const IS_OPTIONAL_AUTH_KEY = 'isOptionalAuth';

// 선택 인증 — 토큰이 없으면 비회원으로 통과(request.user 없음), 있으면 평소처럼 검증해 user 를 채운다.
// 비로그인도 보되 로그인 회원에게는 다른 내용을 보여 주는 라우트용
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);
