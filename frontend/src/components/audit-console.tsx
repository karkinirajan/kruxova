"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Search, ShieldAlert } from "lucide-react";
import { getAuditTrail } from "@/lib/api";
import type { AuditResponse } from "@/lib/schemas";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";

const METHODS = ["ALL", "POST", "PATCH", "PUT", "DELETE"] as const;

const CURL_SNIPPET = `curl -sS "http://localhost:8001/api/analytics/overview/" | jq .kpis`;

const TOKEN_SNIPPET = `curl -X POST http://localhost:8001/api/account/token/ \\
  -H "Content-Type: application/json" \\
  -d '{"username":"<user>","password":"<password>"}'`;

function methodBadgeVariant(method: string): "default" | "warning" | "danger" | "neutral" {
  if (method === "POST") return "default";
  if (method === "DELETE") return "danger";
  if (method === "PATCH" || method === "PUT") return "warning";
  return "neutral";
}

export function AuditConsole() {
  const [method, setMethod] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<AuditResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAuditTrail({ method, search: search.trim() || undefined, limit: 50 })
      .then((payload) => {
        if (active) {
          setData(payload);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load audit events");
        }
      });
    return () => {
      active = false;
    };
  }, [method, search]);

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Audit Trail &amp; API Reference
        </h1>
        <p className="text-sm text-ink-secondary">
          Credential-free request ledger enforced by <code className="font-mono">TrailRequests</code>{" "}
          middleware alongside OpenAPI documentation
        </p>
      </div>

      <section className="rounded-xl border border-primary/25 bg-primary-soft/60 p-4 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-primary shrink-0 mt-0.5" />
        <div className="text-xs text-ink-secondary leading-relaxed">
          <strong className="text-ink">Zero-credential logging guarantee:</strong>{" "}
          <code className="font-mono">Authorization</code> tokens, cookies, and WSGI environment
          objects are stripped before persistence. Form submissions record field <em>names</em> only
          — never field values. Anonymous and read-only requests are excluded.
        </div>
      </section>

      {data ? (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(["POST", "PATCH", "PUT", "DELETE"] as const).map((m) => (
            <Card key={m} className="p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {m} Writes
                </div>
                <div className="mt-1 text-2xl font-bold text-ink tabular-nums">
                  {data.method_counts[m]}
                </div>
              </div>
              <Badge variant={methodBadgeVariant(m)} className="font-mono">
                {m}
              </Badge>
            </Card>
          ))}
        </section>
      ) : null}

      <Card>
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Audited Mutation Events</CardTitle>
            <CardDescription>
              {data ? `${data.total_count} matching entries` : "Loading ledger…"}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1 border border-border">
              {METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold font-mono cursor-pointer transition-colors ${
                    method === m
                      ? "bg-surface text-primary shadow-xs"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter route or user"
                className="pl-8 w-48"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {error ? <p className="px-5 pb-3 text-xs text-danger">{error}</p> : null}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>Operator</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Route</TableHead>
                <TableHead>Fields Logged</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.events ?? []).map((ev) => (
                <TableRow key={ev.id}>
                  <TableCell className="font-mono text-xs text-ink-muted whitespace-nowrap">
                    {ev.logged_on ? ev.logged_on.replace("T", " ").slice(0, 19) : "—"}
                  </TableCell>
                  <TableCell className="font-medium text-xs">{ev.username}</TableCell>
                  <TableCell>
                    <Badge variant={methodBadgeVariant(ev.method)} className="font-mono">
                      {ev.method}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-ink">{ev.route}</TableCell>
                  <TableCell className="font-mono text-[11px] text-ink-secondary">
                    {ev.form_fields.length > 0 ? ev.form_fields.join(", ") : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge
                      variant={ev.status_code < 300 ? "success" : "warning"}
                      className="font-mono"
                    >
                      {ev.status_code}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Interactive API Documentation</CardTitle>
            <CardDescription>OpenAPI v1 specifications served by Django + drf-yasg</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {[
              { label: "Swagger UI", href: "http://localhost:8001/apidoc/swag/", desc: "Try routes live" },
              { label: "ReDoc", href: "http://localhost:8001/apidoc/redoc/", desc: "Reference layout" },
              { label: "OpenAPI JSON", href: "http://localhost:8001/swagger.json", desc: "Machine schema" },
            ].map((doc) => (
              <a
                key={doc.label}
                href={doc.href}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-border bg-surface-elevated p-3 hover:border-primary/50 transition-colors"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-primary">
                  {doc.label}
                  <ExternalLink className="h-3.5 w-3.5" />
                </div>
                <div className="mt-1 text-[11px] text-ink-muted">{doc.desc}</div>
              </a>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quickstart cURL Snippets</CardTitle>
            <CardDescription>Public analytics read and token exchange examples</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {[
              { id: "overview", label: "Read KPIs", cmd: CURL_SNIPPET },
              { id: "token", label: "Get Token", cmd: TOKEN_SNIPPET },
            ].map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-border bg-surface-muted/60 p-2.5 flex items-start justify-between gap-2"
              >
                <pre className="font-mono text-[11px] text-ink overflow-x-auto whitespace-pre-wrap break-all">
                  {item.cmd}
                </pre>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={() => copyText(item.id, item.cmd)}
                  aria-label={`Copy ${item.label}`}
                >
                  {copiedId === item.id ? (
                    <Check className="h-3.5 w-3.5 text-success" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
