import {
  $,
  $all,
  debounce,
  flashAction,
  output,
  randomChoice,
  setText,
  statGrid,
  wordsFromText,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  const banks = {
    classic: "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum integer posuere erat ante venenatis dapibus aliquet curabitur blandit tempus porttitor".split(" "),
    product: "workspace privacy workflow dashboard preview offline export import instant polished simple focused reliable accessible responsive settings insight action secure fast clean modern helpful smart team project update share review launch plan create organize track progress".split(" "),
    dev: "component function schema payload request response token parser format module runtime cache local secure build deploy route hook config state query index service handler client server stream buffer queue worker plugin release version".split(" ")
  };
  const CLASSIC_OPENING = "Lorem ipsum dolor sit amet, consectetur adipiscing elit";
  // Pick words without repeating the previous one so text reads naturally.
  const pickWords = (bank, total, previous = "") => {
    const out = [];
    let last = previous;
    while (out.length < total) {
      let word = randomChoice(bank);
      if (word === last && bank.length > 1) continue;
      out.push(word);
      last = word;
    }
    return out;
  };
  const buildParagraph = (bank, total, isFirstClassic) => {
    const words = isFirstClassic ? CLASSIC_OPENING.replace(",", "").split(" ").slice(0, total) : [];
    words.push(...pickWords(bank, total - words.length, words[words.length - 1]));
    const sentences = [];
    let index = 0;
    while (index < words.length) {
      const remaining = words.length - index;
      let length = Math.min(remaining, 6 + Math.floor(Math.random() * 9));
      if (remaining - length > 0 && remaining - length < 4) length = remaining;
      const sentence = words.slice(index, index + length);
      if (sentence.length > 7) sentence[Math.floor(sentence.length / 2) - 1] += ",";
      sentence[0] = sentence[0].charAt(0).toUpperCase() + sentence[0].slice(1);
      sentences.push(`${sentence.join(" ")}.`);
      index += length;
    }
    if (isFirstClassic && total >= 8) {
      sentences[0] = sentences[0].replace(/^Lorem ipsum dolor sit amet consectetur/, "Lorem ipsum dolor sit amet, consectetur");
    }
    return sentences.join(" ");
  };
  const run = () => {
    const count = Math.max(1, Math.min(20, Number($("#li-count", root).value) || 1));
    const words = Math.max(5, Math.min(200, Number($("#li-words", root).value) || 20));
    const tone = $("#li-tone", root).value;
    const bank = banks[tone] || banks.classic;
    const paragraphs = Array.from({ length: count }, (_, index) => buildParagraph(bank, words, index === 0 && bank === banks.classic));
    const format = $("#li-format", root).value;
    const outputValue = format === "html"
      ? paragraphs.map((item) => `<p>${item}</p>`).join("\n")
      : format === "list"
        ? paragraphs.map((item) => `- ${item}`).join("\n")
        : paragraphs.join("\n\n");
    $("#li-stats", root).innerHTML = statGrid([["Paragraphs", String(count)], ["Words", String(wordsFromText(outputValue).length)], ["Characters", String(outputValue.length)]]);
    setText("#li-output", outputValue, root);
  };
  $("#li-run", root).addEventListener("click", () => {
    flashAction($("#li-run", root));
    run();
  });
  $all("input,select", root).forEach((element) => element.addEventListener("input", debounce(run)));
  run();
};

export default init;
