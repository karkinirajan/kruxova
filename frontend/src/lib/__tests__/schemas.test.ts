import { describe, expect, it } from "vitest";
import {
  buildCsvExport,
  computeTargetProgress,
  formatBytes,
  formatMetric,
  OverviewResponseSchema,
} from "../schemas";

describe("kruxova schemas and helpers", () => {
  it("formats metrics according to factor unit", () => {
    expect(formatMetric(72.34, "in percentage")).toBe("72.3%");
    expect(formatMetric(384.6, "Per 100,000")).toBe("385");
    expect(formatMetric(null, "in percentage")).toBe("—");
  });

  it("formats cache artifact byte sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MB");
  });

  it("computes progress for positive and negative desirable slopes", () => {
    expect(computeTargetProgress(60, 80, "Positive")).toBe(75);
    expect(computeTargetProgress(90, 80, "Positive")).toBe(100);
    expect(computeTargetProgress(200, 288, "Negative")).toBe(100);
    expect(computeTargetProgress(400, 200, "Negative")).toBe(50);
  });

  it("escapes CSV cells safely", () => {
    const csv = buildCsvExport([
      {
        id: 1,
        indicator_id: 6,
        indicator_short_name: 'ANC, "4 visits"',
        location_id: 1,
        location_name: "Nigeria",
        level_name: "Countries",
        datasource_id: 1,
        datasource_name: "MICS",
        value_type_name: "Estimate",
        period: "2025",
        value: "74.2",
        numeric_value: 74.2,
        updated_at: null,
      },
    ]);
    expect(csv).toContain('"ANC, ""4 visits"""');
    expect(csv.split("\n")).toHaveLength(2);
  });

  it("validates OverviewResponseSchema payloads", () => {
    const parsed = OverviewResponseSchema.parse({
      kpis: {
        indicators: 33,
        locations: 925,
        datasources: 20,
        observations: 4200,
        value_types: 7,
        factors: 4,
        interests: 6,
        subscribers: 4,
        audit_events: 8,
        program_areas: 6,
        caches_ready: 4,
        caches_total: 4,
      },
      location_hierarchy: [{ id: 1, name: "Countries", count: 1 }],
      program_areas: [{ program_area: "RMNCH", indicator_count: 12, observation_count: 1200 }],
      trend_series: [{ period: "2025", observations: 520, avg_coverage: 71.2 }],
      featured_indicators: [],
      recent_audit: [],
    });
    expect(parsed.kpis.locations).toBe(925);
  });
});
