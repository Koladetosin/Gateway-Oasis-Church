// Server-owned contact routes. Static page and assets are embedded at build time.
const CHURCH_EMAIL='GatewayOasis@gmail.com';

const topics=new Set(['General enquiry','Planning a visit','Prayer request','Church activities','Other']);
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const html=(body,status=200)=>new Response(body,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
// Supply a server-side identity verifier to enable inbox access.
const owner=(req,env)=>env?.isOwner?.(req) === true;
const sameOrigin=(req,url)=>req.headers.get('origin')===url.origin;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function shell(title,content){
return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+' | Gateway Oasis Church</title><style>body{max-width:900px;margin:auto;padding:30px 18px;background:#f8f6ef;color:#253b32;font:16px/1.6 system-ui,sans-serif}h1,h2{line-height:1.2}a{color:#29483c}article{border:1px solid #d6dfd0;background:#fffdf7;margin:18px 0;padding:20px;overflow-wrap:anywhere}pre{white-space:pre-wrap;font:inherit}button,.button{display:inline-block;padding:10px 14px;background:#29483c;border:0;color:white;font:inherit;text-decoration:none;cursor:pointer}.delete{background:#fffdf7;color:#943529;border:1px solid #bfa09a}.actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}small{color:#69766b}</style><main>'+content+'</main></html>';
}
function replyLink(m){
 return 'mailto:'+encodeURIComponent(m.email)+'?subject='+encodeURIComponent('Re: '+m.topic+' – Gateway Oasis Church');
}
async function submission(req,env,url){
 const isJson=req.headers.get('content-type')?.includes('application/json');
 const failure=(message,status)=>isJson?json({ok:false,error:message},status):html(shell('Message not sent','<h1>Message not sent</h1><p>'+esc(message)+'</p><a href="/#contact">Return to the contact form</a>'),status);
 if(!sameOrigin(req,url))return failure('Please submit the form from the church website.',403);
 if(Number(req.headers.get('content-length'))>16000)return failure('Your message is too long.',413);
 let body;
 try{
  const raw=await req.text();if(raw.length>16000)return failure('Your message is too long.',413);
  body=isJson?JSON.parse(raw):Object.fromEntries(new URLSearchParams(raw));
 }catch{return failure('Please check your form details.',400);}
 if(!body||typeof body!=='object'||Array.isArray(body))return failure('Please check your form details.',400);
 const get=k=>typeof body[k]==='string'?body[k].trim():'';
 const name=get('name'),email=get('email'),topic=get('topic'),message=get('message'),id=get('id')||crypto.randomUUID();
 if(get('website'))return failure('Unable to submit. Please email us directly.',400);
 if(!name||name.length>100||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||!topics.has(topic)||message.length<10||message.length>2500||!/^[0-9a-f-]{36}$/i.test(id))return failure('Please provide a name, valid email address, topic and message of 10–2500 characters.',400);
 try{
  if(!env.DB)throw Error('Missing contact storage');
  const existing=await env.DB.prepare('SELECT id FROM contact_messages WHERE id = ? AND name = ? AND email = ? AND topic = ? AND message = ?').bind(id,name,email,topic,message).first();
  if(!existing){
   const recent=await env.DB.prepare('SELECT count(*) AS total FROM contact_messages WHERE created_at >= ?').bind(Date.now()-3600000).first();
   if(Number(recent?.total)>=100)return failure('The contact form is busy. Please try later or email us directly.',429);
   const inserted=await env.DB.prepare('INSERT OR IGNORE INTO contact_messages (id,name,email,topic,message,created_at) VALUES (?,?,?,?,?,?)').bind(id,name,email,topic,message,Date.now()).run();
   if(!inserted.success||!inserted.meta?.changes)return failure('Could not save your message. Please refresh and try again.',409);
  }
  return isJson?json({ok:true}):html(shell('Message received','<h1>Thank you for getting in touch</h1><p>Your message has been received by the church contact inbox.</p><a href="/#contact">Return to website</a>'));
 }catch{return failure('We could not receive your message right now. Please try again or email us directly.',503);}
}
async function inbox(req,env,url){
 if(!owner(req,env))return html(shell('Access restricted','<h1>Church inbox</h1><p>This area is available only to the church website owner.</p><a href="/">Return to website</a>'),403);
 try{
  if(req.method==='POST'){
   if(!sameOrigin(req,url))return json({error:'Forbidden'},403);
   const raw=await req.text();if(raw.length>1000)return json({error:'Invalid request'},400);
   const id=new URLSearchParams(raw).get('id');
   if(!id||!/^[0-9a-f-]{36}$/i.test(id))return json({error:'Invalid request'},400);
   const result=await env.DB.prepare('DELETE FROM contact_messages WHERE id=?').bind(id).run();
   if(!result.success)throw Error('Delete failed');
   return new Response(null,{status:303,headers:{...headers,Location:'/church-inbox'}});
  }
  if(req.method!=='GET')return json({error:'Method not allowed'},405);
  const page=Math.max(1,Math.min(10000,parseInt(url.searchParams.get('page')||'1',10)||1));
  const result=await env.DB.prepare('SELECT id,name,email,topic,message,created_at FROM contact_messages ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?').bind((page-1)*50).all();
  if(!result.success)throw Error('Load failed');
  const messages=result.results||[];
  const cards=messages.slice(0,50).map(m=>'<article><small>'+esc(new Date(m.created_at).toLocaleString('en-GB',{timeZone:'Europe/London'}))+'</small><h2>'+esc(m.topic)+'</h2><strong>'+esc(m.name)+'</strong><div>'+esc(m.email)+'</div><pre>'+esc(m.message)+'</pre><div class="actions"><a class="button" href="'+esc(replyLink(m))+'">Reply by email</a><form method="post" action="/church-inbox" onsubmit="return confirm(\'Permanently delete this message?\')"><input type="hidden" name="id" value="'+esc(m.id)+'"><button class="delete" type="submit">Delete</button></form></div></article>').join('');
  const nav='<p>'+ (page>1?'<a href="?page='+(page-1)+'">Previous page</a> &nbsp;':'')+(messages.length>50?'<a href="?page='+(page+1)+'">Next page</a>':'')+'</p>';
  return html(shell('Church inbox','<a href="/">Return to website</a><h1>Church contact inbox</h1><p>Messages sent through the contact form. Reply directly by email, and delete messages when no longer needed.</p>'+ (cards||'<p>No messages to show.</p>')+nav));
 }catch{return html(shell('Inbox unavailable','<h1>Church inbox temporarily unavailable</h1><p>Please try refreshing the page.</p><a href="/">Return to website</a>'),503);}
}
export default {async fetch(req,env){
 const url=new URL(req.url);
 if(url.pathname==='/api/contact')return req.method==='POST'?submission(req,env,url):json({error:'Method not allowed'},405);
 if(url.pathname==='/church-inbox')return inbox(req,env,url);
 if(req.method!=='GET'&&req.method!=='HEAD')return json({error:'Method not allowed'},405);
 if(url.pathname==='/'||url.pathname==='/index.html'){
  const page=HOME_HTML.replace('<!-- OWNER_INBOX_LINK -->',owner(req,env)?'<div class="wrap"><a href="/church-inbox" style="font-size:14px;text-decoration:underline">Church contact inbox (owner only)</a></div>':'');
  return html(req.method==='HEAD'?'':page);
 }
 const galleryPath=url.pathname.endsWith('/index.html')?url.pathname.slice(0,-10):(url.pathname.endsWith('/')?url.pathname:url.pathname+'/');
 const galleryPage=GALLERY_PAGES[galleryPath];
 if(galleryPage&&typeof galleryPage==='string')return html(req.method==='HEAD'?'':galleryPage);
 const asset=Object.hasOwn(ASSETS,url.pathname)?ASSETS[url.pathname]:null;
 if(asset)return new Response(req.method==='HEAD'?null:Uint8Array.from(atob(asset),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/webp','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}});
 return new Response('Not found',{status:404,headers});
}};
