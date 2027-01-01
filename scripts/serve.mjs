// Local-only static preview, no proxy or external backend. Node.js standard library.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, sep, extname } from "node:path";
const root = resolve(fileURLToPath(new URL("../dist/", import.meta.url)));
const config=JSON.parse(await readFile(new URL("../vercel.json",import.meta.url),"utf8"));
const headers=Object.fromEntries(config.headers[0].headers.map(h=>[h.key,h.value]));
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8"};
const port=Number(process.env.PORT||4173);
if(!Number.isInteger(port)||port<1||port>65535)throw Error("Invalid PORT");
createServer(async(req,res)=>{
  try {
    if(!["GET","HEAD"].includes(req.method)){res.writeHead(405,headers).end();return;}
    const url=new URL(req.url,"http://127.0.0.1"),path=decodeURIComponent(url.pathname).replace(/^\/+/, "");
    const file=resolve(root,path||"index.html");
    if(!file.startsWith(root+sep)||!mime[extname(file)]||!(await stat(file)).isFile()){res.writeHead(404,headers).end("Not found");return;}
    const body=await readFile(file);res.writeHead(200,{...headers,"Content-Type":mime[extname(file)],"Content-Length":body.byteLength});
    res.end(req.method==="HEAD"?undefined:body);
  }catch{res.writeHead(404,headers).end("Not found");}
}).listen(port,"127.0.0.1",()=>console.log("Timtamz Onchain Detective: http://127.0.0.1:"+port));
