/* global process, console */
// ERD (Mermaid erDiagram) — ажиллаж буй civiz сангийн information_schema-аас үүсгэнэ.
//   node scripts/erd.mjs            → docs/erd/*.mmd + docs/erd/report.md
//   node scripts/erd.mjs --render   → дээрхийг + PNG/SVG (npx @mermaid-js/mermaid-cli, Chrome хэрэгтэй)
// Холболтыг server/.env-ээс (server/src/config.js) авна; нууц үг хэвлэхгүй. schema_migrations-ийг оруулахгүй.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'server', 'package.json'));
const mysql = require('mysql2/promise');
process.chdir(path.join(root, 'server')); // config.js нь server/.env-ийг уншина
const { config } = await import(pathToFileURL(path.join(root, 'server', 'src', 'config.js')).href);
const out = path.join(root, 'docs', 'erd');
mkdirSync(out, { recursive: true });

// Бүлэг — database/civiz_full_schema.sql-ийн 6 бүлэгтэй ижил
const GROUPS = [
  ['01_users_auth', 'Хэрэглэгч ба нэвтрэлт', ['roles', 'users', 'user_sessions', 'user_tokens']],
  [
    '02_visa_reference',
    'Визийн лавлах',
    ['countries', 'visa_types', 'visa_info_versions', 'visa_requirements', 'document_types', 'requirement_document_types'],
  ],
  ['03_applications', 'Мэдүүлэг', ['applications', 'application_forms', 'imported_applications']],
  [
    '04_review_results',
    'Хяналт ба үр дүн',
    [
      'reviews',
      'application_supplements',
      'application_documents',
      'evidence_files',
      'application_handovers',
      'official_results',
      'official_result_verifications',
    ],
  ],
  ['05_profile_documents', 'Профайл ба бичиг баримтын сан', ['applicant_profiles', 'profile_documents']],
  [
    '06_security_audit',
    'Аюулгүй байдал, аудит, мэдэгдэл',
    ['mfa_recovery_codes', 'audit_events', 'account_deletion_requests', 'notifications'],
  ],
];

const c = await mysql.createConnection(config.db);
const db = config.db.database;
const [tables] = await c.query(
  "SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE' AND table_name <> 'schema_migrations' ORDER BY 1",
  [db],
);
const [cols] = await c.query(
  'SELECT table_name AS t, column_name AS col, data_type AS ty, is_nullable AS nul, column_key AS ck FROM information_schema.columns WHERE table_schema = ? ORDER BY table_name, ordinal_position',
  [db],
);
const [fks] = await c.query(
  'SELECT table_name AS t, column_name AS col, referenced_table_name AS rt, referenced_column_name AS rc, constraint_name AS cn FROM information_schema.key_column_usage WHERE table_schema = ? AND referenced_table_name IS NOT NULL ORDER BY 1, 2',
  [db],
);
// Нэг баганат UNIQUE/PK индекс → FK тэр баганад байвал 1–1
const [uniq] = await c.query(
  'SELECT table_name AS t, index_name AS i, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols FROM information_schema.statistics WHERE table_schema = ? AND non_unique = 0 GROUP BY 1, 2',
  [db],
);
await c.end();

const names = tables.map((r) => r.t);
const grouped = GROUPS.flatMap((g) => g[2]);
const missing = names.filter((n) => !grouped.includes(n));
if (missing.length) throw new Error(`Бүлэгт ороогүй хүснэгт: ${missing.join(', ')} — GROUPS-д нэмнэ үү`);

const single = new Set(uniq.filter((u) => !u.cols.includes(',')).map((u) => `${u.t}.${u.cols}`));
const fkSet = new Set(fks.map((f) => `${f.t}.${f.col}`));
const colsOf = (t) => cols.filter((x) => x.t === t);
const nullable = (t, col) => colsOf(t).find((x) => x.col === col)?.nul === 'YES';

function keys(t, col) {
  const k = [];
  const meta = colsOf(t).find((x) => x.col === col);
  if (meta?.ck === 'PRI') k.push('PK');
  if (fkSet.has(`${t}.${col}`)) k.push('FK');
  if (meta?.ck !== 'PRI' && single.has(`${t}.${col}`)) k.push('UK');
  return k.join(', ');
}

function entity(t, mode) {
  // mode: 'all' — бүх багана; 'keys' — PK/FK/UK; 'stub' — зөвхөн PK (өөр бүлгийн хүснэгт)
  const rows = colsOf(t).filter((x) => {
    const k = keys(t, x.col);
    if (mode === 'all') return true;
    if (mode === 'keys') return k !== '';
    return k.includes('PK');
  });
  const body = rows.map((x) => {
    const k = keys(t, x.col);
    return `    ${x.ty.replace(/\s+/g, '_')} ${x.col}${k ? ' ' + k : ''}`;
  });
  return `  ${t} {\n${body.join('\n')}\n  }`;
}

function relation(f) {
  const one2one = single.has(`${f.t}.${f.col}`);
  const parent = nullable(f.t, f.col) ? '|o' : '||'; // NULL болох FK → эцэг 0..1
  const child = one2one ? 'o|' : 'o{';
  const card = one2one ? '1–1' : '1–N';
  return `  ${f.rt} ${parent}--${child} ${f.t} : "${f.col} (${card})"`;
}

function diagram(title, entities, rels) {
  return `---\ntitle: ${title}\n---\nerDiagram\n${entities.join('\n')}\n${rels.join('\n')}\n`;
}

const files = [];
const full = diagram(
  `civiz — бүх хүснэгт (${names.length}) ба FK (${fks.length})`,
  names.map((t) => entity(t, 'keys')),
  fks.map(relation),
);
writeFileSync(path.join(out, '00_full.mmd'), full);
files.push('00_full');

for (const [file, title, list] of GROUPS) {
  const rels = fks.filter((f) => list.includes(f.t) || list.includes(f.rt));
  const outside = [...new Set(rels.flatMap((f) => [f.t, f.rt]).filter((t) => !list.includes(t)))].sort();
  const ents = [...list.map((t) => entity(t, 'all')), ...outside.map((t) => entity(t, 'stub'))];
  writeFileSync(path.join(out, `${file}.mmd`), diagram(`${title} (+ холбогдох: ${outside.join(', ') || '—'})`, ents, rels.map(relation)));
  files.push(file);
}

// FK-гүй *_id багана (өөрийн PK-ээс бусад)
const noFk = cols.filter((x) => /_id$/.test(x.col) && x.t !== 'schema_migrations' && x.ck !== 'PRI' && !fkSet.has(`${x.t}.${x.col}`));
const report = [
  '# civiz ERD — товч тайлан',
  '',
  `Эх сурвалж: ажиллаж буй \`${db}\` сангийн \`information_schema\` (scripts/erd.mjs). \`schema_migrations\`-ийг тоолоогүй.`,
  '',
  `| Үзүүлэлт | Тоо |`,
  `|---|---|`,
  `| Хүснэгт | ${names.length} |`,
  `| FOREIGN KEY | ${fks.length} |`,
  `| 1–1 холбоос | ${fks.filter((f) => single.has(`${f.t}.${f.col}`)).length} |`,
  `| FK-гүй \`*_id\` багана (PK-ээс бусад) | ${noFk.length} |`,
  '',
  '## FOREIGN KEY',
  '',
  '| Хүснэгт.багана | → | Cardinality | Constraint |',
  '|---|---|---|---|',
  ...fks.map(
    (f) =>
      `| ${f.t}.${f.col} | ${f.rt}.${f.rc} | ${single.has(`${f.t}.${f.col}`) ? '1–1' : '1–N'}${nullable(f.t, f.col) ? ' (заавал биш)' : ''} | ${f.cn} |`,
  ),
  '',
  '## FK-гүй `*_id` багана',
  '',
  '| Хүснэгт.багана | Төрөл |',
  '|---|---|',
  ...noFk.map((x) => `| ${x.t}.${x.col} | ${x.ty} |`),
  '',
];
writeFileSync(path.join(out, 'report.md'), report.join('\n'));

console.log(
  `Хүснэгт: ${names.length} · FK: ${fks.length} · FK-гүй *_id: ${noFk.length} (${noFk.map((x) => `${x.t}.${x.col}`).join(', ')})`,
);

if (process.argv.includes('--render')) {
  const cfg = path.join(out, '.puppeteer.json');
  if (!existsSync(cfg)) throw new Error('docs/erd/.puppeteer.json (Chrome executablePath) олдсонгүй');
  for (const f of files) {
    for (const ext of ['svg', 'png']) {
      // MMDC=<mmdc-ийн зам> өгвөл түүнийг, үгүй бол npx-ээр татна
      const [cmd, ...pre] = process.env.MMDC ? [process.env.MMDC] : ['npx', '-y', '@mermaid-js/mermaid-cli@11'];
      const r = spawnSync(
        cmd,
        [
          ...pre,
          '-i',
          `${f}.mmd`,
          '-o',
          `${f}.${ext}`,
          '-p',
          '.puppeteer.json',
          '-b',
          'white',
          ...(ext === 'png' ? ['-s', '2', '-w', '2400'] : []),
        ],
        { cwd: out, stdio: 'inherit', shell: process.platform === 'win32' },
      );
      if (r.status !== 0) throw new Error(`mmdc алдаа: ${f}.${ext}`);
    }
  }
}
