/* Kortz Made chat helper: instant answers, plus "Talk to Noah" live chat.
   Live chat messages are stored in Supabase (Kortz Made Portal project) and show up instantly
   in kortzmade.com/portal under "Website chats", where Noah replies. */
(function(){
  var SB_URL='https://yxqpkjsjezgqsyupobjb.supabase.co', SB_KEY='sb_publishable_AvpGlCMgolM-dYVXorooVg_zNkhl42n';
  var STORE='kmLiveChat';
  var live=true;
  var ADDONS=location.pathname.indexOf('features')>=0?'#top':'features.html#top';
  var ANS={
    pricing:'Website packages start at:\n• Starter: $900 (up to 5 pages, up to 15 photos)\n• Standard: $1,600 (up to 10 pages, 25 photos, headshots)\n• Online store: $2,500\nCare plans are $40, $75, or $125 a month. Every price is flat, with no hourly billing. <a href="index.html#packages">See all pricing</a>',
    time:'Most websites go from first chat to launch in about three weeks. That includes an hour-long photo day at your business and a live preview you can review before anything goes public.',
    photos:'Every website comes with real, professionally edited photos of your products, your space, and you. Photos can also be booked on their own: product photos are $25 each (5-photo minimum), and headshots are $100.',
    area:'We’re based in Kalamazoo and drive to you for free anywhere within 45 miles, which covers most of Southwest Michigan. Beyond that it’s $0.70 a mile round trip.',
    meet:'Your free intro chat can be over coffee, a video chat, a phone call, or text, whatever is easiest for you.',
    addons:'We can add things like “open now” hours, online booking, live chat, a Discord community, live scoreboards, quote calculators, and more, each for a flat price. <a href="'+ADDONS+'">See working examples</a>',
    own:'Yes. Your website and domain belong to you. We set everything up under your name, and if you ever want to move on, it all goes with you.',
    care:'Care plans keep your site updated, secure, and backed up. Basic ($40/mo) includes 2 small edits a month, Standard ($75/mo) includes 5 plus fresh photos each quarter, and Store ($125/mo) includes 10 plus a seasonal shoot.',
    hi:'Hi there! Ask me anything about websites, photos, or pricing, or tap “Talk to Noah” to reach him directly.'
  };
  var KEYS=[
    ['pricing',/price|pricing|cost|how much|\$|cheap|expensive|package|quote|afford/],
    ['time',/how long|time|timeline|weeks?|fast|quick|when.*(done|ready|launch)/],
    ['photos',/photo|picture|headshot|camera|shoot/],
    ['area',/where|area|travel|drive|location|kalamazoo|portage|grand rapids|battle creek|michigan|miles?/],
    ['meet',/meet|coffee|zoom|video|call|text|chat with/],
    ['addons',/add.?on|booking|discord|scoreboard|calculator|widget|feature|weather|chat box|countdown|newsletter|email list/],
    ['own',/own|domain|transfer|leave|cancel|my site/],
    ['care',/care plan|maintenance|upkeep|monthly|edits?|update/],
    ['hi',/^(hi|hey|hello|yo|howdy|good (morning|afternoon|evening))\b/]
  ];
  var TOPICS=[['Pricing','pricing'],['How long it takes','time'],['Photos','photos'],['Areas we serve','area'],['Add-ons','addons']];

  /* ---- markup ---- */
  var launch=document.createElement('button'); launch.type='button'; launch.className='kc-launch'; launch.setAttribute('aria-expanded','false'); launch.setAttribute('aria-controls','kcPanel');
  launch.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><span class="kc-l-txt">Questions? Chat</span><span class="kc-sr">Open chat</span>';
  var panel=document.createElement('section'); panel.className='kc-panel'; panel.id='kcPanel'; panel.hidden=true; panel.setAttribute('aria-label','Chat with Kortz Made');
  panel.innerHTML='<div class="kc-head"><img src="noah.jpg" alt="" width="38" height="38"><div><b>Kortz Made</b><span><span class="kc-dot" aria-hidden="true"></span>'+'<span class="kc-status">Instant answers · Noah replies fast</span>'+'</span></div><button type="button" class="kc-x" aria-label="Close chat">✕</button></div>'+
    '<div class="kc-log" role="log" aria-live="polite"></div><div class="kc-quick"></div>'+
    '<form class="kc-form" autocomplete="on"><label class="kc-sr" for="kcIn">Type a message</label><input id="kcIn" name="kc" placeholder="Ask a question…" autocomplete="off"><button type="submit" aria-label="Send"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button></form>';
  document.body.append(launch,panel);
  var log=panel.querySelector('.kc-log'), quick=panel.querySelector('.kc-quick'), form=panel.querySelector('.kc-form'), inp=panel.querySelector('#kcIn');
  var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches, started=false, mode='ask', lead={}, transcript=[];
  var chat=null, seen={}, lastAt=null, pollT=null, unread=0, statusEl=panel.querySelector('.kc-status');

  function add(txt,who,html){ var m=document.createElement('div'); m.className='kc-m '+who; if(html) m.innerHTML=txt; else m.textContent=txt; log.appendChild(m); log.scrollTop=log.scrollHeight; transcript.push((who==='me'?'Visitor: ':who==='noah'?'Noah: ':'Bot: ')+m.textContent); return m; }
  function bot(txt,next){ var t=document.createElement('div'); t.className='kc-typing'; t.innerHTML='<i></i><i></i><i></i>'; log.appendChild(t); log.scrollTop=log.scrollHeight;
    setTimeout(function(){ t.remove(); add(txt,'bot',true); if(next) next(); }, reduce?0:650); }
  function chips(list){ quick.innerHTML=''; list.forEach(function(c){ var b=document.createElement('button'); b.type='button'; b.textContent=c[0]; if(c[2]) b.className=c[2]; b.addEventListener('click',c[1]); quick.appendChild(b); }); log.scrollTop=log.scrollHeight; }
  function topicChips(){ chips(TOPICS.map(function(t){ return [t[0],function(){ add(t[0],'me'); bot(ANS[t[1]],afterAnswer); }]; }).concat([['Talk to Noah',talk,'kc-noah']])); }
  function afterAnswer(){ topicChips(); }

  function talk(){ add('Talk to Noah','me');
    if(chat){ goLive(); bot('You’re already chatting with Noah. Type your message below.'); return; }
    bot('Happy to connect you with Noah! Your messages go straight to him. In case you step away, what’s the best way to reach you?',function(){
      chips([['Email',function(){ pick('email'); }],['Call or text',function(){ pick('phone'); }]]); }); }
  function pick(kind){ add(kind==='email'?'Email':'Call or text','me'); lead.kind=kind; mode=kind;
    bot(kind==='email'?'What’s your email address?':'What’s your phone number?',function(){ chips([['Never mind',cancel]]); inp.type=kind==='email'?'email':'tel'; inp.placeholder=kind==='email'?'you@email.com':'(269) 555-1234'; inp.autocomplete=kind==='email'?'email':'tel'; inp.focus(); }); }
  function cancel(){ add('Never mind','me'); mode='ask'; resetInput(); bot('No problem. Anything else I can help with?',topicChips); }
  function resetInput(){ inp.type='text'; inp.placeholder='Ask a question…'; inp.autocomplete='off'; }

  /* ---- live chat with Noah (Supabase) ---- */
  function rpc(fn,args){ return fetch(SB_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify(args)})
    .then(function(r){ if(!r.ok) return r.text().then(function(t){ throw new Error(t); }); return r.json(); }); }
  function save(){ try{ localStorage.setItem(STORE,JSON.stringify(chat)); }catch(e){} }
  function noahMsg(m){ var el=add(m.body,'noah'); el.setAttribute('data-who','Noah'); return el; }
  function render(list,quiet){ list.forEach(function(m){ if(seen[m.id]) return; seen[m.id]=1; lastAt=m.created_at;
      if(m.sender==='noah'){ noahMsg(m); if(panel.hidden&&!quiet){ unread++; badge(); } } else add(m.body,'me'); }); }
  function badge(){ launch.classList.toggle('kc-unread',unread>0); launch.setAttribute('data-unread',unread||''); }
  function poll(){ if(!chat) return; var q=!lastAt; rpc('site_chat_fetch',{p_id:chat.id,p_token:chat.token,p_after:lastAt}).then(function(l){ render(l,q); }).catch(function(e){ if(/not found/.test(e.message)){ endLive(true); } });
    clearTimeout(pollT); pollT=setTimeout(poll, panel.hidden?15000:4000); }
  function goLive(){ mode='live'; resetInput(); inp.placeholder='Message Noah…'; if(statusEl) statusEl.textContent='Chatting with Noah · replies show up here';
    chips([['Back to quick answers',function(){ add('Back to quick answers','me'); mode='ask'; resetInput(); if(statusEl) statusEl.textContent='Instant answers · Noah replies fast'; bot('Sure! Your chat with Noah stays open. Tap “Talk to Noah” anytime to get back to it.',topicChips); }]]); }
  function endLive(silent){ chat=null; seen={}; lastAt=null; clearTimeout(pollT); try{ localStorage.removeItem(STORE); }catch(e){} if(!silent){ mode='ask'; resetInput(); topicChips(); } }
  function submitLead(){ chips([]);
    var first=(lead.question||'').trim()||'Hi Noah, I’d like to talk about a website.';
    rpc('site_chat_start',{p_name:lead.name||'',p_contact:lead.contact||'',p_contact_type:lead.kind||'',p_body:first,p_page:location.pathname}).then(function(r){
      chat={id:r.id,token:r.token}; save(); if(r.msg_id){ seen[r.msg_id]=1; lastAt=r.created_at; } done(true); poll(); }).catch(function(){ done(false); }); }
  function done(ok){
    if(!ok){ mode='ask'; resetInput(); bot('Sorry, that didn’t send. Please try again in a moment, or use the contact form on this page.',topicChips); return; }
    goLive();
    bot('Sent! Noah sees your message right away. If he’s away from his desk, he’ll reply '+(lead.kind==='email'?'by email':'by call or text')+'. You can keep typing here.'); }
  function sendLive(text){ if(!chat) return;
    rpc('site_chat_send',{p_id:chat.id,p_token:chat.token,p_body:text}).then(function(r){ seen[r.id]=1; lastAt=r.created_at; poll(); })
      .catch(function(e){ bot(/slow down/.test(e.message)?'Whoa, that’s a lot of messages! Give Noah a minute to catch up.':'That message didn’t send. Please try again.'); }); }

  function handle(text){
    if(mode==='email'){ if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)){ bot('Hmm, that email doesn’t look quite right. Could you check it?'); return; } lead.contact=text; mode='name'; resetInput(); bot('Thanks! And what’s your name?',function(){ chips([['Skip',function(){ add('Skip','me'); mode='question'; askQ(); }]]); inp.autocomplete='name'; inp.placeholder='Your name'; inp.focus(); }); return; }
    if(mode==='phone'){ var d=text.replace(/\D/g,''); if(d.length<10||d.length>11){ bot('Could you double-check that number? Please include the area code.'); return; } lead.contact=text; mode='name'; resetInput(); bot('Thanks! And what’s your name?',function(){ chips([['Skip',function(){ add('Skip','me'); mode='question'; askQ(); }]]); inp.autocomplete='name'; inp.placeholder='Your name'; inp.focus(); }); return; }
    if(mode==='name'){ lead.name=text; mode='question'; askQ(); return; }
    if(mode==='question'){ lead.question=text; chips([]); submitLead(); return; }
    if(mode==='live'){ sendLive(text); return; }
    var low=text.toLowerCase(), hit=null; for(var i=0;i<KEYS.length;i++){ if(KEYS[i][1].test(low)){ hit=KEYS[i][0]; break; } }
    if(hit) bot(ANS[hit],afterAnswer);
    else { lead.question=text; bot('Good question! Noah can answer that personally. Want to leave your email or phone number?',function(){ chips([['Email',function(){ pick('email'); }],['Call or text',function(){ pick('phone'); }],['No thanks',function(){ add('No thanks','me'); bot('No problem! You can also reach Noah anytime with the contact form on this page.',topicChips); }]]); }); }
  }
  function askQ(){ if(lead.question){ submitLead(); return; } inp.placeholder='Message Noah…'; inp.autocomplete='off';
    bot('What would you like to ask Noah?',function(){ chips([['Just say hi',function(){ add('Just say hi','me'); chips([]); submitLead(); }]]); inp.focus(); }); }

  form.addEventListener('submit',function(e){ e.preventDefault(); var v=inp.value.trim(); if(!v) return; inp.value=''; add(v,'me'); handle(v); });
  function open(){ panel.hidden=false; launch.setAttribute('aria-expanded','true'); unread=0; badge();
    if(!started){ started=true; bot('Hi! I’m the Kortz Made helper. Ask me anything about websites, photos, or pricing, or pick a topic below.',topicChips); }
    if(chat) poll();
    setTimeout(function(){ inp.focus(); },50); }
  function close(){ panel.hidden=true; launch.setAttribute('aria-expanded','false'); launch.focus(); }
  launch.addEventListener('click',function(){ panel.hidden?open():close(); });
  panel.querySelector('.kc-x').addEventListener('click',close);
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!panel.hidden) close(); });

  /* ---- resume a chat from an earlier visit ---- */
  try{ chat=JSON.parse(localStorage.getItem(STORE)||'null'); }catch(e){ chat=null; }
  if(chat&&chat.id&&chat.token){ started=true; add('Welcome back! Here’s your chat with Noah.','bot'); goLive(); poll(); } else chat=null;
  if(/[?&]chat=open/.test(location.search)) open();
})();
