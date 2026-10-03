/**
 * Fetch every active institution from the МОН public register
 * (https://ri.mon.bg) in the shape of our `schools` table.
 *
 * ri-api.mon.bg sits behind Cloudflare bot protection, so this cannot run from
 * curl/Node. Run it in a normal browser tab instead:
 *   1. Open https://ri.mon.bg/ and wait for the page to load.
 *   2. Paste this whole file into the DevTools console.
 *   3. const result = await fetchMonRegister();
 *
 * Progress is logged every 5 institutions. Every 100 fetched records are
 * downloaded as mon-schools-part-NNN.json, and at the end all of them as
 * mon-schools-all.json (allow multiple downloads if the browser asks).
 *
 * Options: fetchMonRegister({ regions: [1], limit: 10, concurrency: 4, chunkSize: 100 })
 *
 * Each record:
 *   {
 *     instid,          // код по НЕИСПУО  → schools.instid
 *     eik,             // ЕИК / БУЛСТАТ    → new column
 *     fullName,        // Наименование     → schools.full_name
 *     shortName,       // Кратко наименование (null when empty) → schools.short_name
 *     region,          // Област            → schools.region
 *     settlement,      // Населено място    → schools.settlement
 *     ownership,       // чл. 35-36          → schools.ownership enum
 *     operationStatus, // always "active" (only isRIActive=1 is requested)
 *     typeName,        // Вид по чл. 38 (детайлен) — register label; map to school_types on import
 *     baseTypeName,    // Вид по чл. 37 (общ)
 *   }
 */
async function fetchMonRegister({
  regions = Array.from({ length: 28 }, (_, i) => i + 1),
  limit = Infinity,
  concurrency = 4,
  delayMs = 150,
  chunkSize = 100,
} = {}) {
  const API = "https://ri-api.mon.bg";

  // Вид по чл. 35-36 (financialSchoolTypeID) → schools.ownership
  const OWNERSHIP = {
    1: "state",
    2: "municipal",
    3: "private",
    11: "spiritual",
    12: "international_contract",
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function download(fileName, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function post(path, body, attempts = 4) {
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(API + path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.status !== 1) throw new Error(`API status ${json.status}`);
        return json.data;
      } catch (err) {
        if (attempt >= attempts) throw err;
        await sleep(1000 * 2 ** attempt);
      }
    }
  }

  // Lookup lists come back with one row per variant, so de-duplicate by code.
  async function lookup(path) {
    const data = await post(path, {});
    const rows = Array.isArray(data)
      ? data
      : Object.values(data).find(Array.isArray);
    const map = new Map();
    for (const row of rows) {
      if (!map.has(row.code)) map.set(row.code, row.label.trim());
    }
    return map;
  }

  const clean = (value) => {
    const text = (value ?? "").replace(/\s+/g, " ").trim();
    return text === "" ? null : text;
  };

  console.log("Loading lookups…");
  const [regionNames, townNames, detailedTypes, baseTypes] = await Promise.all([
    lookup("/data/get/region"),
    lookup("/data/get/town"),
    lookup("/data/get/detailedSchoolTypes"),
    lookup("/data/get/baseSchoolTypes"),
  ]);

  console.log("Loading institution list…");
  const list = await post("/data/get/public-register", {
    region: regions,
    isRIActive: 1,
  });
  const byInstid = new Map();
  for (const item of list.publicInstitutions) {
    if (!byInstid.has(item.instid)) byInstid.set(item.instid, item);
  }
  const queue = [...byInstid.values()].slice(0, limit);
  console.log(`${queue.length} institutions to fetch`);

  const total = queue.length;
  const schools = [];
  const failed = [];
  let done = 0;
  let chunk = [];
  let chunkNo = 0;

  function flushChunk() {
    if (chunk.length === 0) return;
    chunkNo++;
    const fileName = `mon-schools-part-${String(chunkNo).padStart(3, "0")}.json`;
    download(fileName, chunk);
    console.log(`Downloaded ${fileName} (${chunk.length} records)`);
    chunk = [];
  }

  async function worker() {
    while (queue.length > 0) {
      const item = queue.shift();
      try {
        const [d] = await post("/data/get/institution", {
          instid: item.instid,
          procID: item.procID,
        });
        const school = {
          instid: d.codeNEISPUO,
          eik: clean(d.bulstat),
          fullName: clean(d.name),
          shortName: clean(d.abbreviation),
          // Register says "София-град"; our data uses "София - град".
          region:
            regionNames.get(d.settlementRegion)?.replace(/\s*-\s*/, " - ") ??
            null,
          settlement: townNames.get(d.settlementTown) ?? null,
          ownership: OWNERSHIP[d.financialSchoolTypeID] ?? null,
          operationStatus: "active",
          typeName: detailedTypes.get(d.detailedSchoolTypeID) ?? null,
          baseTypeName: baseTypes.get(d.baseSchoolTypeID) ?? null,
        };
        schools.push(school);
        chunk.push(school);
        if (chunk.length >= chunkSize) flushChunk();
      } catch (err) {
        failed.push({ instid: item.instid, procID: item.procID, error: String(err) });
      }
      done++;
      if (done % 5 === 0 || done === total) {
        console.log(`${done}/${total} done, ${failed.length} failed`);
      }
      await sleep(delayMs);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  flushChunk();
  schools.sort((a, b) => a.instid - b.instid);
  download("mon-schools-all.json", schools);
  console.log(`Downloaded mon-schools-all.json (${schools.length} records)`);
  if (failed.length > 0) console.warn("Failed:", failed);

  const incomplete = schools.filter(
    (s) => !s.eik || !s.fullName || !s.region || !s.settlement || !s.ownership,
  );
  console.log(
    `Done: ${schools.length} fetched, ${failed.length} failed, ${incomplete.length} with missing fields`,
  );
  return { schools, failed, incomplete };
}
