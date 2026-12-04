import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthUser } from '../types/auth-user';

/**
 * 현재 인증된 주체를 꺼낸다.
 *
 * ```ts
 * @CurrentUser() user: AuthUser
 * @CurrentUser('id') userId: number
 * ```
 */
export const CurrentUser = createParamDecorator((data: keyof AuthUser | undefined, ctx: ExecutionContext) => {
  const user = ctx.switchToHttp().getRequest<{ user?: AuthUser }>().user;
  return data ? user?.[data] : user;
});
