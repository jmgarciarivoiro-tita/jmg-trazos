// Scripts que corren antes de que React arranque (se inyectan en <head>).
// 1) Aplica el tema guardado para evitar el parpadeo.
// 2) Si después de un deploy el navegador pide archivos de la versión anterior (ChunkLoadError),
//    recarga una sola vez para traer la versión nueva.
export const SCRIPT_TEMA = `try{var t=localStorage.getItem("tema")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}`;

export const SCRIPT_RECARGA = `(function(){function v(m){return /ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to fetch dynamically imported module/i.test(String(m||""))}
function r(){try{if(sessionStorage.getItem("recargado"))return;sessionStorage.setItem("recargado","1")}catch(e){}location.reload()}
addEventListener("error",function(e){if(v(e.message)||(e.target&&e.target.tagName==="SCRIPT"&&(e.target.src||"").indexOf("/_next/static")>=0))r()},true);
addEventListener("unhandledrejection",function(e){if(v(e.reason&&(e.reason.message||e.reason)))r()});
addEventListener("load",function(){setTimeout(function(){try{sessionStorage.removeItem("recargado")}catch(e){}},10000)})})();`;
