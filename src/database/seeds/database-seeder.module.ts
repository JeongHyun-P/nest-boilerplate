import { Module } from '@nestjs/common';
import { DatabaseSeederService } from './database-seeder.service';
import { AdminModule } from '../../modules/admin/admin.module';
import { AdminSeeder } from './seeders/admin.seeder';

// 시더 모듈 — 시더가 쓰는 리포지토리·서비스를 가진 도메인 모듈을 import 하고, 시더 클래스를 provider 로 등록한다
@Module({
  imports: [AdminModule],
  providers: [DatabaseSeederService, AdminSeeder],
})
export class DatabaseSeederModule {}
