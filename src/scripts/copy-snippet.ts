// The copy buttons of the snippets. A button is rendered hidden and shown from
// here, so that it is only there when it can do something: with scripts on, and
// in a browser that lets a page write to the clipboard.

const LABEL = "Copy to clipboard";
const DONE = "Copied";

if (navigator.clipboard) {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
    const code = button.parentElement?.querySelector("pre");
    if (!code) continue;
    button.hidden = false;

    const label = (text: string) => {
      button.title = text;
      button.setAttribute("aria-label", text);
    };

    let reset: number | undefined;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code.textContent ?? "");
      } catch {
        // Refused by the browser. Nothing was copied, so nothing is claimed.
        return;
      }
      // The tick, for a moment, is the sign that it worked. The stylesheet
      // swaps the icon on this attribute.
      button.dataset.copied = "";
      label(DONE);
      window.clearTimeout(reset);
      reset = window.setTimeout(() => {
        delete button.dataset.copied;
        label(LABEL);
      }, 1500);
    });
  }
}
