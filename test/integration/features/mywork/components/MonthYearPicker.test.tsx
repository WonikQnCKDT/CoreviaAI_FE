import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import MonthYearPicker from "@/features/mywork/components/MonthYearPicker";
import { SCHEDULE_TEXT } from "@/features/mywork/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

/** 캘린더 제목을 누르면 월 그리드 → (연도 글자) 연도 그리드로 고른다(2026-12-12 결정) */
const title = (year: number, month: number) => formatLabel(SCHEDULE_TEXT.monthTitle, { year, month });
const monthCell = (month: number) => screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.pickerMonth, { month }) });
const yearCell = (year: number) => screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.pickerYear, { year }) });

const setup = (year = 2026, month = 10) => {
  const onChange = vi.fn();
  render(<MonthYearPicker year={year} month={month} today="2026-12-12" onChange={onChange} />);
  const trigger = screen.getByRole("button", { name: title(year, month + 1) });
  return { onChange, trigger };
};

describe("MonthYearPicker", () => {
  afterEach(cleanup);

  it("제목을 누르면 월 그리드가 열리고 지금 달에 포커스, 월을 고르면 닫히고 제목 버튼으로 포커스가 돌아온다", () => {
    const { onChange, trigger } = setup();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: SCHEDULE_TEXT.pickerLabel })).toBeTruthy();
    expect(document.activeElement).toBe(monthCell(11));
    expect(monthCell(11).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(monthCell(3));
    expect(onChange).toHaveBeenCalledWith(2026, 2);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("연도 글자를 누르면 12년 단위 연도 그리드, 연도를 고르면 그 해의 월 그리드로 돌아온다", () => {
    const { onChange, trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: formatLabel(SCHEDULE_TEXT.pickerChooseYear, { year: 2026 }) }));
    expect(screen.getByText(formatLabel(SCHEDULE_TEXT.pickerYearRange, { from: 2016, to: 2027 }))).toBeTruthy();
    // 경계: 범위의 첫 해와 마지막 해
    expect(yearCell(2016)).toBeTruthy();
    expect(yearCell(2027)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: SCHEDULE_TEXT.pickerNextYears }));
    expect(yearCell(2028)).toBeTruthy();
    fireEvent.click(yearCell(2030));
    // 다른 해의 월 그리드는 고른 칸이 없다
    expect(monthCell(11).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(monthCell(1));
    expect(onChange).toHaveBeenCalledWith(2030, 0);
  });

  it("월 그리드의 화살표는 한 해씩 옮기고, 포커스는 화살표 버튼에 남는다(Enter 연타로 달이 골라지지 않게)", () => {
    const { onChange, trigger } = setup(2026, 0);
    fireEvent.click(trigger);
    const prev = screen.getByRole("button", { name: SCHEDULE_TEXT.pickerPrevYear });
    prev.focus();
    fireEvent.click(prev);
    expect(document.activeElement).toBe(prev);
    fireEvent.click(monthCell(12));
    expect(onChange).toHaveBeenCalledWith(2025, 11);
  });

  it("방향키는 좌우 1칸·위아래 4칸 움직이고 그리드 밖으로 나가지 않는다", () => {
    const { trigger } = setup(2026, 0);
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(monthCell(1));
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    expect(document.activeElement).toBe(monthCell(5));
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(document.activeElement).toBe(monthCell(6));
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    expect(document.activeElement).toBe(monthCell(10));
  });

  it("Esc와 바깥 클릭으로 닫고, 이번 달 버튼은 오늘의 달로 옮긴다", () => {
    const { onChange, trigger } = setup(2024, 4);
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
    // Tab으로 패널 밖에 포커스가 가면 닫힌다
    fireEvent.click(trigger);
    const outside = document.createElement("button");
    document.body.appendChild(outside);
    fireEvent.focusOut(monthCell(5), { relatedTarget: outside });
    expect(screen.queryByRole("dialog")).toBeNull();
    outside.remove();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: SCHEDULE_TEXT.thisMonth }));
    expect(onChange).toHaveBeenCalledWith(2026, 11);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
