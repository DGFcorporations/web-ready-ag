import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "../context";

// In-memory mock store mirroring client_domains, client_audit_snapshots, client_remediation_items
interface MockDomain {
  id: number;
  userId: number;
  domain: string;
  displayName: string;
  brandAccent: string;
  shareTokenHash: string | null;
  shareEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}
interface MockSnapshot {
  id: number;
  clientDomainId: number;
  userId: number;
  targetUrl: string;
  overallScore: number;
  grade: string;
  parityScore: number;
  mobileScore: number;
  seoScore: number;
  aeoScore: number;
  geoScore: number;
  aioScore: number;
  passCount: number;
  warnCount: number;
  failCount: number;
  missingCount: number;
  graphSha256: string;
  reportHtml: string;
  perSiteSql: string;
  summaryJson: unknown;
  createdAt: Date;
}
interface MockRemediation {
  id: number;
  clientDomainId: number;
  snapshotId: number;
  checkpointId: string;
  layerId: number;
  engine: string;
  priority: string;
  status: "open" | "in_progress" | "verified" | "wont_fix";
  title: string;
  remediation: string;
  artifactTarget: string;
  updatedBy: number | null;
  updatedAt: Date;
}

const store = {
  domains: [] as MockDomain[],
  snapshots: [] as MockSnapshot[],
  remediations: [] as MockRemediation[],
  nextId: 1,
};

function makeQueryChain(tableName: "domains" | "snapshots" | "remediations") {
  let rows = [...store[tableName]] as unknown as Record<string, unknown>[];
  const chain = {
    where: (predicate?: unknown) => {
      void predicate;
      return chain;
    },
    orderBy: () => chain,
    limit: (n: number) => {
      rows = rows.slice(0, n);
      return chain;
    },
    then: (resolve: (val: unknown) => void) => resolve(rows),
  };
  return chain;
}

// Track table selection via schema table reference identity
import {
  clientAuditSnapshots,
  clientDomains,
  clientRemediationItems,
  llmPromptRuns,
} from "@db/schema";

vi.mock("../queries/connection", () => ({
  resolveDatabaseUrl: () => "mysql://test",
  getDb: () => ({
    select: () => ({
      from: (tbl: unknown) => {
        if (tbl === clientDomains) {
          return {
            where: () => ({
              limit: () => Promise.resolve(store.domains),
              orderBy: () => Promise.resolve(store.domains),
            }),
            orderBy: () => ({
              limit: () => Promise.resolve(store.domains),
            }),
          };
        }
        if (tbl === clientAuditSnapshots) {
          return {
            where: () => ({
              orderBy: () => ({
                limit: () => Promise.resolve(store.snapshots),
              }),
              limit: () => Promise.resolve(store.snapshots),
            }),
          };
        }
        if (tbl === llmPromptRuns) {
          return {
            where: () => ({
              orderBy: () => ({
                limit: () => Promise.resolve([]),
              }),
            }),
          };
        }
        if (tbl === clientRemediationItems) {
          return {
            where: () => {
              const res = Promise.resolve(store.remediations);
              return Object.assign(res, {
                limit: () => Promise.resolve(store.remediations),
              });
            },
          };
        }
        return makeQueryChain("domains");
      },
    }),
    insert: (tbl: unknown) => ({
      values: (vals: unknown) => {
        const list = Array.isArray(vals) ? vals : [vals];
        const insertedIds: Array<{ id: number }> = [];
        for (const v of list) {
          const id = store.nextId++;
          insertedIds.push({ id });
          const now = new Date();
          if (tbl === clientDomains) {
            store.domains.push({ id, createdAt: now, updatedAt: now, ...(v as Omit<MockDomain, "id" | "createdAt" | "updatedAt">) });
          } else if (tbl === clientAuditSnapshots) {
            store.snapshots.push({ id, createdAt: now, ...(v as Omit<MockSnapshot, "id" | "createdAt">) });
          } else if (tbl === clientRemediationItems) {
            store.remediations.push({ id, updatedBy: null, updatedAt: now, ...(v as Omit<MockRemediation, "id" | "updatedBy" | "updatedAt">) });
          }
        }
        return {
          $returningId: () => Promise.resolve(insertedIds),
          then: (resolve: (val: unknown) => void) => resolve(insertedIds),
        };
      },
    }),
    update: (tbl: unknown) => ({
      set: (patch: Record<string, unknown>) => ({
        where: () => {
          if (tbl === clientDomains && store.domains[0]) {
            Object.assign(store.domains[0], patch, { updatedAt: new Date() });
          } else if (tbl === clientRemediationItems && store.remediations[0]) {
            Object.assign(store.remediations[0], patch, { updatedAt: new Date() });
          }
          return Promise.resolve();
        },
      }),
    }),
  }),
}));

import {
  assertTenantAccess,
  clientPortalRouter,
  generateShareToken,
  hashShareToken,
  timingSafeTokenMatch,
} from "./client-portal-router";

function makeCtx(user: { id: number; role: "user" | "admin" } | null): TrpcContext {
  return {
    req: new Request("http://localhost:3000/api/trpc"),
    resHeaders: new Headers(),
    user: user
      ? ({
          id: user.id,
          unionId: `u-${user.id}`,
          name: `User ${user.id}`,
          email: `u${user.id}@example.com`,
          role: user.role,
          passwordHash: null,
          avatar: null,
          phone: null,
          businessName: null,
          location: null,
          industry: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastSignInAt: new Date(),
        })
      : undefined,
  };
}

const SAMPLE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Palm Coast Wellness Clinic</title><meta name="description" content="Transparent local clinic pricing.">
<link rel="canonical" href="https://example.com/"></head>
<body><main><h1>Palm Coast Wellness Clinic</h1><p>Published transparent service pricing and licensed staff.</p></main></body></html>`;

describe("clientPortalRouter", () => {
  beforeEach(() => {
    store.domains = [];
    store.snapshots = [];
    store.remediations = [];
    store.nextId = 1;
  });

  it("hashes share tokens with SHA-256 and never stores plaintext", () => {
    const { rawToken, tokenHash } = generateShareToken();
    expect(rawToken).not.toBe(tokenHash);
    expect(tokenHash).toHaveLength(64);
    expect(hashShareToken(rawToken)).toBe(tokenHash);
    expect(timingSafeTokenMatch(tokenHash, rawToken)).toBe(true);
    expect(timingSafeTokenMatch(tokenHash, `${rawToken}x`)).toBe(false);
  });

  it("enforces strict tenant isolation (cross-tenant access throws FORBIDDEN)", () => {
    expect(() => assertTenantAccess({ userId: 10 }, { id: 10, role: "user" })).not.toThrow();
    expect(() => assertTenantAccess({ userId: 10 }, { id: 99, role: "admin" })).not.toThrow();
    expect(() => assertTenantAccess({ userId: 10 }, { id: 11, role: "user" })).toThrow(/permission/i);
  });

  it("assigns a domain, saves a 200-point snapshot + remediation items, and blocks cross-tenant reads", async () => {
    const admin = clientPortalRouter.createCaller(makeCtx({ id: 1, role: "admin" }));
    const ownerClient = clientPortalRouter.createCaller(makeCtx({ id: 42, role: "user" }));
    const otherClient = clientPortalRouter.createCaller(makeCtx({ id: 99, role: "user" }));

    const assigned = await admin.assignDomain({
      userId: 42,
      domain: "example.com",
      displayName: "Palm Coast Wellness",
    });
    expect(assigned.domain).toBe("https://example.com/");

    const saved = await admin.saveOfflineSnapshot({
      clientDomainId: assigned.id,
      html: SAMPLE_HTML,
    });
    expect(saved.overallScore).toBeGreaterThan(0);
    expect(saved.graphSha256).toHaveLength(64);
    expect(saved.remediationCount).toBeGreaterThan(0);

    // Owning client can read overview and download report
    const overview = await ownerClient.domainOverview({ clientDomainId: assigned.id });
    expect(overview.domain.displayName).toBe("Palm Coast Wellness");
    expect(overview.latestSnapshot?.overallScore).toBe(saved.overallScore);
    expect(overview.remediationItems.length).toBe(saved.remediationCount);

    const dl = await ownerClient.downloadReport({ clientDomainId: assigned.id });
    expect(dl.reportHtml.toLowerCase()).toContain("<!doctype html>");
    expect(dl.perSiteSql).toContain("INSERT INTO wra_site_audits");

    // Cross-tenant client is strictly FORBIDDEN
    await expect(otherClient.domainOverview({ clientDomainId: assigned.id })).rejects.toThrow(/permission/i);
    await expect(otherClient.downloadReport({ clientDomainId: assigned.id })).rejects.toThrow(/permission/i);
  });

  it("supports SHA-256 token-gated shared portal access and clean revocation without leaking userId", async () => {
    const admin = clientPortalRouter.createCaller(makeCtx({ id: 1, role: "admin" }));
    const anon = clientPortalRouter.createCaller(makeCtx(null));

    const assigned = await admin.assignDomain({
      userId: 42,
      domain: "example.com",
      displayName: "Private Client Co",
    });
    await admin.saveOfflineSnapshot({ clientDomainId: assigned.id, html: SAMPLE_HTML });

    const rotated = await admin.rotateShareToken({ clientDomainId: assigned.id });
    expect(rotated.shareEnabled).toBe(true);
    expect(rotated.portalPath).toBe(`/portal/${rotated.shareToken}`);
    expect(store.domains[0].shareTokenHash).toBe(hashShareToken(rotated.shareToken));

    const shared = await anon.getSharedPortal({ token: rotated.shareToken });
    expect(shared.domain.displayName).toBe("Private Client Co");
    expect("userId" in shared.domain).toBe(false);
    expect("shareTokenHash" in shared.domain).toBe(false);
    expect(shared.latestSnapshot?.overallScore).toBeGreaterThan(0);

    await admin.revokeShareToken({ clientDomainId: assigned.id });
    await expect(anon.getSharedPortal({ token: rotated.shareToken })).rejects.toThrow(/invalid or has been revoked/i);
  });
});
