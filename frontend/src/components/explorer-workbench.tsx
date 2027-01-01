"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileJson,
  RotateCcw,
  Search,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import { getExplorer } from "@/lib/api";
import {
  buildCsvExport,
  formatMetric,
  type ExplorerResponse,
} from "@/lib/schemas";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Input, Select } from "./ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";

const SERIES_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const PAGE_SIZE = 20;

export function ExplorerWorkbench() {
  const searchParams = useSearchParams();
  const initialIndicator = searchParams.get("indicator") || "";

  const [indicatorId, setIndicatorId] = useState(initialIndicator);
  const [datasourceId, setDatasourceId] = useState("");
  const [levelId, setLevelId] = useState("");
  const [period, setPeriod] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<ExplorerResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getExplorer({
      indicatorId: indicatorId || undefined,
      datasourceId: datasourceId || undefined,
      levelId: levelId || undefined,
      period: period || undefined,
      search: search.trim() || undefined,
      limit: PAGE_SIZE,
      offset,
    })
      .then((payload) => {
        if (active) {
          setData(payload);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load explorer data");
        }
      });
    return () => {
      active = false;
    };
  }, [indicatorId, datasourceId, levelId, period, search, offset]);

  const resetFilters = useCallback(() => {
    setDatasourceId("");
    setLevelId("");
    setPeriod("");
    setSearch("");
    setOffset(0);
  }, []);

  const lineChartData = useMemo(() => {
    if (!data) return [];
    return data.trend_by_source.map((pt) => ({
      period: pt.period,
      ...pt.values,
    }));
  }, [data]);

  const downloadCsv = () => {
    if (!data) return;
    const blob = new Blob([buildCsvExport(data.rows)], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kruxova-${data.selected_indicator?.id ?? "data"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data.rows, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kruxova-${data.selected_indicator?.id ?? "data"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selected = data?.selected_indicator;
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = data ? Math.max(1, Math.ceil(data.total_count / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Indicator &amp; Geographic Explorer
          </h1>
          <p className="text-sm text-ink-secondary">
            Cross-source benchmarking and subnational comparison across CARD v1.2 indicators
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={downloadCsv} disabled={!data}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={downloadJson} disabled={!data}>
            <FileJson className="h-3.5 w-3.5" />
            Export JSON
          </Button>
        </div>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Indicator
            </label>
            <Select
              value={indicatorId || (selected ? String(selected.id) : "")}
              onChange={(e) => {
                setIndicatorId(e.target.value);
                setOffset(0);
              }}
            >
              {(data?.filters.indicators ?? []).map((ind) => (
                <option key={ind.id} value={String(ind.id)}>
                  {ind.short_name} ({ind.obs_count})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Data Source
            </label>
            <Select
              value={datasourceId}
              onChange={(e) => {
                setDatasourceId(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All sources</option>
              {(data?.filters.datasources ?? [])
                .filter((d) => d.obs_count > 0)
                .map((ds) => (
                  <option key={ds.id} value={String(ds.id)}>
                    {ds.datasource} ({ds.obs_count})
                  </option>
                ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Level
            </label>
            <Select
              value={levelId}
              onChange={(e) => {
                setLevelId(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All levels</option>
              {(data?.filters.levels ?? []).map((lvl) => (
                <option key={lvl.id} value={String(lvl.id)}>
                  {lvl.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Period
            </label>
            <Select
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">All years</option>
              {(data?.filters.periods ?? []).map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Search
            </label>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setOffset(0);
                  }}
                  placeholder="State or source"
                  className="pl-8"
                />
              </div>
              <Button
                variant="outline"
                size="icon"
                onClick={resetFilters}
                aria-label="Reset filters"
                title="Reset filters"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {error ? (
        <Card className="border-danger/40 bg-danger-soft/60">
          <CardContent className="p-4 text-sm text-danger">{error}</CardContent>
        </Card>
      ) : null}

      {selected ? (
        <div className="surface-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{selected.program_area}</Badge>
              <Badge variant="neutral">{selected.indicator_type}</Badge>
              <Badge variant={selected.desirable_slope === "Positive" ? "success" : "accent"}>
                Slope: {selected.desirable_slope}
              </Badge>
            </div>
            <p className="mt-1 text-sm font-medium text-ink">{selected.full_name}</p>
          </div>
          <div className="flex items-center gap-5 shrink-0 font-mono text-xs">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                National Target
              </div>
              <div className="text-base font-bold text-primary tabular-nums">
                {formatMetric(selected.national_target, selected.factor_display)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-ink-muted">Unit</div>
              <div className="text-sm font-semibold text-ink">{selected.factor_display}</div>
            </div>
            {selected.sdg_target ? (
              <div>
                <div className="text-[10px] uppercase tracking-wider text-ink-muted">SDG Target</div>
                <div className="text-sm font-semibold text-accent tabular-nums">
                  {selected.sdg_target}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Multi-Source Longitudinal Trend</CardTitle>
                <CardDescription>
                  Cross-referencing survey, routine KHIS, and modeled estimate sources by year
                </CardDescription>
              </CardHeader>
              <CardContent className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={lineChartData}
                    margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
                  >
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
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    {selected?.national_target ? (
                      <ReferenceLine
                        y={selected.national_target}
                        stroke="var(--accent)"
                        strokeDasharray="4 4"
                        label={{
                          value: "Target",
                          position: "insideTopRight",
                          fill: "var(--accent)",
                          fontSize: 10,
                        }}
                      />
                    ) : null}
                    {data.datasource_keys.map((code, idx) => (
                      <Line
                        key={code}
                        type="monotone"
                        dataKey={code}
                        stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                        strokeWidth={2.4}
                        dot={{ r: 3 }}
                        activeDot={{ r: 5 }}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  Subnational Benchmark ({data.comparison_period || "Latest"})
                </CardTitle>
                <CardDescription>
                  Top jurisdictions ranked against official policy target
                </CardDescription>
              </CardHeader>
              <CardContent className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.regional_comparison}
                    margin={{ top: 8, right: 16, left: -12, bottom: 28 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="location_name"
                      angle={-32}
                      textAnchor="end"
                      interval={0}
                      height={50}
                      tick={{ fill: "var(--ink-muted)", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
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
                    {selected?.national_target ? (
                      <ReferenceLine
                        y={selected.national_target}
                        stroke="var(--accent)"
                        strokeDasharray="4 4"
                      />
                    ) : null}
                    <Bar
                      dataKey="value"
                      name="Reported Value"
                      fill="var(--chart-1)"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>CARD Observation Ledger</CardTitle>
                <CardDescription>
                  Showing {data.rows.length} of {data.total_count.toLocaleString("en-US")} matching
                  observations
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset === 0}
                  onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {currentPage}/{totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset + PAGE_SIZE >= data.total_count}
                  onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Location</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Value Type</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.location_name}</TableCell>
                      <TableCell>
                        <Badge variant="neutral">{row.level_name}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="default">{row.datasource_name}</Badge>
                      </TableCell>
                      <TableCell className="text-ink-secondary">{row.value_type_name}</TableCell>
                      <TableCell className="font-mono tabular-nums">{row.period}</TableCell>
                      <TableCell className="text-right font-mono font-semibold tabular-nums">
                        {formatMetric(row.numeric_value, selected?.factor_display)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {data.rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-ink-muted">
                        No observations match the active filter combination.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
