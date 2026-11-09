#!/usr/bin/env node
/**
 * Copy one whole event from a source Postgres to a target Postgres.
 *
 *   node scripts/copy-event.mjs --event <id-or-slug> [--new-slug <slug>] [--apply]
 *        [--source-url <url>] [--target-url <url>]      (or SOURCE_DATABASE_URL / TARGET_DATABASE_URL)
 *        [--reassign-clashing-codes]
 *        [--exclude-table <table[,table]>]
 *
 * Default is a DRY RUN (reads, plans, prints, writes nothing). See
 * backend/README.md ("Copy an event between databases") for the rules.
 *
 * The table graph is discovered from the source catalog (foreign keys), not
 * hard-coded. Only a few facts are named here, each one verified against the
 * catalog at run time: `events` is the root, `participants` is keyed by Logto
 * subject, and `audit_log` style tables are linked by soft `<table>_id` columns.
 */
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..");

// ---------------------------------------------------------------------------
// Postgres client: the backend's own `postgres` (postgres.js) dependency.
// Resolution order (Node): this script's node_modules chain / NODE_PATH, then
// backend/node_modules (after `bun install` in backend/).
// ---------------------------------------------------------------------------
function loadPostgres() {
  const tries = [import.meta.url, pathToBackend()];
  for (const base of tries) {
    try {
      return createRequire(base)("postgres");
    } catch {
      /* try next */
    }
  }
  fail(
    "Cannot load the `postgres` package. Run `bun install` in backend/ (it is a backend dependency), or point NODE_PATH at a node_modules containing it.",
  );
}
function pathToBackend() {
  return join(REPO, "backend", "package.json");
}

class Refusal extends Error {}
function fail(message) {
  throw new Refusal(message);
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const qi = (s) => `"${String(s).replace(/"/g, '""')}"`;
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const UUID_FULL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const log = (...a) => console.log(...a);

function describeUrl(url) {
  const u = new URL(url);
  return {
    host: u.hostname.toLowerCase(),
    port: u.port || "5432",
    database: decodeURIComponent(u.pathname.replace(/^\//, "")),
  };
}
const show = (d) => `${d.host}:${d.port}/${d.database}`;

/** A JSON-array parameter turned into a typed array (avoids driver array serialisation). */
const arrParam = (n, type) => `array(select jsonb_array_elements_text($${n}::jsonb))::${type}[]`;

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

// ---------------------------------------------------------------------------
// Catalog introspection (run on the source, inside its read-only snapshot)
// ---------------------------------------------------------------------------
async function introspect(sql) {
  const tableRows = await sql`
    select c.relname as name from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') order by c.relname`;
  const tables = new Map();
  for (const { name } of tableRows) {
    tables.set(name, { name, columns: [], fks: [], pk: [], uniques: [] });
  }
  const cols = await sql`
    select table_name, column_name, udt_name, is_nullable = 'YES' as nullable,
           column_default, is_generated, is_identity
    from information_schema.columns where table_schema = 'public'
    order by table_name, ordinal_position`;
  for (const c of cols) {
    const t = tables.get(c.table_name);
    if (!t) continue; // views
    t.columns.push({
      name: c.column_name,
      type: c.udt_name,
      nullable: c.nullable,
      // Generated / identity / serial columns are never copied: the target
      // allocates its own value.
      skip:
        c.is_generated === "ALWAYS" ||
        c.is_identity === "YES" ||
        (c.column_default ?? "").startsWith("nextval("),
    });
  }
  const fks = await sql`
    select con.conname as name, cl.relname as tbl, fcl.relname as ftbl,
      array(select a.attname::text from unnest(con.conkey) with ordinality k(n, o)
            join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n order by k.o) as cols,
      array(select a.attname::text from unnest(con.confkey) with ordinality k(n, o)
            join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.n order by k.o) as fcols
    from pg_constraint con
    join pg_class cl on cl.oid = con.conrelid
    join pg_class fcl on fcl.oid = con.confrelid
    join pg_namespace n on n.oid = cl.relnamespace
    where con.contype = 'f' and n.nspname = 'public'`;
  for (const f of fks) {
    if (f.cols.length !== 1) {
      fail(
        `Composite foreign key ${f.tbl}.${f.name} (${f.cols.join(", ")}) is not supported by this script.`,
      );
    }
    tables.get(f.tbl).fks.push({
      table: f.tbl,
      column: f.cols[0],
      refTable: f.ftbl,
      refColumn: f.fcols[0],
    });
  }
  const idx = await sql`
    select cl.relname as tbl, i.indisprimary as pk,
      array(select a.attname::text from unnest(i.indkey) with ordinality k(n, o)
            join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.n order by k.o) as cols
    from pg_index i
    join pg_class cl on cl.oid = i.indrelid
    join pg_namespace n on n.oid = cl.relnamespace
    where i.indisunique and i.indpred is null and i.indexprs is null and n.nspname = 'public'`;
  for (const i of idx) {
    const t = tables.get(i.tbl);
    if (!t) continue;
    if (i.pk) t.pk = i.cols;
    else t.uniques.push(i.cols);
  }
  return tables;
}

const colOf = (t, name) => t.columns.find((c) => c.name === name);
const rowKey = (t, row) =>
  t.pk.length ? t.pk.map((c) => String(row[c])).join("\u0001") : JSON.stringify(row);

/** Soft links: uuid columns without a foreign key named `<singular of owned table>_id`. */
function singular(name) {
  if (name.endsWith("ies")) return name.slice(0, -3) + "y";
  if (name.endsWith("s")) return name.slice(0, -1);
  return name;
}

/**
 * Table-level classification. Returns { classes, edges, order... }.
 *  root       events
 *  owned      has an FK/soft link chain to the root; its rows linked to the
 *             event are copied with new ids
 *  reference  only ever pointed at by owned rows; shared, never copied (rows
 *             are matched on the target by natural key)
 *  special    participants (keyed by Logto subject)
 */
function classify(tables, excluded) {
  const classes = new Map([["events", "root"]]);
  const edges = []; // {table, column, refTable, soft}
  for (const t of tables.values()) {
    for (const f of t.fks) edges.push({ ...f, soft: false });
  }
  const owned = new Set(["events"]);
  // soft links are discovered against the (growing) owned set
  let changed = true;
  const softSeen = new Set();
  while (changed) {
    changed = false;
    for (const o of [...owned]) {
      const prefix = singular(o) + "_id";
      for (const t of tables.values()) {
        const c = colOf(t, prefix);
        if (!c || c.type !== "uuid") continue;
        if (t.fks.some((f) => f.column === prefix)) continue;
        const key = `${t.name}.${prefix}`;
        if (softSeen.has(key)) continue;
        softSeen.add(key);
        edges.push({
          table: t.name,
          column: prefix,
          refTable: o,
          refColumn: "id",
          soft: true,
        });
        changed = true;
      }
    }
    for (const e of edges) {
      if (owned.has(e.refTable) && !owned.has(e.table) && e.table !== "participants") {
        owned.add(e.table);
        changed = true;
      }
    }
  }
  for (const n of owned) if (n !== "events") classes.set(n, "owned");
  for (const e of edges) {
    if (owned.has(e.table) && !owned.has(e.refTable) && !classes.has(e.refTable)) {
      classes.set(e.refTable, "reference");
    }
  }
  const part = tables.get("participants");
  if (part) {
    if (!colOf(part, "logto_subject") || !colOf(part, "code")) {
      fail("`participants` no longer has logto_subject/code; the script must be updated.");
    }
    classes.set("participants", "special");
  }
  const unclassified = [...tables.keys()].filter((n) => !classes.has(n));
  if (unclassified.length) {
    fail(
      `Cannot classify table(s): ${unclassified.join(", ")}. They are not linked to events by any foreign key or soft <table>_id column and are not known to this script. Extend scripts/copy-event.mjs (or fix the schema) before copying.`,
    );
  }
  for (const x of excluded) {
    if (!classes.has(x) || classes.get(x) !== "owned") {
      fail(`--exclude-table ${x}: not an owned table.`);
    }
    if (edges.some((e) => e.refTable === x && owned.has(e.table) && e.table !== x)) {
      fail(`--exclude-table ${x}: other copied tables point to it; exclude only leaf tables.`);
    }
  }
  return { classes, edges };
}

// ---------------------------------------------------------------------------
// Migrations bookkeeping
// ---------------------------------------------------------------------------
async function readMigrations(sql) {
  const rows = await sql`select hash, created_at::text as created_at from drizzle.__drizzle_migrations`.catch(
    () => null,
  );
  if (!rows) fail("Cannot read drizzle.__drizzle_migrations (is this a drizzle-migrated database?).");
  return rows;
}
function journalTags() {
  const p = join(REPO, "backend", "drizzle", "meta", "_journal.json");
  const map = new Map();
  if (!existsSync(p)) return map;
  for (const e of JSON.parse(readFileSync(p, "utf8")).entries) map.set(String(e.when), e.tag);
  return map;
}
function compareMigrations(src, tgt) {
  const tags = journalTags();
  const label = (m) => `${tags.get(m.created_at) ?? "unknown migration"} (${m.created_at})`;
  const sKeys = new Map(src.map((m) => [m.created_at + m.hash, m]));
  const tKeys = new Map(tgt.map((m) => [m.created_at + m.hash, m]));
  const onlySrc = [...sKeys].filter(([k]) => !tKeys.has(k)).map(([, m]) => label(m));
  const onlyTgt = [...tKeys].filter(([k]) => !sKeys.has(k)).map(([, m]) => label(m));
  return { onlySrc, onlyTgt, same: !onlySrc.length && !onlyTgt.length };
}

/** Which tables the repo's migrations insert into (best effort, for the report). */
function seededByMigrations() {
  const dir = join(REPO, "backend", "drizzle");
  const out = new Map();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    const text = readFileSync(join(dir, f), "utf8");
    for (const m of text.matchAll(/INSERT\s+INTO\s+"?([a-z_]+)"?/gi)) {
      const list = out.get(m[1]) ?? [];
      if (!list.includes(f)) list.push(f);
      out.set(m[1], list);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Row ownership: fixpoint over FK/soft links, inside the source snapshot
// ---------------------------------------------------------------------------
async function collectOwned(sql, tables, classes, edges, excluded, event) {
  const ownedRows = new Map(); // table -> Map(key -> row)
  const add = (tname, row) => {
    const t = tables.get(tname);
    let m = ownedRows.get(tname);
    if (!m) ownedRows.set(tname, (m = new Map()));
    const k = rowKey(t, row);
    if (m.has(k)) return false;
    m.set(k, row);
    return true;
  };
  add("events", event);
  // The root is never a child here (events.current_scoring_phase_id points *at* owned rows).
  const ownedTables = [...classes].filter(([, c]) => c === "owned").map(([n]) => n);
  let changed = true;
  while (changed) {
    changed = false;
    for (const e of edges) {
      if (!ownedTables.includes(e.table) || excluded.has(e.table)) continue;
      const parents = ownedRows.get(e.refTable);
      if (!parents) continue;
      const ids = [...parents.values()].map((r) => r[e.refColumn]).filter((v) => v != null);
      if (!ids.length) continue;
      for (const part of chunk(ids, 5000)) {
        const rows = await sql.unsafe(
          `select to_jsonb(x) as j from ${qi(e.table)} x where x.${qi(e.column)} = any(${arrParam(1, "uuid")})`,
          [(part)],
        );
        for (const { j } of rows) if (add(e.table, j)) changed = true;
      }
    }
  }
  return ownedRows;
}

// ---------------------------------------------------------------------------
// UUID replacement (ids, embedded references, jsonb keys)
// ---------------------------------------------------------------------------
function makeReplacer(map, stats) {
  const replaceString = (s, ctx) => {
    if (!s.includes("-")) return s;
    return s.replace(UUID_RE, (m) => {
      const to = map.get(m.toLowerCase());
      if (to === undefined) {
        if (ctx) ctx.unmapped.push(m);
        return m;
      }
      if (ctx) ctx.hits++;
      return to;
    });
  };
  const walk = (v, ctx) => {
    if (typeof v === "string") return replaceString(v, ctx);
    if (Array.isArray(v)) return v.map((x) => walk(x, ctx));
    if (v && typeof v === "object") {
      const o = {};
      for (const [k, x] of Object.entries(v)) o[replaceString(k, ctx)] = walk(x, ctx);
      return o;
    }
    return v;
  };
  return { walk, stats };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const { values: o } = parseArgs({
    options: {
      "source-url": { type: "string" },
      "target-url": { type: "string" },
      event: { type: "string" },
      "new-slug": { type: "string" },
      apply: { type: "boolean", default: false },
      "reassign-clashing-codes": { type: "boolean", default: false },
      "exclude-table": { type: "string", default: "" },
      help: { type: "boolean", default: false },
    },
  });
  if (o.help || !o.event) {
    log(`Usage: node scripts/copy-event.mjs --event <id-or-slug> [--new-slug <slug>] [--apply]
  URLs: SOURCE_DATABASE_URL / TARGET_DATABASE_URL (preferred) or --source-url / --target-url
  --reassign-clashing-codes          give a new participant code when the source code is taken on the target
  --exclude-table <tables>           skip leaf tables (e.g. event_team_members)
Default is a dry run; nothing is written without --apply.`);
    process.exit(o.help ? 0 : 2);
  }
  const sourceUrl = o["source-url"] ?? process.env.SOURCE_DATABASE_URL;
  const targetUrl = o["target-url"] ?? process.env.TARGET_DATABASE_URL;
  if (!sourceUrl || !targetUrl) fail("Both a source and a target URL are required.");
  const src = describeUrl(sourceUrl);
  const tgt = describeUrl(targetUrl);
  const apply = o.apply;
  const excluded = new Set(o["exclude-table"].split(",").filter(Boolean));

  log(`Source: ${show(src)} (read-only)`);
  log(`Target: ${show(tgt)} (${apply ? "WILL WRITE" : "dry run, read-only"})`);
  if (src.host === tgt.host && src.port === tgt.port && src.database === tgt.database) {
    fail("Source and target are the same server and database. Refusing.");
  }
  if (apply && /prod/i.test(`${tgt.host} ${tgt.database}`)) {
    fail(`Target host or database name contains "prod" (${show(tgt)}). Refusing to apply.`);
  }

  const postgres = loadPostgres();
  const mk = (url) => postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 15 });
  const sourceSql = mk(sourceUrl);
  const targetSql = mk(targetUrl);
  try {
    // Same underlying server+database even if the URLs differ (aliases, proxies)?
    const ident = async (s) =>
      (
        await s`select current_database() as db,
                 (select oid::text from pg_database where datname = current_database()) as oid,
                 pg_postmaster_start_time()::text as started`
      )[0];
    const [si, ti] = [await ident(sourceSql), await ident(targetSql)];
    if (si.db === ti.db && si.oid === ti.oid && si.started === ti.started) {
      fail("Source and target look like the same Postgres server and database (same database oid and start time). Refusing.");
    }

    // ----------------------------------------------------------------- source
    const plan = await sourceSql.begin("isolation level repeatable read read only", async (tx) => {
      const [{ ro }] = await tx`select current_setting('transaction_read_only') as ro`;
      if (ro !== "on") fail("Source session is not read-only; aborting.");
      const tables = await introspect(tx);
      const migrations = await readMigrations(tx);
      const { classes, edges } = classify(tables, excluded);

      const evTable = tables.get("events");
      const evCol = UUID_FULL.test(o.event) ? "id" : "slug";
      const evRows = await tx.unsafe(
        `select to_jsonb(e) as j from events e where e.${evCol} = $1`,
        [o.event],
      );
      if (evRows.length !== 1) fail(`Event "${o.event}" not found in the source (${evRows.length} matches).`);
      const ownedRows = await collectOwned(tx, tables, classes, edges, excluded, evRows[0].j);

      // External references: FK values of owned rows that are not owned rows.
      const external = new Map(); // refTable -> Set(id)
      for (const e of edges) {
        if (e.soft || !ownedRows.has(e.table)) continue;
        const targetOwned = ownedRows.get(e.refTable);
        const ownedIds = new Set(
          [...(targetOwned?.values() ?? [])].map((r) => r[e.refColumn]),
        );
        for (const r of ownedRows.get(e.table).values()) {
          const v = r[e.column];
          if (v == null || ownedIds.has(v)) continue;
          if (!external.has(e.refTable)) external.set(e.refTable, new Set());
          external.get(e.refTable).add(v);
        }
      }
      const externalRows = new Map();
      for (const [tname, ids] of external) {
        const rows = await tx.unsafe(
          `select to_jsonb(x) as j from ${qi(tname)} x where x.id = any(${arrParam(1, "uuid")})`,
          [[...ids]],
        );
        externalRows.set(tname, rows.map((r) => r.j));
        if (rows.length !== ids.size) {
          fail(`Source integrity: ${tname} is missing ${ids.size - rows.length} referenced row(s).`);
        }
      }

      // Participants of the event's registrations
      const regs = [...(ownedRows.get("registrations")?.values() ?? [])];
      const subjects = [...new Set(regs.map((r) => r.logto_subject))];
      const pRows = subjects.length
        ? await tx.unsafe(
            `select to_jsonb(p) as j from participants p where p.logto_subject = any(${arrParam(1, "text")})`,
            [(subjects)],
          )
        : [];
      const sourceParticipants = new Map(pRows.map((r) => [r.j.logto_subject, r.j]));
      return { tables, migrations, classes, edges, ownedRows, externalRows, sourceParticipants };
    });

    const { tables, classes, edges, ownedRows, externalRows, sourceParticipants } = plan;
    const seeded = seededByMigrations();

    // ----------------------------------------------------------- classification
    log("\nTable classification (discovered from foreign keys in the source):");
    for (const [name, c] of [...classes].sort()) {
      const links = edges
        .filter((e) => e.table === name && (classes.get(e.refTable) === "owned" || e.refTable === "events") && ownedRows)
        .map((e) => `${e.column}->${e.refTable}${e.soft ? " (soft, no FK)" : ""}`);
      const note =
        c === "reference"
          ? `shared reference data, never copied; ${
              seeded.has(name) ? `seeded by migration ${seeded.get(name).join(", ")}` : "NOT seeded by a migration (admin-managed)"
            }`
          : c === "special"
            ? "keyed by Logto subject; see participants rules"
            : c === "root"
              ? "the event itself (new id, new slug)"
              : excluded.has(name)
                ? "owned, EXCLUDED by --exclude-table"
                : `owned, copied with new ids${links.length ? ` via ${links.join(", ")}` : ""}`;
      log(`  ${name.padEnd(26)} ${c.padEnd(9)} ${note}`);
    }

    // --------------------------------------------------------------- the target
    const result = await targetSql.begin(apply ? "" : "read only", async (tx) => {
      const warnings = [];
      const blockers = [];

      // migrations
      const tm = await readMigrations(tx);
      const cmp = compareMigrations(plan.migrations, tm);
      if (!cmp.same) {
        fail(
          `Applied migrations differ between source and target. Refusing (no override).\n` +
            `  only in source: ${cmp.onlySrc.join("; ") || "-"}\n` +
            `  only in target: ${cmp.onlyTgt.join("; ") || "-"}\n` +
            `Bring the target to exactly the source's migration state first.`,
        );
      }
      // column parity for every table we touch
      const tcols = await tx`
        select table_name, column_name, udt_name from information_schema.columns where table_schema = 'public'`;
      const tmap = new Map();
      for (const c of tcols) {
        if (!tmap.has(c.table_name)) tmap.set(c.table_name, new Map());
        tmap.get(c.table_name).set(c.column_name, c.udt_name);
      }
      for (const [name, t] of tables) {
        const tc = tmap.get(name);
        if (!tc) fail(`Target has no table ${name}.`);
        for (const c of t.columns) {
          if (tc.get(c.name) !== c.type) fail(`Column ${name}.${c.name} differs on the target (${tc.get(c.name) ?? "missing"} vs ${c.type}).`);
        }
      }

      const idMap = new Map(); // source id (lowercase) -> new id, owned rows
      const refMap = new Map(); // source id -> target id, shared rows
      const reportRef = [];

      // ---- shared reference rows: match on the target by natural key
      const refOrder = [...externalRows.keys()];
      const resolveRow = async (tname, row) => {
        const t = tables.get(tname);
        const uniq = t.uniques.find((cols) =>
          cols.every((c) => row[c] != null || false),
        );
        if (!uniq) return { kind: "nokey" };
        const where = [];
        const params = [];
        for (const c of uniq) {
          let v = row[c];
          const fk = t.fks.find((f) => f.column === c);
          if (fk && refMap.has(String(v).toLowerCase())) v = refMap.get(String(v).toLowerCase());
          params.push(v);
          where.push(`${qi(c)} = $${params.length}`);
        }
        const found = await tx.unsafe(
          `select to_jsonb(x) as j from ${qi(tname)} x where ${where.join(" and ")}`,
          params,
        );
        return found.length === 1 ? { kind: "found", row: found[0].j, key: uniq } : { kind: "none", key: uniq };
      };
      const labelOf = (row) => row.name ?? row.full_name ?? row.label ?? row.title ?? row.slug ?? row.id;
      // resolve in passes so that keys depending on other shared rows (category templates -> event types) work
      let unresolved = [];
      for (let pass = 0; pass < 4; pass++) {
        unresolved = [];
        for (const tname of refOrder) {
          for (const row of externalRows.get(tname)) {
            if (refMap.has(row.id.toLowerCase())) continue;
            const r = await resolveRow(tname, row);
            if (r.kind === "found") {
              refMap.set(row.id.toLowerCase(), r.row.id);
              if (labelOf(r.row) !== labelOf(row)) {
                warnings.push(`${tname}: matched on ${r.key.join("+")} but the label differs ("${labelOf(row)}" vs "${labelOf(r.row)}")`);
              }
            } else unresolved.push({ tname, row, r });
          }
        }
        if (!unresolved.length) break;
      }
      const missing = [];
      for (const u of unresolved) {
        missing.push(
          `${u.tname} ${u.row.id} "${labelOf(u.row)}"${u.r.kind === "nokey" ? " (no unique natural key to match on)" : ""}`,
        );
      }
      if (missing.length) {
        fail(
          `Shared rows referenced by the event are missing on the target (nothing is dropped or re-pointed silently):\n  - ${missing.join("\n  - ")}\n` +
            `Add them on the target (they are reference data), then re-run.`,
        );
      }
      for (const tname of refOrder) {
        let same = 0, moved = 0;
        for (const row of externalRows.get(tname)) {
          const to = refMap.get(row.id.toLowerCase());
          if (to === row.id) same++; else moved++;
        }
        reportRef.push(
          `${tname}: ${externalRows.get(tname).length} referenced row(s) -> ${same} same id on target, ${moved} matched by natural key under a different id`,
        );
      }

      // ---- participants / codes
      const regs = [...(ownedRows.get("registrations")?.values() ?? [])];
      const subjects = [...new Set(regs.map((r) => r.logto_subject))];
      const tp = new Map(
        (
          subjects.length
            ? await tx.unsafe(`select logto_subject, code from participants where logto_subject = any(${arrParam(1, "text")})`, [(subjects)])
            : []
        ).map((r) => [r.logto_subject, r.code]),
      );
      const wanted = [];
      const regCodeBySubject = new Map();
      for (const s of subjects) {
        const sp = sourceParticipants.get(s);
        const regCodes = [...new Set(regs.filter((r) => r.logto_subject === s).map((r) => r.code))];
        if (!sp) warnings.push(`participants: no source row for a registration subject; its registration code kept`);
        if (sp && regCodes.some((c) => c !== sp.code)) warnings.push(`participants: registration code differs from participants.code for one person (using participants.code)`);
        regCodeBySubject.set(s, sp?.code ?? regCodes[0]);
        wanted.push(regCodeBySubject.get(s));
      }
      const takenRows = wanted.length
        ? await tx.unsafe(`select logto_subject, code from participants where code = any(${arrParam(1, "text")})`, [(wanted)])
        : [];
      const takenBy = new Map(takenRows.map((r) => [r.code, r.logto_subject]));
      const usedNow = new Set(wanted);
      const finalCode = new Map();
      const newParticipants = [];
      const pstat = { existing: 0, codeDiffers: 0, inserted: 0, reassigned: 0 };
      for (const s of subjects) {
        const desired = regCodeBySubject.get(s);
        if (tp.has(s)) {
          const tc = tp.get(s);
          if (tc == null) {
            blockers.push(`participant ${s}: exists on the target without a code (not modified by this script)`);
            continue;
          }
          pstat.existing++;
          if (tc !== desired) {
            pstat.codeDiffers++;
            warnings.push(`participants: a person already on the target has code ${tc}, source has ${desired}; copied registrations use the target code`);
          }
          finalCode.set(s, tc);
        } else if (takenBy.has(desired)) {
          if (!o["reassign-clashing-codes"]) {
            blockers.push(`participant code ${desired} (source) is already used by another person on the target; use --reassign-clashing-codes to allocate a new one`);
            continue;
          }
          let c;
          for (let i = 0; i < 1000; i++) {
            c = String(10000 + Math.floor(Math.random() * 90000));
            if (usedNow.has(c)) continue;
            if ((await tx`select 1 from participants where code = ${c}`).length) continue;
            break;
          }
          usedNow.add(c);
          pstat.reassigned++;
          warnings.push(`participants: code ${desired} clashed on the target; a new code was allocated (the code mirrored in Logto customData is NOT updated)`);
          finalCode.set(s, c);
          newParticipants.push({ ...(sourceParticipants.get(s) ?? { logto_subject: s }), logto_subject: s, code: c });
        } else {
          pstat.inserted++;
          finalCode.set(s, desired);
          newParticipants.push({ ...(sourceParticipants.get(s) ?? { logto_subject: s }), logto_subject: s, code: desired });
        }
      }
      // codes for new participants must also differ among themselves
      const dupe = newParticipants.map((p) => p.code);
      if (new Set(dupe).size !== dupe.length) blockers.push("two copied people would get the same participant code");
      if (blockers.length) fail(`Blocked:\n  - ${blockers.join("\n  - ")}`);

      // ---- new event slug
      const baseSlug = ((s) => s)(plan.ownedRows.get("events").values().next().value.slug);
      const today = new Date().toISOString().slice(0, 10);
      const taken = async (slug) => (await tx`select 1 from events where slug = ${slug}`).length > 0;
      let newSlug = o["new-slug"];
      if (newSlug) {
        if (await taken(newSlug)) fail(`Slug "${newSlug}" already exists on the target. Choose another --new-slug.`);
      } else {
        const base = `${baseSlug}-copy-${today.replace(/-/g, "")}`;
        newSlug = base;
        for (let n = 2; await taken(newSlug); n++) newSlug = `${base}-${n}`;
      }

      // ---- new ids for every owned row with a single uuid primary key
      for (const [tname, rows] of ownedRows) {
        const t = tables.get(tname);
        if (t.pk.length === 1 && colOf(t, t.pk[0]).type === "uuid") {
          for (const row of rows.values()) idMap.set(String(row[t.pk[0]]).toLowerCase(), randomUUID());
        } else if (t.pk.length !== 1) {
          // composite / absent key: nobody references it, we only remap its FKs
          const referenced = edges.some((e) => e.refTable === tname && ownedRows.has(e.table));
          if (referenced) fail(`Table ${tname} has no single-column key but is referenced by others.`);
        } else {
          fail(`Table ${tname} has a non-uuid primary key; not supported.`);
        }
      }
      const fullMap = new Map(idMap);
      for (const [k, v] of refMap) fullMap.set(k, v);
      const replacer = makeReplacer(fullMap, {});

      // ---- insertion order; break cycles by deferring a nullable FK
      const copyTables = [...ownedRows.keys()].filter((n) => !excluded.has(n));
      const fkIn = (tn) =>
        tables.get(tn).fks.filter((f) => copyTables.includes(f.refTable));
      const deferred = []; // {table, column}
      const deferredSet = new Set();
      const done = new Set();
      const order = [];
      let remaining = [...copyTables];
      while (remaining.length) {
        const ready = remaining.filter((tn) =>
          fkIn(tn).every(
            (f) => f.refTable === tn
              ? deferredSet.has(`${tn}.${f.column}`)
              : done.has(f.refTable) || deferredSet.has(`${tn}.${f.column}`),
          ),
        );
        if (ready.length) {
          for (const tn of ready) { order.push(tn); done.add(tn); }
          remaining = remaining.filter((tn) => !done.has(tn));
          continue;
        }
        const reaches = (from, to, within) => {
          const seen = new Set([from]);
          const stack = [from];
          while (stack.length) {
            const cur = stack.pop();
            for (const f of fkIn(cur)) {
              if (deferredSet.has(`${cur}.${f.column}`) || !within.includes(f.refTable)) continue;
              if (f.refTable === to) return true;
              if (!seen.has(f.refTable)) { seen.add(f.refTable); stack.push(f.refTable); }
            }
          }
          return false;
        };
        // stuck: pick a nullable FK inside the remaining set (self-references first)
        const cands = [];
        for (const tn of remaining) {
          for (const f of fkIn(tn)) {
            if (deferredSet.has(`${tn}.${f.column}`)) continue;
            if (!remaining.includes(f.refTable)) continue;
            // only an edge that lies on a real cycle is worth deferring
            if (f.refTable !== tn && !reaches(f.refTable, tn, remaining)) continue;
            if (!colOf(tables.get(tn), f.column).nullable) continue;
            cands.push({ tn, f, self: f.refTable === tn });
          }
        }
        cands.sort((a, b) => (b.self - a.self) || (a.tn + a.f.column).localeCompare(b.tn + b.f.column));
        if (!cands.length) fail(`Dependency cycle among ${remaining.join(", ")} that cannot be broken with a nullable column.`);
        const c = cands[0];
        if (!tables.get(c.tn).pk.length) fail(`Cannot defer ${c.tn}.${c.f.column}: table has no primary key.`);
        deferredSet.add(`${c.tn}.${c.f.column}`);
        deferred.push({ table: c.tn, column: c.f.column });
      }

      // ---- transform rows
      const embedded = new Map(); // "table.column" -> replacements
      const unmapped = new Map();
      const prepared = new Map(); // table -> {rows, deferredRows}
      const fkCols = (tn) => new Set(tables.get(tn).fks.map((f) => f.column));
      const softCols = (tn) => new Set(edges.filter((e) => e.soft && e.table === tn).map((e) => e.column));
      for (const tname of order) {
        const t = tables.get(tname);
        const keyCols = new Set([...t.pk, ...fkCols(tname), ...softCols(tname)]);
        const out = [];
        const defRows = [];
        const rows = [...ownedRows.get(tname).values()];
        if (tname === "audit_log") rows.sort((a, b) => Number(a.seq) - Number(b.seq));
        for (const row of rows) {
          const nr = {};
          for (const c of t.columns) {
            if (c.skip) continue;
            let v = row[c.name];
            const ctx = { hits: 0, unmapped: [] };
            v = replacer.walk(v, ctx);
            if (!keyCols.has(c.name) && ctx.hits) {
              embedded.set(`${tname}.${c.name}`, (embedded.get(`${tname}.${c.name}`) ?? 0) + ctx.hits);
            }
            if (!keyCols.has(c.name) && ctx.unmapped.length) {
              const k = `${tname}.${c.name}`;
              unmapped.set(k, (unmapped.get(k) ?? 0) + ctx.unmapped.length);
            }
            nr[c.name] = v;
          }
          if (tname === "events") {
            nr.slug = newSlug;
            nr.name = `${row.name} (copy ${today})`;
          }
          if (tname === "registrations") nr.code = finalCode.get(row.logto_subject) ?? row.code;
          const def = deferred.filter((d) => d.table === tname && nr[d.column] != null);
          if (def.length) {
            const dr = {};
            for (const k of t.pk) dr[k] = nr[k];
            for (const d of def) { dr[d.column] = nr[d.column]; nr[d.column] = null; }
            defRows.push(dr);
          }
          out.push(nr);
        }
        prepared.set(tname, { rows: out, defRows });
      }

      // ---- embedded-reference report
      const embeddedReport = [...embedded].map(([k, n]) => `${k}: ${n}`);

      // ---- writes
      const counts = new Map();
      if (apply) {
        if (newParticipants.length) {
          for (const part of chunk(newParticipants, 500)) {
            await tx.unsafe(
              `insert into participants (logto_subject, code, created_at, updated_at)
               select logto_subject, code, coalesce(created_at, now()), coalesce(updated_at, now())
               from jsonb_populate_recordset(null::participants, $1::jsonb)`,
              [(part)],
            );
          }
        }
        for (const tname of order) {
          const t = tables.get(tname);
          const { rows } = prepared.get(tname);
          const names = t.columns.filter((c) => !c.skip).map((c) => qi(c.name)).join(", ");
          let n = 0;
          for (const part of chunk(rows, 500)) {
            const res = await tx.unsafe(
              `insert into ${qi(tname)} (${names}) select ${names} from jsonb_populate_recordset(null::${qi(tname)}, $1::jsonb)`,
              [(part)],
            );
            n += res.count;
          }
          if (n !== rows.length) throw new Error(`${tname}: inserted ${n} of ${rows.length}`);
          counts.set(tname, n);
        }
        for (const d of deferred) {
          const t = tables.get(d.table);
          const defRows = prepared.get(d.table).defRows.filter((r) => d.column in r);
          if (!defRows.length) continue;
          const pkMatch = t.pk.map((k) => `t.${qi(k)} = r.${qi(k)}`).join(" and ");
          for (const part of chunk(defRows, 500)) {
            await tx.unsafe(
              `update ${qi(d.table)} t set ${qi(d.column)} = r.${qi(d.column)}
               from jsonb_populate_recordset(null::${qi(d.table)}, $1::jsonb) r where ${pkMatch}`,
              [part.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => t.pk.includes(k) || k === d.column)))],
            );
          }
        }
      }
      return { order, prepared, deferred, newSlug, warnings, reportRef, pstat, newParticipants, embeddedReport, unmapped, counts };
    });

    // ----------------------------------------------------------------- report
    log(`\nShared reference rows (kept, re-pointed by natural key, never copied):`);
    for (const l of result.reportRef) log(`  ${l}`);
    log(`\nParticipants: ${result.pstat.existing} already on target (untouched, ${result.pstat.codeDiffers} with a different code), ${result.pstat.inserted} to insert, ${result.pstat.reassigned} with a re-allocated code`);
    log(`\nInsertion order: ${result.order.join(" -> ")}`);
    log(`Deferred (inserted empty, updated afterwards): ${result.deferred.map((d) => `${d.table}.${d.column}`).join(", ") || "none"}`);
    log(`\nRows ${apply ? "written" : "that would be written"} (new event slug: ${result.newSlug}):`);
    for (const tn of result.order) log(`  ${tn.padEnd(26)} ${String(result.prepared.get(tn).rows.length).padStart(6)}`);
    log(`  ${"participants (new)".padEnd(26)} ${String(result.newParticipants.length).padStart(6)}`);
    log(`\nEmbedded ids remapped in non-key columns (column: replacements):`);
    for (const l of result.embeddedReport) log(`  ${l}`);
    if (!result.embeddedReport.length) log("  none");
    if (result.unmapped.size) {
      log(`\nUUID-looking values left unchanged (not part of this event) in non-key columns:`);
      for (const [k, n] of result.unmapped) log(`  ${k}: ${n}`);
    }
    const w = [...new Set(result.warnings)];
    log(`\nWarnings:`);
    for (const x of w) log(`  - ${x}`);
    log("  - This copies personal data (names, phones, guardians, payments) from the source into the target.");
    log("  - Logto subjects are unchanged; the target's Logto must be the same tenant or those accounts will not resolve.");
    log(apply ? "\nAPPLIED (single transaction committed)." : "\nDRY RUN: nothing was written. Re-run with --apply to write.");
  } finally {
    await sourceSql.end({ timeout: 5 }).catch(() => {});
    await targetSql.end({ timeout: 5 }).catch(() => {});
  }
}

main().catch((e) => {
  if (e instanceof Refusal) {
    console.error(`\nREFUSED: ${e.message}`);
    process.exit(3);
  }
  console.error(`\nFAILED (target transaction rolled back, nothing written): ${e.message}`);
  process.exit(1);
});
