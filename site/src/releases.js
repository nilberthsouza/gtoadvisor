// Lists the published GitHub releases in every element that names a repository.
// Without releases, or without the API, the text already in the page stays.
/* global document, fetch */
for (const box of document.querySelectorAll("[data-releases]")) {
  fetch(`https://api.github.com/repos/nilberthsouza/${box.dataset.releases}/releases`)
    .then((response) => (response.ok ? response.json() : []))
    .then((releases) => {
      const published = releases.filter((release) => !release.draft);
      if (published.length === 0) return;
      box.replaceChildren(
        ...published.map((release) => {
          const item = document.createElement("div");
          item.className = "release";
          const title = document.createElement("h3");
          const link = document.createElement("a");
          link.href = release.html_url;
          link.textContent = release.name || release.tag_name;
          title.append(link);
          const date = document.createElement("p");
          date.textContent = new Date(release.published_at).toLocaleDateString("pt-BR");
          const files = document.createElement("ul");
          for (const asset of release.assets) {
            const line = document.createElement("li");
            const download = document.createElement("a");
            download.href = asset.browser_download_url;
            download.textContent = `${asset.name} (${(asset.size / 1048576).toFixed(1)} MB)`;
            line.append(download);
            files.append(line);
          }
          item.append(title, date, files);
          return item;
        }),
      );
    })
    .catch(() => {});
}
