// Pages for exact searches ("compress image to 50kb", "jpg to pdf"...).
// Each one opens a real tool with the right settings already chosen, through
// link settings (#/tool/<id>?name=value; see applyPresets in the Everyday router).
// scripts/build-search-pages.mjs turns this list into tools/<slug>/index.html.
//
// Rules, so these stay useful pages and never become copies of each other:
// - every page must change a real setting in the tool, or target a clearly
//   different input (JPG vs PNG), and say so in its own words;
// - every claim must match what the tool really does.

const COMPRESS_PARENT = { slug: 'image-compressor', name: 'Compress Image' };
const PDF_PARENT = { slug: 'photo-pdf', name: 'Image to PDF' };
const CONVERT_PARENT = { slug: 'format-converter', name: 'Image Converter' };
const PDF_IMAGE_PARENT = { slug: 'pdf-to-jpg', name: 'PDF to JPG' };
const COMPRESS_PDF_PARENT = { slug: 'compress-pdf', name: 'Compress PDF' };

const compressPage = (kb, useCase, tip) => ({
  slug: `compress-image-to-${kb}kb`,
  parent: COMPRESS_PARENT,
  group: 'compress',
  h1: `Compress Image to ${kb} KB`,
  title: `Compress Image to ${kb} KB | Free, Private, No Upload`,
  description: `Compress a photo to ${kb} KB or less in your browser. JPG output, quality adjusted automatically, nothing uploaded. Free, works offline on phone and computer.`,
  intro: `Reduce a photo to ${kb} KB or less without uploading it anywhere. ${useCase} The button below opens the compressor with the target already set to ${kb} KB and JPEG output.`,
  actions: [{ label: `Compress to ${kb} KB`, href: `/apps/everyday/#/tool/image-compressor?method=target&target=${kb}&format=jpeg` }],
  steps: [
    `Tap "Compress to ${kb} KB" to open the compressor with the target set.`,
    'Choose one or more photos (JPG, PNG, WebP; HEIC in Safari).',
    'Press Process images and check the new size shown for each photo.',
    'Download one photo, or all of them as a ZIP.',
  ],
  facts: [
    `The tool first lowers JPEG quality; only if that is not enough does it reduce the pixel size until the photo fits under ${kb} KB.`,
    tip,
    'Metadata such as camera details and location is removed by default, which also saves space.',
    'Up to 100 photos at once. Everything runs in your browser, so the photos never leave your device.',
  ],
  faqs: [
    [`Will my photo look worse at ${kb} KB?`, kb <= 20
      ? 'A little. At 20 KB the tool has to lower quality and usually the pixel size too, which is fine for small form photos and signatures but not for printing.'
      : `Usually not noticeably on a phone screen. The tool keeps the highest quality that still fits under ${kb} KB.`],
    ['Why JPEG?', 'JPEG makes photos much smaller than PNG at the same visible quality, and almost every form and website accepts it.'],
    [`What if it cannot reach ${kb} KB?`, 'That only happens with extremely large or detailed images. The tool tells you the smallest size it managed; crop the photo first, or set a smaller width in the Resize option.'],
  ],
});

export const SEARCH_PAGES = [
  compressPage(20, 'Many online application forms ask for a signature or photo under 20 KB.', 'For a signature, crop tightly around it first; less empty paper means more detail fits in 20 KB.'),
  compressPage(50, 'It is a common limit for passport-style photos on exam and government forms.', 'If your form also asks for exact pixel dimensions, set the width in the Resize option before compressing.'),
  compressPage(100, 'It suits profile pictures, ID uploads and forms with a 100 KB limit.', 'At 100 KB most phone photos keep their full width, so text and faces stay sharp.'),
  compressPage(200, 'It keeps photos sharp enough for documents and email attachments while cutting their size a lot.', 'Choose WebP instead of JPEG in the tool for even smaller files where WebP is accepted.'),
  {
    slug: 'photo-and-signature-for-online-forms',
    parent: COMPRESS_PARENT,
    group: 'compress',
    h1: 'Photo and Signature for Online Forms',
    title: 'Resize Photo and Signature for Online Forms | Under 50 KB and 20 KB',
    description: 'Make your photo and signature fit online application form limits, such as 20 to 50 KB, in your browser. For exam, job and government forms. No uploads.',
    intro: 'Exam, job and government application forms usually ask for a photo and a signature within strict size limits, often between 10 and 50 KB. Use the buttons below to prepare each one privately on your phone or computer.',
    actions: [
      { label: 'Photo under 50 KB', href: '/apps/everyday/#/tool/image-compressor?method=target&target=50&format=jpeg' },
      { label: 'Signature under 20 KB', href: '/apps/everyday/#/tool/image-compressor?method=target&target=20&format=jpeg' },
    ],
    steps: [
      'Read your form\'s notice for the exact limits: file type, size in KB and, if given, size in pixels.',
      'For the photo, tap "Photo under 50 KB" (change the target in the tool if your limit is different).',
      'For the signature, sign in black ink on white paper, photograph it, crop it tightly, then tap "Signature under 20 KB".',
      'If pixel dimensions are required, set the width in the Resize option before you press Process images.',
    ],
    facts: [
      'Limits differ between forms, so always follow the official notice for the form you are filling in.',
      'Need a clean signature first? The Transparent Signature Maker removes the paper background; download it on white, then compress it here.',
      'JPEG output is used because nearly every application portal accepts JPG.',
      'Your photo and signature are processed on your device, which matters for documents tied to your identity.',
    ],
    faqs: [
      ['What size should the photo and signature be?', 'It depends on the form. Many ask for a photo of about 20 to 50 KB and a signature of about 10 to 20 KB, but check the official notice and set the target in the tool to match.'],
      ['The portal says my image dimensions are wrong. What do I do?', 'Open the tool, set Resize to a custom width (and height if needed) from the notice, and process the image again with the same KB target.'],
      ['Can I do this on my phone?', 'Yes. Open this page in your phone browser, pick the photo from your gallery or camera, and download the result.'],
    ],
    related: ['signature-png'],
  },
  {
    slug: 'jpg-to-pdf',
    parent: PDF_PARENT,
    group: 'pdf',
    h1: 'JPG to PDF',
    title: 'JPG to PDF | Convert JPG Images to PDF Free, No Upload',
    description: 'Convert JPG to PDF in your browser. Combine one or many JPG photos into a single A4 PDF, set the order and margins, and download. Free, private, no uploads.',
    intro: 'Turn JPG photos into a PDF without uploading them. The button opens the converter with A4 portrait pages, which most offices, schools and portals expect; you can change the page size before you create the PDF.',
    actions: [{ label: 'Convert JPG to PDF', href: '/apps/everyday/#/tool/photo-pdf?page=a4p' }],
    steps: [
      'Tap "Convert JPG to PDF" and choose your JPG files.',
      'Drag the photos into the order you want, and rotate any that are sideways.',
      'Pick fit or fill, margins and PDF compression.',
      'Press Generate PDF and download the file.',
    ],
    facts: [
      'Up to 500 photos in one PDF, one photo per page.',
      'Page size: A4, Letter or Legal in portrait or landscape, a custom size, or each page matching its photo.',
      'Choose "Small File Size" compression when the PDF has to fit an upload or email limit.',
      'The PDF is built in your browser; your photos are never uploaded.',
    ],
    faqs: [
      ['How do I convert several JPGs into one PDF?', 'Select all the JPG files at once, arrange them, and press Generate PDF. They become the pages of one PDF in that order.'],
      ['Can I convert JPG to PDF on my phone?', 'Yes. It works in your phone browser, and offline too once you install Pocket Everyday.'],
      ['Will the PDF be blurry?', 'No. Maximum Quality keeps photos sharp. Balanced and Small File Size trade a little sharpness for a smaller file.'],
    ],
  },
  {
    slug: 'png-to-pdf',
    parent: PDF_PARENT,
    group: 'pdf',
    h1: 'PNG to PDF',
    title: 'PNG to PDF | Convert PNG Images and Screenshots to PDF Free',
    description: 'Convert PNG images and screenshots to PDF in your browser. Combine many PNGs into one PDF and choose a background for transparent areas. Free, no uploads.',
    intro: 'Turn PNG images, screenshots and scans into a PDF privately. Transparent parts of a PNG get a background colour you choose, white by default, so nothing turns black in the PDF.',
    actions: [{ label: 'Convert PNG to PDF', href: '/apps/everyday/#/tool/photo-pdf?page=a4p' }],
    steps: [
      'Tap "Convert PNG to PDF" and choose your PNG files.',
      'Arrange the pages and pick a background colour for transparent areas.',
      'Choose the page size, fit and margins.',
      'Press Generate PDF and download it.',
    ],
    facts: [
      'Great for screenshots, receipts and diagrams saved as PNG.',
      'Background options: white, black, grey or any custom colour for transparent areas.',
      'Mix PNG, JPG and WebP files in the same PDF.',
      'Nothing is uploaded; the PDF is created on your device.',
    ],
    faqs: [
      ['What happens to transparent areas?', 'They are filled with the background colour you pick, white by default.'],
      ['Can I put several screenshots in one PDF?', 'Yes. Select them all, put them in order and generate one PDF.'],
      ['Can I add page numbers?', 'Yes. Turn on page numbering and choose its position before generating.'],
    ],
  },
  {
    slug: 'png-to-jpg',
    parent: CONVERT_PARENT,
    group: 'convert',
    h1: 'PNG to JPG',
    title: 'PNG to JPG Converter | Free, Batch, No Upload',
    description: 'Convert PNG to JPG in your browser. Batch convert up to 100 images, choose a white or custom background for transparency, and download a ZIP. No uploads.',
    intro: 'Convert PNG images to JPG to make them smaller and accepted everywhere. The button opens the converter with JPEG output selected.',
    actions: [{ label: 'Convert PNG to JPG', href: '/apps/everyday/#/tool/format-converter?format=jpeg' }],
    steps: [
      'Tap "Convert PNG to JPG" and choose your PNG files.',
      'Pick the background colour for transparent areas: white, black or custom.',
      'Press Convert.',
      'Download each JPG, or all of them as a ZIP.',
    ],
    facts: [
      'JPG files of photos are usually much smaller than PNG.',
      'JPG cannot store transparency, so transparent areas are filled with the colour you choose.',
      'Up to 100 images at once.',
      'Conversion happens in your browser; nothing is uploaded.',
    ],
    faqs: [
      ['Why did my PNG background turn white?', 'JPG has no transparency, so transparent pixels need a colour. White is the default; choose black or a custom colour if you prefer.'],
      ['Should I use PNG or JPG?', 'Use JPG for photos and PNG for logos, screenshots with sharp text, or anything that needs transparency.'],
      ['Can I convert many PNGs at once?', 'Yes, up to 100 in one batch, downloaded together as a ZIP.'],
    ],
  },
  {
    slug: 'webp-to-jpg',
    parent: CONVERT_PARENT,
    group: 'convert',
    h1: 'WebP to JPG',
    title: 'WebP to JPG Converter | Free, Batch, No Upload',
    description: 'Convert WebP images to JPG in your browser so they open in any app. Batch convert and download as a ZIP. Free, private, no uploads.',
    intro: 'Saved an image from the web and it is a .webp file your app will not open? Convert it to JPG here. The button opens the converter with JPEG output selected.',
    actions: [{ label: 'Convert WebP to JPG', href: '/apps/everyday/#/tool/format-converter?format=jpeg' }],
    steps: [
      'Tap "Convert WebP to JPG" and choose your .webp files.',
      'Pick a background colour in case any image has transparency.',
      'Press Convert.',
      'Download the JPGs one by one or as a ZIP.',
    ],
    facts: [
      'WebP is common on websites but some older apps and upload forms do not accept it; JPG works everywhere.',
      'Images are saved at 92% JPEG quality: visually the same, much more compatible.',
      'Up to 100 images at once.',
      'Files are converted on your device and never uploaded.',
    ],
    faqs: [
      ['Why are images I save from websites WebP?', 'Many sites serve WebP because it is smaller. Converting to JPG makes the file easy to open, edit and upload elsewhere.'],
      ['Does converting lose quality?', 'Very little. The JPG is saved at 92% quality; use Compress Image afterwards if you need it smaller.'],
      ['Can I convert WebP to PNG instead?', 'Yes. Open the converter and choose PNG as the output format.'],
    ],
  },
  {
    slug: 'jpg-to-png',
    parent: CONVERT_PARENT,
    group: 'convert',
    h1: 'JPG to PNG',
    title: 'JPG to PNG Converter | Free, Batch, No Upload',
    description: 'Convert JPG to PNG in your browser. Batch convert up to 100 images and download them as a ZIP. Free, private, no uploads.',
    intro: 'Convert JPG images to PNG when an app, website or design tool asks for PNG. The button opens the converter with PNG output selected.',
    actions: [{ label: 'Convert JPG to PNG', href: '/apps/everyday/#/tool/format-converter?format=png' }],
    steps: [
      'Tap "Convert JPG to PNG" and choose your JPG files.',
      'Press Convert.',
      'Download each PNG, or all of them as a ZIP.',
    ],
    facts: [
      'PNG is lossless: converting will not add any further quality loss.',
      'PNG files of photos are larger than the JPG they came from; that is normal.',
      'Converting does not make the background transparent, because JPG never stored transparency.',
      'Up to 100 images at once, converted on your device.',
    ],
    faqs: [
      ['Will converting JPG to PNG improve quality?', 'No. It keeps the image exactly as it is now, without adding more compression, but it cannot restore detail the JPG already lost.'],
      ['Why is the PNG bigger?', 'PNG stores every pixel without lossy compression, so photos take more space than as JPG.'],
      ['Can I make the background transparent?', 'Not with this tool. Converting keeps the existing background.'],
    ],
  },
  {
    slug: 'pdf-to-png',
    parent: PDF_IMAGE_PARENT,
    group: 'pdf-image',
    h1: 'PDF to PNG',
    title: 'PDF to PNG | Convert PDF Pages to PNG Images Free',
    description: 'Convert PDF pages to sharp PNG images in your browser. Choose pages and resolution, download one PNG or a ZIP. Free, private, no uploads.',
    intro: 'Save PDF pages as PNG when you need crisp text, diagrams or line art, for slides, docs or editing. The button opens PDF to JPG with PNG output selected.',
    actions: [{ label: 'Convert PDF to PNG', href: '/apps/everyday/#/tool/pdf-to-image?format=png' }],
    steps: [
      'Tap "Convert PDF to PNG" and choose your PDF.',
      'Pick a resolution: 150 DPI for most uses, 300 DPI for print.',
      'Leave Pages empty for every page, or type a list like 1-3, 5.',
      'Press Convert to Images and save the PNG or ZIP.',
    ],
    facts: [
      'PNG is lossless, so text edges and thin lines stay perfectly sharp.',
      'PNG files are larger than JPG; switch to JPG in the tool for photos or smaller files.',
      'Several pages download together as a ZIP with numbered file names.',
      'Pages are drawn in your browser; the PDF is never uploaded.',
    ],
    faqs: [
      ['PNG or JPG: which is better for PDF pages?', 'PNG for text, charts and diagrams; JPG for scanned photos or when the file needs to be small.'],
      ['Are the PNGs transparent?', 'No. Pages are saved on a white background, the way they look in a PDF viewer.'],
      ['Can I convert only one page?', 'Yes. Type that page number in the Pages box to get a single PNG.'],
    ],
  },
  {
    slug: 'compress-pdf-without-losing-quality',
    parent: COMPRESS_PDF_PARENT,
    group: 'compress-pdf',
    h1: 'Compress PDF Without Losing Quality',
    title: 'Compress PDF Without Losing Quality | Free, No Upload',
    description: 'Reduce PDF size without losing quality: text, links and images stay exactly as they are. Runs in your browser with no uploads.',
    intro: 'Make a PDF smaller while keeping every page exactly as it is: text stays selectable, links keep working and images are not recompressed. The button opens Compress PDF with "Keep text" selected.',
    actions: [{ label: 'Compress without quality loss', href: '/apps/everyday/#/tool/compress-pdf?level=lossless' }],
    steps: [
      'Tap "Compress without quality loss" and choose your PDF.',
      'Press Compress PDF.',
      'Check how much smaller it got, and save the file.',
    ],
    facts: [
      'The PDF is rewritten more efficiently: streams are recompressed and unused objects removed. Content is unchanged.',
      'Savings depend on how the PDF was made; 10-20% is typical, and already-optimised files may not shrink at all.',
      'If the file does not get smaller, nothing is downloaded and the tool tells you.',
      'For scans and photo-heavy PDFs, Balanced compression in the same tool saves far more.',
    ],
    faqs: [
      ['Is it really lossless?', 'Yes. Only the way the file is stored changes. Every page looks the same and text stays searchable.'],
      ['Why did my PDF only shrink a little?', 'Lossless compression cannot shrink photos that are already compressed. To go further, choose Balanced or Strong, which turn pages into compressed images.'],
      ['Does it remove passwords or signatures?', 'Password-protected PDFs need unlocking first. Digital signatures are not kept valid after any change to a signed PDF.'],
    ],
  },
];
