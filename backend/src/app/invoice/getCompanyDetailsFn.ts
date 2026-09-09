import * as cheerio from 'cheerio';

export type CompanyInfo = {
  eik: string;
  name: string | null;
  address: string | null;
  mol: string | null;
  vat: string | null;
};

function parseAddress(rawAddress: string): string | null {
  const rawAddressParts = rawAddress?.split('<br>').map(p => p.trim()) ?? [];
  const addressParts: string[] = [];

  for (const addressPart of rawAddressParts) {
    if (addressPart.startsWith('Държава:') || addressPart.startsWith('р-н')) continue;

    if (addressPart.startsWith('Област:'))
      addressParts.push(addressPart.match(/област:\s*(.+?)(,|$)/i)![1]!.trim());
    else if (addressPart.startsWith('Населено място:'))
      addressParts.push(addressPart.match(/населено място:\s*(.+?)(,|$)/i)![1]!.trim());
    else if (addressParts.length > 0) {
      addressParts.push(addressPart.match(/^(.+?)($|<|телефон\W|адрес\W|интернет\W)/ui)![1]!.trim());
      break;
    }
  }

  return addressParts.length === 0 ? null : addressParts.join(', ');
}

export async function getCompanyDetailsFn(eik: string): Promise<CompanyInfo | null> {
  try {
    const [vatStatus, rawInfo] = await Promise.all([
      fetch(`https://ec.europa.eu/taxation_customs/vies/rest-api/ms/BG/vat/${eik}`).then(req => req.json()),
      fetch(
        `https://portal.registryagency.bg/CR/api/Deeds/${eik}?entryDate=${encodeURIComponent(new Date().toISOString())}&loadFieldsFromAllLegalForms=false`
      ).then(req => req.json())
    ]);

    const fields: any[] = [];

    const collectFields = (deed: any) => {
      for (const field of deed.fields ?? []) fields.push(field);
      for (const d of deed.groups ?? []) collectFields(d);
    };

    for (const section of rawInfo.sections) for (const deed of section.subDeeds ?? []) collectFields(deed);

    const nameField = fields.find(f => f.nameCode === 'CR_F_2_L');
    const addressField = fields.find(f => f.nameCode === 'CR_F_5_L');
    const managersField = fields.find(f => f.nameCode === 'CR_F_7_L');

    const nameText = nameField == null ? null : cheerio.load(nameField.htmlData)('.field-text').text();
    const addressText =
      addressField == null ? null : cheerio.load(addressField.htmlData)('.field-text').html();
    const managersText =
      managersField == null ? null : cheerio.load(managersField.htmlData)('.field-text').html();

    return {
      eik,
      name: nameText?.trim() ?? null,
      address: addressText == null ? null : parseAddress(addressText),
      mol: managersText?.match(/^(.+?)(,|<|$)/)?.[1]?.trim() ?? null,
      vat: vatStatus.isValid === true ? `BG${eik}` : null
    };
  } catch {
    return null;
  }
}
