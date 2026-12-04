/**
 * 업로드 파일명 정리.
 *
 * multipart 로 온 파일명은 바이트를 latin1 로 읽은 상태라 한글이 깨진다("한글.png" → "íê¸.png").
 * 그래서 다시 바이트로 되돌려 UTF-8 로 읽는다.
 *
 * 또 macOS 는 한글을 자모 분리형(NFD)으로 보낸다 — 화면에는 같아 보여도 문자열이 달라 검색·비교가 어긋나고
 * 폰트에 따라 「ㅎ ㅏ ㄴ」처럼 벌어져 보인다. 합성형(NFC)으로 맞춰 저장한다.
 */
export function decodeUploadFilename(originalName: string): string {
  if (!originalName) {
    return originalName;
  }

  // 이미 UTF-8 로 잘 온 이름을 다시 변환하면 망가지므로, latin1 로 읽었을 때만 되돌린다
  const restored = Buffer.from(originalName, 'latin1').toString('utf8');
  const looksMangled = /[À-ÿ]/.test(originalName) && !restored.includes('�');
  const decoded = looksMangled ? restored : originalName;

  return decoded.normalize('NFC');
}
