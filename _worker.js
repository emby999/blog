// 个人博客：文章存 KV，/admin 网页后台写作发布
const SITE_NAME = '小七的小破站';
const SITE_DESC = '记录技术与生活';
const CAT_DESC = {
  'CF优选订阅': 'Cloudflare 优选 IP 订阅与 Telegram 代理',
  'Clash整配': 'Clash 完整配置，含 CF 三订阅',
  '域名邮箱': '自有域名邮箱相关',
  'Substore': 'Substore 订阅转换与管理',
  'Quantumult X': 'Quantumult X 重写与去广告规则',
  'Egern配置': 'Egern 懒人配置与 DNS 配置',
  '自维仓库': '自己维护的 GitHub 仓库',
  '自建DoH/DNS': '自建 DoH、DNS 与 GitHub 加速代理'
};


async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function authToken(env) { return sha256('blog-auth:' + (env.ADMIN_PASSWORD || '')); }
async function isAuthed(request, env) {
  const cookie = request.headers.get('Cookie') || '';
  const m = cookie.match(/blog_auth=([a-f0-9]{64})/);
  return m && m[1] === await authToken(env);
}
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json;charset=utf-8', ...headers } });
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }


function makeExcerpt(content) {
  return content
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[#>*`\-\[\]()!|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().slice(0, 110);
}

async function bumpView(env, key) {
  const cur = parseInt(await env.KV.get(key) || '0', 10) || 0;
  const next = cur + 1;
  await env.KV.put(key, String(next));
  return next;
}
async function getViews(env, key) {
  return parseInt(await env.KV.get(key) || '0', 10) || 0;
}
async function getIndex(env) {
  const raw = await env.KV.get('posts:index');
  return raw ? JSON.parse(raw) : [];
}
function countItems(content) {
  const lines = (content || '').split('\n').filter(l => /https?:\/\//.test(l));
  return lines.length;
}
async function saveIndex(env, index) { await env.KV.put('posts:index', JSON.stringify(index)); }

const CSS = `
:root{--bg:#f7f5f0;--card:rgba(255,255,255,0);--text:#1c1917;--muted:#78716c;--line:#e7e2d9;--accent:#9a3412;--accent-soft:#fdf0e7;--shadow:0 1px 2px rgba(28,25,23,.05),0 8px 24px -12px rgba(28,25,23,.18)}
@media(prefers-color-scheme:dark){:root{--bg:#121110;--card:rgba(20,18,16,0);--text:#ede8e0;--muted:#a39e93;--line:#2e2a26;--accent:#fb923c;--accent-soft:#2a1e14;--shadow:none}}
*{box-sizing:border-box}
html,body{max-width:100%;overflow-x:hidden}body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;line-height:1.8;-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}
.wrap{max-width:720px;margin:0 auto;padding:0 20px 72px}
header.site{padding:36px 0 20px;border-bottom:1px solid var(--line);margin-bottom:20px}
header.site h1{margin:0;font-size:27px;letter-spacing:.02em;font-weight:800}
header.site h1 a{color:var(--text);text-decoration:none}
header.site p{color:var(--muted);margin:8px 0 0;font-size:15px}
.post-item{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:24px 26px;margin:18px 0;box-shadow:var(--shadow);transition:transform .15s ease,border-color .15s ease}
.post-item:hover{transform:translateY(-2px);border-color:var(--accent)}
.post-item h2{margin:0 0 8px;font-size:21px;line-height:1.45;font-weight:700}
.post-item h2 a{color:var(--text);text-decoration:none}
.post-item h2 a:hover{color:var(--accent)}
.meta{color:var(--muted);font-size:13px;letter-spacing:.03em}
.excerpt{color:var(--muted);margin:10px 0 0;font-size:15px;line-height:1.75;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.read-more{display:inline-block;margin-top:14px;font-size:14px;font-weight:600;color:var(--accent);text-decoration:none}
article{font-size:17px}
article h1{font-size:30px;line-height:1.4;margin:8px 0 10px;font-weight:800}
article h2{font-size:23px;margin:34px 0 12px}article h3{font-size:19px;margin:28px 0 10px}
article p{margin:14px 0}article img{max-width:100%;border-radius:12px}
article pre{background:#1c1917;color:#e7e5e4;padding:18px;border-radius:12px;overflow:auto;line-height:1.6}
article code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em;background:var(--accent-soft);padding:2px 6px;border-radius:6px}
article pre code{background:none;padding:0}
article blockquote{border-left:3px solid var(--accent);margin:18px 0;padding:2px 18px;color:var(--muted);background:var(--accent-soft);border-radius:0 10px 10px 0}
article table{border-collapse:collapse;width:100%;margin:16px 0;font-size:15px}
article th,article td{border:1px solid var(--line);padding:8px 12px;text-align:left}
a{color:var(--accent)}footer{color:var(--muted);font-size:13px;text-align:center;padding:28px 20px;border-top:1px solid var(--line)}
.cat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.cat-item{display:flex;flex-direction:column;gap:4px;padding:12px 14px;text-decoration:none;border:1px solid rgba(255,255,255,.35);border-radius:12px;transition:background .15s ease}
.cat-item:hover{background:var(--bg)}
.cat-item:hover{border-color:var(--accent)}
.cat-name{font-size:15px;font-weight:600;color:var(--text);line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.cat-count{color:var(--muted);font-size:12px;white-space:nowrap;flex-shrink:0}
.cat-desc{color:var(--muted);font-size:12px;line-height:1.45;overflow-wrap:anywhere}
.drag-handle{cursor:grab;color:var(--muted);margin-right:4px;user-select:none}
.admin-item.dragging{opacity:.45;border-color:var(--accent)}
.admin-item[draggable=true]{cursor:grab}
.toolbar{margin-bottom:8px}.toolbar button{padding:7px 14px;font-size:13px}
.check{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--muted);cursor:pointer}
.prev-next{display:flex;justify-content:space-between;gap:16px;margin-top:44px;padding-top:20px;border-top:1px solid var(--line);font-size:15px}
.copy-btn{position:absolute;top:8px;right:8px;padding:4px 12px;font-size:12px;background:rgba(255,255,255,.14);color:#e7e5e4;border-radius:8px}
article strong{color:var(--accent);font-weight:700}
article h2{border-left:4px solid var(--accent);padding-left:12px}
article a{text-decoration:underline;text-underline-offset:3px;word-break:break-all}
article li{margin:6px 0}
.post-full{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:22px 20px;max-width:100%;overflow:hidden;margin:20px 0;box-shadow:var(--shadow)}
.post-full-title{font-size:23px;line-height:1.45;margin:0 0 6px;font-weight:800}
article{font-size:16px;line-height:1.7}
article p{margin:10px 0}
.link-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:10px 0}
.link-row{display:flex;flex-direction:column;gap:4px;min-width:0;padding:12px 14px;background:transparent;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.55);backdrop-filter:blur(14px) saturate(1.4);-webkit-backdrop-filter:blur(14px) saturate(1.4)}
.link-name{display:block;font-size:14px;font-weight:700;color:var(--accent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.link-url{display:block;color:var(--muted);font-size:12px;line-height:1.5;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.item-copy-btn{position:static;flex-shrink:0;background:transparent;border:1px solid var(--line);color:var(--text);border-radius:8px;padding:1px 7px;font-size:11px;font-weight:400;cursor:pointer}
.link-url:hover{color:var(--accent);text-decoration:underline}
body::before{content:'';position:fixed;inset:0;background:url(/bg) center top/cover no-repeat;z-index:-1}
@media(prefers-color-scheme:dark){body::before{opacity:.6}}
.post-full,.post-card{backdrop-filter:none;-webkit-backdrop-filter:none}
.search input{background:rgba(255,255,255,0);backdrop-filter:none;-webkit-backdrop-filter:none}
@media(prefers-color-scheme:dark){.search input{background:rgba(20,18,16,0)}}

.search input,.post-full,.post-card{border:1px solid var(--line);box-shadow:none}
@media(prefers-color-scheme:dark){.search input,.post-full,.post-card{border-color:rgba(255,255,255,0)}}
.cat-name{color:var(--text)}.cat-count,.cat-desc{color:var(--muted)}
.search input::placeholder{color:rgba(0,0,0,.55)}
header.site h1{color:var(--text)}header.site p{color:var(--muted)}
@media(prefers-color-scheme:dark){.cat-item,.link-row{background:rgba(30,27,24,.55)}}
.empty{text-align:center;color:var(--muted);padding:64px 0}
input,textarea{width:100%;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--text);font-size:16px;font-family:inherit}
input:focus,textarea:focus{outline:2px solid var(--accent);outline-offset:1px;border-color:transparent}
textarea{min-height:440px;line-height:1.75;resize:vertical}
button{background:var(--accent);color:#fff;border:0;border-radius:12px;padding:12px 24px;font-size:15px;font-weight:600;cursor:pointer}
button.ghost{background:transparent;color:var(--text);border:1px solid var(--line)}
button.danger{background:#dc2626}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.field{margin:16px 0}.field label{display:block;font-size:13px;color:var(--muted);margin-bottom:7px;font-weight:600}
.admin-item{display:flex;justify-content:space-between;align-items:center;gap:12px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 20px;margin:12px 0}
@media(max-width:560px){header.site{padding:36px 0 20px;border-bottom:1px solid var(--line);margin-bottom:20px}header.site h1{margin:0;font-size:27px;letter-spacing:.02em;font-weight:800}.post-item{padding:20px}article h1{font-size:25px}}
`

function layout(title, body, desc, noBg) {
  return new Response(`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name="description" content="${esc(desc || SITE_DESC)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc || SITE_DESC)}"><meta property="og:type" content="website">
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>✍️</text></svg>">
<link rel="alternate" type="application/rss+xml" title="RSS" href="/rss.xml">
<style>${CSS}${noBg ? 'body{background:var(--bg)}.admin-item{background:#fffdf9}input,textarea{background:#fffdf9;color:#222;text-shadow:none}@media(prefers-color-scheme:dark){.admin-item,input,textarea{background:#211d1a;color:#eee}}' : ''}</style></head><body><div class="wrap">
<header class="site"><h1><a href="/">${SITE_NAME}</a></h1><p>${SITE_DESC} <a id="health-badge" href="/health" style="text-decoration:none">健康状态 <span id="health-dot" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#9ca3af;vertical-align:middle"></span></a></p></header><style>@keyframes health-blink{0%,100%{opacity:1}50%{opacity:.25}}#health-dot{animation:health-blink 1.2s infinite}</style><script>fetch("/api/health.json").then(r=>r.json()).then(function(h){var d=document.getElementById("health-dot");if(!d||!h)return;var down=Object.values(h.domains||{}).some(function(s){return s!==200;});d.style.background=h.ok?"#22c55e":(down?"#ef4444":"#f59e0b");d.style.boxShadow="0 0 6px "+d.style.background;}).catch(function(){});</script>
${body}</div><script>
(function(){
  document.querySelectorAll('.link-row').forEach(function(row){
    var a=row.querySelector('.link-url'); if(!a) return;
    var btn=document.createElement('button'); btn.className='item-copy-btn'; btn.textContent='复制';
    btn.onclick=function(){ navigator.clipboard.writeText(a.href).then(function(){ btn.textContent='已复制 ✓'; setTimeout(function(){btn.textContent='复制';},1500); }); };
    var name=row.querySelector('.link-name');
    if(name){
      var label=document.createElement('span');
      label.textContent=name.textContent;
      label.style.cssText='white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0';
      name.textContent=''; name.appendChild(label); name.appendChild(btn);
      name.style.display='flex'; name.style.alignItems='center'; name.style.gap='6px'; name.style.overflow='visible';
    } else row.appendChild(btn);
  });
  var rows=[].slice.call(document.querySelectorAll('.link-row'));
  rows.forEach(function(row){
    if(row.parentNode.classList.contains('link-grid')) return;
    var grid=document.createElement('div'); grid.className='link-grid';
    row.parentNode.insertBefore(grid,row);
    var cur=row;
    while(cur && cur.classList && cur.classList.contains('link-row')){
      var next=cur.nextElementSibling; grid.appendChild(cur); cur=next;
    }
  });
})();
</script><footer>© ${new Date().getFullYear()} ${SITE_NAME}</footer></body></html>`,
    { headers: { 'Content-Type': 'text/html;charset=utf-8' } });
}
function fmtDate(ts) {
  return new Date(ts).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai' });
}



// 服务端 Markdown 渲染（不依赖外部 CDN）
function mdInline(s) {
  return esc(s)
    .replace(/!\[([^\]]*)\]\((https?:[^)\s]+)\)/g, '<img alt="$1" src="$2">')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}
function renderMarkdown(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  let html = '', inCode = false, codeBuf = [], listType = null, para = [];
  const flushPara = () => { if (para.length) { html += '<p>' + para.map(mdInline).join('<br>') + '</p>'; para = []; } };
  const flushList = () => { if (listType) { html += listType === 'ul' ? '</ul>' : '</ol>'; listType = null; } };
  for (const line of lines) {
    if (/^```/.test(line)) {
      if (inCode) { html += '<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>'; codeBuf = []; inCode = false; }
      else { flushPara(); flushList(); inCode = true; }
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }
    const h = line.match(/^(#{1,4})\s+(.*)/);
    if (h) { flushPara(); flushList(); const n = h[1].length; html += `<h${n}>${mdInline(h[2])}</h${n}>`; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flushPara(); flushList(); html += '<hr>'; continue; }
    const bq = line.match(/^>\s?(.*)/);
    if (bq) { flushPara(); flushList(); html += `<blockquote>${mdInline(bq[1])}</blockquote>`; continue; }
    const ul = line.match(/^\s*[-*+]\s+(.*)/);
    const ol = line.match(/^\s*\d+[.、)]\s+(.*)/);
    if (ul || ol) {
      flushPara();
      const type = ul ? 'ul' : 'ol';
      if (listType !== type) { flushList(); html += type === 'ul' ? '<ul>' : '<ol>'; listType = type; }
      html += `<li>${mdInline((ul || ol)[1])}</li>`;
      continue;
    }
    if (!line.trim()) { flushPara(); flushList(); continue; }
    flushList();
    para.push(line.trim());
  }
  if (inCode) html += '<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>';
  flushPara(); flushList();
  // 紧凑化：<p><strong>名称</strong><br><a>链接</a></p> -> 一行条目
  html = html.replace(/<strong>([^<]+)<\/strong><br><a href="([^"]+)"[^>]*>[^<]*<\/a>(<br>)?/g,
    '</p><div class="link-row"><span class="link-name">$1</span><a class="link-url" href="$2" target="_blank" rel="noopener">$2</a></div><p>');
  html = html.replace(/<p>\s*<\/p>/g, '');
  // 单独链接段落也紧凑化
  html = html.replace(/<p><a href="([^"]+)"[^>]*>([^<]*)<\/a><\/p>/g,
    '<div class="link-row"><a class="link-url" href="$1" target="_blank" rel="noopener">$2</a></div>');
  return html;
}


async function getCatDesc(env) {
  const raw = await env.KV.get('categories:desc');
  return Object.assign({}, CAT_DESC, raw ? JSON.parse(raw) : {});
}
async function prevNext(env, post) {
  const index = (await getIndex(env)).filter(p => p.status !== 'draft' && (p.category || '未分类') === (post.category || '未分类'));
  const i = index.findIndex(p => p.id === post.id);
  if (i === -1) return '';
  const prev = index[i - 1], next = index[i + 1];
  if (!prev && !next) return '';
  return `<div class="prev-next">${prev ? `<a href="/post/${prev.id}">← ${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a href="/post/${next.id}">${esc(next.title)} →</a>` : '<span></span>'}</div>`;
}
function postCard(p) {
  return `<div class="post-item"><h2><a href="/post/${p.id}">${esc(p.title)}</a></h2>
    <div class="meta">${p.pinned ? '📌 置顶 · ' : ''}${fmtDate(p.created)}${p.category ? ' · ' + esc(p.category) : ''}</div>
    ${p.excerpt ? `<p class="excerpt">${esc(p.excerpt)}</p>` : ''}
    <a class="read-more" href="/post/${p.id}">阅读全文 →</a></div>`;
}
function searchBox(q) {
  return `<form action="/search" method="get" style="margin:4px 0 22px">
    <input name="q" value="${esc(q)}" placeholder="搜索文章…" autocomplete="off"></form>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // ---- API ----
    if (path === '/api/login' && request.method === 'POST') {
      const { password } = await request.json().catch(() => ({}));
      if (!env.ADMIN_PASSWORD || password !== env.ADMIN_PASSWORD) return json({ error: '密码错误' }, 401);
      return json({ ok: true }, 200, { 'Set-Cookie': `blog_auth=${await authToken(env)}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax` });
    }


    if (path === '/api/upload' && request.method === 'POST') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const form = await request.formData().catch(() => null);
      const file = form && form.get('file');
      if (!file || typeof file.arrayBuffer !== 'function') return json({ error: '没有文件' }, 400);
      if (file.size > 5 * 1024 * 1024) return json({ error: '图片不能超过 5MB' }, 400);
      if (!String(file.type || '').startsWith('image/')) return json({ error: '只能上传图片' }, 400);
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      await env.KV.put('img:' + id, await file.arrayBuffer(), { metadata: { type: file.type } });
      return json({ url: '/img/' + id });
    }
    if (path === '/bg') {
      const bgIds = ["wp1a283cedcf7000","wp1a283cedcf7001","wp1a283cedcf8002","wp1a283cedcfa003","wp1a283cedcfa004","wp1a283cedcfb005","wp1a283cedfa3006","wp1a283cee0c2007","wp1a283cee0e0008","wp1a283cee1c9009","wp1a283cee2ca010","wp1a283cee35b011","wp1a283cee35d012","wp1a283cee512013","wp1a283cee536014","wp1a283cee570015","wp1a283cee6cc016","wp1a283cee795017","wp1a283cee7ca018","wp1a283cee867019","wp1a283cee8b9020","wp1a283ceea14021","wp1a283ceeb3a022","wp1a283ceeb6f023","wp1a283ceebc0024","wp1a283ceec36025","wp1a283ceec75026","wp1a283ceee8c027","wp1a283ceeecb028","wp1a283ceefbc029","wp1a283cef047030","wp1a283cef0ac031","wp1a283cef1ee032","wp1a283cef218033","wp1a283cef647034","wp1a283cef6b9035","wp1a283cef78e036","wp1a283cef7f6037","wp1a283cef7fc038","wp1a283cef841039","wp1a283cefa29040","wp1a283cefaab041","wp1a283cefbdc042","wp1a283cefcb6043","wp1a283cefd16044","wp1a283cefe37045","wp1a283cefe80046","wp1a283ceff7e047","wp1a283ceffb0048","wp1a283ceffb8049","wp1a283cf0002050","wp1a283cf013c051","wp1a283cf013d052","wp1a283cf029b053","wp1a283cf02ab054","wp1a283cf04b2055","wp1a283cf052f056","wp1a283cf054e057","wp1a283cf070e058","wp1a283cf07b6059","wp1a283cf080e060","wp1a283cf088e061","wp1a283cf08a9062","wp1a283cf0a43063","wp1a283cf0ab8064","wp1a283cf0af4065","wp1a283cf0c94066","wp1a283cf0c9e067","wp1a283cf0ccf068","wp1a283cf0ce7069","wp1a283cf0dcf070","wp1a283cf0e3d071","wp1a283cf0fca072","wp1a283cf104f073","wp1a283cf1120074","wp1a283cf11b7075","wp1a283cf11d9076","wp1a283cf11e3077","wp1a283cf133e078","wp1a283cf1441079","wp1a283cf1492080","wp1a283cf14c7081","wp1a283cf162c082","wp1a283cf1634083","wp1a283cf16d4084","wp1a283cf18d6085","wp1a283cf1942086","wp1a283cf1a2b087","wp1a283cf1a5c088","wp1a283cf1a66089","wp1a283cf1a82090","wp1a283cf1b44091","wp1a283cf1b8b092","wp1a283cf1d46093","wp1a283cf1d89094","wp1a283cf1e93095","wp1a283cf1ea6096","wp1a283cf1ec0097","wp1a283cf1f13098","wp1a283cf2056099","wp1a283cf2081100","wp1a283cf20ff101","wp1a283cf2262102","wp1a283cf22ee103","wp1a283cf2343104","wp1a283cf23c8105","wp1a283cf24ee106","wp1a283cf254a107","wp1a283cf262d108","wp1a283cf2784109","wp1a283cf27b0110","wp1a283cf27ba111","wp1a283cf291d112","wp1a283cf29b6113","wp1a283cf2a3d114","wp1a283cf2a94115","wp1a283cf2b0e116","wp1a283cf2b52117","wp1a283cf2c83118","wp1a283cf2c9d119","wp1a283cf2d44120","wp1a283cf2dcf121","wp1a283cf2e18122","wp1a283cf2ebd123","wp1a283cf2f0f124","wp1a283cf300b125","wp1a283cf3036126","wp1a283cf3074127","wp1a283cf30fb128","wp1a283cf3246129","wp1a283cf3386130","2428f9cfe50a4c46","03f67bb54d1b42bd","ca247d5a526e4479","42a4f9f70d434654","dde33a6278154ed5","91599f894ba6467b","8efeb7ae84a44b3b","00e3da808b0b4329","80278663056b44c0","87a107fbc1324a0c","35efb9454ada49d9","78c707dd1bbf44fb","0c7f870a372940f5","e080e3c7d34849f2","0538192284af43f3","5492cbab8a3b4827","5101f21a182d4590","13964eda4f544600","04855617179848bb","a1cb58a530334bad","02e94d273dba4c65","440ed683eb6f4919","f9495c46a912453c","2d91f23a877e46e8","01c2fb3e6c424271","752263142e594916"];
      const pick = bgIds[Math.floor(Math.random() * bgIds.length)];
      return new Response(null, { status: 302, headers: { Location: '/img/' + pick, 'Cache-Control': 'no-store' } });
    }
    if (path.startsWith('/img/')) {
      const { value, metadata } = await env.KV.getWithMetadata('img:' + path.slice(5), { type: 'arrayBuffer' });
      if (!value) return new Response('Not found', { status: 404 });
      return new Response(value, { headers: { 'Content-Type': (metadata && (metadata.type || metadata.content_type)) || 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' } });
    }
    if (path === '/api/export' && request.method === 'GET') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const index = await getIndex(env);
      const posts = [];
      for (const item of index) {
        const raw = await env.KV.get('post:' + item.id);
        if (raw) posts.push(JSON.parse(raw));
      }
      return new Response(JSON.stringify({ exported_at: new Date().toISOString(), posts }, null, 2), {
        headers: { 'Content-Type': 'application/json;charset=utf-8',
                   'Content-Disposition': 'attachment; filename="blog-backup.json"' } });
    }
    if (path === '/api/health.json') {
      const raw = await env.KV.get('health:latest');
      return new Response(raw || 'null', { headers: { 'Content-Type': 'application/json;charset=utf-8', 'Cache-Control': 'no-store' } });
    }
    if (path === '/health') {
      const raw = await env.KV.get('health:latest');
      const h = raw ? JSON.parse(raw) : null;
      let body;
      if (!h) body = '<p><a href="/">← 返回首页</a></p><div class="empty">还没有健康核对报告，明早 08:07 同步后自动生成</div>';
      else {
        const when = new Date(h.at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
        const card = (name, ok, bad, label) =>
          `<div style="border:1px solid ${bad ? '#ef4444' : ok ? 'var(--line)' : '#f59e0b'};border-radius:12px;padding:12px 14px;background:rgba(255,255,255,.55);backdrop-filter:blur(14px) saturate(1.4);-webkit-backdrop-filter:blur(14px) saturate(1.4)">
            <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${bad ? '#ef4444' : ok ? '#22c55e' : '#f59e0b'};margin-right:6px"></span>${esc(name)}</div>
            <div style="color:var(--muted);font-size:13px;margin-top:4px">${esc(label)}</div></div>`;
        const grid = cards => `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:10px 0 22px">${cards}</div>`;
        const forkCards = Object.entries(h.forks || {}).map(([k, v]) =>
          card(k, v === 0, false, v === 0 ? '最新' : '落后 ' + v + ' 个提交')).join('');
        const domCards = Object.entries(h.domains || {}).map(([k, v]) =>
          card(k, v === 200, v !== 200, v === 200 ? '正常 200' : '异常 ' + v)).join('');
        body = `<p><a href="/">← 返回首页</a></p><article><h1>${h.ok ? '✅ 全部正常' : '⚠️ 有 ' + (h.problems || []).length + ' 项问题'}</h1>
        <div class="meta">核对时间 ${esc(when)} · QX 重写 ${h.qxItems ?? '-'} 项</div>
        ${(h.problems || []).length ? '<p><strong>问题：</strong>' + h.problems.map(esc).join('；') + '</p>' : ''}
        <h2>仓库同步</h2>${grid(forkCards)}<h2>域名状态</h2>${grid(domCards)}</article>`;
      }
      return layout('健康状态 · ' + SITE_NAME, body, '自托管项目健康核对');
    }
    if (path === '/rss.xml') {
      const index = (await getIndex(env)).filter(p => p.status !== 'draft');
      const items = index.map(p => `<item><title>${esc(p.title)}</title><link>${url.origin}/post/${p.id}</link><guid>${url.origin}/post/${p.id}</guid><pubDate>${new Date(p.created).toUTCString()}</pubDate><description>${esc(p.excerpt || '')}</description><category>${esc(p.category || '')}</category></item>`).join('');
      return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(SITE_NAME)}</title><link>${url.origin}/</link><description>${esc(SITE_DESC)}</description>${items}</channel></rss>`,
        { headers: { 'Content-Type': 'application/rss+xml;charset=utf-8' } });
    }
    if (path === '/sitemap.xml') {
      const index = (await getIndex(env)).filter(p => p.status !== 'draft');
      const urls = [`${url.origin}/`, ...index.map(p => `${url.origin}/post/${p.id}`)];
      return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${u}</loc></url>`).join('')}</urlset>`,
        { headers: { 'Content-Type': 'application/xml;charset=utf-8' } });
    }
    if (path === '/robots.txt') {
      return new Response(`User-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n`,
        { headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
    }
    if (path === '/api/order' && request.method === 'POST') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const { ids } = await request.json().catch(() => ({}));
      if (!Array.isArray(ids)) return json({ error: '参数错误' }, 400);
      const index = await getIndex(env);
      const byId = Object.fromEntries(index.map(p => [p.id, p]));
      const sorted = ids.map(id => byId[id]).filter(Boolean);
      for (const p of index) if (!ids.includes(p.id)) sorted.push(p);
      await saveIndex(env, sorted);
      return json({ ok: true });
    }
    if (path === '/api/category-order' && request.method === 'POST') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const { names } = await request.json().catch(() => ({}));
      if (!Array.isArray(names)) return json({ error: '参数错误' }, 400);
      await env.KV.put('categories:order', JSON.stringify(names));
      return json({ ok: true });
    }
    if (path === '/api/category-desc' && request.method === 'GET') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      return json(await getCatDesc(env));
    }
    if (path === '/api/category-desc' && request.method === 'POST') {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const desc = await request.json().catch(() => null);
      if (!desc || typeof desc !== 'object') return json({ error: '参数错误' }, 400);
      await env.KV.put('categories:desc', JSON.stringify(desc));
      return json({ ok: true });
    }
    if (path.startsWith('/api/posts')) {
      if (!await isAuthed(request, env)) return json({ error: '未登录' }, 401);
      const index = await getIndex(env);
      if (path === '/api/posts' && request.method === 'GET') {
        for (const item of index) {
          item.views = await getViews(env, 'views:post:' + item.id);
          item.catViews = await getViews(env, 'views:cat:' + (item.category || '未分类'));
        }
        return json(index);
      }
      if (path === '/api/posts' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const title = (body.title || '').trim(), content = body.content || '';
        const category = (body.category || '').trim() || '未分类';
        const status = body.status === 'draft' ? 'draft' : 'published';
        const pinned = !!body.pinned;
        if (!title) return json({ error: '标题不能为空' }, 400);
        const now = Date.now();
        if (body.id) {
          const item = index.find(p => p.id === body.id);
          if (!item) return json({ error: '文章不存在' }, 404);
          item.title = title; item.category = category; item.status = status; item.pinned = pinned; item.updated = now;
          item.excerpt = makeExcerpt(content); item.items = countItems(content);
          await env.KV.put('post:' + body.id, JSON.stringify({ ...item, content }));
          await saveIndex(env, index);
          return json(item);
        }
        const id = now.toString(36) + Math.random().toString(36).slice(2, 6);
        const item = { id, title, category, status, pinned, created: now, updated: now, excerpt: makeExcerpt(content), items: countItems(content) };
        index.unshift(item);
        await env.KV.put('post:' + id, JSON.stringify({ ...item, content }));
        await saveIndex(env, index);
        return json(item);
      }
      const m = path.match(/^\/api\/posts\/([\w-]+)$/);
      if (m && request.method === 'GET') {
        const raw = await env.KV.get('post:' + m[1]);
        return raw ? json(JSON.parse(raw)) : json({ error: '不存在' }, 404);
      }
      if (m && request.method === 'DELETE') {
        await env.KV.delete('post:' + m[1]);
        await saveIndex(env, index.filter(p => p.id !== m[1]));
        return json({ ok: true });
      }
      return json({ error: '方法不支持' }, 405);
    }

    // ---- 后台 ----
    if (path === '/admin') {
      if (!await isAuthed(request, env)) {
        return layout('登录', `<div style="max-width:360px;margin:60px auto">
          <h2>后台登录</h2><div class="field"><label>密码</label>
          <input id="pw" type="password" placeholder="输入后台密码"></div>
          <button onclick="login()">登录</button><p id="err" style="color:#dc2626"></p></div>
          <script>async function login(){const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:document.getElementById('pw').value})});
          if(r.ok)location.reload();else document.getElementById('err').textContent='密码错误';}
          document.getElementById('pw').addEventListener('keydown',e=>{if(e.key==='Enter')login()});</script>`, null, true);
      }
      return layout('写文章', `
        <div class="row" style="justify-content:space-between"><h2 id="formTitle">写新文章</h2>
        <button class="ghost" onclick="resetForm()">新建</button></div>
        <input type="hidden" id="postId">
        <div class="field"><label>标题</label><input id="title" placeholder="文章标题"></div>
        <div class="field"><label>分类</label><input id="category" list="catList" placeholder="比如：Quantumult X / CF相关"><datalist id="catList"></datalist></div>
        <div class="field"><label>正文（支持 Markdown，可粘贴图片）</label>
        <div class="row toolbar"><button type="button" class="ghost" onclick="wrapText('**','**','加粗')">加粗</button><button type="button" class="ghost" onclick="linePrefix('## ')">标题</button><button type="button" class="ghost" onclick="wrapText('[','](https://)','链接文字')">链接</button><button type="button" class="ghost" onclick="wrapText(String.fromCharCode(96),String.fromCharCode(96),'code')">代码</button><button type="button" class="ghost" onclick="wrapText(String.fromCharCode(96,96,96)+'\n','\n'+String.fromCharCode(96,96,96),'代码块')">代码块</button><button type="button" class="ghost" onclick="document.getElementById('imgFile').click()">插入图片</button><input type="file" id="imgFile" accept="image/*" style="display:none" onchange="uploadImg(this.files[0])"></div>
        <textarea id="content" placeholder="开始写吧…"></textarea></div>
        <div class="row"><label class="check"><input type="checkbox" id="pinned" style="width:auto"> 置顶</label></div>
        <div class="row"><button onclick="publish('published')">发布</button><button class="ghost" onclick="publish('draft')">存草稿</button><a href="/api/export"><button type="button" class="ghost">备份导出</button></a><span id="msg" class="meta"></span></div>
        <h3 style="margin-top:40px">分类排序</h3><p class="meta">拖动分类调整首页顺序（手机可用 ↑↓）；说明框改完点别处自动保存</p><div id="catOrder"></div>
        <h3 style="margin-top:32px">已发布</h3><p class="meta">拖动文章调整顺序（手机可用 ↑↓）</p><div id="list"></div>
        <script>
        let POSTS=[];let CATDESC={};
        async function load(){POSTS=await(await fetch('/api/posts')).json();CATDESC=await(await fetch('/api/category-desc')).json().catch(()=>({}));
          document.getElementById('catList').innerHTML=[...new Set(POSTS.map(p=>p.category).filter(Boolean))].map(c=>'<option value="'+c.replace(/"/g,'&quot;')+'">').join('');
          renderCats();renderPosts();}
        function cats(){const seen=[];for(const p of POSTS){const c=p.category||'未分类';if(!seen.includes(c))seen.push(c);}return seen;}
        function renderCats(){const list=cats();
          document.getElementById('catOrder').innerHTML=list.length?list.map((c,i)=>
          '<div class="admin-item" draggable="true" data-cat="'+c.replace(/"/g,'&quot;')+'"><div style="flex:1"><span class="drag-handle">⠿</span> <strong>'+c.replace(/</g,'&lt;')+'</strong><input style="margin-top:8px" placeholder="分类说明" value="'+(CATDESC[c]||'').replace(/"/g,'&quot;')+'" onchange="saveDesc(this)"></div>'+
          '<div class="row"><button class="ghost" onclick="moveCat('+i+',-1)">↑</button><button class="ghost" onclick="moveCat('+i+',1)">↓</button></div></div>').join('')
          :'<p class="meta">还没有分类</p>';
          bindDrag('catOrder','data-cat',async names=>{await fetch('/api/category-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({names})});});}
        async function saveDesc(el){const c=el.closest('.admin-item').getAttribute('data-cat');CATDESC[c]=el.value;await fetch('/api/category-desc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(CATDESC)});}
        async function moveCat(i,d){const list=cats();const j=i+d;if(j<0||j>=list.length)return;
          [list[i],list[j]]=[list[j],list[i]];
          await fetch('/api/category-order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({names:list})});
          POSTS.sort((a,b)=>list.indexOf(a.category||'未分类')-list.indexOf(b.category||'未分类'));
          renderCats();}
        function renderPosts(){
          document.getElementById('list').innerHTML=POSTS.length?POSTS.map((p,i)=>
          '<div class="admin-item" draggable="true" data-id="'+p.id+'"><div><span class="drag-handle">⠿</span> <strong>'+p.title.replace(/</g,'&lt;')+'</strong><div class="meta">'+(p.category||'未分类')+' · '+new Date(p.created).toLocaleString('zh-CN')+' · 👁 文章 '+(p.views||0)+' / 分类 '+(p.catViews||0)+'</div></div>'+
          '<div class="row"><button class="ghost" onclick="movePost('+i+',-1)">↑</button><button class="ghost" onclick="movePost('+i+',1)">↓</button>'+
          '<button class="ghost" onclick="edit(\\\''+p.id+'\\\')">编辑</button>'+
          '<button class="danger" onclick="del(\\\''+p.id+'\\\')">删除</button></div></div>').join(''):'<p class="meta">还没有文章</p>';
          bindDrag('list','data-id',async ids=>{await fetch('/api/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})});
            POSTS.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));renderCats();});}
        async function movePost(i,d){const j=i+d;if(j<0||j>=POSTS.length)return;
          [POSTS[i],POSTS[j]]=[POSTS[j],POSTS[i]];renderPosts();
          await fetch('/api/order',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:POSTS.map(p=>p.id)})});}
        function bindDrag(containerId,attr,onDrop){const box=document.getElementById(containerId);let dragEl=null;
          box.querySelectorAll('.admin-item').forEach(el=>{
            el.addEventListener('dragstart',()=>{dragEl=el;el.classList.add('dragging');});
            el.addEventListener('dragend',async()=>{el.classList.remove('dragging');
              const values=[...box.querySelectorAll('.admin-item')].map(x=>x.getAttribute(attr));await onDrop(values);});
            el.addEventListener('dragover',e=>{e.preventDefault();if(!dragEl||dragEl===el)return;
              const rect=el.getBoundingClientRect();const after=(e.clientY-rect.top)>rect.height/2;
              box.insertBefore(dragEl,after?el.nextSibling:el);});});}
        async function publish(status){const body={id:document.getElementById('postId').value||undefined,status:status,pinned:document.getElementById('pinned').checked,
          title:document.getElementById('title').value,category:document.getElementById('category').value,content:document.getElementById('content').value};
          const r=await fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
          const d=await r.json();document.getElementById('msg').textContent=r.ok?(status==='draft'?'草稿已保存 ✓':'已发布 ✓'):(d.error||'失败');
          if(r.ok){resetForm();load();}}
        async function edit(id){const p=await(await fetch('/api/posts/'+id)).json();
          document.getElementById('postId').value=p.id;document.getElementById('title').value=p.title;document.getElementById('category').value=p.category||'';document.getElementById('pinned').checked=!!p.pinned;
          document.getElementById('content').value=p.content;document.getElementById('formTitle').textContent='编辑文章';
          window.scrollTo({top:0,behavior:'smooth'});}
        async function del(id){if(!confirm('确定删除这篇文章？'))return;
          await fetch('/api/posts/'+id,{method:'DELETE'});load();}
        function resetForm(){document.getElementById('postId').value='';document.getElementById('title').value='';document.getElementById('category').value='';document.getElementById('pinned').checked=false;
          document.getElementById('content').value='';document.getElementById('formTitle').textContent='写新文章';}

        function insertAtCursor(text){const ta=document.getElementById('content');const s=ta.selectionStart;
          ta.value=ta.value.slice(0,s)+text+ta.value.slice(ta.selectionEnd);ta.focus();
          ta.selectionStart=ta.selectionEnd=s+text.length;}
        function wrapText(before,after,placeholder){const ta=document.getElementById('content');
          const sel=ta.value.slice(ta.selectionStart,ta.selectionEnd)||placeholder;
          insertAtCursor(before+sel+after);}
        function linePrefix(prefix){const ta=document.getElementById('content');
          const s=ta.selectionStart;const lineStart=ta.value.lastIndexOf(String.fromCharCode(10),s-1)+1;
          ta.value=ta.value.slice(0,lineStart)+prefix+ta.value.slice(lineStart);ta.focus();}
        async function uploadImg(file){if(!file)return;
          document.getElementById('msg').textContent='图片上传中…';
          const form=new FormData();form.append('file',file);
          const r=await fetch('/api/upload',{method:'POST',body:form});const d=await r.json();
          if(r.ok){insertAtCursor(String.fromCharCode(10)+'![]('+d.url+')'+String.fromCharCode(10));document.getElementById('msg').textContent='图片已插入 ✓';}
          else document.getElementById('msg').textContent=d.error||'上传失败';}
        document.getElementById('content').addEventListener('paste',e=>{
          const item=[...(e.clipboardData||{}).items||[]].find(i=>i.type.startsWith('image/'));
          if(item){e.preventDefault();uploadImg(item.getAsFile());}});
                load();</script>`, null, true);
    }

    // ---- 文章页 ----
    const pm = path.match(/^\/post\/([\w-]+)$/);
    if (pm) {
      const postViews = await bumpView(env, 'views:post:' + pm[1]);
      const raw = await env.KV.get('post:' + pm[1]);
      if (!raw) return layout('未找到', '<div class="empty">文章不存在，<a href="/">回首页</a></div>');
      const _peek = JSON.parse(raw);
      if (_peek.status === 'draft' && !await isAuthed(request, env)) return layout('未找到', '<div class="empty">文章不存在，<a href="/">回首页</a></div>');
      const post = JSON.parse(raw);
      return layout(post.title + ' · ' + SITE_NAME, `
        <article><h1>${esc(post.title)}</h1>
        <p class="meta">${fmtDate(post.created)} · 👁 ${postViews} 次查看${post.category ? ' · <a href="/category/' + encodeURIComponent(post.category) + '">' + esc(post.category) + '</a>' : ''}</p>
        ${renderMarkdown(post.content)}</article>
        ${await prevNext(env, post)}
        <p style="margin-top:40px"><a href="/">← 回首页</a></p>
        <script>document.querySelectorAll('article pre').forEach(pre=>{const b=document.createElement('button');b.textContent='复制';b.className='copy-btn';b.onclick=()=>{navigator.clipboard.writeText(pre.innerText);b.textContent='已复制';setTimeout(()=>b.textContent='复制',1500);};pre.style.position='relative';pre.appendChild(b);});</script>`,
        post.excerpt || SITE_DESC);
    }

    // ---- 搜索 ----
    if (path === '/search') {
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      const index = await getIndex(env);
      const hits = q ? index.filter(p => p.status !== 'draft').filter(p => (p.title + ' ' + (p.category || '') + ' ' + (p.excerpt || '')).toLowerCase().includes(q)) : [];
      const body = searchBox(q) + (hits.length ? hits.map(postCard).join('')
        : `<div class="empty">没找到「${esc(q)}」相关的内容</div>`);
      return layout('搜索 · ' + SITE_NAME, body);
    }

    // ---- 分类页 ----
    const cm = path.match(/^\/category\/(.+)$/);
    if (cm) {
      const name = decodeURIComponent(cm[1]);
      const catViews = await bumpView(env, 'views:cat:' + name);
      const index = await getIndex(env);
      const posts = index.filter(p => p.status !== 'draft' && (p.category || '未分类') === name)
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
      let fullPosts = [];
      for (const item of posts) {
        const rawPost = await env.KV.get('post:' + item.id);
        if (rawPost) fullPosts.push(JSON.parse(rawPost));
      }
      const body = `<p class="meta"><a href="/">← 全部分类</a></p><h2 style="font-size:26px;margin:6px 0 4px">${esc(name)}</h2>`
        + `<p class="meta">共 ${posts.length} 篇 · 👁 ${catViews} 次查看</p>`
        + ((await getCatDesc(env))[name] ? `<p>${esc((await getCatDesc(env))[name])}</p>` : '')
        + (fullPosts.length ? fullPosts.map(post => `
          <article class="post-full"><h2 class="post-full-title">${post.pinned ? '📌 ' : ''}${esc(post.title)}</h2>
          <p class="meta">${fmtDate(post.created)}</p>
          ${renderMarkdown(post.content)}</article>`).join('')
          : '<div class="empty">这个分类下还没有文章</div>');
      return layout(name + ' · ' + SITE_NAME, body);
    }

    // ---- 首页：只显示分类 ----
    if (path === '/') {
      const index = await getIndex(env);
      const counts = {};
      for (const p of index.filter(p => p.status !== 'draft')) counts[p.category || '未分类'] = (counts[p.category || '未分类'] || 0) + 1;
      const orderRaw = await env.KV.get('categories:order');
      const order = orderRaw ? JSON.parse(orderRaw) : [];
      const pinnedCats = new Set(index.filter(p => p.status !== 'draft' && p.pinned).map(p => p.category || '未分类'));
      const itemCounts = {};
      for (const p of index.filter(p => p.status !== 'draft')) {
        let c;
        if (true) {
          const rawPost = await env.KV.get('post:' + p.id);
          c = rawPost ? countItems(JSON.parse(rawPost).content) : 0;
        }
        const cat = p.category || '未分类';
        itemCounts[cat] = (itemCounts[cat] || 0) + c;
      }
      const catViewMap = {};
      for (const name of Object.keys(counts)) catViewMap[name] = await getViews(env, 'views:cat:' + name);
      const cats = Object.entries(counts).sort((a, b) => {
        const pa = pinnedCats.has(a[0]) ? 1 : 0, pb = pinnedCats.has(b[0]) ? 1 : 0;
        if (pa !== pb) return pb - pa;
        const ia = order.indexOf(a[0]), ib = order.indexOf(b[0]);
        if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        return b[1] - a[1];
      });
      const catDesc = await getCatDesc(env);
      const body = searchBox('') + (cats.length ? '<div class="cat-grid">' + cats.map(([name, n]) => `
        <a class="cat-item" href="/category/${encodeURIComponent(name)}">
          <span class="cat-name">${pinnedCats.has(name) ? '📌 ' : ''}${esc(name)}</span>${catDesc[name] ? '<span class="cat-desc">' + esc(catDesc[name]) + '</span>' : ''}<span class="cat-count">${n} 篇${itemCounts[name] !== undefined ? ' · ' + itemCounts[name] + ' 项' : ''} · 👁 ${catViewMap[name] || 0} →</span></a>`).join('') + '</div>'
        : '<div class="empty">还没有文章，去 <a href="/admin">后台</a> 写第一篇吧</div>');
      return layout(SITE_NAME, body);
    }
    return layout('未找到', '<div class="empty">页面不存在，<a href="/">回首页</a></div>');
  }
};

