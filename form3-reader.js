'use strict';

// A single renderer for the notebook and manuscript records. Only the document owns data.
const RadialTree=(()=>{
  const circle='①②③④⑤⑥⑦⑧⑨';
  Object.assign(paths,{minus:'M5 12h14',fit:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5'});
  const normal=new Set();
  const minInterval=85, maxInterval=160;
  const savedInterval=Number(read('ring-interval', '100'));
  let interval=Number.isInteger(savedInterval)&&savedInterval>=minInterval&&savedInterval<=maxInterval
    ? savedInterval : 100;
  let expanded=normal,host,rows,openNote,split,groups;
  const kids=id=>groups.get(id)||[];
  function render(element,nodes,{open,branch,query=false,reveal,focus}){
    // Notes and colours don't change the layout. Keep the view even when
    // the editor replaces the entire outline after a save or undo.
    const sameTree=plot&&!reveal&&(expanded!==normal)===query&&rows.length===nodes.length&&
      rows.every((n,i)=>n.id===nodes[i].id&&n.parent===nodes[i].parent&&n.title===nodes[i].title);
    // A view the reader zoomed or moved also survives edits to the tree.
    const keep=sameTree||!!plot&&camera.manual&&!query&&expanded===normal;
    const before=keep&&!sameTree?spots():null;
    host=element;rows=nodes;openNote=open;split=branch;
    groups=new Map();
    for(const node of nodes){
      if(!groups.has(node.parent))groups.set(node.parent,[]);
      groups.get(node.parent).push(node);
    }
    if(!sameTree)expanded=query?new Set(nodes.filter(branchesOf).map(n=>n.id)):normal;
    // Show the new branches once. Subsequent visits keep the compact view.
    if(!plot && (notesDB.yearsUpdated||notesDB.purposeUpdated) && !query){
      const section=[notesDB.proposalId+(notesDB.yearsUpdated?'-years':'-purpose')];
      for(const id of section){
        if(!kids(id).length)continue;
        expanded.add(id);
        section.push(...kids(id).map(n=>n.id));
      }
    }
    if(reveal)for(const id of reveal)if(kids(id).length)expanded.add(id);
    redraw(keep);
    if(before&&plot)hold(before,reveal||[],focus);
  }
  function redraw(keepView=false,fitAll=false){
    dismiss();
    const roots=kids(null);
    const root=roots.length===1?roots[0]:{id:null,title:state.name};
    host.innerHTML=roots.length?radialChart(root,fitAll):'<p class="empty">該当する項目はありません。</p>';
    mount(keepView,root);
  }
  // Give each visible level enough room for the circles on that level.
  const rad=d=>d*Math.PI/180;
  const point=(a,r)=>[r*Math.cos(rad(a)),r*Math.sin(rad(a))];
  const branchesOf=n=>kids(n.id).length>0;

  // After removing the required angular gaps, adjoining centres must be
  // nondecreasing. Pool neighbouring groups until this holds, including the seam.
  function spread(level,gap,target,weightOpen=1){
    const blocks=[];
    level.forEach((p,i)=>{
      let value=target(p)-i*gap,count=1,weight=p.items?weightOpen:1;
      while(blocks.length&&blocks.at(-1).value>value){
        const last=blocks.pop();
        value=(last.value*last.weight+value*weight)/(last.weight+weight);
        weight+=last.weight;
        count+=last.count;
      }
      blocks.push({value,count,weight});
    });
    const slack=Math.max(0,360-level.length*gap);
    const low=(blocks[0].value+blocks.at(-1).value-slack)/2;
    let i=0;
    for(const {value,count} of blocks){
      const base=Math.min(low+slack,Math.max(low,value));
      for(let k=0;k<count;k++,i++)level[i].a=base+i*gap;
    }
  }

  function geometry(root,fitAll){
    const parents=rows.filter(n=>n!==root&&branchesOf(n));
    const paths=[],nodes=[];
    const size=[root.title.length<=5?118:158,166];
    const calculations=rows.find(n=>n.id===notesDB.proposalId+'-calculations');
    const deep=notesDB.projectKey===notesDB.proposalId&&calculations&&expanded.has(calculations.parent);
    const radii=[0],gaps=[0],stack=[{n:root,a:0,depth:0}];
    const levels=[stack.slice()];
    for(let depth=1;;depth++){
      const level=[];
      for(const p of levels[depth-1]){
        if(p.depth&&!expanded.has(p.n.id))continue;
        const family=kids(p.n.id);
        if(!family.length)continue;
        p.items=family.map(n=>({n,depth,parent:p}));
        if(p.depth&&(Math.sin(rad(p.a))>.9||Math.cos(rad(p.a))<-.9))p.items.reverse();
        level.push(...p.items);
      }
      const count=level.length;
      if(!count)break;
      const spacing=depth===1?210:deep?148:174;
      const minimum=deep?(depth===1?197:depth===2?183:164):(depth===1?204:depth===2?188:170);
      // Scale the original radial steps, keeping the circles on adjacent
      // levels apart even when the same ring also has many neighbours.
      const clearance=((size[depth-1]||128)+(size[depth]||128))/2+5;
      const step=Math.max(clearance,minimum*interval/100);
      const packed=spacing/(2*Math.sin(Math.PI/Math.max(2,count)));
      const r=Math.max(radii.at(-1)+step,packed*Math.max(1,interval/100));
      const gap=2*Math.asin(spacing/(2*r))*180/Math.PI;
      radii.push(r);gaps.push(gap);
      if(depth===1)level.forEach((p,i)=>{p.a=(count===2?-180:-90)+360*i/count});
      else spread(level,gap,p=>p.parent.a);
      levels.push(level);
      stack.push(...level);
    }
    // On a single open path favour the parent's direction. When multiple
    // families share a ring, let their parents fan out with the children.
    const dense=levels.some(level=>level.length>4);
    const pull=dense ? .6 : .2;
    for(let pass=0;pass<10;pass++){
      for(let d=levels.length-1;d>=2;d--){
        spread(levels[d],gaps[d],p=>p.items?
          ((1-pull)*p.parent.a+pull*(p.items[0].a+p.items.at(-1).a)/2):p.parent.a,dense?3:12);
      }
    }
    // Frame the visible circles, not the empty parts of the outer guides.
    function frame(turn){
      const extent=radii[1]||0;
      let l=-extent,t=-extent,r=extent,b=extent;
      for(const p of stack){
        const [x,y]=point(p.a+turn,radii[p.depth]),half=(size[p.depth]||128)/2;
        l=Math.min(l,x-half);r=Math.max(r,x+half);
        t=Math.min(t,y-half);b=Math.max(b,y+half);
      }
      return [l,t,r,b];
    }
    if(fitAll||levels.length<3)camera.turn=0;
    let bounds=frame(camera.turn);
    // Use the longer side of the viewport in the overview. Keep text upright.
    if(fitAll&&dense&&plot?.clientWidth&&plot.clientHeight){
      const w=plot.clientWidth,h=plot.clientHeight;
      const scale=([l,t,r,b])=>Math.min(w/(r-l),h/(b-t));
      let best=scale(bounds)*1.18;
      for(let a=-90;a<90;a+=15){
        const box=frame(a),k=scale(box);
        if(k>best){camera.turn=a;bounds=box;best=k}
      }
    }
    if(camera.turn)for(const p of stack)p.a+=camera.turn;
    const rings=radii.slice(1).map(r=>`<circle class="orb-ring" r="${r}"/>`);
    for(const p of stack){
      const {n,a,depth,items}=p,r=radii[depth],[x,y]=point(a,r);
      const d=size[depth]||128;
      nodes.push({n,x,y,d,depth});
      // Leave a gap to each guide, but let the actual parent links meet the nodes.
      if(depth)rings.push(`<circle class="orb-gap" cx="${x}" cy="${y}" r="${d/2}"/>`);
      for(const child of items||[]){
        const [cx,cy]=point(child.a,radii[child.depth]);
        paths.push(`<line class="orb-branch" data-link="${esc(n.id??'')}" data-child="${esc(child.n.id)}" x1="${x}" y1="${y}" x2="${cx}" y2="${cy}"/>`);
      }
    }
    return {parents,nodes,paths,rings,bounds};
  }

  function radialChart(root,fitAll){
    const {parents,nodes,paths,rings,bounds}=geometry(root,fitAll);
    const all=parents.every(n=>expanded.has(n.id));
    const any=parents.some(n=>expanded.has(n.id));
    const safe=(value)=>esc(value).replaceAll('　',' ');
    const labels={};
    const wide=new Set();
    const words=t=>`<span class="orb-text"${wide.has(t)?' style="font-size:14px;width:92%"':''}>${(labels[t]||[t]).map(safe).join('<br>')}</span>`;
    const minor=t=>{
      const match=t.match(/^([0-9]+年目|[a-zA-Z]+ら)[　 ]+(.+)$/);
      return match?`<span class="orb-kicker">${esc(match[1])}</span>${words(match[2])}`:words(t);
    };


    const buttons=nodes.map(({n,x,y,d,depth})=>{
      const kind=!depth?'ray-center':depth===1?'ray-heading':'ray-leaf';
      const branch=depth&&branchesOf(n),open=expanded.has(n.id);
      const label=n.title.trim(),prefixed=depth===1&&circle.includes(label[0]);
      const title=prefixed?`<span class="orb-kicker">${label[0]}</span>${words(label.slice(1).trim())}`:minor(label);
      const attr=branch?`data-arm="${esc(n.id)}" aria-expanded="${open}"`:n.id===null?'data-spoke=""':`data-spoke="${esc(n.id)}"`;
      const color=n.id===null?read('hub-color'):n.color;
      const fill=color?`data-color="${esc(color)}"`:'';
      return `<button class="${kind}" ${fill} data-item="${esc(n.id??'')}" style="left:${x}px;top:${y}px;width:${d}px" ${attr}
        aria-label="${esc(n.title)}" title="${esc(n.title)}">${title}</button>`;
    }).join('');
    const control=(key,label,sign)=>`<button data-orbit="${key}" aria-label="${label}" title="${label}">${sign?icon(sign):label}</button>`;
    return `<article class="ray-board" aria-label="${esc(root.title)}の放射図">
      <div class="orb-tools">${parents.length?`<div>
        ${all?'':'<button data-orbit="expand">すべて展開</button>'}
        ${any?'<button data-orbit="collapse">すべて閉じる</button>':''}
      </div>`:''}
      <div class="orb-interval">
        <label for="ring-interval" title="同心円の半径の間隔を調整">円の間隔</label>
        <input id="ring-interval" type="range" min="${minInterval}" max="${maxInterval}" step="1"
          value="${interval}" aria-valuetext="${interval}%">
        <output for="ring-interval">${interval}%</output>
        <button type="button" title="円の間隔を100%に戻す" ${interval===100?'disabled':''}>標準に戻す</button>
      </div>
      <div>${control('out','縮小','minus')}${control('in','拡大','plus')}${control('fit','全体表示')}</div></div>
      <div class="ray-plot" role="region" tabindex="0" aria-label="放射図。円を別の円にドラッグで枝を移動、余白をドラッグで画面移動、＋と−で拡大縮小、0で全体表示">
        <div class="orb-stage" data-bounds="${bounds.join(' ')}">
          <svg aria-hidden="true" width="1" height="1" class="orb-guides">${rings.join('')}</svg>
          <svg aria-hidden="true" width="1" height="1" class="orb-edges">${paths.join('')}</svg>${buttons}
        </div>
      </div></article>`;
  }
  let plot,stage,observer,cancelDrag;
  const camera={k:1,x:0,y:0,fit:1,manual:false,turn:0};
  const moving=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
  function place(){
    stage.style.transform=`translate(${camera.x}px,${camera.y}px) scale(${camera.k})`;
    stage.style.setProperty('--pixel',1/camera.k+'px');
  }
  function fit(keepView=false){
    const [l,t,r,b]=stage.dataset.bounds.split(' ').map(Number);
    const w=plot.clientWidth,h=plot.clientHeight;
    if(!w||!h)return;
    const pad=w<520?16:32;
    camera.fit=Math.min(1.15,(w-pad)/(r-l),(h-pad)/(b-t));
    if(keepView){place();return}
    camera.k=camera.fit;
    camera.manual=false;
    camera.x=(w-camera.k*(l+r))/2;camera.y=(h-camera.k*(t+b))/2;
    place();
  }
  function zoom(factor,x=plot.clientWidth/2,y=plot.clientHeight/2){
    const k=Math.min(2.8,Math.max(camera.fit*.75,camera.k*factor));
    camera.x=x+(camera.x-x)*k/camera.k;camera.y=y+(camera.y-y)*k/camera.k;
    camera.k=k;camera.manual=true;place();
  }
  // Where each circle was on screen before the current edit. One edit can
  // draw twice in a task, so the first reading stays until the task ends.
  let seen;
  function spots(){
    if(!seen){
      seen=new Map();
      for(const b of stage.querySelectorAll('[data-item]'))
        seen.set(b.dataset.item,[camera.x+parseFloat(b.style.left)*camera.k,camera.y+parseFloat(b.style.top)*camera.k]);
      queueMicrotask(()=>{seen=null});
    }
    return seen;
  }
  // Move the view just far enough to bring a circle inside the plot.
  function show(b){
    const r=b.getBoundingClientRect(),v=plot.getBoundingClientRect();
    camera.x+=Math.max(0,v.left+5-r.left)-Math.max(0,r.right-v.right+5);
    camera.y+=Math.max(0,v.top+5-r.top)-Math.max(0,r.bottom-v.bottom+5);place();
  }
  // After an edit the circles move. Keep the zoom and hold one circle still:
  // the parent of the edited item, or else the one nearest the centre.
  function hold(before,ids,focus){
    const find=id=>stage.querySelector('[data-item="'+CSS.escape(id)+'"]');
    let id=ids.findLast(id=>before.has(id)&&find(id));
    if(id===undefined){
      const w=plot.clientWidth/2,h=plot.clientHeight/2;
      let best=Infinity;
      for(const [key,[x,y]] of before){
        const d=Math.hypot(x-w,y-h);
        if(d<best&&find(key)){best=d;id=key}
      }
    }
    if(id!==undefined){
      const b=find(id),[x,y]=before.get(id);
      camera.x=x-parseFloat(b.style.left)*camera.k;
      camera.y=y-parseFloat(b.style.top)*camera.k;
      place();
    }
    const edited=focus&&find(focus);
    if(edited)show(edited);
  }
  // Update only the drawing. Replacing the slider on input would lose
  // pointer capture while dragging and focus while using the arrow keys.
  function mountInterval(root){
    const controls=host.querySelector('.orb-interval');
    const slider=controls.querySelector('input'),output=controls.querySelector('output');
    const reset=controls.querySelector('button');
    function adjust(){
      dismiss();
      interval=slider.valueAsNumber;
      output.value=interval+'%';
      slider.setAttribute('aria-valuetext',output.value);
      reset.disabled=interval===100;
      remember('ring-interval',interval===100?'':String(interval));
      const {nodes,paths,rings,bounds}=geometry(root,false);
      stage.dataset.bounds=bounds.join(' ');
      stage.querySelector('.orb-guides').innerHTML=rings.join('');
      stage.querySelector('.orb-edges').innerHTML=paths.join('');
      const positions=new Map(nodes.map(p=>[p.n.id??'',p]));
      for(const b of stage.querySelectorAll('[data-item]')){
        const p=positions.get(b.dataset.item);
        b.style.left=p.x+'px';
        b.style.top=p.y+'px';
      }
      fit(camera.manual);
    }
    slider.oninput=adjust;
    reset.onclick=()=>{
      slider.value='100';
      adjust();
      slider.focus({preventScroll:true});
    };
  }
  // Pointer capture keeps the press on the source. Hit-test the destination
  // in viewport coordinates so panning and zooming do not affect the drop.
  function dragBranch(source){
    dismiss();
    const node=get(source.dataset.item),branch=branchIds(node.id);
    const tag=document.createElement('div');
    tag.className='orb-drag-label';
    tag.setAttribute('aria-hidden','true');
    plot.append(tag);
    plot.classList.add('orb-dragging');
    source.classList.add('orb-source');
    const linked=state.nodes.some(n=>n.requires?.length);
    let previous,target;
    function track(e){
      const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('button[data-item]');
      if(hit!==previous){
        previous=hit;
        target?.classList.remove('orb-target');
        target=null;
        const parent=hit?.dataset.item||null;
        if(!hit||!stage.contains(hit)||hit===source)tag.textContent=node.title+' → 移動先の円に重ねる';
        else if(branch.has(parent))tag.textContent='自分の枝の下には移動できません';
        else if(parent===node.parent)tag.textContent='すでにこの円の下にあります';
        else{
          try{
            if(linked)notesDB.dependencies(state.nodes.map(n=>n===node?{...n,parent}:n));
            target=hit;
            target.classList.add('orb-target');
            tag.textContent=node.title+' → '+target.title+' の下へ';
          }catch(error){tag.textContent=error.message}
        }
      }
      const box=plot.getBoundingClientRect(),dest=target?.getBoundingClientRect();
      const x=dest?(dest.left+dest.right-tag.offsetWidth)/2:e.clientX+14;
      const above=(dest?.top??e.clientY)-tag.offsetHeight-12,below=(dest?.bottom??e.clientY)+12;
      tag.style.left=Math.max(0,Math.min(x-box.left,box.width-tag.offsetWidth))+'px';
      tag.style.top=((above>=box.top?above:below)-box.top)+'px';
      return target;
    }
    function clear(){
      tag.remove();
      source.classList.remove('orb-source');
      target?.classList.remove('orb-target');
      plot.classList.remove('orb-dragging');
    }
    return {track,clear,node};
  }
  function mount(keepView,root){
    cancelDrag?.();
    observer?.disconnect();
    plot=host.querySelector('.ray-plot');
    if(!plot)return;
    stage=plot.querySelector('.orb-stage');
    mountInterval(root);
    fit(keepView);
    let w=plot.clientWidth,h=plot.clientHeight;
    observer=new ResizeObserver(()=>{
      if(plot&&(w!==plot.clientWidth||h!==plot.clientHeight)){
        w=plot.clientWidth;h=plot.clientHeight;fit();
      }
    });
    observer.observe(plot);
    const touches=new Map();
    const points=()=>{
      const [[x,y],other]=[...touches.values()];
      return other?[(x+other[0])/2,(y+other[1])/2,Math.hypot(x-other[0],y-other[1])]:[x,y,0];
    };
    let gesture=false,source,drag;
    function clearDrag(){
      drag?.clear();
      source=drag=null;
    }
    cancelDrag=()=>{
      if(!source)return false;
      touches.clear();
      clearDrag();
      gesture=true;
      return true;
    };
    plot.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.ctrlKey||touches.size>=2)return;
      const button=e.target.closest('button[data-item]');
      if(touches.size){
        // A second finger always takes over for pinch zoom.
        clearDrag();
        gesture=true;
      }else{
        gesture=false;
        source=!busy&&button&&!button.classList.contains('ray-center')?button:null;
      }
      touches.set(e.pointerId,[e.clientX,e.clientY]);
      (button||plot).setPointerCapture(e.pointerId);
    });
    plot.addEventListener('pointermove',e=>{
      if(!touches.has(e.pointerId))return;
      const [x,y,d]=points();
      if(!gesture&&Math.hypot(e.clientX-x,e.clientY-y)<(source?6:4))return;
      touches.set(e.pointerId,[e.clientX,e.clientY]);
      gesture=true;
      if(source){
        drag??=dragBranch(source);
        drag.track(e);
        return;
      }
      const [a,b,len]=points();
      if(len&&d){
        const box=plot.getBoundingClientRect();
        zoom(len/d,x-box.left,y-box.top);
      }
      camera.x+=a-x;camera.y+=b-y;camera.manual=true;place();
    });
    for(const evt of ['pointerup','pointercancel','lostpointercapture'])
      plot.addEventListener(evt,e=>{
        if(!touches.delete(e.pointerId)||!source)return;
        const target=evt==='pointerup'&&drag?.track(e);
        const node=drag?.node;
        clearDrag();
        if(target)moveBranch(node,target.dataset.item||null);
      });
    plot.addEventListener('click',e=>{
      if(gesture&&e.detail){e.stopPropagation();gesture=false}
    },true);
    plot.addEventListener('wheel',e=>{
      if(!e.ctrlKey&&!e.metaKey)return;
      e.preventDefault();
      const box=plot.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY*.012),e.clientX-box.left,e.clientY-box.top);
    },{passive:false});
    plot.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.metaKey)return;
      if(e.key==='0')fit();
      else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?1/1.25:1.25);
      else if(e.key.startsWith('Arrow')){
        camera.x+=e.key==='ArrowLeft'?55:e.key==='ArrowRight'?-55:0;
        camera.y+=e.key==='ArrowUp'?55:e.key==='ArrowDown'?-55:0;camera.manual=true;place();
      }else return;
      e.preventDefault();
    });
    plot.addEventListener('focusin',e=>{
      if(e.target.matches('button:focus-visible'))show(e.target);
    });
  }
  function unfold(action,id){
    const old=new Set([...stage.querySelectorAll('[data-item]')].map(b=>b.dataset.item));
    const prior=stage.style.transform;
    const roots=kids(null);
    if(action==='collapse')expanded.clear();
    else if(action==='expand'){
      for(const n of rows)if((n.parent||roots.length>1)&&branchesOf(n))expanded.add(n.id);
    }else if(expanded.has(id)){
      expanded.delete(id);
      const below=kids(id).slice();
      for(const child of below){expanded.delete(child.id);below.push(...kids(child.id))}
    }else expanded.add(id);
    redraw(action==='toggle'&&camera.manual,action==='expand');
    if(!plot)return;
    if(moving()){
      const tween={duration:290,easing:'cubic-bezier(.18,.64,.25,1)'};
      stage.animate([{transform:prior},{transform:stage.style.transform}],tween);
      for(const b of stage.querySelectorAll('[data-item]')){
        if(old.has(b.dataset.item))continue;
        const dx=-parseFloat(b.style.left)*.43,dy=-parseFloat(b.style.top)*.43;
        b.animate([{opacity:0,translate:dx+'px '+dy+'px'},{opacity:1,translate:'0px 0px'}],tween);
      }
    }
    if(id)stage.querySelector('[data-arm="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
  }
  let menu;
  function dismiss(){menu?.remove();menu=null}
  function showActions(id){
    dismiss();
    const btn=stage.querySelector('[data-item="'+CSS.escape(id||'')+'"]');
    if(!btn)return;
    const el=menu=document.createElement('div');
    el.className='orb-actions';
    el.setAttribute('popover','auto');
    el.setAttribute('role','group');
    el.setAttribute('aria-label',btn.title);
    // A phone has no right click, so the menu also opens the editor.
    el.innerHTML='<button type="button">メモ</button><button type="button">分岐</button>'+
      (id?'<button type="button">編集</button>':'');
    const [note,branch,change]=el.children;
    note.onclick=()=>{dismiss();openNote(id)};
    branch.onclick=()=>{dismiss();split(id)};
    if(change)change.onclick=()=>{dismiss();edit(get(id))};
    el.addEventListener('toggle',e=>{if(e.newState==='closed'&&menu===el)dismiss()});
    document.body.append(el);
    if(el.showPopover)el.showPopover();
    const box=plot.getBoundingClientRect();
    const x=box.left+camera.x+parseFloat(btn.style.left)*camera.k;
    const y=box.top+camera.y+parseFloat(btn.style.top)*camera.k;
    const r=btn.offsetWidth*camera.k/2+5;
    el.style.left=Math.max(5,Math.min(innerWidth-el.offsetWidth-5,x-el.offsetWidth/2))+'px';
    const top=y+r+el.offsetHeight<box.bottom?y+r:y-r-el.offsetHeight;
    el.style.top=Math.min(innerHeight-el.offsetHeight-5,Math.max(5,top))+'px';
    if(btn.matches(':focus-visible'))note.focus({preventScroll:true});
  }
  window.addEventListener('blur',()=>cancelDrag?.());
  window.addEventListener('resize',dismiss);
  window.addEventListener('scroll',dismiss);

  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&cancelDrag?.()){e.preventDefault();return}
    if(e.key==='Escape'&&menu?.isConnected){dismiss();e.preventDefault();return}
    if(e.key==='Escape'&&!e.defaultPrevented&&!busy&&!panel.open&&plot?.isConnected&&expanded.size&&
       !e.target.closest('input,textarea')){
      e.preventDefault();unfold('collapse');
    }
  });
  document.addEventListener('click',e=>{
    if(busy||!plot?.isConnected)return;
    const cmd=e.target.closest('[data-orbit]')?.dataset.orbit;
    if(cmd){
      if(cmd==='fit')fit();
      else if(cmd==='in'||cmd==='out')zoom(cmd==='in'?1.35:1/1.35);
      else unfold(cmd);
      return;
    }
    const btn=e.target.closest('.ray-board [data-item]');
    if(!btn){
      // Browsers without popovers do not close the menu on an outside tap.
      if(menu&&!e.target.closest('.orb-actions'))dismiss();
      return;
    }
    const id=btn.dataset.item;
    if(btn.hasAttribute('data-arm'))unfold('toggle',id);
    showActions(id||null);
  });
  document.addEventListener('contextmenu',e=>{
    const btn=e.target.closest('.ray-board [data-item]');
    if(btn?.dataset.item&&!busy){
      e.preventDefault();cancelDrag?.();dismiss();edit(get(btn.dataset.item));
    }
  });
  return {render};
})();
