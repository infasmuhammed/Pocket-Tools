// Made-up videos and sound files. Everything a cleaner must remove contains
// "Secret", 2026 or a position; the "picture" and "sound" are plain numbers.
export const latin = (text) => Buffer.from(text, 'latin1');
export const u32 = (...values) => { const b = Buffer.alloc(values.length * 4); values.forEach((v, i) => b.writeUInt32BE(v >>> 0, i * 4)); return b; };
const u16 = (...values) => { const b = Buffer.alloc(values.length * 2); values.forEach((v, i) => b.writeUInt16BE(v, i * 2)); return b; };
export const box = (type, ...parts) => { const body = Buffer.concat(parts.map((part) => (typeof part === 'string' ? Buffer.from(part) : part))); return Buffer.concat([u32(body.length + 8), latin(type), body]); };
const full = (type, ...parts) => box(type, u32(0), ...parts);
export const DATE = Math.round((Date.UTC(2026, 11, 1, 10) - Date.UTC(1904, 0, 1)) / 1000);
const MATRIX = u32(0, 0x10000, 0, -0x10000, 0, 0, 0, 0, 0x40000000); // turned 90 degrees
const XMP = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="SecretEditor"/></rdf:RDF></x:xmpmeta>';
const uuid = (id, ...parts) => box('uuid', Buffer.from(id, 'hex'), ...parts);
export const NOTE = 'x264 - core 164 - SecretSettings options: cabac=1 ref=3';
export const pattern = (length, seed) => Buffer.from({ length }, (_, i) => (i * 7 + seed) % 251 + 1);

const quicktime = (name, text) => { const b = Buffer.from(text); return box(name, u16(b.length, 0x15c7), b); };
const data = (kind, value) => box('data', u32(kind, 0), value);
const handler = (type, name) => full('hdlr', u32(0), latin(type), Buffer.alloc(12), name, Buffer.alloc(1));
const keyed = (values) => box('meta', handler('mdta', ''), full('keys', u32(values.length), ...values.map(([key]) => box('mdta', key))), box('ilst', ...values.map(([, value], i) => { const b = data(1, value); return Buffer.concat([u32(b.length + 8, i + 1), b]); })));
const items = (...list) => box('udta', full('meta', handler('mdir', ''), box('ilst', ...list)));

function track({ id, type, name, entry, chunks, sizes, same = 0, tref, extra = [], minf = [] }) {
  const count = same ? sizes.reduce((a, b) => a + b, 0) / same : sizes.length;
  const stbl = box('stbl', full('stsd', u32(1), entry), full('stts', u32(1, count, 100)), full('stsc', u32(1, 1, count / chunks.length, 1)), same ? full('stsz', u32(same, count)) : full('stsz', u32(0, count, ...sizes)), full('stco', u32(chunks.length, ...chunks)));
  return box('trak', box('tkhd', u32(7, DATE, DATE, id, 0, 300), Buffer.alloc(16), MATRIX, u32(320 << 16, 240 << 16)), ...(tref ? [box('tref', ...tref)] : []), box('mdia', box('mdhd', u32(0, DATE, DATE, 1000, 300), u16(0x55c4, 0)), handler(type, name), box('minf', box('dinf', full('dref', u32(1), box('url ', u32(1)))), ...minf, stbl)), ...extra);
}
const videoEntry = () => { const name = Buffer.alloc(32); name[0] = 13; name.write('SecretEncoder', 1); return box('avc1', Buffer.alloc(6), u16(1), Buffer.alloc(4), latin('SCRT'), Buffer.alloc(8), u16(320, 240), u32(0x480000, 0x480000, 0), u16(1), name, u16(24, 0xffff)); };
const soundEntry = (format = 'mp4a') => box(format, Buffer.alloc(6), u16(1), Buffer.alloc(8), u16(2, 16, 0, 0), u32(44100 << 16));

// brand 'qt  ' (MOV, as from a phone), 'isom' (MP4, as from a camera or app) or 'M4A '.
export function movie({ brand = 'qt  ', pcm = false, locked = false, tracks: withData = true, info, moovFirst = false } = {}) {
  const video = brand !== 'M4A ';
  const frames = [Buffer.concat([pattern(20, 1), latin(`${NOTE}\0`), pattern(40, 2)]), pattern(90, 3), pattern(70, 4)];
  const sound = [pattern(64, 5), pattern(64, 6), pattern(64, 7)];
  const motion = [latin('SecretMotion +48.8583'), latin('SecretMotion +48.8584'), latin('SecretMotion +48.8585')];
  // The pieces take turns, as in a real file, with leftovers between them.
  const parts = [];
  const at = { video: [], sound: [], motion: [] };
  const build = (start) => {
    parts.length = 0;
    Object.values(at).forEach((list) => { list.length = 0; });
    let offset = start;
    const put = (list, part) => { list?.push(offset); parts.push(part); offset += part.length; };
    for (let i = 0; i < 3; i += 1) {
      if (video) put(at.video, frames[i]);
      if (video && withData) put(at.motion, motion[i]);
      put(at.sound, sound[i]);
      if (!pcm) put(null, latin('SecretLeftover'));
    }
    const list = [];
    if (video) list.push(track({ id: 1, type: 'vide', name: 'SecretVideoHandler', entry: videoEntry(), chunks: at.video, sizes: frames.map((f) => f.length), extra: [uuid('ffcc8263f8554a938814587a02521fdd', '<?xml version="1.0"?><rdf:SphericalVideo xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:GSpherical="http://ns.google.com/videos/1.0/spherical/"><GSpherical:Spherical>true</GSpherical:Spherical><GSpherical:StitchingSoftware>SecretStitcher</GSpherical:StitchingSoftware></rdf:SphericalVideo>')], tref: withData ? [box('cdsc', u32(3))] : null }));
    list.push(track({ id: 2, type: 'soun', name: 'SecretSoundHandler', entry: locked ? box('drms', soundEntry().subarray(8)) : soundEntry(pcm ? 'sowt' : 'mp4a'), chunks: at.sound, sizes: sound.map((s) => s.length), same: pcm ? 1 : 0, extra: [box('udta', box('name', 'SecretTrackName'))] }));
    if (video && withData) list.push(track({ id: 3, type: 'meta', name: 'SecretMetaHandler', entry: box('mebx', Buffer.alloc(6), u16(1), box('keys', 'com.apple.quicktime.location.ISO6709')), chunks: at.motion, sizes: motion.map((m) => m.length), tref: [box('cdsc', u32(1))] }));
    return box('moov', box('mvhd', u32(0, DATE, DATE, 1000, 300, 0x10000), Buffer.alloc(72), u32(4)), ...list, ...(info || defaults(brand)));
  };
  const ftyp = box('ftyp', brand, u32(512), brand);
  const top = brand === 'isom' ? [uuid('be7acfcb97a942e89c71999491e3afac', XMP), uuid('d8fec3d61b0e483c92975828877ec481', Buffer.alloc(4), 'manifest\0', 'c2pa.actions http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia SecretClaim OpenAI Sora')] : [box('free', 'SecretNoteInFreeSpace')];
  const before = Buffer.concat([ftyp, ...top]);
  let moov = build(0);
  moov = build(before.length + 8 + (moovFirst ? moov.length : 0));
  const mdat = box('mdat', ...parts);
  return moovFirst ? Buffer.concat([before, moov, mdat]) : Buffer.concat([before, mdat, moov, box('Scrt', 'SecretBox')]);
}
function defaults(brand) {
  if (brand === 'qt  ') {
    return [keyed([['com.apple.quicktime.location.ISO6709', '+48.8584+002.2945+035/'], ['com.apple.quicktime.make', 'SecretMake'], ['com.apple.quicktime.model', 'SecretPhone'], ['com.apple.quicktime.creationdate', '2026-12-01T10:00:00+0100'], ['com.apple.quicktime.title', 'SecretTitle'], ['com.secretapp.user', 'SecretUser']]),
      box('udta', quicktime('\xa9ART', 'SecretArtist'), quicktime('\xa9cpy', 'SecretCopyright'), box('XMP_', XMP), box('CNTH', 'SecretCanon'), u32(0))];
  }
  const text = (name, value) => box(name, data(1, value));
  return [items(text('\xa9nam', 'SecretTitle'), text('\xa9ART', 'SecretArtist'), text('cprt', 'SecretCopyright'), text('\xa9too', 'SecretTool'), text('\xa9cmt', 'Made with Sora, SecretComment'), text('apID', 'secret@example.com'), box('trkn', data(0, u16(0, 3, 9, 0))), box('covr', data(13, latin('\xff\xd8\xff\xe0SecretCover'))), box('----', full('mean', 'com.apple.iTunes'), full('name', 'iTunSMPB'), data(1, ' 00000000 00000840 000001C0 0000000000069780'))),
    box('udta', full('loci', u16(0x15c7), 'SecretPlace\0', Buffer.from([0]), u32(Math.round(2.2945 * 65536), Math.round(48.8584 * 65536), 0), 'earth\0\0'), quicktime('\xa9xyz', '+48.8584+002.2945/'))];
}
// All bytes that belong to picture or sound, in order.
export function essence(file, { pcm = false, withData = true, video = true } = {}) {
  const b = Buffer.from(file);
  let at = 0;
  while (b.toString('latin1', at + 4, at + 8) !== 'mdat') at += b.readUInt32BE(at);
  at += 8;
  const out = [];
  for (const [frame] of [[20 + NOTE.length + 1 + 40], [90], [70]]) {
    if (video) { out.push(b.subarray(at, at + frame)); at += frame; }
    if (video && withData) at += 21;
    out.push(b.subarray(at, at + 64));
    at += 64 + (pcm ? 0 : 14);
  }
  return Buffer.concat(out);
}

// ---------- MP3 ----------

const synch = (n) => Buffer.from([(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
export const frames = (count, seed = 0) => Buffer.concat(Array.from({ length: count }, (_, i) => { const f = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x64]), pattern(413, seed + i)]); return f.map((v, at) => (at > 3 && v === 255 ? 254 : v)); }));
export function id3(version, list) {
  const body = Buffer.concat([...list.map(([id, value]) => {
    const text = Buffer.isBuffer(value) ? value : Buffer.from(`\x03${value}`);
    if (version === 2) return Buffer.concat([latin(id), Buffer.from([text.length >> 16, (text.length >> 8) & 255, text.length & 255]), text]);
    return Buffer.concat([latin(id), version === 4 ? synch(text.length) : u32(text.length), Buffer.alloc(2), text]);
  }), Buffer.alloc(30)]);
  return Buffer.concat([latin('ID3'), Buffer.from([version, 0, 0]), synch(body.length), body]);
}
export function song({ version = 3, tags = true } = {}) {
  const names = version === 2 ? ['TT2', 'TP1', 'TCR', 'COM', 'TXX', 'PIC'] : ['TIT2', 'TPE1', 'TCOP', 'COMM', 'TXXX', 'APIC'];
  const front = id3(version, [[names[0], 'SecretTitle'], [names[1], 'SecretArtist'], [names[2], 'SecretCopyright'], [names[3], latin('\0eng\0Made with Suno SecretComment')], [names[4], latin('\0location\0+48.8584+002.2945/')],
    [names[5], latin(`\0${version === 2 ? 'JPG' : 'image/jpeg\0'}\x03\0\xff\xd8\xff\xe0SecretCover`)],
    ...(version === 2 ? [] : [['PRIV', Buffer.concat([latin('XMP\0'), Buffer.from(XMP)])], ['GEOB', latin('\0application/x-c2pa-manifest-store\0\0\0c2pa digitalsourcetype/trainedAlgorithmicMedia SecretClaim')], ['POPM', latin('secret@example.com\0\xff')], ['USLT', latin('\0eng\0SecretLyrics')]])]);
  const last = Buffer.alloc(128); last.write('TAGSecretTitle'); last.write('SecretOldArtist', 33); last.write('2026', 93);
  const value = Buffer.from('SecretMember');
  const le = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((n, i) => b.writeUInt32LE(n >>> 0, i * 4)); return b; };
  const item = Buffer.concat([le(value.length, 0), latin('Artist\0'), value]);
  const ape = (flags) => Buffer.concat([latin('APETAGEX'), le(2000, item.length + 32, 1, flags), Buffer.alloc(8)]);
  const sound = [frames(4, 1), frames(4, 9)];
  return tags ? Buffer.concat([front, sound[0], latin('SecretJunk'), sound[1], ape(0xa0000000), item, ape(0x80000000), last]) : Buffer.concat(sound);
}
