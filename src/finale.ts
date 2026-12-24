export interface Champion {
  title: string;
  unit: string;            // "municipis" o "comarques"
  total: number;
  name: string;
  emblem: string;          // URL del escudo
  territories: number;
  battles: number;
  population: number;
  massacres: number;
  doubles: number;
  buttons: string;         // HTML de los botones actuales de fin(), con sus mismos id
}

const num = (n: number) => n.toLocaleString("ca-ES");
const stat = (v: number, label: string) => `<div><dd>${num(v)}</dd><dt>${label}</dt></div>`;

export const championCard = (c: Champion) => `<div class="vs-end champ">
<p class="champ-k">${c.title}</p>
<img class="champ-emb" src="${c.emblem}" alt="">
<h2 class="champ-name${c.name.length > 16 ? " long" : ""}">${c.name}</h2>
<p class="champ-score"><b>${num(c.territories)}</b><span>de ${num(c.total)} ${c.unit}</span></p>
<dl class="champ-stats">${stat(c.battles, "batalles")}${stat(c.population, "habitants")}${c.massacres < 0 ? "" : stat(c.massacres, "massacres") + stat(c.doubles, "dobles")}</dl>
<div class="champ-btns">${c.buttons}</div>
</div>`;