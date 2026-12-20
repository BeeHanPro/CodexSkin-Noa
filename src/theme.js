(function installAppearance(css, photo) {
  'use strict';
  if (globalThis.__codexStyleV1) return 'ready';
  const key = 'cx-wallpaper-settings-v1';
  const fields = [
    ['home','首页底图',20,100,86], ['chat','对话底图',10,100,82],
    ['veil','正文遮罩',65,97,80], ['input','输入框底色',42,100,60], ['blur','毛玻璃模糊',0,32,20],
    ['side','侧栏底色',65,100,91], ['zoom','画面缩放',85,145,100],
    ['x','人物横向位置',56,94,86], ['y','人物纵向位置',12,50,22]
  ];
  const prefs = raw => {
    const s = {focus:raw?.focus===true, motion:raw?.motion!==false, sparks:raw?.sparks!==false};
    for (const [k,,lo,hi,initial] of fields)
      s[k] = Number.isFinite(raw?.[k]) ? Math.min(hi,Math.max(lo,Math.round(raw[k]))) : initial;
    if(raw?.blur===undefined && raw?.input===95)s.input=60;
    return s;
  };
  function read() {
    try {return prefs(JSON.parse(localStorage.getItem(key)))} catch {return prefs()}
  }
  let options=read(), pending=0, panel=null, host=null, compose=null, sidebar=null, mode='';
  let marks=new Map(), lastVars='', activeThread=null, waiting=0, lastPulse=0;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const forced=matchMedia('(forced-colors:active)');
  const photoCache=new Image();
  photoCache.src=photo;
  photoCache.decode().catch(()=>{});
  // Only the light is animated. The CG is a single, stable CSS image.
  const lights=document.createElement('div');
  lights.setAttribute('data-cx-lights','');
  lights.setAttribute('aria-hidden','true');
  for(let i=0;i<12;i++){
    const spark=document.createElement('i');
    const angle=i*2.4, r=113+(i*43)%174;
    spark.style.cssText='--dx:'+Math.round(Math.cos(angle)*r)+'px;--dy:'+Math.round(Math.sin(angle)*r)+'px;--wait:-'+(i*.53)+'s;--cycle:'+(2.7+i%4*.42)+'s';
    lights.append(spark);
  }
  let jump=null, lastView=null, navUntil=0, changed=false, lastEntry=0;
  const canMove=()=>!!host && !options.focus && options.motion && !reduced.matches && !document.hidden;
  function arrive(view){
    if(!view || !canMove() || !view.isConnected)return;
    const now=performance.now();
    if(lastView===view && now-lastEntry<90)return;
    jump?.cancel();
    lastEntry=now;lastView=view;navUntil=0;changed=false;
    // Start at reading contrast. No waiting for the transition before paint.
    jump=view.animate([{opacity:.78,translate:'0 6px'},{opacity:1,translate:'0 0'}],
      {duration:165,easing:'cubic-bezier(.18,.75,.28,1)',id:'cx-thread-enter'});
  }
  const rowSelector='[data-app-action-sidebar-thread-row],[data-app-action-sidebar-thread-id],[data-app-action-sidebar-thread-active],[aria-current=page]';
  document.addEventListener('pointerdown',e=>{
    if(e.button!==0 || !canMove() || !sidebar?.contains(e.target))return;
    const row=e.target.closest(rowSelector);
    if(!row)return;
    navUntil=performance.now()+1250;
    row.animate([{opacity:.7},{opacity:1}],{duration:125,id:'cx-row-press'});
  },{capture:true,passive:true});
  window.navigation?.addEventListener('currententrychange',()=>{
    if(!canMove())return;
    navUntil=performance.now()+1250;
    if(activeThread?.isConnected){changed=true;queue()}
  });
  function effects(){
    const on=canMove();
    if(on){
      mark(document.documentElement,'motion');
      if(!options.sparks)lights.remove();else if(lights.parentElement!==host)host.append(lights);
    }else{
      jump?.cancel();lastView=null;changed=false;navUntil=0;
      document.documentElement.removeAttribute('data-cx-motion');lights.remove();
    }
  }
  function pulse(e){
    if(!canMove() || !compose?.contains(e.target) || e.isComposing)return;
    const now=performance.now();
    if(now-lastPulse<650)return;
    lastPulse=now;
    compose.animate([{outlineColor:'rgba(255,215,154,.98)'},{outlineColor:'rgba(158,210,255,.75)'}],{duration:230,easing:'ease-out'});
  }
  document.addEventListener('input',pulse,true);
  // The photo stays in a local stylesheet. No requests or content extraction.
  const style=new CSSStyleSheet();
  style.replaceSync(css+'\n[data-cx-paper]::before{background-image:url("'+photo+'")}');
  document.adoptedStyleSheets=[...document.adoptedStyleSheets,style];
  function visible(n) {
    return n && n.isConnected && !n.closest('[hidden],[data-app-shell-active-page=false],[inert]') &&
      n.getClientRects().length && n.clientWidth>100 && n.clientHeight>10;
  }
  const blocked='[role=dialog], dialog, [role=menu], [data-settings-panel], [data-app-shell-trailing-sidebar], .monaco-editor, .cm-editor, .xterm, [data-diff-view], [data-turn-key], [data-message-author-role]';
  function find(base,sel,cached) {
    if(visible(cached))return cached;
    const first=base.querySelector(sel);
    if(!first)return;
    if(visible(first)&&!first.closest(blocked))return first;
    for(const el of base.querySelectorAll(sel))if(el!==first&&visible(el)&&!el.closest(blocked))return el;
  }
  function mark(n,name,value='') {
    if (!n) return;
    const attr='data-cx-'+name;
    if (n.getAttribute(attr)!==value) n.setAttribute(attr,value);
    if (!marks.has(n)) marks.set(n,new Set());
    marks.get(n).add(attr);
  }
  function clear() {
    jump?.cancel();lastView=null;
    document.documentElement.style.removeProperty('--cx-frost');
    clearTimeout(waiting);waiting=0;lights.remove();activeThread=null;
    for (const [n,attrs] of marks) for (const attr of attrs) n.removeAttribute(attr);
    marks.clear();
    for (const n of [host,sidebar]) if(n)
      for(const k of ['strength','veil','input','sidebar','w','h','x','y','start','end','left','right','fade','topEdge','topFade','bottomEdge','bottomFade','rim','rimFade','fireX','fireY']) n.style.removeProperty('--cx-'+k);
    resize.disconnect(); host=compose=sidebar=null; mode=lastVars='';
  }
  function pass(n) {
    for(let el=n;el && el!==host && host.contains(el);el=el.parentElement) {
      if (el===compose || el.closest(blocked)) break;
      if (!el.hasAttribute('data-cx-pass')) mark(el,'pass');
    }
  }
  function queue() {
    if(!pending) pending=requestAnimationFrame(()=>{pending=0;refresh()});
  }
  const sizes=new WeakMap();
  const resize=new ResizeObserver(entries=>{
    let dirty=false;
    for(const e of entries){
      const w=e.contentRect.width,h=e.contentRect.height,last=sizes.get(e.target);
      if(last && (last.w!==w || (e.target===host&&last.h!==h))) dirty=true;
      sizes.set(e.target,{w,h});
    }
    if(dirty)queue();
  });
  function refresh(expired=false) {
    if(options.focus || forced.matches){if(host) clear();return}
    const prevThread=activeThread,prevMode=mode,prevHost=host;
    const footer=compose?.closest('[data-thread-scroll-footer]');
    const region=footer?.isConnected?footer:host?.isConnected?host:document;
    const pick='[data-composer-surface-variant],.composer-surface-chrome';
    const box=find(region,pick,compose) || (region!==document && find(document,pick)) ||
      find(document,'[class*="ComposerLayoutRoot"]') ||
      find(document,'[data-thread-scroll-footer] .ProseMirror, [data-thread-scroll-footer] textarea')?.closest('form');
    const thread=find(document,'.thread-scroll-container',activeThread);
    const anchor=box || thread;
    // A route switch can replace the composer and scroll host several frames apart.
    // Keep the same backdrop while the transition is pending.
    if(!anchor && host && !expired && !waiting)
      waiting=setTimeout(()=>{waiting=0;refresh(true)},650);
    const pane=anchor?.closest('[data-app-shell-main-pane]') ||
      anchor?.closest('main, [role=main], [data-app-shell-main-content-layout], [data-app-shell-main-surface]') ||
      (waiting && (visible(host)?host:find(document,'[data-app-shell-main-pane]')));
    if(anchor){clearTimeout(waiting);waiting=0}
    if(!visible(pane) || pane.clientWidth<280 || pane.clientHeight<130) {
      // Opening a modal can briefly mark the rest of the window inert.
      if(host?.isConnected && host.closest('[inert]') && host.clientWidth && host.clientHeight) return;
      if(host && !waiting) clear();return
    }
    const side=find(document,'.app-shell-left-panel, [data-app-shell-left-panel-appearance], [data-sidebar-navigation-root]',sidebar);
    const root=document.documentElement;
    const dark=root.matches('[data-theme=dark],.dark,[data-color-mode=dark]') ||
      (!root.matches('[data-theme=light],.light,[data-color-mode=light]') && (getComputedStyle(root).colorScheme==='dark'||matchMedia('(prefers-color-scheme: dark)').matches));
    const sameChat=mode.startsWith('chat')&&thread && pane===host;
    const text=sameChat?null:pane.querySelector('[data-turn-key], [data-message-author-role], [data-user-message-bubble], [data-final-response], [data-markdown-text-style=assistant-message], [data-transcript-key], .thread-scroll-container .markdown');
    const kind=(!anchor && host) ? host.getAttribute('data-cx-paper') :
      (text || !box || (thread && mode.startsWith('chat')) ? 'chat' : 'home');
    const newMode=kind+(dark?'dark':'light');
    const rect=pane.getBoundingClientRect(),w=pane.clientWidth,h=pane.clientHeight;
    const col=box?.getBoundingClientRect();
    if(host!==pane) {
      const hold=waiting;
      waiting=0;clear();waiting=hold;
      host=pane;
      if (getComputedStyle(host).position==='static') mark(host,'static');
      resize.observe(host);
    }
    function unmark(n,name) {
      if(!n)return;
      n.removeAttribute('data-cx-'+name);marks.get(n)?.delete('data-cx-'+name);
    }
    if(compose!==box){
      if(compose){resize.unobserve(compose);unmark(compose,'compose')}
      compose=box;
      if(box){mark(box,'compose');resize.observe(box)}
    }
    if(sidebar!==side){
      if(sidebar){unmark(sidebar,'side');unmark(sidebar,'light');sidebar.style.removeProperty('--cx-sidebar')}
      sidebar=side;mark(sidebar,'side');lastVars='';
    }
    activeThread=thread;mode=newMode;
    const frost=options.blur+'px';
    if(root.style.getPropertyValue('--cx-frost')!==frost)root.style.setProperty('--cx-frost',frost);
    mark(root,'chrome',dark?'dark':'light');mark(host,'paper',kind);
    for(const el of [host,sidebar]) {
      if(!dark)mark(el,'light');else if(el?.hasAttribute('data-cx-light'))unmark(el,'light');
    }
    effects();
    if(prevMode && anchor && (changed || prevThread!==thread || prevHost!==pane || prevMode.startsWith('home')!==(kind==='home'))){
      changed=false;arrive(thread||box);
    }
    if (box) pass(box.parentElement);
    if(thread) pass(thread);
    if(text) {
      const article=text.closest('.thread-scroll-container');
      if(article && article!==thread) pass(article);
    }
    for(const [el] of marks) if (!el.isConnected) marks.delete(el);
    if(!rect.width || !rect.height) return;
    const k=w/rect.width;
    const pad=Math.max(0,(w-796)*.5);
    let left=pad, right=w-pad;
    if(col && col.width>360 && col.width*k>w*.33){
      left=Math.min(left,(col.left-rect.left)*k-10);
      right=Math.max(right,(col.right-rect.left)*k+10);
    }
    left=Math.max(0,left);right=Math.min(w,right);
    const fade=Math.max(44,Math.min(124,(w-right)*.31));
    // Anchor the eyes, preserving the source aspect ratio. Feather any spare space on the left.
    const targetX=(options.x-Math.min(10,Math.max(0,(1050-w)/27)))*w/100;
    const iw=Math.max(w*.94,h*16/9)*options.zoom/100;
    const ih=iw*9/16;
    const x=targetX-.768*iw;
    const y=options.y*h/100-.22*ih;
    const topEdge=y>0?y:-h*.16, bottomEdge=y+ih<h-.1?y+ih:h*1.16;
    const rim=x+iw<w-.1?x+iw:w*1.14;
    const vars={
      strength:(kind==='chat'?options.chat:options.home)/100,veil:Math.max(dark?.65:.72,options.veil/100),
      input:options.input/100, w:iw,h:ih,x,y,start:Math.max(-w*.25,x),end:Math.max(-1,x+iw*.21),left,right,fade,
      fireX:x+iw*.705,fireY:y+ih*.605,
      topEdge,topFade:topEdge+h*.11,bottomEdge,bottomFade:bottomEdge-h*.15,rim,rimFade:rim-w*.11
    };
    const signature=JSON.stringify([vars,options.side]);
    if(signature!==lastVars) {
      lastVars=signature;
      for(const [key,value] of Object.entries(vars)) host.style.setProperty('--cx-'+key,
        ['strength','veil','input'].includes(key)?String(value):Math.round(value)+'px');
      sidebar?.style.setProperty('--cx-sidebar',options.side/100);
    }
  }
  function update(next,save=true) {
    options=prefs(next);
    if(save) try {localStorage.setItem(key,JSON.stringify(options))} catch {}
    refresh(); panel?.sync();
  }
  function close(){panel?.root.remove();panel=null}
  function settings() {
    if(panel){close();return}
    const root=document.createElement('div');
    root.style.cssText='all:initial;position:fixed;z-index:2147483646;right:16px;top:54px;width:min(336px,calc(100vw - 32px));-webkit-app-region:no-drag';
    const shadow=root.attachShadow({mode:'closed'});
    const sheet=new CSSStyleSheet();
    sheet.replaceSync(`
      *{box-sizing:border-box}section{font:14px/1.45 "Segoe UI","Microsoft YaHei UI",sans-serif;color:#dbe9fa;
        background:linear-gradient(150deg,#1a3046de,#0e1b2ed6 58%);backdrop-filter:blur(var(--cx-frost,20px)) saturate(135%);border:1px solid #94b5d566;border-radius:20px;
        box-shadow:0 20px 70px #02091566;overflow:auto;max-height:calc(100dvh - 72px);padding:17px 20px 18px;color-scheme:dark}
      header,footer,label,nav{display:flex;align-items:center;justify-content:space-between;gap:7px}
      header{font-size:16px;font-weight:600;letter-spacing:.5px}header span:before{content:"✦";margin-right:9px;color:#ffd294}
      button{font:inherit;font-size:13px;color:inherit;cursor:pointer;background:#ffffff0b;border:1px solid #a3c6ed26;
        border-radius:9px;padding:6px 10px}button:hover{background:#ffffff21}
      header button{padding:0;font-size:20px;border:0;background:none;width:30px;height:30px}
      nav{margin:16px 0}nav button{flex:1}button[aria-pressed=true],#ok{background:#bfe3ff;color:#112741}
      label{height:35px;font-size:13px}label span{min-width:83px}output{min-width:40px;text-align:right;color:#ffd39a;font-variant-numeric:tabular-nums}
      input{width:100%;min-width:50px;accent-color:#9cd4ff;cursor:pointer}
      footer{padding-top:15px;border-top:1px solid #afcde42a;margin-top:14px}#ok{margin-left:auto}
      small{display:block;color:#aac2da;margin-top:12px;font-size:12px}
      @media(max-height:470px){section{padding:12px}label{height:28px}}
    `);
    shadow.adoptedStyleSheets=[sheet];
    function add(parent,tag,value){const n=document.createElement(tag);if(value)n.textContent=value;parent.append(n);return n}
    const wrap=add(shadow,'section'); wrap.role='dialog'; wrap.ariaLabel='背景设置';
    const head=add(wrap,'header');add(head,'span','背景设置');
    function button(row,txt,action){const b=add(row,'button',txt);b.type='button';b.onclick=action;return b}
    button(head,'×',close).ariaLabel='关闭';
    const nav=add(wrap,'nav');
    const presets=[['清晰阅读',55,91],['均衡',82,80],['突出底图',99,72]].map(([name,chat,veil])=>
      [button(nav,name,()=>update({...options,chat,veil,focus:false})),chat,veil]);
    const rows=fields.map(([key,label,min,max])=>{
      const row=add(wrap,'label');add(row,'span',label);
      const input=add(row,'input');input.type='range';input.min=min;input.max=max;
      input.oninput=()=>update({...options,focus:false,[key]:+input.value});
      return [key,input,add(row,'output')];
    });
    const fxrow=add(wrap,'label');add(fxrow,'span','切换与交互动效');
    const fx=button(fxrow,'关闭',()=>update({...options,motion:!options.motion}));
    const lightRow=add(wrap,'label');add(lightRow,'span','烟花粒子');
    const lightToggle=button(lightRow,'关闭',()=>update({...options,sparks:!options.sparks}));
    const foot=add(wrap,'footer');
    const focus=button(foot,'专注模式',()=>update({...options,focus:!options.focus}));
    button(foot,'重置',()=>update({}));button(foot,'完成',close).id='ok';
    add(wrap,'small','自动保存　Alt + Shift + B 设置　Alt + Shift + F 专注');
    panel={root,sync(){
      for(const [key,input,out] of rows){input.value=options[key];out.value=options[key]+(key==='blur'?'px':'%')}
      for(const [b,c,v] of presets)b.setAttribute('aria-pressed',!options.focus&&options.chat===c&&options.veil===v);
      lightToggle.setAttribute('aria-pressed',options.sparks&&options.motion);
      lightToggle.textContent=options.motion?(options.sparks?'已开启':'已关闭'):'已暂停';
      lightToggle.disabled=!options.motion;
      fx.setAttribute('aria-pressed',options.motion);fx.textContent=options.motion?(reduced.matches?'跟随系统暂停':'已开启'):'已关闭';
      focus.setAttribute('aria-pressed',options.focus);focus.textContent=options.focus?'恢复背景':'专注模式';
    }};
    document.body.append(root);panel.sync();
  }
  function hotkey(e) {
    if(e.key==='Escape'&&panel){e.stopPropagation();close();return}
    if(!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey||e.repeat||e.isComposing)return;
    if(!['KeyB','KeyF'].includes(e.code))return;
    e.preventDefault();e.stopPropagation();
    if(e.code==='KeyB')settings();else update({...options,focus:!options.focus});
  }
  window.addEventListener('keydown',hotkey,true);
  window.addEventListener('storage',e=>{if(e.key===key)update(read(),false)});
  const structural='[data-app-shell-main-pane],[data-composer-surface-variant],.composer-surface-chrome,[class*="ComposerLayoutRoot"],[data-thread-scroll-footer],.thread-scroll-container,[data-app-shell-active-page],[data-sidebar-navigation-root],.app-shell-left-panel,[data-app-shell-left-panel-appearance]';
  const observer=new MutationObserver(changes=>{
    if(options.focus || forced.matches)return;
    if((host && !host.isConnected) || (compose && !compose.isConnected) ||
       (sidebar && !sidebar.isConnected) || (activeThread && !activeThread.isConnected))return queue();
    for(const m of changes){
      const el=m.target;
      if(el===document.documentElement)return queue();
      if(m.type==='attributes'){
        if(m.attributeName==='data-app-action-sidebar-thread-active' || m.attributeName==='aria-current'){
          if(sidebar?.contains(el) && (el.matches('[data-app-action-sidebar-thread-active=true],[aria-current=page]'))){
            navUntil=performance.now()+1250;changed=true;return queue();
          }
          continue;
        }
        if(m.attributeName==='data-conversation-id'){
          if(el===host || el===activeThread || el.contains(compose??null) || el.contains(activeThread??null)){changed=true;return queue()}
          continue;
        }
        if(el===activeThread || el===compose || el===sidebar)return queue();
        if(activeThread?.contains(el) || compose?.contains(el) || sidebar?.contains(el))continue;
        if(el===host || el.contains(compose??null) || el.contains(activeThread??null) ||
           el.matches(structural) || el.querySelector(structural))return queue();
        continue;
      }
      if(el===lights || el===compose || compose?.contains(el) || sidebar?.contains(el))continue;
      if(mode.startsWith('chat') && activeThread?.contains(el)){
        if(el===activeThread && m.removedNodes.length && !activeThread.firstElementChild)return queue();
        if(navUntil && m.addedNodes.length && performance.now()<navUntil){changed=true;return queue()}
        continue;
      }
      if(el.closest('[data-turn-key],[data-message-author-role],.markdown,.monaco-editor,.cm-editor,.xterm,[role=menu]'))continue;
      for(const n of m.addedNodes){
        if(n.nodeType!==1 || n===lights)continue;
        if(n.matches(structural) || n.querySelector(structural))return queue();
        if(mode.startsWith('home') && host.contains(n))return queue();
      }
    }
  });
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-app-shell-active-page','hidden','inert','data-conversation-id','data-app-action-sidebar-thread-active','aria-current']});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-color-mode','class']});
  window.addEventListener('resize',queue);
  forced.addEventListener('change',queue);
  reduced.addEventListener('change',()=>{effects();panel?.sync()});
  document.addEventListener('visibilitychange',()=>{effects();if(!document.hidden)queue()});
  globalThis.__codexStyleV1={
    imageReady:()=>photoCache.complete && photoCache.naturalWidth>0,
    state:()=>options.focus?'focus':host?mode:'idle',
    settings, focus:()=>update({...options,focus:!options.focus}),
    reset:()=>update({}), set:v=>update({...options,...v})
  };
  refresh();return 'ready';
})
