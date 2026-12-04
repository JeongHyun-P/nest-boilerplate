import 'source-map-support/register';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger, BadRequestException } from '@nestjs/common';
import type { ValidationError } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import { AppModule } from './app.module';
import { winstonConfig } from './common/config/winston.config';
import { setupSwagger } from './common/config/swagger.config';
import { describeError } from './common/utils/log-format.util';

/**
 * 검증 오류를 사용자에게 보여 줄 한 문장으로 만든다.
 *
 * ⛔ class-validator 의 기본 문구는 영문이다("property x should not exist").
 *    DTO 에 message 를 단 규칙은 그대로 쓰고, 그렇지 않은 것만 한글로 바꾼다.
 */
function toKoreanMessage(errors: ValidationError[]): string {
  const messages = errors.flatMap((error) => collectMessages(error));
  return messages.length > 0 ? messages.join(', ') : '입력값이 올바르지 않습니다.';
}

function collectMessages(error: ValidationError, path = ''): string[] {
  const field = path ? `${path}.${error.property}` : error.property;
  const own = Object.entries(error.constraints ?? {}).map(([rule, message]) =>
    rule === 'whitelistValidation' ? `${field} 은(는) 보낼 수 없는 항목입니다.` : englishFallback(field, message),
  );
  const children = (error.children ?? []).flatMap((child) => collectMessages(child, field));
  return [...own, ...children];
}

// DTO 에 한글 message 를 달지 않아 영문이 그대로 온 경우의 마지막 방어선
function englishFallback(field: string, message: string): string {
  return /[가-힣]/.test(message) ? message : `${field} 값이 올바르지 않습니다.`;
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: WinstonModule.createLogger(winstonConfig)
  });

  const logger = new Logger('Bootstrap');

  // 처리 안 된 오류 — 그대로 두면 Node 가 winston 을 거치지 않고 여러 줄로 직접 찍어 로그 수집기에서 쪼개진다. 한 줄 로그로 남긴다
  //  · Promise 거부: 요청 하나 · 배치 한 회차의 실패라 서버는 계속 돈다
  //  · 동기 예외: 프로세스 상태를 믿을 수 없으므로 로그를 남기고 종료한다(오케스트레이터 · 프로세스 매니저가 다시 띄운다)
  const processLogger = new Logger('Process');
  process.on('unhandledRejection', (reason) => {
    processLogger.error(`처리되지 않은 Promise 거부: ${describeError(reason)}`);
  });
  process.on('uncaughtException', (err) => {
    processLogger.error(`처리되지 않은 예외 — 프로세스를 종료합니다: ${describeError(err)}`);
    setTimeout(() => process.exit(1), 100);
  });

  // 보안 헤더 설정 (Helmet)
  app.use(helmet());

  // 응답 압축 (gzip) — 앞단(ALB 등)이 압축하지 않으면 목록 JSON 이 그대로 나간다. 1KB 미만 · 이미 압축된 형식(xlsx 등)은 건너뛴다
  app.use(compression());

  // 쿠키 파서
  app.use(cookieParser());

  // CORS 설정
  app.enableCors({
    origin: process.env.NODE_ENV === 'production' ? process.env.ALLOWED_ORIGINS?.split(',') || [] : true,
    credentials: true
  });

  // 전역 ValidationPipe 설정
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // 한 항목에서 여러 규칙이 동시에 걸려도 첫 메시지만 내보낸다 —
      // 값을 비웠을 때 "입력해주세요" 와 "N자 이내로" 가 같이 나가면 읽는 사람이 헷갈린다
      stopAtFirstError: true,
      transformOptions: {
        enableImplicitConversion: true
      },
      // 프론트가 서버 메시지를 그대로 화면에 띄우므로 영문이 새어 나가면 안 된다.
      // DTO 에 message 를 단 규칙은 그 문구를, 정의에 없는 항목 같은 기본 오류는 한글로 바꿔 내보낸다
      exceptionFactory: (errors) => new BadRequestException(toKoreanMessage(errors))
    })
  );

  // Swagger 설정
  setupSwagger(app);

  // 서버 시작
  const port = process.env.PORT || 3000;
  await app.listen(port);

  logger.log(`Server running on port: http://localhost:${port}`);
  logger.log(`API Docs: http://localhost:${port}/api-docs`);
  logger.log(`API Docs (JSON): http://localhost:${port}/api-docs-json`);
}

bootstrap();
