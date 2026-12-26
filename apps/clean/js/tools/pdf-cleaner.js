import { cleaner, documentNotes, documentAllowed } from "../cleaner.js?v=0a1c4c6977";
import { clean, scan } from "../pdf-details.js?v=7a49e50e4c";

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
