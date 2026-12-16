import { useEffect, useRef, useState, type FocusEvent } from "react";

/** 아래쪽 알림(스낵바·올리기 결과)이 떠 있는 시간. 마우스를 올리거나 포커스가 안에 있으면 멈춘다 */
export const SNACKBAR_MS = 7000;

/**
 * active인 동안 SNACKBAR_MS 뒤에 onClose를 부른다. 안의 버튼을 누를 수 있도록 마우스·키보드 포커스가 머무는 동안은 멈춘다.
 * 돌려주는 핸들러를 알림 상자에 붙인다.
 */
export const useAutoClose = function (active: boolean, onClose: () => void) {
  const [paused, setPaused] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active || paused) return;
    const timer = window.setTimeout(() => closeRef.current(), SNACKBAR_MS);
    return () => window.clearTimeout(timer);
  }, [active, paused]);

  return {
    onMouseEnter: () => setPaused(true),
    onMouseLeave: () => setPaused(false),
    onFocus: () => setPaused(true),
    onBlur: (event: FocusEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
    },
  };
};
