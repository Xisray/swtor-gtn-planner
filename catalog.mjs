// Cache compact mission observations at build time. GTN stays client-side.
import { mkdir, writeFile } from "node:fs/promises";
const root = "https://swtor.jedipedia.net/";
async function read(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.text();
    } catch {}
  }
  throw Error(url);
}
const html = await read(root + "en/crew-skills");
const versions = JSON.parse(html.match(/"craftingPatches":(\[[^\]]+\])/)[1]);
const patch = versions.at(-1);
if (!/^[\da-z.]+$/.test(patch)) throw Error("Bad patch");
const rewards = {},
  names = {},
  icons = {};
for (const skill of "treasure-hunting investigation diplomacy underworld-trading archaeology bioanalysis scavenging slicing".split(
  " ",
)) {
  const d = JSON.parse(
    await read(
      root +
        "ajax/getCraftingMissionRewards.php?patch=" +
        patch +
        "&lang=en&skill=" +
        skill,
    ),
  );
  if (d.patch !== patch || d.schema !== 2 || d.skill !== skill)
    throw Error(skill);
  for (const [id, item] of Object.entries(d.items)) {
    names[id] = item.name;
    if (item.icon) icons[id] = item.icon;
  }
  Object.assign(rewards, d.missions);
}
// The profession-specific descriptions include grades absent from recipes.
const grades = {},
  types = {};
for (const skill of [
  "artifice",
  "synthweaving",
  "armormech",
  "armstech",
  "cybertech",
  "biochem",
]) {
  const url =
    root +
    "ajax/getCraftingMaterials.php?patch=" +
    patch +
    "&lang=en&skill=" +
    skill;
  const d = JSON.parse(await read(url));
  if (
    d.schema !== 1 ||
    d.patch !== patch ||
    d.skill !== skill ||
    !Array.isArray(d.materials)
  )
    throw Error(skill);
  for (const item of d.materials) {
    if (typeof item.id !== "string") throw Error("Invalid material ID");
    const grade = item.description?.match(/^\s*Grade\s+(\d+)\b/i);
    const kind = item.description
      ?.match(/^(?:Grade|Tier)\s+\d+(?:\s*&\s*\d+)?\s+([^.\n\r]+)/i)?.[1]
      ?.trim();
    if (kind) types[item.id] = kind;
    if (grade) grades[item.id] = Number(grade[1]);
    if (item.icon) icons[item.id] ??= item.icon;
  }
}
console.log(Object.keys(grades).length, "material grades");
await mkdir("public/data", { recursive: true });
await writeFile(
  "public/data/catalog.json",
  JSON.stringify({ patch, rewards, names, icons, grades, types }),
);
console.log(patch, Object.keys(rewards).length, "observations");
