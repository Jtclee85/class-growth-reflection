/** 학생 접속 주소에 학급 코드를 붙인다 (브라우저에서도 쓰는 순수 함수) */
export function studentLink(base: string, classCode: string): string {
  return `${base}?c=${encodeURIComponent(classCode)}`;
}
