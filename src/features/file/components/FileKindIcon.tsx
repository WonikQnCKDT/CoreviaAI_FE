import type { FileKind } from "@/features/file/utils/fileKinds";
import { FILE_KIND_VIEW } from "@/features/file/utils/fileKindView";

export default function FileKindIcon({ kind }: { kind: FileKind }) {
  const { icon, tone, label } = FILE_KIND_VIEW[kind];
  return (
    <span className={`inline-flex shrink-0 text-lg leading-5 ${tone}`} title={label}>
      <i className={icon} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
