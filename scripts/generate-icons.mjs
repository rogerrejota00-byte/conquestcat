import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const iconsDir=path.join(root,"public","icons");
const source=path.join(iconsDir,"icon.png");
const bg={r:20,g:25,b:26,alpha:1};

const targets=[
  ["icon-192.png",192,0],
  ["icon-512.png",512,0],
  ["icon-maskable-512.png",512,0.15],
  ["apple-touch-icon.png",180,0.03],
];

if(!fs.existsSync(source))throw new Error(`Falta ${path.relative(root,source)}`);

for(const [file,size,pad] of targets){
  const inner=Math.round(size*(1-pad*2));
  const icon=await sharp(source)
    .resize(inner,inner,{fit:"contain",background:bg})
    .png()
    .toBuffer();
  await sharp({create:{width:size,height:size,channels:3,background:bg}})
    .composite([{input:icon,gravity:"center"}])
    .png()
    .toFile(path.join(iconsDir,file));
  console.log(`${file} (${size}x${size})`);
}