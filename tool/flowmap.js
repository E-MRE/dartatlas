// Fold the route into rows. Keep one position per visit, even for repeated pages.
function flowGeometry(heights,width,cols){
  const dx=width+82,positions=[],links=[];
  let top=0;
  for(let i=0;i<heights.length;i+=cols){
    const row=i/cols,reverse=row%2===1;
    const h=Math.max(...heights.slice(i,i+cols));
    for(let j=0;j<cols&&i+j<heights.length;j++){
      const col=reverse?cols-j-1:j;
      const y=top+(col%2?26:0)+(h-heights[i+j])/2;
      const box={x:col*dx,y,w:width,h:heights[i+j]};
      const a=positions.at(-1);
      positions.push(box);
      if(!a)continue;
      if(!j){
        const x=a.x+width/2;
        links.push('M'+x+' '+(a.y+a.h)+' V'+y);
      }else{
        const x=a.x+(reverse?0:width),end=box.x+(reverse?width:0);
        const startY=a.y+a.h/2,endY=y+box.h/2,mid=(x+end)/2;
        const r=reverse?-9:9,v=Math.sign(endY-startY)*9;
        links.push('M'+x+' '+startY+' H'+(mid-r)+' Q'+mid+' '+startY+' '+mid+' '+(startY+v)+
          ' V'+(endY-v)+' Q'+mid+' '+endY+' '+(mid+r)+' '+endY+' H'+end);
      }
    }
    top+=h+94;
  }
  return {positions,links};
}

function flowMap(track,reduced){
  const frame=$('#flowFrame'),world=$('#flowWorld'),svg=$('#flowLinks'),progress=$('#flowProgress');
  const board=$('#player');
  const svgEl=(type,attrs)=>{
    const e=document.createElementNS('http://www.w3.org/2000/svg',type);
    for(const [name,value] of Object.entries(attrs))e.setAttribute(name,value);
    return e;
  };
  const cards=()=>[...track.children];
  let geometry,at=0,scale=1,x=0,y=0,drag=null,enabled=false;
  const zoom=$('#flowFit');
  $('#flowMinus').title=ui('Uzaklaştır','Zoom out');
  $('#flowPlus').title=ui('Yakınlaştır','Zoom in');
  zoom.title=ui('Tümünü sığdır','Fit all');
  function paint(smooth){
    world.style.transition=smooth&&!reduced()?'transform 540ms cubic-bezier(.2,.75,.2,1)':'none';
    world.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';
    zoom.textContent=Math.round(scale*100)+'%';
  }
  function fit(boxes,limit,smooth){
    if(!boxes.length||!frame.clientWidth)return;
    const left=Math.min(...boxes.map(b=>b.x)),top=Math.min(...boxes.map(b=>b.y));
    const w=Math.max(...boxes.map(b=>b.x+b.w))-left,h=Math.max(...boxes.map(b=>b.y+b.h))-top;
    scale=Math.min(limit,(frame.clientWidth-36)/w,(frame.clientHeight-34)/h);
    x=(frame.clientWidth-w*scale)/2-left*scale;
    y=(frame.clientHeight-h*scale)/2-top*scale;
    paint(smooth);
  }
  function focus(smooth){
    if(!enabled||!geometry)return;
    const boxes=geometry.positions;
    const first=Math.max(0,Math.min(at,boxes.length-2));
    fit(boxes,1,smooth);
    // Follow the active pair only when the whole map would be hard to read.
    if(scale<.86)return fit(boxes.slice(first,first+2),1,smooth);
    // Keep the entire path in view, using only spare canvas space for tracking.
    const current=boxes[at];
    const spareX=Math.max(0,x-12),spareY=Math.max(0,y-12);
    x+=Math.max(-spareX,Math.min(spareX,(frame.clientWidth/2-x-(current.x+current.w/2)*scale)*.16));
    y+=Math.max(-spareY,Math.min(spareY,(frame.clientHeight/2-y-(current.y+current.h/2)*scale)*.16));
    paint(smooth);
  }
  function layout(){
    if(!enabled||!frame.clientWidth)return;
    const all=cards(),n=all.length;
    if(!n)return;
    const cols=Math.min(n,Math.max(1,Math.floor((frame.clientWidth+46)/284)));
    const width=Math.min(250,Math.max(202,Math.floor((frame.clientWidth-42-82*(cols-1))/cols)));
    track.style.setProperty('--nodeWidth',width+'px');
    geometry=flowGeometry(all.map(b=>b.offsetHeight),width,cols);
    svg.replaceChildren();
    progress.replaceChildren();
    all.forEach((b,i)=>{
      const p=geometry.positions[i];
      b.style.left=p.x+'px';b.style.top=p.y+'px';
      progress.append(el('i'));
      if(!i)return;
      const g=svgEl('g',{'class':b.classList.contains('guess')?'assumed':'confirmed'});
      const d=geometry.links[i-1];
      g.append(svgEl('path',{d,'class':'wire'}));
      svg.append(g);
      const path=g.firstChild,len=path.getTotalLength();
      const end=path.getPointAtLength(len-2),prev=path.getPointAtLength(len-12);
      const angle=Math.atan2(end.y-prev.y,end.x-prev.x)*180/Math.PI;
      g.append(svgEl('path',{d:'M-9 -5 L0 0 L-9 5 Z',transform:'translate('+end.x+' '+end.y+') rotate('+angle+')','class':'tip'}));
    });
    mark(Math.min(at,n-1),false);
  }
  function mark(index,smooth){
    at=index;
    if(!enabled||!geometry)return;
    const all=cards();
    if(!all[at])return;
    all.forEach((card,i)=>{
      card.classList.toggle('destination',i===at+1);
      card.classList.toggle('muted',i!==at&&i!==at+1);
      progress.children[i]?.classList.toggle('done',i<=at);
    });
    const current=all[at],next=all[at+1];
    $('#flowPair').textContent=[current,next].filter(Boolean).map(b=>b.querySelector('b').textContent).join('  →  ');
    [...svg.children].forEach((g,i)=>{
      g.classList.toggle('live',at===i);
      g.classList.toggle('traced',i<at);
      if(g.children.length>2)g.lastChild.remove();
      if(i!==at||reduced())return;
      const d=geometry.links[i];
      const light=svgEl('circle',{r:5,'class':'spark'});
      const motion=svgEl('animateMotion',{dur:'1.5s',repeatCount:'indefinite',path:d,calcMode:'linear'});
      light.append(motion);g.append(light);motion.beginElement?.();
    });
    focus(smooth);
  }
  function toggle(on){
    enabled=on;
    board.classList.toggle('onMap',on);
    if(on){layout();return}
    geometry=null;svg.replaceChildren();
    world.style.transform='';world.style.transition='';
    for(const b of cards()){
      b.style.left=b.style.top='';
      b.classList.remove('destination','muted');
    }
  }
  function magnify(factor){
    if(!enabled)return;
    const s=Math.max(.12,Math.min(2,scale*factor));
    x=frame.clientWidth/2+(x-frame.clientWidth/2)*s/scale;
    y=frame.clientHeight/2+(y-frame.clientHeight/2)*s/scale;
    scale=s;paint(true);
  }
  zoom.onclick=()=>{if(geometry)fit(geometry.positions,1,true)};
  $('#flowMinus').onclick=()=>magnify(.8);
  $('#flowPlus').onclick=()=>magnify(1.25);
  frame.onpointerdown=e=>{
    if(!enabled||e.target.closest('button')||e.button!==0)return;
    frame.setPointerCapture(e.pointerId);drag=[e.clientX-x,e.clientY-y];
  };
  frame.onpointermove=e=>{
    if(!drag||!enabled)return;
    x=e.clientX-drag[0];y=e.clientY-drag[1];paint(false);
  };
  frame.onlostpointercapture=()=>{drag=null};
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(layout).observe(frame);
  const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
  preference.addEventListener?.('change',()=>mark(at,false));
  return {toggle,layout,mark,active:()=>enabled};
}
