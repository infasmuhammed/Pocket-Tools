import { cleaner } from "../cleaner.js?v=f10d1b7d42";
import { MetadataError, clean, scan } from "../metadata.js?v=2834444a90";

const AI_NOTE = "This removes the AI label data in the file, but a site may still label the picture, because some AI pictures carry an invisible watermark in the image itself, which this tool does not touch. If a site asks you to say a picture is AI-made, please do.";
const OWNER_NOTE = "This file names an author or copyright owner. If the picture is not yours, keep those details: removing them can be against the law.";
const isCredit = (item) => ["artist", "copyright"].includes(item.key);

async function opens(blob) {
  try { (await createImageBitmap(blob)).close(); return true; } catch { return false; }
}

const init = cleaner({
  id: "ic",
  thing: "picture",
  things: "pictures",
  done: "The picture quality is unchanged.",
  zip: "clean-pictures.zip",
  scan,
  clean,
  notes: (items, kept) => [
    ...(items.some((item) => item.group === "ai") ? [AI_NOTE] : []),
    ...(items.some(isCredit) && !kept.credit ? [OWNER_NOTE] : []),
  ],
  allowed: (item, kept) => (kept.credit && isCredit(item)) || (kept.taken && item.key === "taken"),
  async check(before, after) {
    if (await opens(before) && !(await opens(after))) throw new MetadataError("The cleaned picture did not open, so it was thrown away. Please report this.");
  },
});

export default init;
