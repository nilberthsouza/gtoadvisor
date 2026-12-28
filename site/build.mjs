// Builds the GitHub Pages site: `node site/build.mjs`. No dependencies.
// Each file in src/pages and src/posts starts with one JSON comment line holding its metadata.
/* global console */
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const site = dirname(fileURLToPath(import.meta.url));
const src = join(site, "src");
const out = join(site, "dist");

const REPOS = {
  advisor: "https://github.com/nilberthsouza/gtoadvisor",
  engine: "https://github.com/nilberthsouza/gtoadvisor-engine",
};
const MENU = [
  ["advisor", "Advisor", "advisor.html"],
  ["engine", "Engine", "engine.html"],
  ["blog", "Blog", "blog.html"],
  ["contribua", "Contribua", "contribua.html"],
];
const PRODUCTS = { advisor: "Advisor", engine: "Engine", guias: "Guias passo a passo", valuenet: "Poker value net" };

function read(folder) {
  return readdirSync(join(src, folder))
    .filter((name) => name.endsWith(".html"))
    .sort()
    .map((name) => {
      const text = readFileSync(join(src, folder, name), "utf8").replace(/\r\n/g, "\n");
      const match = /^<!--(\{.*\})-->\n/.exec(text);
      if (!match) throw new Error(`${folder}/${name}: missing metadata line`);
      return { name, meta: JSON.parse(match[1]), body: text.slice(match[0].length) };
    });
}

function layout({ title, description, section, root, body }) {
  const links = MENU.map(
    ([id, label, href]) =>
      `<a href="${root}${href}"${id === section ? ' aria-current="page"' : ""}>${label}</a>`,
  ).join("");
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
<header><div class="wrap bar">
<a class="brand" href="${root}index.html"><img src="${root}icon.svg" alt="" width="28" height="28">GTOAdvisor</a>
<nav aria-label="Principal">${links}</nav>
</div></header>
<main id="conteudo" class="wrap">
${body}
</main>
<footer><div class="wrap">
<p>Projeto independente, sem vínculo com outras ferramentas de poker. Os ranges de exemplo são ilustrativos e não são saída de solver.</p>
<p><a href="${REPOS.advisor}">Código do Advisor</a> · <a href="${REPOS.engine}">Código do Engine</a></p>
</div></footer>
<script src="${root}releases.js" defer></script>
</body>
</html>
`;
}

const pages = read("pages");
const posts = read("posts").map((post) => ({ ...post, slug: post.name.replace(/\.html$/, "") }));

const cards = (product) =>
  `<ol class="posts">${posts
    .filter((post) => post.meta.product === product)
    .map(
      (post) =>
        `<li><a href="posts/${post.slug}.html">${post.meta.title}</a><p>${post.meta.description}</p></li>`,
    )
    .join("")}</ol>`;

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "posts"), { recursive: true });
mkdirSync(join(out, "img"), { recursive: true });

for (const page of pages) {
  const body = page.body.replace(/\{\{posts:(advisor|engine|guias|valuenet)\}\}/g, (_, product) => cards(product));
  writeFileSync(join(out, page.name), layout({ ...page.meta, root: "", body }));
}

for (const post of posts) {
  const siblings = posts.filter((other) => other.meta.product === post.meta.product);
  const at = siblings.indexOf(post);
  const step = (other, label) =>
    other ? `<a href="${other.slug}.html"><small>${label}</small>${other.meta.title}</a>` : "<span></span>";
  const body = `<article>
<p class="crumb"><a href="../blog.html">Blog</a> / ${PRODUCTS[post.meta.product]} / ${at + 1} de ${siblings.length}</p>
<h1>${post.meta.title}</h1>
<p class="lede">${post.meta.description}</p>
${post.body.replace(/src="img\//g, 'src="../img/')}
<nav class="pager" aria-label="Outros posts">${step(siblings[at - 1], "Anterior")}${step(siblings[at + 1], "Próximo")}</nav>
</article>`;
  writeFileSync(
    join(out, "posts", `${post.slug}.html`),
    layout({
      title: `${post.meta.title} · GTOAdvisor`,
      description: post.meta.description,
      section: "blog",
      root: "../",
      body,
    }),
  );
}

cpSync(join(src, "style.css"), join(out, "style.css"));
cpSync(join(src, "releases.js"), join(out, "releases.js"));
cpSync(join(site, "..", "app-icon.svg"), join(out, "icon.svg"));
cpSync(join(site, "..", "docs", "screenshots"), join(out, "img"), { recursive: true });
cpSync(join(src, "img"), join(out, "img"), { recursive: true });

console.log(`${pages.length} pages and ${posts.length} posts written to ${out}`);
