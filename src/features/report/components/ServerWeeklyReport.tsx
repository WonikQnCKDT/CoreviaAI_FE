import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/authContext";
import { PROJECT_PROJECTDETAILREPORT_TEXT } from "@/features/project/i18n/literal/projectDetailReport";
import { createWeeklyReportDraft, type WeeklyReportDraft, type WeeklyReportTaskLine } from "@/features/report/api/weeklyReportApi";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { TASK_STATUS_LABEL } from "@/shared/i18n/catalog/status";
import { useDemoStore } from "@/stores/DemoStore";
import type { Project, TaskStatus } from "@/types";
import { formatDate } from "@/utils/date";

const TASK_STATUS_FROM_SERVER: Record<string, TaskStatus> = {
  TODO: "todo",
  IN_PROGRESS: "progress",
  REVIEW: "review",
  DONE: "done",
};

const severityLabel = (severity: string) => {
  if (severity === "CRITICAL") return PROJECT_PROJECTDETAILREPORT_TEXT.severityCritical;
  if (severity === "MAJOR") return PROJECT_PROJECTDETAILREPORT_TEXT.severityMajor;
  if (severity === "MINOR") return PROJECT_PROJECTDETAILREPORT_TEXT.severityMinor;
  if (severity === "TRIVIAL") return PROJECT_PROJECTDETAILREPORT_TEXT.severityTrivial;
  return "";
};

const taskStatusLabel = (status: string) => {
  const key = TASK_STATUS_FROM_SERVER[status];
  return key ? TASK_STATUS_LABEL[key] : "";
};

export default function ServerWeeklyReport({ project, projectId }: { project: Project; projectId: number }) {
  const { account } = useAuth();
  const { users, currentUser } = useDemoStore();
  const [start, setStart] = useState(project.startDate);
  const [end, setEnd] = useState(project.endDate);
  const [draft, setDraft] = useState<WeeklyReportDraft | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const me = users.find((user) => user.serverUserId === account?.userId);
  const isPm = !!me && (project.pmId === me.id || project.members.some((member) => member.userId === me.id && member.role === "pm"));

  const generate = async () => {
    if (!start || !end) {
      setError(PROJECT_PROJECTDETAILREPORT_TEXT.giganeulSeontaekhaeJuseyo);
      return;
    }
    if (end < start) {
      setError(PROJECT_PROJECTDETAILREPORT_TEXT.jongryoiliSijakilbodaPpareulSuEopsseupni);
      return;
    }
    setPending(true);
    setError("");
    const result = await createWeeklyReportDraft(projectId, start, end);
    setPending(false);
    if ("failure" in result) {
      const failure = result.failure;
      setError(failure.kind === "http" && failure.message
        ? failure.message
        : PROJECT_PROJECTDETAILREPORT_TEXT.serverRequestFailed);
      return;
    }
    setDraft(result.data);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILREPORT_TEXT.juganRipoteu}</h3>
          <p className="mt-0.5 text-[11.5px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.giganeulSeontaekhaeGeumjuSiljeokChajuGye}</p>
        </div>
        <Badge className="border-primary-200 bg-primary-50 text-primary-700"><i className="ri-sparkling-2-line" /> {PROJECT_PROJECTDETAILREPORT_TEXT.aiChoan}</Badge>
        {!isPm && <Badge className="border-background-300 bg-background-100 text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.pmmanSaengseongGaneung}</Badge>}
      </div>

      <div className="card px-4 py-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILREPORT_TEXT.sijakil}</span>
            <input type="date" className="field w-auto py-1.5 text-[12px]" value={start} onChange={(event) => setStart(event.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILREPORT_TEXT.jongryoil}</span>
            <input type="date" className="field w-auto py-1.5 text-[12px]" value={end} onChange={(event) => setEnd(event.target.value)} />
          </label>
          <button type="button" className="btn-primary ml-auto py-1.5" onClick={generate} disabled={!isPm || pending}>
            <i className="ri-file-chart-line" /> {pending ? PROJECT_PROJECTDETAILREPORT_TEXT.generating : BUTTON_TEXT.generateWeeklyReportDraft}
          </button>
        </div>
        {error && <p role="status" className="mt-1 text-[11px] text-rose-600">{error}</p>}
        <p className="mt-1.5 text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.jadongBalsonggwaPdfNaebonaegineunIbeonBe}</p>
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
              <span className="text-[10.5px] text-foreground-500">{project.code}</span>
              <h3 className="mt-1 text-[16px] font-semibold text-foreground-950">{project.name} {PROJECT_PROJECTDETAILREPORT_TEXT.juganRipoteu}</h3>
              <p className="mt-0.5 text-[11px] text-foreground-500">
                {formatDate(draft.startDate)} ~ {formatDate(draft.endDate)} {PROJECT_PROJECTDETAILREPORT_TEXT.jakseongja} {currentUser.name}
                {draft.phaseName ? ` · ${draft.phaseName}` : ""}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.jeoncheJincheokryul}</p>
              <p className="text-[22px] font-semibold leading-tight text-primary-600">{draft.progress}%</p>
            </div>
          </div>

          <section className="mt-3">
            <h4 className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILREPORT_TEXT.yoyak}</h4>
            <p className="mt-1 rounded-md border border-background-200 bg-background-100 px-3 py-2 text-[11.5px] leading-5 text-foreground-700">
              {draft.draftText ?? PROJECT_PROJECTDETAILREPORT_TEXT.aiDraftMissing}
            </p>
          </section>

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <TaskSection title={PROJECT_PROJECTDETAILREPORT_TEXT.geumjuSiljeok} tasks={[...draft.doneThisWeek, ...draft.inProgressThisWeek]} empty={PROJECT_PROJECTDETAILREPORT_TEXT.haedangGiganeWanryoJinhaengEopmugaEopsse} />
            <TaskSection title={PROJECT_PROJECTDETAILREPORT_TEXT.chajuGyehoek} tasks={draft.nextWeek} empty={PROJECT_PROJECTDETAILREPORT_TEXT.chajuYejeongEopmugaEopsseupnida} />
            <section>
              <h4 className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILREPORT_TEXT.dangyeMailseuton}</h4>
              <ul className="mt-1 space-y-1">
                {draft.milestones.map((milestone) => (
                  <li key={milestone.id} className="flex items-center gap-2 rounded border border-background-200 px-2.5 py-1.5 text-[11px]">
                    <i className="ri-flag-2-line text-amber-500" />
                    <span className="min-w-0 flex-1 text-foreground-800">{milestone.name}</span>
                    <span className="text-[10px] text-foreground-500">{milestone.date ? formatDate(milestone.date) : ""}</span>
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
                    <span className="text-[10px] text-foreground-500">{severityLabel(issue.severity)}</span>
                  </li>
                ))}
                {draft.issues.length === 0 && <li className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.mihaegyeolIsyugaEopsseupnida}</li>}
              </ul>
            </section>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <section className="rounded-lg border border-background-200 px-3 py-2.5">
              <h4 className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILREPORT_TEXT.riseukeuJeomsuwaGeungeo}</h4>
              <ul className="mt-1.5 space-y-1">
                <CountLine label={PROJECT_PROJECTDETAILREPORT_TEXT.delayCount} value={draft.delayCount} />
                <CountLine label={PROJECT_PROJECTDETAILREPORT_TEXT.bottleneckCount} value={draft.bottleneckCount} />
                <CountLine label={PROJECT_PROJECTDETAILREPORT_TEXT.overloadCount} value={draft.overloadCount} />
                <CountLine label={PROJECT_PROJECTDETAILREPORT_TEXT.worklogCount} value={draft.worklogCount} />
              </ul>
              <p className="mt-1.5 text-[10px] text-foreground-500">{PROJECT_PROJECTDETAILREPORT_TEXT.serverFactsNote}</p>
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
        </article>
      )}
    </div>
  );
}

function TaskSection({ title, tasks, empty }: { title: string; tasks: WeeklyReportTaskLine[]; empty: string }) {
  return (
    <section>
      <h4 className="text-[12px] font-semibold text-foreground-900">{title}</h4>
      <ul className="mt-1 space-y-1">
        {tasks.slice(0, 6).map((task) => (
          <li key={task.id} className="flex items-center gap-2 rounded border border-background-200 px-2.5 py-1.5 text-[11px]">
            <i className={task.status === "DONE" ? "ri-checkbox-circle-fill text-emerald-500" : "ri-time-line text-amber-500"} />
            <span className="min-w-0 flex-1 truncate text-foreground-800">{task.name}</span>
            <span className="text-[10px] text-foreground-500">{taskStatusLabel(task.status)} {task.progress}%</span>
          </li>
        ))}
        {tasks.length === 0 && <li className="text-[11px] text-foreground-500">{empty}</li>}
      </ul>
    </section>
  );
}

function CountLine({ label, value }: { label: string; value: number }) {
  return (
    <li className="flex items-center justify-between text-[11px] text-foreground-700">
      <span>{label}</span>
      <span className="font-medium text-foreground-900">{value}</span>
    </li>
  );
}
