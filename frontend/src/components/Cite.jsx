import { SOURCES } from "../lib/sources.js";

export default function Cite({ src }) {
  const s = SOURCES[src];
  if (!s) return null;

  if (!s.url) {
    return <span className="cite cite-static" title={s.label}>[{s.n}]</span>;
  }
  return (
    <a className="cite" href={s.url} target="_blank" rel="noreferrer" title={s.label}>
      [{s.n}]
    </a>
  );
}
