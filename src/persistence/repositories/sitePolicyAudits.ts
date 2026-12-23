import type { DatabaseSync } from 'node:sqlite';
import { AppError } from '../../errors.ts';
import { appendAuditEvent } from '../audit.ts';
import { withTransaction } from '../db.ts';
import { newId } from '../ids.ts';
import { jsonValue, numberValue, nullableStringValue, stringValue, type Row } from '../rows.ts';
import type { WriteContext } from './context.ts';

/** `analysis` is opaque here: persistence stores what the website layer produced and may not import it. */
export interface SitePolicyAuditInput {
  readonly label: string;
  readonly siteUrl: string;
  readonly robotsText: string | null;
  readonly sitemapText: string | null;
  readonly auditedAt: string;
  readonly methodologyVersion: string;
  readonly analysis: Readonly<Record<string, unknown>>;
}

export interface SitePolicyAuditRecord extends SitePolicyAuditInput {
  readonly id: string;
  readonly projectId: string;
  readonly createdAt: string;
}

export interface SitePolicyAuditSummary {
  readonly id: string;
  readonly label: string;
  readonly siteUrl: string;
  readonly hasRobots: boolean;
  readonly hasSitemap: boolean;
  readonly findingCount: number;
  readonly auditedAt: string;
}

function mapRecord(row: Row): SitePolicyAuditRecord {
  return {
    id: stringValue(row, 'id'),
    projectId: stringValue(row, 'project_id'),
    label: stringValue(row, 'label'),
    siteUrl: stringValue(row, 'site_url'),
    robotsText: nullableStringValue(row, 'robots_text'),
    sitemapText: nullableStringValue(row, 'sitemap_text'),
    auditedAt: stringValue(row, 'audited_at'),
    methodologyVersion: stringValue(row, 'methodology_version'),
    analysis: jsonValue<Record<string, unknown>>(row, 'analysis_json'),
    createdAt: stringValue(row, 'created_at'),
  };
}

export function createSitePolicyAudit(
  db: DatabaseSync,
  projectId: string,
  input: SitePolicyAuditInput,
  context: WriteContext,
): SitePolicyAuditRecord {
  if (db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId) === undefined) {
    throw new AppError('NOT_FOUND', 'Project not found.');
  }
  const id = newId('spa');
  return withTransaction(db, () => {
    db.prepare(
      `INSERT INTO site_policy_audits
        (id, project_id, label, site_url, robots_text, sitemap_text, audited_at,
         methodology_version, analysis_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      projectId,
      input.label,
      input.siteUrl,
      input.robotsText,
      input.sitemapText,
      input.auditedAt,
      input.methodologyVersion,
      JSON.stringify(input.analysis),
      context.at,
    );
    appendAuditEvent(db, {
      projectId,
      actor: context.actor,
      action: 'site_policy_audit.created',
      entityType: 'site_policy_audit',
      entityId: id,
      details: {
        label: input.label,
        siteUrl: input.siteUrl,
        robots: input.robotsText !== null,
        sitemap: input.sitemapText !== null,
      },
      at: context.at,
    });
    const created = getSitePolicyAudit(db, projectId, id);
    if (created === null) {
      throw new AppError('NOT_FOUND', 'Crawler-policy check not found.');
    }
    return created;
  });
}

export function listSitePolicyAudits(
  db: DatabaseSync,
  projectId: string,
): SitePolicyAuditSummary[] {
  return db
    .prepare(
      `SELECT id, label, site_url, audited_at,
         robots_text IS NOT NULL AS has_robots,
         sitemap_text IS NOT NULL AS has_sitemap,
         json_array_length(analysis_json, '$.findings') AS finding_count
       FROM site_policy_audits
       WHERE project_id = ?
       ORDER BY audited_at DESC, rowid DESC`,
    )
    .all(projectId)
    .map((row) => ({
      id: stringValue(row, 'id'),
      label: stringValue(row, 'label'),
      siteUrl: stringValue(row, 'site_url'),
      hasRobots: numberValue(row, 'has_robots') === 1,
      hasSitemap: numberValue(row, 'has_sitemap') === 1,
      findingCount: row['finding_count'] === null ? 0 : numberValue(row, 'finding_count'),
      auditedAt: stringValue(row, 'audited_at'),
    }));
}

export function getSitePolicyAudit(
  db: DatabaseSync,
  projectId: string,
  auditId: string,
): SitePolicyAuditRecord | null {
  const row = db
    .prepare('SELECT * FROM site_policy_audits WHERE project_id = ? AND id = ?')
    .get(projectId, auditId);
  return row === undefined ? null : mapRecord(row);
}

/** Every check in full, for the project export. */
export function exportSitePolicyAudits(
  db: DatabaseSync,
  projectId: string,
): SitePolicyAuditRecord[] {
  return db
    .prepare('SELECT * FROM site_policy_audits WHERE project_id = ? ORDER BY audited_at, rowid')
    .all(projectId)
    .map(mapRecord);
}
