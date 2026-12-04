import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Seeder } from './seeders/seeder.interface';
import { AdminSeeder } from './seeders/admin.seeder';

/**
 * 초기 데이터 시딩 — 앱 기동 때 엔티티별 시더를 순서대로 돌린다.
 *
 * 시더 파일은 seeders/ 아래 엔티티 하나당 하나. 새 시더는 만들어서 모듈 providers 에 등록하고 아래 배열에 끼우면 된다.
 * 순서가 의미 있다 — 참조하는 쪽이 참조되는 쪽 뒤에 온다.
 */
@Injectable()
export class DatabaseSeederService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseSeederService.name);
  private readonly seeders: Seeder[];

  constructor(admin: AdminSeeder) {
    this.seeders = [admin];
  }

  async onModuleInit() {
    this.logger.log('초기 데이터 시딩 시작...');
    for (const seeder of this.seeders) {
      const inserted = await seeder.run();
      if (inserted > 0) {
        this.logger.log(`  · ${seeder.name}: ${inserted}건 생성`);
      }
    }
    this.logger.log('초기 데이터 시딩 완료.');
  }
}
