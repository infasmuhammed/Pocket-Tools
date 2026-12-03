import {
  $,
  base64UrlDecode,
  flashAction,
  resultGrid,
  setActiveAction,
  setText,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  const run = () => {
    try {
      const parts = $("#jwt-input", root).value.trim().split(".");
      if (parts.length < 2) throw new Error("JWT should contain at least header and payload segments.");
      const segment = (index, name) => {
        try {
          const value = JSON.parse(base64UrlDecode(parts[index] || ""));
          if (value && typeof value === "object") return value;
        } catch { /* reported below */ }
        throw new Error(`Invalid JWT: the ${name} isn't base64url-encoded JSON.`);
      };
      const header = segment(0, "header");
      const payload = segment(1, "payload");
      const now = Math.floor(Date.now() / 1000);
      const expires = payload.exp ? new Date(payload.exp * 1000) : null;
      const issued = payload.iat ? new Date(payload.iat * 1000) : null;
      const notBefore = payload.nbf ? new Date(payload.nbf * 1000) : null;
      $("#jwt-status", root).className = "status-line";
      $("#jwt-status", root).innerHTML = `<strong>Decoded</strong> Signature is shown but not verified.`;
      $("#jwt-claims", root).innerHTML = resultGrid([
        ["Algorithm", header.alg || "-"],
        ["Type", header.typ || "-"],
        ["Expires", expires ? (payload.exp < now ? "Expired" : expires.toLocaleString()) : "-"],
        ["Subject", payload.sub || payload.name || "-"]
      ]);
      setText("#jwt-header", JSON.stringify(header, null, 2), root);
      setText("#jwt-payload", JSON.stringify({
        ...payload,
        ...(expires ? { expLocal: expires.toString() } : {}),
        ...(issued ? { iatLocal: issued.toString() } : {}),
        ...(notBefore ? { nbfLocal: notBefore.toString() } : {})
      }, null, 2), root);
      setText("#jwt-signature", parts[2] || "(no signature segment)", root);
    } catch (error) {
      $("#jwt-status", root).className = "status-line error";
      $("#jwt-status", root).textContent = error.message;
      $("#jwt-claims", root).innerHTML = "";
      setText("#jwt-header", "", root);
      setText("#jwt-payload", "Invalid JWT. This tool decodes only; it does not verify signatures.", root);
      setText("#jwt-signature", "", root);
    }
  };
  $("#jwt-decode", root).addEventListener("click", () => {
    setActiveAction(root, "#jwt-decode", ["#jwt-decode"]);
    run();
  });
  $("#jwt-clear", root).addEventListener("click", () => {
    flashAction($("#jwt-clear", root));
    $("#jwt-input", root).value = "";
    run();
  });
  $("#jwt-input", root).addEventListener("input", run);
  run();
};

export default init;
