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
 * Progress (with elapsed time, average and ETA) is logged every `logEvery`
 * institutions. Every `chunkSize` fetched records are downloaded as
 * mon-schools-part-NNN.json, and at the end all of them as
 * mon-schools-all.json (allow multiple downloads if the browser asks).
 *
 * Options:
 *   fetchMonRegister({ regions: [1], limit: 10, concurrency: 4, delayMs: 150,
 *                      chunkSize: 100, logEvery: 10 })
 *
 * Each record:
 *   {
 *     instid,            // код по НЕИСПУО  → schools.instid
 *     eik,               // ЕИК / БУЛСТАТ    → schools.eik
 *     fullName,          // Наименование     → schools.full_name
 *     shortName,         // Кратко наименование (null when empty) → schools.short_name
 *     region,            // Област            → schools.region
 *     settlement,        // Населено място    → schools.settlement
 *     ownership,         // чл. 35-36          → schools.ownership enum
 *     operationStatus,   // always "active" (only isRIActive=1 is requested)
 *     type,              // Вид по чл. 38 (детайлен) → schools.type
 *     registeredAddress, // Седалище и адрес на управление → schools.registered_address
 *     activityAddress,   // Основен адрес на дейността → schools.activity_address
 *   }
 */
async function fetchMonRegister({
  regions = Array.from({ length: 28 }, (_, i) => i + 1),
  limit = Infinity,
  concurrency = 4,
  delayMs = 150,
  chunkSize = 100,
  logEvery = 10,
} = {}) {
  const API = "https://ri-api.mon.bg";
  const BULGARIA = 34;

  // Вид по чл. 35-36 (financialSchoolTypeID) → schools.ownership
  const OWNERSHIP = {
    1: "state",
    2: "municipal",
    3: "private",
    11: "spiritual",
    12: "international_contract",
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** 83000 → "1m 23s"; 4500 → "4.5s". */
  function formatDuration(ms) {
    if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
    const totalSeconds = Math.round(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`;
  }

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
    const text = String(value ?? "").replace(/\s+/g, " ").trim();
    return text === "" ? null : text;
  };

  const startedAt = Date.now();

  console.log("Loading lookups…");
  const [
    regionNames,
    municipalityNames,
    townNames,
    localAreaNames,
    countryNames,
    detailedTypes,
  ] = await Promise.all([
    lookup("/data/get/region"),
    lookup("/data/get/municipality"),
    lookup("/data/get/town"),
    lookup("/data/get/localArea"),
    lookup("/data/get/country"),
    lookup("/data/get/detailedSchoolTypes"),
  ]);

  // Register says "София-град"; our data uses "София - град".
  const regionName = (code) =>
    regionNames.get(code)?.replace(/\s*-\s*/, " - ") ?? null;

  /**
   * One line of text, e.g.
   * "2700 Благоевград, общ. Благоевград, обл. Благоевград, „Митрополит Борис“ № 2".
   * The country is only included when it isn't България.
   */
  function formatAddress({
    country,
    region,
    municipality,
    town,
    localArea,
    postCode,
    address,
  }) {
    const parts = [
      country && country !== BULGARIA ? countryNames.get(country) : null,
      clean([postCode, townNames.get(town)].filter(Boolean).join(" ")),
      localArea ? `р-н ${localAreaNames.get(localArea) ?? localArea}` : null,
      municipality ? `общ. ${municipalityNames.get(municipality)}` : null,
      region ? `обл. ${regionName(region)}` : null,
      clean(address),
    ];
    return clean(parts.filter(Boolean).join(", "));
  }

  console.log(`Lookups loaded in ${formatDuration(Date.now() - startedAt)}`);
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

  const total = queue.length;
  console.log(`${total} institutions to fetch`);

  const schools = [];
  const failed = [];
  let done = 0;
  let chunk = [];
  let chunkNo = 0;
  const fetchStartedAt = Date.now();
  let chunkStartedAt = fetchStartedAt;

  function logProgress() {
    const elapsed = Date.now() - fetchStartedAt;
    const avg = elapsed / done;
    const eta = avg * (total - done);
    console.log(
      `${done}/${total} (${Math.round((done / total) * 100)}%) · ` +
        `elapsed ${formatDuration(elapsed)} · avg ${formatDuration(avg)}/institution · ` +
        `ETA ${formatDuration(eta)} · ${failed.length} failed`,
    );
  }

  function flushChunk() {
    if (chunk.length === 0) return;
    chunkNo++;
    const fileName = `mon-schools-part-${String(chunkNo).padStart(3, "0")}.json`;
    const took = Date.now() - chunkStartedAt;
    download(fileName, chunk);
    console.log(
      `Downloaded ${fileName}: ${chunk.length} records in ${formatDuration(took)} ` +
        `(avg ${formatDuration(took / chunk.length)}/institution)`,
    );
    chunk = [];
    chunkStartedAt = Date.now();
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
          region: regionName(d.settlementRegion),
          settlement: townNames.get(d.settlementTown) ?? null,
          ownership: OWNERSHIP[d.financialSchoolTypeID] ?? null,
          operationStatus: "active",
          type: detailedTypes.get(d.detailedSchoolTypeID) ?? null,
          registeredAddress: formatAddress({
            country: d.settlementCountry,
            region: d.settlementRegion,
            municipality: d.settlementMunicipality,
            town: d.settlementTown,
            localArea: d.settlementLocalArea,
            postCode: d.settlementPostCode,
            address: d.settlementAddress,
          }),
          // An institution may list several activity addresses; keep them all.
          activityAddress: clean(
            (d.primaryAddress ?? [])
              .map((a) =>
                formatAddress({
                  country: a.primaryAddrCountry,
                  region: a.primaryAddrRegion,
                  municipality: a.primaryAddrMunicipality,
                  town: a.primaryAddrTown,
                  localArea: a.primaryAddrLocalArea,
                  postCode: a.primaryAddrPostCode,
                  address: a.primaryAddrAddress,
                }),
              )
              .filter(Boolean)
              .join("; "),
          ),
        };
        schools.push(school);
        chunk.push(school);
        if (chunk.length >= chunkSize) flushChunk();
      } catch (err) {
        failed.push({ instid: item.instid, procID: item.procID, error: String(err) });
      }
      done++;
      if (done % logEvery === 0 || done === total) logProgress();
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
    (s) =>
      !s.fullName || !s.region || !s.settlement || !s.ownership || !s.type,
  );
  const fetchTook = Date.now() - fetchStartedAt;
  console.log(
    `Done in ${formatDuration(Date.now() - startedAt)} ` +
      `(details: ${formatDuration(fetchTook)}, avg ${formatDuration(fetchTook / Math.max(total, 1))}/institution): ` +
      `${schools.length} fetched, ${failed.length} failed, ${incomplete.length} with missing fields`,
  );
  return { schools, failed, incomplete };
}
