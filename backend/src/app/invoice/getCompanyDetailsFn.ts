import * as cheerio from 'cheerio';

export type CompanyInfo = {
  eik: string;
  name: string | null;
  address: string | null;
  mol: string | null;
  vat: string | null;
};

async function getCompanyURL(eik: string) {
  const req = await fetch(`https://papagal.bg/autocomplete/?query=${eik}`);
  const result = await req.json();

  const company = (result?.companies ?? []).find((c: any) => c.eik === eik);
  return `https://papagal.bg${company?.url}`;
}

export async function getCompanyDetailsFn(eik: string): Promise<CompanyInfo | null> {
  const url = await getCompanyURL(eik);
  const req = await fetch(url);
  const html = await req.text();

  const $ = cheerio.load(html);

  const fieldsContainer = $('.row.mt-1');
  const labels = fieldsContainer.find('dt');
  const values = fieldsContainer.find('dd');

  const fields: [string, string][] = [];
  for (let i = 0; i < Math.min(labels.length, values.length); i++)
    fields.push([$(labels[i]!).text().trim(), $(values[i]!).text().trim()]);

  const statusField = fields.find(([label]) => /статус/i.test(label));
  if (statusField == null || !/активен/i.test(statusField[1])) return null;

  const nameField = fields.find(([label]) => /наименование/i.test(label));
  const addressField = fields.find(([label]) => /седалище/i.test(label));
  const molField = fields.find(([label]) => /представляващи/i.test(label));
  const vatField = fields.find(([label]) => /зддс/i.test(label));

  return {
    eik,
    name: nameField?.[1] ?? null,
    address: addressField?.[1].match(/(.+?)(\n|$)/)?.[1].trim() ?? null,
    mol: molField?.[1].match(/(представител|управител):\s*(.+?)(\n|$)/i)?.[2].trim() ?? null,
    vat: vatField?.[1].match(/да\s*\-\s*(.+?)\s+/i)?.[1] ?? null
  };
}
