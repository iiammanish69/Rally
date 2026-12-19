import { useState, useEffect } from "react";
import { cloud, errorText, get } from "./api";
import type { Club } from "./game";

export function ImportClub({ onDone }: { onDone: (id: string) => void }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [legacy, setLegacy] = useState(!!get("club:device"));
  const [options, setOptions] = useState<{ name: string; id: string }[]>([]);
  const [source, select] = useState(get("club:device"));
  useEffect(() => {
    indexedDB
      .databases?.()
      .then((d) =>
        setLegacy((v) => v || d.some((x) => x.name?.includes("rally-v1"))),
      )
      .catch(() => {});
  }, []);
  if (!cloud || !legacy) return null;
  async function copy() {
    setBusy(true);
    setError("");
    try {
      const { local } = await import("./local");
      if (!source) {
        const clubs = (await local("clubs", null, {})) as {
          id: string;
          name: string;
        }[];
        setOptions(clubs);
        select(clubs[0]?.id || "");
        if (!clubs.length) setError("No earlier clubs found on this device.");
        return;
      }
      const snapshot = (await local("read", source, {})) as Club;
      const { data, error } = await cloud!.rpc("rally_import_device", {
        snapshot,
      });
      if (error) throw Error(error.message);
      onDone(data);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="stack">
      {options.length > 0 && (
        <select
          aria-label="Device club"
          value={source}
          onChange={(e) => select(e.target.value)}
        >
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <button disabled={busy} onClick={copy}>
        {busy
          ? "Copying club…"
          : source
            ? "Copy my device club to this account"
            : "Find clubs saved on this device"}
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
