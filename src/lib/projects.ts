import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import {
  computeAll,
  projectFromJson,
  snapshot,
  snapshotFromJson,
  type ProjectData,
  type ResultSnapshot,
} from "@/lib/pavement/model";

export type ProjectRow = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  data: ProjectData;
  snapshot: ResultSnapshot;
};

const COLS = "id,name,data,results,created_at,updated_at";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Raw = {
  id: string;
  name: string;
  data: unknown;
  results: unknown;
  created_at: string;
  updated_at: string;
};

function toRow(r: Raw): ProjectRow {
  return {
    id: r.id,
    name: r.name,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    data: projectFromJson(r.data),
    snapshot: snapshotFromJson(r.results),
  };
}

export const projectsQuery = (search: string) =>
  queryOptions({
    queryKey: ["projects", "list", search],
    queryFn: async (): Promise<ProjectRow[]> => {
      let q = supabase
        .from("projects")
        .select(COLS)
        .order("updated_at", { ascending: false })
        .order("id")
        .limit(200);
      const term = search.trim();
      if (term) q = q.ilike("name", `%${term.replace(/[%_\\]/g, "\\$&")}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data.map(toRow);
    },
  });

export const projectCountQuery = () =>
  queryOptions({
    queryKey: ["projects", "count"],
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from("projects")
        .select("id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });

export const projectQuery = (id: string) =>
  queryOptions({
    queryKey: ["projects", "detail", id],
    queryFn: async (): Promise<ProjectRow> => {
      if (!UUID.test(id)) throw notFound();
      const { data, error } = await supabase.from("projects").select(COLS).eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      return toRow(data);
    },
    staleTime: 0,
  });

export async function createProject(data: ProjectData, fallbackName: string): Promise<string> {
  const name = data.name.trim() || fallbackName;
  const { data: row, error } = await supabase
    .from("projects")
    .insert({ name, data: { ...data, name }, results: snapshot(computeAll(data)) })
    .select("id")
    .single();
  if (error) throw error;
  return row.id;
}

export async function saveProject(id: string, data: ProjectData, fallbackName: string): Promise<void> {
  const name = data.name.trim() || fallbackName;
  const { error } = await supabase
    .from("projects")
    .update({ name, data, results: snapshot(computeAll(data)) })
    .eq("id", id);
  if (error) throw error;
}

export async function renameProject(row: ProjectRow, name: string): Promise<void> {
  const { error } = await supabase
    .from("projects")
    .update({ name, data: { ...row.data, name } })
    .eq("id", row.id);
  if (error) throw error;
}

export async function deleteProject(id: string): Promise<void> {
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw error;
}
