import type { Tag } from "../../core/drills/drill";

export function TagChip({ tag }: { tag: Tag }) {
  return <span className={`tag tag-${tag.color}`}>{tag.name}</span>;
}
