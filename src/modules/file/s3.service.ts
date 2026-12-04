import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';
import * as https from 'https';
import { FileUploadResponseDto } from './dto/file.response.dto';
import { CustomException, ErrorCode } from '../../common/exceptions/custom.exception';
import { decodeUploadFilename } from '../../common/utils/upload-filename.util';

// S3 서비스 — 자격증명은 SDK 기본 체인에 맡긴다(ECS 태스크 역할 · AWS_PROFILE SSO · CI OIDC 역할 · 환경변수 키). 코드는 환경을 구분하지 않는다
@Injectable()
export class S3Service implements OnModuleInit {
  private readonly logger = new Logger(S3Service.name);
  private s3Client: S3Client | null = null;
  private bucket: string;
  private region: string;
  private timeout: number;

  constructor(private readonly configService: ConfigService) {
    const region = this.configService.get<string>('aws.region');
    const bucket = this.configService.get<string>('aws.s3Bucket');
    this.timeout = this.configService.get<number>('externalApi.timeout') || 5000;

    if (region && bucket) {
      this.s3Client = new S3Client({
        region,
        requestHandler: new NodeHttpHandler({
          requestTimeout: this.timeout,
          httpsAgent: new https.Agent({
            timeout: this.timeout,
            keepAlive: true,
          }),
        }),
      });
      this.bucket = bucket;
      this.region = region;
    } else {
      this.logger.warn('AWS S3 설정(AWS_REGION · AWS_S3_BUCKET)이 없어 파일 업로드 비활성화');
    }
  }

  // 기동 시 자격증명을 한 번 찾아본다 — 기동을 기다리게 하지 않고, 못 찾아도 경고만 남긴다(업로드 요청 때 다시 찾는다)
  onModuleInit(): void {
    if (!this.s3Client) return;
    this.s3Client.config
      .credentials()
      .then(() => this.logger.log(`AWS S3 자격증명 확인 (bucket: ${this.bucket}, region: ${this.region})`))
      .catch((error: Error) =>
        this.logger.warn(`AWS S3 자격증명을 찾지 못했습니다 — 태스크 역할 · AWS_PROFILE(aws sso login) · OIDC 역할 · 환경변수 키를 확인하세요: ${error.message}`),
      );
  }

  // 파일 업로드
  async upload(file: Express.Multer.File, folder: string): Promise<FileUploadResponseDto> {
    if (!this.s3Client) {
      throw new CustomException(ErrorCode.FILE_UPLOAD_FAILED);
    }

    try {
      // multipart 로 온 파일명은 latin1 로 읽혀 한글이 깨진 상태다 — 저장 전에 되돌린다
      const originalName = decodeUploadFilename(file.originalname);
      const ext = path.extname(originalName);
      const key = `${folder}/${uuidv4()}${ext}`;

      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype
        })
      );

      return {
        key,
        originalName,
        size: file.size,
        contentType: file.mimetype
      };
    } catch (error) {
      this.logger.error('S3 업로드 실패', error);

      // 타임아웃 에러 감지
      if (this.isTimeoutError(error)) {
        throw new CustomException(ErrorCode.EXTERNAL_S3_TIMEOUT);
      }

      throw new CustomException(ErrorCode.EXTERNAL_S3_UPLOAD_FAILED);
    }
  }

  // 파일 내려받기 — 첨부 문서 다운로드. 버퍼로 읽어 StreamableFile 로 흘려보낸다
  async download(key: string): Promise<{ body: Buffer; contentType: string | null }> {
    if (!this.s3Client) {
      throw new CustomException(ErrorCode.FILE_NOT_FOUND);
    }
    try {
      const res = await this.s3Client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      const bytes = await res.Body?.transformToByteArray();
      if (!bytes) {
        throw new CustomException(ErrorCode.FILE_NOT_FOUND);
      }
      return { body: Buffer.from(bytes), contentType: res.ContentType ?? null };
    } catch (error) {
      if (error instanceof CustomException) throw error;
      this.logger.error('S3 다운로드 실패', error);
      throw new CustomException(ErrorCode.FILE_NOT_FOUND);
    }
  }

  // 파일 삭제
  async delete(key: string): Promise<void> {
    if (!this.s3Client) return;

    try {
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key
        })
      );
    } catch (error) {
      this.logger.error('S3 삭제 실패', error);

      // 타임아웃 에러 감지
      if (this.isTimeoutError(error)) {
        throw new CustomException(ErrorCode.EXTERNAL_S3_TIMEOUT);
      }

      throw new CustomException(ErrorCode.EXTERNAL_S3_DELETE_FAILED);
    }
  }

  // 타임아웃 에러 여부 확인
  private isTimeoutError(error: unknown): boolean {
    if (error instanceof Error) {
      const errorMessage = error.message.toLowerCase();
      return (
        errorMessage.includes('timeout') ||
        errorMessage.includes('timed out') ||
        errorMessage.includes('etimedout') ||
        error.name === 'TimeoutError'
      );
    }
    return false;
  }
}
