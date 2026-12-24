// Uso: node scripts/build-provincias.mjs ruta/provinces.json  (TopoJSON o GeoJSON)  ->  public/provincias.json
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
// código INE | nombre | comunidad | población aproximada en miles (revisar con el INE)
const INE=`01|Álava|País Vasco|338;02|Albacete|Castilla-La Mancha|388;03|Alicante|C. Valenciana|1993;04|Almería|Andalucía|760;05|Ávila|Castilla y León|160;06|Badajoz|Extremadura|666;07|Baleares|Islas Baleares|1232;08|Barcelona|Cataluña|5877;09|Burgos|Castilla y León|360;10|Cáceres|Extremadura|389;11|Cádiz|Andalucía|1258;12|Castellón|C. Valenciana|616;13|Ciudad Real|Castilla-La Mancha|492;14|Córdoba|Andalucía|772;15|A Coruña|Galicia|1129;16|Cuenca|Castilla-La Mancha|198;17|Girona|Cataluña|815;18|Granada|Andalucía|938;19|Guadalajara|Castilla-La Mancha|279;20|Gipuzkoa|País Vasco|731;21|Huelva|Andalucía|537;22|Huesca|Aragón|228;23|Jaén|Andalucía|621;24|León|Castilla y León|449;25|Lleida|Cataluña|450;26|La Rioja|La Rioja|323;27|Lugo|Galicia|325;28|Madrid|Comunidad de Madrid|7001;29|Málaga|Andalucía|1751;30|Murcia|Región de Murcia|1568;31|Navarra|Navarra|678;32|Ourense|Galicia|305;33|Asturias|Asturias|1009;34|Palencia|Castilla y León|159;35|Las Palmas|Canarias|1163;36|Pontevedra|Galicia|945;37|Salamanca|Castilla y León|327;38|S. C. de Tenerife|Canarias|1075;39|Cantabria|Cantabria|591;40|Segovia|Castilla y León|156;41|Sevilla|Andalucía|1967;42|Soria|Castilla y León|90;43|Tarragona|Cataluña|856;44|Teruel|Aragón|136;45|Toledo|Castilla-La Mancha|739;46|Valencia|C. Valenciana|2711;47|Valladolid|Castilla y León|525;48|Bizkaia|País Vasco|1160;49|Zamora|Castilla y León|167;50|Zaragoza|Aragón|986;51|Ceuta|Ceuta|83;52|Melilla|Melilla|86`;
// rutas marítimas (para que islas y ciudades autónomas puedan atacar y ser atacadas)
const SEA=[["07","08"],["07","46"],["07","03"],["35","38"],["35","11"],["38","21"],["51","11"],["52","29"],["52","04"]];

const src=JSON.parse(readFileSync(process.argv[2],"utf8"));
function features(){
  if(src.type==="FeatureCollection")return src.features.map(f=>({id:String(f.id??f.properties.cod_prov??f.properties.codigo),g:f.geometry}));
  const t=src.transform, obj=src.objects.provinces??src.objects.provincias??Object.values(src.objects)[0];
  const arcs=src.arcs.map(a=>{let x=0,y=0;return a.map(p=>t?[(x+=p[0])*t.scale[0]+t.translate[0],(y+=p[1])*t.scale[1]+t.translate[1]]:p)});
  const ring=r=>r.flatMap((i,n)=>{const a=i<0?[...arcs[~i]].reverse():arcs[i];return n?a.slice(1):a});
  return obj.geometries.map(g=>({id:String(g.id??g.properties.cod_prov),g:{type:g.type,coordinates:g.type==="Polygon"?g.arcs.map(ring):g.arcs.map(p=>p.map(ring))}}));
}
const F=features().map(f=>({code:f.id.padStart(2,"0"),polys:f.g.type==="Polygon"?[f.g.coordinates]:f.g.coordinates}));
// mín. y máx. por eje, sin Math.min(...) (revienta con cientos de miles de puntos)
function bounds(pts){return [0,1].map(i=>pts.reduce(([lo,hi],p)=>[Math.min(lo,p[i]),Math.max(hi,p[i])],[Infinity,-Infinity]))}
const all=F.flatMap(f=>f.polys.flat(3));
const lonlat=all.every((v,i)=>Math.abs(v)<=(i%2?90:180));
for(const f of F){
  const c=bounds(f.polys.flat(2)).map(([lo,hi])=>(lo+hi)/2);
  f.polys=f.polys.map(p=>p.map(r=>r.map(([x,y])=>{
    if(f.code==="51"||f.code==="52"){x=c[0]+(x-c[0])*5;y=c[1]+(y-c[1])*5}               // ampliadas para que se vean
    return lonlat?[x*Math.cos(40*Math.PI/180),-y]:[x,y]})));
}
// Canarias: escalada y situada abajo a la izquierda, rozando la línea divisoria
const isCan=f=>f.code==="35"||f.code==="38", isBal=f=>f.code==="07";
const pen=F.filter(f=>!isCan(f)&&!isBal(f)&&f.code!=="51"&&f.code!=="52");
const [[ax,bx],[ay,by]]=bounds((pen.length?pen:F.filter(f=>!isCan(f))).flatMap(f=>f.polys.flat(2)));
const can=F.filter(isCan);
if(can.length){
  const [[cx0,cx1],[cy0,cy1]]=bounds(can.flatMap(f=>f.polys.flat(2)));
  const z=.23*(bx-ax)/(cx1-cx0);
  const left=ax+.01*(bx-ax);
  const top=by-(cy1-cy0)*z*.25;
  for(const f of can)f.polys=f.polys.map(p=>p.map(r=>r.map(([x,y])=>[left+(x-cx0)*z,top+(y-cy0)*z])));
}
// Ceuta un poco más abajo y Melilla alineada a su misma altura
const ceuta=F.find(f=>f.code==="51"), melilla=F.find(f=>f.code==="52");
if(ceuta){
  const dy=.03*(by-ay);
  ceuta.polys=ceuta.polys.map(p=>p.map(r=>r.map(([x,y])=>[x,y+dy])));
  if(melilla){
    const cY=bounds(ceuta.polys.flat(2))[1], mY=bounds(melilla.polys.flat(2))[1];
    const mdy=(cY[0]+cY[1])/2-(mY[0]+mY[1])/2;
    melilla.polys=melilla.polys.map(p=>p.map(r=>r.map(([x,y])=>[x,y+mdy])));
  }
}
// Baleares: acercada ligeramente a la costa mediterránea para que la Península quede más centrada
for(const f of F.filter(isBal)){
  const dx=-.03*(bx-ax);
  f.polys=f.polys.map(p=>p.map(r=>r.map(([x,y])=>[x+dx,y])));
}
const [[minX,maxX],[minY,maxY]]=bounds(F.flatMap(f=>f.polys.flat(2)));
const k=6000/Math.max(maxX-minX,maxY-minY);
const rows=new Map(INE.split(";").map(r=>{const [c,n,a,p]=r.split("|");return [c,{n,a,p:+p*1000}]}));
const out=F.filter(f=>rows.has(f.code)).sort((a,b)=>a.code.localeCompare(b.code)), segs=new Map(), nb=out.map(()=>new Set());
const m=out.map((f,i)=>{
  let d="",best=0,cx=0,cy=0;
  for(const poly of f.polys)for(const r of poly){
    const q=r.map(([x,y])=>[Math.round((x-minX)*k),Math.round((y-minY)*k)]).filter((p,j,a)=>!j||p[0]!==a[j-1][0]||p[1]!==a[j-1][1]);
    if(q.length>1&&String(q[0])===String(q.at(-1)))q.pop();
    if(q.length<3)continue;
    d+=`M${q[0][0]} ${q[0][1]}`+q.slice(1).map((p,j)=>`l${p[0]-q[j][0]} ${p[1]-q[j][1]}`).join("")+"z";
    let area=0,sx=0,sy=0;
    q.forEach((p,j)=>{const n=q[(j+1)%q.length],w=p[0]*n[1]-n[0]*p[1];area+=w;sx+=(p[0]+n[0])*w;sy+=(p[1]+n[1])*w;
      const key=[String(p),String(n)].sort().join("|"),o=segs.get(key);
      if(o===undefined)segs.set(key,i);else if(o!==i){nb[i].add(o);nb[o].add(i)}});
    if(Math.abs(area)>best){best=Math.abs(area);cx=Math.round(sx/(3*area));cy=Math.round(sy/(3*area))}
  }
  const r=rows.get(f.code);
  return [r.n,r.a,r.p,d,cx,cy,null,f.code,cx,cy,0];
});
const at=c=>out.findIndex(f=>f.code===c);
for(const [a,b] of SEA){const i=at(a),j=at(b);if(i>=0&&j>=0){nb[i].add(j);nb[j].add(i)}}
m.forEach((r,i)=>r[6]=[...nb[i]]);
const files=existsSync("public/banderas")?readdirSync("public/banderas"):[];
const flags=Object.fromEntries(files.filter(f=>/^\d\d\.(svg|png|webp)$/.test(f)).map(f=>[f.slice(0,2),f]));
writeFileSync("public/provincias.json",JSON.stringify({m,flags}));
console.log(`${m.length}/52 provincias, ${Object.keys(flags).length} banderas. Sin vecinos: ${m.filter(r=>!r[6].length).map(r=>r[0]).join(", ")||"ninguna"}`);