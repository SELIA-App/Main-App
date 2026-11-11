# Protocols are filled into an Excel template chosen on every export

Every contest prints its Protocols (GLOSSARY.md) with its own header: a
background, a logo, the contest's names, links and phones, laid out and
formatted by the organizer. The header cannot be built in code, so the
organizer prepares a Protocol template in Excel and chooses it each time
protocols are exported. The system reads it with ExcelJS, copies its sheet
for every category and age group (and every juror), and replaces the Markers
with the data. The template is not kept: the same file is chosen again next
time, and a contest that changes its header just chooses another file.

The template has one sheet per kind of Protocol („Публичен“, „Общ“, „Жури“).
Rows and columns with Markers are repeated for every participant, criterion
and juror and take their formatting from the template; everything else on the
sheet is copied as it is. A template the export cannot fill — an unknown
Marker, a Marker on a sheet where it means nothing, a missing sheet — stops
the export with every problem listed; a file that is half filled is never
downloaded.

## Considered Options

- **A layout built in code:** rejected. Each contest's header is different and
  formatted, with pictures.
- **A template kept per event in the system:** rejected for now. There is no
  file storage in the service, and choosing the file on each export costs one
  click. It can be added later without changing the template.
- **Filling the sheet XML directly instead of through ExcelJS:** rejected while
  ExcelJS is enough. It would keep text boxes and shapes too, but means
  copying sheets, drawings and their relations by hand. If organizers need
  shapes in their headers, this is the way.
- **PDF instead of Excel:** rejected for now. Staff correct protocols by hand
  before printing; a PDF cannot be corrected.

## Consequences

- What survives the copy is what ExcelJS reads and writes: cell values and rich
  text, fills, borders, merges, row heights, column widths, hyperlinks,
  pictures anchored to cells, page setup and print options. Text boxes, shapes,
  WordArt and pictures in the page header or footer are lost; Excel never
  prints a sheet background picture. The guide article says so.
- A picture is added to the output workbook once and shared by every sheet that
  shows it, so the file does not grow with every copy.
- A template without a paper size prints on A4; the orientation is always the
  template's.
- Markers are part of the contract with organizers' files: renaming or removing
  one breaks templates already in use, so a change to them is announced in the
  guide article and the sample template.
