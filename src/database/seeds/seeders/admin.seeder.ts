import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Admin } from '../../../modules/admin/entities/admin.entity';
import { AdminStatus } from '../../../modules/admin/constants/admin-status.enum';
import { Seeder } from './seeder.interface';

// 초기 관리자 — ADMIN_INITIAL_LOGIN_ID · ADMIN_INITIAL_PASSWORD 로 한 명을 만든다. 이미 있으면 건너뛴다
@Injectable()
export class AdminSeeder implements Seeder {
  readonly name = '초기 관리자';
  private readonly logger = new Logger(AdminSeeder.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Admin)
    private readonly adminRepository: Repository<Admin>,
  ) {}

  async run(): Promise<number> {
    const loginId = this.configService.get<string>('admin.initialLoginId');
    const password = this.configService.get<string>('admin.initialPassword');

    if (!loginId || !password) {
      this.logger.warn('초기 관리자 설정이 없어 생성을 건너뜁니다.');
      return 0;
    }

    const count = await this.adminRepository.count({ where: { loginId } });
    if (count > 0) {
      return 0;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await this.adminRepository.save(
      this.adminRepository.create({
        loginId,
        password: hashedPassword,
        name: 'Initial Admin',
        status: AdminStatus.ACTIVE,
      }),
    );
    return 1;
  }
}
