import { cleaner, documentNotes } from "../cleaner.js?v=f10d1b7d42";
import { clean, scan } from "../media-details.js?v=4cd2d4fa47";

const init = cleaner({
  id: "vc",
  thing: "file",
  things: "videos or sound files",
  done: "The picture and sound are copied as they are.",
  zip: "clean-media.zip",
  read: { whole: false, maxMb: 4096 },
  scan,
  clean,
  notes: (items, kept) => documentNotes(items.filter((item) => !(kept.credit && item.key === "copyright"))),
  allowed: (item, kept) => (kept.title && item.key === "title") || (kept.credit && ["artist", "copyright"].includes(item.key)),
});

export default init;
