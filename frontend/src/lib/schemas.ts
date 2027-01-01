import { z } from "zod";

export const AuditEventSchema = z.object({
  id: z.number(),
  username: z.string(),
  method: z.string(),
  route: z.string(),
  status_code: z.number(),
  remote_addr: z.string(),
  user_agent: z.string(),
  form_fields: z.array(z.string()),
  logged_on: z.string().nullable(),
});

export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const FeaturedIndicatorSchema = z.object({
  id: z.number(),
  short_name: z.string(),
  full_name: z.string(),
  program_area: z.string(),
  desirable_slope: z.string(),
  national_target: z.number().nullable(),
  sdg_target: z.string().nullable(),
  factor_display: z.string(),
  latest_period: z.string(),
  latest_value: z.number(),
  previous_value: z.number().nullable(),
  delta: z.number().nullable(),
  status: z.enum(["on_track", "watch", "gap"]),
});

export type FeaturedIndicator = z.infer<typeof FeaturedIndicatorSchema>;

export const OverviewResponseSchema = z.object({
  kpis: z.object({
    indicators: z.number(),
    locations: z.number(),
    datasources: z.number(),
    observations: z.number(),
    value_types: z.number(),
    factors: z.number(),
    interests: z.number(),
    subscribers: z.number(),
    audit_events: z.number(),
    program_areas: z.number(),
    caches_ready: z.number(),
    caches_total: z.number(),
  }),
  location_hierarchy: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      count: z.number(),
    })
  ),
  program_areas: z.array(
    z.object({
      program_area: z.string(),
      indicator_count: z.number(),
      observation_count: z.number(),
    })
  ),
  trend_series: z.array(
    z.object({
      period: z.string(),
      observations: z.number(),
      avg_coverage: z.number().nullable(),
    })
  ),
  featured_indicators: z.array(FeaturedIndicatorSchema),
  recent_audit: z.array(AuditEventSchema),
});

export type OverviewResponse = z.infer<typeof OverviewResponseSchema>;

export const ExplorerRowSchema = z.object({
  id: z.number(),
  indicator_id: z.number(),
  indicator_short_name: z.string(),
  location_id: z.number(),
  location_name: z.string(),
  level_name: z.string(),
  datasource_id: z.number(),
  datasource_name: z.string(),
  value_type_name: z.string(),
  period: z.string(),
  value: z.string().nullable(),
  numeric_value: z.number().nullable(),
  updated_at: z.string().nullable(),
});

export type ExplorerRow = z.infer<typeof ExplorerRowSchema>;

export const ExplorerResponseSchema = z.object({
  selected_indicator: z
    .object({
      id: z.number(),
      short_name: z.string(),
      full_name: z.string(),
      program_area: z.string(),
      indicator_type: z.string(),
      desirable_slope: z.string(),
      national_target: z.number().nullable(),
      national_source: z.string().nullable(),
      sdg_target: z.string().nullable(),
      factor_display: z.string(),
    })
    .nullable(),
  comparison_period: z.string(),
  filters: z.object({
    indicators: z.array(
      z.object({
        id: z.number(),
        short_name: z.string(),
        program_area: z.string(),
        obs_count: z.number(),
      })
    ),
    datasources: z.array(
      z.object({
        id: z.number(),
        datasource: z.string(),
        full_name: z.string(),
        obs_count: z.number(),
      })
    ),
    levels: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
      })
    ),
    periods: z.array(z.string()),
  }),
  datasource_keys: z.array(z.string()),
  trend_by_source: z.array(
    z.object({
      period: z.string(),
      values: z.record(z.string(), z.number()),
    })
  ),
  regional_comparison: z.array(
    z.object({
      location_id: z.number(),
      location_name: z.string(),
      level_name: z.string(),
      period: z.string(),
      value: z.number(),
      target: z.number().nullable(),
      gap: z.number().nullable(),
    })
  ),
  rows: z.array(ExplorerRowSchema),
  total_count: z.number(),
  limit: z.number(),
  offset: z.number(),
});

export type ExplorerResponse = z.infer<typeof ExplorerResponseSchema>;

export const SystemResponseSchema = z.object({
  database: z.object({
    status: z.string(),
    vendor: z.string(),
    table_counts: z.object({
      indicators: z.number(),
      locations: z.number(),
      datasources: z.number(),
      observations: z.number(),
      interests: z.number(),
      audit_events: z.number(),
    }),
  }),
  cache: z.object({
    status: z.string(),
    backend: z.string(),
  }),
  celery: z.object({
    status: z.string(),
    workers: z.array(z.string()),
    worker_count: z.number(),
    eager_mode: z.boolean(),
    beat_schedule: z.array(
      z.object({
        name: z.string(),
        task: z.string(),
        interval_seconds: z.number(),
      })
    ),
  }),
  caches: z.array(
    z.object({
      cache_name: z.string(),
      cache_type: z.string(),
      status: z.string(),
      error: z.string().nullable(),
      file_exists: z.boolean(),
      size_bytes: z.number(),
      download_url: z.string(),
      updated_at: z.string().nullable(),
    })
  ),
  recent_tasks: z.array(
    z.object({
      task_id: z.string(),
      task_name: z.string(),
      status: z.string(),
      worker: z.string(),
      date_done: z.string().nullable(),
    })
  ),
});

export type SystemResponse = z.infer<typeof SystemResponseSchema>;

export const AuditResponseSchema = z.object({
  total_count: z.number(),
  method_counts: z.object({
    POST: z.number(),
    PATCH: z.number(),
    PUT: z.number(),
    DELETE: z.number(),
  }),
  events: z.array(AuditEventSchema),
});

export type AuditResponse = z.infer<typeof AuditResponseSchema>;

export const CatalogResponseSchema = z.object({
  indicators: z.array(
    z.object({
      id: z.number(),
      short_name: z.string(),
      program_area: z.string(),
      desirable_slope: z.string(),
      national_target: z.number().nullable(),
      factor_display: z.string(),
    })
  ),
  datasources: z.array(
    z.object({
      id: z.number(),
      datasource: z.string(),
      full_name: z.string(),
      classification: z.string(),
      year_available: z.string(),
      period_available: z.string(),
      subnational_data: z.string(),
    })
  ),
  locations: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      level_id: z.number(),
      level_name: z.string(),
    })
  ),
  value_types: z.array(
    z.object({
      id: z.number(),
      value_type: z.string(),
    })
  ),
  factors: z.array(
    z.object({
      id: z.number(),
      multiplier_factor: z.number(),
      display_factor: z.string(),
    })
  ),
  interests: z.array(
    z.object({
      id: z.number(),
      email: z.string(),
      dashboard: z.string(),
      created_at: z.string().nullable(),
    })
  ),
  subscribers: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      email: z.string(),
    })
  ),
});

export type CatalogResponse = z.infer<typeof CatalogResponseSchema>;

export const TokenAuthResponseSchema = z.object({
  token: z.string().min(10),
  user: z.object({
    id: z.number(),
    first_name: z.string(),
    last_name: z.string(),
    username: z.string(),
    email: z.string(),
  }),
});

export type TokenAuthResponse = z.infer<typeof TokenAuthResponseSchema>;

export function formatMetric(value: number | null | undefined, factorDisplay?: string): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const lower = (factorDisplay || "").toLowerCase();
  if (lower.includes("percent")) {
    return `${value.toFixed(1)}%`;
  }
  if (lower.includes("100,000") || lower.includes("1000")) {
    return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
  }
  return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function computeTargetProgress(
  latestValue: number,
  target: number | null,
  desirableSlope: string
): number {
  if (target === null || target <= 0) return 0;
  const isNegative = desirableSlope.toLowerCase().includes("neg");
  if (isNegative) {
    if (latestValue <= target) return 100;
    const ratio = (target / latestValue) * 100;
    return Math.max(0, Math.min(100, Math.round(ratio)));
  }
  return Math.max(0, Math.min(100, Math.round((latestValue / target) * 100)));
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvExport(rows: ExplorerRow[]): string {
  const header = [
    "ID",
    "Indicator",
    "Location",
    "Level",
    "Datasource",
    "Value Type",
    "Period",
    "Value",
  ];
  const lines = [
    header.join(","),
    ...rows.map((row) =>
      [
        row.id,
        row.indicator_short_name,
        row.location_name,
        row.level_name,
        row.datasource_name,
        row.value_type_name,
        row.period,
        row.value ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];
  return lines.join("\n");
}
