import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useDemoStore } from "@/stores/DemoStore";
import { useAuth } from "@/features/auth/authContext";
import ServerWbsDraft from "@/features/wbs/components/ServerWbsDraft";
import { Badge } from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import { STAGES, STAGE_LABEL } from "@/utils/ui";
import { effortUnitText } from "@/features/task/utils/effort";
import { buildWbsDraft, type DraftWbsMilestone, type DraftWbsTask } from "@/features/knowledge/utils/aiDraft";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { PROJECT_PROJECTDETAILWBSDRAFT_TEXT } from "@/features/project/i18n/literal/projectDetailWbsDraft";
import { formatLabel } from "@/shared/i18n/store";


interface DraftState {
  tasks: DraftWbsTask[];
  milestones: DraftWbsMilestone[];
}

function DemoWbsDraftPage() {
  const { projectId } = useParams();
  const { projects, currentUser, tasks, applyWbsDraft } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  const [purpose, setPurpose] = useState("");
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  if (!project) return null;
  const isPm = project.pmId === currentUser.id;
  const existing = new Set(tasks.filter((t) => t.projectId === project.id).map((t) => `${t.stage}|${t.name}`));

  const generate = () => {
    if (purpose.trim().length < 10) {
      setError(PROJECT_PROJECTDETAILWBSDRAFT_TEXT.peurojekteuMokjeokinaYogusahangeul10jaIs);
      return;
    }
    const next = buildWbsDraft(project, purpose);
    setDraft(next);
    setError("");
    setNotice(PROJECT_PROJECTDETAILWBSDRAFT_TEXT.aiWbsChoaneulSaengseonghaessseupnidaGyuc);
  };

  const toggleTask = (id: string) => {
    if (!draft) return;
    setDraft({ ...draft, tasks: draft.tasks.map((t) => (t.id === id ? { ...t, selected: !t.selected } : t)) });
  };

  const updateTask = (id: string, patch: Partial<DraftWbsTask>) => {
    if (!draft) return;
    setDraft({ ...draft, tasks: draft.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
  };

  const toggleMilestone = (id: string) => {
    if (!draft) return;
    setDraft({ ...draft, milestones: draft.milestones.map((m) => (m.id === id ? { ...m, selected: !m.selected } : m)) });
  };

  const updateMilestone = (id: string, patch: Partial<DraftWbsMilestone>) => {
    if (!draft) return;
    setDraft({ ...draft, milestones: draft.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  };

  const apply = () => {
    if (!draft) return;
    if (!isPm) {
      setNotice(PROJECT_PROJECTDETAILWBSDRAFT_TEXT.wbsDeungrokeunPeurojekteuPmmanSeunginhal);
      return;
    }
    const selectedTasks = draft.tasks.filter((t) => t.selected && t.name.trim());
    const selectedMilestones = draft.milestones.filter((m) => m.selected);
    if (selectedTasks.length === 0 && selectedMilestones.length === 0) {
      setNotice(PROJECT_PROJECTDETAILWBSDRAFT_TEXT.wbseDeungrokhalHangmokeulSeontaekhaeJuse);
      return;
    }
    const duplicates = selectedTasks.filter((t) => existing.has(`${t.stage}|${t.name}`)).length;
    const created = applyWbsDraft(
      project.id,
      selectedTasks.map((t) => ({ stage: t.stage, name: t.name.trim(), estimate: t.estimate, description: t.description })),
      selectedMilestones.map((m) => ({ stage: m.stage, name: m.name, date: m.date })),
    );
    setNotice(formatLabel(PROJECT_PROJECTDETAILWBSDRAFT_TEXT.eopmuP1GeoneulWbseDeungrokhaessseupnidaP, { p1: created, p2: duplicates > 0 ? formatLabel(PROJECT_PROJECTDETAILWBSDRAFT_TEXT.jungbokHangmokP1GeoneunJeoehaessseupnida, { p1: duplicates }) : "" }));
    setDraft({
      tasks: draft.tasks.map((t) => (t.selected ? { ...t, selected: false } : t)),
      milestones: draft.milestones.map((m) => ({ ...m, selected: false })),
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.aiWbsChoan}</h3>
          <p className="mt-0.5 text-[11.5px] text-foreground-500">{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.peurojekteuMokjeokYogusahangeulIpryeokha}</p>
        </div>
        <Badge className="border-amber-200 bg-amber-50 text-amber-700"><i className="ri-sparkling-2-line" /> {PROJECT_PROJECTDETAILWBSDRAFT_TEXT.aiChoanDemo}</Badge>
        {!isPm && <Badge className="border-background-300 bg-background-100 text-foreground-500">{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.pmmanDeungrokSeunginGaneung}</Badge>}
        <Link to={`/projects/${project.id}/wbs`} className="btn-ghost ml-auto py-1.5 text-[11.5px]">
          <i className="ri-arrow-left-line" /> {PROJECT_PROJECTDETAILWBSDRAFT_TEXT.wbsroDolagagi}</Link>
      </div>

      {notice && (
        <div className="flex items-start gap-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-[12px] text-primary-800">
          <i className="ri-information-line mt-0.5" />
          <span className="flex-1">{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="cursor-pointer opacity-60"><i className="ri-close-line" /></button>
        </div>
      )}

      <div className="card px-4 py-3">
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-medium text-foreground-700">{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.peurojekteuMokjeokTtoneunYogusahang}</span>
          <textarea
            className="field min-h-[96px] text-[12.5px] leading-5"
            value={purpose}
            maxLength={1000}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder={PROJECT_PROJECTDETAILWBSDRAFT_TEXT.yeSanaeEopmupoteoleTonghapgeomsaekgwaGwo}
          />
        </label>
        {error && <p className="mt-1 text-[11px] text-rose-600">{error}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.ipryeokNaeyongeunDemoChoanSaengseongeman}</p>
          <button type="button" className="btn-primary ml-auto py-1.5" onClick={generate}>
            <i className="ri-sparkling-2-line" /> {BUTTON_TEXT.generateDraft}
          </button>
        </div>
      </div>

      {!draft ? (
        <div className="card">
          <EmptyState
            icon="ri-node-tree"
            title={PROJECT_PROJECTDETAILWBSDRAFT_TEXT.ajikSaengseongdoenChoaniEopsseupnida}
            description={PROJECT_PROJECTDETAILWBSDRAFT_TEXT.peurojekteuMokjeokeulIpryeokhagoChoaneul}
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            <i className="ri-flask-line" />
            <span className="flex-1">{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.araeHangmokeunSaempeulAiChoanipnidaPmiSu}</span>
            <span className="text-[10px]">{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.seontaek}{draft.tasks.filter((t) => t.selected).length}{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.geon}</span>
          </div>

          <div className="space-y-2.5">
            {STAGES.map((stage) => {
              const items = draft.tasks.filter((t) => t.stage === stage.key);
              return (
                <section key={stage.key} className="card overflow-hidden">
                  <div className="flex items-center gap-2 border-b border-background-200 bg-background-100/60 px-3.5 py-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-500 text-[10px] font-semibold text-background-50">
                      {STAGES.findIndex((s) => s.key === stage.key) + 1}
                    </span>
                    <p className="text-[12px] font-semibold text-foreground-900">{STAGE_LABEL[stage.key]}</p>
                    <span className="text-[10.5px] text-foreground-500">{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.jakeop}{items.length}{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.geonYesangJakeopryang}{effortUnitText(items.reduce((sum, t) => sum + t.estimate, 0))}</span>
                  </div>
                  <ul className="divide-y divide-background-200">
                    {items.map((item) => {
                      const isDuplicate = existing.has(`${item.stage}|${item.name}`);
                      return (
                        <li key={item.id} className="flex flex-wrap items-start gap-2 px-3.5 py-2">
                          <input
                            type="checkbox"
                            className="mt-1.5 h-3.5 w-3.5 cursor-pointer accent-primary-500"
                            checked={item.selected}
                            onChange={() => toggleTask(item.id)}
                            disabled={!isPm}
                          />
                          <div className="min-w-0 flex-1">
                            <input
                              className="field py-1 text-[12px]"
                              value={item.name}
                              onChange={(e) => updateTask(item.id, { name: e.target.value })}
                              disabled={!isPm}
                            />
                            <p className="mt-0.5 text-[10.5px] text-foreground-500">{item.description}</p>
                            {isDuplicate && <p className="mt-0.5 text-[10px] text-amber-700"><i className="ri-error-warning-line" /> {PROJECT_PROJECTDETAILWBSDRAFT_TEXT.dongilIreumJakeopiImiIsseoDeungrokSiJeoe}</p>}
                          </div>
                          <label className="flex items-center gap-1 text-[10.5px] text-foreground-500" title={PROJECT_PROJECTDETAILWBSDRAFT_TEXT.m1inileun1myeongiHaruDonganSuhaenghaneun}>
                            <input
                              type="number"
                              min={0.5}
                              step={0.5}
                              className="field w-[64px] py-1 text-[11px]"
                              value={item.estimate}
                              onChange={(e) => updateTask(item.id, { estimate: Number(e.target.value) })}
                              disabled={!isPm}
                            />
                            {PROJECT_PROJECTDETAILWBSDRAFT_TEXT.inil}</label>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>

          <section className="card overflow-hidden">
            <div className="border-b border-background-200 px-3.5 py-2">
              <p className="text-[12px] font-semibold text-foreground-900">{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.mailseutonChoan}</p>
            </div>
            <ul className="divide-y divide-background-200">
              {draft.milestones.map((milestone) => (
                <li key={milestone.id} className="flex flex-wrap items-center gap-2 px-3.5 py-2">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 cursor-pointer accent-primary-500"
                    checked={milestone.selected}
                    onChange={() => toggleMilestone(milestone.id)}
                    disabled={!isPm}
                  />
                  <span className="w-[58px] text-[10.5px] text-foreground-500">{STAGE_LABEL[milestone.stage]}</span>
                  <input className="field min-w-[160px] flex-1 py-1 text-[12px]" value={milestone.name} onChange={(e) => updateMilestone(milestone.id, { name: e.target.value })} disabled={!isPm} />
                  <input type="date" className="field w-auto py-1 text-[11px]" value={milestone.date} onChange={(e) => updateMilestone(milestone.id, { date: e.target.value })} disabled={!isPm} />
                </li>
              ))}
            </ul>
          </section>

          <div className="card flex flex-wrap items-center gap-2 px-4 py-3">
            <p className="text-[11px] text-foreground-600">
              {PROJECT_PROJECTDETAILWBSDRAFT_TEXT.deungrokYejeongEopmu}{draft.tasks.filter((t) => t.selected && !existing.has(`${t.stage}|${t.name}`)).length}{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.geonMailseuton}{draft.milestones.filter((m) => m.selected).length}{PROJECT_PROJECTDETAILWBSDRAFT_TEXT.geon}</p>
            <div className="ml-auto flex gap-1.5">
              <button type="button" className="btn-outline py-1.5" onClick={() => setDraft(null)}>{BUTTON_TEXT.clearDraft}</button>
              <button type="button" className="btn-primary py-1.5" onClick={apply} disabled={!isPm}>
                <i className="ri-check-double-line" /> {BUTTON_TEXT.approveSelectedAddWbs}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * api 모드의 서버 프로젝트는 서버 WBS API(04. WBS·일정)로 그린다. 데모 업무를 서버 프로젝트에 섞지 않는다.
 * 데모 모드·프론트 데모 프로젝트는 기존 데모 화면을 그대로 쓴다.
 */
export default function WbsDraftPage() {
  const { mode } = useAuth();
  const { projectId } = useParams();
  const { projects } = useDemoStore();
  const project = projects.find((p) => p.id === projectId);
  if (mode === "api" && project?.serverId !== undefined) return <ServerWbsDraft project={{ ...project, serverId: project.serverId }} />;
  return <DemoWbsDraftPage />;
}
