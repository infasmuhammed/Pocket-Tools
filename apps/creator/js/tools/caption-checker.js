import {
  $,
  $all,
  copyText,
  debounce,
  escapeHtml,
  setText,
} from "../core.js?v=c9e0eee19f";

const segmenter = new Intl.Segmenter();
const graphemes = (text) => [...segmenter.segment(text)].map((part) => part.segment);
const bytes = (text) => new TextEncoder().encode(text).length;
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|\p{Extended_Pictographic}[\u200D\u{1F3FB}-\u{1F3FF}]|\p{Regional_Indicator}|\u20E3/u;
const isEmoji = (part) => EMOJI.test(part);

// X makes links from full addresses and from names with a well-known ending.
const LINK = /https?:\/\/[^\s<>"]+|(?<![\p{L}\p{N}@._-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:com|org|net|io|co|in|app|dev|me|tv|ai|info|uk|us|de|fr|es|it|br|jp|ca|au|eu|shop|store|xyz|link|page|blog|gg|ly)(?![\p{L}\p{N}-])(?:\/[^\s<>"]*)?/giu;
const trimLink = (link) => link.replace(/[.,!?;:'")\]]+$/, "");
export const findLinks = (text) => [...text.matchAll(LINK)].map((match) => trimLink(match[0]));
const withoutLinks = (text) => text.replace(LINK, (link) => link.slice(trimLink(link).length));

// The ranges that count as 1 in X's own settings (twitter-text, config v3). Everything else counts as 2.
const LIGHT = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];
export function countX(text) {
  const clean = text.normalize("NFC");
  let total = findLinks(clean).length * 23;
  for (const part of graphemes(withoutLinks(clean))) {
    if (isEmoji(part)) { total += 2; continue; }
    for (const letter of part) total += LIGHT.some(([from, to]) => letter.codePointAt(0) >= from && letter.codePointAt(0) <= to) ? 1 : 2;
  }
  return total;
}
// Threads counts an emoji as its size in bytes.
export const countThreads = (text) => graphemes(text).reduce((sum, part) => sum + (isEmoji(part) ? bytes(part) : [...part].length), 0);
export const countBluesky = (text) => graphemes(text).length;
export const countMastodon = (text) => graphemes(withoutLinks(text)).length + findLinks(text).length * 23;
const countPlain = (text) => text.length;

export const findTags = (text) => [...withoutLinks(text).matchAll(/(?<![\p{L}\p{N}_&])[#＃]([\p{L}\p{M}\p{N}_\u200c\u200d]*[\p{L}\p{M}_][\p{L}\p{M}\p{N}_\u200c\u200d]*)/gu)].map((match) => match[1]);
const findMentions = (text) => [...withoutLinks(text).matchAll(/(?<![\p{L}\p{N}_.@])@[\p{L}\p{N}_][\p{L}\p{N}_.]*/gu)];

export const PLACES = [
  { id: "x", name: "X", limit: 280, count: countX, thread: true, about: "Links count as 23, emoji as 2. Paid accounts can write more." },
  { id: "threads", name: "Threads", limit: 500, count: countThreads, thread: true, tags: 1, links: 5, about: "Only the first hashtag works. An emoji counts as 4 or more." },
  { id: "bluesky", name: "Bluesky", limit: 300, count: countBluesky, thread: true },
  { id: "mastodon", name: "Mastodon", limit: 500, count: countMastodon, thread: true, about: "The usual limit. Some servers allow more. Links count as 23." },
  { id: "instagram", name: "Instagram", limit: 2200, count: countPlain, tags: 5, mentions: 20, about: "Instagram said in December 2025 that it is moving from 30 hashtags to 5." },
  { id: "tiktok", name: "TikTok", limit: 2200, count: countPlain, about: "The safe limit for videos. Some posts allow more." },
  { id: "linkedin", name: "LinkedIn", limit: 3000, count: countPlain },
  { id: "facebook", name: "Facebook", limit: 63206, count: countPlain, about: "Widely reported. Facebook does not publish a limit." },
  { id: "pinterest", name: "Pinterest description", limit: 500, count: countPlain },
  { id: "youtube-title", name: "YouTube title", limit: 100, count: countPlain, plain: true },
  { id: "youtube", name: "YouTube description", limit: 5000, count: countPlain, plain: true, tags: 60, allTags: true },
];

export function checkPlace(place, text) {
  const used = place.count(text);
  const problems = [];
  if (used > place.limit) problems.push(`Too long by ${(used - place.limit).toLocaleString("en")}.`);
  const tags = findTags(text).length;
  if (place.tags && tags > place.tags) {
    problems.push(place.allTags ? `${tags} hashtags. YouTube ignores all of them when there are more than ${place.tags}.`
      : place.tags === 1 ? `${tags} hashtags, but only the first one works.` : `${tags} hashtags, but the limit is ${place.tags}.`);
  }
  if (place.mentions && findMentions(text).length > place.mentions) problems.push(`More than ${place.mentions} mentions.`);
  if (place.links && new Set(findLinks(text)).size > place.links) problems.push(`More than ${place.links} links.`);
  if (place.plain && /[<>]/.test(text)) problems.push("YouTube does not allow < or >.");
  if (place.id === "youtube-title" && /\n/.test(text.trim())) problems.push("A title has only one line.");
  return { used, left: place.limit - used, problems };
}

// Cuts a long text into posts that fit, at the end of a paragraph, sentence or word if it can.
export function splitPosts(text, place, numbers = true) {
  const clean = text.trim().replace(/\r\n?/g, "\n");
  if (!clean) return [];
  if (place.count(clean) <= place.limit) return [clean];
  const cut = (room) => {
    const posts = [];
    let rest = graphemes(clean);
    while (rest.length) {
      let [low, high] = [1, rest.length];
      while (low < high) { // the longest start that fits
        const middle = Math.ceil((low + high) / 2);
        if (place.count(rest.slice(0, middle).join("").trimEnd()) <= room) low = middle; else high = middle - 1;
      }
      let end = low;
      // A link is counted as a whole, so half of one can look longer than all of it.
      if (end < rest.length) {
        const start = rest.slice(0, end).join("");
        const next = rest[end];
        const found = [/^[\s\S]*\n\n/, /^[\s\S]*[.!?।。！？…](?=\s)/, /^[\s\S]*\n/, /^[\s\S]*\s/]
          .map((pattern, i) => (pattern.exec(i === 1 || i === 3 ? start + (/\s/.test(next) ? next : "") : start)?.[0] ?? ""))
          .find((piece, i) => piece.trim() && graphemes(piece).length >= end * [0.5, 0.5, 0.5, 0][i]);
        if (found) end = Math.min(end, graphemes(found.trimEnd()).length);
      }
      posts.push(rest.slice(0, end).join("").trim());
      rest = graphemes(rest.slice(end).join("").trimStart());
    }
    return posts.filter(Boolean);
  };
  if (!numbers) return cut(place.limit);
  // " 12/12" needs room too, and the room depends on how many posts there are.
  for (let digits = 1; digits <= 4; digits += 1) {
    const posts = cut(place.limit - (2 + digits * 2));
    if (String(posts.length).length <= digits) return posts.map((post, i) => `${post} ${i + 1}/${posts.length}`);
  }
  return cut(place.limit);
}

const init = (root) => {
  let posts = [];
  const text = () => $("#cc-text", root).value;

  const thread = () => {
    const place = PLACES.find((item) => item.id === $("#cc-place", root).value);
    posts = splitPosts(text(), place, $("#cc-numbers", root).checked);
    $("#cc-posts", root).innerHTML = posts.map((post, i) => `<li><pre class="output cr-post">${escapeHtml(post)}</pre><div class="cr-row cr-middle"><button class="btn btn-secondary" type="button" data-post="${i}" aria-label="Copy post ${i + 1}">Copy</button><span class="muted small">${place.count(post)} of ${place.limit}</span></div></li>`).join("");
    setText("#cc-thread-note", !posts.length ? "Write something first." : posts.length === 1 ? `It fits in one ${place.name} post.` : `${posts.length} posts for ${place.name}.`, root);
  };

  const update = () => {
    const value = text();
    const words = value.trim() ? value.trim().split(/\s+/).length : 0;
    const tags = findTags(value).length;
    setText("#cc-total", `${countBluesky(value).toLocaleString("en")} characters, ${words.toLocaleString("en")} word${words === 1 ? "" : "s"}, ${tags} hashtag${tags === 1 ? "" : "s"}`, root);
    $("#cc-results", root).innerHTML = PLACES.map((place) => {
      const { used, left, problems } = checkPlace(place, value);
      const state = !value ? "" : problems.length ? problems.join(" ") : `Fits. ${left.toLocaleString("en")} left.`;
      return `<li data-place="${place.id}" data-ok="${!problems.length}"><strong>${escapeHtml(place.name)}</strong><span>${used.toLocaleString("en")} of ${place.limit.toLocaleString("en")}${state ? `. ${problems.length ? "⚠ " : "✓ "}${escapeHtml(state)}` : ""}</span>${place.about ? `<span class="muted small">${escapeHtml(place.about)}</span>` : ""}</li>`;
    }).join("");
    thread();
  };

  $("#cc-place", root).innerHTML = PLACES.filter((place) => place.thread).map((place) => `<option value="${place.id}">${place.name}</option>`).join("");
  $("#cc-text", root).addEventListener("input", debounce(update, 80));
  $all("#cc-place, #cc-numbers", root).forEach((element) => element.addEventListener("input", thread));
  $("#cc-copy", root).addEventListener("click", () => copyText(text(), $("#cc-text", root)));
  $("#cc-posts", root).addEventListener("click", (event) => {
    const button = event.target.closest("[data-post]");
    if (button) copyText(posts[Number(button.dataset.post)]);
  });
  update();
};

export default init;
