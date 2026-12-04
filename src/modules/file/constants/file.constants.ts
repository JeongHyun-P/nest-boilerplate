// 허용된 이미지 MIME 타입
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

// 허용된 이미지 MIME 타입 정규식 (Validator용)
export const ALLOWED_IMAGE_TYPES_REGEX = /^image\/(jpeg|png|gif|webp)$/;

// 최대 파일 크기 (5MB) — 이미지 · 일반 첨부
export const MAX_FILE_SIZE = 5 * 1024 * 1024;

// 문서 최대 크기 (50MB) — 보고서 · 자료 파일(pdf · xlsx · pptx · hwp · zip) 용. 화면에 바로 뜨는 이미지(MAX_FILE_SIZE)와는 별개다
export const MAX_DOCUMENT_SIZE = 50 * 1024 * 1024;
export const MAX_DOCUMENT_SIZE_LABEL = '50MB';

// 파일 업로드 키 (용도)
export enum FileUploadKey {
  ATTACHMENT = 'attachment', // 첨부파일
}

// 파일 업로드 키 - 폴더 매핑
export const FILE_FOLDER_MAP: Record<FileUploadKey, string> = {
  [FileUploadKey.ATTACHMENT]: 'attachment',
};

// 기본 폴더
export const DEFAULT_UPLOAD_FOLDER = 'uploads';
