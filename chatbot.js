/* Kortz Made website chat: visitors message Noah directly (no automatic answers).
   Messages are stored in Supabase (Kortz Made Portal project) and show up instantly in
   kortzmade.com/portal under "Website chats". Noah's replies appear here, and are emailed
   to the visitor too, so they get the answer even if they've left the site. */
(function(){
  var SB_URL='https://yxqpkjsjezgqsyupobjb.supabase.co', SB_KEY='sb_publishable_AvpGlCMgolM-dYVXorooVg_zNkhl42n';
  var STORE='kmLiveChat';
  /* "Book a free call" button beside the chat circle. Paste Noah's public booking page link here;
     while it's empty the button stays hidden. */
  var BOOK_URL=window.KM_BOOK_URL||'https://calendar.app.google/Ygk69H8exapiP3X17';
  var SEND='<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ---- markup ---- */
  var launch=document.createElement('button'); launch.type='button'; launch.className='kc-launch'; launch.setAttribute('aria-expanded','false'); launch.setAttribute('aria-controls','kcPanel'); launch.title='Message Noah';
  launch.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6l-4.5 3.6V16H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><span class="kc-sr">Message Noah</span>';
  var panel=document.createElement('section'); panel.className='kc-panel'; panel.id='kcPanel'; panel.hidden=true; panel.setAttribute('aria-label','Message Noah at Kortz Made');
  panel.innerHTML='<div class="kc-head"><img src="noah.jpg" alt="" width="38" height="38"><div><b>Noah at Kortz Made</b><span><span class="kc-dot" aria-hidden="true"></span><span class="kc-status">Replies here or by email</span></span></div><button type="button" class="kc-x" aria-label="Close chat">✕</button></div>'+
    '<div class="kc-log" role="log" aria-live="polite"></div>'+
    '<form class="kc-start" novalidate>'+
      '<p class="kc-intro">Hi! Send me a message about your website, pricing, or how we work. I\'ll reply right here, and I\'ll email you my answer too in case you\'ve stepped away.</p>'+
      '<label for="kcName">Your name</label><input id="kcName" autocomplete="name" maxlength="100" required>'+
      '<label for="kcEmail">Email</label><input id="kcEmail" type="email" autocomplete="email" maxlength="200" required>'+
      '<label for="kcMsg">Message</label><textarea id="kcMsg" rows="4" maxlength="2000" required placeholder="What can I help with?"></textarea>'+
      '<p class="kc-err" role="alert"></p>'+
      '<button type="submit" class="kc-send">Send to Noah</button>'+
    '</form>'+
    '<form class="kc-form" hidden><label class="kc-sr" for="kcIn">Type a message</label><input id="kcIn" placeholder="Message Noah…" autocomplete="off" maxlength="2000"><button type="submit" aria-label="Send">'+SEND+'</button></form>';
  document.body.append(launch,panel);
  var book=null;
  if(BOOK_URL){ book=document.createElement('a'); book.className='kc-book'; book.href=BOOK_URL; book.target='_blank'; book.rel='noopener';
    book.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 10h17M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>Book a free call</span>';
    document.body.appendChild(book); }
  var log=panel.querySelector('.kc-log'), start=panel.querySelector('.kc-start'), form=panel.querySelector('.kc-form'), inp=panel.querySelector('#kcIn'), err=panel.querySelector('.kc-err');
  var chat=null, seen={}, lastAt=null, pollT=null, unread=0;

  function linkify(m,txt){ var parts=String(txt).split(/(https?:\/\/[^\s<>"']+)/g); m.textContent=''; for(var i=0;i<parts.length;i++){ if(i%2===0){ if(parts[i].replace(/^[.,!?;:)\]\s]+$/,'')) m.appendChild(document.createTextNode(parts[i])); continue; } var url=parts[i].replace(/[.,!?;:)\]]+$/,''), host='', label='Open link'; try{ var u=new URL(url); host=u.hostname.replace(/^www\./,''); if(u.searchParams.get('invite')) label='Create your account'; }catch(_){} var a=document.createElement('a'); a.className='kc-link'; a.href=url; a.target='_blank'; a.rel='noopener noreferrer'; a.textContent=label; if(host){ var sm=document.createElement('small'); sm.textContent=host; a.appendChild(sm); } m.appendChild(a); } }
  function add(txt,who){ var m=document.createElement('div'); m.className='kc-m '+who; if(who==='noah') linkify(m,txt); else m.textContent=txt; if(who==='noah') m.setAttribute('data-who','Noah'); log.appendChild(m); log.scrollTop=log.scrollHeight; return m; }
  function note(txt){ var m=document.createElement('div'); m.className='kc-note'; m.textContent=txt; log.appendChild(m); log.scrollTop=log.scrollHeight; }
  function rpc(fn,args){ return fetch(SB_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify(args)})
    .then(function(r){ if(!r.ok) return r.text().then(function(t){ throw new Error(t); }); return r.json(); }); }
  function save(){ try{ localStorage.setItem(STORE,JSON.stringify(chat)); }catch(e){} }
  function badge(){ launch.classList.toggle('kc-unread',unread>0); launch.setAttribute('data-unread',unread||''); }
  function render(list,quiet){ list.forEach(function(m){ if(seen[m.id]) return; seen[m.id]=1; lastAt=m.created_at;
      if(m.sender==='noah'){ add(m.body,'noah'); if(panel.hidden&&!quiet){ unread++; badge(); } } else add(m.body,'me'); }); }
  function poll(){ if(!chat) return; var q=!lastAt;
    rpc('site_chat_fetch',{p_id:chat.id,p_token:chat.token,p_after:lastAt}).then(function(l){ render(l,q); }).catch(function(e){ if(/not found/.test(e.message)) reset(); });
    clearTimeout(pollT); pollT=setTimeout(poll, panel.hidden?20000:4000); }
  function chatMode(){ start.hidden=true; form.hidden=false; log.hidden=false; }
  function reset(){ chat=null; seen={}; lastAt=null; clearTimeout(pollT); try{ localStorage.removeItem(STORE); }catch(e){} log.innerHTML=''; log.hidden=true; form.hidden=true; start.hidden=false; }

  start.addEventListener('submit',function(e){ e.preventDefault();
    var name=start.querySelector('#kcName').value.trim(), email=start.querySelector('#kcEmail').value.trim(), msg=start.querySelector('#kcMsg').value.trim();
    if(!name) return showErr('Please add your name.');
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return showErr('Please check your email address so I can reply.');
    if(!msg) return showErr('Please type a message.');
    showErr(''); var btn=start.querySelector('.kc-send'); btn.disabled=true; btn.textContent='Sending…';
    rpc('site_chat_start',{p_name:name,p_contact:email,p_contact_type:'email',p_body:msg,p_page:location.pathname}).then(function(r){
      chat={id:r.id,token:r.token}; save(); chatMode();
      add(msg,'me'); if(r.msg_id){ seen[r.msg_id]=1; lastAt=r.created_at; }
      note('Sent! I\'ll reply here as soon as I can. If you leave, my reply will go to '+email+'.');
      poll(); inp.focus();
    }).catch(function(){ showErr('Sorry, that didn\'t send. Please try again, or use the contact form on this page.'); })
      .then(function(){ btn.disabled=false; btn.textContent='Send to Noah'; });
  });
  function showErr(t){ err.textContent=t; }

  form.addEventListener('submit',function(e){ e.preventDefault(); var v=inp.value.trim(); if(!v||!chat) return; inp.value='';
    var el=add(v,'me');
    rpc('site_chat_send',{p_id:chat.id,p_token:chat.token,p_body:v}).then(function(r){ seen[r.id]=1; lastAt=r.created_at; poll(); })
      .catch(function(e2){ el.classList.add('kc-failed'); note(/slow down/.test(e2.message)?'That\'s a lot of messages! Give me a minute to catch up.':'That message didn\'t send. Please try again.'); });
  });

  function open(){ panel.hidden=false; if(book) book.hidden=true; launch.setAttribute('aria-expanded','true'); unread=0; badge(); if(chat) poll();
    setTimeout(function(){ (chat?inp:start.querySelector('#kcName')).focus(); },50); }
  function close(){ panel.hidden=true; if(book) book.hidden=false; launch.setAttribute('aria-expanded','false'); launch.focus(); }
  launch.addEventListener('click',function(){ panel.hidden?open():close(); });
  panel.querySelector('.kc-x').addEventListener('click',close);
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!panel.hidden) close(); });

  /* ---- resume a chat from an earlier visit ---- */
  log.hidden=true;
  try{ chat=JSON.parse(localStorage.getItem(STORE)||'null'); }catch(e){ chat=null; }
  if(chat&&chat.id&&chat.token){ chatMode(); poll(); } else chat=null;
  if(/[?&]chat=open/.test(location.search)) open();
})();
