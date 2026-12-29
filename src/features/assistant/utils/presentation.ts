/**
 * 채팅창 이스터 에그: 이 명령을 입력하면 서버에 묻지 않고 팀 발표자료를 연다.
 * 자료는 public/presentation/coreviaaipjt/ 의 정적 파일이다. 로그인 없이도 주소로 열 수 있으므로
 * 공개해도 되는 내용(멘토 실명·소속, 팀원 사진, 모델 단가를 뺀 판)만 둔다.
 */
export const PRESENTATION_COMMAND = "/coreviaaipjt";
export const PRESENTATION_SLIDE_COUNT = 27;
/** 시연 영상이 들어가는 쪽(1부터 센다) */
export const PRESENTATION_VIDEO_SLIDE = 24;

const BASE = `${__BASE_PATH__.replace(/\/$/, "")}/presentation/coreviaaipjt`;

/** 앞뒤 공백과 대소문자는 무시하고, 명령만 있을 때만 맞다고 본다 */
export const isPresentationCommand = (text: string): boolean => text.trim().toLowerCase() === PRESENTATION_COMMAND;

export const slideImageUrl = (page: number): string => `${BASE}/slide-${String(page).padStart(2, "0")}.webp`;

export const PRESENTATION_VIDEO_URL = `${BASE}/demo.mp4`;
