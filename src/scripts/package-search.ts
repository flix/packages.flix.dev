// The search results on /search/. The build renders every package into the
// page, out of view, so this only hides the ones that do not match the query in
// the address, puts the rest in order of relevance, and shows the result. With
// no query there is nothing to do: the page itself sends the visitor on to the
// list of all packages.

const list = document.querySelector<HTMLElement>("[data-package-results]");
const query = new URLSearchParams(location.search).get("q")?.trim() ?? "";

if (list && query) {
  const words = query.toLowerCase().split(/\s+/);
  const items = [...list.querySelectorAll<HTMLElement>(":scope > li")];

  const name = (item: HTMLElement) => item.dataset.name ?? "";
  const downloads = (item: HTMLElement) => Number(item.dataset.downloads);

  // How well a package answers the query. A word counts for most when it is
  // the name of the repository, then when it is part of that name, then when it
  // is part of the owner's, and for least when it only occurs in the
  // description or the topics.
  const score = (item: HTMLElement) => {
    const id = name(item);
    const repo = id.slice(id.indexOf("/") + 1);
    let total = 0;
    for (const word of words) {
      total += repo === word ? 4 : repo.includes(word) ? 3 : id.includes(word) ? 2 : 1;
    }
    return total;
  };

  // Every word has to occur somewhere in the name, the description, or the
  // topics, in any order.
  const found = items.filter((item) => {
    const text = item.dataset.search ?? "";
    const matches = words.every((word) => text.includes(word));
    item.hidden = !matches;
    return matches;
  });

  // Most relevant first, then most downloaded, then by name so that the order
  // is the same every time. Appending a node that is already in the list moves
  // it.
  found.sort(
    (a, b) => score(b) - score(a) || downloads(b) - downloads(a) || name(a).localeCompare(name(b)),
  );
  list.append(...found);

  const heading = document.querySelector<HTMLElement>("[data-search-heading]");
  const count = document.querySelector<HTMLElement>("[data-search-count]");
  const input = document.querySelector<HTMLInputElement>('form[role="search"] input[type="search"]');

  if (heading) heading.textContent = `Search Results for '${query}'`;
  document.title = `'${query}' | Flix Packages`;
  if (count) {
    count.textContent =
      found.length === 0
        ? `No packages match '${query}'.`
        : found.length === 1
          ? "1 package"
          : `${found.length} packages`;
  }
  // The field starts out empty on every load; it should say what was searched.
  if (input) input.value = query;

  const results = document.querySelector<HTMLElement>("[data-search-results]");
  if (results) results.hidden = false;
}
