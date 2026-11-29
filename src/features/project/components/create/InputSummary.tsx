import { diffDays, formatDate } from "@/utils/date";
import { VISIBILITY_LABEL } from "@/utils/ui";
import type { User } from "@/types";
import type { ProjectFormState } from "@/features/project/types";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";import { PROJECT_CREATEINPUTSUMMARY_TEXT } from "@/features/project/i18n/literal/createInputSummary";
import { formatLabel } from "@/shared/i18n/store";


interface InputSummaryProps {
  form: ProjectFormState;
  users: User[];
  issuedCode: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function InputSummary({ form, users, issuedCode, onCancel, onConfirm }: InputSummaryProps) {
  const pm = users.find((user) => user.id === form.pmId);
  const days = form.startDate && form.endDate ? Math.max(diffDays(form.startDate, form.endDate) + 1, 0) : 0;

  const rows: { label: string; value: string }[] = [
    { label: PROJECT_CREATEINPUTSUMMARY_TEXT.peurojekteumyeong, value: form.name.trim() || "-" },
    { label: PROJECT_CREATEINPUTSUMMARY_TEXT.jugwanBuseo, value: form.dept || "-" },
    { label: "PM", value: pm ? `${pm.name} · ${pm.dept}` : "-" },
    { label: PROJECT_CREATEINPUTSUMMARY_TEXT.gigan, value: formatLabel(PROJECT_CREATEINPUTSUMMARY_TEXT.p1P2P3Il, { p1: formatDate(form.startDate), p2: formatDate(form.endDate), p3: days }) },
    { label: PROJECT_CREATEINPUTSUMMARY_TEXT.gonggaeBeomwi, value: VISIBILITY_LABEL[form.visibility] },
    { label: PROJECT_CREATEINPUTSUMMARY_TEXT.sikbyeolKodeu, value: issuedCode },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background-50 text-primary-600">
          <i className="ri-file-list-3-line text-[16px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-foreground-950">{PROJECT_CREATEINPUTSUMMARY_TEXT.ipryeokhanGibonJeongboreulHwakinhaeJusey}</p>
          <p className="mt-0.5 text-[11px] leading-4 text-foreground-600">
            {PROJECT_CREATEINPUTSUMMARY_TEXT.naeyongiMateumyeonDaeumDangyeinUnyeongBa}</p>
        </div>
      </div>

      <dl className="overflow-hidden rounded-xl border border-background-200">
        {rows.map((row, index) => (
          <div
            key={row.label}
            className={`flex items-start justify-between gap-4 px-4 py-2.5 ${index % 2 === 0 ? "bg-background-50" : "bg-background-100"}`}
          >
            <dt className="shrink-0 text-[11.5px] text-foreground-500">{row.label}</dt>
            <dd className="min-w-0 text-right text-[12px] font-medium text-foreground-900">{row.value}</dd>
          </div>
        ))}
        {form.description.trim() && (
          <div className="flex items-start justify-between gap-4 border-t border-background-200 bg-background-50 px-4 py-2.5">
            <dt className="shrink-0 text-[11.5px] text-foreground-500">{PROJECT_CREATEINPUTSUMMARY_TEXT.seolmyeong}</dt>
            <dd className="min-w-0 whitespace-pre-line break-words text-right text-[11.5px] leading-5 text-foreground-800">
              {form.description.trim()}
            </dd>
          </div>
        )}
      </dl>

      <div className="rounded-xl border border-background-200 bg-background-50 px-4 py-4">
        <p className="text-center text-[12.5px] font-medium text-foreground-900">{PROJECT_CREATEINPUTSUMMARY_TEXT.jeongmalIdaeroSaengseonghasigessseupnikk}</p>
        <div className="mt-3 flex items-center justify-center gap-2">
          <button type="button" className="btn-outline min-w-[104px] whitespace-nowrap" onClick={onCancel}>
            {BUTTON_TEXT.no}
          </button>
          <button type="button" className="btn-primary min-w-[104px] whitespace-nowrap" onClick={onConfirm}>
            {BUTTON_TEXT.yes}
            <i className="ri-arrow-right-line" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}