// Shared, photograph-registered reader: static pages and turning pages use the
// very same textured geometry. The supplied MP4 frame is never redrawn as CSS.
const BookArt = (() => {
  const WIDTH=960, HEIGHT=480, PAGE_W=405, PAGE_H=330, PIXELS=2;
  const LEFT={
    top:[[95,77],[128,72],[176,68],[226,64],[280,60],[335,59],[388,62],[433,69],[459,78],[481,90]],
    bottom:[[76,367],[123,367],[172,367],[223,366],[277,363],[332,362],[385,365],[429,370],[457,378],[481,387]]
  };
  const RIGHT={
    top:[[481,90],[500,78],[536,66],[579,60],[633,61],[692,64],[749,68],[802,72],[846,76],[866,78]],
    bottom:[[481,387],[508,376],[550,367],[593,363],[646,362],[708,363],[766,365],[817,367],[857,367],[879,366]]
  };
  const FONT='"Bible Serif","Noto Serif KR",Batang,Georgia,serif';
  const lerp=(a,b,t)=>a+(b-a)*t;
  function point(arr,u){
    const s=Math.max(0,Math.min(1,u))*(arr.length-1),i=Math.min(arr.length-2,Math.floor(s)),f=s-i;
    return {x:lerp(arr[i][0],arr[i+1][0],f),y:lerp(arr[i][1],arr[i+1][1],f)};
  }
  function coords(side,u){let g=side==='left'?LEFT:RIGHT;return {top:point(g.top,u),bottom:point(g.bottom,u)}}
  function loaded(im){return im&&im.complete&&im.naturalWidth>0}
  function cropPanorama(ctx,im,side){
    let w=PAGE_W*2,h=PAGE_H,scale=Math.max(w/im.naturalWidth,h/im.naturalHeight);
    let dw=im.naturalWidth*scale,dh=im.naturalHeight*scale;
    ctx.drawImage(im,(w-dw)/2-(side==='right'?PAGE_W:0),(h-dh)/2,dw,dh);
  }
  function wrap(ctx,text,max){
    let rows=[],row='';
    for (const word of text.trim().split(/\s+/)) {
      if(ctx.measureText(word).width>max){
        if(row){rows.push(row);row=''}
        for(const ch of word){if(row&&ctx.measureText(row+ch).width>max){rows.push(row);row=''}row+=ch}
      } else {
        let next=row?row+' '+word:word;
        if(row&&ctx.measureText(next).width>max){rows.push(row);row=word}else row=next;
      }
    }
    if(row)rows.push(row);return rows;
  }
  function texture(v,side,options){
    let c=document.createElement('canvas');c.width=PAGE_W*PIXELS;c.height=PAGE_H*PIXELS;
    let ctx=c.getContext('2d');ctx.scale(PIXELS,PIXELS);
    const {scene,art,ref,fontScale}=options;
    let original=side==='left'&&(scene==='stars'||scene==='dawn')?art('photo-original-'+scene):null;
    let im=art(scene);
    ctx.fillStyle='#352a20';ctx.fillRect(0,0,PAGE_W,PAGE_H);
    if(loaded(original)){ctx.drawImage(original,0,0,PAGE_W,PAGE_H);c.originalFrame=art("frame-"+scene)}
    else if(loaded(im))cropPanorama(ctx,im,side);
    // A very slight gutter shadow and photographic paper sheen make the
    // image follow the curvature of the actual bound leaves.
    if(!loaded(original)){
      let g=ctx.createLinearGradient(0,0,PAGE_W,0);
      if(side==='left'){g.addColorStop(0,'#00000008');g.addColorStop(.86,'#00000000');g.addColorStop(1,'#1a0d09a0')}
      else {g.addColorStop(0,'#1a100ca0');g.addColorStop(.11,'#00000012');g.addColorStop(1,'#00000004')}
      ctx.fillStyle=g;ctx.fillRect(0,0,PAGE_W,PAGE_H);
    }
    if(side==='right'){
      let light=scene==='dawn';
      let shade=ctx.createLinearGradient(0,0,0,PAGE_H);
      if(light){shade.addColorStop(0,'#f4ddbe29');shade.addColorStop(.46,'#f9e0c294');shade.addColorStop(.8,'#eacaa52b');shade.addColorStop(1,'#ead5b900')}
      else {shade.addColorStop(0,'#09091229');shade.addColorStop(.46,'#05070c68');shade.addColorStop(.83,'#06070b24');shade.addColorStop(1,'#03060709')}
      ctx.fillStyle=shade;ctx.fillRect(0,0,PAGE_W,PAGE_H);
      let n=v.text.length,fs=(n>180?16.5:n>130?19:n>90?22:n>54?25:29)*fontScale;
      let rfs=22,maxW=330,lines,step,block;
      // Scale only when the complete canonical text would otherwise overflow.
      // The mock-up showed excerpts; real text is never truncated here.
      for(let j=0;j<50;j++){ctx.font=fs+'px '+FONT;lines=wrap(ctx,v.text,maxW);step=fs*1.48;block=rfs+32+step*lines.length;if(block<=260||fs<=11)break;fs-=.6}
      const top=Math.max(25,(PAGE_H-block)/2-6),center=PAGE_W*.52;
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor=light?'#fbe5cfd9':'#08080bdf';ctx.shadowBlur=light?3:4;ctx.shadowOffsetY=1;
      ctx.fillStyle=light?'#2e1c14':'#fbe7c3';ctx.font=rfs+'px '+FONT;ctx.fillText(ref,center,top+rfs*.65);
      ctx.shadowBlur=0;ctx.shadowOffsetY=0;
      const ruleY=top+rfs+15;ctx.strokeStyle=light?'#73543e':'#e2c696';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(center-38,ruleY);ctx.lineTo(center+38,ruleY);ctx.stroke();
      ctx.fillStyle=light?'#73543e':'#f3d5a1';ctx.beginPath();ctx.arc(center,ruleY,1.3,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=light?'#2a190f':'#fae8ce';ctx.font=fs+'px '+FONT;ctx.shadowColor=light?'#f8e2cadb':'#070606da';ctx.shadowBlur=light?3:4;ctx.shadowOffsetY=1;ctx.shadowOffsetX=0;
      lines.forEach((line,i)=>ctx.fillText(line,center,ruleY+16+step*(i+.5)));
    }
    return c;
  }
  function strip(ctx,texture,u0,u1,a,b,reverse=false,shade=0){
    // Affine patches approximate the continuously curved photographic surface.
    // Small overlap prevents hairline cracks between adjacent strips.
    const ss=texture.width,sh=texture.height;
    let sx=(reverse?1-u1:u0)*ss,sw=(u1-u0)*ss;
    let w=Math.max(.1,Math.abs(b.top.x-a.top.x)),direction=b.top.x>=a.top.x?1:-1;
    ctx.save();
    ctx.transform((b.top.x-a.top.x)/sw,(b.top.y-a.top.y)/sw,(a.bottom.x-a.top.x)/sh,(a.bottom.y-a.top.y)/sh,a.top.x,a.top.y);
    if(reverse){ctx.translate(sw,0);ctx.scale(-1,1)}
    let topW=Math.abs(b.top.x-a.top.x),bottomW=Math.abs(b.bottom.x-a.bottom.x);let extra=Math.min(sw*.75,Math.max(.85,((bottomW-topW)/Math.max(.7,topW))*sw+.75));
    ctx.drawImage(texture,Math.max(0,sx-extra*.5),0,Math.min(ss-sx+extra*.5,sw+extra),sh,-extra*.5,0,sw+extra,sh);
    if(shade>0){ctx.fillStyle='rgba(52,28,12,'+shade+')';ctx.fillRect(0,0,sw,sh)}
    ctx.restore();
  }
  function paintPage(ctx,tex,side){
    // A single exact page silhouette clips every patch, including the outside
    // sloping edges. This preserves the original gold edge and does not
    // cover any of the photographed cover or binding.
    const g=side==='left'?LEFT:RIGHT;
    ctx.save();ctx.beginPath();
    g.top.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    [...g.bottom].reverse().forEach(([x,y])=>ctx.lineTo(x,y));ctx.closePath();ctx.clip();
    if(loaded(tex.originalFrame)){
      // The original left-hand photograph is rendered pixel-for-pixel; the
      // flattened twin is used only while that sheet actually moves.
      ctx.drawImage(tex.originalFrame,0,0,WIDTH,HEIGHT);
    }else{
      // A single continuous image avoids visible raster strip seams and
      // keeps Korean scripture level and sharp while the book is at rest.
      let x=side==='left'?76:481,w=side==='left'?405:398;
      ctx.drawImage(tex,x,58,w,330);
    }
    ctx.restore();
  }
  function clear(canvas){
    let ctx=canvas.getContext('2d');
    ctx.setTransform(PIXELS,0,0,PIXELS,0,0);ctx.clearRect(0,0,WIDTH,HEIGHT);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';return ctx;
  }
  function staticSpread(canvas,left,right){
    let ctx=clear(canvas);
    paintPage(ctx,left,'left');paintPage(ctx,right,'right');
  }
  function turningSpread(canvas,firstLeft,firstRight,secondLeft,secondRight,q){
    let ctx=clear(canvas);
    paintPage(ctx,firstLeft,'left');paintPage(ctx,secondRight,'right');
    if(q<.002){paintPage(ctx,firstRight,'right');return}
    if(q>.998){paintPage(ctx,secondLeft,'left');return}
    const count=116,curve=Math.sin(Math.PI*q)*.88,points=[{x:481,z:0}],angles=[];
    for(let i=0;i<count;i++){
      let u=(i+.5)/count,a=Math.PI*q+curve*(u-.48);
      a=Math.max(0,Math.min(Math.PI,a));angles.push(a);
      let p=points[i];points.push({x:p.x+Math.cos(a)*397/count,z:p.z+Math.sin(a)*397/count});
    }
    let mid=(481+points[count].x)/2,shadow=ctx.createRadialGradient(mid,238,0,mid,238,195);
    shadow.addColorStop(0,'rgba(8,3,0,'+(.30*Math.sin(Math.PI*q))+')');shadow.addColorStop(1,'#00000000');
    ctx.save();ctx.beginPath();ctx.rect(78,89,800,275);ctx.clip();ctx.fillStyle=shadow;ctx.fillRect(70,58,820,320);ctx.restore();
    function moving(u,p){
      let r=coords('right',u),l=coords('left',1-u),z=p.z;
      // At either end the lifted page meets the exact photographed paper geometry.
      let correction=lerp(r.top.x-(481+397*u),l.top.x-(481-397*u),q);
      let x=p.x+correction;
      return {top:{x,y:lerp(r.top.y,l.top.y,q)-z*.172},
       bottom:{x:x+lerp(r.bottom.x-r.top.x,l.bottom.x-l.top.x,q),y:lerp(r.bottom.y,l.bottom.y,q)+z*.038}};
    }
    let ranking=Array.from({length:count},(_,i)=>i).sort((i,j)=>(points[i].z+points[i+1].z)-(points[j].z+points[j+1].z));
    for(let i of ranking){
      let u=i/count,v=(i+1)/count,a=moving(u,points[i]),b=moving(v,points[i+1]);
      if(Math.abs(b.top.x-a.top.x)<.04)continue;
      let front=Math.cos(angles[i])>=0,edgeShade=.08*Math.sin(Math.PI*q)+.17*(1-Math.abs(Math.cos(angles[i])));
      strip(ctx,front?firstRight:secondLeft,u,v,a,b,!front,edgeShade);
      if(i===count-1){
        ctx.beginPath();ctx.moveTo(b.top.x,b.top.y);ctx.lineTo(b.bottom.x,b.bottom.y);ctx.strokeStyle='#d8ba8c';ctx.lineWidth=1.8;ctx.stroke();
        ctx.beginPath();ctx.moveTo(b.top.x-1,b.top.y);ctx.lineTo(b.bottom.x-1,b.bottom.y);ctx.strokeStyle='#f4d7a1';ctx.lineWidth=.7;ctx.stroke();
      }
    }
    // fine gold bevel on the lifted top edge
    ctx.beginPath();points.forEach((p,i)=>{let m=moving(i/count,p);i?ctx.lineTo(m.top.x,m.top.y):ctx.moveTo(m.top.x,m.top.y)});
    ctx.strokeStyle='rgba(236,204,154,.76)';ctx.lineWidth=1;ctx.stroke();
  }
  // Cover-opening animation.  The closed-book photo, the unprojected
  // leather face, and the same live reading page are all registered to the
  // 960×480 artwork.  No rectangular overlay or duplicate title is exposed.
  const CLOSED={tl:{x:220,y:37},tr:{x:727,y:37},bl:{x:150,y:308},br:{x:800,y:306}};
  function quadCoords(q,u){return {top:{x:lerp(q.tl.x,q.tr.x,u),y:lerp(q.tl.y,q.tr.y,u)},bottom:{x:lerp(q.bl.x,q.br.x,u),y:lerp(q.bl.y,q.br.y,u)}}}
  function quadPath(ctx,q){ctx.beginPath();ctx.moveTo(q.tl.x,q.tl.y);ctx.lineTo(q.tr.x,q.tr.y);ctx.lineTo(q.br.x,q.br.y);ctx.lineTo(q.bl.x,q.bl.y);ctx.closePath()}
  function quad(ctx,tex,q,reverse=false,shade=0){
    // The leather cover is wide at the bottom; drawing vertical strips
    // would leave gaps where its width expands. Horizontal perspective
    // bands are continuous across the full cover width, with no seams.
    ctx.save();quadPath(ctx,q);ctx.clip();
    const n=100,sw=tex.width,sh=tex.height;
    for(let i=0;i<n;i++){
      let u=i/n,v=(i+1)/n,sy=u*sh,dh=(v-u)*sh;
      let L={x:lerp(q.tl.x,q.bl.x,u),y:lerp(q.tl.y,q.bl.y,u)};
      let R={x:lerp(q.tr.x,q.br.x,u),y:lerp(q.tr.y,q.br.y,u)};
      let B={x:lerp(q.tl.x,q.bl.x,v),y:lerp(q.tl.y,q.bl.y,v)};
      ctx.save();
      ctx.transform((R.x-L.x)/sw,(R.y-L.y)/sw,(B.x-L.x)/dh,(B.y-L.y)/dh,L.x,L.y);
      if(reverse){ctx.translate(sw,0);ctx.scale(-1,1)}
      const pad=1.5;
      ctx.drawImage(tex,0,Math.max(0,sy-pad),sw,Math.min(sh-Math.max(0,sy-pad),dh+2*pad),0,-pad,sw,dh+2*pad);
      ctx.restore();
    }
    if(shade){ctx.fillStyle='rgba(42,24,12,'+shade+')';ctx.fillRect(0,0,WIDTH,HEIGHT)}
    ctx.restore();
  }
  function makeClosedBase(photo,paper){
    let c=document.createElement('canvas');c.width=WIDTH*PIXELS;c.height=HEIGHT*PIXELS;
    let ctx=clear(c);ctx.drawImage(photo,0,0,WIDTH,HEIGHT);
    ctx.save();quadPath(ctx,CLOSED);ctx.clip();
    ctx.fillStyle='#d5ba89';ctx.fillRect(140,35,670,280);
    if(loaded(paper))quad(ctx,paper,CLOSED);
    let light=ctx.createLinearGradient(150,40,800,310);light.addColorStop(0,'#79513268');light.addColorStop(.48,'#fff5d65c');light.addColorStop(1,'#c69b4d22');
    ctx.fillStyle=light;ctx.fillRect(140,35,670,280);ctx.restore();
    return c;
  }
  function openingFrame(canvas,base,photo,front,back,q){
    let ctx=clear(canvas);
    if(q<=.002){ctx.drawImage(photo,0,0,WIDTH,HEIGHT);return}
    let t=Math.max(0,Math.min(1,(q-.12)/.68));t=t*t*(3-2*t);
    let reveal=Math.max(0,Math.min(1,(q-.14)/.48));reveal=reveal*reveal*(3-2*reveal);
    ctx.globalAlpha=1-reveal;ctx.drawImage(base,0,0,WIDTH,HEIGHT);ctx.globalAlpha=1;
    let a=Math.PI*q,c=Math.cos(a),z=Math.sin(a);
    let tl={x:lerp(CLOSED.tl.x,481,t),y:lerp(CLOSED.tl.y,90,t)};
    let bl={x:lerp(CLOSED.bl.x,481,t),y:lerp(CLOSED.bl.y,387,t)};
    let tr={x:tl.x+lerp(507,386,t)*c,y:tl.y-lerp(0,13,t)-z*68};
    let br={x:bl.x+lerp(650,405,t)*c,y:bl.y-lerp(2,20,t)+z*12};
    let panel={tl,tr,bl,br};
    let fade=q>.86?Math.max(0,(1-q)/.14):1;
    ctx.globalAlpha=fade;
    if(Math.abs(c)>.007){
      quad(ctx,c>=0?front:back,panel,c<0,.06*z+.16*(1-Math.abs(c)));
      ctx.save();quadPath(ctx,panel);ctx.strokeStyle='rgba(239,200,140,.8)';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();
    }else{ctx.beginPath();ctx.moveTo(tl.x,tl.y);ctx.lineTo(bl.x,bl.y);ctx.strokeStyle='#b38a51';ctx.lineWidth=3;ctx.stroke()}
    ctx.globalAlpha=1;
  }
  return {texture,staticSpread,turningSpread,makeClosedBase,openingFrame};
})();
