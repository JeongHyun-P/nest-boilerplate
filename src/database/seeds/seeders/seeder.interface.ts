/**
 * 엔티티별 시더 — 파일 하나가 엔티티(또는 한 묶음) 하나를 맡는다.
 *
 * run() 은 멱등해야 한다. 재기동마다 돌기 때문에 "이미 있으면 건너뛴다" 가 각 시더 안에 있어야 한다.
 * 실행 순서는 DatabaseSeederService 의 배열 순서다 — 참조하는 쪽이 참조되는 쪽 뒤에 온다.
 */
export interface Seeder {
  // 로그용 이름
  readonly name: string;
  // 넣은 건수를 돌려준다. 0 이면 이미 있어서 건너뛴 것
  run(): Promise<number>;
}
