"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Database,
  Globe2,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getOverview } from "@/lib/api";
import {
  computeTargetProgress,
  formatMetric,
  type OverviewResponse,
} from "@/lib/schemas";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

function statusVariant(status: "on_track" | "watch" | "gap"): "success" | "warning" | "danger" {
  if (status === "on_track") return "success";
  if (status === "watch") return "warning";
  return "danger";
}

function statusLabel(status: "on_track" | "watch" | "gap"): string {
  if (status === "on_track") return "On track";
  if (status === "watch") return "Watch";
  return "Gap";
}

export function OverviewDashboard() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const payload = await getOverview();
      setData(payload);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview metrics");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getOverview()
      .then((payload) => {
        if (active) {
          setData(payload);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load overview metrics");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const kpiCards = data
    ? [
        {
          label: "CARD Indicators",
          value: data.kpis.indicators.toLocaleString("en-US"),
          detail: `${data.kpis.program_areas} program areas`,
          icon: Activity,
          tone: "text-primary bg-primary-soft",
        },
        {
          label: "Jurisdictions",
          value: data.kpis.locations.toLocaleString("en-US"),
          detail: "Federation to district tree",
          icon: Globe2,
          tone: "text-accent bg-accent-soft",
        },
        {
          label: "Data Sources",
          value: data.kpis.datasources.toLocaleString("en-US"),
          detail: "Surveys, KHIS & registry",
          icon: Database,
          tone: "text-primary bg-primary-soft",
        },
        {
          label: "Observations",
          value: data.kpis.observations.toLocaleString("en-US"),
          detail: `${data.kpis.value_types} value types`,
          icon: TrendingUp,
          tone: "text-success bg-success-soft",
        },
        {
          label: "File Caches Ready",
          value: `${data.kpis.caches_ready}/${data.kpis.caches_total}`,
          detail: "Celery materialized",
          icon: HardDrive,
          tone: "text-primary bg-primary-soft",
        },
        {
          label: "Audit Events",
          value: data.kpis.audit_events.toLocaleString("en-US"),
          detail: "Redacted event trail",
          icon: ShieldCheck,
          tone: "text-accent bg-accent-soft",
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <section className="surface-card rounded-2xl p-6 bg-surface relative overflow-hidden">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">Kruxova Crossover Analytics</Badge>
              <Badge variant="neutral" className="font-mono">
                Multi-Sectoral Data Analytics Tool
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Executive Health &amp; Development Intelligence
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Unified indicator registry across{" "}
              {data ? data.kpis.locations.toLocaleString("en-US") : "175"} administrative
              jurisdictions, reconciling household surveys, routine KHIS feeds, and modeled
              estimates with Redis/Celery caching and tamper-safe request auditing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={load} disabled={refreshing}>
              <RefreshCw className={refreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
              Refresh
            </Button>
            <Link href="/explorer">
              <Button size="sm">
                Open Explorer
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {error ? (
        <Card className="border-danger/40 bg-danger-soft/60">
          <CardContent className="flex items-center justify-between p-4 text-sm text-danger">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={load}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {!data && !error ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="surface-card h-24 animate-pulse rounded-xl bg-surface-muted" />
          ))}
        </div>
      ) : null}

      {data ? (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {kpiCards.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.label} className="p-4 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      {item.label}
                    </span>
                    <span className={`rounded-lg p-1.5 ${item.tone}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div>
                    <div className="text-2xl font-bold tracking-tight text-ink tabular-nums">
                      {item.value}
                    </div>
                    <div className="text-[11px] text-ink-muted mt-0.5">{item.detail}</div>
                  </div>
                </Card>
              );
            })}
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Coverage Trajectory (2019–2026)</CardTitle>
                  <CardDescription>
                    Mean percentage coverage across positive-slope national indicators
                  </CardDescription>
                </div>
                <Badge variant="default" className="font-mono">
                  {data.trend_series.length} periods
                </Badge>
              </CardHeader>
              <CardContent className="h-[250px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.trend_series}
                    margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="coverageFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="period"
                      tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      unit="%"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        borderRadius: "10px",
                        fontSize: "12px",
                        color: "var(--ink)",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="avg_coverage"
                      name="Mean Coverage (%)"
                      stroke="var(--chart-1)"
                      strokeWidth={2.5}
                      fill="url(#coverageFill)"
                      connectNulls
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Geographic Hierarchy Distribution</CardTitle>
                  <CardDescription>
                    {data.kpis.locations.toLocaleString("en-US")} indexed administrative units
                  </CardDescription>
                </div>
                <Badge variant="accent" className="font-mono">
                  5 levels
                </Badge>
              </CardHeader>
              <CardContent className="h-[250px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.location_hierarchy}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={86}
                      tick={{ fill: "var(--ink-secondary)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        borderRadius: "10px",
                        fontSize: "12px",
                        color: "var(--ink)",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Locations"
                      fill="var(--chart-2)"
                      radius={[0, 6, 6, 0]}
                      barSize={22}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Priority Indicator Scorecard</CardTitle>
                  <CardDescription>
                    Latest national figures benchmarked against official policy targets
                  </CardDescription>
                </div>
                <Link
                  href="/explorer"
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  Explore all <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {data.featured_indicators.slice(0, 6).map((ind) => {
                  const pct = computeTargetProgress(
                    ind.latest_value,
                    ind.national_target,
                    ind.desirable_slope
                  );
                  const isNeg = ind.desirable_slope.toLowerCase().includes("neg");
                  const improved =
                    ind.delta !== null && (isNeg ? ind.delta < 0 : ind.delta > 0);
                  return (
                    <Link
                      key={ind.id}
                      href={`/explorer?indicator=${ind.id}`}
                      className="rounded-xl border border-border bg-surface-elevated p-3.5 transition-colors hover:border-primary/50 hover:bg-surface"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                              {ind.program_area}
                            </span>
                            <span className="text-[10px] text-ink-muted">· {ind.latest_period}</span>
                          </div>
                          <h4 className="mt-0.5 text-sm font-semibold text-ink truncate">
                            {ind.short_name}
                          </h4>
                        </div>
                        <Badge variant={statusVariant(ind.status)}>
                          {statusLabel(ind.status)}
                        </Badge>
                      </div>

                      <div className="mt-2.5 flex items-baseline justify-between">
                        <div className="text-xl font-bold text-ink tabular-nums">
                          {formatMetric(ind.latest_value, ind.factor_display)}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          {ind.delta !== null ? (
                            <span
                              className={
                                improved
                                  ? "inline-flex items-center gap-0.5 text-success"
                                  : "inline-flex items-center gap-0.5 text-accent"
                              }
                            >
                              {ind.delta >= 0 ? (
                                <TrendingUp className="h-3 w-3" />
                              ) : (
                                <TrendingDown className="h-3 w-3" />
                              )}
                              {ind.delta > 0 ? `+${ind.delta}` : ind.delta}
                            </span>
                          ) : null}
                          <span className="text-ink-muted">
                            Target {formatMetric(ind.national_target, ind.factor_display)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="lg:col-span-4 flex flex-col">
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Recent Audited Writes</CardTitle>
                  <CardDescription>Live event_trail middleware stream</CardDescription>
                </div>
                <Link
                  href="/audit"
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  Full log <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>
              <CardContent className="flex-1 space-y-2.5">
                {data.recent_audit.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-border bg-surface-elevated px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant={
                            ev.method === "DELETE"
                              ? "danger"
                              : ev.method === "POST"
                                ? "default"
                                : "warning"
                          }
                          className="font-mono text-[10px] px-1.5 py-0"
                        >
                          {ev.method}
                        </Badge>
                        <span className="font-mono text-xs text-ink truncate">{ev.route}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-ink-muted">
                        {ev.username} · {ev.form_fields.length} field(s) logged
                      </div>
                    </div>
                    <Badge variant="neutral" className="font-mono text-[10px] shrink-0">
                      {ev.status_code}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </section>
        </>
      ) : null}
    </div>
  );
}
