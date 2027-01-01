"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Database,
  KeyRound,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  createInterest,
  createObservation,
  deleteInterestByEmail,
  getCatalog,
} from "@/lib/api";
import type { CatalogResponse } from "@/lib/schemas";
import { useAuth } from "@/lib/auth-context";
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

export function DataStudio() {
  const { isAuthenticated, user, token, signIn, signOut } = useAuth();
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [tab, setTab] = useState<"datasources" | "valuetypes" | "factors">("datasources");

  // Sign-in form
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Observation ingestion form
  const [obsIndicator, setObsIndicator] = useState("");
  const [obsLocation, setObsLocation] = useState("");
  const [obsDatasource, setObsDatasource] = useState("");
  const [obsValueType, setObsValueType] = useState("1");
  const [obsPeriod, setObsPeriod] = useState("2025");
  const [obsValue, setObsValue] = useState("");
  const [obsMessage, setObsMessage] = useState<string | null>(null);
  const [obsError, setObsError] = useState<string | null>(null);
  const [obsBusy, setObsBusy] = useState(false);

  // Subscription interest form
  const [interestEmail, setInterestEmail] = useState("");
  const [interestDashboard, setInterestDashboard] = useState("RMNCH Scorecard");
  const [subMessage, setSubMessage] = useState<string | null>(null);
  const [subError, setSubError] = useState<string | null>(null);
  const [subBusy, setSubBusy] = useState(false);

  const loadCatalog = useCallback(async () => {
    try {
      const payload = await getCatalog();
      setCatalog(payload);
      if (payload.indicators[0]) {
        setObsIndicator((prev) => prev || String(payload.indicators[0]!.id));
      }
      if (payload.locations[0]) {
        setObsLocation((prev) => prev || String(payload.locations[0]!.id));
      }
      if (payload.datasources[0]) {
        setObsDatasource((prev) => prev || String(payload.datasources[0]!.id));
      }
    } catch {
      // handled cleanly by empty state
    }
  }, []);

  useEffect(() => {
    let active = true;
    getCatalog()
      .then((payload) => {
        if (!active) return;
        setCatalog(payload);
        if (payload.indicators[0]) setObsIndicator(String(payload.indicators[0].id));
        if (payload.locations[0]) setObsLocation(String(payload.locations[0].id));
        if (payload.datasources[0]) setObsDatasource(String(payload.datasources[0].id));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signIn(username.trim(), password);
      setPassword("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setObsBusy(true);
    setObsError(null);
    setObsMessage(null);
    try {
      await createObservation(token, {
        indicator: Number(obsIndicator),
        location: Number(obsLocation),
        datasource: Number(obsDatasource),
        value_type: Number(obsValueType),
        period: obsPeriod.trim(),
        value: obsValue.trim(),
      });
      setObsMessage("Observation recorded and logged to the sanitized audit trail.");
      setObsValue("");
    } catch (err) {
      setObsError(err instanceof Error ? err.message : "Failed to save observation");
    } finally {
      setObsBusy(false);
    }
  };

  const handleCreateInterest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubBusy(true);
    setSubError(null);
    setSubMessage(null);
    try {
      await createInterest(token, {
        email: interestEmail.trim(),
        dashboard: interestDashboard.trim(),
      });
      setInterestEmail("");
      setSubMessage("Subscription added and logged to event_trail.");
      await loadCatalog();
    } catch (err) {
      setSubError(err instanceof Error ? err.message : "Failed to create subscription");
    } finally {
      setSubBusy(false);
    }
  };

  const handleDeleteInterest = async (email: string) => {
    if (!token) return;
    setSubError(null);
    setSubMessage(null);
    try {
      await deleteInterestByEmail(token, email);
      setSubMessage(`Removed subscription for ${email}.`);
      await loadCatalog();
    } catch (err) {
      setSubError(err instanceof Error ? err.message : "Failed to delete subscription");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Data &amp; Subscriptions Studio
          </h1>
          <p className="text-sm text-ink-secondary">
            Token-protected CARD data ingestion, subdashboard subscriptions, and reference taxonomies
          </p>
        </div>
        <Badge variant={isAuthenticated ? "success" : "neutral"} className="w-fit font-mono">
          {isAuthenticated && user ? (
            <>
              <ShieldCheck className="h-3.5 w-3.5" />
              Token active: {user.username}
            </>
          ) : (
            "Authentication required for writes"
          )}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-primary-soft p-1.5 text-primary">
                <KeyRound className="h-4 w-4" />
              </span>
              <div>
                <CardTitle>Operator Token Session</CardTitle>
                <CardDescription>Stored strictly in memory (never localStorage)</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isAuthenticated && user ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-success/30 bg-success-soft p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-success">
                    <CheckCircle2 className="h-4 w-4" />
                    Authenticated via DRF Token
                  </div>
                  <p className="mt-1.5 text-ink-secondary">
                    Signed in as <strong className="text-ink">{user.username}</strong> ({user.email}).
                    Every POST, PATCH, PUT, and DELETE action is automatically recorded in the
                    redacted audit trail.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={signOut} className="w-full">
                  <LogOut className="h-3.5 w-3.5" />
                  Clear Session Token
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSignIn} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    Username
                  </label>
                  <Input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="kruxova_analyst"
                    autoComplete="username"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    Password
                  </label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter operator password"
                    autoComplete="current-password"
                    required
                  />
                </div>
                {authError ? <p className="text-xs text-danger">{authError}</p> : null}
                <Button type="submit" className="w-full" disabled={authBusy}>
                  {authBusy ? "Authenticating…" : "Sign In for Write Access"}
                </Button>
                <p className="text-[11px] text-ink-muted leading-relaxed">
                  Exchanges credentials via <code className="font-mono">POST /api/account/token/</code>.
                  Read routes remain open for exploration without sign-in.
                </p>
              </form>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-accent-soft p-1.5 text-accent">
                <Database className="h-4 w-4" />
              </span>
              <div>
                <CardTitle>Ingest CARD Data Observation</CardTitle>
                <CardDescription>
                  Submit validated observations to <code className="font-mono">POST /api/crud/data/</code>
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateObservation} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Indicator</label>
                <Select
                  value={obsIndicator}
                  onChange={(e) => setObsIndicator(e.target.value)}
                  disabled={!isAuthenticated}
                >
                  {(catalog?.indicators ?? []).map((ind) => (
                    <option key={ind.id} value={String(ind.id)}>
                      {ind.short_name} — {ind.program_area}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">Period</label>
                <Input
                  value={obsPeriod}
                  onChange={(e) => setObsPeriod(e.target.value)}
                  placeholder="2025"
                  disabled={!isAuthenticated}
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Jurisdiction
                </label>
                <Select
                  value={obsLocation}
                  onChange={(e) => setObsLocation(e.target.value)}
                  disabled={!isAuthenticated}
                >
                  {(catalog?.locations ?? []).map((loc) => (
                    <option key={loc.id} value={String(loc.id)}>
                      {loc.name} ({loc.level_name})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Data Source
                </label>
                <Select
                  value={obsDatasource}
                  onChange={(e) => setObsDatasource(e.target.value)}
                  disabled={!isAuthenticated}
                >
                  {(catalog?.datasources ?? []).map((ds) => (
                    <option key={ds.id} value={String(ds.id)}>
                      {ds.datasource} ({ds.classification})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Value Type
                </label>
                <Select
                  value={obsValueType}
                  onChange={(e) => setObsValueType(e.target.value)}
                  disabled={!isAuthenticated}
                >
                  {(catalog?.value_types ?? []).map((vt) => (
                    <option key={vt.id} value={String(vt.id)}>
                      {vt.value_type}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Reported Value
                </label>
                <Input
                  value={obsValue}
                  onChange={(e) => setObsValue(e.target.value)}
                  placeholder="e.g. 74.5"
                  disabled={!isAuthenticated}
                  required
                />
              </div>
              <div className="flex items-end">
                <Button type="submit" disabled={!isAuthenticated || obsBusy} className="w-full">
                  <Plus className="h-3.5 w-3.5" />
                  {obsBusy ? "Saving…" : "Record Value"}
                </Button>
              </div>
            </form>
            {obsMessage ? <p className="mt-3 text-xs text-success">{obsMessage}</p> : null}
            {obsError ? <p className="mt-3 text-xs text-danger">{obsError}</p> : null}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Subdashboard Subscriptions (Interests)</CardTitle>
            <CardDescription>
              Email subscriptions managed via <code className="font-mono">/api/subdashboard/</code>
            </CardDescription>
          </div>
          <form onSubmit={handleCreateInterest} className="flex flex-wrap items-center gap-2">
            <Input
              type="email"
              value={interestEmail}
              onChange={(e) => setInterestEmail(e.target.value)}
              placeholder="analyst@org.gov"
              className="w-48"
              disabled={!isAuthenticated}
              required
            />
            <Input
              value={interestDashboard}
              onChange={(e) => setInterestDashboard(e.target.value)}
              placeholder="Dashboard name"
              className="w-44"
              disabled={!isAuthenticated}
              required
            />
            <Button type="submit" size="sm" disabled={!isAuthenticated || subBusy}>
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </form>
        </CardHeader>
        <CardContent className="p-0">
          {subMessage ? <p className="px-5 pb-2 text-xs text-success">{subMessage}</p> : null}
          {subError ? <p className="px-5 pb-2 text-xs text-danger">{subError}</p> : null}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Subdashboard</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(catalog?.interests ?? []).map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs">{item.email}</TableCell>
                  <TableCell>
                    <Badge variant="default">{item.dashboard}</Badge>
                  </TableCell>
                  <TableCell className="text-xs text-ink-muted font-mono">
                    {item.created_at ? item.created_at.slice(0, 10) : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!isAuthenticated}
                      onClick={() => handleDeleteInterest(item.email)}
                      aria-label={`Remove ${item.email}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <div>
            <CardTitle>Reference Taxonomies</CardTitle>
            <CardDescription>Authoritative CARD schema lookup tables</CardDescription>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1 border border-border">
            {(
              [
                ["datasources", "Data Sources"],
                ["valuetypes", "Value Types"],
                ["factors", "Factors"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === key
                    ? "bg-surface text-primary shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {tab === "datasources" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Full Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Subnational</TableHead>
                  <TableHead>Years Available</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(catalog?.datasources ?? []).slice(0, 10).map((ds) => (
                  <TableRow key={ds.id}>
                    <TableCell className="font-mono font-semibold text-primary">
                      {ds.datasource}
                    </TableCell>
                    <TableCell className="max-w-xs truncate">{ds.full_name}</TableCell>
                    <TableCell>
                      <Badge variant="neutral">{ds.classification}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-ink-secondary">
                      {ds.subnational_data}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-muted">
                      {ds.year_available}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}

          {tab === "valuetypes" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Value Type</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(catalog?.value_types ?? []).map((vt) => (
                  <TableRow key={vt.id}>
                    <TableCell className="font-mono">{vt.id}</TableCell>
                    <TableCell className="font-medium">{vt.value_type}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}

          {tab === "factors" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Display Label</TableHead>
                  <TableHead className="text-right">Multiplier</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(catalog?.factors ?? []).map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="font-mono">{f.id}</TableCell>
                    <TableCell className="font-medium">{f.display_factor}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {f.multiplier_factor.toLocaleString("en-US")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
