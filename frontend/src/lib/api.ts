import { z } from "zod";
import {
  AuditResponseSchema,
  CatalogResponseSchema,
  ExplorerResponseSchema,
  OverviewResponseSchema,
  SystemResponseSchema,
  TokenAuthResponseSchema,
  type AuditResponse,
  type CatalogResponse,
  type ExplorerResponse,
  type OverviewResponse,
  type SystemResponse,
  type TokenAuthResponse,
} from "./schemas";

async function fetchJson<T>(
  url: string,
  schema: z.ZodType<T>,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody?.error === "string") message = errBody.error;
      else if (typeof errBody?.detail === "string") message = errBody.detail;
      else if (typeof errBody?.message === "string") message = errBody.message;
    } catch {
      // keep HTTP status fallback
    }
    throw new Error(message);
  }
  const data = await res.json();
  return schema.parse(data);
}

export function getOverview(): Promise<OverviewResponse> {
  return fetchJson("/api/analytics/overview/", OverviewResponseSchema);
}

export function getExplorer(params: {
  indicatorId?: string;
  datasourceId?: string;
  levelId?: string;
  period?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<ExplorerResponse> {
  const qs = new URLSearchParams();
  if (params.indicatorId) qs.set("indicator_id", params.indicatorId);
  if (params.datasourceId) qs.set("datasource_id", params.datasourceId);
  if (params.levelId) qs.set("level_id", params.levelId);
  if (params.period) qs.set("period", params.period);
  if (params.search) qs.set("search", params.search);
  qs.set("limit", String(params.limit ?? 50));
  qs.set("offset", String(params.offset ?? 0));
  return fetchJson(`/api/analytics/explorer/?${qs.toString()}`, ExplorerResponseSchema);
}

export function getSystemStatus(): Promise<SystemResponse> {
  return fetchJson("/api/analytics/system/", SystemResponseSchema);
}

export function getAuditTrail(params: {
  method?: string;
  search?: string;
  limit?: number;
}): Promise<AuditResponse> {
  const qs = new URLSearchParams();
  if (params.method && params.method !== "ALL") qs.set("method", params.method);
  if (params.search) qs.set("search", params.search);
  qs.set("limit", String(params.limit ?? 60));
  return fetchJson(`/api/analytics/audit/?${qs.toString()}`, AuditResponseSchema);
}

export function getCatalog(): Promise<CatalogResponse> {
  return fetchJson("/api/analytics/catalog/", CatalogResponseSchema);
}

export function authenticateOperator(
  username: string,
  password: string
): Promise<TokenAuthResponse> {
  return fetchJson("/api/account/token/", TokenAuthResponseSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
}

export async function triggerCacheRefresh(token?: string | null): Promise<{ status: string }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Token ${token}`;
  const res = await fetch("/api/caches/man/refresh/", {
    method: "GET",
    headers,
    cache: "no-store",
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.status || `Refresh failed (${res.status})`);
  }
  return body as { status: string };
}

export async function createObservation(
  token: string,
  payload: {
    indicator: number;
    location: number;
    datasource: number;
    value_type: number;
    period: string;
    value: string;
  }
): Promise<Record<string, unknown>> {
  const res = await fetch("/api/crud/data/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Token ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Observation rejected (${res.status})`);
  }
  return (await res.json()) as Record<string, unknown>;
}

export async function createInterest(
  token: string,
  payload: { email: string; dashboard: string }
): Promise<Record<string, unknown>> {
  const res = await fetch("/api/subdashboard/interest/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Token ${token}`,
    },
    body: JSON.stringify({
      email: payload.email,
      dashboard: payload.dashboard,
      created: new Date().toISOString().slice(0, 10),
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Failed to create subscription (${res.status})`);
  }
  return (await res.json()) as Record<string, unknown>;
}

export async function deleteInterestByEmail(token: string, email: string): Promise<void> {
  const res = await fetch(`/api/subdashboard/interest/${encodeURIComponent(email)}/`, {
    method: "DELETE",
    headers: {
      Authorization: `Token ${token}`,
    },
  });
  if (!res.ok && res.status !== 204) {
    throw new Error(`Failed to remove subscription (${res.status})`);
  }
}
