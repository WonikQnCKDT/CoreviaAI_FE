import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { fetchActionPermissions } from "@/features/project/api/actionPermissionApi";
import {
  fetchProjectDetail,
  fetchProjectPhases,
  updateProjectSettings,
  type GateStatus,
  type ProjectActor,
  type ServerProjectPhase,
} from "@/features/project/api/projectApi";
import { PROJECT_GATE_TEXT } from "@/features/project/i18n/member";
import { actorLabel, sortActors } from "@/features/project/utils/memberRules";
import { interpretSettingsFailure } from "@/features/project/utils/settingsFailure";
import { formatLabel } from "@/shared/i18n/store";

interface Props {
  projectId: number;
  /** PM이면 바꿀 수 있다(최종 판정은 서버) */
  editable: boolean;
  /** 바뀌면 다시 불러온다(설정·권한을 저장한 뒤 등) */
  refreshKey: number;
  onChanged: () => void;
}

interface Loaded {
  version: number;
  phases: ServerProjectPhase[];
  deliverableOn: boolean;
  /** 승인 역할로 고를 수 있는 역할: PM이 아니고 산출물 승인 권한이 '전체'인 역할 */
  options: ProjectActor[];
}

type State = { phase: "loading" } | { phase: "error" } | { phase: "ready"; data: Loaded };

const GATE_LABEL: Record<GateStatus, () => string> = {
  pending: () => PROJECT_GATE_TEXT.pending,
  passed: () => PROJECT_GATE_TEXT.passed,
  rejected: () => PROJECT_GATE_TEXT.rejected,
};

const GATE_CLASS: Record<GateStatus, string> = {
  pending: "border-background-300 text-foreground-600",
  passed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  rejected: "border-rose-200 bg-rose-50 text-rose-700",
};

const approverText = (actor: ProjectActor | null) => (actor === null ? PROJECT_GATE_TEXT.none : actorLabel(actor));

/**
 * 게이트 승인 역할(FR-PRJ-05). 역할 하나를 고르면 모든 단계에 적용되고, 그 역할을 맡은 멤버가 산출물을 승인한다.
 * 화면은 서버가 성공을 응답한 뒤에만 바뀐다.
 */
export default function ServerGateApproverPanel({ projectId, editable, refreshKey, onChanged }: Props) {
  const [state, setState] = useState<State>({ phase: "loading" });
  /** 고르는 중인 역할. null이면 서버 값 그대로 */
  const [selected, setSelected] = useState<ProjectActor | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const saveController = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const { signal } = current;
    const [phases, detail, permissions] = await Promise.all([
      fetchProjectPhases({ projectId, signal }),
      fetchProjectDetail({ projectId, signal }),
      fetchActionPermissions({ projectId, signal }),
    ]);
    if (signal.aborted) return;
    if (phases.ok === false || detail.ok === false || permissions.ok === false) {
      setState({ phase: "error" });
      return;
    }
    const reviewers = permissions.data.filter(({ action, scope }) => action === "deliverableReview" && scope === "all").map(({ actor }) => actor);
    setState({
      phase: "ready",
      data: {
        version: detail.data.version,
        phases: phases.data,
        deliverableOn: detail.data.features.includes("deliverable"),
        options: sortActors(detail.data.actors).filter((actor) => actor !== "pm" && reviewers.includes(actor)),
      },
    });
  }, [projectId]);

  useEffect(() => {
    void load();
    return () => controller.current?.abort();
  }, [load, refreshKey]);

  useEffect(() => () => saveController.current?.abort(), []);

  if (state.phase === "loading") return <p role="status" className="text-[12px] text-foreground-500">{PROJECT_GATE_TEXT.loading}</p>;
  if (state.phase === "error") {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-[12px] text-rose-700">{PROJECT_GATE_TEXT.loadFailed}</p>
        <button type="button" className="btn-outline py-1 text-[12px]" onClick={() => void load()}>{PROJECT_GATE_TEXT.retry}</button>
      </div>
    );
  }

  const { version, phases, deliverableOn, options } = state.data;
  if (phases.length === 0) return <p className="text-[12px] text-foreground-500">{PROJECT_GATE_TEXT.noPhases}</p>;
  if (!deliverableOn) return <p className="text-[12px] text-foreground-500">{PROJECT_GATE_TEXT.featureOff}</p>;

  const current = phases.find(({ gateApproverActor }) => gateApproverActor !== null)?.gateApproverActor ?? null;
  // 다시 불러온 뒤 고를 수 없게 된 역할은 선택에서 뺀다
  const value = selected !== null && options.includes(selected) ? selected : current;
  // 지금 승인 역할이 후보에 없어도 값이 사라지지 않게 선택지에 남긴다
  const choices = current === null || options.includes(current) ? options : sortActors([...options, current]);
  // 단계마다 값이 다르면(일부 단계만 지정된 경우) 같은 역할로 다시 저장해 맞출 수 있다
  const changed = value !== null && phases.some(({ gateApproverActor }) => gateApproverActor !== value);

  const save = async () => {
    if (busy || value === null || !changed) return;
    setBusy(true);
    setNotice(null);
    const saving = new AbortController();
    saveController.current = saving;
    const result = await updateProjectSettings({ projectId, input: { version, gateApprover: { actor: value } }, signal: saving.signal });
    if (saving.signal.aborted) return;
    setBusy(false);
    if (result.ok === false) {
      const view = interpretSettingsFailure(result.failure);
      setNotice({ tone: "error", text: view.message });
      void load();
      return;
    }
    // 저장 전에 시작한 조회가 늦게 와서 옛 값으로 덮지 않게 한다
    controller.current?.abort();
    setState({
      phase: "ready",
      data: { ...state.data, version: result.data.version, phases: phases.map((phase) => ({ ...phase, gateApproverActor: value })) },
    });
    setSelected(null);
    setNotice({ tone: "success", text: formatLabel(PROJECT_GATE_TEXT.saved, { actor: actorLabel(value) }) });
    onChanged();
  };

  return (
    <div className="space-y-3">
      {editable && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="field w-auto min-w-[180px] text-[12px]"
            aria-label={PROJECT_GATE_TEXT.approver}
            value={value ?? ""}
            disabled={busy || choices.length === 0}
            onChange={(event) => {
              setSelected(choices.find((actor) => actor === event.target.value) ?? null);
              setNotice(null);
            }}
          >
            {current === null && <option value="">{choices.length === 0 ? PROJECT_GATE_TEXT.noOptions : PROJECT_GATE_TEXT.none}</option>}
            {choices.map((actor) => <option key={actor} value={actor}>{actorLabel(actor)}</option>)}
          </select>
          <button type="button" className="btn-primary whitespace-nowrap" onClick={() => void save()} disabled={busy || !changed}>
            {busy ? PROJECT_GATE_TEXT.saving : PROJECT_GATE_TEXT.save}
          </button>
        </div>
      )}
      {/* 승인 역할이 없으면 표 대신 안내 한 줄만 보여 박스를 작게 둔다 */}
      {current === null ? (
        <p className="text-[12px] text-foreground-500">{PROJECT_GATE_TEXT.notSet}</p>
      ) : (
        <table className="w-full text-left text-[12.5px]">
          <thead>
            <tr>
              <th scope="col" className="th">{PROJECT_GATE_TEXT.phase}</th>
              <th scope="col" className="th">{PROJECT_GATE_TEXT.approver}</th>
              <th scope="col" className="th">{PROJECT_GATE_TEXT.gateStatus}</th>
            </tr>
          </thead>
          <tbody>
            {phases.map(({ id, name, gateApproverActor, gateStatus }) => (
              <tr key={id} className="border-t border-background-200">
                <td className="td font-medium text-foreground-900">{name}</td>
                <td className="td text-foreground-800">{approverText(gateApproverActor)}</td>
                <td className="td">
                  <Badge className={GATE_CLASS[gateStatus]}>{GATE_LABEL[gateStatus]()}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-[12px] ${notice.tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
          {notice.text}
        </p>
      )}
    </div>
  );
}
