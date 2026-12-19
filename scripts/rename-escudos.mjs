import fs from "node:fs";

const { m } = JSON.parse(fs.readFileSync("public/municipis.json", "utf8"));
const dir = "public/escudos";

for (const f of fs.readdirSync(dir)) {
  const x = /^(\d{1,3})\.(\w+)$/.exec(f);        // solo nombres por índice (0–946)
  if (!x) continue;                               // ignora los que ya tienen código
  const mun = m[+x[1]];
  if (!mun) { console.warn("sin municipio para", f); continue; }
  fs.renameSync(`${dir}/${f}`, `${dir}/${mun[7]}.${x[2]}`);
  console.log(f, "→", `${mun[7]}.${x[2]}`);
}