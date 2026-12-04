// 로그에 찍는 요청 주체 — JwtStrategy.validate 가 request.user 에 담는 값
export interface LogUser {
  id?: number | string;
  email?: string;
  role?: string;
}

/**
 * 요청 · 에러 로그 한 건을 만든다 — 첫 줄 + 상세 항목.
 *
 * ⛔ 운영(CloudWatch Logs 등 로그 수집기)은 stdout 한 줄을 이벤트 하나로 받는다. 여러 줄로 찍으면 상세 줄이 시각 · 레벨 · 위치 없이
 *    따로 떨어진 이벤트가 되어, 요청 ID 로 찾거나 ERROR 로 거를 때 본문 · 스택이 빠진다. 그래서 운영은 ` | ` 로 이은 한 줄이다.
 *    개발은 읽기 쉽게 항목마다 줄을 나눈다.
 */
export function formatLogEntry(head: string, details: string[], multiline: boolean): string {
  if (multiline) {
    return [head, ...details.map((d) => `  └─ ${d}`)].join('\n');
  }
  return [head, ...details].join(' | ');
}

// 스택 프레임 목록 — 개발은 줄마다, 운영은 ← 로 이은 한 줄 (가장 안쪽 호출이 앞)
export function formatStackFrames(frames: string[], multiline: boolean): string {
  return multiline ? `\n${frames.map((f) => `      ${f}`).join('\n')}` : ` ${frames.join(' ← ')}`;
}

// 요청 주체 — 이메일 (역할 #id). 인증 전(로그인 · 공개 API · 401)은 anonymous
export function describeUser(user: LogUser | undefined): string {
  if (!user?.id) return 'anonymous';
  return `${user.email ?? '-'} (${user.role ?? '-'} #${user.id})`;
}

/* ── 민감 정보 마스킹 ───────────────────────────────── */

// 이름에 이 낱말이 들어간 칸은 값을 *** 로 바꾼다 (대소문자 무시)
const SENSITIVE_FIELDS = ['password', 'token', 'refreshtoken', 'accesstoken', 'secret', 'authorization', 'cardnumber', 'cvv', 'ssn'];

// 안쪽 객체 · 배열까지 마스킹한다 — { account: { password } } 처럼 한 단계 안에 든 비밀번호도 가린다
export function maskSensitiveData(obj: unknown): unknown {
  if (!obj || typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    return obj.map((item) => maskSensitiveData(item));
  }

  const masked: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const lowerKey = key.toLowerCase();
    if (SENSITIVE_FIELDS.some((field) => lowerKey.includes(field))) {
      masked[key] = '***';
    } else if (typeof value === 'object' && value !== null) {
      masked[key] = maskSensitiveData(value);
    } else {
      masked[key] = value;
    }
  }
  return masked;
}

/* ── 오류 설명 ─────────────────────────────────────── */

const FRAME_LIMIT = 5;
const CAUSE_DEPTH = 3;

// 오류 한 줄 — 이름: 문장 (code). fetch · 소켓 오류는 code(ECONNREFUSED 등)가 원인의 핵심이다
export function errorHeadline(err: unknown): string {
  if (!(err instanceof Error)) {
    return typeof err === 'string' ? err : safeJson(err);
  }
  const code = (err as { code?: unknown }).code;
  return `${err.name}: ${err.message}${code !== undefined && code !== null && code !== '' ? ` (code: ${String(code)})` : ''}`;
}

// 원인 오류 사슬 — fetch failed ← ECONNREFUSED 처럼 겉 오류만으로는 원인을 알 수 없을 때가 많다
export function errorCauses(err: unknown): string[] {
  const causes: string[] = [];
  let cur: unknown = err instanceof Error ? err.cause : undefined;
  while (cur !== undefined && cur !== null && causes.length < CAUSE_DEPTH) {
    causes.push(errorHeadline(cur));
    cur = cur instanceof Error ? cur.cause : undefined;
  }
  return causes;
}

/**
 * 스택에서 볼 줄 — 우리 코드(node_modules 밖의 /src/ · /dist/) 줄을 우선 최대 5줄.
 * 우리 코드 줄이 하나도 없으면(라이브러리 안에서 난 오류) 원래 스택 앞 5줄을 그대로 남긴다 — 빈 스택이 되지 않게.
 */
export function errorFrames(err: unknown): string[] {
  if (!(err instanceof Error) || !err.stack) return [];
  const frames = err.stack
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at '));
  const own = frames.filter((line) => !line.includes('node_modules') && (line.includes('/src/') || line.includes('/dist/')));
  return (own.length > 0 ? own : frames).slice(0, FRAME_LIMIT);
}

/**
 * 오류 전체 설명 — 이름 · 문장 · 원인 사슬 · 스택. 배치 · 외부 연동처럼 HTTP 예외 필터를 거치지 않는 곳에서 쓴다.
 * 여러 줄 문자열이다 — 운영은 winston 이 ` | ` 로 이어 한 줄로 만든다.
 */
export function describeError(err: unknown): string {
  return [errorHeadline(err), ...errorCauses(err).map((c) => `cause: ${c}`), ...errorFrames(err)].join('\n');
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
