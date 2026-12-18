import Modal from "@/components/ui/Modal";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";

export type RiskGuide = "criteria" | "process" | "dictionary";

/** 산정 기준·판정 과정·파생지표 사전 안내 창 */
export default function RiskGuideDialog({ guide, onClose }: { guide: RiskGuide | null; onClose: () => void }) {
  const content: Record<RiskGuide, { title: string; lines: string[] }> = {
    criteria: { title: T.guideTitle, lines: [T.guideScore, T.guideDelay, T.guideLoad, T.guideImpact, T.guidePriority] },
    process: { title: T.processTitle, lines: [T.process1, T.process2, T.process3, T.process4, T.process5] },
    dictionary: { title: T.dictionaryTitle, lines: [T.dictD03, T.dictD05, T.dictD09, T.dictD11, T.dictW04, T.dictI03, T.dictI05, T.dictI14] },
  };
  const current = guide ? content[guide] : null;
  return (
    <Modal open={current !== null} title={current?.title ?? ""} onClose={onClose}>
      <ul className="space-y-2 text-label leading-6 text-fg">
        {current?.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Modal>
  );
}
