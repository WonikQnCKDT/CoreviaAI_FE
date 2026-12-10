import { useEffect, useRef, useState } from "react";
import type { LabelTexts } from "@/features/admin/api/adminLabelApi";
import { interpretLabelFailure, validateLabel } from "@/features/admin/utils/adminLabelRules";
import { TEXT_COLUMNS, textsOf, type TextField } from "@/features/admin/utils/labelTextColumns";
import type { ApiResult } from "@/shared/api/client";

/** 다국어 라벨·메뉴 표에서 한 줄의 세 언어 문구를 함께 고치는 대상 */
export interface RowTextItem {
  id: number;
  labelKey: string;
  textKo: string;
  textEn: string | null;
  textZhTw: string | null;
  version: number;
}

interface RowEditing {
  id: number;
  drafts: LabelTexts;
  /** 편집을 시작하면서 포커스할 칸(누른 칸, 수정 버튼이면 한국어) */
  focus: TextField;
}

/** 저장 실패 문구와 잘못 입력한 칸 */
export interface RowEditError {
  message: string;
  fields: TextField[];
}

/**
 * 다국어 라벨·메뉴 표의 줄 단위 문구 편집. 한 번에 한 줄만 고치고, 세 언어 문구와 version을 한 요청으로 저장한다.
 * 목록이 낡은 경우(409·404)는 편집을 닫고 onStale로 알린다(부모가 안내하고 목록을 다시 받는다).
 */
export const useRowTextEditor = function <T extends RowTextItem>({
  update,
  onSaved,
  onStale,
}: {
  update: (item: T, texts: LabelTexts, signal: AbortSignal) => Promise<ApiResult<T>>;
  onSaved: (saved: T) => void;
  onStale: (message: string) => void;
}) {
  const [editing, setEditing] = useState<RowEditing | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<RowEditError | null>(null);
  // 저장 요청. 화면을 떠나면 취소한다
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const start = (item: T, focus: TextField = "textKo") => {
    if (saving) return;
    setEditing({ id: item.id, drafts: textsOf(item), focus });
    setError(null);
  };

  const cancel = () => {
    if (saving) return;
    setEditing(null);
    setError(null);
  };

  const setDraft = (field: TextField, value: string) => {
    setEditing((prev) => (prev ? { ...prev, drafts: { ...prev.drafts, [field]: value } } : prev));
    setError(null);
  };

  const save = async (item: T) => {
    if (!editing || editing.id !== item.id || saving) return;
    const { drafts } = editing;
    const current = textsOf(item);
    if (TEXT_COLUMNS.every(({ field }) => drafts[field].trim() === current[field])) {
      setEditing(null);
      setError(null);
      return;
    }
    const problems = validateLabel({ labelKey: item.labelKey, texts: drafts, creating: false });
    const invalid = TEXT_COLUMNS.map(({ field }) => field).filter((field) => problems[field]);
    if (invalid.length > 0) {
      setError({ message: problems[invalid[0]] as string, fields: invalid });
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSaving(true);
    setError(null);
    const result = await update(item, drafts, controller.signal);
    if (controller.signal.aborted) return;
    setSaving(false);
    if (result.ok === true) {
      setEditing(null);
      onSaved(result.data);
      return;
    }
    const { message, stale } = interpretLabelFailure(result.failure, { creating: false });
    if (stale) {
      setEditing(null);
      onStale(message);
      return;
    }
    setError({ message, fields: [] });
  };

  return { editing, saving, error, start, cancel, setDraft, save };
};
