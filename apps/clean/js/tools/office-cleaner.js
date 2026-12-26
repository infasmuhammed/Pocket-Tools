import { cleaner, documentNotes, documentAllowed } from "../cleaner.js?v=689d4c7ecb";
import { clean, scan } from "../office-details.js?v=e2e6b5756c";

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
