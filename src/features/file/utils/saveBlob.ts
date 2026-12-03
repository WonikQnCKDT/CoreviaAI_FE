/**
 * 받은 파일을 브라우저의 내려받기로 저장한다.
 * 다른 멤버가 올린 내용이라 믿을 수 없으므로, HTML·SVG가 우리 주소에서 열려 실행되지 않게 형식을 octet-stream으로 바꾼다.
 */
export const saveBlob = function (blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob.slice(0, blob.size, "application/octet-stream"));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // 브라우저가 내려받기를 시작한 뒤에 주소를 푼다
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};
