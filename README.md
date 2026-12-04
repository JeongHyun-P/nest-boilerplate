# NestJS Boilerplate

NestJS Boilerplate (Layered Architecture–based Modular Monolith)

## 기술 스택

- **Framework**: NestJS 11
- **ORM**: TypeORM
- **Database**: MySQL
- **Authentication**: JWT (Passport)
- **File Storage**: AWS S3
- **Mail**: Nodemailer (SMTP)
- **Documentation**: Swagger
- **Logging**: Winston

## 아키텍처 및 설계 원칙

### 컨트롤러 분리 원칙

컨트롤러는 **역할(Role) 단위**로 분리하고, 각 컨트롤러 클래스 레벨에 `@Roles()` 가드를 적용한다.

- 관리자 API → `src/modules/admin/controllers/admin-*.controller.ts`
- 사용자 API → `src/modules/user/controllers/user-*.controller.ts`
- 도메인 모듈에는 컨트롤러를 두지 않고 Service/Entity/DTO만 관리
- 클래스 레벨 가드: `@Roles(Role.ADMIN)` 또는 `@Roles(Role.USER)`를 컨트롤러 클래스에 적용. 메서드 단위 가드는 최소화
- @Public 사용 제한: `@Public()`은 Auth 컨트롤러에 및 일부 경우에 사용. 그 외 모든 API는 USER 또는 ADMIN 역할 필요
- 컨트롤러 완전 분리: 관리자와 사용자가 같은 데이터를 조회하더라도 컨트롤러는 반드시 분리 (확장성 고려)
- 서비스 메서드 분리: 공유 조회 로직은 `xxxByAdmin()`, `xxxByUser()` + `private xxxCommon()`으로 분리

### Route Prefix Convention

컨트롤러의 route prefix는 역할 기반 경로 아래에 중첩

- Admin 컨트롤러: `@Controller('admins/<resource>')` — e.g., `admins/clubs`, `admins/faqs`, `admins/users`
- User 컨트롤러: `@Controller('users/<resource>')` — e.g., `users/clubs`, `users/faqs`, `users/notices`
- 공용 컨트롤러: `auth`, `files`, `health` — 최상위 경로 (역할 prefix 없음)

### 목록 메서드 이름 — 응답 모양이 경로와 이름에 보이게

| 메서드명 | 경로 | 응답 | 용도 |
|---|---|---|---|
| `list` | `GET /` | `{ items, total, page, limit, totalPages }` | 페이징 · 검색 · 정렬이 있는 목록 |
| `listAll` | `GET /all` | 배열 | 페이지 없이 전체를 한 번에 주는 목록. 필터 파라미터는 붙일 수 있다 |

- **페이징이면 `GET /`, 페이징이 없으면 `GET /all`.** 경로만 보고 `data.items` 인지 `data` 인지 안다. 페이징 없는 마스터 화면은 `/all` 하나만 있고 `GET /` 은 만들지 않는다
- **드롭다운도 `GET /all` 을 쓴다.** 별도 `options` 엔드포인트를 만들지 않는다 — 페이징 없는 전체 조회라는 점이 같아서 경로가 둘이면 헷갈린다
- **`/all` 응답은 고르는 데 필요한 값만 담는다.** 본 목록 한 행에 내부 정보가 실리는 리소스는 `/all` 을 경량 DTO 로 따로 만든다
- **필터는 파라미터로 받는다** — `GET /all?active=true`. 비우면 전체를 준다
- 서비스 메서드도 같은 이름(`list` · `listAll`)을 쓴다
- **조회 필터 쿼리 파라미터에는 `example` 을 달지 않는다.** Swagger 「Try it out」 이 그 값을 미리 채워 넣어서, 전체 조회를 해 보려면 매번 지워야 한다. `example` 은 등록·수정 본문(Body) DTO 에만 단다
- 정렬은 `sortBy` · `sortOrder`(`list-sort.decorator.ts`), 컬럼별 필터는 `TextFilter` · `DateFilter` · `BoolFilter`(`column-filter.decorator.ts`)를 쓴다. 쿼리스트링 불리언은 `@ToBoolean()` 을 붙인다 — 전역 암묵 변환이 `'false'` 를 `true` 로 바꾸기 때문이다

### 이미지·첨부는 그 API 에서 직접 받는다

**파일이 딸린 등록·수정은 multipart 로 파일을 함께 받아 서버가 올린다.** 클라이언트에게 업로드 API 를 먼저 부르게 하고 key 를 받아 넘기라고 하지 않는다 — 두 번 왕복해야 하고, 저장에 실패하면 주인 없는 파일이 S3 에 남는다.

- 업로드는 `FileService.uploadImage(file, folder)`(이미지 5MB) · `uploadDocument(file, folder)`(문서 50MB). 폴더는 `FILE_FOLDER_MAP` 에 용도별로 추가한다
- **수정에서 파일을 안 보내면 지금 파일을 그대로 둔다.** 지우는 건 `removeLogo` 같은 별도 플래그로 받는다 — multipart 로는 「빈 값」과 「안 보냄」을 구분하기 어렵다
- **교체·제거로 쓰이지 않게 된 옛 파일은 저장이 끝난 뒤 지운다.** 지우기가 실패해도 저장을 되돌리지 않는다
- multipart 의 목록 칸(같은 키 반복 · 쉼표 이음)은 `@MultipartList()` 로 받는다

### 쓰기 작업 — 트랜잭션과 검증 순서

**여러 행을 만들거나 고치는 작업은 하나의 트랜잭션 안에서 한다.** 한 요청이 두 테이블 이상을 건드리면 전부 커밋되거나 전부 롤백되어야 한다. 중간에 실패해서 한쪽만 남으면 화면에서 보이지 않는 유령 데이터가 된다.

- **검증은 무언가를 만들기 전에 전부 끝낸다.** 값 검사·중복 검사·참조 검사를 앞에 모으고, 그 뒤부터 쓰기만 한다. 만들다가 검증에 걸리는 순서는 금지다
- **다른 서비스의 생성 메서드를 트랜잭션 안에서 부를 때는 `EntityManager` 를 넘겨 합류시킨다.** 그 메서드가 자기 `dataSource.transaction` 을 열면 별개 트랜잭션이라 롤백이 따로 논다. 공용 생성 메서드는 `(..., outerManager?: EntityManager)` 를 받아 `outerManager ? run(outerManager) : this.dataSource.transaction(run)` 형태로 쓴다
- **외부 API 호출(메일 · 외부 조회)은 트랜잭션 밖에서 한다.** 외부가 느리면 그동안 DB 커넥션과 락을 붙잡는다. 결과를 먼저 받아 두고 트랜잭션에 들어간다
- **읽기만 하는 조회는 트랜잭션으로 감싸지 않는다.** 단일 `save` 한 번도 마찬가지다

### 중복 검사 · 유니크 제약

- **유니크가 필요한 엔티티는 `UniqScopedEntity` 를 상속하고 `@Unique('uq_<테이블>_<컬럼>', ['컬럼', 'uniqScope'])` 를 건다.** `@Column({ unique: true })` 는 삭제행까지 걸려 지운 값을 다시 등록할 수 없다
- **`CustomException` 으로 먼저 막고 DB 유니크는 동시 요청 레이스용 최후 방어선으로 둔다.** `ER_DUP_ENTRY` 가 그대로 프론트에 나가면 안 된다
- **값의 유일성을 실제로 들고 있는 테이블을 검사한다.**
- **`NULL` 비교를 조심한다.** SQL 에서 `NULL != 5` 와 `NULL NOT IN (...)` 은 참이 아니다. `(a.ownerId IS NULL OR a.ownerId != :id)` 처럼 쓴다

### 시더

`src/database/seeds/seeders/` 아래 **엔티티(또는 한 묶음)당 파일 하나**, `Seeder` 인터페이스(`name` · `run(): Promise<건수>`) 구현. `run()` 은 멱등해야 하고, 실행 순서는 `DatabaseSeederService` 의 배열 순서다.

### DTO 구성 원칙

- 기능별 파일 분리가 아닌 도메인 단위 파일 구성

```
dto/
├── user.request.dto.ts
└── user.response.dto.ts
```

- Request / Response DTO 분리
- Response DTO는 외부 API 스펙 계약이므로 Entity 및 내부 비즈니스 로직 변경시 DTO는 협의 후 수정

```
src/
├── common/                    # 공통 모듈
│   ├── config/               # 환경설정
│   │   ├── configuration.ts  # 환경변수 로드 및 검증
│   │   └── winston.config.ts # 로깅 설정
│   ├── constants/            # 상수 정의
│   │   ├── role.enum.ts      # 유저 역할
│   │   └── error-message.constant.ts
│   ├── decorators/           # 커스텀 데코레이터
│   │   ├── current-user.decorator.ts
│   │   ├── public.decorator.ts
│   │   └── roles.decorator.ts
│   ├── dto/                  # 공통 DTO
│   │   └── pagination.dto.ts
│   ├── entities/             # 공통 Entity
│   │   └── base.entity.ts
│   ├── filters/              # 예외 필터
│   │   └── http-exception.filter.ts
│   ├── guards/               # 인증/인가 가드
│   │   ├── jwt-auth.guard.ts
│   │   └── roles.guard.ts
│   └── interceptors/         # 인터셉터
│       ├── logging.interceptor.ts
│       └── transform.interceptor.ts
├── database/                  # 데이터베이스 설정
│   ├── migrations/           # 마이그레이션 파일
│   ├── seeds/                # 초기 데이터 시딩
│   │   └── database-seeder.module.ts
│   ├── database.module.ts
│   ├── naming.strategy.ts    # 네이밍 전략
│   └── typeorm.config.ts     # TypeORM CLI 설정
├── modules/                   # 기능 모듈
│   ├── auth/                 # 인증 모듈
│   │   ├── auth.module.ts
│   │   ├── auth.service.ts
│   │   ├── dto/
│   │   └── strategies/
│   │       └── jwt.strategy.ts
│   ├── user/                 # 유저 모듈
│   │   ├── user.module.ts
│   │   ├── user.controller.ts
│   │   ├── user.service.ts
│   │   ├── user.repository.ts
│   │   ├── dto/
│   │   └── entities/
│   │       └── user.entity.ts
│   ├── admin/                # 관리자 모듈
│   │   ├── admin.module.ts
│   │   ├── admin.controller.ts
│   │   ├── admin.service.ts
│   │   ├── admin.repository.ts
│   │   ├── dto/
│   │   └── entities/
│   │       └── admin.entity.ts
│   ├── file/                 # 파일 모듈
│   │   ├── file.module.ts
│   │   ├── file.service.ts
│   │   ├── s3.service.ts
│   │   └── dto/
│   └── mail/                 # 메일 모듈
│       ├── mail.module.ts
│       └── mail.service.ts
├── scheduler/                 # 스케줄러
│   ├── scheduler.module.ts
│   └── mail.scheduler.ts
├── app.module.ts
└── main.ts
```

## 설치 및 실행

```bash
# 의존성 설치
yarn install

# 환경변수 설정
cp env.example .env

# 개발 서버 실행
yarn start:dev

# 프로덕션 빌드
yarn build
yarn start:prod
```

## API 문서

서버 실행 후 Swagger UI 접근:

```
http://localhost:3000/api-docs
```

## 데이터베이스 마이그레이션

```bash
# 마이그레이션 생성
yarn migration:generate src/database/migrations/MigrationName

# 마이그레이션 실행
yarn migration:run

# 마이그레이션 롤백
yarn migration:revert
```

`scripts/` 의 래퍼를 쓰면 드리프트 검사와 빈 DB 전체 실행 검증까지 할 수 있다.

```bash
./scripts/migration.sh generate <이름>  # 초안 생성 — 반드시 파일을 열어 읽고 실행한다
./scripts/migration.sh run              # 미실행 마이그레이션 적용
./scripts/migration.sh check            # 드리프트 검사 — 엔티티와 DB 가 일치하는가
./scripts/migration.sh fresh            # 빈 DB 에 전체 실행 검증 (임시 DB 생성 후 삭제)
./scripts/check.sh                      # 타입 체크 + 빌드
./scripts/db.sh sql "SELECT ..."        # .env 접속 정보로 DB 조회
./scripts/verify-server.sh start|stop   # 3072 포트 검증 서버 (DB_SYNCHRONIZE · DB_DROP_SCHEMA 를 끄고 띄운다)
```

- 타입 변경·컬럼 rename 은 `generate` 가 `DROP + ADD` 로 만든다. `ALTER TABLE ... MODIFY` / `RENAME COLUMN` 으로 손수 고친다
- 마이그레이션은 앱 기동 때 자동 실행하지 않는다(`migrationsRun: false`). 배포 파이프라인에서 명시적으로 돌린다

## 응답 포맷

### 성공 응답

```json
{
  "statusCode": 200,
  "message": "ok",
  "data": { ... }
}
```

### 에러 응답

```json
{
  "statusCode": 400,
  "code": "BAD_REQUEST",
  "message": "에러 메시지"
}
```