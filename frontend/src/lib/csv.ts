export interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

/** Small RFC-4180-style parser used before any score data leaves the browser. */
export function parseCsv(text: string): ParsedCsv {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;

  const pushField = () => {
    record.push(field);
    field = "";
  };
  const pushRecord = () => {
    pushField();
    if (record.some((value) => value.trim() !== "")) records.push(record);
    record = [];
  };

  const input = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === ",") pushField();
    else if (character === "\n") pushRecord();
    else if (character !== "\r") field += character;
  }
  if (field !== "" || record.length > 0) pushRecord();

  const [header = [], ...rows] = records;
  return {
    headers: header.map((value) => value.trim()),
    rows,
  };
}
