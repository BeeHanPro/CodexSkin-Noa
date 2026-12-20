(async()=>{
  const page=document.querySelector('main'), thread=page.querySelector('.thread-scroll-container');
  const tick=()=>new Promise(requestAnimationFrame);
  const mark=document.createElement('div');
  const fragment=document.createDocumentFragment();
  const item=thread.firstElementChild;
  for(let i=0;i<900;i++){
    const row=document.createElement('div');row.setAttribute('data-turn-key','');
    row.innerHTML='<div class="markdown"><p><b>Test</b> <span>sample</span> <em>text</em></p><div><span>body</span> <span>test</span> <i>sample</i></div></div>';
    fragment.append(row);
  }
  mark.append(fragment);thread.append(mark);
  const count=mark.getElementsByTagName('*').length;
  await tick();await tick();await tick();
  const log=[];
  const q1=document.querySelector,q2=document.querySelectorAll;
  let singles=0,full=0;
  document.querySelector=function(s){singles++;return q1.call(this,s)};
  document.querySelectorAll=function(s){full++;return q2.call(this,s)};
  const original=page.querySelector('[data-composer-surface-variant]');
  let prev=original;
  for(let i=0;i<18;i++){
    const box=i===17?original:original.cloneNode(true);
    box.removeAttribute('data-cx-compose');
    const t=performance.now();
    prev.replaceWith(box);prev=box;await Promise.resolve();await tick();
    if(!box.hasAttribute('data-cx-compose'))throw Error('delayed binding');
    log.push(performance.now()-t);
  }
  document.querySelector=q1;document.querySelectorAll=q2;mark.remove();
  log.sort((a,b)=>a-b);
  return 'PASS '+count+' nodes / 18 swaps, document.querySelectorAll='+full+' querySelector='+singles+' frame median='+log[9].toFixed(2)+'ms p90='+log[16].toFixed(2)+'ms';
})()
