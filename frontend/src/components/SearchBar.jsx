import { useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import data from "../data/Bengaluru_safety_data.json";
import { useStore } from "../store.js";

export default function SearchBar() {
  const select = useStore((s) => s.select);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return data.hotspots
      .filter(
        (h) =>
          h.name.toLowerCase().includes(q) ||
          h.road.toLowerCase().includes(q) ||
          h.division.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [query]);

  function pick(h) {
    select(h.id);
    setQuery("");
    setFocused(false);
    inputRef.current?.blur();
  }

  function clear() {
    setQuery("");
    inputRef.current?.focus();
  }

  const open = focused && query.trim().length > 0;

  return (
    <div className={"search-bar" + (focused ? " focused" : "")}>
      <div className="search-bar-row">
        <Search size={15} className="search-bar-icon" />
        <input
          ref={inputRef}
          type="text"
          placeholder="Search a blackspot or road"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches[0]) pick(matches[0]);
            if (e.key === "Escape") {
              setQuery("");
              inputRef.current?.blur();
            }
          }}
        />
        {query && (
          <button className="search-bar-clear" onMouseDown={(e) => e.preventDefault()} onClick={clear} aria-label="Clear search">
            <X size={14} />
          </button>
        )}
      </div>

      {open && (
        <div className="search-results">
          {matches.length === 0 ? (
            <p className="search-empty">No blackspot matches "{query}".</p>
          ) : (
            matches.map((h) => (
              <button
                key={h.id}
                className="search-result-row"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(h)}
              >
                <span className="search-result-name">{h.name}</span>
                <span className="search-result-sub">
                  {h.road} · {h.division}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
