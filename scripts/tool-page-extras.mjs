// Tool-specific facts and FAQs for the public tool pages (tools/<slug>/index.html).
// Every claim here is taken from the tool's own code: limits, formats and options.
// Keep it that way: if a tool changes, update its entry and run `npm run stamp`.
//
// facts: short "Good to know" points shown on the page.
// faqs:  [question, answer] pairs added to the page FAQ and its FAQPage data.

const HEIC = 'HEIC and HEIF photos open in browsers that can decode them, such as Safari; elsewhere, convert them to JPG first.';
const PDF_LOCAL = 'PDF work runs in your browser with pdf-lib and pdf.js, so documents never leave your device.';

export const EXTRAS = {
  // ---------- Pocket Everyday: photos ----------
  'image-compressor': {
    facts: [
      'Compress up to 100 images at once, up to 500 MB per batch, and download them one by one or as a ZIP.',
      'Pick a compression level (Light, Balanced, Strong, Smallest) or type a target size in KB.',
      'Convert while compressing: keep the original format or save as JPEG, PNG, WebP or AVIF.',
      'Resize to 1920, 1280 or 800 px wide, a custom width or height, or a percentage.',
      HEIC,
    ],
    faqs: [
      ['How do I compress an image to a specific size, like 100 KB?', 'Choose the "Target file size" method and type the size in KB. The tool lowers quality first and, if that is not enough, reduces the pixel size until the image fits. It tells you if it cannot get that small.'],
      ['Can I compress HEIC photos from an iPhone?', 'Yes, in Safari, which can decode HEIC. Choose JPEG or WebP as the output to get smaller files that open everywhere.'],
    ],
  },
  'format-converter': {
    facts: [
      'Convert up to 100 images in one go between JPEG, PNG, WebP and AVIF.',
      'Transparent images converted to JPEG get a white, black or custom background colour.',
      'Download each file or the whole batch as a ZIP.',
      'Formats your browser cannot encode are marked unavailable, so you never get a mislabelled file.',
      HEIC,
    ],
    faqs: [
      ['Can I convert PNG to JPG without a black background?', 'Yes. JPEG has no transparency, so choose the background colour for transparent areas: white, black or any custom colour.'],
      ['Can I convert WebP or AVIF back to JPG or PNG?', 'Yes. Drop in WebP or AVIF images and choose JPEG or PNG as the output format.'],
    ],
  },
  'bulk-renamer': {
    facts: [
      'Rename up to 500 photos at once and download them as a ZIP.',
      'Build names from a prefix, a counter with your own start number, step and zero padding, and a suffix.',
      'Find and replace text in existing file names.',
      'File extensions are kept, and the preview shows every new name before you download.',
    ],
    faqs: [
      ['Can I remove words from file names?', 'Yes. Put the word in Find and leave Replace with empty.'],
      ['Can I number photos like trip-001, trip-002?', 'Yes. Set the prefix to "trip-", the start number to 1 and the padding to 3 digits.'],
    ],
  },
  'social-resizer': {
    facts: [
      'Presets for Instagram, Facebook, YouTube, LinkedIn, Pinterest, TikTok and WhatsApp, or type your own width and height.',
      'Choose how empty space is filled when the image shape does not match the preset.',
      'Save as JPEG, PNG or WebP with adjustable quality.',
      HEIC,
    ],
    faqs: [
      ['What size should an Instagram post be?', 'Pick an Instagram preset and the tool sets the right pixel size for you. Custom width and height work for any other platform.'],
      ['Will my photo be stretched?', 'No. Fit keeps the whole image and fills the spare space with the background colour you choose. Fill crops the edges instead. Neither mode stretches the photo.'],
      ['What size is a YouTube thumbnail or a WhatsApp Status?', 'A YouTube thumbnail is 1280 x 720 pixels, and a WhatsApp Status, Instagram Story or TikTok video cover is 1080 x 1920. Pick the preset and the tool sets the size for you.'],
      ['Can I resize one photo for several platforms at once?', 'Yes. Turn on Export multiple platform sizes, tick the presets you need and download them all in one ZIP file.'],
    ],
  },
  'ratio-cropper': {
    facts: [
      'Crop to common ratios like 1:1, 4:5, 16:9 and 9:16, or set a custom ratio.',
      'Rotate by 90, 180 or 270 degrees and flip horizontally or vertically, with undo and redo.',
      'Export at the original crop resolution or exact pixel dimensions, as JPEG, PNG or WebP.',
      'Save several crops in a session and download them together as a ZIP.',
    ],
    faqs: [
      ['How do I crop a photo to exactly 1080 × 1350?', 'Choose the 4:5 ratio, place the crop, then set the export resolution to exact dimensions and type 1080 by 1350.'],
      ['Can I crop several versions of the same photo?', 'Yes. Save each crop to the session, then export them all as one ZIP.'],
    ],
  },
  'photo-pdf': {
    facts: [
      'Turn up to 500 photos into one PDF, in the order you choose.',
      'Page size: match each image, A4, Letter, Legal or a custom size, in portrait or landscape.',
      'Fit, fill or stretch images, add margins, page numbers and a background colour.',
      'Choose maximum quality, balanced or small file size, and set the PDF title, author and subject.',
      HEIC,
    ],
    faqs: [
      ['How do I convert photos to a PDF on my phone?', 'Open the tool in your phone browser, pick the photos, choose a page size and tap Generate PDF. It works offline once the app is installed.'],
      ['Can I make the PDF smaller to email it?', 'Yes. Set PDF compression to "Small File Size" before generating.'],
    ],
  },
  'color-picker': {
    facts: [
      'Click anywhere on a photo to read its colour in HEX, RGB and HSL.',
      'Extract a palette of the 3 to 16 most common colours.',
      'Export saved colours as JSON, CSV, plain text or CSS variables.',
      'Check the contrast of two picked colours for readable text.',
    ],
    faqs: [
      ['How do I find the HEX code of a colour in an image?', 'Open the image and click the colour. The HEX, RGB and HSL values appear right away and can be copied.'],
      ['Can I get a colour palette from a photo?', 'Yes. Pick a palette size from 3 to 16 colours and choose Extract Palette.'],
    ],
  },
  'watermark': {
    facts: [
      'Add a text watermark to up to 100 images at once.',
      'Two independent text layers, with font, weight, size, opacity, letter spacing, colour and rotation.',
      'Place it at any of 9 positions or drag it into place, and save your settings as presets.',
      'Quick templates for copyright, social handle, website, Confidential and Draft.',
    ],
    faqs: [
      ['Can I watermark many photos at the same time?', 'Yes. Add up to 100 images; the same watermark is applied to all of them and you can export them as a ZIP.'],
      ['Can I add my website or social handle?', 'Yes. Use the Website or Social Handle templates, or type any text you like.'],
    ],
  },
  'black-and-white': {
    facts: [
      'Convert colour photos to black and white with brightness, contrast, threshold and sharpness controls.',
      'Compare before and after with a slider or side by side.',
      'Download as PNG or JPEG at full resolution.',
      HEIC,
    ],
    faqs: [
      ['Does it reduce the photo resolution?', 'No. The preview is scaled for speed, but the download is made at the original size (up to 36 megapixels).'],
      ['Can I make a pure black and white image for printing or scanning?', 'Yes. Use the threshold control to turn grey tones into solid black or white.'],
    ],
  },
  'id-mask': {
    facts: [
      'Hide parts of an ID card, document or screenshot with a black box, white box, blur or pixelation.',
      'Draw as many areas as you need, with undo and redo.',
      'Download the masked image as PNG or JPEG.',
      'Masking is burned into the new image; the original file on your device is not changed.',
    ],
    faqs: [
      ['Is blur safe for hiding an ID number?', 'For numbers and text, a solid black or white box is the safest choice. Blur and pixelation look softer but may leave large text partly readable.'],
      ['Is my ID uploaded anywhere?', 'No. The image is edited inside your browser and never sent to a server.'],
      ['How do I mask a document before sharing it?', 'Open a photo or scan of the document, drag a box over each detail you want hidden, check the before and after preview and download the masked copy. The masking is drawn into the new image itself, not added as a layer.'],
      ['How do I mask a PAN, Aadhaar or other national ID number?', 'Open a photo or scan of the card, draw a black box over the digits you want to hide (for example all but the last four), and download the masked copy. The same works for any ID card, passport or licence.'],
    ],
  },
  'receipt-enhancer': {
    facts: [
      'Clean up up to 20 receipt or document photos at once.',
      'Adjust brightness and contrast, reduce shadows and noise, and use the suggested crop.',
      'Download as PNG, JPEG or a single PDF.',
      'Compare the result with the original using a split slider or side by side.',
    ],
    faqs: [
      ['Can I enhance several receipts at once?', 'Yes. Add up to 20 photos, adjust each one and download them, or save them all as one PDF.'],
      ['How do I remove shadows from a photo of a document?', 'Raise the shadow reduction slider. It evens out the lighting so the paper looks white and the text stays dark.'],
      ['Can it fix a blurry receipt?', 'It cannot add detail the camera did not capture, but raising contrast and noise reduction often makes slightly blurry or faded text readable again. If a photo is badly blurred, retake it in good light and enhance that one.'],
    ],
  },
  'signature-png': {
    facts: [
      'Draw a signature or upload a photo of one written on paper.',
      'Remove the paper background and adjust darkness, thickness and crop padding.',
      'Download as a transparent PNG or on a white background.',
      'Undo and redo while drawing.',
    ],
    faqs: [
      ['Can I put the signature into a PDF?', 'Download the transparent PNG and place it with your PDF editor or e-sign app. The background stays invisible over the page.'],
      ['Can I draw my signature instead of uploading one?', 'Yes. Draw it with your mouse, trackpad or finger, then download it as a PNG.'],
    ],
  },

  // ---------- Pocket Everyday: PDF ----------
  'pdf-merge': {
    facts: [
      'Combine up to 100 PDFs, up to 200 MB each, into one file.',
      'Drag files to set their order, and preview page thumbnails before merging.',
      'Pick which pages to keep and name the output file.',
      PDF_LOCAL,
    ],
    faqs: [
      ['Can I merge password-protected PDFs?', 'Remove the password first with the Remove PDF Password tool, then merge the unlocked file.'],
      ['How many PDFs can I merge at once?', 'Up to 100 PDFs, each up to 200 MB. Very large merges depend on your device\'s memory.'],
    ],
  },
  'pdf-split': {
    facts: [
      'Extract pages from PDFs of up to 1,000 pages and 200 MB.',
      'Click page thumbnails or type a range like 1-3, 5, 8-10.',
      'Select all, invert the selection and rotate pages before saving.',
      PDF_LOCAL,
    ],
    faqs: [
      ['Does it make a separate file for each page?', 'No. The pages you select are saved together as one new PDF. Run it again to save another part.'],
      ['Does splitting reduce quality?', 'No. Pages are copied as they are, so text and images stay the same.'],
    ],
  },
  'password-protect-pdf': {
    facts: [
      'Encrypts the PDF with AES-256, the strongest standard PDF encryption.',
      'Generate a strong password, show it and copy it before you protect the file.',
      'Works on PDFs up to 200 MB, using the open-source qpdf engine compiled to run in the browser.',
      'Neither the password nor the file leaves your device.',
    ],
    faqs: [
      ['How strong is the encryption?', 'The tool uses 256-bit AES, supported by all modern PDF readers. The protection is only as strong as the password, so use a long one.'],
      ['Will the protected PDF open on any device?', 'Yes, in any modern PDF reader, including Adobe Acrobat, Preview on Mac, browsers and phone PDF apps. Very old readers may not support AES-256.'],
      ['How do I encrypt a PDF for free?', 'Open the tool, choose the PDF, type or generate a password and select Protect PDF. You download an AES-256 encrypted copy; the original file on your device is not changed.'],
    ],
  },
  'pdf-page-numberer': {
    facts: [
      'Add page numbers at the bottom centre, bottom right, bottom left or top centre.',
      'Formats: 1, 01, 001, "Page 1" or "Page 1 of 25".',
      'Choose the start number, the first page to number, font size and colour.',
      PDF_LOCAL,
    ],
    faqs: [
      ['Can I skip numbering the cover page?', 'Yes. Set the first page to number to 2 and choose the start number you want.'],
      ['Can I show "Page 1 of 10"?', 'Yes. Pick the "Page 1 of 25" format and the total is filled in for you.'],
    ],
  },
  'rotate-pdf': {
    facts: [
      'Rotate every page or only selected pages by 90° left, 90° right or 180°.',
      'Works with PDFs up to 1,000 pages and 200 MB, with thumbnails to check each page.',
      'Reset selected pages if you change your mind.',
      PDF_LOCAL,
    ],
    faqs: [
      ['Why does my scanned PDF open sideways?', 'Scanners and phones sometimes save pages with the wrong orientation. Rotate those pages and download the PDF to fix it for good.'],
      ['Is the rotation saved permanently?', 'Yes. The downloaded PDF opens with the new orientation in any PDF reader.'],
    ],
  },
  'unprotect-pdf': {
    facts: [
      'Removes the password from a PDF you can already open, so it no longer asks for it.',
      'You must enter the current password: the tool does not crack or guess passwords.',
      'Works on PDFs up to 200 MB, using the open-source qpdf engine in the browser.',
      'The password and the file stay on your device.',
    ],
    faqs: [
      ['Will the unlocked PDF look the same?', 'Yes. Only the encryption is removed; pages, text and images are unchanged.'],
      ['Why remove a password from a PDF?', 'It makes your own files easier to merge, print, archive or open on other devices without typing the password each time.'],
      ['How do I remove a password from a PDF?', 'Choose the protected PDF, type its current password and select Unlock PDF. The new copy opens without asking for a password, and the original file stays as it was.'],
    ],
  },

  'compress-pdf': {
    facts: [
      'Keep text optimises the PDF structure with the open-source qpdf engine; content is unchanged. Typical savings are 10-20%.',
      'Balanced (150 DPI) and Strong (100 DPI) redraw each page as a JPEG, often cutting scans by more than half.',
      'If the result would not be smaller, nothing is downloaded and the tool tells you, so you never get a bigger file.',
      'Works on PDFs up to 200 MB; Balanced and Strong handle up to 500 pages.',
      PDF_LOCAL,
    ],
    faqs: [
      ['How do I compress a PDF for email?', 'Choose Balanced and press Compress PDF. Most scanned documents drop well under common 10-25 MB email limits; use Strong if it is still too big.'],
      ['Will the text still be selectable?', 'With Keep text, yes. Balanced and Strong turn pages into images, so text can no longer be selected or searched.'],
    ],
  },
  'pdf-to-jpg': {
    facts: [
      'Save pages as JPG (smaller) or PNG (sharpest text and line art).',
      'Resolution: 72 DPI for screens, 150 DPI standard, or 300 DPI for print.',
      'Pick all pages or a list such as 1-3, 5; up to 500 pages at a time.',
      'One page downloads as a single image; several pages download together as a ZIP.',
      PDF_LOCAL,
    ],
    faqs: [
      ['What resolution should I choose?', '150 DPI suits sharing and most documents. Choose 300 DPI if you will print the image or zoom in on small text.'],
      ['Does it work with password-protected PDFs?', 'Remove the password first with the Remove PDF Password tool, then convert the unlocked copy.'],
    ],
  },

  // ---------- Pocket Everyday: text ----------
  'word-counter': {
    facts: [
      'Counts words, characters (with and without spaces), sentences and paragraphs as you type.',
      'Shows reading time and progress towards a word goal.',
      'Keyword finder shows how often a word or phrase appears.',
      'Copy the text or a summary of the statistics.',
    ],
    faqs: [
      ['How long does it take to read 1,000 words?', 'About 5 minutes at an average 200 words per minute. Paste your text and the tool shows the reading time for it.'],
      ['Is my text saved?', 'Your text stays in this browser so it is still there next time. It is never sent anywhere, and Clear removes it.'],
    ],
  },
  'case-converter': {
    facts: [
      'Convert text to UPPERCASE, lowercase, Title Case or Sentence case.',
      'Also converts to camelCase, PascalCase, snake_case, kebab-case and CONSTANT_CASE.',
      'Clean Formatting removes extra spaces and blank lines.',
      'Copy the result with one click.',
    ],
    faqs: [
      ['How do I fix text typed with Caps Lock on?', 'Paste it in and choose Sentence case or lowercase.'],
      ['What is Title Case?', 'Title Case capitalises the first letter of each main word, as in headlines and titles.'],
    ],
  },

  // ---------- Pocket Everyday: money ----------
  'bill-splitter': {
    facts: [
      'Split a bill equally, by percentage, by shares or by exact amounts.',
      'Adds tax, service charge and tip before splitting.',
      'Works in your choice of currency.',
      'Copy or share a summary that shows what each person owes.',
    ],
    faqs: [
      ['How do I split a bill when people ordered different things?', 'Use Exact Amount Split and type what each person pays. The tool checks that the amounts add up to the bill total.'],
      ['Can I share the result in WhatsApp?', 'Yes. Copy Summary or Share Summary gives you a ready-to-send message.'],
      ['How do I split a bill with tax and tip?', 'Enter the bill amount, then the tax, service charge and tip. The splitter adds them to the total before dividing, so every share already includes its part.'],
      ['How do I split a bill between friends who ate different amounts?', 'Use Share-Based Split (for example 2 shares for someone who had double) or Percentage Split for an agreed ratio. For itemised orders, use Exact Amount Split.'],
      ['Do the shares add up to the exact bill?', 'Yes. Equal, share and percentage splits work in cents and hand out any leftover cent, so the shares add up to the total exactly. Exact Amount Split shows the remaining balance until the amounts match the bill.'],
    ],
  },
  'invoice-generator': {
    facts: [
      'Make an invoice, a quotation or a receipt from one form; each has its own numbering (INV-0001, QT-0001, RCT-0001).',
      'Choose any currency your browser knows, from US dollars to yen; amounts use that currency\'s own decimal places.',
      'Give a customer a special price on any item: the bill shows the normal rate crossed out, their price, and how much they saved.',
      'Your logo, business details and notes are saved in this browser, so the next bill takes seconds.',
      'Download an A4 PDF or an image, or share the PDF straight to apps like WhatsApp or email on your phone.',
      'Long bills continue onto extra pages with the table header repeated and page numbers added.',
    ],
    faqs: [
      ['What is the difference between an invoice, a quotation and a receipt?', 'A quotation tells the customer the price before they buy and can show a "valid until" date. An invoice asks for payment after a sale and can show a due date. A receipt confirms the customer has already paid and is marked "Paid in full".'],
      ['Can I add my shop logo?', 'Yes. Add a PNG or JPG logo once. It is resized and saved in this browser with your business details, so it appears on every bill you make on this device.'],
      ['Which currencies can I use?', 'Any currency your browser supports, listed by code and name, with popular ones first. Amounts are rounded the way that currency is: two decimals for dollars, none for yen, three for dinars.'],
      ['Can I add tax and a discount?', 'Yes. Add a discount as a percent or a fixed amount, then one tax rate with your own name for it, such as VAT or Sales tax. Tax is worked out after the discount.'],
      ['Can I give one customer a lower price and show the saving?', 'Yes. Type their price in the Special price box next to the normal rate. The bill adds a "Your price" column, crosses out the normal rate, lists the special price savings in the totals and says how much the customer saved on the bill.'],
      ['Is this an official tax invoice?', 'It makes a clean, professional bill with your tax or registration number if you add one. It does not file anything with a tax authority or create government e-invoices, so check your local rules if you need those.'],
      ['How do I send the invoice to my customer?', 'On a phone, tap Share PDF and pick WhatsApp, email or any app that accepts files. On a computer, download the PDF and attach it.'],
    ],
  },
  'trip-expense-tracker': {
    facts: [
      'Track group trip expenses by member, payer and category (travel, food, fuel, stay and more).',
      'Works out each person\'s balance and who should pay whom to settle up.',
      'Copy a short WhatsApp summary or a detailed report.',
      'Your trip is saved in this browser; copy the detailed report to keep a record.',
    ],
    faqs: [
      ['How does it settle up?', 'It totals what each person paid and what their share was, then lists simple payments that even everyone out.'],
      ['Do my friends need to sign up?', 'No. There are no accounts. One person tracks the trip and shares the summary.'],
    ],
  },
  'discount-calculator': {
    facts: [
      'Shows the final price after a percentage discount, a coupon and cashback.',
      'Adds tax on top if you need it.',
      'Shows how much you save in total.',
      'Works in your choice of currency.',
    ],
    faqs: [
      ['How do I calculate 20% off a price?', 'Enter the original price and 20 as the discount; the final price and your saving appear immediately.'],
      ['Can I combine a discount with a coupon?', 'Yes. The coupon is applied after the percentage discount, and cashback after that.'],
    ],
  },
  'emi-calculator': {
    facts: [
      'Calculates the monthly EMI, total interest and total payment for a loan.',
      'Enter the tenure in years or months.',
      'See how an extra yearly payment shortens the loan and cuts interest.',
      'Works for home, car, personal and education loans in your choice of currency.',
    ],
    faqs: [
      ['How is EMI calculated?', 'It uses the standard reducing-balance formula: the loan amount, the monthly interest rate and the number of months.'],
      ['Does prepaying help?', 'Yes. Add an extra annual payment to see how much interest you save and how much sooner the loan ends.'],
    ],
  },
  'percentage-change': {
    facts: [
      'Find the percentage increase or decrease between two values.',
      'Work out a final value after a percentage change.',
      'Compare two values to see how far apart they are in percent.',
      'Results update as you type.',
    ],
    faqs: [
      ['How do I calculate percentage increase?', 'Enter the original and new values. The tool divides the change by the original value and shows it as a percentage.'],
      ['What is 15% more than 200?', 'Use the final value mode: enter 200, 15 and Increase to get 230.'],
    ],
  },
  'grocery-calculator': {
    facts: [
      'Build a shopping list with quantity, unit, price and category, and see the total against your budget.',
      'Start from templates such as weekly or monthly groceries or household essentials.',
      'Tick items off while you shop.',
      'Copy the list or download it as TXT or CSV.',
    ],
    faqs: [
      ['Does it warn me when I go over budget?', 'Yes. Set a shopping budget and the total shows how much is left or how far over you are.'],
      ['Is my list saved?', 'Yes, in this browser, so it is still there next time you open the tool.'],
      ['How do I calculate the total cost of my grocery list?', 'Add each item with its quantity, unit and price. The calculator multiplies them, converts grams and millilitres using the price per kg or litre, and shows a running total and what is left of your budget.'],
    ],
  },

  // ---------- Pocket Everyday: time and everyday ----------
  'unit-converter': {
    facts: [
      'Converts length, weight, temperature, area, volume, speed and time.',
      'Also data storage, energy, pressure and fuel economy.',
      'Swap the two units with one tap.',
      'Works offline once the app is installed.',
    ],
    faqs: [
      ['Can it convert km/l to mpg?', 'Yes. Fuel economy covers km/l, L/100 km and miles per gallon.'],
      ['Does it convert Celsius to Fahrenheit?', 'Yes. Temperature covers Celsius, Fahrenheit and Kelvin.'],
    ],
  },
  'pomodoro': {
    facts: [
      'Presets of 25/5, 45/15, 50/10 and 90/20 minutes, or set your own focus and break lengths.',
      'Automatic long breaks after several focus sessions.',
      'Fullscreen mode for a distraction-free timer.',
      'Keeps time correctly even when the tab is in the background.',
    ],
    faqs: [
      ['What is the Pomodoro technique?', 'You work in focused blocks (classically 25 minutes) with short breaks between them and a longer break after a few rounds.'],
      ['Does the timer keep running if I switch tabs?', 'Yes. The timer counts down to a fixed end time, so it stays correct even when the tab is in the background.'],
    ],
  },
  'days-between': {
    facts: [
      'Count the days between two dates.',
      'Age calculator: exact age in years, months and days.',
      'Countdown to any future date.',
      'Works offline once the app is installed.',
    ],
    faqs: [
      ['How many days are there between two dates?', 'Pick a start date and an end date; the result shows the total number of days and the gap in years, months and days.'],
      ['Can it calculate my exact age?', 'Yes. Switch to Age Calculator and enter your date of birth.'],
    ],
  },
  'timezone': {
    facts: [
      'Compare the time in two or three timezones side by side.',
      'Pick a meeting date and time and see it in each place.',
      'Set working hours to find times that suit everyone.',
      'Daylight saving changes are handled by your browser\'s timezone data.',
    ],
    faqs: [
      ['How do I find a good meeting time across timezones?', 'Choose the timezones and working hours; the tool shows the hours that fall inside everyone\'s working day.'],
      ['Does it handle daylight saving time?', 'Yes. Times are calculated for the meeting date you pick, so seasonal clock changes are included.'],
    ],
  },
  'team-generator': {
    facts: [
      'Split up to 100 people into 2 to 10 teams, or into teams of a set size.',
      'Keep certain people together or apart.',
      'Travel mode for rooms, cars, tents and cooking teams.',
      'Paste a list of names and copy the result.',
    ],
    faqs: [
      ['How do I make random teams from a list of names?', 'Paste the names, choose the number of teams or the team size, and press Generate Teams.'],
      ['Can I keep two people in the same team?', 'Yes. Open Advanced lock rules to keep chosen players together or to keep them apart.'],
    ],
  },
  'password-generator': {
    facts: [
      'Random passwords up to 128 characters, using your browser\'s secure random generator.',
      'Passphrase mode with 4 to 7 words from the EFF word list.',
      'Simple, Strong and Maximum presets, or choose letters, numbers and symbols yourself.',
      'Passwords are made on your device and never sent or stored.',
    ],
    faqs: [
      ['Are the passwords truly random?', 'Yes. They use the Web Crypto random generator built into your browser, the same source used for encryption keys.'],
      ['Is a passphrase better than a password?', 'A passphrase of 5 or more random words is strong and much easier to type and remember.'],
    ],
  },
  'qr-generator': {
    facts: [
      'Make QR codes for websites, text, email, phone, SMS, Wi-Fi, contact cards, locations and events.',
      'Choose size, margin and error correction level.',
      'Download as PNG or SVG for print.',
      'Codes are static: they work forever and do not pass through any tracking link.',
    ],
    faqs: [
      ['Do these QR codes expire?', 'No. The content is stored inside the code itself, so it keeps working as long as the content is valid.'],
      ['How do I make a Wi-Fi QR code?', 'Choose Wi-Fi, enter the network name, password and security type, then download the code. Phones can join by scanning it.'],
    ],
  },
  'random-decision': {
    facts: [
      'Spin a wheel, pick at random, play best of three, shuffle a list or eliminate options one by one.',
      'Add as many options as you like, one per line, or start from presets like food, movie night and weekend plans.',
      'Pick more than one winner at a time.',
      'Your options are remembered in this browser.',
    ],
    faqs: [
      ['Can it pick more than one option?', 'Yes. Set the pick count and it chooses that many different options.'],
      ['Is every option equally likely?', 'Yes. Each option has the same chance on every spin.'],
      ['How does a random choice generator work?', 'It gives every option the same chance and picks one at random using your browser\'s random number generator. Spin again for a new result, or use Elimination to remove options one at a time until one is left.'],
      ['Can it choose between two options, or answer yes or no?', 'Yes. Type the two options on separate lines and press Pick Random. For a yes or no answer, type Yes and No.'],
      ['Can I use it to pick who goes first or who pays?', 'Yes. Type the names, or load the Who Pays? preset, then pick. Shuffle List puts everyone in a random order for turns.'],
    ],
  },

  // ---------- Pocket Dev ----------
  'json-formatter': {
    facts: [
      'Format JSON with clear indentation or minify it to one line.',
      'Sort object keys to compare two JSON files more easily.',
      'Invalid JSON shows an error instead of wrong output.',
      'Runs locally, so API keys or customer data in your JSON stay private.',
    ],
    faqs: [
      ['How do I validate JSON?', 'Paste it and choose Format. Valid JSON is formatted; invalid JSON shows an error describing the problem.'],
      ['Can I sort JSON keys alphabetically?', 'Yes. Sort keys orders the keys of every object, including nested ones.'],
    ],
  },
  'css-minifier': {
    facts: [
      'Minify CSS by removing comments, spaces and line breaks.',
      'Format minified CSS back into readable rules.',
      'Warns about problems such as unbalanced braces.',
      'Copy the result with one click.',
    ],
    faqs: [
      ['Does minifying change how my CSS works?', 'No. Only whitespace and comments are removed; selectors and values stay the same.'],
      ['Can I un-minify CSS?', 'Yes. Format CSS turns compact CSS back into readable, indented rules.'],
    ],
  },
  'csv-json-converter': {
    facts: [
      'Convert CSV to JSON and JSON arrays to CSV.',
      'Comma, semicolon and tab delimiters.',
      'Pretty or compact JSON output.',
      'Shows a clear message when rows or fields do not line up.',
    ],
    faqs: [
      ['Does the first CSV row become the JSON keys?', 'Yes. The header row is used for the keys of each JSON object.'],
      ['Can it read Excel CSV with semicolons?', 'Yes. Choose semicolon as the delimiter.'],
    ],
  },
  'html-formatter': {
    facts: [
      'Pretty print HTML with consistent indentation, or minify it.',
      'Warns about unclosed or mismatched tags.',
      'Understands tags that can be left open, such as <li> and <p>.',
      'Your markup is never run or uploaded.',
    ],
    faqs: [
      ['Will formatting change how my page looks?', 'Indentation only changes whitespace between tags. Check spacing-sensitive content such as <pre> blocks after minifying.'],
      ['Can it find unclosed tags?', 'Yes. A warning names the tag that was not closed or closed in the wrong order.'],
    ],
  },
  'markdown-preview': {
    facts: [
      'Live preview of Markdown as you type.',
      'Headings, bulleted, numbered and task lists, quotes, code blocks, links and emphasis.',
      'The preview is sanitised, so scripts in pasted Markdown cannot run.',
      'Copy the generated HTML.',
    ],
    faqs: [
      ['Is it safe to paste Markdown from elsewhere?', 'Yes. The preview HTML is sanitised before it is shown, so scripts and unsafe attributes are removed.'],
      ['Does it support task lists?', 'Yes. Lines starting with - [ ] or - [x] are shown as unchecked and checked boxes.'],
    ],
  },
  'xml-formatter': {
    facts: [
      'Format XML with indentation or minify it.',
      'Shows a parse error when the XML is not well formed.',
      'Handy for sitemaps, RSS feeds, SVG, Android layouts and API responses.',
      'Runs in your browser with no upload.',
    ],
    faqs: [
      ['How do I check if XML is valid?', 'Paste it and choose Format XML. If it is not well formed, the error shows where the problem is.'],
      ['Can I format an SVG file?', 'Yes. SVG is XML, so paste the SVG code and format it.'],
    ],
  },
  'jsonl-validator': {
    facts: [
      'Checks every line of a JSON Lines (JSONL) file and points to the lines that fail.',
      'Optionally checks the shape: prompt and completion, or a messages array for chat data.',
      'Load a chat sample to see the expected format.',
      'Runs locally, so training data stays private.',
    ],
    faqs: [
      ['What is JSONL?', 'JSON Lines stores one JSON object per line. It is common for logs and AI fine-tuning datasets.'],
      ['What does an error on one line mean?', 'That line is not valid JSON, or it is missing the fields for the shape you chose. Each line is checked on its own, so fix the lines listed and run it again.'],
    ],
  },
  'regex-tester': {
    facts: [
      'Test JavaScript regular expressions against your text with live match highlighting.',
      'Supports flags such as g, i, m, s, u and y.',
      'Patterns run in a background worker that is stopped if a pattern takes too long, so the page never freezes.',
      'Shows each match and its capture groups.',
    ],
    faqs: [
      ['Which regex flavour does it use?', 'JavaScript (ECMAScript) regular expressions, as used in browsers and Node.js.'],
      ['What happens with a very slow pattern?', 'The test runs in a worker and is stopped if it runs too long, so you can fix the pattern without reloading.'],
    ],
  },
  'base64-encoder-decoder': {
    facts: [
      'Encode and decode Base64 text, with full Unicode support.',
      'Standard or URL-safe Base64.',
      'Encode files up to 25 MB to Base64.',
      'Move the output back to the input to chain steps.',
    ],
    faqs: [
      ['Is Base64 a form of encryption?', 'No. Base64 is an encoding that anyone can decode, so never use it to hide passwords or secrets.'],
      ['Can I convert an image to Base64?', 'Yes. Choose a file (up to 25 MB) and encode it.'],
    ],
  },
  'url-encoder-decoder': {
    facts: [
      'Encode or decode a URL component, such as a query value.',
      'Encode a full URL while keeping its structure.',
      'Parse a URL into protocol, host, path and query parameters.',
      'Copy the result with one click.',
    ],
    faqs: [
      ['What is the difference between encoding a component and a full URL?', 'Component encoding escapes characters like / ? & =, for use inside a query value. Full URL encoding keeps those characters so the URL still works.'],
      ['Why does a space become %20?', 'URLs cannot contain spaces or some special characters, so encoding replaces them with % codes. %20 is a space.'],
    ],
  },
  'jwt-decoder': {
    facts: [
      'Decodes the header and payload of a JSON Web Token.',
      'Shows expiry and issued-at times as readable dates.',
      'The signature is shown but not verified: checking it needs the secret or public key.',
      'Tokens are decoded in your browser and never sent anywhere.',
    ],
    faqs: [
      ['Is it safe to paste a JWT here?', 'Decoding happens locally and the token is not sent anywhere. Still treat live tokens like passwords and avoid sharing them.'],
      ['What do exp and iat mean in a JWT?', 'exp is when the token expires and iat is when it was issued, both as Unix timestamps. The decoder shows them as readable dates and marks expired tokens.'],
    ],
  },
  'hash-generator': {
    facts: [
      'Generate SHA-1, SHA-256, SHA-384 and SHA-512 hashes of text or files.',
      'Hash files up to 200 MB to check downloads against a published checksum.',
      'Uses the Web Crypto API built into your browser.',
      'MD5 is not included because it is no longer safe for integrity checks.',
    ],
    faqs: [
      ['How do I check a file\'s SHA-256 checksum?', 'Choose the file, then compare the SHA-256 result with the checksum published by the download site.'],
      ['Can I hash a password with this?', 'You can, but plain SHA hashes are not suitable for storing passwords. Use a password hashing algorithm such as bcrypt or Argon2 on your server.'],
    ],
  },
  'timestamp-converter': {
    facts: [
      'Convert Unix timestamps in seconds or milliseconds to readable dates, and back.',
      'Auto-detects seconds vs milliseconds, or set it yourself.',
      'Shows UTC, your local time and ISO 8601.',
      'One click for the current time.',
    ],
    faqs: [
      ['How do I tell seconds from milliseconds?', 'Current timestamps in seconds have 10 digits; in milliseconds they have 13. Auto detect handles this for you.'],
      ['Can I convert a date to a Unix timestamp?', 'Yes. Type a date or ISO string and the tool shows the timestamp in seconds and milliseconds.'],
    ],
  },
  'uuid-generator': {
    facts: [
      'Generate up to 200 UUID v4 values, short IDs or random hex strings at once.',
      'Uses your browser\'s secure random generator.',
      'Optional prefix, such as user_ or order_.',
      'Output one per line, as a JSON array or as CSV.',
    ],
    faqs: [
      ['Are these UUIDs unique?', 'UUID v4 values are 122 random bits, so the chance of a duplicate is negligible for practical use.'],
      ['Can I get UUIDs as a JSON array?', 'Yes. Choose JSON array as the output format.'],
    ],
  },
  'lorem-ipsum-generator': {
    facts: [
      'Generate up to 20 paragraphs of placeholder text.',
      'Word banks: classic lorem ipsum, product UI copy or developer docs.',
      'Output as plain paragraphs, HTML paragraphs or a bullet list.',
      'Copy it straight into your design or code.',
    ],
    faqs: [
      ['Can I get placeholder text in English instead of Latin?', 'Yes. The Product UI and Developer docs word banks produce readable English placeholder text.'],
      ['What is lorem ipsum?', 'Scrambled Latin text that designers use as a placeholder, so a layout can be judged without readable words drawing attention.'],
    ],
  },
  'dummy-json-generator': {
    facts: [
      'Generate up to 200 fake records: users, products, events, tasks or mobile devices.',
      'IDs as numbers or UUIDs.',
      'Output as pretty JSON, compact JSON or JSON Lines.',
      'All data is made up, so it is safe for demos and tests.',
    ],
    faqs: [
      ['Can I use the data for testing an API?', 'Yes. Generate records in the shape you need and paste them into your mock server, tests or fixtures.'],
      ['Is any of the data real?', 'No. Names, emails and values are generated randomly and do not belong to real people.'],
      ['What is dummy JSON?', 'Dummy JSON is made-up data in JSON format, such as fake users or products, used to build and test apps before real data exists. This generator creates up to 200 records in the shape you pick.'],
    ],
  },
  'semver-compare': {
    facts: [
      'Compare two semantic versions and see which is newer.',
      'Handles pre-release tags such as 1.0.0-beta.2.',
      'Ignores build metadata, as the SemVer spec requires.',
      'Accepts a leading v and short forms, such as v2 or 1.4.',
    ],
    faqs: [
      ['Is 1.0.0-beta newer than 1.0.0?', 'No. Pre-release versions come before the normal release, so 1.0.0 is newer.'],
      ['Does build metadata affect the comparison?', 'No. Under the SemVer rules, 1.0.0+build.5 and 1.0.0 are the same version.'],
    ],
  },
  'developer-case-converter': {
    facts: [
      'Convert names between camelCase, PascalCase, snake_case, kebab-case and CONSTANT_CASE.',
      'Splits words correctly from spaces, dashes, underscores or existing camelCase.',
      'Also gives Title Case, Sentence case and dot.case, all shown at once and copied in one go.',
      'Useful for variable, file, CSS class and environment variable names.',
    ],
    faqs: [
      ['How do I convert camelCase to snake_case?', 'Paste the name and the snake_case version appears, along with every other format.'],
      ['Does it handle acronyms like userID?', 'Yes. Word boundaries are detected from capital letters as well as separators.'],
    ],
  },
  'token-estimator': {
    facts: [
      'Estimate tokens, words and characters for a prompt or document.',
      'Profiles for general English, code-heavy text and dense symbols.',
      'Shows how much of an 8k, 32k, 128k or 1M context window the text uses.',
      'This is an estimate; exact counts depend on each model\'s tokenizer.',
    ],
    faqs: [
      ['How many tokens is 1,000 words?', 'Roughly 1,300 tokens for typical English prose, more for code or text with many symbols. Paste your text to get an estimate for it.'],
      ['What does the context window figure show?', 'How much of the chosen context window (8k, 32k, 128k or 1M tokens) your text would use, so you can see whether it fits with room for a reply.'],
    ],
  },
  'mobile-density-converter': {
    facts: [
      'Convert dp or pt values to pixels for every Android density, from mdpi to xxxhdpi.',
      'iOS @1x, @2x and @3x sizes side by side.',
      'Custom density and rounding: nearest, up, down or decimal.',
      'Also converts to CSS pixels for a given viewport width.',
    ],
    faqs: [
      ['How many pixels is 16dp?', 'It depends on the screen density: 16 px at mdpi, 32 px at xhdpi and 64 px at xxxhdpi. The tool lists every density.'],
      ['Are dp and pt the same?', 'They play the same role: Android dp and iOS pt are both density-independent units equal to one pixel at the base density.'],
    ],
  },
  'flutter-color-helper': {
    facts: [
      'Convert a HEX colour to Flutter Color(0xAARRGGBB) with alpha.',
      'Also gives Jetpack Compose, SwiftUI, UIColor and Android colors.xml code.',
      'Pick a colour or paste a HEX value.',
      'Copy each snippet with one click.',
    ],
    faqs: [
      ['How do I use a HEX colour in Flutter?', 'Flutter needs ARGB, so #1E88E5 becomes Color(0xFF1E88E5). The tool adds the alpha for you.'],
      ['How do I add transparency?', 'Lower the alpha value and the first two hex digits of the Flutter code change to match.'],
    ],
  },
  'app-icon-sizes': {
    facts: [
      'Lists the icon sizes needed for PWA, iOS and Android apps.',
      'Shows the master artwork size to design at.',
      'Copy the list for your build scripts or design handoff.',
      'Filter by platform or show all platforms at once.',
    ],
    faqs: [
      ['What icon sizes does a PWA need?', 'At least 192 × 192 and 512 × 512 PNG icons in the web manifest, plus a 180 × 180 Apple touch icon. The tool lists the full set.'],
      ['What size should I design my app icon at?', 'Design one square master at 1024 × 1024 and export the smaller sizes from it.'],
    ],
  },
  'color-converter': {
    facts: [
      'Convert colours between HEX, RGB and HSL instantly.',
      'Includes opacity, so you get RGBA, HSLA and 8-digit HEX.',
      'Pick a colour visually or paste a value in any supported format.',
      'Copy each format with one click.',
    ],
    faqs: [
      ['What is 8-digit HEX?', 'It is HEX with two extra digits for opacity, written #RRGGBBAA. For example, #3366FF80 is the same blue at about 50% opacity.'],
      ['Can I convert colours with transparency?', 'Yes. Set the opacity and the tool shows RGBA, HSLA and 8-digit HEX.'],
    ],
  },
  'contrast-checker': {
    facts: [
      'Checks text and background colours against WCAG AA and AAA.',
      'Shows the WCAG ratio and an APCA score, for normal or large text.',
      'Fix buttons suggest the nearest text or background colour that passes.',
      'Handles transparent colours over a base canvas colour.',
    ],
    faqs: [
      ['What contrast ratio do I need?', 'WCAG AA asks for 4.5:1 for normal text and 3:1 for large text. AAA asks for 7:1 and 4.5:1.'],
      ['What counts as large text?', 'Text at 24 px or larger, or bold text at about 18.5 px or larger.'],
    ],
  },
  'gradient-generator': {
    facts: [
      'Make linear, radial and conic CSS gradients.',
      'Set the angle, position, shape and colour stops.',
      'Preview in 16:9, 1:1 and 9:16 and start from presets.',
      'Copy the CSS background code.',
    ],
    faqs: [
      ['How do I make a CSS gradient?', 'Pick a type and colours, adjust the angle or position, then copy the generated background CSS.'],
      ['What is a conic gradient?', 'Colours sweep around a centre point, like a colour wheel or pie chart.'],
    ],
  },
  'palette-generator': {
    facts: [
      'Generate a 50 to 950 shade scale from one seed colour.',
      'Harmony palettes: analogous, triadic, monochrome, complementary and split complementary.',
      'Fine-tune saturation and contrast spread.',
      'Copy as CSS variables or Tailwind config.',
    ],
    faqs: [
      ['How do I make a Tailwind colour scale from one colour?', 'Enter the colour as the seed, choose Shade scale and copy the Tailwind output.'],
      ['Can I export the palette as CSS variables?', 'Yes. Copy CSS vars gives you ready-to-paste custom properties.'],
    ],
  },
  'image-color-extractor': {
    facts: [
      'Extract a colour palette from PNG, JPEG, WebP or SVG images up to 50 MB.',
      'Sort by frequency, hue or lightness, and ignore the dominant background.',
      'Show colours as HEX, RGB, HSL, OKLCH or Display P3.',
      'Export as Tailwind v4, SVG, swatches PNG, moodboard or JSON.',
    ],
    faqs: [
      ['How do I get the main colours from a logo?', 'Drop in the logo, turn on "Ignore dominant background" and extract. The palette shows the brand colours.'],
      ['Can I export colours for Tailwind?', 'Yes. Choose Tailwind v4 as the export format.'],
    ],
  },

  // ---------- Pocket QA ----------
  'bug-report-builder': {
    facts: [
      'Copies as Markdown, Jira markup or plain text, or downloads as a file.',
      'Adds browser, operating system, screen size, window size, language and time zone. You can turn this off.',
      'Your draft is saved only in this browser, so a refresh does not lose it.',
      'Shows which key parts are still missing.',
    ],
    faqs: [
      ['What should a bug report include?', 'A short title, the exact steps, what you expected, what happened, how often it happens, and the device and version you used.'],
      ['Can it attach screenshots?', 'No. It writes the text. Add screenshots in your bug tracker after pasting the report.'],
    ],
  },
  'test-case-writer': {
    facts: [
      'Up to 300 test cases, numbered with your own ID prefix.',
      'Exports to CSV, Markdown or Gherkin.',
      'Duplicate a case to make a small change quickly.',
      'Cases are saved only in this browser. Clearing site data removes them, so export a copy.',
    ],
    faqs: [
      ['What is the difference between a test case and a test scenario?', 'A scenario is what you want to check, such as signing in. A test case is one exact way to check it, with steps and an expected result.'],
      ['Does it make Gherkin?', 'Yes. The starting point becomes Given, the steps become When and the expected result becomes Then.'],
    ],
  },
  'qa-checklist': {
    facts: [
      'Seven checklists: sign in, forms, file upload, checkout, devices and browsers, accessibility basics, and release.',
      'Add or remove checks to fit your project.',
      'Failed checks are marked clearly in the copied result.',
      'Progress is saved only in this browser.',
    ],
    faqs: [
      ['What should I test before a release?', 'Start with the release checklist: the right version is live, sign in works, the main task works from start to end, and there is a known way to roll back.'],
      ['Does it test my site for me?', 'No. It lists what to check. You do the testing and record the result.'],
    ],
  },
  'test-data-generator': {
    facts: [
      'Up to 5,000 rows and 20 fields.',
      'CSV, JSON, JSON Lines or SQL INSERT statements with your own table name.',
      'Names include accents, apostrophes and hyphens, which often break forms.',
      'Leave a share of the values blank to test missing data.',
    ],
    faqs: [
      ['How do I get the same test data twice?', 'Keep the seed, fields, row count and blank setting the same. The rows will match exactly.'],
      ['Can I use it for a database?', 'Yes. Choose SQL inserts and type your table name. Check the column names match your table first.'],
    ],
  },
  'edge-case-inputs': {
    facts: [
      'Eight groups: languages, names, spaces, numbers, dates, emails and links, code-like text, and file names.',
      'Each value says what a good result looks like.',
      'Shows characters and bytes, which can differ for emoji.',
      'Makes text up to 1,000,000 characters long.',
    ],
    faqs: [
      ['Why does one emoji count as several characters?', 'Many emoji are built from several parts. A field limit usually counts the parts, not what you see, so an emoji can use up more of the limit than expected.'],
      ['What names should I test?', 'Try an apostrophe, a hyphen, accents, a one-letter name and a very long name. All of them belong to real people.'],
    ],
  },
  'boundary-value-generator': {
    facts: [
      'Works for whole numbers, decimals, text length and dates.',
      'Decimals are exact, with no rounding errors.',
      'Text length up to 100,000 characters.',
      'Copy the whole table as CSV.',
    ],
    faqs: [
      ['Why test boundary values?', 'Limits are often coded one off, such as "less than" where "less than or equal to" was meant. Values at the edge show this straight away.'],
      ['How do I test prices?', 'Choose Number and set the smallest step to 0.01.'],
    ],
  },
  'pairwise-test-generator': {
    facts: [
      'Up to 12 settings with 20 options each.',
      'The same list always gives the same tests.',
      'Shows how many full combinations there would be.',
      'Rules such as "Safari only on Apple devices" are not supported, so remove impossible tests yourself.',
    ],
    faqs: [
      ['Is pairwise testing enough?', 'It catches bugs caused by one or two settings. Bugs that need three or more settings at once can be missed, so add your own tests for risky mixes.'],
      ['Is it the smallest possible set?', 'It is short, but not always the shortest possible.'],
    ],
  },
  'test-file-generator': {
    facts: [
      'PDF, JPG, PNG, text, CSV, JSON, ZIP and binary files.',
      'From a few bytes up to 500 MB. Images, PDFs and ZIPs have a small minimum size.',
      'Choose 1,024 or 1,000 based KB and MB.',
      'The extra size is filler the file format ignores, so the file still opens.',
    ],
    faqs: [
      ['Is 1 MB 1,000,000 or 1,048,576 bytes?', 'Both are used. Many apps mean 1,048,576. If you are not sure, test both sizes.'],
      ['Why will a tiny PDF not work?', 'A PDF needs a few hundred bytes just to be valid. The tool tells you the smallest size it can make.'],
    ],
  },
  'text-json-compare': {
    facts: [
      'Ignore extra spaces or upper and lower case in text.',
      'JSON differences show the exact path, such as $.user.plan.',
      'Swap the two sides with one button.',
      'Copy the differences as plain text.',
    ],
    faqs: [
      ['Can I compare two API responses?', 'Yes. Choose JSON and paste both. You get a list of changed, missing and unexpected values.'],
      ['Can it compare Word or PDF files?', 'No. It compares pasted text and JSON.'],
    ],
  },
  'http-status-codes': {
    facts: [
      'Covers the common codes from 100 to 511.',
      'Search by number, name or meaning.',
      'Filter by group, such as 4xx or 5xx.',
      'Includes a test idea for each code.',
    ],
    faqs: [
      ['What is the difference between 301 and 302?', '301 says the address has changed for good. 302 says it is different for now.'],
      ['Should an API send 400 or 422?', 'Both are used. 400 suits a request that cannot be read, and 422 suits one that can be read but has values that are not allowed.'],
    ],
  },
  'metadata-viewer': {
    facts: [
      'Reads EXIF, GPS, XMP, IPTC, PNG text, Photoshop data and Content Credentials (C2PA).',
      'JPG, PNG, WebP, GIF, HEIC, AVIF and TIFF, up to 200 MB each. Camera RAW files are not supported.',
      'Add several pictures at once and copy the list for each one.',
      'It cannot see invisible watermarks inside the picture itself.',
    ],
    faqs: [
      ['Why does my photo show no location?', 'Location may have been off in the camera app, or the phone or an app removed it before the browser could read the file.'],
      ['Can it tell me if a picture was made with AI?', 'Only if the file says so. It shows labels, prompts and Content Credentials when they are there. A picture with no label can still be AI-made.'],
    ],
  },
  'image-metadata-remover': {
    facts: [
      'JPG, PNG, WebP, GIF, HEIC, AVIF and TIFF, up to 200 MB each. Camera RAW and moving HEIC or AVIF files are not supported.',
      'The picture is not compressed again, so the quality stays exactly the same.',
      'Rotation and the colour profile are kept. You can also choose to keep the author, copyright and date taken.',
      'Pictures stored after a JPG, such as the HDR brightness layer or the video in a motion photo, are removed too.',
      'HEIC and AVIF files keep the depth map and small preview that belong to the picture.',
    ],
    faqs: [
      ['Will it stop a site from labelling my picture as AI-made?', 'It cannot promise that. It removes the label data in the file, but some AI pictures also carry an invisible watermark in the image, and sites use their own checks. If a site asks you to label AI pictures, please do.'],
      ['Can I clean many photos at once?', 'Yes. Add them together, remove everything in one go and download a ZIP.'],
      ['May I remove the copyright details from a picture?', 'From your own pictures, yes. Removing them from other people\'s work can be against the law, so the tool points them out and lets you keep them.'],
    ],
  },
  'pdf-metadata-remover': {
    facts: [
      'PDF files up to 200 MB each. Add several and download a ZIP.',
      'Removes the document details, XMP data, earlier saved versions, private app data, small page previews, and names and dates on comments.',
      'JPG pictures in the PDF are cleaned without compressing them again. Other kinds of picture are left as they are.',
      'You can keep the title and author. Comments and attached files are only touched the way you choose.',
      'Signed PDFs are left alone, because any change breaks the signature. PDFs with a password need it removed first.',
      'Scripts, hidden layers and links to files on a computer are pointed out, not removed.',
    ],
    faqs: [
      ['Can I use it to black out private text?', 'No. It removes hidden details, not what is on the page. Text under a black box can often still be copied.'],
      ['Why is the cleaned file sometimes smaller?', 'Earlier saved versions and unused parts are not copied into the new file.'],
      ['Does it work for archive files (PDF/A)?', 'It cleans them, but the note that says the file follows PDF/A is removed with the other details.'],
    ],
  },
  'office-metadata-remover': {
    facts: [
      'DOCX, XLSX and PPTX up to 200 MB each, with their macro and template versions. Old DOC, XLS and PPT files are not supported.',
      'Removes author, company, dates, custom properties, custom data, editing session IDs, template and printer details, and the folder a workbook was saved in.',
      'Asks before touching comments, tracked changes and speaker notes.',
      'JPG, PNG and other pictures in the file are cleaned too, and so are Office files placed inside it.',
      'Hidden sheets, slides and text, macros, and links to files are pointed out, not removed.',
      'Signed files and files with a password are left alone.',
    ],
    faqs: [
      ['What happens to tracked changes?', 'You choose. Keep them without names and dates, or accept them all, which removes the deleted words from the file.'],
      ['Will my document look the same?', 'Text, layout and formulas are not touched. If you accept tracked changes or remove comments, those are the only visible differences.'],
      ['Does it remove macros?', 'No. It tells you when a file has them, because the document may need them to work.'],
    ],
  },
  'video-metadata-remover': {
    facts: [
      'MP4, MOV, M4V and M4A up to 4 GB each, and MP3 up to 500 MB.',
      'Removes GPS position, camera or phone model, dates, title, artist, comments, software, cover picture, XMP, Content Credentials and other AI label data.',
      'Extra data tracks, such as motion and GPS records from phones and action cameras, are emptied and taken off the list.',
      'The picture and sound are copied without compressing them again. Rotation, subtitles and chapters stay.',
      'Marks inside the picture or sound, such as a logo or a watermark, are not removed.',
      'Copy-protected and damaged files are left alone.',
    ],
    faqs: [
      ['Will a site still label my video as made with AI?', 'It can. The label data in the file is removed, but some sites check for marks in the picture or sound, or use their own detection. Please follow the rules of the site.'],
      ['Why is the cleaned video the same size?', 'In MP4 and MOV files the hidden parts are overwritten with zeros instead of cut out. That way nothing in the video has to move.'],
      ['Can I keep the title and artist?', 'Yes. Open What to keep and choose the title, or the artist and copyright.'],
    ],
  },
  'open-graph-preview': {
    facts: [
      'Reads the title, description, canonical, Open Graph and X (Twitter) tags from pasted HTML.',
      'The picture preview uses a file from your device. Recommended size: 1200 x 630 pixels.',
      'The previews are close guides. Each app changes its design and cuts text in its own way.',
      'You can set a different title and description for shared links.',
    ],
    faqs: [
      ['How long should a title or description be?', 'Google has no fixed limit. It cuts text to fit the screen, so put the important words first. About 60 characters for a title and 160 for a description usually fit on a computer.'],
      ['Why does an app still show my old picture?', 'Apps keep a saved copy of a link for a while. For Facebook, open the link in its Sharing Debugger and fetch it again.'],
    ],
  },
  'schema-markup-generator': {
    facts: [
      'Article (also blog post and news), Product with price, stock and rating, LocalBusiness with opening hours, and FAQPage.',
      'Opening hours can be typed as Mon-Fri 09:00-17:00.',
      'Prices work with any three-letter currency code.',
      'It does not check that the details are also on your page. Google asks for that.',
    ],
    faqs: [
      ['Will my page get a better place in search?', 'Structured data does not promise that. It helps search engines understand the page, and can make some results show more, such as a price or a picture.'],
      ['Where do I put the code?', 'Anywhere in the head or body of the page it describes.'],
    ],
  },
  'slug-generator': {
    facts: [
      'Repeated titles get -2, -3 and so on, so every slug is different.',
      'A longest length cuts at a whole word when it can.',
      'You can keep letters from every alphabet, or allow only a-z and 0-9.',
      'Leaving out small words works for English.',
    ],
    faqs: [
      ['Should I use hyphens or underscores?', 'Hyphens. Google recommends them because they separate words more clearly.'],
      ['Can I change the slug of a page that is already online?', 'Yes, but add a redirect from the old address, or old links will stop working.'],
    ],
  },
  'robots-txt-generator': {
    facts: [
      'The tester follows the robots.txt standard (RFC 9309) and Google\'s rules: the longest matching rule wins, and Allow wins a tie.',
      'Understands * and $ in paths, and groups for more than one crawler.',
      'Points out lines most crawlers skip, such as Noindex, and Crawl-delay, which Google ignores.',
      'Paste the file to test it. The app cannot open it from your site.',
    ],
    faqs: [
      ['Will blocking AI bots hurt my place in Google?', 'Blocking the training bots, such as GPTBot, does not block Googlebot. Blocking an AI search bot, such as OAI-SearchBot, can keep your site out of that service\'s answers.'],
      ['Do all bots follow robots.txt?', 'No. The big search engines do, but it is a request, not a lock. Do not use it to protect private pages.'],
    ],
  },
  'sitemap-generator': {
    facts: [
      'Keeps to the limits search engines use: 50,000 addresses and 50 MB for each file.',
      'Short addresses such as /about work when you add your site address.',
      'Leaves out priority and changefreq, because Google ignores them.',
      'It does not check that the pages exist.',
    ],
    faqs: [
      ['Should I add a date to each page?', 'Only if it is the day the page last really changed. Google uses the date when it is reliable, so leave it out if you are not sure.'],
      ['Do I need a sitemap?', 'It helps with large or new sites. A small site whose pages all link to each other can do without one.'],
    ],
  },
  'favicon-generator': {
    facts: [
      'Works with PNG, JPG, WebP and SVG pictures. 512 x 512 pixels or more is best.',
      'The Android icon keeps your whole picture inside the part that is never cut off.',
      'iPhone and Android icons always get a background color, so they look right on any screen.',
      'You can also download only favicon.ico.',
    ],
    faqs: [
      ['What size should a favicon be?', 'Google asks for a square icon and recommends one larger than 48 x 48 pixels. Browser tabs show it at about 16 or 32 pixels, so simple shapes work best.'],
      ['Why does my site still show the old icon?', 'Browsers keep icons for a long time. Open the site in a private window to check. Google can take several days or longer.'],
    ],
  },
  'svg-to-png': {
    facts: [
      'Reads the width, height and viewBox, and works when the size is missing.',
      'Pasted code works even without the xmlns part.',
      'The biggest picture is 4096 x 4096 pixels, or up to 8192 pixels on the long side.',
      'Pictures and fonts the SVG loads from the internet are left out.',
    ],
    faqs: [
      ['Why does the text look different?', 'An SVG only names its font. If that font is not on your device, another one is used. Turn the text into outlines in your design app first.'],
      ['Should I use PNG or JPG?', 'PNG for icons, logos and anything see-through. JPG has no see-through parts and suits photos.'],
    ],
  },
  'color-blindness-simulator': {
    facts: [
      'Reads HEX, RGB, HSL and color names, up to 20 colors at a time.',
      'Uses the Vienot 1999 method for red and green and Brettel 1997 for blue.',
      'Shows the strongest form of each type. Many people have a milder form.',
      'Big pictures are shown and saved at up to 1600 pixels.',
    ],
    faqs: [
      ['How common is color blindness?', 'About 1 in 12 men have it, says the US National Eye Institute. It is much less common in women.'],
      ['What can I do about colors that look alike?', 'Change how light or dark they are, not only the color. And never let color be the only clue: add text, an icon or a pattern.'],
    ],
  },
  'box-shadow-generator': {
    facts: [
      'Inside shadows and spread work only in box-shadow. The tool tells you when it leaves them out.',
      'Try your own box and background colors in the preview.',
      'The code has no prefixes, because today\'s browsers do not need them.',
      'Shadows can be drawn inside the box for a pressed-in look.',
    ],
    faqs: [
      ['Why use more than one shadow?', 'Real shadows are dark and tight near an object, and light and wide further away. Two or three faint shadows look closer to that than one strong shadow.'],
      ['Do shadows make a page slow?', 'A few do not. Very large blurs on many moving things can.'],
    ],
  },
  'type-scale-generator': {
    facts: [
      'Sizes are in rem, so they follow the text size people set in their browser.',
      'Gives you CSS variables and ready rules for body and the headings.',
      'Move the slider to see the sizes at any screen width in between.',
      'The same size on both screens gives one plain rem size.',
    ],
    faqs: [
      ['Is clamp() bad for zooming?', 'It can be when a size grows a lot. If the biggest size is at most 2.5 times the smallest, people can still zoom the text to twice its size in modern browsers. The tool warns you above that.'],
      ['Which step should I choose?', 'Small steps, such as 1.2, suit apps and pages with a lot of text. Bigger ones, such as 1.333, suit pages with big headings.'],
    ],
  },
  'social-media-character-counter': {
    facts: [
      'X allows 280 characters on free accounts, Threads 500, Bluesky 300 and Instagram captions 2,200.',
      'Threads turns only the first hashtag into a link to its topic.',
      'YouTube allows 100 characters in a title and 5,000 in a description.',
      'Threads can be made for X, Threads, Bluesky and Mastodon.',
    ],
    faqs: [
      ['How many hashtags can I use on Instagram?', 'For years the limit was 30. In December 2025 Instagram said it was moving to a limit of 5, so the tool warns you above 5.'],
      ['Are the limits always right?', 'Apps change their limits now and then, and paid accounts sometimes get more. Facebook and some others do not clearly publish theirs, so check before an important post.'],
    ],
  },
  'hashtag-organizer': {
    facts: [
      'Repeated hashtags are removed, also when only the capital letters differ.',
      'A hashtag with only numbers does not work, so it is left out and you are told.',
      'Works with letters from any language.',
      'You can save up to 100 sets.',
    ],
    faqs: [
      ['Why use capital letters in a hashtag?', '#StreetFood is easier to read than #streetfood, and screen readers can say the two words. Apps treat both as the same hashtag.'],
      ['How many hashtags should I use?', 'It depends on the app. Instagram said in December 2025 that it was moving to a limit of 5, and Threads uses only the first one.'],
    ],
  },
  'youtube-thumbnail-maker': {
    facts: [
      'Sizes: 1280 x 720 and 3840 x 2160 for videos, and vertical sizes for Shorts.',
      'Up to five lines of text. Letters get smaller by themselves so that they always fit.',
      'Move and zoom the picture to choose which part shows.',
      'Uses fonts that are already on your device, so nothing is loaded from other sites.',
    ],
    faqs: [
      ['What size should a YouTube thumbnail be?', 'YouTube suggests 3840 x 2160 pixels, with a 16:9 shape and at least 640 pixels wide. 1280 x 720 also works and makes a smaller file.'],
      ['How much text should a thumbnail have?', 'A few words. Most people see thumbnails on a phone, so check the small preview before you download.'],
    ],
  },
  'logo-watermark': {
    facts: [
      'Photos keep their size, up to about 16 megapixels. Bigger ones are made smaller.',
      'The new files leave out the hidden details of the old ones, such as the location.',
      'One photo downloads as a picture, more photos as a ZIP file.',
      'A photo that cannot be opened is named and skipped.',
    ],
    faqs: [
      ['Can someone remove my logo?', 'A small logo in a corner can be cut off or painted over. Repeating it all over the photo is harder to remove, but hides more of the photo. No visible mark stops everyone.'],
      ['Can I write text instead of a logo?', 'Yes, with the Text Watermark tool in Pocket Everyday.'],
    ],
  },
  'instagram-carousel-splitter': {
    facts: [
      'Shapes: 3:4, 4:5 and square, each 1080 pixels wide.',
      'The number of pictures that loses the least of your photo is chosen for you.',
      'Pictures are saved as JPG or PNG.',
      'Small photos look soft when they are made bigger, and the tool tells you.',
    ],
    faqs: [
      ['Which shape is best for a profile grid?', 'Instagram shows profile pictures in a 3:4 shape, so 3:4 keeps the big picture whole. Square and 4:5 posts lose a little at the edges there.'],
      ['How many pictures can a carousel have?', 'Instagram and Threads allow up to 20. Other apps can have a lower limit.'],
    ],
  },
  'youtube-title-preview': {
    facts: [
      'YouTube allows 100 characters in a title, and does not allow < or >.',
      'A thumbnail should be 16:9 and at least 640 pixels wide.',
      'YouTube shows the video length in the bottom right corner of the thumbnail.',
      'There is a light and a dark preview.',
    ],
    faqs: [
      ['How long should a YouTube title be?', 'There is no perfect number. Put the important words first, so the title still makes sense when the end is cut off.'],
      ['Can I make the thumbnail here too?', 'Yes. Use the Thumbnail Maker in the same app, then open the file here.'],
    ],
  },
  'youtube-chapters': {
    facts: [
      'The time can be before or after the title, with brackets, dashes or numbers around it.',
      'Videos longer than an hour work too, such as 1:02:03.',
      'Give the length of the video to check the last chapter as well.',
      'Lines without a time are named, so nothing disappears unseen.',
    ],
    faqs: [
      ['Why are my YouTube chapters not showing?', 'The first time must be 00:00, and you need at least three times in order, each 10 seconds or longer. YouTube can also hide chapters, for example when a channel has an active strike.'],
      ['Where do I put the chapters?', 'In the description of the video. YouTube turns the times into chapters by itself.'],
    ],
  },
  'srt-to-vtt': {
    facts: [
      'Reads SRT, VTT and SBV files. Saves SRT, VTT and plain text.',
      'Overlaps can be fixed, and empty subtitles removed.',
      'Italic, bold and underlined words are kept when you go from SRT to VTT and back.',
      'Files with old letter codes are read too, so accents usually come out right.',
    ],
    faqs: [
      ['My subtitles start right and drift away. Why?', 'The file was probably made for another frame rate, such as 25 instead of 23.976 pictures a second. Choose the matching change under "Subtitles drift more and more".'],
      ['When is a subtitle hard to read?', 'The tool uses the limits Netflix sets for English: 2 lines, 42 characters on each line and 20 characters a second. Other languages have other limits.'],
    ],
  },
  'gpa-calculator': {
    facts: [
      'Scales: 4.0 with plus and minus, 4.0 with only A to F, and 4.3.',
      'You can also type the points yourself, for scales such as 5, 10 or 20.',
      'A course without a grade is left out until you add one.',
      'An F gets no extra points, also in an AP or honors class.',
    ],
    faqs: [
      ['How is a GPA worked out?', 'Multiply the points of each grade by the credits of the course, add them up, and divide by all the credits. An A (4.0) in 3 credits and a B (3.0) in 3 credits give 3.5.'],
      ['What is a weighted GPA?', 'One where harder classes give extra points, so it can be higher than 4.0. An unweighted GPA treats every class the same.'],
    ],
  },
  'final-grade-calculator': {
    facts: [
      'Scores work as 85, 85% or 17/20.',
      'More than one part can still be open. You then see the average you need on them.',
      'If your goal is out of reach, it says so.',
      'Up to 60 parts for one class.',
    ],
    faqs: [
      ['How do I work out what I need on my final?', 'Take your goal, subtract the points you already have, and divide by the weight of the final. With 83% on 55% of the grade and a goal of 85%, the final has to be about 87%.'],
      ['Where do I find the weights?', 'Usually in the syllabus or on the course page, for example homework 20%, midterm 35% and final exam 45%.'],
    ],
  },
  'flashcard-maker': {
    facts: [
      'Reads text and CSV files with tabs, semicolons, commas or dashes between the two sides.',
      'Up to 3,000 cards in a deck and 100 decks.',
      'Change a deck later and the cards you kept remember how well you know them.',
      'A line with only one side is named, so nothing disappears unseen.',
    ],
    faqs: [
      ['Why do cards come back after some days?', 'Looking at something again just before you forget it helps you remember it longer than reading it many times in one evening.'],
      ['Can I practice before a card is due?', 'Yes. When nothing is due, Study gives you extra practice. Right answers then do not change when a card comes back.'],
    ],
  },
  'study-planner': {
    facts: [
      'Plan up to 20 exams together.',
      'The calendar file has one entry for each topic, as an all-day entry.',
      'You are told when a day gets more than one topic, or when there is no free day.',
      'The exam can be up to 400 days away.',
    ],
    faqs: [
      ['In which order should I put my topics?', 'Put the hardest ones first. If one takes longer than planned, you still have time left.'],
      ['What if I miss a day?', 'Remove the topics you have finished and set the start to today. The rest is spread over the days that are left.'],
    ],
  },
  'exam-timer': {
    facts: [
      'Extra time of 25%, 50% or 100% can be added.',
      'A sound at 10, 5 and 1 minutes left, and at the end. You can turn it off.',
      'Pause and go on whenever you want.',
      'From 1 to 500 questions, and up to 24 hours.',
    ],
    faqs: [
      ['How much time should I spend on each question?', 'Take the exam time, subtract a few minutes for checking, and divide by the number of questions. 60 minutes with 5 to check and 20 questions gives 2 minutes 45 seconds each.'],
      ['What should I do when I am behind?', 'Move on and come back later. One hard question should not cost you three easy ones.'],
    ],
  },
  'citation-generator': {
    facts: [
      'Kinds: books, chapters, journal articles, web pages and online videos.',
      'A name without a comma is used as an organization, and you are told if it looks like a person.',
      'Your list is saved in this browser on this device.',
      'The Chicago style is not included.',
    ],
    faqs: [
      ['Which style should I use?', 'The one your teacher or school asks for. APA is common in psychology and social sciences, MLA in language and literature, and Harvard at many universities in the United Kingdom and Australia.'],
      ['Why does my Harvard guide look different?', 'Harvard has no single rule book, so universities have their own versions. Compare one reference with the guide of your school.'],
    ],
  },
  'text-to-speech': {
    facts: [
      'Speed from half to double.',
      'Reads up to 200,000 characters.',
      'Shows how many words there are and about how long it takes.',
      'Voices and languages depend on your device and browser.',
    ],
    faqs: [
      ['Can I save the voice as an MP3?', 'No. Browsers let a page play these voices, but not save them.'],
      ['Can it read a PDF?', 'Not by itself. Copy the text from the PDF and paste it.'],
    ],
  },
  'printable-lined-paper': {
    facts: [
      'From 1 to 200 pages in one PDF.',
      'Lines are real lines, not a picture, so they print sharp.',
      'Gray, light blue or dark gray.',
      'The PDF is made in your browser and works offline.',
    ],
    faqs: [
      ['What are Cornell notes?', 'A page in three parts. Write notes in the big part during class, questions on the left afterwards, and a short summary at the bottom.'],
      ['Can I use it on a tablet?', 'Yes. Open the PDF in a notes app that can write on PDFs.'],
    ],
  },
  'profit-margin-calculator': {
    facts: [
      'Fees can be a percent of the price, a fixed amount, or both.',
      'It can also show the most you can pay for a product and still reach your margin.',
      'Works with 12.50 and with 12,50.',
      'It tells you when a price loses money.',
    ],
    faqs: [
      ['What is the difference between margin and markup?', 'Margin compares the profit with the price, and markup compares it with the cost. Buy for 6 and sell for 10: the margin is 40% and the markup is 66.67%.'],
      ['How do I get a price from a margin?', 'Divide the cost by 1 minus the margin. For a cost of 6 and a margin of 40%, that is 6 / 0.6 = 10.'],
    ],
  },
  'sales-tax-calculator': {
    facts: [
      'A second rate can be added, for example for a city tax or two sales taxes.',
      'Both rates are counted on the price without tax.',
      'Each line is rounded to two decimals, so a total can differ by a cent from systems that round once at the end.',
      'The CSV file opens in spreadsheet apps.',
    ],
    faqs: [
      ['How do I take VAT out of a price?', 'Divide the price by 1 plus the rate. With 20% VAT, 120 / 1.2 = 100, so 20 is tax. Taking 20% off 120 gives 96, which is wrong.'],
      ['Can I use names in the list?', 'Yes. Write Coffee 4.50, or put a semicolon or tab between the name and the price.'],
    ],
  },
  'break-even-calculator': {
    facts: [
      'Sales are rounded up, because part of a sale does not pay a bill.',
      'You can add a monthly profit as a goal.',
      'If each sale costs as much as it brings in, it says so.',
      'Your numbers are saved only in your browser.',
    ],
    faqs: [
      ['What is the break-even formula?', 'Fixed costs divided by what is left from each sale. With 3,000 of fixed costs, a price of 12 and a cost of 4.50, that is 3,000 / 7.50 = 400 sales.'],
      ['Does break-even include my own pay?', 'Only if you add it to the fixed costs. It is a good idea to do that.'],
    ],
  },
  'price-tag-maker': {
    facts: [
      'Up to 1,000 tags in one PDF.',
      'Names can be in any language your device can show.',
      'Start at any label, so a sheet that is partly used is not wasted.',
      'Label sheets: 21, 24 and 65 on A4, and 10 and 30 on US Letter.',
    ],
    faqs: [
      ['Why is the print a little off?', 'Choose "Actual size" or 100% instead of "Fit to page". Print one page on normal paper first and hold it against the label sheet.'],
      ['What goes in the small text?', 'The price per kilo or liter, the size, or a product number. Some countries require the price per unit, so check your local rules.'],
    ],
  },
  'barcode-label-maker': {
    facts: [
      'Up to 1,000 labels in one PDF, on sheets or for a label printer.',
      'The first barcode can also be saved as a PNG picture.',
      'You are warned when the bars get too thin for the label.',
      'Code 128 holds English letters, digits and signs, up to 60 of them.',
    ],
    faqs: [
      ['What is a check digit?', 'The last digit of an EAN or UPC number. It is worked out from the others, so a scanner notices a mistake.'],
      ['How big should a barcode be?', 'In shops, the usual EAN-13 has thin bars of 0.33 mm, and 0.264 mm is the smallest that GS1 allows. This tool uses 0.33 mm when the label has room.'],
    ],
  },
  'sale-sign-maker': {
    facts: [
      'Five color styles. White paper uses the least ink.',
      'Upright or sideways, on A4, US Letter or A5.',
      'The square picture is 2160 by 2160 pixels.',
      'An old price can be shown crossed out.',
    ],
    faqs: [
      ['What should I write on a sale sign?', 'What it is, what it costs, and until when. Three to six big words are enough.'],
      ['Can I show any old price?', 'Only one you really asked before. Many countries have rules about old prices on sale signs.'],
    ],
  },
  'cash-counter': {
    facts: [
      'US, Canadian and Australian dollar, euro, British pound and Japanese yen.',
      'Your own list can have up to 30 notes and coins.',
      'The count is still there if the page closes.',
      '"Clear for tomorrow" keeps the starting amount.',
    ],
    faqs: [
      ['What does over and short mean?', 'Over is more cash than there should be, and short is less. The drawer should hold the starting cash plus the cash sales.'],
      ['How much cash should a drawer start with?', 'Enough small notes and coins to give change for the first hours. Use the same amount every day, because that makes counting easier.'],
    ],
  },
  'reorder-point-calculator': {
    facts: [
      'Up to 300 products.',
      'It warns you when something runs out before a delivery can come.',
      'The same delivery time is used for all products.',
      'Holidays and seasons are not known, so change the weekly sales before a busy time.',
    ],
    faqs: [
      ['What is a reorder point?', 'The stock at which you order again. It is what sells until the delivery comes, plus something extra to be safe.'],
      ['How is the reorder point worked out?', 'Sales per day times the delivery days plus the spare days. If you sell 14 a week, a delivery takes 5 days and you keep 3 spare days, you order at 2 x 8 = 16.'],
    ],
  },
  'whatsapp-link-generator': {
    facts: [
      'The link goes straight to the app. There is no short link in between that can stop working.',
      'Phone numbers need the country code, and you are told if it is missing.',
      'The link can be copied as HTML for a website.',
      'It is not made by or connected with WhatsApp, Telegram or Messenger.',
    ],
    faqs: [
      ['How is a WhatsApp link built?', 'It is https://wa.me/ and the full number with the country code, only digits, without + or zeros at the start. The message follows after ?text=.'],
      ['Where can I use the link?', 'On your website, in the bio of your social pages, in an email signature, or as a QR code on paper.'],
    ],
  },
};
