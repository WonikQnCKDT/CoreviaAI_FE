import { useEffect, useMemo, useRef, useState } from "react";
import { DEMO_CREATE_TEXT as T } from "@/features/project/i18n/demoCreate";
import { formatLabel } from "@/shared/i18n/store";

interface DeptMultiSelectProps {
  value: string[];
  options: string[];
  onChange: (next: string[]) => void;
}

export default function DeptMultiSelect({ value, options, onChange }: DeptMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return options;
    return options.filter((dept) => dept.toLowerCase().includes(keyword));
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const toggle = (dept: string) => {
    onChange(value.includes(dept) ? value.filter((item) => item !== dept) : [...value, dept]);
  };

  return (
    <div ref={containerRef} className="relative">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={T.deptsAria}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen((prev) => !prev);
          }
        }}
        className={`field flex min-h-[38px] cursor-pointer flex-wrap items-center gap-1.5 pr-8 ${
          open ? "border-primary-500" : ""
        }`}
      >
        {value.length === 0 ? (
          <span className="text-[13px] text-foreground-400">{T.deptsPlaceholder}</span>
        ) : (
          value.map((dept) => (
            <span
              key={dept}
              className="inline-flex items-center gap-1 rounded-md border border-primary-200 bg-primary-50 px-1.5 py-[2px] text-[11.5px] font-medium text-primary-700"
            >
              {dept}
              <button
                type="button"
                aria-label={formatLabel(T.deptRemove, { dept })}
                onClick={(event) => {
                  event.stopPropagation();
                  onChange(value.filter((item) => item !== dept));
                }}
                className="flex h-3.5 w-3.5 cursor-pointer items-center justify-center rounded-full text-primary-500 hover:bg-primary-200"
              >
                <i className="ri-close-line text-[11px]" aria-hidden="true" />
              </button>
            </span>
          ))
        )}
        <i
          className="ri-arrow-down-s-line pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[15px] text-foreground-400"
          aria-hidden="true"
        />
      </div>

      {open && (
        <div className="fade-enter absolute left-0 top-full z-40 mt-1 w-full overflow-hidden rounded-lg border border-background-300 bg-background-50 shadow-lg">
          <div className="border-b border-background-200 p-2">
            <input
              autoFocus
              value={query}
              placeholder={T.deptSearch}
              onChange={(event) => setQuery(event.target.value)}
              className="field text-[12.5px]"
            />
          </div>
          <ul className="max-h-[220px] overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-[12px] text-foreground-500">{T.noResults}</li>
            ) : (
              filtered.map((dept) => {
                const selected = value.includes(dept);
                return (
                  <li key={dept}>
                    <button
                      type="button"
                      onClick={() => toggle(dept)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-[12.5px] text-foreground-800 hover:bg-background-100"
                    >
                      <span className="truncate">{dept}</span>
                      {selected && <i className="ri-check-line text-[14px] text-primary-600" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}