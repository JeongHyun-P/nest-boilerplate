import { DataSource, DataSourceOptions } from 'typeorm';
import { config } from 'dotenv';
import { CustomNamingStrategy } from './naming.strategy';
import { isDbLoggingEnabled } from '../common/utils/db-options.util';

config();

// CLI 를 ts-node 로 도는지(.ts), 빌드 산출물로 도는지(.js) 판별
const IS_TS = __filename.endsWith('.ts');

// TypeORM 데이터소스 설정 (CLI용)
export const dataSourceOptions: DataSourceOptions = {
  type: 'mysql',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '3306', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  /* ⛔ ts-node 로 CLI 를 돌리면서 entities 가 dist 를 가리키면, 빌드하지 않은 최신 엔티티 변경이
        migration:generate 에 반영되지 않는다. dist 가 비어 있으면 "엔티티 0개" 로 보고
        전 테이블을 DROP 하는 마이그레이션을 만들어 낸다.
        실행 형태(.ts / .js)에 따라 소스를 고르게 해서 이 사고를 막는다. */
  entities: [IS_TS ? 'src/**/*.entity.ts' : 'dist/**/*.entity.js'],
  migrations: [IS_TS ? 'src/database/migrations/*.ts' : 'dist/database/migrations/*.js'],
  synchronize: false,
  logging: isDbLoggingEnabled(
    process.env.NODE_ENV || 'development',
    process.env.DB_LOGGING,
  ),
  namingStrategy: new CustomNamingStrategy(),
  extra: {
    connectionLimit: 10,
    connectTimeout: parseInt(process.env.EXTERNAL_API_TIMEOUT || '5000', 10),
  },
};

// CLI용 데이터소스
const dataSource = new DataSource(dataSourceOptions);

export default dataSource;
