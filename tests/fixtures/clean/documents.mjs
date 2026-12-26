// Builds made-up documents full of hidden details. Everything that must be gone
// after cleaning contains "Secret"; everything that must stay contains "Visible".
import fs from 'node:fs';
import zlib from 'node:zlib';

const latin1 = (text) => Buffer.from(text, 'latin1');
export const photo = () => fs.readFileSync(new URL('./photo.jpg', import.meta.url));

const XMP = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/" xmp:CreatorTool="SecretWriter 9" xmpMM:DocumentID="uuid:SecretDocument"><dc:creator><rdf:Seq><rdf:li>SecretAuthor</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

// `signed` adds a signature, `versions: false` leaves out the earlier version.
export function pdf({ signed = false, versions = true, extras = true } = {}) {
  const stream = (dict, data) => Buffer.concat([latin1(`<<${dict}/Length ${data.length}>>\nstream\n`), Buffer.from(data), latin1('\nendstream')]);
  const page = (contents, more) => `<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents ${contents} 0 R/Resources<</Font<</F1 7 0 R>>/XObject<</P1 8 0 R>>>>${more}>>`;
  const draw = (text) => latin1(`BT /F1 18 Tf 20 150 Td (${text}) Tj ET q 80 0 0 60 20 20 cm /P1 Do Q`);
  const objects = {
    1: `<</Type/Catalog/Pages 2 0 R/Metadata 9 0 R${extras ? '/Names<</EmbeddedFiles 13 0 R>>/OpenAction<</S/JavaScript/JS(app.alert\\(1\\))>>/OCProperties<</OCGs[16 0 R]/D<</OFF[16 0 R]>>>>' : ''}${signed ? '/AcroForm<</SigFlags 3/Fields[17 0 R]>>' : ''}>>`,
    2: '<</Type/Pages/Kids[3 0 R 4 0 R]/Count 2>>',
    3: page(5, `/PieceInfo<</SecretApp<</Private(SecretPrivate)>>>>/LastModified(D:20261201101010)/Thumb 12 0 R/Annots[${extras ? '10 0 R 11 0 R 15 0 R ' : ''}${signed ? '17 0 R' : ''}]`),
    4: page(6, ''),
    5: stream('', draw('Visible page 1 draft SecretOldText')),
    6: stream('', draw('Visible page 2')),
    7: '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
    8: stream('/Type/XObject/Subtype/Image/Width 120/Height 80/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode', photo()),
    9: stream('/Type/Metadata/Subtype/XML', latin1(XMP)),
    10: '<</Type/Annot/Subtype/Text/Rect[250 150 270 170]/Contents(Visible comment)/T(SecretReviewer)/M(D:20261202120000Z)/NM(SecretNote)/P 3 0 R>>',
    11: '<</Type/Annot/Subtype/Link/Rect[0 0 10 10]/M(D:20261202120000Z)/A<</S/URI/URI(file:///C:/Users/Visible/plan.docx)>>>>',
    12: stream('/Width 1/Height 1/ColorSpace/DeviceGray/BitsPerComponent 8', latin1('S')),
    13: '<</Names[(notes.txt)14 0 R]>>',
    14: '<</Type/Filespec/F(VisibleNotes.txt)/UF(VisibleNotes.txt)/EF<</F 18 0 R>>>>',
    15: '<</Type/Annot/Subtype/Link/Rect[0 0 10 10]/A<</S/URI/URI(https://example.com/Visible)>>>>',
    16: '<</Type/OCG/Name(Visible layer)>>',
    17: '<</Type/Annot/Subtype/Widget/FT/Sig/T(Visible signature)/Rect[0 0 0 0]/P 3 0 R/V<</Type/Sig/Filter/Adobe.PPKLite/ByteRange[0 1 2 3]/Contents<00>/Name(SecretSigner)/M(D:20261203120000Z)/Location(SecretTown)>>>>',
    18: stream('/Type/EmbeddedFile/Params<</ModDate(D:20261204120000Z)>>', latin1('Visible attachment text')),
    19: '<</Title(SecretTitle)/Author(SecretAuthor)/Creator(SecretWriter 9)/Producer(ChatGPT PDF export)/CreationDate(D:20261201100000Z)/SecretField(SecretValue)>>',
  };
  const parts = [latin1('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')];
  let size = parts[0].length;
  const write = (list, previous) => {
    const at = {};
    for (const [id, body] of Object.entries(list)) {
      at[id] = size;
      const data = Buffer.concat([latin1(`${id} 0 obj\n`), Buffer.isBuffer(body) ? body : latin1(body), latin1('\nendobj\n')]);
      parts.push(data);
      size += data.length;
    }
    const start = size;
    const rows = Object.keys(at).map((id) => `${id} 1\n${String(at[id]).padStart(10, '0')} 00000 n \n`).join('');
    const tail = latin1(`xref\n0 1\n0000000000 65535 f \n${rows}trailer\n<</Size 20/Root 1 0 R/Info 19 0 R/ID[<5ec7e75ec7e75ec7e75ec7e75ec7e75e><5ec7e75ec7e75ec7e75ec7e75ec7e75e>]${previous ? `/Prev ${previous}` : ''}>>\nstartxref\n${start}\n%%EOF\n`);
    parts.push(tail);
    size += tail.length;
    return start;
  };
  if (!versions) objects[5] = stream('', draw('Visible page 1'));
  const first = write(objects, 0);
  // Saved again: page 1 is changed, and the old text stays inside the file.
  if (versions) write({ 5: stream('', draw('Visible page 1')) }, first);
  return new Uint8Array(Buffer.concat(parts));
}

// ---------- Office files ----------

function zip(files) {
  const [out, central] = [[], []];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const data = Buffer.from(body);
    const packed = zlib.deflateRawSync(data);
    const title = Buffer.from(name);
    const head = Buffer.alloc(26);
    // A date from 2026 on every entry, as Office for the web writes.
    [[20, 2], [0, 2], [8, 2], [0x6000, 2], [0x5d81, 2], [zlib.crc32(data), 4], [packed.length, 4], [data.length, 4], [title.length, 2], [0, 2]].reduce((pos, [value, size]) => head.writeUIntLE(value, pos, size), 0);
    out.push(latin1('PK\x03\x04'), head, title, packed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    central.push(latin1('PK\x01\x02'), Buffer.from([20, 0]), head, tail, title);
    at += 30 + title.length + packed.length;
  }
  const size = central.reduce((total, part) => total + part.length, 0);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...out, ...central, end]));
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACK = 'http://schemas.openxmlformats.org/package/2006';
const MS = 'http://schemas.microsoft.com/office';
const rels = (list) => `${HEAD}<Relationships xmlns="${PACK}/relationships">${list.map(([id, type, target, outside]) => `<Relationship Id="${id}" Type="${type.includes(':') ? type : `${OFFICE}/${type}`}" Target="${target}"${outside ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
const types = (list) => `${HEAD}<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="bin" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.printerSettings"/><Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/><Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>${list.map(([name, type]) => `<Override PartName="/${name}" ContentType="${type.includes('/') ? type : `application/vnd.openxmlformats-officedocument.${type}+xml`}"/>`).join('')}</Types>`;
const PROPERTIES = {
  'docProps/core.xml': `${HEAD}<cp:coreProperties xmlns:cp="${PACK}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>SecretTitle &amp; more</dc:title><dc:creator>SecretAuthor</dc:creator><cp:lastModifiedBy>SecretEditor</cp:lastModifiedBy><cp:revision>7</cp:revision><dcterms:created xsi:type="dcterms:W3CDTF">2026-12-01T10:00:00Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-02T11:30:00Z</dcterms:modified></cp:coreProperties>`,
  'docProps/app.xml': `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Template>SecretTemplate.dotx</Template><TotalTime>95</TotalTime><Application>Microsoft Office</Application><Company>SecretCompany</Company><Manager>SecretManager</Manager><AppVersion>16.0000</AppVersion></Properties>`,
  'docProps/custom.xml': `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="SecretClient"><vt:lpwstr>SecretClientName</vt:lpwstr></property></Properties>`,
};
const ROOT_RELS = (main) => rels([['rId1', 'officeDocument', main], ['rId2', `${PACK}/relationships/metadata/core-properties`, 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml'], ['rId4', 'custom-properties', 'docProps/custom.xml'], ['rId5', `${PACK}/relationships/metadata/thumbnail`, 'docProps/thumbnail.jpeg']]);
const PROPERTY_TYPES = [['docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'], ['docProps/app.xml', 'extended-properties'], ['docProps/custom.xml', 'custom-properties']];
const SIGNATURE = { rel: ['rId9', `${PACK}/relationships/digital-signature/origin`, '_xmlsignatures/origin.sigs'], part: { '_xmlsignatures/origin.sigs': '' } };

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const DRAW = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const by = (id) => `w:id="${id}" w:author="SecretReviewer" w:date="2026-12-03T09:00:00Z"`;
const para = (inner, props = '') => `<w:p w:rsidR="00AA11BB" w:rsidRDefault="00CC22DD">${props}${inner}</w:p>`;
const run = (text, tag = 't') => `<w:r w:rsidRPr="00AA11BB"><w:${tag} xml:space="preserve">${text}</w:${tag}></w:r>`;

export function docx({ signed = false } = {}) {
  const picture = `<w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="1143000" cy="762000"/><wp:docPr id="1" name="Picture 1" descr="C:\\Users\\SecretUser\\Desktop\\photo.jpg"/><a:graphic ${DRAW}><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="C:\\Users\\SecretUser\\photo.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId3"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1143000" cy="762000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  const cell = (text, props = '') => `<w:tc><w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr>${para(run(text))}</w:tc>${props}`;
  const body = [
    para(`<w:commentRangeStart w:id="0"/>${run('Visible start')}<w:commentRangeEnd w:id="0"/><w:r><w:commentReference w:id="0"/></w:r>`),
    para(`${run('Visible kept ')}<w:ins ${by(11)}>${run('VisibleAdded ')}</w:ins><w:del ${by(12)}>${run('DeletedWords', 'delText')}</w:del>${run('Visible end')}`),
    para(run('VisibleJoin one '), `<w:pPr><w:rPr><w:del ${by(13)}/></w:rPr></w:pPr>`),
    para(run('VisibleJoin two')),
    para(`<w:moveFromRangeStart ${by(14)} w:name="move1"/><w:moveFrom ${by(15)}>${run('MovedAway')}</w:moveFrom><w:moveFromRangeEnd w:id="14"/>`),
    para(`<w:moveToRangeStart ${by(16)} w:name="move1"/><w:moveTo ${by(17)}>${run('VisibleMoved')}</w:moveTo><w:moveToRangeEnd w:id="16"/>`),
    para(`<w:r><w:rPr><w:b/><w:rPrChange ${by(18)}><w:rPr/></w:rPrChange></w:rPr><w:t>Visible bold</w:t></w:r>`),
    para('<w:r><w:rPr><w:vanish/></w:rPr><w:t>Visible hidden words</w:t></w:r>'),
    `<w:sdt><w:sdtPr><w:id w:val="5"/><w:dataBinding w:xpath="/SecretForm/name" w:storeItemID="{11111111-2222-3333-4444-555555555555}"/><w:text/></w:sdtPr><w:sdtContent>${para(run('Visible field'))}</w:sdtContent></w:sdt>`,
    `<w:tbl><w:tblPr><w:tblW w:w="4000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="2000"/></w:tblGrid><w:tr>${cell('Visible cell')}</w:tr><w:tr><w:trPr><w:del ${by(19)}/></w:trPr>${cell('DeletedRow')}</w:tr></w:tbl>`,
    para(picture),
    para(`<w:hyperlink r:id="rId8">${run('Visible link')}</w:hyperlink>`),
    '<w:sectPr w:rsidR="00AA11BB"><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
  return zip({
    '[Content_Types].xml': types([['word/document.xml', 'wordprocessingml.document.main'], ['word/settings.xml', 'wordprocessingml.settings'], ['word/comments.xml', 'wordprocessingml.comments'], ['word/people.xml', 'wordprocessingml.people'], ['customXml/itemProps1.xml', 'customXmlProperties'], ...PROPERTY_TYPES]),
    '_rels/.rels': ROOT_RELS('word/document.xml').replace('</Relationships>', signed ? `${rels([SIGNATURE.rel]).match(/<Relationship .*\/>/)[0]}</Relationships>` : '</Relationships>'),
    ...(signed ? SIGNATURE.part : {}),
    ...PROPERTIES,
    'docProps/thumbnail.jpeg': photo(),
    'word/document.xml': `${HEAD}<w:document ${W}><w:body>${body}</w:body></w:document>`,
    'word/_rels/document.xml.rels': rels([['rId1', 'settings', 'settings.xml'], ['rId2', 'comments', 'comments.xml'], ['rId3', 'image', 'media/image1.jpeg'], ['rId4', `${MS}/2011/relationships/people`, 'people.xml'], ['rId5', 'customXml', '../customXml/item1.xml'], ['rId8', 'hyperlink', 'file:///C:/Users/Visible/plan.docx', true]]),
    'word/settings.xml': `${HEAD}<w:settings ${W}><w:attachedTemplate r:id="rId1"/><w:trackRevisions/><w:defaultTabStop w:val="720"/><w:docVars><w:docVar w:name="SecretVariable" w:val="SecretVarValue"/></w:docVars><w:rsids><w:rsidRoot w:val="00AA11BB"/><w:rsid w:val="00AA11BB"/><w:rsid w:val="00CC22DD"/></w:rsids></w:settings>`,
    'word/_rels/settings.xml.rels': rels([['rId1', 'attachedTemplate', 'file:///C:/Users/SecretUser/SecretTemplate.dotm', true]]),
    'word/comments.xml': `${HEAD}<w:comments ${W}><w:comment ${by(0)} w:initials="SecretInitials">${para(run('Visible comment'))}</w:comment></w:comments>`,
    'word/people.xml': `${HEAD}<w15:people xmlns:w15="${MS}/word/2012/wordml"><w15:person w15:author="SecretReviewer"><w15:presenceInfo w15:providerId="AD" w15:userId="S::secret@example.com::SecretId"/></w15:person></w15:people>`,
    'word/media/image1.jpeg': photo(),
    'customXml/item1.xml': '<SecretForm xmlns="urn:secret"><name>SecretFormName</name></SecretForm>',
    'customXml/_rels/item1.xml.rels': rels([['rId1', 'customXmlProps', 'itemProps1.xml']]),
    'customXml/itemProps1.xml': `${HEAD}<ds:datastoreItem ds:itemID="{11111111-2222-3333-4444-555555555555}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs/></ds:datastoreItem>`,
    'word/SecretLeftover.xml': '<leftover>SecretLeftoverText</leftover>',
  });
}

const S = `xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${OFFICE}"`;
export function xlsx() {
  const sheet = (text, more = '') => `${HEAD}<worksheet ${S}><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>${text}</t></is></c></row></sheetData>${more}</worksheet>`;
  return zip({
    '[Content_Types].xml': types([['xl/workbook.xml', 'spreadsheetml.sheet.main'], ['xl/worksheets/sheet1.xml', 'spreadsheetml.worksheet'], ['xl/worksheets/sheet2.xml', 'spreadsheetml.worksheet'], ['xl/comments1.xml', 'spreadsheetml.comments'], ['xl/threadedComments/threadedComment1.xml', 'application/vnd.ms-excel.threadedcomments+xml'], ['xl/persons/person.xml', 'application/vnd.ms-excel.person+xml'], ...PROPERTY_TYPES]),
    '_rels/.rels': ROOT_RELS('xl/workbook.xml'),
    ...PROPERTIES,
    'docProps/thumbnail.jpeg': photo(),
    'xl/workbook.xml': `${HEAD}<workbook ${S} xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="x15 xr" xmlns:x15="${MS}/spreadsheetml/2010/11/main" xmlns:xr="${MS}/spreadsheetml/2014/revision"><fileSharing readOnlyRecommended="1" userName="SecretSharer"/><workbookPr/><mc:AlternateContent><mc:Choice Requires="x15"><x15ac:absPath url="C:\\Users\\SecretUser\\Documents\\" xmlns:x15ac="${MS}/spreadsheetml/2010/11/ac"/></mc:Choice></mc:AlternateContent><xr:revisionPtr revIDLastSave="0" documentId="13_ncr:1_{SECRETDOC}"/><sheets><sheet name="Visible sheet" sheetId="1" r:id="rId1"/><sheet name="Visible hidden sheet" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': rels([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'worksheet', '/xl/worksheets/sheet2.xml'], ['rId3', `${MS}/2017/10/relationships/person`, 'persons/person.xml']]),
    'xl/worksheets/sheet1.xml': sheet('Visible value', '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup orientation="portrait" r:id="rId1"/><legacyDrawing r:id="rId2"/>'),
    'xl/worksheets/_rels/sheet1.xml.rels': rels([['rId1', 'printerSettings', '../printerSettings/printerSettings1.bin'], ['rId2', 'vmlDrawing', '../drawings/vmlDrawing1.vml'], ['rId3', 'comments', '../comments1.xml'], ['rId4', `${MS}/2017/10/relationships/threadedComment`, '../threadedComments/threadedComment1.xml']]),
    'xl/worksheets/sheet2.xml': sheet('Visible hidden value'),
    'xl/printerSettings/printerSettings1.bin': 'SecretPrinter',
    'xl/drawings/vmlDrawing1.vml': '<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"/><v:shape id="_x0000_s1025" type="#_x0000_t202" style="visibility:hidden"><x:ClientData ObjectType="Note"><x:Row>0</x:Row><x:Column>0</x:Column></x:ClientData></v:shape></xml>',
    'xl/comments1.xml': `${HEAD}<comments ${S}><authors><author>SecretReviewer</author><author>tc={7D9C0000-0000-4000-8000-000000000001}</author></authors><commentList><comment ref="A1" authorId="0"><text><r><rPr><b/><sz val="9"/></rPr><t>SecretReviewer:</t></r><r><t>Visible note</t></r></text></comment><comment ref="B1" authorId="1"><text><t>Visible threaded</t></text></comment></commentList></comments>`,
    'xl/threadedComments/threadedComment1.xml': `${HEAD}<ThreadedComments xmlns="${MS}/spreadsheetml/2018/threadedcomments"><threadedComment ref="B1" dT="2026-12-04T08:00:00.00" personId="{AAAA0000-0000-4000-8000-000000000001}" id="{7D9C0000-0000-4000-8000-000000000001}"><text>Visible threaded</text></threadedComment></ThreadedComments>`,
    'xl/persons/person.xml': `${HEAD}<personList xmlns="${MS}/spreadsheetml/2018/threadedcomments"><person displayName="SecretPerson" id="{AAAA0000-0000-4000-8000-000000000001}" userId="S::secret@example.com::SecretId" providerId="AD"/></personList>`,
  });
}

const P = `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="${OFFICE}" ${DRAW}`;
export function pptx() {
  const TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
  const box = (id, text) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="500000" y="500000"/><a:ext cx="6000000" cy="800000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:p>${text}</a:p></p:txBody></p:sp>`;
  const words = (text) => `<a:r><a:rPr lang="en-GB"/><a:t>${text}</a:t></a:r>`;
  const picture = '<p:pic><p:nvPicPr><p:cNvPr id="9" name="Picture 9" descr="/Users/SecretUser/Pictures/photo.jpg"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="500000" y="2000000"/><a:ext cx="1143000" cy="762000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
  const slide = (tree, more = '') => `${HEAD}<p:sld ${P}${more}><p:cSld><p:spTree>${TREE}${tree}</p:spTree></p:cSld></p:sld>`;
  const colours = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'].map((name, i) => `<a:${name}><a:srgbClr val="${i % 2 ? 'FFFFFF' : '000000'}"/></a:${name}>`).join('');
  const font = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
  const three = (inner) => inner.repeat(3);
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const MAP = 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"';
  return zip({
    '[Content_Types].xml': types([['ppt/presentation.xml', 'presentationml.presentation.main'], ['ppt/slides/slide1.xml', 'presentationml.slide'], ['ppt/slides/slide2.xml', 'presentationml.slide'], ['ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout'], ['ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster'], ['ppt/theme/theme1.xml', 'theme'], ['ppt/notesSlides/notesSlide1.xml', 'presentationml.notesSlide'], ['ppt/comments/comment1.xml', 'presentationml.comments'], ['ppt/commentAuthors.xml', 'presentationml.commentAuthors'], ['ppt/revisionInfo.xml', 'application/vnd.ms-powerpoint.revisioninfo+xml'], ...PROPERTY_TYPES]),
    '_rels/.rels': ROOT_RELS('ppt/presentation.xml'),
    ...PROPERTIES,
    'docProps/thumbnail.jpeg': photo(),
    'ppt/presentation.xml': `${HEAD}<p:presentation ${P}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId3"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'slide', 'slides/slide1.xml'], ['rId3', 'slide', 'slides/slide2.xml'], ['rId4', 'commentAuthors', 'commentAuthors.xml'], ['rId5', `${MS}/2015/10/relationships/revisionInfo`, 'revisionInfo.xml']]),
    'ppt/slides/slide1.xml': slide(box(2, words('Visible slide one')) + picture),
    'ppt/slides/_rels/slide1.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'image', '../media/image1.jpeg'], ['rId3', 'notesSlide', '../notesSlides/notesSlide1.xml'], ['rId4', 'comments', '../comments/comment1.xml'], ['rId5', 'package', '../embeddings/sheet1.xlsx']]),
    'ppt/slides/slide2.xml': slide(box(2, words('Visible hidden slide')), ' show="0"'),
    'ppt/slides/_rels/slide2.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]),
    'ppt/slideLayouts/slideLayout1.xml': `${HEAD}<p:sldLayout ${P} type="blank"><p:cSld name="Blank"><p:spTree>${TREE}</p:spTree></p:cSld></p:sldLayout>`,
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]),
    'ppt/slideMasters/slideMaster1.xml': `${HEAD}<p:sldMaster ${P}><p:cSld><p:spTree>${TREE}</p:spTree></p:cSld><p:clrMap ${MAP}/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]),
    'ppt/theme/theme1.xml': `${HEAD}<a:theme ${DRAW} name="Plain"><a:themeElements><a:clrScheme name="Plain">${colours}</a:clrScheme><a:fontScheme name="Plain"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="Plain"><a:fillStyleLst>${three(fill)}</a:fillStyleLst><a:lnStyleLst>${three(`<a:ln w="9525">${fill}</a:ln>`)}</a:lnStyleLst><a:effectStyleLst>${three('<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst><a:bgFillStyleLst>${three(fill)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`,
    'ppt/notesSlides/notesSlide1.xml': `${HEAD}<p:notes ${P}><p:cSld><p:spTree>${TREE}${box(2, words('Visible speaker note'))}</p:spTree></p:cSld></p:notes>`,
    'ppt/notesSlides/_rels/notesSlide1.xml.rels': rels([['rId1', 'slide', '../slides/slide1.xml']]),
    'ppt/comments/comment1.xml': `${HEAD}<p:cmLst ${P}><p:cm authorId="0" dt="2026-12-05T10:00:00.000" idx="1"><p:pos x="10" y="10"/><p:text>Visible slide comment</p:text></p:cm></p:cmLst>`,
    'ppt/commentAuthors.xml': `${HEAD}<p:cmAuthorLst ${P}><p:cmAuthor id="0" name="SecretReviewer" initials="SecretSR" lastIdx="1" clrIdx="0"/></p:cmAuthorLst>`,
    'ppt/revisionInfo.xml': `${HEAD}<p1510:revInfo xmlns:p1510="${MS}/powerpoint/2015/10/main"><p1510:client id="{SECRETCLIENT}" v="4" dt="2026-12-05T10:00:00.000"/></p1510:revInfo>`,
    'ppt/media/image1.jpeg': photo(),
    'ppt/embeddings/sheet1.xlsx': xlsx(),
  });
}
