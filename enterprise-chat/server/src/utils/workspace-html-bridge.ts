import { FastifyReply, FastifyRequest } from 'fastify';
import { AUTH_COOKIE_NAME } from '../plugins/auth';

/**
 * When the desk SPA embeds enterprise HTML via iframe (?token=JWT), child assets
 * (css/js) load without the query string. Persist the JWT in a cookie for the
 * iframe browsing context on the enterprise origin.
 */
export function persistWorkspaceAuthCookie(request: FastifyRequest, reply: FastifyReply): void {
  const queryToken = (request.query as { token?: string } | undefined)?.token;
  if (typeof queryToken !== 'string' || !queryToken) return;
  reply.setCookie(AUTH_COOKIE_NAME, queryToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24,
    secure: (request.protocol || '').includes('https'),
  });
}

const BRIDGE_KIND = 'sally-html-workspace';

/** Injected into workspace HTML so the desk parent can query elements cross-origin. */
export function injectHtmlWorkspaceBridge(html: string, parentOrigin?: string): string {
  const origins = (parentOrigin || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const originJson = JSON.stringify(origins);
  const script = `<script data-sally-inject="html-workspace-bridge">(function(){
var KIND=${JSON.stringify(BRIDGE_KIND)};
var ALLOWED=${originJson};
function okOrigin(o){return ALLOWED.length===0||ALLOWED.indexOf(o)!==-1;}
function cssPath(el,root){
  if(!el||el===root.body)return 'body';
  if(el.id){try{return '#'+CSS.escape(el.id);}catch(e){return '#'+el.id;}}
  var segs=[],cur=el;
  while(cur&&cur!==root.documentElement){
    var part=cur.tagName.toLowerCase();
    if(cur.id){try{part='#'+CSS.escape(cur.id);}catch(e){part='#'+cur.id;}segs.unshift(part);break;}
    var p=cur.parentElement;
    if(p){var same=Array.prototype.filter.call(p.children,function(c){return c.tagName===cur.tagName;});
    if(same.length>1)part+=':nth-of-type('+(same.indexOf(cur)+1)+')';}
    segs.unshift(part);cur=p;
  }
  return segs.join(' > ');
}
function textOf(el){var t=(el.innerText||el.textContent||'').replace(/\\s+/g,' ').trim();return t.length>200?t.slice(0,200)+'…':t;}
function snippet(el){var h=(el.outerHTML||'').trim();return h.length>500?h.slice(0,500)+'…':h;}
function rectOf(el){
  var r=el.getBoundingClientRect();
  return {top:r.top,left:r.left,width:r.width,height:r.height};
}
window.addEventListener('message',function(ev){
  if(!okOrigin(ev.origin))return;
  var d=ev.data;
  if(!d||d.kind!==KIND||!d.action)return;
  var src=ev.source;
  if(d.action==='ping'){
    src.postMessage({kind:KIND,action:'ready',requestId:d.requestId},ev.origin);return;
  }
  if(d.action==='elementAt'){
    var doc=document;
    var el=doc.elementFromPoint(d.x,d.y);
    if(!el||el===doc.documentElement||el===doc.body){
      src.postMessage({kind:KIND,action:'elementAt',requestId:d.requestId,payload:null},ev.origin);return;
    }
    src.postMessage({kind:KIND,action:'elementAt',requestId:d.requestId,payload:{
      selector:cssPath(el,doc),
      tagName:el.tagName.toLowerCase(),
      textPreview:textOf(el),
      outerHtmlSnippet:snippet(el),
      rect:rectOf(el)
    }},ev.origin);
  }
});
try{window.parent.postMessage({kind:KIND,action:'bridge-loaded'},'*');}catch(e){}
})();</script>`;

  if (html.includes('</body>')) {
    return html.replace('</body>', `${script}</body>`);
  }
  return html + script;
}