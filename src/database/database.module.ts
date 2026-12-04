import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { CustomNamingStrategy } from './naming.strategy';
import { isDbLoggingEnabled } from '../common/utils/db-options.util';

// 데이터베이스 모듈
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        type: 'mysql',
        host: configService.get('database.host'),
        port: configService.get('database.port'),
        username: configService.get('database.username'),
        password: configService.get('database.password'),
        database: configService.get('database.database'),
        entities: [__dirname + '/../**/*.entity{.ts,.js}'],
        migrations: [__dirname + '/migrations/*{.ts,.js}'],
        /* 마이그레이션은 앱 기동 시 자동 실행하지 않는다.
           배포 파이프라인에서 migration:run 을 명시적으로 돌린다 — 여러 인스턴스가 동시에 뜰 때
           같은 마이그레이션이 경쟁적으로 실행되는 것을 막고, 실패 시 배포를 세우기 위함이다. */
        migrationsRun: false,
        synchronize: configService.get('database.synchronize'),
        dropSchema: configService.get('database.dropSchema'),
        logging: isDbLoggingEnabled(
          configService.get('nodeEnv') || 'development',
          configService.get('database.logging'),
        ),
        namingStrategy: new CustomNamingStrategy(),
        // 타임아웃 설정
        extra: {
          connectionLimit: 10,
          connectTimeout: configService.get('externalApi.timeout') || 5000,
        },
      }),
      inject: [ConfigService],
    }),
  ],
})
export class DatabaseModule {}
