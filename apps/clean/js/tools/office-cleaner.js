import { cleaner, documentNotes, documentAllowed } from "../cleaner.js?v=0a1c4c6977";
import { clean, scan } from "../office-details.js?v=dfba0177fe";

const init = cleaner({
  id: "oc",
  thing: "file",
  things: "Word, Excel or PowerPoint files",
  done: "The rest of the document is unchanged.",
  zip: "clean-documents.zip",
  scan,
  clean,
  notes: documentNotes,
  allowed: documentAllowed,
});

export default init;
