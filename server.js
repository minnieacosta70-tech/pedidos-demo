const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = __dirname;
const PORT = process.env.PORT || 10000;
const PASSWORD = process.env.APP_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
const COOKIE_NAME = "pedidos_demo_session";
const MAX_AGE = 365 * 24 * 60 * 60;

if (!PASSWORD || !SESSION_SECRET) {
  console.error("Faltan APP_PASSWORD y SESSION_SECRET en las variables de entorno.");
  process.exit(1);
}

const b64 = value => Buffer.from(value).toString("base64url");
const sign = value => crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("base64url");

function validSession(req) {
  const raw = (req.headers.cookie || "").split(";").map(x => x.trim()).find(x => x.startsWith(COOKIE_NAME + "="));
  if (!raw) return false;
  let token;
  try { token = decodeURIComponent(raw.slice(COOKIE_NAME.length + 1)); } catch { return false; }
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  const expected = sign(payload);
  const a = Buffer.from(signature), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try { return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).exp > Date.now(); }
  catch { return false; }
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Cache-Control": "no-store", ...headers });
  res.end(body);
}

const loginPage = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#fff"><title>Acceso · Pedidos DEMO</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f6f8;font-family:Arial,sans-serif;color:#111}.panel{width:min(88%,390px);padding:30px 24px;background:#fff;border-radius:22px;box-shadow:0 8px 32px #0001;text-align:center}h1{font-size:25px;margin:0 0 10px}p{color:#626975;margin:0 0 24px}input{width:100%;height:54px;border:1px solid #cfd4dc;border-radius:12px;padding:0 14px;font-size:18px}button{width:100%;height:54px;margin-top:14px;border:0;border-radius:28px;background:#176b65;color:#fff;font-size:18px;font-weight:700}#error{min-height:22px;margin-top:12px;color:#b42318;font-size:14px}</style></head><body><main class="panel"><h1>Pedidos DEMO</h1><p>Introduce la contraseña para continuar.</p><form id="f"><input id="pw" type="password" autocomplete="current-password" placeholder="Contraseña" required><button>Entrar</button><div id="error" role="alert"></div></form></main><script>const f=document.getElementById('f'),p=document.getElementById('pw'),e=document.getElementById('error');f.addEventListener('submit',async ev=>{ev.preventDefault();e.textContent='';const b=f.querySelector('button');b.disabled=true;b.textContent='Verificando…';try{const r=await fetch('/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:p.value})});if(r.ok)location.replace('/');else{e.textContent='Contraseña incorrecta';p.select()}}catch{e.textContent='No se pudo verificar. Inténtalo de nuevo.'}finally{b.disabled=false;b.textContent='Entrar'}});</script></body></html>`;

const types = {".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".webmanifest":"application/manifest+json",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".svg":"image/svg+xml",".ico":"image/x-icon",".mp3":"audio/mpeg",".wav":"audio/wav",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};

http.createServer((req,res)=>{
  const url = new URL(req.url,"http://localhost");
  if(url.pathname==="/auth/login" && req.method==="POST"){
    let body="";
    req.on("data",chunk=>{body+=chunk;if(body.length>4096){send(res,413,"Payload too large");req.destroy()}});
    req.on("end",()=>{
      try{
        const supplied=JSON.parse(body).password||"";
        const a=Buffer.from(supplied),b=Buffer.from(PASSWORD);
        if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return send(res,401,"Unauthorized");
        const payload=b64(JSON.stringify({exp:Date.now()+MAX_AGE*1000}));
        const token=payload+"."+sign(payload);
        return send(res,200,"OK",{"Set-Cookie":COOKIE_NAME+"="+encodeURIComponent(token)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+MAX_AGE,"Content-Type":"text/plain; charset=utf-8"});
      }catch{return send(res,400,"Bad request")}
    });
    return;
  }
  if(!validSession(req))return send(res,200,loginPage,{"Content-Type":"text/html; charset=utf-8"});
  let requested;
  try{requested=decodeURIComponent(url.pathname==="/" ? "/index.html" : url.pathname)}catch{return send(res,400,"Bad request")}
  const file=path.resolve(ROOT,"."+requested);
  if(!file.startsWith(ROOT+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return send(res,404,"Not found");
  res.writeHead(200,{"Content-Type":types[path.extname(file).toLowerCase()]||"application/octet-stream","Cache-Control":"no-cache"});
  fs.createReadStream(file).pipe(res);
}).listen(PORT,"0.0.0.0",()=>console.log("Pedidos DEMO protegido en puerto "+PORT));
