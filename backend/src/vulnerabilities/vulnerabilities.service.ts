import { Injectable, OnModuleInit } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import { readFileSync } from 'fs';
import { join } from 'path';
import { comparePriority } from '../recommendations/recommendation.rules';

export interface Vulnerability {
  id: string;
  vendor: string;
  product: string;
  vulnerabilityName: string;
  shortDescription: string;
  severity: string | null;
  vector: string | null;
  complexity: string | null;
  cweMain: string | null;
  cvssScore: number | null;
  pubDate: string | null;
  dateAdded: string;
  dueDate: string;
  actionType: string;
  requiredAction: string | null;
}

export interface DashboardFilter {
  severity?: string; // LOW | MEDIUM | HIGH | CRITICAL | N/A
  vendor?: string;
  monthFrom?: string; // « 2022-03 »
  monthTo?: string;
}

const str = (s?: string) => (s === undefined || s === '' ? null : s);
const num = (s?: string) => (s === undefined || s === '' ? null : Number(s));

@Injectable()
export class VulnerabilitiesService implements OnModuleInit {
  private all: Vulnerability[] = [];

  onModuleInit() {
    const file = join(
      process.cwd(),
      process.env.DATA_DIR ?? '../data',
      'cisa_kev_clean.csv',
    );
    const rows: Record<string, string>[] = parse(readFileSync(file, 'utf-8'), {
      columns: true,
      skip_empty_lines: true,
    });

    // Mapping snake_case du CSV vers camelCase du contrat front
    this.all = rows.map((r) => ({
      id: r['cve_id'] ?? '',
      vendor: r['vendor_project'] ?? '',
      product: r['product'] ?? '',
      vulnerabilityName: r['vulnerability_name'] ?? '',
      shortDescription: r['short_description'] ?? '',
      severity: str(r['severity']),
      vector: str(r['vector']),
      complexity: str(r['complexity']),
      cweMain: str(r['cwe_main']),
      cvssScore: num(r['cvss']),
      pubDate: str(r['pub_date']),
      dateAdded: r['date_added'] ?? '',
      dueDate: r['due_date'] ?? '',
      actionType: r['action_type'] ?? '',
      requiredAction: str(r['required_action']),
    }));
  }

  // toutes les vulnérabilités (copie : l'appelant peut trier sans toucher aux données)
  findAll(): Vulnerability[] {
    return [...this.all];
  }

  // ---------- Catalogue ----------
  list(q: {
    search?: string;
    severity?: string;
    vendor?: string;
    page: number;
    pageSize: number;
  }) {
    const term = q.search?.trim().toLowerCase() ?? '';
    const filtered = this.all
      .filter(
        (v) =>
          (!q.severity || v.severity === q.severity) &&
          (!q.vendor || v.vendor === q.vendor) &&
          (!term ||
            [
              v.id,
              v.vendor,
              v.vulnerabilityName,
              v.product,
              v.shortDescription,
            ].some((s) => s.toLowerCase().includes(term))),
      )
      // plus récemment ajoutées au catalogue d'abord (ordre stable grâce à l'id)
      .sort(
        (a, b) =>
          b.dateAdded.localeCompare(a.dateAdded) || a.id.localeCompare(b.id),
      );

    const start = (q.page - 1) * q.pageSize;
    return {
      items: filtered.slice(start, start + q.pageSize),
      total: filtered.length,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  vendors() {
    return [...new Set(this.all.map((v) => v.vendor))].sort();
  }

  // ---------- Dashboard ----------
  private filtered(f: DashboardFilter): Vulnerability[] {
    return this.all.filter((v) => {
      const month = v.dateAdded.slice(0, 7);
      const severityOk =
        !f.severity ||
        (f.severity === 'N/A'
          ? v.severity === null
          : v.severity === f.severity);
      return (
        severityOk &&
        (!f.vendor || v.vendor === f.vendor) &&
        (!f.monthFrom || month >= f.monthFrom) &&
        (!f.monthTo || month <= f.monthTo)
      );
    });
  }

  // Même règle de priorité que la page Recommandations (voir recommendation.rules.ts)
  priority(f: DashboardFilter, limit: number) {
    return this.filtered(f).sort(comparePriority).slice(0, limit);
  }

  stats(f: DashboardFilter = {}) {
    const data = this.filtered(f);

    const count = (key: (v: Vulnerability) => string) => {
      const m = new Map<string, number>();
      for (const v of data) {
        const k = key(v);
        m.set(k, (m.get(k) ?? 0) + 1);
      }
      return m;
    };
    const points = (m: Map<string, number>) =>
      [...m].map(([label, value]) => ({ label, value }));

    const sev = count((v) => v.severity ?? 'N/A');
    const scored = data.filter((v) => v.cvssScore !== null);
    const avg = scored.length
      ? scored.reduce((s, v) => s + (v.cvssScore as number), 0) / scored.length
      : 0;

    return {
      totalVulnerabilities: data.length,
      criticalCount: sev.get('CRITICAL') ?? 0,
      endOfLifeCount: data.filter((v) => v.actionType === 'End-of-life').length,
      averageCvss: Math.round(avg * 10) / 10,
      bySeverity: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'N/A'].map((label) => ({
        label,
        value: sev.get(label) ?? 0,
      })),
      byVendor: points(count((v) => v.vendor))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6),
      byMonth: points(count((v) => v.dateAdded.slice(0, 7))).sort((a, b) =>
        a.label.localeCompare(b.label),
      ),
    };
  }
}
