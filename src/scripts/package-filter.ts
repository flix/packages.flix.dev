// Searching the columns on the front page. The build renders every package into
// every column and hides those past the column's limit, so this only changes
// which of the cards already there are shown, and a visitor without scripts
// still gets the top of each column.

const form = document.querySelector<HTMLFormElement>("[data-package-filter]");
const columns = document.querySelector<HTMLElement>("[data-package-columns]");
const empty = document.querySelector<HTMLElement>("[data-package-none]");

if (form && columns) {
  const query = form.querySelector<HTMLInputElement>('input[type="search"]');
  const lists = [...columns.querySelectorAll<HTMLElement>("[data-package-list]")].map((list) => ({
    limit: Number(list.dataset.limit),
    items: [...list.querySelectorAll<HTMLElement>(":scope > li")],
  }));

  // Every word has to occur somewhere in the name, the description, or the
  // topics, in any order. A column shows the first of its cards that match, up
  // to its limit, so a search reaches the packages the column otherwise leaves
  // out.
  const filter = () => {
    const words = (query?.value ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const { limit, items } of lists) {
      let room = limit;
      for (const item of items) {
        const text = item.dataset.search ?? "";
        const show = room > 0 && words.every((word) => text.includes(word));
        item.hidden = !show;
        if (show) {
          room--;
          shown++;
        }
      }
    }
    // Every column holds the same packages, so they come up empty together.
    columns.hidden = shown === 0;
    if (empty) empty.hidden = shown > 0;
  };

  query?.addEventListener("input", filter);
  // Enter in the search field would otherwise reload the page.
  form.addEventListener("submit", (event) => event.preventDefault());

  // A search can be linked to: /?q=json.
  const linked = new URLSearchParams(location.search).get("q");
  if (query && linked) query.value = linked;

  // Also covers a field the browser restored on the way back to the page.
  filter();
}
