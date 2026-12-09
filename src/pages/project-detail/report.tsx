import { useState } from "react";
import { useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/authContext";
import { buildWeeklyReport, defaultReportRange, type WeeklyReportDraft } from "@/features/knowledge/utils/aiDraft";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import ServerWeeklyReport from "@/features/report/components/ServerWeeklyReport";
import { formatDate } from "@/utils/date";
import { stageLabelIn } from "@/utils/stages";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_PROJECTDETAILREPORT_TEXT } from "@/features/project/i18n/literal/projectDetailReport";


export default function ReportPage() {
  const { projectId } = useParams();
  const { mode } = useAuth();
  const { projects, tasks, issues, journals, currentUser } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const range = defaultReportRange();
  const [start, setStart] = useState(range.start);
  const [end, setEnd] = useState(range.end);
  const [draft, setDraft] = useState<WeeklyReportDraft | null>(null);
  const [error, setError] = useState("");
  if (mode === "api") {
    const serverId = project ? projectNumberOf(project, mode) : undefined;
    if (!project || serverId === undefined) return null;
    return <ServerWeeklyReport project={project} projectId={serverId} />;
  }

  if (!project) return null;
  const isPm = project.pmId === currentUser.id;

  const generate = () => {
    if (!start || !end) {
      setError(PROJECT_PROJECTDETAILREPORT_TEXT.giganeulSeontaekhaeJuseyo);
      return;
    }
    if (end < start) {
      setError(PROJECT_PROJECTDETAILREPORT_TEXT.jongryoiliSijakilbodaPpareulSuEopsseupni);
      return;
    }
    setDraft(buildWeeklyReport(project, tasks, issues, journals, start, end));
    setError("");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILREPORT_TEXT.juganRipoteu}</h3>
          <p className="mt-0.5 text-[11.5px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.giganeulSeontaekhaeGeumjuSiljeokChajuGye}</p>
        </div>
        <Badge className="border-amber-200 bg-amber-50 text-amber-700"><i className="ri-sparkling-2-line" /> {PROJECT_PROJECTDETAILREPORT_TEXT.aiChoanDemo}</Badge>
        {!isPm && <Badge className="border-background-300 bg-background-100 text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.pmmanSaengseongGaneung}</Badge>}
      </div>

      <div className="card px-4 py-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILREPORT_TEXT.sijakil}</span>
            <input type="date" className="field w-auto py-1.5 text-[12px]" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILREPORT_TEXT.jongryoil}</span>
            <input type="date" className="field w-auto py-1.5 text-[12px]" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <button type="button" className="btn-primary ml-auto py-1.5" onClick={generate} disabled={!isPm}>
            <i className="ri-file-chart-line" /> {BUTTON_TEXT.generateWeeklyReportDraft}
          </button>
        </div>
        {error && <p className="mt-1 text-[11px] text-rose-600">{error}</p>}
        <p className="mt-1.5 text-[10.5px] text-foreground-500">
          {PROJECT_PROJECTDETAILREPORT_TEXT.jadongBalsonggwaPdfNaebonaegineunIbeonBe}</p>
      </div>

      {!draft ? (
        <div className="card">
          <EmptyState
            icon="ri-file-chart-line"
            title={PROJECT_PROJECTDETAILREPORT_TEXT.saengseongdoenJuganRipoteugaEopsseupnida}
            description={isPm ? PROJECT_PROJECTDETAILREPORT_TEXT.giganeulSeontaekhagoChoaneulSaengseongha : PROJECT_PROJECTDETAILREPORT_TEXT.pmiJuganRipoteuChoaneulSaengseonghalSuIs}
          />
        </div>
      ) : (
        <article className="card px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-background-200 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] text-foreground-500">{project.code}</span>
                <Badge className="border-amber-200 bg-amber-50 text-amber-700">{PROJECT_PROJECTDETAILREPORT_TEXT.demoGyeolgwaAiChoan}</Badge>
              </div>
              <h3 className="mt-1 text-[16px] font-semibold text-foreground-950">{project.name} {PROJECT_PROJECTDETAILREPORT_TEXT.juganRipoteu}</h3>
              <p className="mt-0.5 text-[11px] text-foreground-500">
                {formatDate(draft.period.start)} ~ {formatDate(draft.period.end)} {PROJECT_PROJECTDETAILREPORT_TEXT.jakseongja}{currentUser.name} {PROJECT_PROJECTDETAILREPORT_TEXT.saengseong}{formatDate(range.end)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.jeoncheJincheokryul}</p>
              <p className="text-[22px] font-semibold leading-tight text-primary-600">{draft.progress}%</p>
            </div>
          </div>

          <section className="mt-3">
            <h4 className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILREPORT_TEXT.yoyak}</h4>
            <p className="mt-1 rounded-md border border-background-200 bg-background-100 px-3 py-2 text-[11.5px] leading-5 text-foreground-700">{draft.summary}</p>
          </section>

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <section>
              <h4 className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILREPORT_TEXT.geumjuSiljeok}</h4>
              <ul className="mt-1 space-y-1">
                {[...draft.doneThisWeek, ...draft.progressThisWeek].slice(0, 6).map((task) => (
                  <li key={task.id} className="flex items-center gap-2 rounded border border-background-200 px-2.5 py-1.5 text-[11px]">
                    <i className={task.status === "done" ? "ri-checkbox-circle-fill text-emerald-500" : "ri-time-line text-amber-500"} />
                    <span className="min-w-0 flex-1 truncate text-foreground-800">{task.name}</span>
                    <span className="text-[10px] text-foreground-500">{task.progress}%</span>
                  </li>
                ))}
                {draft.doneThisWeek.length + draft.progressThisWeek.length === 0 && <li className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.haedangGiganeWanryoJinhaengEopmugaEopsse}</li>}
              </ul>
            </section>

            <section>
              <h4 className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILREPORT_TEXT.chajuGyehoek}</h4>
              <ul className="mt-1 space-y-1">
                {draft.nextWeek.slice(0, 6).map((task) => (
                  <li key={task.id} className="flex items-center gap-2 rounded border border-background-200 px-2.5 py-1.5 text-[11px]">
                    <i className="ri-arrow-right-s-line text-primary-500" />
                    <span className="min-w-0 flex-1 truncate text-foreground-800">{task.name}</span>
                    <span className="text-[10px] text-foreground-500">{[stageLabelIn(project, task.stage), formatDate(task.endDate)].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
                {draft.nextWeek.length === 0 && <li className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.chajuYejeongEopmugaEopsseupnida}</li>}
              </ul>
            </section>

            <section>
              <h4 className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILREPORT_TEXT.dangyeMailseuton}</h4>
              <ul className="mt-1 space-y-1">
                {draft.milestones.map((m, index) => (
                  <li key={index} className="flex items-center gap-2 rounded border border-background-200 px-2.5 py-1.5 text-[11px]">
                    <i className="ri-flag-2-line text-amber-500" />
                    <span className="min-w-0 flex-1 text-foreground-800">{m.name}</span>
                    <span className="text-[10px] text-foreground-500">{[stageLabelIn(project, m.stage), formatDate(m.date)].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
                {draft.milestones.length === 0 && <li className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.haedangGiganMailseutoniEopsseupnida}</li>}
              </ul>
            </section>

            <section>
              <h4 className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILREPORT_TEXT.isyu}</h4>
              <ul className="mt-1 space-y-1">
                {draft.issues.slice(0, 5).map((issue) => (
                  <li key={issue.id} className="flex items-center gap-2 rounded border border-background-200 px-2.5 py-1.5 text-[11px]">
                    <i className="ri-error-warning-line text-rose-500" />
                    <span className="min-w-0 flex-1 truncate text-foreground-800">{issue.title}</span>
                    <span className="text-[10px] text-foreground-500">{issue.severity}</span>
                  </li>
                ))}
                {draft.issues.length === 0 && <li className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.mihaegyeolIsyugaEopsseupnida}</li>}
              </ul>
            </section>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <section className="rounded-lg border border-background-200 px-3 py-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILREPORT_TEXT.riseukeuJeomsuwaGeungeo}</h4>
                <span className="text-[18px] font-semibold text-rose-600">{draft.riskScore}{PROJECT_PROJECTDETAILREPORT_TEXT.jeom}</span>
              </div>
              <ul className="mt-1.5 space-y-1">
                {draft.riskEvidence.map((item) => (
                  <li key={item.label} className="flex items-center justify-between text-[11px] text-foreground-700">
                    <span>{item.label}</span>
                    <span className="font-medium text-foreground-900">{item.value}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[10px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.gyuchikGibanDemoJipyoipnidaSiljeBunseokG}</p>
            </section>
            <section className="rounded-lg border border-primary-200 bg-primary-50 px-3 py-2.5">
              <h4 className="text-[12px] font-semibold text-primary-900">{PROJECT_PROJECTDETAILREPORT_TEXT.yocheongsahang}</h4>
              <ul className="mt-1.5 space-y-1">
                {draft.requests.map((request, index) => (
                  <li key={index} className="flex gap-1.5 text-[11px] leading-5 text-primary-900">
                    <i className="ri-arrow-right-s-line mt-0.5" /> {request}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <p className="mt-3 rounded-md bg-background-100 px-3 py-2 text-[10px] leading-4 text-foreground-500">
            {PROJECT_PROJECTDETAILREPORT_TEXT.iRipoteuneunSaempeulDeiteowaGyuchikGiban}</p>
        </article>
      )}
    </div>
  );
}