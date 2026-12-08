import { describeProvenance, type Provenance } from "../../core/solutions/provenance";

/** Origin, classification and notices of a displayed strategy (BR-1). */
export function ProvenanceLine({ provenance }: { provenance: Provenance }) {
  const { origin, classification, notices } = describeProvenance(provenance);
  return (
    <p>
      <span>{`${origin} · ${classification}`}</span>
      {notices.map((notice) => (
        <span key={notice} className="notice">
          {notice}
        </span>
      ))}
    </p>
  );
}
