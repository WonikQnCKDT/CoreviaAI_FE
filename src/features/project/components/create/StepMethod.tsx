import { Badge } from "@/components/ui/Badge";
import { STAGES } from "@/utils/ui";import { PROJECT_CREATESTEPMETHOD_TEXT } from "@/features/project/i18n/literal/createStepMethod";


export default function StepMethod() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border-2 border-primary-400 bg-primary-50 px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[13.5px] font-semibold text-foreground-950">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-background-50 text-primary-600">
                <i className="ri-flow-chart text-[15px]" aria-hidden="true" />
              </span>
              {PROJECT_CREATESTEPMETHOD_TEXT.pokposu}</span>
            <Badge className="border-primary-300 bg-background-50 text-primary-700">
              <i className="ri-check-line" aria-hidden="true" />
              {PROJECT_CREATESTEPMETHOD_TEXT.seontaekdoem}</Badge>
          </div>
          <p className="mt-2.5 text-[11.5px] leading-5 text-foreground-600">
            {PROJECT_CREATESTEPMETHOD_TEXT.bunseokSeolgyeGaebalTeseuteuIhaengSunseo}</p>
          <ul className="mt-2.5 space-y-1 text-[11px] text-foreground-600">
            <li className="flex items-center gap-1.5">
              <i className="ri-check-line text-primary-600" aria-hidden="true" /> {PROJECT_CREATESTEPMETHOD_TEXT.dangyebyeolWbsJadongSaengseong}</li>
            <li className="flex items-center gap-1.5">
              <i className="ri-check-line text-primary-600" aria-hidden="true" /> {PROJECT_CREATESTEPMETHOD_TEXT.mailseutonDDayGwanri}</li>
            <li className="flex items-center gap-1.5">
              <i className="ri-check-line text-primary-600" aria-hidden="true" /> {PROJECT_CREATESTEPMETHOD_TEXT.geiteuSeunginHuDangyeJeonhwan}</li>
          </ul>
        </div>

        <div className="cursor-not-allowed rounded-xl border border-dashed border-background-300 bg-background-100 px-4 py-4 opacity-70">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[13.5px] font-semibold text-foreground-500">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-background-200 text-foreground-500">
                <i className="ri-loop-left-line text-[15px]" aria-hidden="true" />
              </span>
              {PROJECT_CREATESTEPMETHOD_TEXT.aejail}</span>
            <Badge className="border-background-300 bg-background-50 text-foreground-500">{PROJECT_CREATESTEPMETHOD_TEXT.chuhuJiwon}</Badge>
          </div>
          <p className="mt-2.5 text-[11.5px] leading-5 text-foreground-500">
            {PROJECT_CREATESTEPMETHOD_TEXT.seupeurinteuwaBaekrogeuGibanUnyeongeunDa}</p>
        </div>
      </div>

      <div className="rounded-xl border border-background-200 bg-background-100 px-4 py-3.5">
        <p className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground-900">
          <i className="ri-route-line text-primary-500" aria-hidden="true" />
          {PROJECT_CREATESTEPMETHOD_TEXT.dangyeHeureum}</p>
        <ol className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {STAGES.map((stage, index) => (
            <li key={stage.key} className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-background-300 bg-background-50 px-2.5 py-1.5 text-[11.5px] font-medium text-foreground-800">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary-100 text-[10px] font-semibold text-primary-700">
                  {index + 1}
                </span>
                {stage.label}
              </span>
              {index < STAGES.length - 1 && (
                <i className="ri-arrow-right-s-line text-[13px] text-foreground-400" aria-hidden="true" />
              )}
            </li>
          ))}
        </ol>
        <p className="mt-2.5 text-[10.5px] leading-4 text-foreground-500">
          {PROJECT_CREATESTEPMETHOD_TEXT.gakDangyeneunPilsuSanchulmuliSeungindoee}</p>
      </div>
    </div>
  );
}