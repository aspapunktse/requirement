"use client";

import { useEffect, useState } from "react";
import { CatalogManager } from "@/components/CatalogManager";

type Area = { id: string; name: string };
type Unit = { id: string; name: string; businessAreaId: string | null };

/**
 * Admin screen for Business Areas (#665): the name/description catalog, then which Business Area each Business Unit is
 * in. A unit is in at most one area, so each has a single choice; picking another area moves it.
 */
export function BusinessAreaManager() {
  const [areas, setAreas] = useState<Area[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchAll() {
    const [areasRes, unitsRes] = await Promise.all([fetch("/api/business-areas"), fetch("/api/business-units")]);
    if (!areasRes.ok || !unitsRes.ok) throw new Error("Failed to load Business Areas and Business Units");
    const areasBody = await areasRes.json();
    const unitsBody = await unitsRes.json();
    return { areas: (areasBody.businessAreas ?? []) as Area[], units: (unitsBody.businessUnits ?? []) as Unit[] };
  }

  async function reload() {
    try {
      const fetched = await fetchAll();
      setAreas(fetched.areas);
      setUnits(fetched.units);
    } catch {
      setError("Failed to load Business Areas and Business Units");
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetchAll()
      .then((fetched) => {
        if (cancelled) return;
        setAreas(fetched.areas);
        setUnits(fetched.units);
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load Business Areas and Business Units");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function place(unit: Unit, areaId: string) {
    setError(null);
    const response =
      areaId === ""
        ? await fetch(`/api/business-areas/${unit.businessAreaId}/business-units/${unit.id}`, { method: "DELETE" })
        : await fetch(`/api/business-areas/${areaId}/business-units`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ businessUnitId: unit.id }),
          });
    if (!response.ok) {
      const body = await response.json();
      setError(body.error ?? "Failed to update the Business Unit");
      return;
    }
    await reload();
  }

  return (
    <div className="flex flex-col gap-8">
      <CatalogManager resourcePath="/api/business-areas" resourceKey="businessAreas" itemLabel="Business Area" onChange={reload} />

      <section className="border-t border-rg-line pt-4">
        <h2 className="mb-2 text-base">Business Units in each Business Area</h2>
        {error && <p className="mb-2 text-sm text-rg-danger">{error}</p>}
        {loading ? (
          <p>Loading Business Units…</p>
        ) : units.length === 0 ? (
          <p className="text-sm text-rg-muted">There are no Business Units yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {units.map((unit) => (
              <li key={unit.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{unit.name}</span>
                <select
                  aria-label={`Business Area for ${unit.name}`}
                  className="rounded border border-rg-control p-1 text-sm"
                  value={unit.businessAreaId ?? ""}
                  onChange={(event) => place(unit, event.target.value)}
                >
                  <option value="">No Business Area</option>
                  {areas.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
