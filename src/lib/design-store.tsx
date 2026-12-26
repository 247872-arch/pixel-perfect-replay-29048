import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import {
  computeAll,
  emptyProject,
  projectFromJson,
  type FieldKey,
  type ProjectData,
  type Results,
} from "@/lib/pavement/model";

type DesignStore = {
  data: ProjectData;
  results: Results;
  setText: (field: FieldKey, value: string) => void;
  patch: (values: Partial<ProjectData>) => void;
  replace: (data: ProjectData) => void;
};

const STORAGE_KEY = "pavedesign.design";
const DesignContext = createContext<DesignStore | null>(null);

/** The design being worked on, shared by every page and kept in this browser. */
export function DesignProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ProjectData>(emptyProject);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setData(projectFromJson(JSON.parse(saved)));
    } catch {
      // A broken saved copy is ignored; the form starts blank.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Storage can be unavailable (private mode); the design still works for this visit.
    }
  }, [data, loaded]);

  const setText = useCallback((field: FieldKey, value: string) => {
    setData((d) => ({ ...d, [field]: value }) as ProjectData);
  }, []);
  const patch = useCallback((values: Partial<ProjectData>) => {
    setData((d) => ({ ...d, ...values }));
  }, []);
  const replace = useCallback((next: ProjectData) => setData(next), []);

  const results = useMemo(() => computeAll(data), [data]);
  const value = useMemo<DesignStore>(
    () => ({ data, results, setText, patch, replace }),
    [data, results, setText, patch, replace],
  );
  return <DesignContext.Provider value={value}>{children}</DesignContext.Provider>;
}

export function useDesign(): DesignStore {
  const ctx = useContext(DesignContext);
  if (!ctx) throw new Error("useDesign must be used inside DesignProvider");
  return ctx;
}
