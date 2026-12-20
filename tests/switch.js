(async()=>{
  const api=globalThis.__codexStyleV1;
  const frame=()=>new Promise(requestAnimationFrame);
  const pane=document.querySelector('main'), editor=pane.querySelector('[data-thread-scroll-footer]');
  const thread=pane.querySelector('.thread-scroll-container'), effects=pane.querySelector('[data-cx-lights]');
  const check=(v,s)=>{if(!v)throw new Error(s)};
  await frame();await frame();
  check(api.imageReady(),'photo not ready');
  const box=pane.querySelector('[data-cx-compose]');
  check(getComputedStyle(box).backdropFilter.includes('blur(20px)'),'composer blur missing');
  api.set({blur:27});check(getComputedStyle(box).backdropFilter.includes('27px'),'blur control failed');api.set({blur:20});
  const motion=!matchMedia('(prefers-reduced-motion:reduce)').matches;
  let entries=0;
  let removed=0,scans=0;
  const watch=new MutationObserver(records=>{removed+=records.length});
  watch.observe(pane,{attributes:true,attributeFilter:['data-cx-paper']});
  const find=document.querySelectorAll;
  document.querySelectorAll=function(q){scans++;return find.call(this,q)};
  const stream=thread.querySelector('.markdown');
  for(let i=0;i<12;i++){
    const token=document.createElement('span');stream.append(token);token.remove();await frame();
  }
  document.querySelectorAll=find;
  check(scans===0,'unexpected document queries during streaming '+scans);
  let count=0;
  for(let i=0;i<10;i++){
    editor.remove();thread.remove();
    await Promise.resolve();await frame();
    check(pane.dataset.cxPaper==='chat','missing in transition');
    if(i===0)await new Promise(r=>setTimeout(r,175));
    const next=editor.cloneNode(true), feed=thread.cloneNode(true);
    pane.append(feed,next);
    await Promise.resolve();await frame();
    check(next.querySelector('[data-cx-compose]') && feed.hasAttribute('data-cx-pass'),'new elements not ready in first frame');
    check(pane.dataset.cxPaper==='chat' && api.imageReady(),'missing image');
    if(feed.getAnimations().some(a=>a.id==='cx-thread-enter'))entries++;
    if(effects)check(pane.querySelector('[data-cx-lights]')===effects,'recreated particle layer');
    count++;feed.remove();next.remove();pane.append(thread,editor);
    await Promise.resolve();await frame();
  }
  watch.disconnect();check(removed===0,'wallpaper reassigned '+removed);
  if(motion)check(entries===10,'missing transition '+entries);
  await new Promise(r=>setTimeout(r,200));
  thread.setAttribute('data-conversation-id','mock-2');
  await Promise.resolve();await frame();
  if(motion)check(thread.getAnimations().some(a=>a.id==='cx-thread-enter'),'shared scroll host transition');
  const replacement=pane.cloneNode(true);
  for(const n of [replacement,...replacement.querySelectorAll('*')]){
    if(n.hasAttribute('data-cx-lights')){n.remove();continue}
    for(const a of n.getAttributeNames())if(a.startsWith('data-cx-')||a==='style')n.removeAttribute(a);
  }
  pane.replaceWith(replacement);await Promise.resolve();await frame();
  check(replacement.dataset.cxPaper==='chat' && replacement.style.getPropertyValue('--cx-w'),'new pane missing');
  replacement.replaceWith(pane);await Promise.resolve();await frame();
  api.set({motion:false});
  check(!document.querySelector('[data-cx-motion],[data-cx-lights]'),'effects not disabled');
  api.set({motion:true});
  api.set({sparks:false});check(!document.querySelector('[data-cx-lights]'),'spark toggle failed');
  api.set({sparks:true});
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
    check(pane.querySelectorAll('[data-cx-lights] i').length===12,'wrong number of sparks');
    const box=pane.querySelector('[data-cx-compose]');
    box.querySelector('textarea').dispatchEvent(new Event('input',{bubbles:true}));
    check(box.getAnimations().length>0,'input animation absent');
  }
  return 'PASS first frame '+count+'/10, transitions '+entries+', wallpaper resets '+removed+', stream scans '+scans+', pane replacement + blur + effects';
})()
