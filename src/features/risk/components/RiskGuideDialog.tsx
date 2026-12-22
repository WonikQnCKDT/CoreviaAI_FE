import { useState } from "react";
import Modal from "@/components/ui/Modal";
import { RISK_DASHBOARD_TEXT as T } from "@/features/risk/i18n/ko";
import { RISK_GUIDE_TEXT as G } from "@/features/risk/i18n/guide";

export type RiskGuide = "criteria" | "process" | "dictionary";

const TYPES = ["delay", "overload", "impact"] as const;
type RiskType = typeof TYPES[number];
const CODES = {
  delay: ["D01", "D02", "D03", "D04", "D05", "D06", "D07", "D08", "D09", "D10", "D11"],
  overload: ["W01", "W02", "W03", "W04", "W05", "W06", "W07"],
  impact: ["I01", "I02", "I03", "I04", "I05", "I06", "I07", "I08", "I09", "I10", "I11", "I12", "I13", "I14"],
} as const;
const RULES = {
  delay: ["delay0", "delay1", "delay2", "delay3", "delay4"],
  overload: ["overload0", "overload1"],
  impact: ["impact0", "impact1", "impact2", "impact3"],
} as const;
const CAUSES = ["impact4", "impact5", "impact6"] as const;
type Rule = typeof RULES[RiskType][number] | typeof CAUSES[number];

function GuideTable({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table aria-label={title} className={`w-full min-w-[32rem] border-collapse text-left text-label ${head.length === 2 ? "table-fixed" : ""}`}>
        {head.length === 2 && <colgroup><col className="w-[36%]" /><col /></colgroup>}
        <thead className="bg-surface-subtle text-fg-strong">
          <tr>{head.map((cell, i) => <th key={i} scope="col" className="border-b border-line px-3 py-2 font-semibold whitespace-nowrap">{cell}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-line-subtle last:border-0">
              {row.map((cell, j) => <td key={j} className="px-3 py-2 align-top leading-6 break-words font-normal">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProcessTable({ title, rules }: { title: string; rules: readonly Rule[] }) {
  const rows = rules.map((rule) => [G[`${rule}Status`], G[`${rule}Rule`]]);
  return <GuideTable title={title} head={[G.judgment, G.condition]} rows={rows} />;
}

function ReferenceContent({ guide }: { guide: "process" | "dictionary" }) {
  const [type, setType] = useState<RiskType>("delay");
  const title = G[`${type}Title`];
  const codes = CODES[type];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {TYPES.map((item) => (
          <button key={item} type="button" aria-pressed={item === type} onClick={() => setType(item)}
            className={`rounded-lg border px-3 py-2 text-label font-medium ${item === type ? "border-line-focus bg-action-soft text-fg-selected" : "border-line bg-surface text-fg hover:bg-surface-hover"}`}>
            {G[`${item}Title`]}
          </button>
        ))}
      </div>
      <h4 className="font-semibold text-fg-strong">{title} {guide === "dictionary" && `(${codes[0]}–${codes[codes.length - 1]})`}</h4>
      {guide === "dictionary" ? (
        <GuideTable title={title} head={[G.code, G.name, G.unit, G.formula, G.meaning]}
          rows={codes.map((code) => [code, G[`${code}Name`], G[`${code}Unit`], G[`${code}Formula`], G[`${code}Meaning`]])} />
      ) : (
        <>
          <p className="text-label leading-6 text-fg">{G[`${type}Intro`]}</p>
          <ProcessTable title={title} rules={RULES[type]} />
          {type === "impact" && (
            <>
              <h4 className="font-semibold text-fg-strong">{G.causeTitle}</h4>
              <ProcessTable title={G.causeTitle} rules={CAUSES} />
            </>
          )}
          <p className="rounded-lg bg-surface-subtle p-3 text-label leading-6 text-fg">{G[`${type}Note`]}</p>
        </>
      )}
    </div>
  );
}

/** 산정 기준·판정 과정·파생지표 사전 안내 창 */
export default function RiskGuideDialog({ guide, onClose }: { guide: RiskGuide | null; onClose: () => void }) {
  const titles = { criteria: T.guideTitle, process: T.processTitle, dictionary: T.dictionaryTitle };
  return (
    <Modal open={guide !== null} title={guide ? titles[guide] : ""} onClose={onClose} width={guide === "criteria" ? undefined : "max-w-5xl"}>
      {guide === "criteria" ? (
        <ul className="space-y-2 text-label leading-6 text-fg">
          {[T.guideScore, T.guideDelay, T.guideLoad, T.guideImpact, T.guidePriority].map((line) => <li key={line}>{line}</li>)}
        </ul>
      ) : guide && <ReferenceContent key={guide} guide={guide} />}
    </Modal>
  );
}
