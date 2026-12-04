import { WinstonModuleOptions, utilities } from 'nest-winston';
import * as winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';

// 운영(컨테이너)은 stdout 만 로그 수집기(CloudWatch Logs 등)로 모인다 — 파일 로그는 컨테이너가 바뀌면 사라지고,
// USER node 로 돌아 /app 에 쓸 권한도 없다. 그래서 운영은 콘솔 한 줄 · 색 없이만 남긴다
const isProduction = process.env.NODE_ENV === 'production';

// 파일 로그 포맷
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, context }) => {
    return `[${timestamp}] [${level.toUpperCase()}]${context ? ` [${context}]` : ''} ${message}`;
  })
);

// 스택 없이 logger.error(message) 만 부르면 nest-winston 이 빈 스택 자리를 남겨 `{"stack":[null]}` 꼬리가 붙는다 — 지운다
const dropEmptyStack = winston.format((info) => {
  if (Array.isArray(info.stack) && info.stack.every((s) => s === undefined || s === null || s === '')) {
    delete info.stack;
  }
  return info;
});

// 운영 안전망 — 메시지에 남은 줄바꿈을 ` | ` 로 바꿔 CloudWatch 이벤트가 쪼개지지 않게 한다 (요청 · 에러 로그는 이미 한 줄로 만든다)
const singleLineMessage = winston.format((info) => {
  if (typeof info.message === 'string') {
    info.message = info.message.replace(/\s*\r?\n\s*/g, ' | ');
  }
  return info;
});

// 콘솔 출력 - nest-winston 기본 포맷 사용. 운영은 ANSI 색 · 여러 줄 출력 없이 한 줄
const consoleTransport = new winston.transports.Console({
  level: isProduction ? 'info' : 'debug',
  format: winston.format.combine(
    dropEmptyStack(),
    ...(isProduction ? [singleLineMessage()] : []),
    winston.format.timestamp(),
    utilities.format.nestLike('App', {
      prettyPrint: !isProduction,
      colors: !isProduction
    })
  )
});

// 파일 로그 — 개발에서만
const fileTransports = isProduction
  ? []
  : [
      // 에러 로그 파일
      new DailyRotateFile({
        level: 'error',
        dirname: 'logs/error',
        filename: 'error-%DATE%.log',
        datePattern: 'YYYY-MM-DD',
        maxFiles: '30d',
        format: fileFormat
      }),

      // 전체 로그 파일
      new DailyRotateFile({
        level: 'info',
        dirname: 'logs/app',
        filename: 'app-%DATE%.log',
        datePattern: 'YYYY-MM-DD',
        maxFiles: '30d',
        format: fileFormat
      })
    ];

// Winston 설정
export const winstonConfig: WinstonModuleOptions = {
  transports: [consoleTransport, ...fileTransports]
};
