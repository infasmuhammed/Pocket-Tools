# Pocket Everyday Tool Simplification Audit

Date: 2026-06-25

Current registry count: 35 tools.

This document decides what each Pocket Everyday tool should keep, hide, simplify, merge, or remove. The product direction is simple: Pocket Everyday should feel like a fast everyday utility kit, not a dashboard collection.

## Global Product Rule

Every tool should answer one main user need as quickly as possible.

Default screens should follow this pattern:

1. Input
2. One or two choices
3. Result
4. Download, copy, or action button

Anything else belongs in a collapsed "Advanced Options" section or should be removed.

## Global Keep Rules

- Keep local-only processing.
- Keep offline/PWA support.
- Keep privacy-first language.
- Keep clear error messages.
- Keep mobile-first layouts.
- Keep keyboard accessibility.
- Keep only the metrics that directly help the task.

## Global Remove Rules

- Remove dashboard-style statistic grids unless statistics are the core result.
- Remove generated summaries from default views.
- Remove share buttons unless the tool's purpose is sharing.
- Remove repeated explanatory cards above the actual workflow.
- Remove empty panels before the user uploads or enters data.
- Remove duplicate tools or merge them when the user goal is nearly identical.
- Hide advanced configuration by default.

## Portfolio Decision

The toolkit is useful, but the count is high. The app currently has 35 tools. A cleaner public product should target around 31 to 33 tools by merging or removing overlapping tools.

Strong consolidation candidates:

- Image Compressor + Converter and Image Format Converter overlap.
- Social Media Resizer and Aspect Ratio Cropper overlap.
- Black & White and Receipt Enhancer overlap for document/receipt workflows.
- Bill Splitter and Trip Expense Tracker overlap if Trip Expense Tracker is too lightweight.
- Challenge Generator is the weakest everyday utility and can be removed or hidden.

## Recommended Tool Count

Best public target: 32 tools.

How to reach 32:

- Remove or hide Challenge Generator.
- Merge Image Format Converter into Image Compressor + Converter, unless it remains a very simple format-only tool.
- Merge Black & White into Receipt Enhancer, unless Black & White stays as a very simple photo/document monochrome converter.

If the product wants all photo tools separated, keep 35 but make each page much simpler.

---

# Tool Decisions

## 1. Image Compressor + Converter

Verdict: Keep, but simplify.

Core job: Reduce image file size and optionally change format.

Default view should show:

- Upload area
- Output format
- Compression level or target size
- Optional resize control
- Before/after file size
- Download buttons

Hide or remove:

- Large result grids
- Excessive compression statistics
- Technical metadata panels
- Multiple explanations above the workflow
- Advanced image settings unless behind Advanced Options

Notes:

This can absorb Image Format Converter if the converter tool is not clearly different.

## 2. Image Format Converter

Verdict: Merge candidate, or keep only if extremely focused.

Core job: Convert image format only.

Default view should show:

- Upload area
- Output format: JPEG, PNG, WebP, AVIF
- Convert button
- Download

Hide or remove:

- Compression settings
- Resize settings
- Metadata panels
- Complex quality controls

Decision:

If this tool remains, it must be simpler than Image Compressor + Converter. If it starts doing compression, resizing, or target-size logic, merge it.

## 3. Bulk Photo Renamer

Verdict: Keep.

Core job: Rename many image files safely and export as ZIP.

Default view should show:

- Upload area
- Naming pattern or prefix
- Start number
- Padding
- Live preview: old name -> new name
- Download ZIP

Hide or remove:

- Rare token controls
- Detailed file metadata
- Complex preset panels
- Extra statistics

Advanced Options:

- Find and replace
- Custom tokens
- Prefix/suffix modes
- Collision details

Notes:

This is a useful everyday tool if collision prevention is strong.

## 4. Social Media Resizer

Verdict: Keep, but simplify.

Core job: Resize one image for a social platform size.

Default view should show:

- Upload area
- Platform preset selector
- Fit or fill choice
- Preview
- Download

Hide or remove:

- Large platform analytics
- Too many safe-zone controls
- Content visibility scoring from the default view
- Batch export controls unless the user selects multiple presets

Advanced Options:

- Safe-area guides
- Multi-platform export
- Custom format

Notes:

This should feel different from Aspect Ratio Cropper. Social Media Resizer is for platform-ready outputs. Aspect Ratio Cropper is for manual precision cropping.

## 5. Aspect Ratio Cropper

Verdict: Keep, but simplify.

Core job: Crop an image to a chosen ratio.

Default view should show:

- Upload area
- Ratio presets
- Crop box
- Export format
- Download

Hide or remove:

- Multi-crop session from default view
- Crop history panels
- Too many composition overlays
- Large resolution/stat cards

Advanced Options:

- Custom ratio
- Exact output dimensions
- Rule of thirds
- Rotation and flip

Notes:

Keep only if the UI is clearly a cropper, not another social resizer.

## 6. Photo to PDF

Verdict: Keep.

Core job: Turn photos into a PDF.

Default view should show:

- Upload photos
- Page order list
- Page size
- Fit/fill
- Create PDF
- Download

Hide or remove:

- Metadata controls
- Scanner mode
- Page numbering
- File-size estimation panels
- Excessive document settings

Advanced Options:

- Margins
- Background color
- Compression
- PDF metadata
- Page numbers

Notes:

This is high-value and should remain.

## 7. Image Color Picker

Verdict: Keep, but simplify.

Core job: Pick colors from an image and copy values.

Default view should show:

- Upload image
- Image preview
- Selected color
- HEX
- RGB
- Copy buttons
- Small palette extraction

Hide or remove:

- CMYK from default view
- HSV/HSL unless behind details
- Accessibility contrast panel from default view
- Similar color generation from default view
- Large export panels

Advanced Options:

- Contrast checker
- Palette export
- CSS variables
- HSL, HSV, CMYK

Notes:

Designers may need advanced data, but everyday users mostly need "what color is this?"

## 8. Text Watermark

Verdict: Keep.

Core job: Add a text watermark to images.

Default view should show:

- Upload area
- Watermark text
- Position
- Size
- Opacity
- Preview
- Download

Hide or remove:

- Multi-watermark controls
- Preset-saving panels
- Repeating pattern controls
- Statistics
- Complex font controls

Advanced Options:

- Rotation
- Repeating watermark
- Letter spacing
- Line height
- Saved presets

Notes:

The default should feel like "add text and download", not a design studio.

## 9. Black & White

Verdict: Keep only if focused; otherwise merge into Receipt Enhancer.

Core job: Convert an image into black and white or grayscale.

Default view should show:

- Upload image
- Three presets: Photo, Document, Receipt
- Before/after preview
- PNG/JPEG export

Hide or remove:

- Black point
- White point
- Technical processing modes
- Zoom controls
- Quality preset complexity

Decision:

Keep if it serves photos and simple monochrome conversion. If most usage is receipts/documents, merge into Receipt Enhancer.

## 10. Receipt Enhancer

Verdict: Keep.

Core job: Make receipts and document photos more readable.

Default view should show:

- Upload or camera capture
- Auto Enhance
- Receipt
- Document
- Black & White
- Before/after preview
- Download PNG/JPEG/PDF

Hide or remove:

- Medical bill mode
- Fuel receipt mode
- Restaurant mode
- GST invoice mode
- Shopping bill mode
- Travel receipt mode
- Sharpness sliders
- Output filename controls

Advanced Options:

- Brightness
- Contrast
- Shadow reduction
- Noise reduction

Notes:

This should feel like a smart scanner, not an image editor.

## 11. Signature to PNG

Verdict: Keep.

Core job: Create a transparent PNG signature.

Default view should show:

- Draw Signature
- Upload Signature
- Automatic cleanup preview
- Download Transparent PNG
- Download White Background PNG

Hide or remove:

- Contrast adjustment
- Noise sliders
- Smoothness sliders
- Resolution dropdown
- Stroke color dropdown
- Statistics
- Multi-view previews

Advanced Options:

- Darkness
- Thickness
- Crop padding

Notes:

This is a strong everyday document utility and should remain simple.

## 12. Merge PDF

Verdict: Keep.

Core job: Combine PDFs.

Default view should show:

- Upload PDFs
- Reorder list
- Merge
- Download

Hide or remove:

- Page organizer
- Page preview
- Total pages card before merge
- Estimated size
- Merge modes
- Custom filename from default view

Advanced Options:

- Page-level organizer
- Custom filename
- Duplicate warning details

Notes:

The ideal workflow is upload -> arrange -> merge -> download.

## 13. Split PDF

Verdict: Keep.

Core job: Extract pages or split a PDF.

Default view should show:

- Upload PDF
- Method cards: Extract Pages, Extract Range, Split Every Page
- Page/range input or page grid
- Download PDF or ZIP

Hide or remove:

- Empty preview panels before upload
- Output statistics
- Select all before thumbnails exist
- Custom filename from default view

Advanced Options:

- Page rotation
- Custom filename
- Select all
- Invert selection

Notes:

Keep the three user intents very clear.

## 14. Password Protect PDF

Verdict: Keep, with technical verification.

Core job: Add a password to a PDF.

Default view should show:

- Upload PDF
- Password
- Confirm password
- Strength indicator
- Generate secure password
- Protect PDF
- Download

Hide or remove:

- Security information cards
- Encryption explanation cards
- Total pages display
- File size display
- Security tips section

Advanced Options:

- Custom filename
- Temporary password hint

Technical note:

Verify that the implementation really applies strong PDF encryption. If AES-256 is promised, it must be tested with real PDF viewers.

## 15. Add Page Numbers

Verdict: Keep, but simplify.

Core job: Add page numbers to a PDF.

Default view should show:

- Upload PDF
- Position selector
- Start number
- Include or skip first page
- Preview
- Add numbers
- Download

Hide or remove:

- File size card
- Total pages card
- First/middle/last tabs
- Color presets
- Margin sliders
- Font controls
- Output filename field

Advanced Options:

- Font size
- Color
- Margins
- Custom filename
- Page X of Y format

Notes:

This is useful but should not look like a layout editor.

## 16. Rotate PDF

Verdict: Keep.

Core job: Fix PDF orientation.

Default view should show:

- Upload PDF
- Rotate left
- Rotate right
- Rotate 180
- Preview
- Download

Hide or remove:

- File size card
- Total pages card
- Selected pages card
- Rotation mode dropdown
- Apply-to dropdown
- Select/deselect/invert controls
- Output filename field

Advanced Options:

- Rotate specific pages
- Thumbnail grid
- Custom filename

Notes:

This should be one of the simplest PDF tools.

## 17. Remove PDF Password

Verdict: Keep, with careful language.

Core job: Remove password protection from a PDF the user can already open.

Default view should show:

- Upload protected PDF
- Current password
- Show/hide password
- Unlock PDF
- Download

Hide or remove:

- File size card
- Page count card
- Authorization cards
- Open access cards
- Password removed cards
- Download again card

Security language:

The tool must never claim to crack, recover, bypass, or defeat password protection. It should say the correct password is required.

## 18. Document ID Masker

Verdict: Keep.

Core job: Permanently hide sensitive areas in document images.

Default view should show:

- Upload document
- Masking canvas
- Draw mask
- Undo
- Redo
- Clear all
- Before/after preview
- Download PNG/JPEG

Hide or remove:

- Document-type controls
- Metadata cards
- Resolution card
- File size card
- Mask count card
- Share button
- Copy image button

Advanced Options:

- Redaction style
- Smart detection suggestions
- Export quality
- Custom filename

Notes:

Black box should be the default because it is easiest to understand and safest.

## 19. Word & Character Counter

Verdict: Keep.

Core job: Count text instantly.

Default view should show:

- Text editor
- Word count
- Character count
- Characters without spaces
- Sentences
- Paragraphs
- Reading time
- Copy text
- Copy statistics
- Clear text

Hide or remove:

- Text health
- Longest word
- Longest sentence
- Social media status cards
- Download TXT
- Download Markdown
- Speaking time

Advanced Options:

- Target word goal
- Keyword finder
- Average words per sentence

Notes:

Auto-save and selection statistics are worth keeping because they help everyday writing.

## 20. Case Converter & Text Cleaner

Verdict: Keep.

Core job: Transform and clean text quickly.

Default view should show:

- Input area
- UPPERCASE
- lowercase
- Title Case
- Sentence Case
- Clean Formatting
- Output area
- Copy output
- Clear text

Hide or remove:

- Word count
- Character count
- Lines count
- Reading time
- Speaking time
- Cleanup metrics
- Copy statistics

Advanced Options:

- camelCase
- PascalCase
- snake_case
- kebab-case
- CONSTANT_CASE
- Remove tabs
- Remove empty lines
- Normalize line breaks
- Swap input/output

Notes:

This should feel like a text fixing tool, not a text analytics tool.

## 21. Bill Splitter

Verdict: Keep.

Core job: Split a bill quickly.

Default view should show:

- Bill amount
- Number of people
- Tip
- Tax
- Per-person amount
- Total

Hide or remove:

- Long summaries
- Share cards
- Expense history
- Complex participant accounting
- Large statistics grids

Advanced Options:

- Uneven split
- Individual item assignment
- Rounding

Notes:

Keep this separate from Trip Expense Tracker only if it remains very fast.

## 22. Trip Expense Tracker

Verdict: Keep, but rename or position clearly.

Core job: Track group expenses and show who owes whom.

Default view should show:

- Trip/group name
- Members
- Add expense
- Balances
- Settlement suggestion

Hide or remove:

- Charts
- Analytics
- Category dashboards
- Generated summaries
- Heavy export panels

Advanced Options:

- Categories
- Split types
- Export summary

Notes:

This is different from Bill Splitter only when it supports multiple expenses over time. Consider renaming to "Group Expense Splitter" for clarity.

## 23. Discount Calculator

Verdict: Keep.

Core job: Calculate final price and savings.

Default view should show:

- Original price
- Discount percent
- Final price
- You save

Hide or remove:

- Generated summary
- Share summary
- Large results grid
- Multiple summary sections
- Excessive statistics

Advanced Options:

- Coupon
- Cashback
- Tax
- Compare deals

Notes:

This should be a one-screen shopping calculator.

## 24. EMI Calculator

Verdict: Keep.

Core job: Calculate monthly loan EMI.

Default view should show:

- Loan amount
- Interest rate
- Tenure
- Months/years toggle
- Monthly EMI
- Total interest
- Total amount payable

Hide or remove:

- Generated summary
- Copy/download/share results
- Affordability analysis
- Monthly income input
- Recommendation cards
- Large pie chart
- Financial dashboard metrics

Advanced Options:

- Extra payment simulator
- Compare loans
- Amortization schedule

Notes:

Professional accuracy matters, but the UI should be consumer-simple.

## 25. Percentage Change

Verdict: Keep.

Core job: Compare original and new value.

Default view should show:

- Original value
- New value
- Percentage change
- Absolute difference
- Direction: increase/decrease/no change

Hide or remove:

- Salary presets
- Price presets
- Weight presets
- Revenue/expense/savings presets
- Generated summary
- Copy/share summary
- Formula section
- Large statistics grid

Advanced Options:

- Reverse calculation
- Percentage difference
- Show formula

Notes:

This tool should answer the result in seconds.

## 26. Grocery Calculator

Verdict: Keep, but simplify.

Core job: Calculate shopping total while making a list.

Default view should show:

- Item name
- Quantity
- Price
- Add item
- Shopping list
- Total
- Optional budget remaining

Hide or remove:

- Spending analytics
- Category dashboards
- Long history
- Generated summaries
- Excessive statistics

Advanced Options:

- Tax
- Discounts
- Budget
- Save list locally

Notes:

Consider renaming to "Shopping List Calculator" if the tool is more list-based than grocery-specific.

## 27. Unit Converter

Verdict: Keep.

Core job: Convert values between units.

Default view should show:

- Category
- From unit
- To unit
- Value
- Result

Hide or remove:

- Conversion history
- Favorites
- Multiple result grids
- Educational explanations above the converter

Advanced Options:

- Precision
- Swap units
- Common conversions

Notes:

This is an essential everyday utility.

## 28. QR Code Generator

Verdict: Keep.

Core job: Generate a QR code locally.

Default view should show:

- QR type
- Input field
- QR preview
- Download PNG/SVG
- Copy/download action

Hide or remove:

- Large styling panels
- Logo controls
- Analytics
- Preview explanation cards
- Rare QR formats from default view

Advanced Options:

- Colors
- Error correction
- Logo
- Size
- Wi-Fi/contact/payment types

Notes:

The default should be URL/text first.

## 29. Pomodoro Timer

Verdict: Keep.

Core job: Run a focus/break timer.

Default view should show:

- Focus minutes
- Short break minutes
- Long break minutes
- Sound toggle
- Quick presets: 25/5, 45/15, 50/10, 90/20
- Large timer
- Start
- Pause
- Reset
- Fullscreen

Hide or remove:

- Productivity dashboard
- Daily/weekly/monthly statistics
- Streak tracking
- Average sessions
- Target sessions
- Theme selector
- Manual mode buttons

Notes:

This should be a timer, not a productivity tracker.

## 30. Days Between Dates

Verdict: Keep.

Core job: Calculate days between dates.

Default view should show:

- Start date
- End date
- Total days
- Human-friendly duration

Top-level tabs to keep:

- Days Between Dates
- Age Calculator
- Countdown

Hide or remove:

- Project/trip/work presets
- Milestone tracking
- Generated summaries
- Copy/share results
- Analytics grids
- Hours/minutes cards from default view

Advanced Options:

- Business days
- Weekend days
- Include start date
- Hours
- Minutes

Notes:

Keep calculation accuracy very strong around leap years and date boundaries.

## 31. Timezone Matcher

Verdict: Keep.

Core job: Convert meeting time between timezones and find overlap.

Default view should show:

- Timezone A
- Timezone B
- Meeting time
- Converted time
- Best overlap window

Hide or remove:

- Country preset buttons
- Generated summary
- Copy/share meeting summary
- Best/good/last resort scoring
- Large overlap analytics
- Dashboard metrics

Advanced Options:

- Work start time
- Work end time
- Business hours only
- Add third timezone

Notes:

Timezone accuracy and DST handling are more important than UI complexity.

## 32. Challenge Generator

Verdict: Remove candidate.

Core job: Generate a random challenge or prompt.

Default view, if kept, should show:

- Category
- Generate challenge
- Result

Hide or remove:

- Tracking
- History
- Social sharing
- Excessive filters
- Statistics

Decision:

This is the weakest everyday utility in the current suite. Remove it from the main app unless Pocket Everyday intentionally wants a Fun section. If retained, move it under "More" or "Fun" and keep it very small.

## 33. Team Generator

Verdict: Keep.

Core job: Split names into random teams.

Default view should show:

- Names input
- Number of teams or team size
- Generate teams
- Result

Hide or remove:

- Large settings panels
- History
- Fairness scoring
- Share summaries
- Excessive randomization options

Advanced Options:

- Keep people apart/together
- Seeded randomization
- Copy teams

Notes:

Useful for classrooms, games, and work groups.

## 34. Random Decision Maker

Verdict: Keep, but simplify.

Core job: Pick one option randomly.

Default view should show:

- Options input
- Pick random
- Result

Hide or remove:

- Tournament modes
- Elimination rounds
- Long histories
- Share cards
- Dashboard metrics

Advanced Options:

- Wheel animation
- Weighted options
- Remove winner after pick

Notes:

This is a simple everyday tool and should stay simple.

## 35. Password Generator

Verdict: Keep.

Core job: Generate and copy a secure password.

Default view should show:

- Generated password
- Generate
- Copy
- Show/hide
- Length
- Uppercase toggle
- Lowercase toggle
- Number toggle
- Symbol toggle
- Exclude similar characters
- Strength indicator
- Simple, Strong, Maximum presets

Hide or remove:

- Website/email/banking/Wi-Fi/developer presets
- Security advice cards
- Diversity metrics
- Inspector metrics
- Large summary section

Advanced Options:

- Passphrase mode
- Separator
- Word count

Security requirements:

- Use Web Crypto API only.
- Do not use Math.random().
- Do not store generated passwords.
- Do not log passwords.

Notes:

This is an essential tool. Some configuration is expected, but the screen must remain compact.

---

# Home Page Recommendations

The home page should not feel like a wall of tools.

Recommended categories:

- Photos
- PDF
- Text
- Money
- Time
- Utilities
- Security
- More

Default home page should emphasize:

- Search
- Recently used tools
- Popular tools
- Clean category cards

Avoid:

- Showing every advanced category at once
- Long descriptions under every card
- Large marketing sections before the tools
- Incorrect tool counts

If Challenge Generator is removed, update all tool count copy from 35 to 34. If the recommended merges happen, update counts again.

## Suggested Public Tool Count Copy

If only Challenge Generator is removed:

"34 private, offline everyday tools."

If Challenge Generator is removed and two overlaps are merged:

"32 private, offline everyday tools."

Do not use "31 or 32" unless the registry actually matches that number.

---

# Priority Plan

## Phase 1: Reduce Visual Complexity

- Collapse every Advanced Options section by default.
- Remove dashboard/stat grids from default screens.
- Remove generated summaries unless the user clicks "Copy Summary" or "Show Summary."
- Hide empty panels before user input/upload.

## Phase 2: Fix Tool Overlap

- Decide whether Image Format Converter remains separate.
- Decide whether Black & White remains separate.
- Decide whether Challenge Generator is removed.
- Clarify Bill Splitter versus Trip Expense Tracker.

## Phase 3: Make Every Tool One-Screen First

Each default tool should fit the primary workflow above the fold on desktop and feel natural on mobile.

The basic workflow should not require reading instructions.

## Phase 4: QA for Everyday Use

Test each tool with:

- Empty input
- Invalid input
- Normal input
- Large input
- Mobile screen
- Keyboard-only navigation
- Offline mode
- Refresh/reload behavior

---

# Final Product Direction

Pocket Everyday should be a clean utility belt:

- Fast
- Private
- Offline
- Simple
- Useful in real life

The strongest tools are the ones that solve one problem without asking the user to understand technical settings. The app should feel less like a control panel and more like a set of pocket-sized actions.
