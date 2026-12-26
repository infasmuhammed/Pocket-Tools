import { cleaner, documentNotes, documentAllowed } from "../cleaner.js?v=689d4c7ecb";
import { clean, scan } from "../pdf-details.js?v=f73db914d0";

const init = cleaner({
  id: "pc",
  thing: "PDF",
  things: "PDFs",
  done: "The pages look the same.",
  zip: "clean-pdfs.zip",
  scan,
  clean,
  notes: documentNotes,
  allowed: documentAllowed,
});

export default init;
