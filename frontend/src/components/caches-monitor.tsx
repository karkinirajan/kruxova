"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Clock,
  Cpu,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  Server,
} from "lucide-react";
import { getSystemStatus, triggerCacheRefresh } from "@/lib/api";
import { formatBytes, type SystemResponse } from "@/lib/schemas";
import { useAuth } from "@/lib/auth-context";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";

function cacheStatusBadge(status: string): "success" | "warning" | "danger" | "neutral" {
  if (status === "COMPLETED") return "success";
  if (status === "IN-PROGRESS") return "warning";
  if (status === "FAILED") return "danger";
  return "neutral";
}

export function CachesMonitor() {
  const { token } = useAuth();
  const [data, setData] = useState<SystemResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await getSystemStatus();
      setData(payload);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load system telemetry");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getSystemStatus()
      .then((payload) => {
        if (active) {
          setData(payload);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load system telemetry");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleTriggerRefresh = async () => {
    setRefreshMsg(null);
    setError(null);
    try {
      const res = await triggerCacheRefresh(token);
      setRefreshMsg(`Celery cache refresh response: ${res.status}`);
      window.setTimeout(() => {
        void load();
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cache refresh failed");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Pipeline, Caches &amp; Celery Monitor
          </h1>
          <p className="text-sm text-ink-secondary">
            Live infrastructure health, materialized JSON artifacts, and asynchronous task history
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
            Poll Status
          </Button>
          <Button size="sm" onClick={handleTriggerRefresh}>
            <HardDrive className="h-3.5 w-3.5" />
            Refresh All Caches
          </Button>
        </div>
      </div>

      {refreshMsg ? (
        <div className="rounded-xl border border-success/30 bg-success-soft px-4 py-2.5 text-xs font-medium text-success">
          {refreshMsg}
        </div>
      ) : null}

      {error ? (
        <Card className="border-danger/40 bg-danger-soft/60">
          <CardContent className="p-4 text-sm text-danger">{error}</CardContent>
        </Card>
      ) : null}

      {data ? (
        <>
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Database
                </span>
                <Database className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xl font-bold capitalize text-ink">
                  {data.database.vendor}
                </span>
                <Badge variant={data.database.status === "ok" ? "success" : "danger"}>
                  {data.database.status}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-ink-muted font-mono tabular-nums">
                {data.database.table_counts.observations.toLocaleString("en-US")} observations ·{" "}
                {data.database.table_counts.locations} locations
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Cache Layer
                </span>
                <Server className="h-4 w-4 text-accent" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xl font-bold text-ink">{data.cache.backend}</span>
                <Badge variant={data.cache.status === "ok" ? "success" : "danger"}>
                  {data.cache.status}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-ink-muted">Read/write round-trip verified</p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Celery Workers
                </span>
                <Cpu className="h-4 w-4 text-primary" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xl font-bold text-ink tabular-nums">
                  {data.celery.worker_count} online
                </span>
                <Badge variant={data.celery.status === "online" ? "success" : "warning"}>
                  {data.celery.status}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-ink-muted font-mono truncate">
                {data.celery.workers[0] || "Awaiting worker heartbeat"}
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Celery Beat
                </span>
                <Clock className="h-4 w-4 text-accent" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xl font-bold text-ink tabular-nums">
                  {data.celery.beat_schedule.length} job(s)
                </span>
                <Badge variant="default">30m cycle</Badge>
              </div>
              <p className="mt-1 text-xs text-ink-muted font-mono truncate">
                {data.celery.beat_schedule[0]?.name || "No periodic jobs"}
              </p>
            </Card>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>Materialized JSON Cache Artifacts</CardTitle>
              <CardDescription>
                Pre-computed snapshots served directly via allowlisted download endpoints
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Artifact Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">File Size</TableHead>
                    <TableHead>Last Updated</TableHead>
                    <TableHead className="text-right">Download</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.caches.map((item) => (
                    <TableRow key={item.cache_name}>
                      <TableCell className="font-mono font-semibold text-primary">
                        {item.cache_name}.json
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">{item.cache_type}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={cacheStatusBadge(item.status)}>{item.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {formatBytes(item.size_bytes)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-ink-muted">
                        {item.updated_at ? item.updated_at.replace("T", " ").slice(0, 19) : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {item.file_exists ? (
                          <a
                            href={item.download_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-muted"
                          >
                            <Download className="h-3 w-3" />
                            JSON
                          </a>
                        ) : (
                          <span className="text-xs text-ink-muted">Pending</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Celery Task Results</CardTitle>
              <CardDescription>
                Persisted via <code className="font-mono">django-celery-results</code>
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Task ID</TableHead>
                    <TableHead>Task Name</TableHead>
                    <TableHead>Worker</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Completed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recent_tasks.map((task) => (
                    <TableRow key={task.task_id}>
                      <TableCell className="font-mono text-xs text-ink-muted">
                        {task.task_id.slice(0, 12)}…
                      </TableCell>
                      <TableCell className="font-mono text-xs">{task.task_name}</TableCell>
                      <TableCell className="font-mono text-xs text-ink-secondary">
                        {task.worker || "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={task.status === "SUCCESS" ? "success" : "warning"}>
                          {task.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-ink-muted">
                        {task.date_done ? task.date_done.replace("T", " ").slice(0, 19) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                  {data.recent_tasks.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-ink-muted text-sm">
                        No async tasks recorded yet — click &ldquo;Refresh All Caches&rdquo; to dispatch a
                        live Celery worker job.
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
