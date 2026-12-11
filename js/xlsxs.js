/* Загвартай (өнгө, хүрээ, нэгтгэсэн нүд) нэг хуудастай Excel бичигч.
   SheetJS-ийн үнэгүй хувилбар загвар бичдэггүй тул OOXML-ийг шууд үүсгэж, XLSX.CFB-ээр zip болгоно.
   sheet = { name, cols: [өргөн...], rows: [[нүд...]], merges: ['A1:H1'], heights: {мөр: pt}, landscape, freeze: 'A5' }
   нүд: null | утга | { v, s: 'загвар' }. Загварууд: STYLES-ийн түлхүүр. */
const XLSXS = (() => {
  // [fontId, fillId, borderId, numFmtId, alignment]
  const FONTS = [
    '<font><sz val="10"/><name val="Arial"/></font>',                              // 0 энгийн
    '<font><b/><sz val="10"/><name val="Arial"/></font>',                          // 1 тод
    '<font><b/><sz val="15"/><color rgb="FF1F3864"/><name val="Arial"/></font>',   // 2 гарчиг
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>',   // 3 цагаан тод
    '<font><i/><sz val="9"/><color rgb="FF595959"/><name val="Arial"/></font>',    // 4 жижиг саарал
    '<font><b/><sz val="13"/><color rgb="FF1F3864"/><name val="Arial"/></font>',   // 5 том тоо
    '<font><sz val="9"/><name val="Arial"/></font>'                                // 6 жижиг
  ];
  const fill = rgb => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
  const FILLS = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
    fill('1F3864'), fill('D9E2F3'), fill('F2F2F2'), fill('C6EFCE'), fill('FFEB9C'), fill('FFC7CE'), fill('E2EFDA')];
  const BORDERS = ['<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border>',
    '<border><left/><right/><top/><bottom style="medium"><color rgb="FF1F3864"/></bottom><diagonal/></border>'];
  const C = 'horizontal="center" vertical="center"', L = 'horizontal="left" vertical="center"', W = 'horizontal="left" vertical="center" wrapText="1"';
  // нэр: [font, fill, border, numFmt, align]
  const STYLES = {
    n: [0, 0, 1, 0, L], c: [0, 0, 1, 0, C], w: [6, 0, 1, 0, W], num: [0, 0, 1, 2, C], int: [0, 0, 1, 1, C],
    b: [1, 0, 1, 0, L], bc: [1, 0, 1, 0, C], bnum: [1, 0, 1, 2, C],
    title: [2, 0, 0, 0, L], sub: [4, 0, 0, 0, L], sec: [3, 2, 0, 0, L], h: [1, 3, 1, 0, C + ' wrapText="1"'], hl: [1, 3, 1, 0, L],
    kl: [0, 4, 1, 0, L], kv: [5, 0, 1, 2, C],
    good: [1, 5, 1, 0, C], mid: [1, 6, 1, 0, C], bad: [1, 7, 1, 0, C],
    goodn: [0, 5, 1, 2, C], midn: [0, 6, 1, 2, C], badn: [0, 7, 1, 2, C],
    tot: [1, 8, 1, 2, C], totl: [1, 8, 1, 0, L], note: [4, 0, 0, 0, W]
  };
  const NAMES = Object.keys(STYLES);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };

  function stylesXml() {
    const xfs = NAMES.map(k => { const [f, fl, b, nf, al] = STYLES[k];
      return `<xf numFmtId="${nf === 2 ? 0 : nf}" fontId="${f}" fillId="${fl}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"${nf ? ' applyNumberFormat="1"' : ''}><alignment ${al}/></xf>`; });
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts>
<fonts count="${FONTS.length}">${FONTS.join('')}</fonts><fills count="${FILLS.length}">${FILLS.join('')}</fills><borders count="${BORDERS.length}">${BORDERS.join('')}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }

  function sheetXml(sh) {
    const rows = sh.rows.map((r, ri) => {
      const cells = (r || []).map((c, ci) => {
        if (c == null || c === '') return '';
        const o = typeof c === 'object' ? c : { v: c };
        const ref = colName(ci) + (ri + 1), si = o.s ? NAMES.indexOf(o.s) + 1 : 0;
        const st = si > 0 ? ` s="${si}"` : '';
        if (o.v == null || o.v === '') return `<c r="${ref}"${st}/>`;
        if (typeof o.v === 'number' && isFinite(o.v)) return `<c r="${ref}"${st}><v>${o.v}</v></c>`;
        return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${esc(o.v)}</t></is></c>`;
      }).join('');
      const h = sh.heights && sh.heights[ri + 1];
      return `<row r="${ri + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cells}</row>`;
    }).join('');
    const cols = (sh.cols || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
    const merges = (sh.merges || []).length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    const pane = sh.freeze ? `<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${parseInt(sh.freeze.replace(/[A-Z]/g, ''), 10) - 1}" topLeftCell="${sh.freeze}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : '<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${pane}<sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rows}</sheetData>${merges}
<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
<pageSetup paperSize="9" orientation="${sh.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="${sh.fitHeight || 0}"/></worksheet>`;
  }

  function write(sh, filename) {
    const name = esc(String(sh.name || 'Sheet1').slice(0, 31).replace(/[\\/?*[\]:]/g, '-'));
    const files = {
      '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
      '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets>
<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">${sh.printTitles ? `'${name}'!${sh.printTitles}` : ''}</definedName></definedNames></workbook>`.replace(/<definedNames><definedName[^>]*><\/definedName><\/definedNames>/, ''),
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      'xl/styles.xml': stylesXml(),
      'xl/worksheets/sheet1.xml': sheetXml(sh)
    };
    const CFB = XLSX.CFB, cfb = CFB.utils.cfb_new();
    const enc = new TextEncoder();
    for (const [p, txt] of Object.entries(files)) CFB.utils.cfb_add(cfb, p, enc.encode(txt));
    CFB.utils.cfb_del(cfb, '\u0001Sh33tJ5');
    const data = CFB.write(cfb, { fileType: 'zip', type: 'array', compression: true });
    const blob = new Blob([new Uint8Array(data)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    if (filename === false) return blob;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return blob;
  }
  return { write, colName };
})();
