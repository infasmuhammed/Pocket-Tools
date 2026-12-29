import { cleaner, documentNotes, documentAllowed } from "../cleaner.js?v=f10d1b7d42";
import { clean, scan } from "../pdf-details.js?v=bd876013a6";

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
