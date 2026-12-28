// Searching and sorting the list on the front page. The list is rendered in
// full by the build, so this only hides and reorders what is already there, and
// a visitor without scripts still gets every package.

const form = document.querySelector<HTMLFormElement>("[data-package-filter]");
const list = document.querySelector<HTMLElement>("[data-package-list]");
const empty = document.querySelector<HTMLElement>("[data-package-none]");

if (form && list) {
  const query = form.querySelector<HTMLInputElement>('input[type="search"]');
  const order = form.querySelector<HTMLSelectElement>("select");
  const items = [...list.querySelectorAll<HTMLElement>(":scope > li")];

  // Every word has to occur somewhere in the name, the description, or the
  // topics, in any order.
  const filter = () => {
    const words = (query?.value ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const item of items) {
      const text = item.dataset.search ?? "";
      const matches = words.every((word) => text.includes(word));
      item.hidden = !matches;
      if (matches) shown++;
    }
    if (empty) empty.hidden = shown > 0;
  };

  const byName = (a: HTMLElement, b: HTMLElement) =>
    (a.dataset.name ?? "").localeCompare(b.dataset.name ?? "");

  // Largest first, and by name among equals so that the order is the same
  // every time.
  const byNumber = (key: string) => (a: HTMLElement, b: HTMLElement) =>
    Number(b.dataset[key]) - Number(a.dataset[key]) || byName(a, b);

  const orders: Record<string, (a: HTMLElement, b: HTMLElement) => number> = {
    downloads: byNumber("downloads"),
    released: byNumber("released"),
    stars: byNumber("stars"),
    name: byName,
  };

  const sort = () => {
    const compare = orders[order?.value ?? ""];
    if (!compare) return;
    // Appending a node that is already in the list moves it.
    list.append(...items.sort(compare));
  };

  query?.addEventListener("input", filter);
  order?.addEventListener("change", sort);
  // Enter in the search field would otherwise reload the page.
  form.addEventListener("submit", (event) => event.preventDefault());

  // A search can be linked to: /?q=json.
  const linked = new URLSearchParams(location.search).get("q");
  if (query && linked) query.value = linked;

  // Also covers a field the browser restored on the way back to the page.
  filter();
  sort();
}
