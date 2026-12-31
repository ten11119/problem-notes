'use strict';

// The covers are diagrams drawn locally. Their geometry depends on the project
// identifier, never on private memo text or on a network resource.
const covers=(()=>{
  const tau=Math.PI*2;
  const {sin,cos}=Math;
  function paper(ctx,color){
    ctx.fillStyle=color;
    ctx.fillRect(0,0,800,600);
  }
  function lattice(ctx){
    const ink='#101a21';
    paper(ctx,ink);
    const phase=.38, tilt=.85, turn=-.38;
    function point(u,v){
      const radius=.49+.075*cos(2*u+phase);
      const d=1.13+radius*cos(v);
      const x=d*cos(u), y=d*sin(u), z=radius*sin(v)+.21*sin(2*u-.9);
      const h=cos(tilt)*y-sin(tilt)*z, w=sin(tilt)*y+cos(tilt)*z;
      const k=187/(1-w/6);
      return [386+k*(cos(turn)*x-sin(turn)*h),262+k*(sin(turn)*x+cos(turn)*h),w];
    }
    const faces=[];
    const nu=68,nv=30;
    const grid=Array.from({length:nu},(_,i)=>Array.from({length:nv},(_,j)=>point(i*tau/nu,j*tau/nv)));
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const a=grid[i],b=grid[(i+1)%nu],k=(j+1)%nv;
      const corners=[a[j],b[j],b[k],a[k]];
      faces.push({corners,depth:corners.reduce((z,p)=>z+p[2],0)/4,mark:i%4===0&&j%3===0});
    }
    ctx.fillStyle=ink;ctx.lineJoin='round';
    for(const {corners,depth,mark} of faces.sort((a,b)=>a.depth-b.depth)){
      const [x,y]=corners[0];
      ctx.beginPath();ctx.moveTo(x,y);
      for(let i=1;i<4;i++)ctx.lineTo(corners[i][0],corners[i][1]);
      ctx.closePath();ctx.fill();
      ctx.lineWidth=1.02+.23*depth;
      ctx.strokeStyle='rgba(241,244,234,'+(.74+.16*depth)+')';
      ctx.stroke();
      if(mark){
        ctx.fillStyle='#fbfbf0';ctx.beginPath();ctx.arc(x,y,2.15,0,tau);ctx.fill();
        ctx.fillStyle=ink;
      }
    }
  }

  function pair(ctx){
    paper(ctx,'#f6f2e7');
    ctx.translate(400,300);
    ctx.rotate(-.32);
    ctx.fillStyle=ctx.strokeStyle='#e4431a';
    for(const x of [-112,112]){
      for(let i=0;i<38;i++){
        const t=i/37;
        ctx.lineWidth=3.8-2.4*t;
        ctx.beginPath();ctx.arc(x,0,23+i*5.65,0,tau);ctx.stroke();
      }
    }
    for(const x of [-112,112]){
      ctx.beginPath();ctx.arc(x,0,17,0,tau);
      ctx.fillStyle='#f6f2e7';ctx.fill();
      ctx.beginPath();ctx.arc(x,0,12,0,tau);
      ctx.fillStyle='#e4431a';ctx.fill();
    }
  }

  function series(ctx,id){
    let seed=0;
    for(const c of id)seed=(Math.imul(31,seed)+c.charCodeAt(0))>>>0;
    const colors=[['#244d49','#e3f0bd'],['#deddd2','#35332c'],['#ece4dd','#9b3952'],
      ['#243f89','#e5e7f0'],['#ede2c6','#322714'],['#2e243b','#edc9b8'],['#ccd8de','#263649'],['#edb248','#342719']];
    const [bg,fg]=colors[seed%colors.length];
    paper(ctx,bg);
    ctx.translate(400,300);
    ctx.rotate(((seed>>>5)%13-6)*.063);
    ctx.strokeStyle=fg;ctx.lineWidth=1.32;
    const twist=1+((seed>>>10)%13)*.19, phase=tau*(seed>>>16)/65536;
    const style=(seed>>>8)%3;
    // Folded line field, nested polygons or an ellipse envelope.
    if(style===0){
      for(let i=-25;i<=25;i++){
        ctx.beginPath();
        for(let x=-310;x<=310;x+=3){
          const envelope=cos(x/310*Math.PI/2);
          const y=6*i+envelope*(80*sin(x/92+phase+i/28)+50*cos(x*twist/126-i/10));
          ctx.lineTo(x,y);
        }
        ctx.stroke();
      }
      return;
    }
    if(style===1){
      const sides=4+(seed>>>20)%5;
      for(let i=0;i<46;i++){
        const radius=241*Math.pow(.96,i);
        ctx.beginPath();
        for(let j=0;j<sides;j++){
          const a=tau*j/sides+phase+i*.06;
          ctx.lineTo(radius*cos(a)+54*sin(i*.03),radius*sin(a));
        }
        ctx.closePath();ctx.stroke();
      }
      return;
    }
    for(let i=0;i<67;i++){
      const t=i/66;
      ctx.beginPath();
      ctx.ellipse(305*(t-.5),64*sin(t*tau+phase),139,65+58*t,twist*Math.PI*t,0,tau);
      ctx.stroke();
    }
  }

  function draw(canvas){
    const id=canvas.dataset.cover,ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)return;
    const w=Math.min(1800,Math.max(640,Math.ceil(canvas.clientWidth*Math.max(devicePixelRatio,2)/4)*4));
    if(canvas.width===w)return;
    canvas.width=w;canvas.height=w*3/4;
    ctx.scale(w/800,w/800);
    if(id==='demo-sources'||id.startsWith('demo-sources-copy-'))lattice(ctx);
    else if(id===notesDB.proposalId)pair(ctx);
    else series(ctx,id);
  }
  const observer=new ResizeObserver(entries=>{for(const {target} of entries)draw(target)});
  return function display(container){
    observer.disconnect();
    for(const c of container.querySelectorAll('[data-cover]')){
      draw(c);observer.observe(c);
    }
  };
})();

