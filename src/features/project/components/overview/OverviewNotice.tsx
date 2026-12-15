import { useEffect, useRef, useState } from "react";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT as T } from "@/features/project/i18n/literal/projectDetailOverview";

/**
 * 고정 공지: 테두리 박스 없이 한 줄 띠로 보인다. 한 줄을 넘으면 펼치기·접기 버튼을 둔다.
 * 넘는지는 그려진 폭으로 판단하므로 창 크기가 바뀌면 다시 잰다.
 */
export default function OverviewNotice({ notice }: { notice: string }) {
  const [open, setOpen] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const measure = () => {
      const node = textRef.current;
      if (node && !open) setOverflow(node.scrollWidth > node.clientWidth + 1);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [notice, open]);

  return (
    <div className="flex items-start gap-2.5 rounded-md bg-amber-50 px-4 py-2.5 text-amber-900">
      <i className="ri-pushpin-2-fill mt-0.5 text-[15px] text-amber-500" aria-hidden="true" />
      <p ref={textRef} className={`min-w-0 flex-1 text-[13.5px] leading-6 ${open ? "whitespace-pre-line [word-break:keep-all]" : "truncate"}`}>
        <span className="mr-2 font-semibold">{T.pinnedNotice}</span>
        {notice}
      </p>
      {(overflow || open) && (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={open ? T.noticeCollapse : T.noticeExpand}
          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-amber-700 hover:bg-amber-100"
        >
          <i className={open ? "ri-arrow-up-s-line" : "ri-arrow-down-s-line"} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
