import { Role } from '../constants/role.enum';

// 인증된 요청 주체 — JWT 검증 후 request.user 에 담긴다 (JwtStrategy.validate 의 반환값)
export interface AuthUser {
  // 유저 · 관리자 id (토큰의 sub)
  id: number;
  // 이메일 (표시 · 로깅용)
  email: string;
  // 역할
  role: Role;
}
