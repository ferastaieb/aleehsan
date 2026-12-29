import "server-only";

import { deflateRawSync } from "zlib";

/**
 * A small .xlsx writer: right-to-left sheets, styles, live formulas and
 * grouped rows. Enough for the site's reports without a spreadsheet library.
 */

export type CellStyle =
  | "normal"
  | "title"
  | "header"
  | "money"
  | "strong"
  | "strongMoney"
  | "date"
  | "wrap"
  | "group"
  | "groupMoney";

export type Cell =
  | string
  | number
  | null
  | { value: string | number; style?: CellStyle; formula?: string };

export type Sheet = {
  name: string;
  /** Column widths, in characters. */
  widths: number[];
  rows: { cells: Cell[]; level?: number }[];
  /** Rows kept on screen while scrolling. */
  frozenRows?: number;
  /** Header row number (1-based) that gets filter arrows. */
  filterRow?: number;
};

const STYLES: CellStyle[] = [
  "normal",
  "title",
  "header",
  "money",
  "strong",
  "strongMoney",
  "date",
  "wrap",
  "group",
  "groupMoney",
];

// Same order as STYLES: font, fill, number format, border, wrap.
const CELL_FORMATS = [
  [0, 0, 0, 0, 0],
  [2, 0, 0, 0, 0],
  [3, 2, 0, 0, 1],
  [0, 0, 164, 0, 0],
  [1, 0, 0, 1, 0],
  [1, 0, 164, 1, 0],
  [0, 0, 165, 0, 0],
  [0, 0, 0, 0, 1],
  [1, 3, 0, 0, 0],
  [1, 3, 164, 0, 0],
];

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const escapeXml = (value: string) =>
  value
    // Characters XML 1.0 cannot carry would make Excel reject the file.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

/** "YYYY-MM-DD" as an Excel day number. */
export function excelDate(date: string): number {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000) + 25_569;
}

function cellXml(cell: Cell, column: number, row: number): string {
  if (cell === null || cell === "") return "";
  const { value, style = "normal", formula } =
    typeof cell === "object" ? cell : { value: cell, style: undefined, formula: undefined };
  const attributes = `r="${columnName(column)}${row}" s="${STYLES.indexOf(style)}"`;
  if (typeof value === "number") {
    const f = formula ? `<f>${escapeXml(formula)}</f>` : "";
    return `<c ${attributes}>${f}<v>${value}</v></c>`;
  }
  return `<c ${attributes} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function sheetXml(sheet: Sheet): string {
  const rows = sheet.rows
    .map(({ cells, level }, index) => {
      const outline = level ? ` outlineLevel="${level}"` : "";
      return `<row r="${index + 1}"${outline}>${cells
        .map((cell, column) => cellXml(cell, column, index + 1))
        .join("")}</row>`;
    })
    .join("");
  const cols = sheet.widths
    .map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`)
    .join("");
  const pane = sheet.frozenRows
    ? `<pane ySplit="${sheet.frozenRows}" topLeftCell="A${sheet.frozenRows + 1}" activePane="bottomLeft" state="frozen"/>`
    : "";
  const filter =
    sheet.filterRow && sheet.rows.length > sheet.filterRow
      ? `<autoFilter ref="A${sheet.filterRow}:${columnName(sheet.widths.length - 1)}${sheet.rows.length}"/>`
      : "";
  return `${XML}<worksheet xmlns="${NS}"><sheetPr><outlinePr summaryBelow="0"/></sheetPr><sheetViews><sheetView rightToLeft="1" workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16" outlineLevelRow="3"/><cols>${cols}</cols><sheetData>${rows}</sheetData>${filter}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
}

const stylesXml = `${XML}<styleSheet xmlns="${NS}"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]-#,##0.00;0"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font><font><b/><sz val="16"/><color rgb="FF0B2416"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B2416"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF2D3"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF0B2416"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${CELL_FORMATS.length}">${CELL_FORMATS.map(
  ([font, fill, format, border, wrap]) =>
    `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${wrap ? ' wrapText="1"' : ""}/></xf>`,
).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files: [string, string][]): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [path, content] of files) {
    const name = Buffer.from(path, "utf8");
    const raw = Buffer.from(content, "utf8");
    const packed = deflateRawSync(raw);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0); // version needed
    common.writeUInt16LE(8, 4); // deflate
    common.writeUInt16LE(0x21, 8); // 1980-01-01
    common.writeUInt32LE(crc32(raw), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(raw.length, 18);
    common.writeUInt16LE(name.length, 22);
    parts.push(Buffer.from("PK\x03\x04", "latin1"), common, name, packed);

    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), common, tail, name);
    offset += 30 + name.length + packed.length;
  }
  const central = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, central, end]);
}

export function buildWorkbook(sheets: Sheet[]): Buffer {
  const sheetPath = (index: number) => `worksheets/sheet${index + 1}.xml`;
  const filters = sheets
    .map((sheet, index) =>
      sheet.filterRow && sheet.rows.length > sheet.filterRow
        ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${index}" hidden="1">'${escapeXml(sheet.name)}'!$A$${sheet.filterRow}:$${columnName(sheet.widths.length - 1)}$${sheet.rows.length}</definedName>`
        : "",
    )
    .join("");
  return zip([
    [
      "[Content_Types].xml",
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/${sheetPath(i)}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join("")}</Types>`,
    ],
    [
      "_rels/.rels",
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `${XML}<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${sheets
        .map((sheet, i) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets>${filters ? `<definedNames>${filters}</definedNames>` : ""}<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="${sheetPath(i)}"/>`)
        .join("")}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ["xl/styles.xml", stylesXml],
    ...sheets.map((sheet, i): [string, string] => [`xl/${sheetPath(i)}`, sheetXml(sheet)]),
  ]);
}
