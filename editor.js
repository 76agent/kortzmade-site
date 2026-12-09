/* ---- Owner edit mode + saved edits ---- */
(function(){
  /* runs everywhere: baked edits apply even without the Claude runtime */
  var PAGE=(location.pathname.split('/').pop()||'index.html').replace(/\.html$/,'')||'index';
  var TEXT_SEL='main :is(h1,h2,h3,h4,p,li,.mono,.tag,.price), :is(main,header) .ed-lbl';
  /* everything that can be dragged: photos, cards, the hero mockup, the form, section headers. Inner pieces stay movable on their own. */
  var MOVE_SEL='main :is(.frame,.photo,.postcard,.site,.pset,.pgrid img,.pkg,.step,.head,.pcar-head .pnav,.pdots,.tagrow,.cta,form,.about,.chat-card,.chat-face)';
  var BTN_SEL='main :is(a.btn,button.btn)';
  function btns(){ return [].filter.call(document.querySelectorAll(BTN_SEL),function(el){ return !el.closest('.edit-ui'); }); }
  function btnLabel(el){ return plain(el); }
  function clsOf(el){ return (el.getAttribute('class')||'').replace(/\bed-\S+/g,'').replace(/\s+/g,' ').trim(); }
  function keyOf(el){ var im=el.tagName==='IMG'?el:el.querySelector('img'), u=el.querySelector&&el.querySelector('use');
    var id=im?(im.getAttribute('src')||'').split('?')[0]:u?(u.getAttribute('href')||''):(el.textContent||'').replace(/\s+/g,' ').trim().slice(0,40);
    return clsOf(el)+'|'+id; }
  function matchMover(M,k,m,used){ var el=M[+k];
    if(m.key){ if(el&&!used.has(el)&&keyOf(el)===m.key){ used.add(el); return el; } for(var i=0;i<M.length;i++){ if(!used.has(M[i])&&keyOf(M[i])===m.key){ used.add(M[i]); return M[i]; } } return null; }
    if(el&&!used.has(el)&&clsOf(el)===(m.what||'')){ used.add(el); return el; } return null; }
  var db=null, editing=false, hist=[], bar, btn, toast;

  function texts(){ return [].filter.call(document.querySelectorAll(TEXT_SEL),function(el){
    if(el.classList.contains('ed-lbl')) return !el.closest('.edit-ui');
    if(el.matches('label')) return !el.closest('.edit-ui'); return !el.closest('.gear summary,.edit-ui,button,form,.follow-links') && !el.querySelector('p,li,h1,h2,h3,h4,blockquote,img,.ed-lbl,label') && [].every.call(el.querySelectorAll('svg'),function(v){ return v.matches('.arrow,.doodle,.spark1,.spk'); });
  }); }
  function movers(){ return [].slice.call(document.querySelectorAll(MOVE_SEL)).filter(function(el){ return !el.closest('.edit-ui'); }); }
  function key(list,el){ return String(list.indexOf(el)); }
  function clean(el){ var c=el.cloneNode(true); c.querySelectorAll('[data-dx],[data-dy],[data-s],[data-r],.ed-move').forEach(function(x){ x.style.translate=''; if(x.dataset.s){ x.style.scale=''; x.removeAttribute('data-s'); } if(x.dataset.r){ x.style.rotate=''; x.style.removeProperty('--r'); x.removeAttribute('data-r'); } x.removeAttribute('data-dx'); x.removeAttribute('data-dy'); x.classList.remove('ed-move','ed-dragging'); if(!x.getAttribute('class')) x.removeAttribute('class'); if(!x.getAttribute('style')) x.removeAttribute('style'); }); c.querySelectorAll('[style]').forEach(function(x){ x.style.cssText=x.style.cssText; if(!x.getAttribute('style')) x.removeAttribute('style'); }); return c.innerHTML; }
  function plain(el){ return (el.textContent||'').replace(/\s+/g,' ').trim(); }
  function imgs(){ return [].filter.call(document.querySelectorAll('main img'),function(el){ return !el.closest('.edit-ui'); }); }
  var origImg=new Map(); imgs().forEach(function(el){ origImg.set(el,el.getAttribute('src')); });
  var chip=null, chipFor=null, picker=null;
  function shrink(file){ return new Promise(function(res,rej){
    var fr=new FileReader(); fr.onerror=rej; fr.onload=function(){ var im=new Image(); im.onerror=rej; im.onload=function(){
      var max=1400, w=im.naturalWidth, h=im.naturalHeight, k=Math.min(1,max/Math.max(w,h));
      var png=/png|svg|gif|webp/.test(file.type) && hasAlpha(im);
      function go(m,q){ var c=document.createElement('canvas'); c.width=Math.round(w*k*m); c.height=Math.round(h*k*m);
        var x=c.getContext('2d'); if(!png){ x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); } x.drawImage(im,0,0,c.width,c.height);
        return c.toDataURL(png?'image/png':'image/jpeg',q); }
      var m=1,q=.85,d=go(m,q); while(d.length>230000 && (q>.5||m>.4)){ if(q>.55) q-=.1; else m*=.8; d=go(m,q); }
      res(d); }; im.src=fr.result; }; fr.readAsDataURL(file); }); }
  function hasAlpha(im){ try{ var c=document.createElement('canvas'),s=64; c.width=c.height=s; var x=c.getContext('2d'); x.drawImage(im,0,0,s,s); var d=x.getImageData(0,0,s,s).data; for(var i=3;i<d.length;i+=4) if(d[i]<250) return true; }catch(e){} return false; }
  function showChip(el){
    if(!editing) return; chipFor=el; var r=el.getBoundingClientRect(); if(r.width<30||r.height<30) return;
    chip.style.left=(r.left+window.scrollX+8)+'px'; chip.style.top=(r.top+window.scrollY+8)+'px'; chip.hidden=false;
  }
  var gv=null, gh=null, SNAP=7;
  function guides(){ if(gv) return; gv=document.createElement('div'); gh=document.createElement('div'); gv.className='edit-ui ed-guide ed-gv'; gh.className='edit-ui ed-guide ed-gh'; gv.hidden=gh.hidden=true; document.body.append(gv,gh); }
  function targets(el){
    var out=[]; texts().concat(movers(),btns()).forEach(function(t){ if(t===el||t.contains(el)||el.contains(t)||(picked.has(el)&&picked.has(t))) return; var r=t.getBoundingClientRect(); if(r.width<4||r.height<4||r.bottom<-200||r.top>innerHeight+200) return; out.push(r); });
    if(gridOn) gridXs().forEach(function(x){ out.push({left:x,right:x,width:0,top:-1e6,bottom:-1e6,height:0}); });
    return out;
  }
  var grid=null, gridOn=true; try{ gridOn=localStorage.getItem('mmw-grid')!=='0'; }catch(e){}
  function gridXs(){ var W=document.documentElement.clientWidth, outer=Math.min(1120,W), pad=16, l=(W-outer)/2+pad, w=outer-2*pad;
    return [l, l+w/3, l+w/2, l+2*w/3, l+w]; }
  function drawGrid(){ if(!grid){ grid=document.createElement('div'); grid.className='edit-ui ed-grid'; grid.setAttribute('aria-hidden','true'); document.body.appendChild(grid); }
    grid.hidden=!(editing&&gridOn); if(grid.hidden) return; var xs=gridXs(), H=innerHeight, html='';
    xs.forEach(function(x,i){ html+='<i class="gv'+(i===2?' mid':(i===0||i===4)?' edge':'')+'" style="left:'+x+'px"></i>'; });
    [H/3,H/2,2*H/3].forEach(function(y,i){ html+='<i class="gh'+(i===1?' mid':'')+'" style="top:'+y+'px"></i>'; });
    grid.innerHTML=html; }
  function toggleGrid(){ gridOn=!gridOn; try{ localStorage.setItem('mmw-grid',gridOn?'1':'0'); }catch(e){} var b=bar.querySelector('[data-a="grid"]'); if(b) b.classList.toggle('on',gridOn); drawGrid(); say(gridOn?'Grid on. Lines show the content edges, thirds and center. Things snap to them.':'Grid off.'); }
  window.addEventListener('resize',function(){ if(grid) drawGrid(); });
  function snap(base,ox,oy,T,ev){
    gv.hidden=gh.hidden=true; if(ev&&ev.altKey) return [ox,oy];
    var l=base.left+ox, t=base.top+oy, w=base.width, h=base.height;
    var mx=[l,l+w/2,l+w], my=[t,t+h/2,t+h], bx=null, by=null;
    T.forEach(function(r){ var tx=[r.left,r.left+r.width/2,r.right], ty=[r.top,r.top+r.height/2,r.bottom];
      mx.forEach(function(a){ tx.forEach(function(b){ var d=b-a; if(Math.abs(d)<=SNAP&&(!bx||Math.abs(d)<Math.abs(bx.d))) bx={d:d,x:b}; }); });
      my.forEach(function(a){ ty.forEach(function(b){ var d=b-a; if(Math.abs(d)<=SNAP&&(!by||Math.abs(d)<Math.abs(by.d))) by={d:d,y:b}; }); }); });
    if(bx){ ox+=bx.d; gv.style.left=bx.x+'px'; gv.hidden=false; }
    if(by){ oy+=by.d; gh.style.top=by.y+'px'; gh.hidden=false; }
    return [ox,oy];
  }
  function endSnap(){ if(gv){ gv.hidden=gh.hidden=true; } }
  var handle=null, handleFor=null;
  var lock=null;
  function placeHandle(el){ if(!handle) return; if(!el||el.classList.contains('ed-lbl')||!(el.matches(BTN_SEL)||el.isContentEditable)){ handle.hidden=true; if(el&&!el.classList.contains('ed-lbl')) handleFor=null; return; }
    handleFor=el; var r=el.getBoundingClientRect(), bt=el.matches(BTN_SEL);
    handle.style.left=(r.left+window.scrollX-30)+'px'; handle.style.top=(bt?(r.top+window.scrollY+r.height/2-14):(r.top+window.scrollY-2))+'px'; handle.hidden=false; }
  function placeSizer(el){ if(!sizer||!el) return; sizeFor=el; var r=el.getBoundingClientRect(); sizer.style.left=(r.right+window.scrollX-12)+'px'; sizer.style.top=(r.bottom+window.scrollY-12)+'px'; sizer.hidden=false; }
  function setLock(el){ if(lock&&lock!==el) lock.classList.remove('ed-active'); lock=el||null;
    if(pal) setTimeout(syncPal,0); setText(lock&&isStyleText(lock)&&!(picked&&picked.size>1)?lock:null);
    if(lock){ lock.classList.add('ed-active'); placeHandle(lock); placeSizer(lock); } else { if(handle) handle.hidden=true; if(sizer) sizer.hidden=true; handleFor=null; sizeFor=null; } }
  function onLockDown(e){ if(!editing||e.button!==0||e.target.closest('.edit-ui')) return; var el=itemAt(e.target); if(el&&!el.closest('main')) el=null;
    if(el) setLock(el); else { setLock(null); if(!e.shiftKey) clearPick(); if(e.target.closest('main')&&!e.target.closest('img,input,textarea,select,video,iframe')) marquee(e); } }
  function marquee(e){ e.preventDefault(); e.stopPropagation();
    var box=document.createElement('div'); box.className='edit-ui ed-marq'; document.body.appendChild(box);
    var x0=e.clientX+scrollX, y0=e.clientY+scrollY, moved=false, add=e.shiftKey;
    function rect(ev){ var x1=ev.clientX+scrollX, y1=ev.clientY+scrollY; return {l:Math.min(x0,x1),t:Math.min(y0,y1),r:Math.max(x0,x1),b:Math.max(y0,y1)}; }
    function mv(ev){ var q=rect(ev); if(!moved&&q.r-q.l<6&&q.b-q.t<6) return; moved=true;
      box.style.left=q.l+'px'; box.style.top=q.t+'px'; box.style.width=(q.r-q.l)+'px'; box.style.height=(q.b-q.t)+'px';
      if(ev.clientY>innerHeight-30) scrollBy(0,14); else if(ev.clientY<70) scrollBy(0,-14); }
    function up(ev){ document.removeEventListener('pointermove',mv); document.removeEventListener('pointerup',up); box.remove(); if(!moved) return;
      var q=rect(ev), hits=[];
      texts().concat(movers(),btns()).forEach(function(el){ if(!el.closest('main')||el.classList.contains('ed-lbl')) return; var r=el.getBoundingClientRect(); if(r.width<2||r.height<2) return;
        var l=r.left+scrollX, t=r.top+scrollY, ow=Math.min(q.r,l+r.width)-Math.max(q.l,l), oh=Math.min(q.b,t+r.height)-Math.max(q.t,t);
        if(ow>0&&oh>0&&ow*oh>=0.5*r.width*r.height) hits.push(el); });
      hits=hits.filter(function(el){ return !hits.some(function(o){ return o!==el&&o.contains(el); }); });
      if(!add) clearPick(); hits.forEach(function(el){ picked.add(el); el.classList.add('ed-sel'); });
      if(picked.size){ setLock(hits[0]||Array.from(picked)[0]); say(picked.size+' selected. Drag ⠿ or ⤡ on any of them to change them together. Click empty space or Esc to clear.'); }
      else say('Nothing there to select. Drag a box over text, stickers or buttons.'); }
    document.addEventListener('pointermove',mv); document.addEventListener('pointerup',up); }
  function onTextOver(e){ if(!editing||lock||(handle&&handle.classList.contains('ed-dragging'))||gfxIn(e.target)) return; var bt=e.target.closest(BTN_SEL);
    if(bt){ handleFor=bt; var rb=bt.getBoundingClientRect(); handle.style.left=(rb.left+window.scrollX-30)+'px'; handle.style.top=(rb.top+window.scrollY+rb.height/2-14)+'px'; handle.hidden=false; return; }
    var el=e.target.closest('[contenteditable="true"]'); if(!el) return;
    if(el.classList.contains('ed-lbl')){ handle.hidden=true; return; }
    handleFor=el; var r=el.getBoundingClientRect(); handle.style.left=(r.left+window.scrollX-30)+'px'; handle.style.top=(r.top+window.scrollY-2)+'px'; handle.hidden=false; }
  var picked=new Set();
  function groupFor(el){ return picked.has(el)&&picked.size>1 ? Array.from(picked) : [el]; }
  function syncHeroDX(x){ if(!heroFs(x)) return; var t=(getComputedStyle(x).translate||'').split(' '); x.dataset.dx=Math.round(parseFloat(t[0])||0); x.dataset.dy=Math.round(parseFloat(t[1])||0); }
  function startGroup(list){ return list.map(function(x){ syncHeroDX(x); return {el:x,dx:+(x.dataset.dx||0),dy:+(x.dataset.dy||0)}; }); }
  function moveGroup(g,ox,oy){ g.forEach(function(it){ var nx=Math.round(it.dx+ox), ny=Math.round(it.dy+oy); it.el.style.translate=nx+'px '+ny+'px';
    if(!it.el.style.position&&!(it.el instanceof SVGElement)&&getComputedStyle(it.el).position==='static') it.el.style.position='relative'; it.el.dataset.dx=nx; it.el.dataset.dy=ny; }); }
  function endGroup(g){ var ch=g.filter(function(it){ return +it.el.dataset.dx!==it.dx||+it.el.dataset.dy!==it.dy; });
    if(ch.length===1) hist.push({t:'move',el:ch[0].el,v:{dx:ch[0].dx,dy:ch[0].dy}}); else if(ch.length) hist.push({t:'group',items:ch.map(function(it){ return {el:it.el,v:{dx:it.dx,dy:it.dy}}; })}); }
  /* homepage title area: moves are saved relative to the title size so they hold at every window width */
  function heroFs(el){ var d=el&&el.closest&&el.closest('.hero > div'); if(!d) return 0; var h=d.querySelector('h1'); return h?parseFloat(getComputedStyle(h).fontSize)||0:0; }
  function heroTr(el,m){ var fs=m.hu?heroFs(el):0;
    if(fs){ var ex=m.dx/m.hu, ey=m.dy/m.hu; el.style.translate='calc(var(--h) * '+ex.toFixed(4)+') calc(var(--h) * '+ey.toFixed(4)+')'; el.dataset.dx=Math.round(ex*fs); el.dataset.dy=Math.round(ey*fs); }
    else { el.style.translate=m.dx+'px '+m.dy+'px'; el.dataset.dx=m.dx; el.dataset.dy=m.dy; } }
  /* save title-area moves from where the item really sits right now, measured against the title's current size */
  function huOf(el){ var fs=heroFs(el); if(!fs) return {};
    var t=(getComputedStyle(el).translate||'').split(' '), x=parseFloat(t[0])||0, y=parseFloat(t[1])||0;
    return {hu:Math.round(fs*100)/100, dx:Math.round(x*100)/100, dy:Math.round(y*100)/100}; }
  /* a graphic sitting inside editable text (like the hero cloud inside the title) is picked as the graphic, not the text */
  function gfxIn(t){ var m=moverOf(t), tx=t.closest('[contenteditable="true"]'); return (m&&tx&&tx.contains(m))?m:null; }
  function itemAt(t){ return t.closest(BTN_SEL)||gfxIn(t)||t.closest('[contenteditable="true"]:not(.ed-lbl)')||moverOf(t); }
  function onShiftPick(e){ if(!editing||!e.shiftKey||e.button!==0||e.target.closest('.edit-ui')) return; var el=itemAt(e.target); if(!el||!el.closest('main')) return;
    e.preventDefault(); e.stopPropagation(); if(picked.has(el)){ picked.delete(el); el.classList.remove('ed-sel'); } else { picked.add(el); el.classList.add('ed-sel'); }
    say(picked.size? picked.size+' selected. Drag or resize any of them to change them together. Esc clears.' : 'Selection cleared.'); }
  function clearPick(){ picked.forEach(function(el){ el.classList.remove('ed-sel'); }); picked.clear(); }
  function dragText(e){
    if(e.button!==0||!handleFor) return; e.preventDefault(); e.stopPropagation();
    var el=handleFor; syncHeroDX(el); var sx=e.clientX, sy=e.clientY, dx=+(el.dataset.dx||0), dy=+(el.dataset.dy||0), prev={dx:dx,dy:dy};
    var hl=parseFloat(handle.style.left), ht=parseFloat(handle.style.top);
    handle.setPointerCapture(e.pointerId); handle.classList.add('ed-dragging'); el.classList.add('ed-dragging'); el.blur();
    guides(); var base=el.getBoundingClientRect(), G=startGroup(groupFor(el)), T=targets(el).filter(function(){return true}); if(G.length>1){ var gs=G.map(function(g){return g.el}); T=targets(el).filter(function(r){return true}); }
    function mv(ev){ var o=snap(base,ev.clientX-sx,ev.clientY-sy,T,ev), ox=o[0], oy=o[1]; moveGroup(G,ox,oy);
      handle.style.left=(hl+ox)+'px'; handle.style.top=(ht+oy)+'px'; }
    function up(){ endSnap(); handle.removeEventListener('pointermove',mv); handle.removeEventListener('pointerup',up); handle.classList.remove('ed-dragging'); el.classList.remove('ed-dragging'); endGroup(G); if(lock) placeSizer(lock); }
    handle.addEventListener('pointermove',mv); handle.addEventListener('pointerup',up);
  }
  /* click-and-drag text and buttons directly: a drag moves it, a plain click starts typing */
  var pressFocus=false;
  function caretAt(x,y){ var r=null; if(document.caretRangeFromPoint) r=document.caretRangeFromPoint(x,y); else if(document.caretPositionFromPoint){ var p=document.caretPositionFromPoint(x,y); if(p){ r=document.createRange(); r.setStart(p.offsetNode,p.offset); } }
    if(r){ var sel=getSelection(); sel.removeAllRanges(); sel.addRange(r); } }
  function onPressDrag(e){
    if(!editing||e.button!==0||e.shiftKey||e.target.closest('.edit-ui')||gfxIn(e.target)) return;
    var bt=e.target.closest(BTN_SEL), tx=e.target.closest('[contenteditable="true"]'), el=bt||(tx&&!tx.classList.contains('ed-lbl')?tx:null);
    if(!el||!el.closest('main')) return;
    var typing=document.activeElement&&document.activeElement.isContentEditable&&(el===document.activeElement||el.contains(document.activeElement));
    if(typing) return; /* already typing here: let the mouse select text */
    e.preventDefault(); pressFocus=true;
    var sx=e.clientX, sy=e.clientY, moved=false, G=null, base=null, T=null, hl=0, ht=0;
    function mv(ev){ if(!moved){ if(Math.abs(ev.clientX-sx)<4&&Math.abs(ev.clientY-sy)<4) return; moved=true;
        if(document.activeElement&&document.activeElement.blur) document.activeElement.blur(); getSelection().removeAllRanges();
        guides(); base=el.getBoundingClientRect(); G=startGroup(groupFor(el)); T=targets(el); el.classList.add('ed-dragging'); document.body.classList.add('ed-moving');
        hl=parseFloat(handle.style.left)||0; ht=parseFloat(handle.style.top)||0; }
      ev.preventDefault(); var o=snap(base,ev.clientX-sx,ev.clientY-sy,T,ev); moveGroup(G,o[0],o[1]);
      if(handleFor===el){ handle.style.left=(hl+o[0])+'px'; handle.style.top=(ht+o[1])+'px'; } }
    function up(ev){ window.removeEventListener('pointermove',mv); window.removeEventListener('pointerup',up); pressFocus=false;
      if(moved){ endSnap(); el.classList.remove('ed-dragging'); document.body.classList.remove('ed-moving'); endGroup(G); if(lock){ placeHandle(lock); placeSizer(lock); } return; }
      var t=bt?(bt.querySelector('.ed-lbl')||null):el; if(t&&t.isContentEditable){ t.focus(); caretAt(ev.clientX,ev.clientY); } }
    window.addEventListener('pointermove',mv); window.addEventListener('pointerup',up);
  }
  document.addEventListener('mousedown',function(e){ if(pressFocus) e.preventDefault(); },true);
  var sizer=null, sizeFor=null;
  function moverOf(t){ var M=movers(); var el=t.closest(MOVE_SEL); while(el&&M.indexOf(el)<0) el=el.parentElement&&el.parentElement.closest(MOVE_SEL); return el; }
  function onSizeOver(e){ if(!editing||lock||(sizer&&sizer.classList.contains('ed-dragging'))||e.target.closest('.edit-ui')) return;
    var t=e.target, el=t.closest(BTN_SEL)||gfxIn(t)||(t.closest('[contenteditable="true"]:not(.ed-lbl)'))||moverOf(t);
    if(!el||!el.closest('main')) return; sizeFor=el; var r=el.getBoundingClientRect();
    sizer.style.left=(r.right+window.scrollX-12)+'px'; sizer.style.top=(r.bottom+window.scrollY-12)+'px'; sizer.hidden=false; }
  function dragSize(e){
    if(e.button!==0||!sizeFor) return; e.preventDefault(); e.stopPropagation();
    var el=sizeFor, GS=groupFor(el).map(function(x){ return {el:x,s:+(x.dataset.s||1)}; }), r=el.getBoundingClientRect(), s0=+(el.dataset.s||1), w0=r.width/1, h0=r.height, sx=e.clientX, sy=e.clientY;
    var l0=parseFloat(sizer.style.left), t0=parseFloat(sizer.style.top);
    sizer.setPointerCapture(e.pointerId); sizer.classList.add('ed-dragging'); el.classList.add('ed-dragging'); if(el.blur) el.blur();
    function mv(ev){ var ddx=ev.clientX-sx, ddy=(ev.clientY-sy)*w0/Math.max(h0,1), d=Math.abs(ddx)>=Math.abs(ddy)?ddx:ddy; var k=Math.min(4,Math.max(.25,(w0+d)/w0));
      GS.forEach(function(g){ var ns=Math.round(g.s*k*100)/100; g.el.style.scale=String(ns); g.el.dataset.s=ns; }); var r2=el.getBoundingClientRect(); sizer.style.left=(r2.right+window.scrollX-12)+'px'; sizer.style.top=(r2.bottom+window.scrollY-12)+'px'; }
    function up(){ sizer.removeEventListener('pointermove',mv); sizer.removeEventListener('pointerup',up); sizer.classList.remove('ed-dragging'); el.classList.remove('ed-dragging'); if(lock) placeHandle(lock);
      var ch=GS.filter(function(g){ return +g.el.dataset.s!==g.s; });
      if(ch.length===1) hist.push({t:'scale',el:ch[0].el,v:ch[0].s}); else if(ch.length) hist.push({t:'gscale',items:ch.map(function(g){ return {el:g.el,v:g.s}; })}); }
    sizer.addEventListener('pointermove',mv); sizer.addEventListener('pointerup',up);
  }
  function setRot(el,v){ el.style.rotate=v; if(v) el.style.setProperty('--r',v); else el.style.removeProperty('--r'); }
  var COLS=['ink','lake','pine','sun','muted','paper'];
  function setCol(el,c){ if(c){ el.classList.add('ed-col'); el.style.setProperty('--c','var(--'+(c==='ink'?'ink':c)+')'); el.dataset.col=c; if(el.matches(BTN_SEL)) el.classList.toggle('ed-col-lt',c==='sun'||c==='paper'); }
    else { el.classList.remove('ed-col','ed-col-lt'); el.style.removeProperty('--c'); delete el.dataset.col; } }
  function colorable(el){ return !!el&&(el.isContentEditable||el.matches(BTN_SEL)||el instanceof SVGElement||el.tagName==='I'||el.classList.contains('rule')); }
  var pal=null;
  function syncPal(){ if(!pal) return; var t=lock; if(!editing||!t||!colorable(t)||isStyleText(t)||t.classList.contains('ed-dragging')){ pal.hidden=true; return; }
    var r=t.getBoundingClientRect(); pal.style.left=Math.max(6,r.left+scrollX)+'px'; pal.style.top=(r.bottom+scrollY+10)+'px'; pal.hidden=false;
    var cur=t.dataset.col||''; pal.querySelectorAll('button').forEach(function(b){ b.classList.toggle('on',(b.dataset.c||'')===cur); }); }
  function applyCol(c){ if(!lock) return; var G=groupFor(lock).filter(colorable); if(!G.length) return;
    hist.push({t:'col',items:G.map(function(x){ return {el:x,v:x.dataset.col||''}; })}); G.forEach(function(x){ setCol(x,c); }); syncPal();
    say(c?('Color: '+c+(G.length>1?' ('+G.length+' items)':'')+'. Save changes to keep it.'):'Back to its original color.'); }
  /* highlighter: select words while typing, pick a highlight color */
  var hlbar=null;
  function selInEditable(){ var sel=getSelection(); if(!sel.rangeCount||sel.isCollapsed) return null; var r=sel.getRangeAt(0), n=r.commonAncestorContainer; var el=(n.nodeType===1?n:n.parentElement); el=el&&el.closest('[contenteditable="true"]'); if(!el||!el.closest('main')||el.classList.contains('ed-lbl')) return null; return {r:r,el:el}; }
  function syncHl(){ if(!hlbar) return; var s=editing&&selInEditable(); if(!s){ hlbar.hidden=true; return; } var b=s.r.getBoundingClientRect(); hlbar.hidden=false;
    hlbar.style.left=Math.max(6,b.left+scrollX+b.width/2-hlbar.offsetWidth/2)+'px'; hlbar.style.top=(b.top+scrollY-hlbar.offsetHeight-10)+'px'; }
  function unwrap(m){ var p=m.parentNode; while(m.firstChild) p.insertBefore(m.firstChild,m); p.removeChild(m); p.normalize(); }
  function applyHl(c){ var s=selInEditable(); if(!s) return; var r=s.r;
    s.el.querySelectorAll('mark.hl').forEach(function(m){ if(r.intersectsNode(m)) unwrap(m); });
    if(c){ var sel=getSelection(); if(!sel.rangeCount) return; r=sel.getRangeAt(0); var m=document.createElement('mark'); m.className='hl hl-'+c; m.appendChild(r.extractContents()); m.querySelectorAll('mark.hl').forEach(unwrap); r.insertNode(m); sel.removeAllRanges(); var nr=document.createRange(); nr.selectNodeContents(m); sel.addRange(nr); }
    say(c?'Highlighted. Click outside the text, then Save changes to keep it.':'Highlight removed.'); syncHl(); }
  document.addEventListener('selectionchange',function(){ if(hlbar) requestAnimationFrame(syncHl); });
  var rot=null, trash=null;
  function delEls(list){ list=list.filter(function(x){ return x&&!x.classList.contains('ed-del'); }); if(!list.length) return;
    list.forEach(function(x){ if(x.blur) x.blur(); x.classList.add('ed-del'); x.dataset.del='1'; });
    hist.push({t:'del',items:list}); clearPick(); setLock(null);
    say('Deleted '+(list.length>1?list.length+' items':'it')+'. Undo brings it back. Save changes to make it permanent.'); }
  function delSel(){ var base=lock||sizeFor; if(picked.size) delEls(Array.from(picked)); else if(base) delEls([base]); }
  function syncRot(){ syncPal(); if(!rot) return; if(sizer.hidden||!sizeFor){ rot.hidden=true; if(trash) trash.hidden=true; return; } var r=sizeFor.getBoundingClientRect();
    if(!rot.classList.contains('ed-dragging')){ rot.style.left=(r.left+r.width/2+window.scrollX-12)+'px'; rot.style.top=(r.top+window.scrollY-36)+'px'; } rot.hidden=false;
    if(trash){ trash.style.left=(r.right+window.scrollX-12)+'px'; trash.style.top=(r.top+window.scrollY-36)+'px'; trash.hidden=false; } }
  function dragRot(e){
    if(e.button!==0||!sizeFor) return; e.preventDefault(); e.stopPropagation();
    var el=sizeFor, GR=groupFor(el).map(function(x){ return {el:x,r:+(x.dataset.r||0)}; }), b=el.getBoundingClientRect(), cx=b.left+b.width/2, cy=b.top+b.height/2;
    var a0=Math.atan2(e.clientY-cy,e.clientX-cx)*180/Math.PI, r0=+(el.dataset.r||0);
    rot.setPointerCapture(e.pointerId); rot.classList.add('ed-dragging'); el.classList.add('ed-dragging'); if(el.blur) el.blur();
    function mv(ev){ var d=Math.atan2(ev.clientY-cy,ev.clientX-cx)*180/Math.PI-a0, nr=r0+d; nr=((nr+540)%360)-180;
      if(!ev.altKey){ var q=Math.round(nr/45)*45; if(Math.abs(nr-q)<4) nr=q; }
      nr=Math.round(nr*10)/10; var dd=nr-r0;
      GR.forEach(function(g){ var v=Math.round((g.r+dd)*10)/10; v=((v+540)%360)-180; if(Math.abs(v)<0.05) v=0; setRot(g.el,v?v+'deg':''); g.el.dataset.r=v; });
      say('Rotated '+Math.round(nr)+'°'+(GR.length>1?' (all '+GR.length+' selected)':'')+'. Snaps at 0°, 45°, 90°. Hold Alt to rotate freely. Double-click ⟳ to straighten.'); }
    function up(){ rot.removeEventListener('pointermove',mv); rot.removeEventListener('pointerup',up); rot.classList.remove('ed-dragging'); el.classList.remove('ed-dragging');
      var ch=GR.filter(function(g){ return +g.el.dataset.r!==g.r; }); if(ch.length) hist.push({t:'grot',items:ch.map(function(g){ return {el:g.el,v:g.r}; })});
      placeSizer(el); if(lock) placeHandle(lock); }
    rot.addEventListener('pointermove',mv); rot.addEventListener('pointerup',up);
  }
  function straighten(){ if(!sizeFor) return; var G=groupFor(sizeFor).filter(function(x){ return +x.dataset.r; }); if(!G.length) return;
    hist.push({t:'grot',items:G.map(function(x){ return {el:x,v:+x.dataset.r}; })}); G.forEach(function(x){ setRot(x,''); x.dataset.r=0; }); placeSizer(sizeFor); say('Straightened.'); }
  function onImgOver(e){ var el=e.target.closest('main img'); if(!el||el.closest('.edit-ui')) return;
    var f=el.closest('.flip'); if(f) el=f.querySelector('img.on')||el; showChip(el); }
  function replaceImg(){ if(!chipFor) return; picker.value=''; picker.click(); }
  function onPick(){ var f=picker.files&&picker.files[0], el=chipFor; if(!f||!el) return;
    if(!/^image\//.test(f.type)){ say('That file isn’t an image.'); return; }
    say('Preparing image…');
    shrink(f).then(function(d){ hist.push({t:'img',el:el,v:el.getAttribute('src')}); el.src=d; el.classList.add('ed-changed'); say('Image replaced. Save to keep it.'); })
      .catch(function(){ say('Couldn’t read that image. Try a JPG or PNG.'); });
  }

  // remember originals before anything is applied
  (function wrapLabels(){
    document.querySelectorAll('main a.btn, main button.btn').forEach(function(b){
      if(b.closest('.edit-ui')||b.querySelector('.ed-lbl')) return;
      var w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT,{acceptNode:function(n){ return n.nodeValue.trim()&&!n.parentNode.closest('svg')?1:3; }}), n=w.nextNode();
      if(!n) return;
      var p=n.parentNode;
      if(p!==b && p.childNodes.length===1){ p.classList.add('ed-lbl'); return; }
      var sp=document.createElement('span'); sp.className='ed-lbl'; var t=n.nodeValue, lead=t.match(/^\s*/)[0], trail=t.match(/\s*$/)[0];
      sp.textContent=t.trim(); var f=document.createDocumentFragment(); if(lead) f.append(lead); f.append(sp); if(trail) f.append(trail); p.replaceChild(f,n);
    });
  })();
  var origText=new Map(); texts().forEach(function(el){ origText.set(el,{html:clean(el),text:plain(el)}); });

  function setS(el,m){ if(m&&m.s&&m.s!==1){ el.style.scale=String(m.s); el.dataset.s=m.s; } if(m&&m.r){ setRot(el,m.r+'deg'); el.dataset.r=m.r; } }
  function applySaved(d){
    if(!d) return;
    var T=texts();
    var used=new Set();
    function find(k,orig){ var el=T[+k]; if(el&&!used.has(el)&&origText.get(el)&&origText.get(el).text===orig){ used.add(el); return el; }
      for(var i=0;i<T.length;i++){ if(!used.has(T[i])&&origText.get(T[i])&&origText.get(T[i]).text===orig){ used.add(T[i]); return T[i]; } } return null; }
    Object.keys(d.texts||{}).forEach(function(k){ var s=d.texts[k], el=find(k,s.orig); if(el){ el.innerHTML=s.html; el.classList.add('ed-changed'); } });
    var sameLayout=(d.wide===undefined?true:d.wide)===(innerWidth>860);
    if(sameLayout) Object.keys(d.tmoves||{}).forEach(function(k){ var m=d.tmoves[k], el=T[+k]; if(m.orig){ used.clear(); el=find(k,m.orig); } if(el&&!el.classList.contains('ed-lbl')){ setS(el,m); heroTr(el,m); el.style.position=el.style.position||'relative'; } });
    if(d.cols){ var Tc=texts(), uc=new Set(); Object.keys(d.cols.t||{}).forEach(function(k){ var o=d.cols.t[k].orig, el=Tc[+k]; if(!(el&&origText.get(el)&&origText.get(el).text===o&&!uc.has(el))){ el=null; for(var i=0;i<Tc.length;i++){ if(!uc.has(Tc[i])&&origText.get(Tc[i])&&origText.get(Tc[i]).text===o){ el=Tc[i]; break; } } } if(el){ uc.add(el); setCol(el,d.cols.t[k].col); } });
      var Bc=btns(), ubc=new Set(); Object.keys(d.cols.b||{}).forEach(function(k){ var l=d.cols.b[k].label, el=Bc[+k]; if(!(el&&btnLabel(el)===l&&!ubc.has(el))){ el=null; for(var i=0;i<Bc.length;i++){ if(!ubc.has(Bc[i])&&btnLabel(Bc[i])===l){ el=Bc[i]; break; } } } if(el){ ubc.add(el); setCol(el,d.cols.b[k].col); } });
      var Mc=movers(), umc=new Set(); Object.keys(d.cols.m||{}).forEach(function(k){ var el=matchMover(Mc,k,d.cols.m[k],umc); if(el) setCol(el,d.cols.m[k].col); }); }
    if(d.dels){ var hide=function(el){ if(el){ el.classList.add('ed-del'); el.dataset.del='1'; } };
      var Td=texts(), ud=new Set(); Object.keys(d.dels.t||{}).forEach(function(k){ var o=d.dels.t[k].orig, el=Td[+k]; if(!(el&&origText.get(el)&&origText.get(el).text===o&&!ud.has(el))){ el=null; for(var i=0;i<Td.length;i++){ if(!ud.has(Td[i])&&origText.get(Td[i])&&origText.get(Td[i]).text===o){ el=Td[i]; break; } } } if(el){ ud.add(el); hide(el); } });
      var Bd=btns(), ub=new Set(); Object.keys(d.dels.b||{}).forEach(function(k){ var l=d.dels.b[k].label, el=Bd[+k]; if(!(el&&btnLabel(el)===l&&!ub.has(el))){ el=null; for(var i=0;i<Bd.length;i++){ if(!ub.has(Bd[i])&&btnLabel(Bd[i])===l){ el=Bd[i]; break; } } } if(el){ ub.add(el); hide(el); } });
      var Md=movers(), um=new Set(); Object.keys(d.dels.m||{}).forEach(function(k){ hide(matchMover(Md,k,d.dels.m[k],um)); }); }
    var I=imgs();
    if(db) Object.keys(d.images||{}).forEach(function(k){ var el=I[+k], m=d.images[k]; if(!el||origImg.get(el)!==m.orig){ el=null; for(var j=0;j<I.length;j++){ if(origImg.get(I[j])===m.orig){ el=I[j]; break; } } } if(!el) return;
      db.doc('edits/'+PAGE+'/images/'+k).get().then(function(sn){ if(sn&&sn.exists&&sn.data().data){ el.src=sn.data().data; el.classList.add('ed-changed'); } }).catch(function(){}); });
    var M=movers();
    if(sameLayout){ var B=btns(), usedB=new Set(); Object.keys(d.bmoves||{}).forEach(function(k){ var m=d.bmoves[k], el=B[+k];
      if(!el||btnLabel(el)!==m.label||usedB.has(el)){ el=null; for(var i=0;i<B.length;i++){ if(!usedB.has(B[i])&&btnLabel(B[i])===m.label){ el=B[i]; break; } } }
      if(el){ usedB.add(el); heroTr(el,m); if(getComputedStyle(el).position==='static') el.style.position='relative'; setS(el,m); } }); }
    renderBoxes(d.boxes);
    if(d.tstyle){ var Ts=texts(), uts=new Set(); Object.keys(d.tstyle).forEach(function(k){ var s=d.tstyle[k], o=s.orig, el=Ts[+k]; if(!(el&&origText.get(el)&&origText.get(el).text===o&&!uts.has(el))){ el=null; for(var i=0;i<Ts.length;i++){ if(!uts.has(Ts[i])&&origText.get(Ts[i])&&origText.get(Ts[i]).text===o){ el=Ts[i]; break; } } }
      if(el){ uts.add(el); el._ts={font:BOX_FONTS.some(function(f){ return f.k===s.font; })?s.font:'',color:s.color?safeCol(s.color):'',size:Math.max(0,Math.min(160,+s.size||0)),bold:(s.bold===null||s.bold===undefined)?null:!!s.bold}; styleText(el); } }); }
    var usedM=new Set(); if(sameLayout) Object.keys(d.moves||{}).forEach(function(k){ var m=d.moves[k], el=matchMover(M,k,m,usedM); if(el){ setS(el,m); heroTr(el,m); } });
  }

  /* ---- Text boxes: free-floating text the owner adds, with its own font, color and size ---- */
  var BOX_FONTS=[
    {k:'display',label:'Headline (site)',css:'var(--f-display)'},
    {k:'body',label:'Body (site)',css:'var(--f-body)'},
    {k:'playfair',label:'Playfair (serif)',css:"'Playfair Display',Georgia,serif",g:'Playfair+Display:wght@400;700'},
    {k:'pacifico',label:'Pacifico (script)',css:"'Pacifico',cursive",g:'Pacifico'},
    {k:'caveat',label:'Caveat (handwritten)',css:"'Caveat',cursive",g:'Caveat:wght@500;700'},
    {k:'bebas',label:'Bebas Neue (tall caps)',css:"'Bebas Neue',Impact,sans-serif",g:'Bebas+Neue'},
    {k:'fredoka',label:'Fredoka (rounded)',css:"'Fredoka',Arial,sans-serif",g:'Fredoka:wght@400;600'},
    {k:'mono',label:'Space Mono (typewriter)',css:"'Space Mono',monospace",g:'Space+Mono:wght@400;700'}];
  var BOX_COLS=[['var(--ink)','Text'],['var(--pine)','Green'],['var(--hero-em)','Orange'],['var(--muted)','Gray'],['#ffffff','White'],['#111111','Black']];
  var boxWrap=null, boxBar=null, activeBox=null, fontsLoaded={};
  function fontOf(k){ for(var i=0;i<BOX_FONTS.length;i++) if(BOX_FONTS[i].k===k) return BOX_FONTS[i]; return BOX_FONTS[1]; }
  function loadFonts(keys){ var need=keys.map(fontOf).filter(function(f){ return f.g&&!fontsLoaded[f.k]; }); if(!need.length) return;
    need.forEach(function(f){ fontsLoaded[f.k]=1; }); var l=document.createElement('link'); l.rel='stylesheet';
    l.href='https://fonts.googleapis.com/css2?'+need.map(function(f){ return 'family='+f.g; }).join('&')+'&display=swap'; document.head.appendChild(l); }
  function safeCol(c){ c=String(c||''); return (/^var\(--[a-z0-9-]+\)$/.test(c)||/^#[0-9a-f]{3,8}$/i.test(c)||/^grad:(var\(--[a-z0-9-]+\)|#[0-9a-f]{3,8},#[0-9a-f]{3,8})$/i.test(c))?c:'var(--ink)'; }
  var BOX_GRADS=[['grad:var(--text-grad)','Site gradient (like the headline)','var(--text-grad)'],['grad:#ff8a1f,#e83e8c','Sunset','linear-gradient(90deg,#ff8a1f,#e83e8c)'],['grad:#2b6bff,#1fb35a','Lake','linear-gradient(90deg,#2b6bff,#1fb35a)'],['grad:#7b5cff,#2b4cff','Lilac','linear-gradient(90deg,#7b5cff,#2b4cff)']];
  function gradCss(c){ var v=c.slice(5); return v.indexOf('var(')===0?v:'linear-gradient(90deg,'+v+')'; }
  function paintText(t,c){ c=safeCol(c);
    if(c.indexOf('grad:')===0){ t.style.backgroundImage=gradCss(c); t.style.webkitBackgroundClip=t.style.backgroundClip='text'; t.style.color='transparent'; t.style.webkitTextFillColor='transparent'; t.style.display='inline-block'; }
    else { t.style.backgroundImage=''; t.style.webkitBackgroundClip=t.style.backgroundClip=''; t.style.webkitTextFillColor=''; t.style.display=''; t.style.color=c; } }
  function wrapBoxes(){ if(!boxWrap){ boxWrap=document.createElement('div'); boxWrap.className='mmw-boxes'; document.body.appendChild(boxWrap);
      var t=null, later=function(){ clearTimeout(t); t=setTimeout(placeBoxes,100); };
      addEventListener('resize',later); addEventListener('load',later); if(document.fonts&&document.fonts.ready) document.fonts.ready.then(later);
      try{ new ResizeObserver(later).observe(document.body); }catch(e){} } return boxWrap; }
  function bPath(el){ var main=document.querySelector('main'); if(!main||!main.contains(el)||el===main) return null; var p=[];
    while(el&&el!==main){ var i=0,s=el; while((s=s.previousElementSibling)) i++; p.unshift(i); el=el.parentElement; } return p.join('/'); }
  function bByPath(p){ var el=document.querySelector('main'); if(!p||!el) return null; var parts=p.split('/'); for(var i=0;i<parts.length;i++){ el=el&&el.children[+parts[i]]; } return el||null; }
  function bAnchor(x,y){ var el=document.elementFromPoint(x,y); if(!el||!el.closest('main')||el.closest('.edit-ui,.mmw-box')) return {path:null};
    while(el&&el.tagName!=='MAIN'&&(el.getBoundingClientRect().width<40||el.tagName==='SPAN'||el.tagName==='svg'||el.tagName==='path'||el.tagName==='use')) el=el.parentElement;
    if(!el||el.tagName==='MAIN') return {path:null}; var r=el.getBoundingClientRect(); return {path:bPath(el),ox:Math.round(x-r.left),oy:Math.round(y-r.top)}; }
  function placeBox(b){ var d=b._d, el=bByPath(d.path), x=d.x, y=d.y;
    if(el&&el.getClientRects().length){ var r=el.getBoundingClientRect(); x=r.left+scrollX+d.ox; y=r.top+scrollY+d.oy; }
    var W=document.documentElement.clientWidth; x=Math.max(8,Math.min(x,W-Math.min(b.offsetWidth,W-16)-8));
    b.style.left=x+'px'; b.style.top=y+'px'; if(b===activeBox) placeBoxBar(); }
  function placeBoxes(){ if(!boxWrap) return; [].forEach.call(boxWrap.children,placeBox); }
  function styleBox(b){ var d=b._d, t=b.firstChild; t.style.fontFamily=fontOf(d.font).css; paintText(t,d.color); t.style.fontSize=(+d.size||24)+'px';
    t.style.fontWeight=d.bold?'700':''; b.style.width=d.w?d.w+'px':''; loadFonts([d.font]); }
  function makeBox(d){ var b=document.createElement('div'); b.className='mmw-box'; b._d=d; b.dataset.bid=d.id;
    var t=document.createElement('div'); t.className='mb-t'; t.textContent=d.text||''; b.appendChild(t); wrapBoxes().appendChild(b); styleBox(b); placeBox(b);
    if(editing) boxEditable(b,true); return b; }
  function renderBoxes(list){ if(boxWrap) boxWrap.innerHTML=''; (list||[]).forEach(function(d){ if(d&&d.id) makeBox(Object.assign({},d)); }); }
  function boxAnchorNow(b){ var r=b.getBoundingClientRect(), vis=b.style.visibility; b.style.visibility='hidden'; if(boxBar) boxBar.style.visibility='hidden';
    var a=bAnchor(r.left+2,r.top+2); b.style.visibility=vis; if(boxBar) boxBar.style.visibility='';
    b._d.path=a.path; b._d.ox=a.ox||0; b._d.oy=a.oy||0; b._d.x=Math.round(r.left+scrollX); b._d.y=Math.round(r.top+scrollY); }
  function addBox(){ var d={id:'b'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),text:'Your text here',font:'display',color:'var(--ink)',size:32,bold:false,w:0,
      x:Math.round(scrollX+innerWidth/2-150),y:Math.round(scrollY+innerHeight/2-30),path:null,ox:0,oy:0};
    var b=makeBox(d); boxAnchorNow(b); hist.push({t:'boxadd',el:b}); setBox(b);
    var t=b.firstChild; t.focus(); var r=document.createRange(); r.selectNodeContents(t); var s=getSelection(); s.removeAllRanges(); s.addRange(r);
    say('Text box added. Type your text, drag its edge to move it, and use the bar above it to change the font, color and size.'); }
  function delBox(b){ if(!b) return; if(b===activeBox) setBox(null); b.remove(); hist.push({t:'boxdel',el:b}); say('Text box deleted. Undo brings it back.'); }
  function boxEditable(b,on){ var t=b.firstChild; b.classList.toggle('mb-edit',on);
    if(on){ t.contentEditable='true'; t.spellcheck=true; t.onpaste=onPaste; t.oninput=function(){ b._d.text=t.innerText; if(b===activeBox) placeBoxBar(); }; b.onpointerdown=boxPress; }
    else { t.removeAttribute('contenteditable'); t.onpaste=t.oninput=null; b.onpointerdown=null; } }
  function boxPress(e){ var b=e.currentTarget; if(e.button!==0) return; e.stopPropagation(); setBox(b);
    var t=b.firstChild, typing=document.activeElement===t; if(typing&&e.target===t) return;
    e.preventDefault(); var sx=e.clientX, sy=e.clientY, l0=parseFloat(b.style.left)||0, t0=parseFloat(b.style.top)||0, moved=false;
    function mv(ev){ if(!moved){ if(Math.abs(ev.clientX-sx)<4&&Math.abs(ev.clientY-sy)<4) return; moved=true; if(document.activeElement&&document.activeElement.blur) document.activeElement.blur(); b.classList.add('mb-drag'); }
      b.style.left=(l0+ev.clientX-sx)+'px'; b.style.top=(t0+ev.clientY-sy)+'px'; placeBoxBar(); }
    function up(ev){ removeEventListener('pointermove',mv); removeEventListener('pointerup',up);
      if(moved){ b.classList.remove('mb-drag'); boxAnchorNow(b); return; }
      t.focus(); caretAt(ev.clientX,ev.clientY); }
    addEventListener('pointermove',mv); addEventListener('pointerup',up); }
  /* the same toolbar styles the page's own text: font, color or gradient, size, bold */
  var activeText=null;
  function isStyleText(el){ return !!el&&el.isContentEditable&&!el.classList.contains('ed-lbl')&&!!el.closest('main')&&!el.closest('.mmw-box'); }
  function txtD(el){ if(!el._ts) el._ts={font:'',color:'',size:0,bold:null}; return el._ts; }
  function tsEmpty(d){ return !d||(!d.font&&!d.color&&!d.size&&(d.bold===null||d.bold===undefined)); }
  function paintEl(el,c){ if(c&&c.indexOf('grad:')===0){ el.style.backgroundImage=gradCss(c); el.style.webkitBackgroundClip=el.style.backgroundClip='text'; el.style.color='transparent'; el.style.webkitTextFillColor='transparent'; el.style.width='fit-content'; el.style.maxWidth='100%'; }
    else { el.style.backgroundImage=''; el.style.webkitBackgroundClip=el.style.backgroundClip=''; el.style.webkitTextFillColor=''; el.style.width=''; el.style.maxWidth=''; el.style.color=c?safeCol(c):''; } }
  function styleText(el){ var d=el._ts||{}; el.style.fontFamily=d.font?fontOf(d.font).css:''; el.style.fontSize=d.size?d.size+'px':'';
    el.style.fontWeight=(d.bold===null||d.bold===undefined)?'':(d.bold?'700':'400'); if(d.color) setCol(el,''); paintEl(el,d.color||''); if(d.font) loadFonts([d.font]);
    el.classList.toggle('ed-tstyled',!tsEmpty(d)); }
  function clearTextStyle(el){ if(!el._ts) return; el._ts=null; styleText(el); }
  function curEl(){ return activeBox||activeText; }
  function curD(){ return activeBox?activeBox._d:activeText?txtD(activeText):null; }
  function setText(el){ if(!boxBar) return; if(el&&!isStyleText(el)) el=null; activeText=el; if(el){ if(activeBox) setBox(null); activeText=el; boxBar.classList.add('bb-text'); syncBoxBar(); boxBar.hidden=false; placeBoxBar(); }
    else if(!activeBox){ boxBar.hidden=true; boxBar.classList.remove('bb-text'); } }
  function setBox(b){ if(activeBox&&activeBox!==b) activeBox.classList.remove('mb-on'); activeBox=b||null;
    if(b){ activeText=null; boxBar.classList.remove('bb-text'); b.classList.add('mb-on'); syncBoxBar(); boxBar.hidden=false; placeBoxBar(); } else if(boxBar&&!activeText) boxBar.hidden=true; }
  function placeBoxBar(){ var el=curEl(); if(!boxBar||!el) return; var r=el.getBoundingClientRect(), bw=boxBar.offsetWidth, W=document.documentElement.clientWidth, top=(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--edbar'))||54)+8;
    var x=Math.max(8,Math.min(r.left+scrollX,scrollX+W-bw-8)), y=r.top+scrollY-boxBar.offsetHeight-12; if(r.top-boxBar.offsetHeight-12<top) y=r.bottom+scrollY+12+(activeText?26:0);
    boxBar.style.left=x+'px'; boxBar.style.top=y+'px'; }
  function syncBoxBar(){ var d=curD(); if(!boxBar||!d) return; var el=curEl(), cs=getComputedStyle(el), col=d.color||'';
    var sel=boxBar.querySelector('select'), keep=sel.querySelector('option[value=""]'); keep.hidden=keep.disabled=!activeText; sel.value=d.font||(activeText?'':'body');
    [].forEach.call(boxBar.querySelectorAll('[data-bc]'),function(x){ x.classList.toggle('on',x.dataset.bc===col); });
    var cust=boxBar.querySelector('.bb-custom input'); var gm=/^grad:(#[0-9a-f]{3,8}),(#[0-9a-f]{3,8})$/i.exec(col); boxBar.querySelector('.bb-gcustom').classList.toggle('on',!!gm&&!boxBar.querySelector('[data-bc="'+col+'"]')); if(gm){ boxBar.querySelector('input[data-g="0"]').value=gm[1].slice(0,7); boxBar.querySelector('input[data-g="1"]').value=gm[2].slice(0,7); } if(/^#/.test(col)) cust.value=col.length===4?'#'+col.slice(1).split('').map(function(c){return c+c}).join(''):col.slice(0,7);
    var bold=activeText?(d.bold===null||d.bold===undefined?(parseInt(cs.fontWeight,10)>=600):!!d.bold):!!d.bold;
    boxBar.querySelector('[data-bk="bold"]').classList.toggle('on',bold);
    boxBar.querySelector('.bb-size').textContent=Math.round(activeText?(d.size||parseFloat(cs.fontSize)):(+d.size||24))+'px'; }
  function boxSet(k,v){ if(activeBox){ activeBox._d[k]=v; styleBox(activeBox); syncBoxBar(); placeBoxBar(); placeBox(activeBox); return; }
    if(!activeText) return; var el=activeText, d=txtD(el); hist.push({t:'tstyle',el:el,v:JSON.parse(JSON.stringify(d)),col:el.dataset.col||''}); d[k]=v; styleText(el); el.classList.add('ed-changed'); syncBoxBar(); placeBoxBar(); if(lock===el){ placeHandle(el); placeSizer(el); } }
  function sizeStep(dir){ var d=curD(), el=curEl(); if(!d) return; var base=activeText?(d.size||parseFloat(getComputedStyle(el).fontSize)):(+d.size||24), st=base>=40?4:base>=20?2:1;
    boxSet('size',Math.max(10,Math.min(160,Math.round(base+dir*st)))); }
  function boxUi(){ boxBar=document.createElement('div'); boxBar.className='edit-ui ed-boxbar'; boxBar.hidden=true;
    boxBar.innerHTML='<select aria-label="Font" title="Font"><option value="">Original font</option>'+BOX_FONTS.map(function(f){ return '<option value="'+f.k+'">'+f.label+'</option>'; }).join('')+'</select>'+
      '<span class="bb-cols">'+BOX_COLS.map(function(c){ return '<button type="button" data-bc="'+c[0]+'" title="'+c[1]+'" style="background:'+c[0]+'"></button>'; }).join('')+
      '<label class="bb-custom" title="Pick any color"><input type="color" value="#e8601c" aria-label="Custom color"><span>+</span></label></span>'+
      '<span class="bb-grads" title="Gradients">'+BOX_GRADS.map(function(g){ return '<button type="button" data-bc="'+g[0]+'" title="'+g[1]+'" style="background:'+g[2]+'"></button>'; }).join('')+
      '<span class="bb-gcustom" title="Make your own gradient"><input type="color" data-g="0" value="#ff8a1f" aria-label="Gradient start color"><i>→</i><input type="color" data-g="1" value="#1fb35a" aria-label="Gradient end color"></span></span>'+
      '<span class="bb-grp"><button type="button" data-bk="smaller" title="Smaller" aria-label="Smaller text">A−</button><span class="bb-size">32px</span><button type="button" data-bk="bigger" title="Bigger" aria-label="Bigger text">A+</button></span>'+
      '<button type="button" data-bk="bold" class="bb-b" title="Bold" aria-label="Bold">B</button>'+
      '<button type="button" data-bk="wider" title="Wider box" aria-label="Wider box">⟷</button>'+
      '<button type="button" data-bk="orig" class="bb-orig" title="Back to the original style" aria-label="Back to the original style">↺</button>'+
      '<button type="button" data-bk="del" class="bb-del" title="Delete text box" aria-label="Delete text box"><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
    boxBar.addEventListener('pointerdown',function(e){ e.stopPropagation(); if(!e.target.closest('select,input,label')) e.preventDefault(); });
    boxBar.querySelector('select').addEventListener('change',function(e){ boxSet('font',e.target.value); });
    boxBar.querySelector('.bb-custom input').addEventListener('input',function(e){ boxSet('color',e.target.value); });
    [].forEach.call(boxBar.querySelectorAll('input[data-g]'),function(inp){ inp.addEventListener('input',function(){ var a=boxBar.querySelector('input[data-g="0"]').value, z=boxBar.querySelector('input[data-g="1"]').value; boxSet('color','grad:'+a+','+z); }); });
    boxBar.addEventListener('click',function(e){ var c=e.target.closest('[data-bc]'), k=e.target.closest('[data-bk]'); if(!curEl()) return;
      if(c) boxSet('color',c.dataset.bc);
      else if(k){ var d=curD(), kk=k.dataset.bk;
        if(kk==='smaller') sizeStep(-1); else if(kk==='bigger') sizeStep(1);
        else if(kk==='bold') boxSet('bold',!boxBar.querySelector('[data-bk="bold"]').classList.contains('on'));
        else if(kk==='orig'){ if(activeText){ var el=activeText; hist.push({t:'tstyle',el:el,v:JSON.parse(JSON.stringify(txtD(el))),col:el.dataset.col||''}); clearTextStyle(el); syncBoxBar(); placeBoxBar(); say('Back to its original style. Save to keep it.'); } } else if(kk==='del'){ if(activeBox) delBox(activeBox); }
        else if(kk==='wider'&&activeBox){ var W=document.documentElement.clientWidth-32, cur=d.w||activeBox.offsetWidth, nx=cur+80; boxSet('w',nx>Math.min(W,1100)?240:nx); } } });
    document.body.appendChild(boxBar);
    document.addEventListener('pointerdown',function(e){ if(!activeBox||e.target.closest('.mmw-box,.ed-boxbar')) return; setBox(null); },true);
    addEventListener('scroll',function(){ if(activeText&&!boxBar.hidden) placeBoxBar(); },{passive:true});
    document.addEventListener('keydown',function(e){ if(!editing||!activeBox) return; var t=activeBox.firstChild;
      if(e.key==='Escape'){ if(document.activeElement===t) t.blur(); setBox(null); }
      else if((e.key==='Delete'||e.key==='Backspace')&&document.activeElement!==t){ e.preventDefault(); delBox(activeBox); } }); }
  function boxesEdit(on){ if(!boxWrap&&!on) return; wrapBoxes(); [].forEach.call(boxWrap.children,function(b){ boxEditable(b,on); });
    if(on) loadFonts(BOX_FONTS.map(function(f){ return f.k; })); else { activeText=null; setBox(null); } }
  function collectBoxes(){ if(!boxWrap) return []; return [].map.call(boxWrap.children,function(b){ var d=b._d;
    return {id:d.id,text:String(d.text||'').slice(0,2000),font:d.font,color:safeCol(d.color),size:+d.size||24,bold:!!d.bold,w:+d.w||0,path:d.path||null,ox:+d.ox||0,oy:+d.oy||0,x:+d.x||0,y:+d.y||0}; }); }

  function ui(){
    btn=document.createElement('button'); btn.type='button'; btn.className='edit-ui edit-btn'; btn.innerHTML='<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M11 2.5l2.5 2.5L6 12.5 3 13l.5-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><span>Edit</span>';
    btn.title='Edit this page (⌘E)'; btn.addEventListener('click',function(){ editing?stop():start(); });
    bar=document.createElement('div'); bar.className='edit-ui edit-bar'; bar.hidden=true;
    bar.innerHTML='<span class="eb-msg"><b>Editing</b><button type="button" data-a="tips" class="eb-tipsbtn" aria-expanded="false">How to edit ▾</button></span>'+
      '<span class="eb-btns"><button type="button" data-a="tbox" class="eb-tbox">+ Text box</button><button type="button" data-a="grid" class="eb-grid">Grid</button><button type="button" data-a="undo">Undo</button><button type="button" data-a="cancel" class="eb-cancel">Cancel</button><button type="button" data-a="done" class="eb-done">Done</button></span><ul class="eb-tips" hidden><li>Drag anything to move it</li><li>Click text to type</li><li>“+ Text box” adds your own text</li><li>Pick a color under a selected item</li><li>Select words while typing to highlight</li><li>⤡ resizes</li><li>⟳ rotates</li><li>🗑 or Delete key removes</li><li>Drag a box on empty space to select several</li><li>Shift-click adds one</li><li>Click empty space or Esc to let go</li><li>Alt skips snapping</li></ul>';
    bar.addEventListener('click',function(e){ var a=e.target.closest('button'); if(!a) return; ({tips:toggleTips,tbox:addBox,grid:toggleGrid,undo:undo,reset:reset,save:save,done:doneSave,cancel:cancelEdits})[a.dataset.a](); });
    toast=document.createElement('div'); toast.className='edit-ui edit-toast'; toast.hidden=true; toast.setAttribute('role','status');
    chip=document.createElement('button'); chip.type='button'; chip.className='edit-ui ed-chip'; chip.hidden=true;
    chip.innerHTML='<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="3" width="13" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="5.5" cy="6.5" r="1.3" fill="currentColor"/><path d="M2 12l4-4 3 3 2-2 3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>Replace image';
    chip.addEventListener('pointerdown',function(e){ e.stopPropagation(); });
    chip.addEventListener('click',function(e){ e.preventDefault(); e.stopPropagation(); replaceImg(); });
    handle=document.createElement('button'); handle.type='button'; handle.className='edit-ui ed-handle'; handle.hidden=true; handle.title='Drag to move this text'; handle.setAttribute('aria-label','Move this text');
    handle.innerHTML='<svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="3" r="1.5"/><circle cx="9" cy="3" r="1.5"/><circle cx="3" cy="8" r="1.5"/><circle cx="9" cy="8" r="1.5"/><circle cx="3" cy="13" r="1.5"/><circle cx="9" cy="13" r="1.5"/></g></svg>';
    handle.addEventListener('pointerdown',dragText);
    document.body.append(handle);
    sizer=document.createElement('button'); sizer.type='button'; sizer.className='edit-ui ed-sizer'; sizer.hidden=true; sizer.title='Drag to resize'; sizer.setAttribute('aria-label','Resize');
    sizer.innerHTML='<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M11 5v6H5M11 11L4 4M1 7V1h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    sizer.addEventListener('pointerdown',dragSize); document.body.append(sizer);
    rot=document.createElement('button'); rot.type='button'; rot.className='edit-ui ed-rot'; rot.hidden=true; rot.title='Drag to rotate · double-click to straighten'; rot.setAttribute('aria-label','Rotate');
    rot.innerHTML='<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5v3h-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    rot.addEventListener('pointerdown',dragRot); rot.addEventListener('dblclick',straighten); document.body.append(rot);
    trash=document.createElement('button'); trash.type='button'; trash.className='edit-ui ed-trash'; trash.hidden=true; trash.title='Delete (or press Delete)'; trash.setAttribute('aria-label','Delete');
    trash.innerHTML='<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    trash.addEventListener('pointerdown',function(e){ e.preventDefault(); e.stopPropagation(); });
    trash.addEventListener('click',function(e){ e.preventDefault(); e.stopPropagation(); if(picked.size&&sizeFor&&!picked.has(sizeFor)) delEls([sizeFor]); else if(picked.size) delEls(Array.from(picked)); else delEls([sizeFor]); });
    document.body.append(trash);
    pal=document.createElement('div'); pal.className='edit-ui ed-pal'; pal.hidden=true;
    pal.innerHTML=COLS.map(function(c){ return '<button type="button" data-c="'+c+'" title="'+c+'" style="background:var(--'+c+')"></button>'; }).join('')+'<button type="button" data-c="" class="pal-reset" title="Original color">↺</button>';
    pal.addEventListener('pointerdown',function(e){ e.preventDefault(); e.stopPropagation(); });
    pal.addEventListener('click',function(e){ var b=e.target.closest('button'); if(b){ e.stopPropagation(); applyCol(b.dataset.c); } });
    document.body.append(pal);
    hlbar=document.createElement('div'); hlbar.className='edit-ui ed-hlbar'; hlbar.hidden=true;
    hlbar.innerHTML='<span>Highlight</span>'+['yellow','gray','blue','green'].map(function(c){ return '<button type="button" data-h="'+c+'" title="'+c+' highlight" class="hl-'+c+'" style="background:var(--hlc)"></button>'; }).join('')+'<button type="button" data-h="" class="hl-x" title="Remove highlight">✕ None</button>';
    hlbar.addEventListener('pointerdown',function(e){ e.preventDefault(); e.stopPropagation(); });
    hlbar.addEventListener('mousedown',function(e){ e.preventDefault(); });
    hlbar.addEventListener('click',function(e){ var b=e.target.closest('button'); if(b){ e.stopPropagation(); applyHl(b.dataset.h); } });
    document.body.append(hlbar);
    new MutationObserver(syncRot).observe(sizer,{attributes:true,attributeFilter:['style','hidden']});
    picker=document.createElement('input'); picker.type='file'; picker.accept='image/*'; picker.className='edit-ui'; picker.hidden=true; picker.addEventListener('change',onPick);
    var dock=document.querySelector('.owner-dock'); if(!dock){ dock=document.createElement('div'); dock.className='edit-ui owner-dock'; document.body.appendChild(dock); } dock.appendChild(btn);
    document.body.append(bar,toast,chip,picker); boxUi();
    document.addEventListener('keydown',function(e){
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='e'){ e.preventDefault(); editing?stop():start(); }
      else if(editing&&e.key==='Escape'&&(picked.size||lock)){ clearPick(); setLock(null); if(document.activeElement&&document.activeElement.blur) document.activeElement.blur(); say('Selection cleared.'); }
      else if(editing&&(e.key==='Delete'||e.key==='Backspace')&&(picked.size||lock)&&!(document.activeElement&&document.activeElement.isContentEditable)&&!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName)){ e.preventDefault(); delSel(); }
      else if(editing&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!document.activeElement.isContentEditable){ e.preventDefault(); undo(); }
    });
  }
  function fitBar(){ if(!bar||bar.hidden){ document.documentElement.style.removeProperty('--edbar'); document.body.style.paddingTop=''; return; } var h=bar.offsetHeight; document.documentElement.style.setProperty('--edbar',h+'px'); document.body.style.paddingTop=h+'px'; }
  function toggleTips(){ var u=bar.querySelector('.eb-tips'), b=bar.querySelector('.eb-tipsbtn'); u.hidden=!u.hidden; b.setAttribute('aria-expanded',u.hidden?'false':'true'); b.textContent=u.hidden?'How to edit ▾':'Hide tips ▴'; fitBar(); }
  addEventListener('resize',function(){ if(editing) fitBar(); });
  function say(t){ toast.textContent=t; toast.hidden=false; clearTimeout(say.t); say.t=setTimeout(function(){toast.hidden=true},3600); }

  function blockLinks(e){ if(editing && e.target.closest('main a, header a, main button, main summary, main label, header button:not(.burger)') && !e.target.closest('.edit-ui')){ e.preventDefault(); e.stopPropagation(); } }
  function onKey(e){ if(e.key==='Enter'&&e.target.classList.contains('ed-lbl')){ e.preventDefault(); e.target.blur(); } if(e.key===' '&&e.target.closest('button,summary')){ e.stopPropagation(); } }
  function onPaste(e){ e.preventDefault(); var t=(e.clipboardData||window.clipboardData).getData('text/plain'); document.execCommand('insertText',false,t); }
  function onFocus(e){ e.target.dataset.prev=clean(e.target); }
  function onBlur(e){ var el=e.target; if(el.dataset.prev!==clean(el)){ hist.push({t:'text',el:el,v:el.dataset.prev}); el.classList.add('ed-changed'); } }

  function start(){
    editing=true; document.body.classList.add('editing'); bar.hidden=false; btn.classList.add('on'); btn.querySelector('span').textContent='Editing';
    texts().forEach(function(el){ el.contentEditable='true'; el.spellcheck=true; el.addEventListener('focus',onFocus); el.addEventListener('blur',onBlur); el.addEventListener('paste',onPaste); el.addEventListener('keydown',onKey); });
    movers().forEach(function(el){ el.classList.add('ed-move'); el.addEventListener('pointerdown',drag); });
    document.addEventListener('click',blockLinks,true);
    document.addEventListener('pointerover',onImgOver);
    document.addEventListener('pointerover',onTextOver);
    document.addEventListener('pointerover',onSizeOver);
    document.addEventListener('pointerdown',onLockDown,true);
    document.addEventListener('pointerdown',onShiftPick,true);
    document.addEventListener('pointerdown',onPressDrag);
    fitBar();
    var gb=bar.querySelector('[data-a="grid"]'); if(gb) gb.classList.toggle('on',gridOn); drawGrid();
    boxesEdit(true);
    if(baseline===null) baseline=stateSnap(); syncSave(); clearInterval(dirtyTimer); dirtyTimer=setInterval(syncSave,500);
  }
  /* throw away anything not saved: leave edit mode and reload the page as it was last saved */
  var confirmBox=null;
  function discard(){ if(confirmBox) confirmBox.hidden=true; say('Throwing away unsaved changes…'); stop(); setTimeout(function(){ location.reload(); },60); }
  function cancelEdits(){
    if(!isDirty()){ stop(); return; }
    if(!confirmBox){ confirmBox=document.createElement('div'); confirmBox.className='edit-ui ed-confirm'; confirmBox.setAttribute('role','alertdialog'); confirmBox.setAttribute('aria-label','Discard unsaved changes?');
      confirmBox.innerHTML='<p><b>Are you sure?</b> You have changes that aren’t saved. Canceling throws them away.</p><div><button type="button" data-k="keep">Keep editing</button><button type="button" data-k="discard" class="danger">Yes, discard changes</button></div>';
      confirmBox.addEventListener('pointerdown',function(e){ e.stopPropagation(); });
      confirmBox.addEventListener('click',function(e){ var k=e.target.closest('button'); if(!k) return; if(k.dataset.k==='discard') discard(); else confirmBox.hidden=true; });
      document.body.appendChild(confirmBox); }
    confirmBox.hidden=false; var r=bar.getBoundingClientRect(); confirmBox.style.top=(r.bottom+10)+'px';
    var kb=confirmBox.querySelector('[data-k="keep"]'); if(kb) kb.focus(); }
  function stop(){
    clearInterval(dirtyTimer); if(confirmBox) confirmBox.hidden=true;
    editing=false; if(grid) grid.hidden=true; document.body.classList.remove('editing'); bar.hidden=true; fitBar(); btn.classList.remove('on'); btn.querySelector('span').textContent='Edit';
    texts().forEach(function(el){ el.removeAttribute('contenteditable'); el.removeEventListener('focus',onFocus); el.removeEventListener('blur',onBlur); el.removeEventListener('paste',onPaste); el.removeEventListener('keydown',onKey); });
    movers().forEach(function(el){ el.classList.remove('ed-move'); el.removeEventListener('pointerdown',drag); });
    document.removeEventListener('click',blockLinks,true);
    document.removeEventListener('pointerover',onImgOver); if(chip) chip.hidden=true;
    document.removeEventListener('pointerover',onTextOver); if(handle) handle.hidden=true;
    document.removeEventListener('pointerover',onSizeOver); if(sizer) sizer.hidden=true;
    document.removeEventListener('pointerdown',onLockDown,true); document.removeEventListener('pointerdown',onShiftPick,true); document.removeEventListener('pointerdown',onPressDrag); clearPick(); setLock(null);
    boxesEdit(false);
  }
  function drag(e){
    if(e.button!==0||e.shiftKey||e.target.isContentEditable) return;
    var el=e.currentTarget; e.preventDefault(); e.stopPropagation(); syncHeroDX(el);
    var sx=e.clientX, sy=e.clientY, dx=+(el.dataset.dx||0), dy=+(el.dataset.dy||0), prev={dx:dx,dy:dy};
    el.setPointerCapture(e.pointerId); el.classList.add('ed-dragging');
    guides(); var base=el.getBoundingClientRect(), G=startGroup(groupFor(el)), T=targets(el);
    function mv(ev){ var o=snap(base,ev.clientX-sx,ev.clientY-sy,T,ev); moveGroup(G,o[0],o[1]); }
    function up(){ endSnap(); el.removeEventListener('pointermove',mv); el.removeEventListener('pointerup',up); el.classList.remove('ed-dragging'); endGroup(G); if(lock) placeSizer(lock); }
    el.addEventListener('pointermove',mv); el.addEventListener('pointerup',up);
  }
  function undo(){
    var h=hist.pop(); if(!h){ say('Nothing to undo.'); return; }
    if(h.t==='tstyle'){ h.el._ts=h.v; styleText(h.el); if(h.col) setCol(h.el,h.col); if(h.el===activeText){ syncBoxBar(); placeBoxBar(); } say('Undone.'); return; }
    if(h.t==='boxadd'){ if(h.el===activeBox) setBox(null); h.el.remove(); say('Text box removed.'); return; }
    if(h.t==='boxdel'){ wrapBoxes().appendChild(h.el); placeBox(h.el); say('Brought the text box back.'); return; }
    if(h.t==='del'){ h.items.forEach(function(x){ x.classList.remove('ed-del'); delete x.dataset.del; }); say('Brought it back.'); return; }
    if(h.t==='text'){ h.el.innerHTML=h.v; if(origText.get(h.el)&&h.v===origText.get(h.el).html) h.el.classList.remove('ed-changed'); }
    else if(h.t==='gscale'){ h.items.forEach(function(it){ it.el.style.scale=it.v===1?'':String(it.v); it.el.dataset.s=it.v; }); }
    else if(h.t==='group'){ h.items.forEach(function(it){ it.el.style.translate=it.v.dx||it.v.dy?(it.v.dx+'px '+it.v.dy+'px'):''; it.el.dataset.dx=it.v.dx; it.el.dataset.dy=it.v.dy; }); }
    else if(h.t==='undel'){ h.items.forEach(function(x){ x.classList.add('ed-del'); x.dataset.del='1'; }); }
    else if(h.t==='col'){ h.items.forEach(function(it){ setCol(it.el,it.v); }); syncPal(); }
    else if(h.t==='grot'){ h.items.forEach(function(it){ setRot(it.el,it.v?it.v+'deg':''); it.el.dataset.r=it.v; }); }
    else if(h.t==='scale'){ h.el.style.scale=h.v===1?'':String(h.v); h.el.dataset.s=h.v; }
    else if(h.t==='img'){ h.el.src=h.v; if(h.v===origImg.get(h.el)) h.el.classList.remove('ed-changed'); }
    else { h.el.style.translate=h.v.dx||h.v.dy?(h.v.dx+'px '+h.v.dy+'px'):''; h.el.dataset.dx=h.v.dx; h.el.dataset.dy=h.v.dy; }
  }
  function reset(){
    var C=Array.from(document.querySelectorAll('main .ed-col')); if(C.length){ hist.push({t:'col',items:C.map(function(x){ return {el:x,v:x.dataset.col}; })}); C.forEach(function(x){ setCol(x,''); }); }
    texts().concat(movers(),btns()).forEach(function(el){ if(+el.dataset.r){ hist.push({t:'grot',items:[{el:el,v:+el.dataset.r}]}); setRot(el,''); el.dataset.r=0; } }); texts().concat(movers(),btns()).forEach(function(el){ if(el.dataset.s&&+el.dataset.s!==1){ hist.push({t:'scale',el:el,v:+el.dataset.s}); el.style.scale=''; el.dataset.s=1; } });
    btns().forEach(function(el){ if(+el.dataset.dx||+el.dataset.dy){ hist.push({t:'move',el:el,v:{dx:+el.dataset.dx,dy:+el.dataset.dy}}); el.style.translate=''; el.dataset.dx=0; el.dataset.dy=0; } });
    texts().forEach(function(el){ if(+el.dataset.dx||+el.dataset.dy){ hist.push({t:'move',el:el,v:{dx:+el.dataset.dx,dy:+el.dataset.dy}}); el.style.translate=''; el.dataset.dx=0; el.dataset.dy=0; } });
    texts().forEach(function(el){ var o=origText.get(el); if(o&&clean(el)!==o.html){ hist.push({t:'text',el:el,v:el.innerHTML}); el.innerHTML=o.html; } el.classList.remove('ed-changed'); });
    movers().forEach(function(el){ if(el.dataset.dx||el.dataset.dy){ hist.push({t:'move',el:el,v:{dx:+(el.dataset.dx||0),dy:+(el.dataset.dy||0)}}); } el.style.translate=''; el.dataset.dx=0; el.dataset.dy=0; });
    imgs().forEach(function(el){ var o=origImg.get(el); if(o&&el.getAttribute('src')!==o){ hist.push({t:'img',el:el,v:el.getAttribute('src')}); el.src=o; el.classList.remove('ed-changed'); } });
    var D=Array.from(document.querySelectorAll('main .ed-del')); if(D.length){ hist.push({t:'del',items:D}); D.forEach(function(x){ x.classList.remove('ed-del'); delete x.dataset.del; }); hist[hist.length-1]={t:'undel',items:D}; }
    texts().forEach(function(el){ if(el._ts&&!tsEmpty(el._ts)){ hist.push({t:'tstyle',el:el,v:JSON.parse(JSON.stringify(el._ts)),col:''}); clearTextStyle(el); } });
    if(boxWrap) [].slice.call(boxWrap.children).forEach(function(b){ if(b===activeBox) setBox(null); b.remove(); hist.push({t:'boxdel',el:b}); });
    say('Page reset. Save to keep it this way.');
  }
  function collect(){
    var T=texts(), M=movers(), out={texts:{},moves:{},page:PAGE,wide:innerWidth>860};
    T.forEach(function(el,i){ var o=origText.get(el); if(o&&clean(el)!==o.html) out.texts[i]={orig:o.text,text:plain(el),html:clean(el)}; });
    out.tmoves={}; T.forEach(function(el,i){ if(el.classList.contains('ed-lbl')) return; var dx=+(el.dataset.dx||0), dy=+(el.dataset.dy||0); var sc=+(el.dataset.s||1), ro=+(el.dataset.r||0); if(dx||dy||sc!==1||ro) out.tmoves[i]=Object.assign({dx:dx,dy:dy,s:sc,r:ro,text:plain(el).slice(0,60),orig:(origText.get(el)||{}).text},huOf(el)); });
    out.bmoves={}; btns().forEach(function(el,i){ var dx=+(el.dataset.dx||0), dy=+(el.dataset.dy||0); var sc=+(el.dataset.s||1), ro=+(el.dataset.r||0); if(dx||dy||sc!==1||ro) out.bmoves[i]=Object.assign({dx:dx,dy:dy,s:sc,r:ro,label:btnLabel(el)},huOf(el)); });
    M.forEach(function(el,i){ var dx=+(el.dataset.dx||0), dy=+(el.dataset.dy||0); var sc=+(el.dataset.s||1), ro=+(el.dataset.r||0); if(dx||dy||sc!==1||ro) out.moves[i]=Object.assign({dx:dx,dy:dy,s:sc,r:ro,what:clsOf(el),key:keyOf(el)},huOf(el)); });
    out.cols={t:{},b:{},m:{}};
    T.forEach(function(el,i){ if(el.dataset.col&&!el.classList.contains('ed-lbl')) out.cols.t[i]={orig:(origText.get(el)||{}).text||plain(el),col:el.dataset.col}; });
    btns().forEach(function(el,i){ if(el.dataset.col) out.cols.b[i]={label:btnLabel(el),col:el.dataset.col}; });
    M.forEach(function(el,i){ if(el.dataset.col) out.cols.m[i]={what:clsOf(el),key:keyOf(el),col:el.dataset.col}; });
    out.dels={t:{},b:{},m:{}};
    T.forEach(function(el,i){ if(el.dataset.del) out.dels.t[i]={orig:(origText.get(el)||{}).text||plain(el)}; });
    btns().forEach(function(el,i){ if(el.dataset.del) out.dels.b[i]={label:btnLabel(el)}; });
    M.forEach(function(el,i){ if(el.dataset.del) out.dels.m[i]={what:clsOf(el),key:keyOf(el)}; });
    var I=imgs(), imgWrites=[]; out.images={};
    I.forEach(function(el,i){ var o=origImg.get(el), cur=el.getAttribute('src'); if(o&&cur!==o){ out.images[i]={orig:o,alt:el.alt||''}; imgWrites.push([i,{orig:o,alt:el.alt||'',data:cur}]); } });
    out.boxes=collectBoxes();
    out.tstyle={}; T.forEach(function(el,i){ var d=el._ts; if(d&&!tsEmpty(d)) out.tstyle[i]={orig:(origText.get(el)||{}).text||plain(el),font:d.font||'',color:d.color?safeCol(d.color):'',size:+d.size||0,bold:(d.bold===null||d.bold===undefined)?null:!!d.bold}; });
    return {out:out,imgWrites:imgWrites};
  }
  function stateSnap(){ try{ var c=collect(); return JSON.stringify(c.out)+'|'+c.imgWrites.map(function(w){ return w[0]+':'+String(w[1].data).length; }).join(','); }catch(e){ return ''; } }
  var baseline=null, dirtyTimer=null;
  function isDirty(){ return baseline!==null && stateSnap()!==baseline; }
  function syncSave(){ if(!bar) return; var b=bar.querySelector('.eb-done'); if(!b||b.classList.contains('eb-busy')) return; b.title=isDirty()?'Save your changes and leave edit mode':'Leave edit mode'; }
  /* Done: save anything new, then leave edit mode */
  function doneSave(){ if(!isDirty()){ stop(); return; } save(function(){ stop(); }); }
  function save(onOk){
    var c=collect(), out=c.out, imgWrites=c.imgWrites; out.savedAt=new Date().toISOString(); out.wide=innerWidth>860;
    if(!db){ say('Couldn’t save from here.'); return; }
    var b=bar.querySelector('.eb-done'); b.disabled=true; b.classList.add('eb-busy'); b.textContent='Saving…'; var savedSnap=stateSnap();
    var chain=Promise.resolve();
    imgWrites.forEach(function(w){ chain=chain.then(function(){ return db.doc('edits/'+PAGE+'/images/'+w[0]).set(w[1]); }); });
    chain.then(function(){ return db.doc('edits/'+PAGE).set(out); }).then(function(){ try{ localStorage.setItem('mmw-edits-'+PAGE,JSON.stringify(out)); }catch(e){}
      var n=Object.keys(out.texts).length+Object.keys(out.moves).length+Object.keys(out.images).length+Object.keys(out.tmoves).length+Object.keys(out.bmoves).length+Object.keys(out.dels.t).length+Object.keys(out.dels.b).length+Object.keys(out.dels.m).length+Object.keys(out.cols.t).length+Object.keys(out.cols.b).length+Object.keys(out.cols.m).length+(out.boxes||[]).length+Object.keys(out.tstyle||{}).length;
      say(n?('Saved. '+n+' change'+(n>1?'s are':' is')+' now live on the site.'):'Saved. No changes on this page.'); baseline=savedSnap; if(typeof onOk==='function') setTimeout(onOk,0);
    }).catch(function(){ say('Save failed. Try again in a moment.'); }).then(function(){ b.disabled=false; b.classList.remove('eb-busy'); b.textContent='Done'; syncSave(); });
  }

  // Saved edits are baked into the page, so they apply before anything is shown (no jump on load).
  function clearApplied(){
    texts().forEach(function(el){ var o=origText.get(el); if(o&&el.classList.contains('ed-changed')){ el.innerHTML=o.html; el.classList.remove('ed-changed'); } });
    texts().concat(movers(),btns()).forEach(function(el){ el.style.translate=''; el.style.scale=''; setRot(el,''); delete el.dataset.dx; delete el.dataset.dy; delete el.dataset.s; delete el.dataset.r; el.classList.remove('ed-del'); delete el.dataset.del; setCol(el,''); }); renderBoxes([]); texts().forEach(clearTextStyle); }
  var EMB=null; try{ var se=document.getElementById('mmw-edits'); if(se) EMB=JSON.parse(se.textContent); }catch(e){}
  // A newer copy saved from this browser wins over the baked-in one, so recent saves don't jump in late.
  var CKEY='mmw-edits-'+PAGE; try{ var c=JSON.parse(localStorage.getItem(CKEY)||'null'); if(c&&c.savedAt&&(!EMB||c.savedAt>(EMB.savedAt||''))) EMB=c; }catch(e){}
  if(EMB){ try{ applySaved(EMB); }catch(e){} }
  var hold=document.getElementById('ed-hold'); if(hold) hold.remove();
  if(window.claude&&claude.use) Promise.all([claude.use('user'),claude.use('db')]).then(function(r){
    var user=r[0]; db=r[1];
    var owner=!!(user&&user.isOwner&&user.isOwner());
    if(owner) ui();
    if(db) db.doc('edits/'+PAGE).get().then(function(s){ if(!s||!s.exists) return; var d=s.data(); try{ var dc={}; for(var k in d) if(k!=='images') dc[k]=d[k]; dc.images={}; localStorage.setItem(CKEY,JSON.stringify(dc)); }catch(e){}
      if(!EMB||d.savedAt!==EMB.savedAt){ clearApplied(); applySaved(d); } else if(Object.keys(d.images||{}).length) applySaved(d); }).catch(function(){});
  }).catch(function(){});
})();
/* ---- Owner-only sticky notes ---- */
(function(){
  if(!(window.claude&&claude.use)) return;
  var PAGE=(location.pathname.split('/').pop()||'index.html').replace(/\.html$/,'')||'index';
  var db=null, notes={}, placing=false, shown=true, nbtn=null, eye=null;
  function pathOf(el){ var main=document.querySelector('main'); if(!main||!main.contains(el)||el===main) return null; var p=[];
    while(el&&el!==main){ var i=0,s=el; while((s=s.previousElementSibling)) i++; p.unshift(i); el=el.parentElement; } return p.join('/'); }
  function byPath(p){ var el=document.querySelector('main'); if(!p||!el) return null; var parts=p.split('/'); for(var i=0;i<parts.length;i++){ el=el&&el.children[+parts[i]]; } return el||null; }
  function anchorAt(x,y){ var el=document.elementFromPoint(x,y); if(!el||!el.closest('main')||el.closest('.edit-ui')) return {path:null};
    while(el&&el.tagName!=='MAIN'&&(el.getBoundingClientRect().width<40||el.tagName==='SPAN'||el.tagName==='svg'||el.tagName==='path'||el.tagName==='use')) el=el.parentElement;
    if(!el||el.tagName==='MAIN') return {path:null}; var r=el.getBoundingClientRect(); return {path:pathOf(el),ox:Math.round(x-r.left),oy:Math.round(y-r.top)}; }
  function place(n){ var d=n.d, el=byPath(d.path), x, y;
    if(el&&el.getClientRects().length){ var r=el.getBoundingClientRect(); x=r.left+scrollX+d.ox; y=r.top+scrollY+d.oy; } else { x=d.x; y=d.y; }
    x=Math.max(6,Math.min(x,document.documentElement.scrollWidth-240)); n.el.style.left=x+'px'; n.el.style.top=y+'px'; }
  function placeAll(){ Object.keys(notes).forEach(function(k){ place(notes[k]); }); }
  function save(n,patch){ for(var k in patch) n.d[k]=patch[k]; n.d.updated=new Date().toISOString(); if(db) db.collection('notes').doc(n.id).set(n.d).catch(function(){ toast('Couldn’t save that note. Try again.'); }); }
  function fmt(iso){ try{ return new Date(iso).toLocaleDateString(undefined,{month:'short',day:'numeric'}); }catch(e){ return ''; } }
  function toast(t){ var el=document.querySelector('.note-toast'); if(!el){ el=document.createElement('div'); el.className='edit-ui note-toast'; document.body.appendChild(el); } el.textContent=t; el.hidden=false; clearTimeout(toast.t); toast.t=setTimeout(function(){ el.hidden=true; },3200); }
  function render(id,d,focus){
    var el=document.createElement('div'); el.className='edit-ui mmw-note'; el.hidden=!shown;
    el.innerHTML='<div class="fn-top"><span class="fn-grip" title="Drag to move">⠿ Note · '+fmt(d.created)+'</span><button type="button" class="fn-x" aria-label="Delete note" title="Delete note">✕</button></div><div class="fn-body" contenteditable="true" spellcheck="true"></div>';
    var body=el.querySelector('.fn-body'); body.textContent=d.text||''; document.body.appendChild(el);
    var n={id:id,d:d,el:el}; notes[id]=n; place(n);
    var t=null; body.addEventListener('input',function(){ clearTimeout(t); t=setTimeout(function(){ save(n,{text:body.innerText}); },500); });
    body.addEventListener('blur',function(){ clearTimeout(t); if(body.innerText!==(n.d.text||'')) save(n,{text:body.innerText}); });
    body.addEventListener('paste',function(e){ e.preventDefault(); document.execCommand('insertText',false,(e.clipboardData||window.clipboardData).getData('text/plain')); });
    var x=el.querySelector('.fn-x'), armed=null;
    x.addEventListener('click',function(e){ e.stopPropagation(); if(!armed){ x.textContent='Delete?'; x.classList.add('arm'); armed=setTimeout(function(){ x.textContent='✕'; x.classList.remove('arm'); armed=null; },2500); return; }
      clearTimeout(armed); el.remove(); delete notes[id]; count(); if(db) db.collection('notes').doc(id).delete().catch(function(){}); toast('Note deleted.'); });
    el.querySelector('.fn-grip').addEventListener('pointerdown',function(e){ if(e.button!==0) return; e.preventDefault(); e.stopPropagation();
      var g=e.currentTarget, sx=e.clientX, sy=e.clientY, l0=parseFloat(el.style.left), t0=parseFloat(el.style.top); g.setPointerCapture(e.pointerId); el.classList.add('drag');
      function mv(ev){ el.style.left=(l0+ev.clientX-sx)+'px'; el.style.top=(t0+ev.clientY-sy)+'px'; }
      function up(){ g.removeEventListener('pointermove',mv); g.removeEventListener('pointerup',up); el.classList.remove('drag');
        var r=el.getBoundingClientRect(); el.style.visibility='hidden'; var a=anchorAt(r.left+4,r.top+4); el.style.visibility='';
        save(n,{path:a.path,ox:a.ox||0,oy:a.oy||0,x:Math.round(r.left+scrollX),y:Math.round(r.top+scrollY)}); place(n); }
      g.addEventListener('pointermove',mv); g.addEventListener('pointerup',up); });
    count(); if(focus) setTimeout(function(){ body.focus(); },30);
  }
  function count(){ var c=Object.keys(notes).length; if(eye){ eye.hidden=!c; eye.title=(shown?'Hide':'Show')+' notes ('+c+')'; eye.querySelector('b').textContent=c; } }
  function startPlacing(){ placing=!placing; document.body.classList.toggle('note-placing',placing); nbtn.classList.toggle('on',placing);
    nbtn.querySelector('span').textContent=placing?'Click to place':'Add note'; if(placing){ if(!shown) toggle(); toast('Click anywhere on the page to drop your note. Esc cancels.'); } }
  function onPlace(e){ if(!placing||e.button!==0||e.target.closest('.edit-ui')) return; e.preventDefault(); e.stopPropagation();
    var a=anchorAt(e.clientX,e.clientY), now=new Date().toISOString();
    var d={page:PAGE,text:'',path:a.path,ox:a.ox||0,oy:a.oy||0,x:Math.round(e.clientX+scrollX),y:Math.round(e.clientY+scrollY),created:now,updated:now};
    var id='n'+Date.now().toString(36)+Math.random().toString(36).slice(2,6); startPlacing(); render(id,d,true); save(notes[id],{});
    window.addEventListener('click',function k(ev){ ev.preventDefault(); ev.stopPropagation(); window.removeEventListener('click',k,true); },true); }
  function toggle(){ shown=!shown; Object.keys(notes).forEach(function(k){ notes[k].el.hidden=!shown; }); eye.classList.toggle('off',!shown); count(); }
  Promise.all([claude.use('user'),claude.use('db')]).then(function(r){
    var user=r[0]; db=r[1]; if(!(user&&user.isOwner&&user.isOwner())) return;
    var dock=document.querySelector('.owner-dock'); if(!dock){ dock=document.createElement('div'); dock.className='edit-ui owner-dock'; document.body.appendChild(dock); }
    nbtn=document.createElement('button'); nbtn.type='button'; nbtn.className='edit-ui note-btn';
    nbtn.innerHTML='<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 2.5h11v7l-4 4h-7z M9.5 13.5v-4h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg><span>Add note</span>';
    nbtn.addEventListener('click',startPlacing);
    eye=document.createElement('button'); eye.type='button'; eye.className='edit-ui note-eye'; eye.hidden=true;
    eye.innerHTML='<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8s2.6-5 7-5 7 5 7 5-2.6 5-7 5-7-5-7-5z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="8" r="2.2" fill="currentColor"/></svg><b>0</b>';
    eye.addEventListener('click',toggle);
    dock.insertBefore(nbtn,dock.firstChild); dock.insertBefore(eye,nbtn);
    document.addEventListener('pointerdown',onPlace,true);
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&placing) startPlacing(); });
    var tm=null; function later(){ clearTimeout(tm); tm=setTimeout(placeAll,120); }
    window.addEventListener('resize',later); window.addEventListener('load',later); if(document.fonts&&document.fonts.ready) document.fonts.ready.then(later);
    new ResizeObserver(later).observe(document.body);
    if(!db){ nbtn.disabled=true; nbtn.title='Notes need you to be signed in'; return; }
    db.collection('notes').where('page','==',PAGE).get().then(function(s){ s.docs.forEach(function(doc){ render(doc.id,doc.data(),false); }); }).catch(function(){});
  }).catch(function(){});
})();
/* ---- Owner-only section review checklist ---- */
(function(){
  if(!(window.claude&&claude.use)) return;
  var PAGE=(location.pathname.split('/').pop()||'index.html').replace(/\.html$/,'')||'index';
  var DOC='notes/review-'+PAGE, LKEY='mmw-review-'+PAGE;
  var SECTIONS=[
    {id:'header',name:'Header & menu',sel:'body > header',hints:['Logo and business name look right','Menu links (Work, Photos, Packages, How it works, Contact) are the ones you want']},
    {id:'hero',name:'Top of the page',sel:'main > .lake:first-child',hints:['The headline sounds like you','The “Websites for the next big thing” tag fits','The intro paragraph describes what you actually offer','“Book a free intro chat” is the right main button','The coffee / video chat / phone line is accurate']},
    {id:'work',name:'Recent work',sel:'#work',hints:['FTL Studios description is right','Room Ready Services description is right','Homestead’s Wonderful Cookies description is right','Tags under each site are right','Screenshots are current']},
    {id:'photos',name:'Product photography',sel:'#photos',hints:['Intro line sounds like you','Every business name and its tags are right','You’re happy with every photo shown','Homestead’s still needs photos','Out Of The Drawer has only one photo so far']},
    {id:'packages',name:'Packages & prices',sel:'#packages',hints:['Starter $900, Standard $1,600, Online store $2,500 and what each includes','Care plans: $40 / $75 / $125 a month','Photo prices: $25/photo, $250 half-day, $150 on-site, $100 headshots','Website extras and Google Business Profile / Ads prices','Deposit and “two rounds of changes” terms','Drone note and FAA certification timing']},
    {id:'how',name:'How it works',sel:'#how',hints:['“About three weeks” is realistic for you','Photo day “about an hour on site” is right','The four steps match how you really work']},
    {id:'chat',name:'Intro chat banner',sel:'.chat-band',hints:['The headline “Got a business idea? Let’s talk.” fits','The short description sounds like you','Your photo looks good here']},
    {id:'about',name:'About Noah',sel:'#contact .about',hints:['“I grew up in Kalamazoo” is true','The music studio mention is how you want it','The startup story sounds like you','Headshot is the one you want']},
    {id:'form',name:'Contact form',sel:'#leadForm',hints:['The fields ask what you need to know','The meeting options are right','The “interested in” options match your packages','“Within one business day” reply time is a promise you can keep','Messages reach your email (set up in Netlify once live)']},
    {id:'footer',name:'Footer',sel:'body > footer',hints:['“© 2026 · Kalamazoo, Michigan” is right','Tagline is right','Add social links or email here?']},
    {id:'meta',name:'Search & sharing',sel:null,hints:['Browser tab title “Kortz Made”','Google description: “Websites with professional photos included, for small businesses across Michigan…”']}
  ];
  var ST={}, db=null, panel=null, rbtn=null, open=false, tags={}, saveT=null;
  function item(id){ if(!ST[id]) ST[id]={status:'',note:'',checks:{}}; return ST[id]; }
  function persist(){ try{ localStorage.setItem(LKEY,JSON.stringify(ST)); }catch(e){} clearTimeout(saveT);
    saveT=setTimeout(function(){ if(db) db.doc(DOC).set({page:'__review',sections:ST,updated:new Date().toISOString()}).catch(function(){ flash('Couldn’t save your review. Try again in a moment.'); }); },500); }
  function flash(t){ var el=panel&&panel.querySelector('.rv-msg'); if(!el) return; el.textContent=t; clearTimeout(flash.t); flash.t=setTimeout(function(){ el.textContent=''; },3000); }
  function secEl(s){ return s.sel?document.querySelector(s.sel):null; }
  function counts(){ var g=0,c=0; SECTIONS.forEach(function(s){ var st=item(s.id).status; if(st==='good') g++; else if(st==='change') c++; }); return {g:g,c:c,n:SECTIONS.length}; }
  function syncHead(){ if(!panel) return; var k=counts(), done=k.g+k.c;
    panel.querySelector('.rv-count').textContent=done+' of '+k.n+' reviewed'+(k.c?' · '+k.c+' need changes':'');
    panel.querySelector('.rv-bar i').style.width=(100*done/k.n)+'%';
    if(rbtn) rbtn.querySelector('b').textContent=done+'/'+k.n; }
  function esc(s){ return String(s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function build(){
    panel=document.createElement('aside'); panel.className='edit-ui rv-panel'; panel.hidden=true; panel.setAttribute('aria-label','Review this page');
    panel.innerHTML='<div class="rv-top"><div><b>Review the site</b><span class="rv-count"></span></div><button type="button" class="rv-x" aria-label="Close review">✕</button></div>'+
      '<div class="rv-bar"><i></i></div><p class="rv-help">Go section by section. Tick what’s right, mark each one <em>Looks good</em> or <em>Needs changes</em>, and write what to change. When you’re done, ask Claude to apply your review notes.</p>'+
      '<ol class="rv-list">'+SECTIONS.map(function(s,i){ return '<li class="rv-item" data-id="'+s.id+'"><div class="rv-h"><span class="rv-n">'+(i+1)+'</span><button type="button" class="rv-name" aria-expanded="false">'+esc(s.name)+'</button><span class="rv-dot"></span>'+(s.sel?'<button type="button" class="rv-go" title="Scroll to this section">Show</button>':'')+'</div>'+
        '<div class="rv-body" hidden><ul class="rv-checks">'+s.hints.map(function(h,j){ return '<li><label><input type="checkbox" data-c="'+j+'"> <span>'+esc(h)+'</span></label></li>'; }).join('')+'</ul>'+
        '<div class="rv-status"><button type="button" data-s="good">✓ Looks good</button><button type="button" data-s="change">✎ Needs changes</button></div>'+
        '<label class="rv-note-l">Notes for this section<textarea rows="3" placeholder="What should change? e.g. “Use my real number: …”"></textarea></label></div></li>'; }).join('')+'</ol>'+
      '<div class="rv-foot"><span class="rv-msg" role="status"></span><button type="button" class="rv-reset">Start over</button></div>';
    document.body.appendChild(panel);
    panel.querySelector('.rv-x').onclick=toggle;
    panel.addEventListener('click',function(e){ var li=e.target.closest('.rv-item'); if(!li) return; var id=li.dataset.id, s=SECTIONS.filter(function(x){ return x.id===id; })[0];
      if(e.target.closest('.rv-name')) expand(li,null);
      else if(e.target.closest('.rv-go')) go(s);
      else if(e.target.closest('[data-s]')){ var v=e.target.closest('[data-s]').dataset.s, it=item(id); it.status=it.status===v?'':v; paint(li); persist(); syncHead(); placeTags();
        if(it.status==='good'){ var nx=li.nextElementSibling; if(nx){ expand(li,false); expand(nx,true); var ns=SECTIONS.filter(function(x){ return x.id===nx.dataset.id; })[0]; if(ns&&ns.sel) go(ns); } } } });
    panel.addEventListener('change',function(e){ var cb=e.target.closest('input[data-c]'); if(!cb) return; var id=cb.closest('.rv-item').dataset.id; item(id).checks[cb.dataset.c]=cb.checked; persist(); });
    panel.addEventListener('input',function(e){ if(e.target.tagName!=='TEXTAREA') return; var li=e.target.closest('.rv-item'), it=item(li.dataset.id); it.note=e.target.value; if(it.note&&!it.status){ it.status='change'; paint(li); syncHead(); placeTags(); } persist(); });
    panel.addEventListener('pointerover',function(e){ var li=e.target.closest('.rv-item'); hi(li?li.dataset.id:null); });
    panel.addEventListener('pointerleave',function(){ hi(null); });
    var rs=panel.querySelector('.rv-reset'), armed=null;
    rs.onclick=function(){ if(!armed){ rs.textContent='Clear everything?'; rs.classList.add('arm'); armed=setTimeout(function(){ rs.textContent='Start over'; rs.classList.remove('arm'); armed=null; },2500); return; }
      clearTimeout(armed); armed=null; rs.textContent='Start over'; rs.classList.remove('arm'); ST={}; fill(); persist(); flash('Review cleared.'); };
    fill(); }
  function paint(li){ var it=item(li.dataset.id); li.classList.toggle('is-good',it.status==='good'); li.classList.toggle('is-change',it.status==='change');
    [].forEach.call(li.querySelectorAll('[data-s]'),function(b){ b.classList.toggle('on',b.dataset.s===it.status); b.setAttribute('aria-pressed',b.dataset.s===it.status?'true':'false'); }); }
  function fill(){ [].forEach.call(panel.querySelectorAll('.rv-item'),function(li){ var it=item(li.dataset.id);
      [].forEach.call(li.querySelectorAll('input[data-c]'),function(cb){ cb.checked=!!it.checks[cb.dataset.c]; }); li.querySelector('textarea').value=it.note||''; paint(li); }); syncHead(); placeTags(); }
  function expand(li,force){ var b=li.querySelector('.rv-body'), on=force===null?b.hidden:force; b.hidden=!on; li.classList.toggle('open',on); li.querySelector('.rv-name').setAttribute('aria-expanded',on?'true':'false'); }
  function go(s){ var el=secEl(s); if(!el) return; var y=el.getBoundingClientRect().top+scrollY-70; scrollTo({top:Math.max(0,y),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}); hi(s.id,true); }
  var hiEl=null; function hi(id,stay){ if(hiEl){ hiEl.classList.remove('rv-hi'); hiEl=null; } if(!id) return; var s=SECTIONS.filter(function(x){ return x.id===id; })[0], el=s&&secEl(s); if(el){ el.classList.add('rv-hi'); hiEl=el; } }
  function placeTags(){ SECTIONS.forEach(function(s,i){ var el=secEl(s); if(!el) return; var t=tags[s.id];
      if(!t){ t=document.createElement('button'); t.type='button'; t.className='edit-ui rv-tag'; t.addEventListener('click',function(){ if(!open) toggle(); var li=panel.querySelector('[data-id="'+s.id+'"]'); expand(li,true); li.scrollIntoView({block:'nearest'}); }); document.body.appendChild(t); tags[s.id]=t; }
      var st=item(s.id).status; t.hidden=!open; t.className='edit-ui rv-tag'+(st?' '+st:''); t.textContent=(i+1)+' · '+s.name+(st==='good'?' ✓':st==='change'?' ✎':'');
      var r=el.getBoundingClientRect(); t.style.left=(s.id==='header'?Math.max(8,r.left+scrollX+r.width/2-t.offsetWidth/2):(r.left+scrollX+8))+'px'; t.style.top=(r.top+scrollY+(s.id==='header'?r.height-t.offsetHeight-6:s.id==='hero'?84:8))+'px'; }); }
  function toggle(){ open=!open; panel.hidden=!open; document.body.classList.toggle('rv-open',open); rbtn.classList.toggle('on',open); placeTags(); if(!open) hi(null);
    if(open){ var first=[].filter.call(panel.querySelectorAll('.rv-item'),function(li){ return !item(li.dataset.id).status; })[0]; if(first&&!panel.querySelector('.rv-item.open')) expand(first,true); } }
  try{ ST=JSON.parse(localStorage.getItem(LKEY)||'{}')||{}; }catch(e){ ST={}; }
  Promise.all([claude.use('user'),claude.use('db')]).then(function(r){
    var user=r[0]; db=r[1]; if(!(user&&user.isOwner&&user.isOwner())) return;
    var dock=document.querySelector('.owner-dock'); if(!dock){ dock=document.createElement('div'); dock.className='edit-ui owner-dock'; document.body.appendChild(dock); }
    rbtn=document.createElement('button'); rbtn.type='button'; rbtn.className='edit-ui note-btn rv-btn';
    rbtn.innerHTML='<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5l1.5 1.5L7 3.5M3 10.5l1.5 1.5L7 9.5M9.5 5h4M9.5 11h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Review</span><b>0/'+SECTIONS.length+'</b>';
    rbtn.addEventListener('click',toggle); dock.insertBefore(rbtn,dock.firstChild);
    build();
    var tm=null; function later(){ clearTimeout(tm); tm=setTimeout(placeTags,120); } addEventListener('resize',later); addEventListener('load',later); try{ new ResizeObserver(later).observe(document.body); }catch(e){}
    if(db) db.doc(DOC).get().then(function(s){ if(s&&s.exists){ var d=s.data(); if(d&&d.sections){ ST=d.sections; try{ localStorage.setItem(LKEY,JSON.stringify(ST)); }catch(e){} fill(); } } }).catch(function(){});
  }).catch(function(){});
})();
