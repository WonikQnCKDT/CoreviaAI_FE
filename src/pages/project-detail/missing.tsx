import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import ServerMissingTasksView from "@/features/task/components/ServerMissingTasksView";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { useDemoStore } from "@/stores/DemoStore";
import { Badge } from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import EmptyState from "@/components/ui/EmptyState";
import { collectMissing, MISSING_LABEL, type MissingType } from "@/utils/business";
import { formatDate, TODAY } from "@/utils/date";
import { stageLabelIn } from "@/utils/stages";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { MISSING_TAB_TEXT } from "@/shared/i18n/catalog/menu";
import { PROJECT_PROJECTDETAILMISSING_TEXT } from "@/features/project/i18n/literal/projectDetailMissing";


const TABS: { key: "all" | MissingType; label: string; icon: string }[] = [
  { key: "all", icon: "ri-list-check", get label() { return MISSING_TAB_TEXT.all; } },
  { key: "meeting", icon: "ri-file-text-line", get label() { return MISSING_TAB_TEXT.meeting; } },
  { key: "unassigned", icon: "ri-user-unfollow-line", get label() { return MISSING_TAB_TEXT.unassigned; } },
  { key: "overdue", icon: "ri-alarm-warning-line", get label() { return MISSING_TAB_TEXT.overdue; } },
  { key: "stale", icon: "ri-time-line", get label() { return MISSING_TAB_TEXT.stale; } },
];

function DemoMissingPage() {
  const { projectId } = useParams();
  const { projects, tasks, meetings, journals, users, currentUser, openTask } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const isPm = project?.pmId === currentUser.id;
  const [tab, setTab] = useState<"all" | MissingType>("all");

  const items = useMemo(() => {
    if (!project) return [];
    return collectMissing(project, tasks, meetings, journals, currentUser, Boolean(isPm));
  }, [project, tasks, meetings, journals, currentUser, isPm]);

  if (!project) return null;

  const counts = {
    all: items.length,
    meeting: items.filter((i) => i.type === "meeting").length,
    unassigned: items.filter((i) => i.type === "unassigned").length,
    overdue: items.filter((i) => i.type === "overdue").length,
    stale: items.filter((i) => i.type === "stale").length,
  };
  const filtered = tab === "all" ? items : items.filter((i) => i.type === tab);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILMISSING_TEXT.nurakUisimEopmu}</h3>
          <p className="mt-0.5 text-[11.5px] text-foreground-500">
            {isPm ? PROJECT_PROJECTDETAILMISSING_TEXT.pmeunPeurojekteuJeoncheHangmokeulJohoeha : PROJECT_PROJECTDETAILMISSING_TEXT.membeoneunBoninegeBaejeongdoenHangmokman} {PROJECT_PROJECTDETAILMISSING_TEXT.gijunil}{formatDate(TODAY)}
          </p>
        </div>
        <Badge className={isPm ? "border-primary-200 bg-primary-50 text-primary-700" : "border-background-300 bg-background-100 text-foreground-600"}>
          <i className="ri-shield-user-line" /> {isPm ? PROJECT_PROJECTDETAILMISSING_TEXT.pmJeoncheJohoe : PROJECT_PROJECTDETAILMISSING_TEXT.boninHangmokman}
        </Badge>
      </div>

      <div className="card flex flex-wrap items-center gap-1 p-1">
        {TABS.map((entry) => (
          <button
            key={entry.key}
            type="button"
            onClick={() => setTab(entry.key)}
            className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[11.5px] font-medium transition ${
              tab === entry.key
                ? "bg-primary-500 text-background-50 shadow-sm"
                : "text-foreground-600 hover:bg-background-100"
            }`}
          >
            <i className={entry.icon} />
            {entry.label}
            <span className={`rounded-full px-1.5 text-[10px] tabular-nums ${tab === entry.key ? "bg-background-50/25 text-background-50" : "bg-background-200 text-foreground-600"}`}>
              {counts[entry.key]}
            </span>
          </button>
        ))}
      </div>

      <section className="card overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon="ri-checkbox-circle-line"
            title={PROJECT_PROJECTDETAILMISSING_TEXT.nurakUisimHangmokiEopsseupnida}
            description={tab === "all" ? PROJECT_PROJECTDETAILMISSING_TEXT.hyeonjaeGijuneuroHwakindoenNurakUisimEop : PROJECT_PROJECTDETAILMISSING_TEXT.seontaekhanSayueHaedanghaneunHangmokiEop}
          />
        ) : (
          <ul className="divide-y divide-background-200">
            {filtered.map((item) => {
              const assignee = users.find((u) => u.id === item.assigneeId);
              return (
                <li key={item.key} className="flex flex-wrap items-start gap-2.5 px-4 py-3">
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] ${
                    item.type === "overdue" ? "bg-rose-50 text-rose-600" : item.type === "unassigned" ? "bg-amber-50 text-amber-600" : item.type === "stale" ? "bg-primary-50 text-primary-600" : "bg-background-100 text-foreground-500"
                  }`}>
                    <i className={TABS.find((t) => t.key === item.type)?.icon || "ri-question-line"} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[12.5px] font-medium text-foreground-900">{item.title}</span>
                      <Badge className="border-background-300 bg-background-100 text-foreground-600">{MISSING_LABEL[item.type]}</Badge>
                      {stageLabelIn(project, item.stage) && <span className="text-[10.5px] text-foreground-500">{stageLabelIn(project, item.stage)}</span>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-foreground-600">{item.reason}</p>
                    <p className="text-[10.5px] text-foreground-500">{item.detail}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-foreground-500">
                      <span className="flex items-center gap-1">
                        {assignee ? <Avatar name={assignee.name} size="xs" /> : <i className="ri-user-unfollow-line" />}
                        {assignee?.name || PROJECT_PROJECTDETAILMISSING_TEXT.damdangjaMijijeong}
                      </span>
                      <span>{PROJECT_PROJECTDETAILMISSING_TEXT.gihan}{formatDate(item.dueDate)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.taskId && (
                      <>
                        <button
                          type="button"
                          className="btn-outline py-1.5 text-[11px]"
                          onClick={() => openTask(item.taskId!)}
                        >
                          <i className="ri-side-bar-line" /> {BUTTON_TEXT.taskDetail}
                        </button>
                        <Link to={`/projects/${project.id}/wbs`} className="btn-ghost py-1.5 text-[11px]">
                          <i className="ri-node-tree" /> WBS
                        </Link>
                      </>
                    )}
                    {item.meetingId && (
                      <Link to={`/projects/${project.id}/notes?tab=meeting&meeting=${item.meetingId}`} className="btn-outline py-1.5 text-[11px]">
                        <i className="ri-file-text-line" /> {PROJECT_PROJECTDETAILMISSING_TEXT.hoeuirokWonbon}</Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="rounded-lg border border-background-200 bg-background-50 px-3 py-2 text-[10.5px] leading-4 text-foreground-500">
        {PROJECT_PROJECTDETAILMISSING_TEXT.jincheokGirokEopseumEunJinhaengJungEopmu}</p>
    </div>
  );
}

/** api 모드는 서버 누락 의심 목록을 그린다. 데모 모드는 기존 화면을 그대로 둔다. */
export default function MissingPage() {
  const { mode } = useAuth();
  const { projectId } = useParams();
  const { projects, currentUser } = useDemoStore();
  if (mode !== "api") return <DemoMissingPage />;
  const project = projects.find((p) => p.id === projectId);
  const serverId = project ? projectNumberOf(project, mode) : undefined;
  if (!project || serverId === undefined) return null;
  return <ServerMissingTasksView key={`${serverId}-${currentUser.id}`} projectId={serverId} routeProjectId={project.id} />;
}
