import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response, Request } from 'express';
import {
  describeUser,
  errorCauses,
  errorFrames,
  errorHeadline,
  formatLogEntry,
  formatStackFrames,
  maskSensitiveData,
} from '../utils/log-format.util';
import type { LogUser } from '../utils/log-format.util';

// 표준 에러 응답 포맷
interface ErrorResponse {
  statusCode: number;
  code: string;
  message: string;
  requestId?: string;
}

// Request 확장 타입
interface RequestWithMeta extends Request {
  requestId?: string;
  user?: LogUser;
}

// 전역 HTTP 예외 필터
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);
  // 개발은 항목마다 줄을 나누고, 운영(CloudWatch)은 한 줄로 남긴다
  private readonly multiline: boolean;

  constructor(private readonly configService: ConfigService) {
    this.multiline = this.configService.get('nodeEnv') !== 'production';
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithMeta>();

    const statusCode = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const message = this.getErrorMessage(exception);
    const code = this.getErrorCode(statusCode, exception);

    // 에러 로깅
    const errorLog = this.formatErrorLog(request, statusCode, message, code, exception);

    if (statusCode >= 500) {
      this.logger.error(errorLog);
    } else if (statusCode >= 400) {
      this.logger.warn(errorLog);
    }

    const errorResponse: ErrorResponse = {
      statusCode,
      code,
      message
    };

    response.status(statusCode).json(errorResponse);
  }

  // 에러 로그 포맷 — 응답 문구와 별개로, 원인을 찾는 데 필요한 것을 다 남긴다
  private formatErrorLog(request: RequestWithMeta, statusCode: number, message: string, code: string, exception: unknown): string {
    const { method, url, body, user, requestId } = request;

    const head = `[${method}] ${url} - ${statusCode}: ${message}`;
    const details: string[] = [`Code: ${code}`];

    if (requestId) {
      details.push(`Request ID: ${requestId}`);
    }
    details.push(`User: ${describeUser(user)}`);

    // 요청 Body (민감정보는 안쪽 객체까지 ***)
    if (body && typeof body === 'object' && Object.keys(body).length > 0) {
      details.push(`Body: ${JSON.stringify(maskSensitiveData(body))}`);
    }

    // 예상 못 한 오류 — 화면에는 「서버 내부 오류」만 나가므로 실제 오류 이름 · 문장 · 원인 사슬을 로그에 남긴다
    if (!(exception instanceof HttpException)) {
      details.push(`Error: ${errorHeadline(exception)}`);
      for (const cause of errorCauses(exception)) {
        details.push(`Cause: ${cause}`);
      }
    }

    // 스택 — 우리 코드 줄 우선, 없으면(라이브러리 안에서 난 오류) 원래 스택 앞부분
    const frames = errorFrames(exception);
    if (frames.length > 0) {
      details.push(`Stack:${formatStackFrames(frames, this.multiline)}`);
    }

    return formatLogEntry(head, details, this.multiline);
  }

  private getErrorMessage(exception: unknown): string {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (typeof response === 'string') {
        return response;
      }
      if (typeof response === 'object' && response !== null) {
        const responseObj = response as Record<string, unknown>;
        if (Array.isArray(responseObj.message)) {
          return responseObj.message.join(', ');
        }
        return (responseObj.message as string) || exception.message;
      }
    }

    // DB 쿼리 에러 (TypeORM QueryFailedError)
    if (this.isQueryFailedError(exception)) {
      return this.getQueryErrorMessage(exception);
    }

    return '서버 내부 오류가 발생했습니다.';
  }

  // TypeORM QueryFailedError 판별
  private isQueryFailedError(exception: unknown): exception is Error & { errno?: number } {
    return exception instanceof Error && exception.constructor.name === 'QueryFailedError';
  }

  // MySQL 에러 코드별 클라이언트 메시지 매핑
  private getQueryErrorMessage(exception: Error & { errno?: number; sql?: string }): string {
    switch (exception.errno) {
      case 1062:
        this.logger.error(`[QueryFailedError] Duplicate entry - ${exception.message}`);
        return '이미 존재하는 데이터입니다.';
      case 1452:
        this.logger.error(`[QueryFailedError] Foreign key violation - ${exception.message}`);
        return '참조하는 데이터가 존재하지 않습니다.';
      case 1451:
        this.logger.error(`[QueryFailedError] Foreign key constraint - ${exception.message}`);
        return '다른 데이터에서 참조 중이므로 삭제할 수 없습니다.';
      default:
        this.logger.error(`[QueryFailedError] errno: ${exception.errno}, message: ${exception.message}, sql: ${exception.sql}`);
        return '데이터 처리 중 오류가 발생했습니다.';
    }
  }

  private getErrorCode(statusCode: number, exception: unknown): string {
    if (exception instanceof HttpException) {
      const response = exception.getResponse();
      if (typeof response === 'object' && response !== null) {
        const responseObj = response as Record<string, unknown>;
        if (responseObj.code) {
          return responseObj.code as string;
        }
      }
    }

    // DB 쿼리 에러 코드 매핑
    if (this.isQueryFailedError(exception)) {
      return this.getQueryErrorCode(exception);
    }

    const errorCodes: Record<number, string> = {
      400: 'BAD_REQUEST',
      401: 'UNAUTHORIZED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      422: 'UNPROCESSABLE_ENTITY',
      500: 'INTERNAL_SERVER_ERROR'
    };

    return errorCodes[statusCode] || 'UNKNOWN_ERROR';
  }

  // MySQL 에러 코드별 응답 코드 매핑
  private getQueryErrorCode(exception: Error & { errno?: number }): string {
    switch (exception.errno) {
      case 1062:
        return 'DUPLICATE_ENTRY';
      case 1452:
        return 'FOREIGN_KEY_VIOLATION';
      case 1451:
        return 'FOREIGN_KEY_CONSTRAINT';
      default:
        return 'DATABASE_ERROR';
    }
  }
}
