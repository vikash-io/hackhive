// World coordinates in metres. +Z is the front of the car, +Y is up.
(() => {
  const T = window.THREE;
  const canvas = document.querySelector('.projection canvas');
  if (!T || !canvas.getContext('webgl2',{antialias:true,alpha:true})) { document.documentElement.classList.add('no-gl'); return; }
  const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true});
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(31,1,.1,80);
  const PI = Math.PI, V = T.Vector3;
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const group = (parent,x=0,y=0,z=0) => {
    const g = new T.Group();
    parent.add(g); g.position.set(x,y,z);
    return g;
  };
  const rig = group(scene);
  const mesh = (parent,geo,mat,x=0,y=0,z=0) => {
    const obj = new T.Mesh(geo,mat);
    parent.add(obj); obj.position.set(x,y,z);
    return obj;
  };
  const shapes = new Map();
  function box(parent,mat,x,y,z,w,h,d,r=.012) {
    const key = [w,h,d,r].join();
    if (!shapes.has(key)) shapes.set(key,r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d));
    return mesh(parent,shapes.get(key),mat,x,y,z);
  }
  function wheelDisc(parent,mat,x,y,z,r,d) {
    const disc = mesh(parent,new T.CylinderGeometry(r,r,d,32),mat,x,y,z);
    disc.rotation.z = PI/2;
    return disc;
  }
  function ring(parent,mat,x,y,z,r,t) {
    const torus = mesh(parent,new T.TorusGeometry(r,t,10,56),mat,x,y,z);
    torus.rotation.y = PI/2;
    return torus;
  }
  function surface(parent,mat,rows) {
    const positions = [], indices = [], n = rows[0].length;
    rows.forEach((row,i)=>row.forEach((p,j)=>{
      positions.push(...p);
      if (i && j) {
        const k = i*n+j;
        indices.push(k-n-1,k-n,k,k-n-1,k,k-1);
      }
    }));
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    return mesh(parent,geo,mat);
  }

  // Strip lights reflected in paint, windows and machined metal.
  const studio = document.createElement('canvas');
  studio.width=1024; studio.height=512;
  const ctx=studio.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,0,512);
  [[0,'#b5c1d6'],[.28,'#626e81'],[.49,'#212735'],[.53,'#090b10'],[.9,'#434453']].forEach(([t,c])=>gradient.addColorStop(t,c));
  ctx.fillStyle=gradient;ctx.fillRect(0,0,1024,512);
  ctx.fillStyle='#fff';
  for(const b of [[0,68,1024,38],[48,154,278,17],[380,175,200,32],[700,138,240,28],[48,224,180,6],[522,219,240,8],[973,164,21,130]])ctx.fillRect(...b);
  // Broken skylight reflections give the dark glass a legible curvature.
  ctx.fillStyle='#06080e';
  for(let j=0;j<32;j++) ctx.fillRect(j*32,104,4,132);
  for(let j=0;j<13;j++) {
    ctx.fillStyle=j%3?'#c9dcf2':'#67748a';
    ctx.fillRect(512+j*24,200,18,14);
    ctx.fillRect(68+j*23,187,19,6);
  }
  const env = new T.CanvasTexture(studio);
  env.mapping=T.EquirectangularReflectionMapping;
  env.colorSpace=T.SRGBColorSpace;
  scene.environment=env;
  const metal = (color,metalness=.65,roughness=.26) => new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide,envMapIntensity:1.6});
  const paint=new T.MeshPhysicalMaterial({color:0xffbe08,metalness:.36,roughness:.27,
    clearcoat:1,clearcoatRoughness:.05,side:T.DoubleSide,envMapIntensity:1.9});
  const black=metal(0x06070b,.64,.31), glass=metal(0x02101c,.86,.095);
  const steel=metal(0x9da7b7,.81,.245), graphite=metal(0x303641), rubber=metal(0x101115,.04,.75);
  const red=metal(0xb30908,.3), white=new T.MeshBasicMaterial({color:0xe7fcff,side:T.DoubleSide});
  const led=new T.MeshBasicMaterial({color:0x50ddff}), dark=new T.MeshBasicMaterial({color:0x040609,side:T.DoubleSide});
  const ambient=new T.HemisphereLight(0xd8e3fc,0x333b48,.29);scene.add(ambient);
  function light(x,y,z,c,intensity) {
    const l=new T.DirectionalLight(c,intensity); l.position.set(x,y,z);scene.add(l);return l;
  }
  const key=light(4,6,4,0xfff3dc,2.16);
  light(3,2,-5,0x9acbff,1.44);
  light(-3,3,-5,0xaedcff,2.25);
  const sweep=light(-2,3,6,0xfff6dc,.62);

  // Cross sections define the hood, belt line and wheel arches.
  const nose=group(rig), roof=group(rig), hood=group(nose);
  const sides = [-1,1].map(s=>{
    const door=group(rig), rear=group(rig), wheel=group(rig), rearWheel=group(rig), fascia=group(nose);
    const profile=[
      [-2.28,.88,.87],[-2.14,.978,.938],[-1.75,1,.965],[-1.35,.99,.95],
      [-1,.961,.929],[0,.944,.88],[.91,.978,.866],[1.45,1.015,.827],
      [1.96,.968,.777],[2.18,.936,.753],[2.28,.877,.731]
    ];
    function section(z){
      const i=Math.max(1,profile.findIndex(pt=>pt[0]>=z-.0001));
      const a=profile[i-1],b=profile[i],t=(z-a[0])/(b[0]-a[0]);
      const w=a[1]+(b[1]-a[1])*t,h=a[2]+(b[2]-a[2])*t;
      const dist=Math.abs(Math.abs(z)-1.476);
      const base=dist<.457 ? .399+Math.sqrt(.457**2-dist**2) : .145;
      const shoulder=Math.max(base+.052,h+.059);
      return [[0,h+.045,z],[.38,h+.042,z],[.445,h+.015,z],[w*.72,h,z],
        [w*.82,shoulder-.022,z],[w*.916,shoulder,z],[w*.965,shoulder-.014,z],
        [w,Math.max(base,shoulder-.071),z],[w+.001,Math.max(base,shoulder-.112),z],
        [w-.009,Math.max(base,shoulder-.139),z],[w-.025,Math.max(base,shoulder-.153),z],
        [w-.044,Math.max(base,.42),z],[w-.044,Math.max(base,.34),z],
        [w-.013,Math.max(base,.228),z],[w-.015,base,z],[w-.073,base,z]].map(([x,y,z])=>[s*x,y,z]);
    }
    for(const [panel,from,to] of [[rear,-2.28,-1],[door,-1,1],[nose,1,2.28]]){
      const coords=[from,to,...profile.map(p=>p[0]).filter(z=>z>from&&z<to)];
      if(panel!==door) {
        const center=panel===rear?-1.476:1.476;
        for(let j=0;j<=32;j++)coords.push(center+.4569*Math.cos(PI*j/32));
        coords.push(center-.4571,center+.4571);
      }
      const rows=coords.sort((a,b)=>a-b).map(section);
      if(panel===door) {
        // The chassis deck stays behind the torso as the side panels swing up.
        surface(roof,paint,rows.map(row=>row.slice(0,4)));
        surface(panel,paint,rows.map(row=>row.slice(3)));
      } else if(panel===nose) {
        surface(hood,paint,rows.map(row=>row.slice(0,3)));
        surface(panel,paint,rows.map(row=>row.slice(2)));
      } else surface(panel,paint,rows);
      surface(panel===door ? roof : panel===nose ? hood : panel,black,rows.map(row=>[.035,.33].map(x=>[s*x,row[0][1]+.002-x*.007,row[0][2]])));
    }
    // Side silhouette, smoked greenhouse, mirrors and sill.
    const pane = [[-.96,.964,.875],[-.58,1.278,.713],[-.41,1.32,.701],[.015,1.32,.704],[.18,1.286,.717],[.855,.91,.87]];
    const windowRows=pane.map(([z,y,x])=>[[s*.877,.944-.03*z,z],[s*(x*.45+.494),y*.45+.519-.016*z,z],[s*x,y,z]]);
    surface(door,black,pane.map(([z])=>[[s*.889,.922-.03*z,z],[s*.877,.945-.03*z,z]]));
    surface(door,glass,windowRows);
    surface(door,paint,pane.map(([z,y,x])=>[[s*x,y,z],[s*(x-.04),y+.035,z]]));
    surface(door,black,[[-.36,-.28],[-.27,-.19]].map(([z,u])=>[[s*.883,.94,z],[s*.712,1.328,u]]));
    for(const z of [-.72,.819]){
      surface(door,black,[[.179,.94],[.304,.919],[.461,.92],[.735,.943],[.775,.958],[.871,.955]].map(([y,x])=>{
        const edge=z+.085*(y-.43);
        return [[s*x,y,edge],[s*x,y,edge+.009]];
      }));
    }
    surface(door,black,[-1,-.74,.42,.97].map(z=>[[s*.96,.212,z],[s*.957,z<-.6?.333:.246,z]]));
    box(door,black,s*.8,.31,0,.12,.39,1.97);
    box(door,paint,s*.929,.186,0,.12,.095,2.02,.025);
    box(door,black,s*.943,.121,0,.14,.043,2.06);
    box(door,graphite,s*.943,.765,-.5,.032,.034,.215);
    box(door,black,s*.933,.969,.625,.207,.042,.075).rotation.z=s*.25;
    box(door,paint,s*1.043,1.01,.613,.195,.106,.155,.045);
    box(door,glass,s*1.045,1.01,.531,.158,.076,.01);
    for(let k=0;k<3;k++)box(door,black,s*.934,.475,-.765-k*.069,.018,.15,.025).rotation.x=.3;

    box(rear,paint,s*.441,.531,-2.171,.89,.697,.204,.06);
    box(rear,black,s*.43,.617,-2.25,.85,.218,.06);
    for(let k=0;k<2;k++)box(rear,red,s*(.44+k*.234),.633,-2.285,.202,.108,.04,.026);
    box(rear,black,s*.428,.22,-2.236,.85,.14,.15);
    box(rear,black,s*.455,1.008,-2.147,.908,.044,.194).rotation.x=.12;

    // Five split spokes, drilled hub, rotor, caliper and tyre sidewall.
    for (const [parent,z] of [[wheel,1.476],[rearWheel,-1.476]]){
      const hub=group(parent,s*.862,.402,z);
      wheelDisc(hub,rubber,0,0,0,.402,.253);
      ring(hub,rubber,s*.104,0,0,.357,.05);
      wheelDisc(hub,black,s*.14,0,0,.322,.035);
      wheelDisc(hub,steel,s*.16,0,0,.255,.012);
      for(const r of [.172,.218,.248,.333,.373])ring(hub,black,s*(r>.3?.15:.166),0,0,r,.004);
      const holes=new T.InstancedMesh(new T.CylinderGeometry(.008,.008,.006,6),dark,48);
      for(let k=0;k<48;k++){
        const angle=k*PI/24,r=k%2?.231:.205;
        holes.setMatrixAt(k,new T.Matrix4().makeRotationZ(PI/2).setPosition(s*.168,Math.sin(angle)*r,Math.cos(angle)*r));
      }
      hub.add(holes);
      ring(hub,paint,s*.171,0,0,.309,.013);
      ring(hub,black,s*.168,0,0,.285,.017);
      box(hub,red,s*.17,0,-.213,.04,.199,.064);
      for(let j=0;j<5;j++){
        const spoke=group(hub);spoke.rotation.x=j*PI*.4;
        for(const k of [-1,1]){
          box(spoke,graphite,s*.188,.175,k*.033,.046,.252,.031,.007).rotation.x=k*.21;
        }
        wheelDisc(spoke,steel,s*.214,.044,0,.008,.012);
      }
      wheelDisc(hub,graphite,s*.196,0,0,.073,.022);
      wheelDisc(hub,paint,s*.21,0,0,.024,.018);
    }
    return {s,door,rear,wheel,rearWheel,fascia};
  });

  const cabin=[[-1.64,.97,.833],[-.75,1.30,.708],[-.55,1.348,.678],[-.35,1.373,.668],[.012,1.365,.67],[.172,1.325,.692],[.899,.891,.859]];
  for(let i=1;i<cabin.length;i++){
    const panes=cabin.slice(i-1,i+1);
    const windshield=i===1||i===6;
    const chords=Array.from({length:windshield?10:2},(_,i)=>i/(windshield?9:1));
    surface(roof,windshield?glass:paint,chords.map(t=>{
      const [z,y,w]=panes[0].map((v,j)=>v+(panes[1][j]-v)*t);
      return Array.from({length:17},(_,k)=>{
        const u=(k-8)/8, crown=(1-u*u);
        return [w*u,y+.036*crown+.017*Math.sin(PI*t)*crown,z+(i===6?.065:0)*crown*Math.sin(PI*t)];
      });
    }));
    for(const s of [-1,1]){
      surface(roof,paint,panes.map(([z,y,w])=>[[s*w,y,z],[s*(w+.04),y-.037,z]]));
      if (!windshield) surface(roof,black,panes.map(([z,y,w])=>[.035,.33].map(x=>[s*x,y+.04-x*.043,z])));
    }
  }
  box(roof,black,0,.97,-.12,1.33,.12,1.45);
  box(roof,black,0,.64,0,1.44,.42,1.93,.09);
  // Seats, roll hoops, steering column and longitudinal transmission tunnel.
  box(roof,graphite,0,.288,0,.26,.198,2.09,.054);
  for(const s of [-1,1]){
    const bucket=group(roof,s*.383,.457,-.14);
    box(bucket,graphite,0,0,0,.459,.121,.552,.056);
    box(bucket,graphite,0,.254,-.219,.408,.604,.101,.045).rotation.x=-.22;
    box(bucket,graphite,0,.546,-.288,.225,.201,.113,.04).rotation.x=-.22;
    for(const k of [-1,1]){
      box(bucket,steel,k*.171,.275,-.163,.028,.478,.036).rotation.x=-.22;
      box(bucket,steel,k*.242,-.114,0,.036,.045,.648);
    }
    const cage=new T.CatmullRomCurve3([
      new V(s*.699,.237,-.92),new V(s*.658,1.124,-.449),
      new V(s*.581,1.242,-.423),new V(s*.087,1.246,-.423),
      new V(s*.037,1.18,-.444),new V(s*.58,.21,-.81)]);
    mesh(roof,new T.TubeGeometry(cage,30,.023,8,false),steel);
    box(roof,steel,0,.234,s*.935,1.42,.056,.089);
  }
  const steering = mesh(roof,new T.TorusGeometry(.162,.019,8,36),graphite,-.38,.762,.41);
  steering.rotation.x=-.48;
  box(roof,steel,-.38,.762,.41,.294,.033,.022);
  box(roof,graphite,-.38,.707,.515,.081,.081,.314).rotation.x=.48;

  for(const s of [-1,1]){
    // Windshield surround and recessed wing vents.
    surface(roof,black,[[.17,1.323,.684],[.89,.898,.85]].map(([z,y,w])=>[[s*w,y+.004,z],[s*(w+.018),y-.009,z]]));
    box(roof,black,s*.533,.428,.114,.185,.035,1.42);
    for(let i=0;i<6;i++)box(roof,steel,s*.533,.399,-.43+i*.18,.173,.025,.043);
  }

  // The bumper sweeps back from the nose into the front arches.
  const lamps=[];
  function flare(parent,x,y,z,w,h,color,opacity) {
    const mapCanvas=document.createElement('canvas');
    mapCanvas.width=mapCanvas.height=96;
    const brush=mapCanvas.getContext('2d');
    const glow=brush.createRadialGradient(48,48,0,48,48,48);
    for(const [at,value] of [[0,1],[.1,.7],[.24,.22],[.55,.055],[1,0]])
      glow.addColorStop(at,'rgba(255,255,255,'+value+')');
    brush.fillStyle=glow;brush.fillRect(0,0,96,96);
    const sprite=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(mapCanvas),
      color, blending:T.AdditiveBlending, transparent:true, depthWrite:false,opacity}));
    sprite.scale.set(w,h,1);sprite.position.set(x,y,z);parent.add(sprite);
    return sprite;
  }
  const carbon=metal(0x101216,.51,.37);
  const grille=metal(0x222932,.65,.38);
  function frontZ(x){return 2.372-.117*x*x-.056*Math.pow(x,8);}
  for(const {s,fascia} of sides){
    // Each strip runs from the centre seam outwards.
    function band(mat,left,right,depth=0){
      const rows=[];
      for(let i=0;i<=16;i++){
        const t=i/16;
        rows.push(left.map(([x,y,d=0],j)=>{
          const [u,v,e=0]=right[j],a=x+t*(u-x);
          return [s*a,y+(v-y)*t,frontZ(a)+d+t*(e-d)+depth];
        }));
      }
      return surface(fascia,mat,rows);
    }
    band(paint,[[0,.785,-.136],[0,.74,0],[0,.69,.009],[0,.178,-.025]],
               [[.875,.758,-.1],[.886,.731,-.012],[.90,.706,0],[.9,.164,-.044]]);
    band(black,[[0,.712,.016],[0,.566,.017]],[[.884,.715,.016],[.855,.598,.016]]);
    band(paint,[[0,.568,.024],[0,.529,.052],[0,.481,.033]],[[.858,.6,.021],[.89,.56,.026],[.903,.506,.004]]);
    band(dark,[[0,.478,.041],[0,.194,.029]],[[.504,.478,.041],[.647,.192,.029]]);
    band(carbon,[[0,.195,.024],[0,.162,.066],[0,.116,.058],[0,.112,-.29]],
                [[.915,.181,.002],[.963,.133,.046],[.972,.103,.036],[.967,.103,-.327]]);
    band(grille,[[0,.164,.069],[0,.156,.069]],[[.96,.135,.05],[.96,.127,.05]]);
    band(paint,[[.509,.48,.044],[.648,.192,.046]],[[.608,.49,.042],[.705,.185,.048]]);
    band(dark,[[.608,.489,.041],[.705,.188,.041]],[[.856,.512,.039],[.868,.18,.037]]);
    band(paint,[[.855,.51,.042],[.865,.18,.042]],[[.903,.507,.004],[.944,.159,-.016]]);
    for(let j=0;j<6;j++){
      const y=.225+j*.042;
      band(grille,[[0,y,.047],[0,y+.012,.049]],[[.609-j*.02,y,.047],[.609-j*.02,y+.012,.049]]);
      band(carbon,[[.7-j*.012,y,.046],[.7-j*.012,y+.016,.054]],[[.85,y+.018,.046],[.85,y+.035,.054]]);
    }
    for(let j=0;j<12;j++){
      const x=.017+j*.035;
      box(fascia,graphite,s*x,.635,frontZ(x)+.024,.008,.119,.009,0);
    }
    band(glass,[[.428,.707,.033],[.478,.58,.035]],[[.888,.715,.03],[.863,.604,.034]]);
    band(white,[[.437,.648,.046],[.456,.626,.046]],[[.872,.711,.044],[.872,.696,.044]]);
    band(white,[[.456,.626,.046],[.484,.599,.046]],[[.592,.648,.046],[.519,.607,.046]]);
    for(let j=0;j<3;j++){
      const x=.627+j*.079;
      box(fascia,steel,s*x,.63+j*.008,frontZ(x)+.042,.068,.044,.02,.009).rotation.y=s*.2;
      box(fascia,white,s*x,.636+j*.008,frontZ(x)+.056,.052,.018,.011,.004).rotation.y=s*.2;
    }
    lamps.push(flare(fascia,s*.676,.65,2.404,1.34,.115,0x87ddff,.6));
    lamps.push(flare(fascia,s*.675,.65,2.41,.54,.45,0x65caff,.46));
    const scoop=group(hood,s*.223,.887,1.413);
    scoop.rotation.x=.081;
    box(scoop,carbon,0,0,0,.201,.019,.349,.009);
    for(let j=0;j<6;j++)box(scoop,graphite,0,.015,-.137+j*.052,.174,.014,.035,.005).rotation.x=.3;
    band(black,[[.82,.139,.067],[.82,.107,.066]],[[.966,.173,-.093],[.972,.101,-.093]]);
    // Continuous curved cheek between the outer lamp and the arch.
    surface(nose,paint,[
      [[s*.871,.755,2.224],[s*.895,.703,2.237],[s*.92,.53,2.235],[s*.941,.16,2.212]],
      [[s*.933,.767,2.182],[s*.954,.7,2.19],[s*.957,.53,2.19],[s*.956,.151,2.18]],
      [[s*.96,.776,2.055],[s*.969,.699,2.055],[s*.97,.53,2.055],[s*.951,.15,2.055]]
    ]);
  }
  box(nose,black,0,.636,2.407,.118,.074,.018).rotation.z=PI*.25;
  for(const s of [-1,1])box(nose,paint,s*.021,.632,2.424,.019,.074,.009).rotation.z=-.4;
  // Hinged panels move between vehicle and standing poses.
  const smooth = (v,a=0,b=1) => {
    const k=Math.min(1,Math.max(0,(v-a)/(b-a)));
    return k*k*(3-2*k);
  };
  const pivot=new V(), destination=new V();
  function pose(part,origin,target,t,rx=0,ry=0,rz=0) {
    part.rotation.set(rx*t,ry*t,rz*t);
    pivot.fromArray(origin);
    part.position.copy(pivot).lerp(destination.fromArray(target),t).sub(pivot.applyQuaternion(part.quaternion));
  }
  // The hood hinges around the cowl. Recessed braces face the camera while open.
  for(const s of [-1,1]){
    box(hood,black,s*.24,.77,1.583,.044,.029,1.015).rotation.x=.106;
    box(hood,graphite,s*.161,.795,1.36,.029,.022,.558).rotation.set(.106,s*.52,0);
  }
  // The torso rides on the pelvis. Legs solve independently against planted feet.
  const skeleton=group(rig), head=group(skeleton,0,2.15,.06);
  const joint=metal(0x252931,.73,.36), gold=metal(0xffc018,.55,.21);
  const sphere=new T.SphereGeometry(1,20,12);
  function oval(parent,m,x,y,z,w,h,d){
    const obj=mesh(parent,sphere,m,x,y,z);
    obj.scale.set(w,h,d);
    return obj;
  }
  function rod(parent,m,a,b,r,r2=r) {
    const dir=new V(...b).sub(new V(...a));
    const obj=mesh(parent,new T.CylinderGeometry(r2,r,dir.length(),12),m);
    obj.position.fromArray(a).addScaledVector(dir,.5);
    obj.quaternion.setFromUnitVectors(new V(0,1,0),dir.normalize());
    return obj;
  }
  // Bevelled shields with an off-centre ridge catch the studio strips.
  function plate(parent,m,x,y,z,w,h,d,angle=0,tip=0) {
    const pts=[[-.48,.22],[-.31,.48],[.14,.5],[.46,.32],[.49,.07],[.29,-.36],[tip,-.5],[-.27,-.374],[-.467,-.062]];
    const layers=[[0,-.44],[1,-.37],[1,.12],[.91,.31],[.78,.355],[.75,.311],[.71,.407],[.23,.535],[0,.568]];
    const shell=surface(parent,m,layers.map(([r,depth])=>
      [...pts,pts[0]].map(([a,b])=>[a*w*r,b*h*r+(1-r)*.075*h,depth*d])));
    shell.position.set(x,y,z);
    shell.rotation.z=angle;
    return shell;
  }
  function optic(parent,m,x,y,z,r,thickness){
    return mesh(parent,new T.TorusGeometry(r,thickness,8,28),m,x,y,z);
  }
  // Helmet, segmented crown, optical rings and respirator.
  oval(head,black,0,0,0,.303,.318,.28);
  oval(head,paint,0,.095,-.021,.32,.28,.295);
  oval(head,graphite,0,-.068,.171,.244,.226,.146);
  plate(head,paint,0,.213,.213,.316,.368,.185,0).rotation.x=-.44;
  plate(head,black,0,.203,.315,.086,.153,.018);
  plate(head,steel,0,-.069,.323,.095,.174,.05);
  plate(head,black,0,-.185,.289,.181,.213,.104);
  optic(head,steel,0,-.174,.351,.064,.014);
  optic(head,graphite,0,-.174,.36,.039,.013);
  for(let i=-2;i<=2;i++)box(head,steel,i*.017,-.174,.365,.006,.064,.007,0);
  for(const s of [-1,1]){
    wheelDisc(head,black,s*.298,.002,-.028,.137,.106);
    wheelDisc(head,paint,s*.351,.002,-.028,.11,.032);
    wheelDisc(head,steel,s*.37,.002,-.028,.062,.02);
    plate(head,paint,s*.214,.15,.182,.186,.36,.148,-s*.37,s*.08);
    plate(head,paint,s*.228,-.104,.228,.137,.27,.094,-s*.36);
    plate(head,steel,s*.12,-.136,.306,.088,.213,.056,-s*.61);
    plate(head,black,s*.135,.004,.293,.257,.174,.044,s*.28);
    optic(head,steel,s*.128,.0,.321,.061,.011);
    oval(head,led,s*.128,.0,.332,.052,.037,.023);
    optic(head,led,s*.128,0,.352,.032,.005).scale.y=.71;
    oval(head,glass,s*.128,0,.355,.017,.021,.009);
    flare(head,s*.128,0,.37,.264,.139,0x40ceff,.58);
    
    plate(head,paint,s*.265,.285,.01,.086,.227,.073,-s*.36);
  }
  // Spine and layered abdominal plates.
  rod(skeleton,joint,[0,0,0],[0,1.811,0],.228,.217);
  rod(skeleton,steel,[0,1.61,0],[0,1.931,0],.164,.137);
  oval(skeleton,black,0,1.34,-.086,.781,.386,.324);
  // A second pair of plates folds over the collar and continues the bonnet stripes.
  for(const s of [-1,1]){
    const collar=[[[0,1.706,.227],[.28,1.759,.161],[.544,1.777,.07],[.692,1.695,.096]],
      [[0,1.593,.416],[.286,1.627,.398],[.475,1.667,.35],[.662,1.657,.26]],
      [[0,1.445,.644],[.229,1.48,.607],[.426,1.507,.518],[.62,1.526,.446]]];
    surface(skeleton,paint,collar.map(row=>row.map(([x,y,z])=>[s*x,y,z])));
    surface(skeleton,black,collar.map(row=>[.112,.945].map(u=>[
      s*row[1][0]*u,row[0][1]*(1-u)+row[1][1]*u+.007,row[0][2]*(1-u)+row[1][2]*u+.007])));
    for(let i=0;i<3;i++)box(skeleton,graphite,s*.158,1.614+i*.042,.432-i*.081,.188,.022,.039).rotation.z=s*.151;
    plate(skeleton,carbon,s*.442,1.623,.394,.111,.154,.023,-s*.21);
    plate(skeleton,paint,s*.547,1.103,.393,.31,.197,.129,s*.47);
    plate(skeleton,graphite,s*.452,1.003,.379,.153,.204,.092,-s*.44);
  }
  plate(skeleton,paint,0,1.271,.737,.144,.098,.05);
  oval(skeleton,graphite,0,.031,0,.55,.295,.317);
  plate(skeleton,black,0,.064,.288,.48,.59,.25);
  plate(skeleton,steel,0,.041,.411,.252,.321,.078);
  plate(skeleton,paint,0,.012,.454,.159,.21,.04);
  for(let i=0;i<4;i++){
    const y=.36+i*.174;
    plate(skeleton,i%2?joint:graphite,0,y,.239,.62+i*.082,.302,.166);
    box(skeleton,steel,0,y+.025,.338,.233,.017,.018);
  }
  for(const side of sides) {
    const {s}=side;
    rod(skeleton,steel,[s*.25,.19,.217],[s*.58,1.12,.167],.052);
    rod(skeleton,black,[s*.335,.344,.217],[s*.576,1.01,.173],.088);
    for(let j=0;j<3;j++)
      plate(skeleton,j===1?graphite:paint,s*(.351+.068*j),.493+.175*j,.288,.19,.309,.12,-s*.49);
    plate(skeleton,paint,s*.394,.108,.154,.37,.312,.238,-s*.71);
    plate(skeleton,paint,s*.522,1.664,.175,.334,.272,.22,s*.56);
    plate(skeleton,graphite,s*.292,.974,.362,.389,.135,.089,s*.56);
    for(let j=0;j<3;j++)plate(skeleton,steel,s*(.286+.07*j),.85+.137*j,.358,.148,.092,.049,s*.64);
    // Shoulders, articulated biceps, gauntlets and finger segments.
    const arm=side.arm=group(skeleton,s*.94,1.433,0);
    oval(arm,joint,0,0,0,.321,.344,.324);
    for(const [r,z,m] of [[.183,.272,black],[.13,.299,steel],[.092,.322,graphite],[.048,.338,gold]])
      oval(arm,m,0,0,z,r,r,.035);
    plate(arm,paint,s*.257,.165,-.02,.295,.475,.342,s*.32);
    plate(arm,black,s*.117,.142,.03,.773,.457,.656,-s*.56);
    plate(arm,paint,s*.13,.232,.094,.786,.382,.598,-s*.53,s*.2);
    plate(arm,paint,s*.246,.021,.16,.449,.258,.37,-s*.57);
    rod(arm,graphite,[0,-.153,0],[0,-.809,0],.166,.131);
    for(const k of [-1,1])rod(arm,steel,[k*.12,-.194,.097],[k*.118,-.711,.105],.036);
    plate(arm,paint,s*.063,-.397,.139,.297,.421,.128,-s*.25);
    plate(arm,black,0,-.574,.143,.26,.225,.111,s*.28);
    const elbow=side.elbow=group(arm,0,-.78,0);
    wheelDisc(elbow,joint,0,0,0,.19,.421);
    wheelDisc(elbow,steel,s*.218,0,0,.123,.038);
    rod(elbow,black,[0,-.025,0],[0,-.774,0],.224,.144);
    plate(elbow,paint,s*.081,-.347,.132,.426,.806,.275,-s*.137,-s*.07);
    plate(elbow,paint,s*.191,-.296,-.066,.26,.704,.261,-s*.093);
    plate(elbow,graphite,s*.142,-.216,.266,.136,.407,.049,-s*.117);
    for(let j=0;j<3;j++)box(elbow,steel,s*.127,-.179-j*.061,.3,.09,.017,.023).rotation.z=s*.25;
    rod(elbow,steel,[-s*.147,-.144,.088],[-s*.114,-.712,.077],.037);
    const hand=group(elbow,0,-.871,.015);
    oval(hand,joint,0,0,0,.189,.186,.194);
    plate(hand,paint,s*.023,.04,.127,.273,.201,.119);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*.083;
      box(hand,graphite,x,-.121,.116,.073,.149,.107,.022);
      box(hand,black,x,-.196,.057,.077,.076,.162,.019);
      box(hand,steel,x,-.108,.168,.047,.029,.012);
    }
    oval(hand,black,-s*.155,-.062,.105,.078,.122,.077);
    // Upper leg and shin both point down in local space.
    const leg=side.leg=group(rig), shin=side.shin=group(rig);
    oval(leg,joint,0,0,0,.214,.21,.21);
    rod(leg,graphite,[0,-.06,0],[0,-1,0],.215,.149);
    for(const k of [-1,1])rod(leg,steel,[k*.165,-.166,.1],[k*.121,-.837,.08],.045);
    plate(leg,paint,s*.041,-.416,.149,.435,.633,.242,s*.14);
    plate(leg,black,-s*.101,-.483,.282,.102,.469,.043,s*.217);
    plate(leg,paint,s*.205,-.364,-.063,.199,.571,.317,s*.22);
    plate(leg,paint,-s*.115,-.662,.16,.189,.32,.128,s*.221);
    plate(leg,paint,s*.145,-.547,-.168,.245,.541,.133,s*.18);
    wheelDisc(shin,joint,0,0,0,.246,.527);
    wheelDisc(shin,steel,s*.273,0,0,.172,.041);
    wheelDisc(shin,black,s*.302,0,0,.116,.029);
    plate(shin,black,0,.004,.224,.468,.525,.19);
    plate(shin,paint,0,.061,.327,.303,.492,.086);
    rod(shin,graphite,[0,-.085,0],[0,-1,0],.248,.186);
    for(const k of [-1,1]){
      rod(shin,steel,[k*.147,-.214,.127],[k*.146,-.941,.108],.047);
      plate(shin,paint,k*.194,-.428,.097,.271,.818,.37,-k*.163);
    }
    plate(shin,paint,0,-.47,.221,.351,.728,.144);
    plate(shin,black,0,-.589,.295,.152,.51,.067);
    for(let j=0;j<4;j++)box(shin,steel,0,-.48-j*.066,.337,.094,.021,.028);
    plate(shin,paint,s*.291,-.219,.049,.187,.509,.25,-s*.251);
    plate(shin,black,s*.285,-.33,.132,.089,.227,.112,-s*.18);
    const foot=side.foot=group(rig);
    box(foot,rubber,0,.073,.116,.577,.143,.912,.061);
    oval(foot,graphite,0,.164,.103,.298,.201,.411);
    plate(foot,paint,0,.223,.29,.492,.638,.191).rotation.x=-1.147;
    for(const k of [-1,1]){
      plate(foot,paint,k*.182,.153,.29,.187,.477,.166,k*.25).rotation.x=-1.3;
      box(foot,black,k*.134,.11,.506,.198,.161,.164,.041);
      box(foot,steel,k*.134,.105,.593,.127,.036,.021);
    }
    plate(foot,paint,0,.183,.494,.374,.324,.151).rotation.x=-.74;
    for(let i=0;i<3;i++)box(foot,black,0,.343-i*.041,.113+i*.09,.311,.041,.049).rotation.x=.21;
  }
  // Segmented temple shields, hydraulic return lines and recessed fasteners.
  function conduit(parent,mat,points,radius){
    const spine=new T.CatmullRomCurve3(points.map(p=>new V(...p)));
    mesh(parent,new T.TubeGeometry(spine,12,radius,6,false),mat);
  }
  function stud(parent,x,y,z,r=.017){
    const cap=mesh(parent,new T.CylinderGeometry(r,r,.012,6),steel,x,y,z);
    cap.rotation.x=PI/2;
    box(parent,black,x,y,z+.007,r,.004,.002,0);
  }
  for(const {s,leg,arm,elbow,shin,foot} of sides){
    // Brow, headlight lens housing, cheek and jaw.
    plate(head,black,s*.138,.067,.345,.233,.073,.029,s*.23);
    plate(head,paint,s*.148,.114,.344,.251,.098,.034,s*.29);
    plate(head,steel,s*.188,-.061,.329,.136,.041,.026,s*.42);
    plate(head,graphite,s*.073,-.103,.329,.07,.197,.051,s*.39);
    plate(head,paint,s*.261,.047,.207,.095,.216,.084,s*.31);
    plate(head,black,s*.151,.255,.204,.042,.192,.049,-s*.32);
    plate(head,steel,s*.209,-.164,.27,.084,.21,.059,-s*.5);
    stud(head,s*.215,.125,.361,.012);
    for(let j=0;j<3;j++){
      rod(head,steel,[s*(.062+.022*j),-.234,.329-j*.006],[s*(.123+.02*j),-.149,.326-j*.006],.009);
      plate(head,graphite,s*.264,.157-j*.033,.25,.051,.019,.018,s*.31);
    }
    // Shoulder shell with staggered louvers above the rotator bearing.
    plate(arm,paint,s*.244,.175,.209,.434,.379,.274,-s*.69);
    plate(arm,carbon,s*.255,.195,.343,.191,.215,.075,-s*.6);
    for(let i=0;i<3;i++){
      box(arm,steel,s*(.224+.033*i),.227-.045*i,.39,.121,.011,.014,0).rotation.z=-s*.61;
      box(arm,joint,s*.082,-.344-i*.074,.216,.145,.022,.023).rotation.z=s*.34;
    }
    for(let k=0;k<8;k++){
      const a=PI*k/4;
      stud(arm,Math.cos(a)*.137,Math.sin(a)*.137,.339,.013);
    }
    conduit(arm,black,[[s*.17,0,-.09],[s*.227,-.255,.042],[s*.2,-.471,.029],[s*.041,-.78,.11]],.032);
    conduit(elbow,steel,[[-s*.131,-.128,.13],[-s*.126,-.371,.209],[-s*.109,-.613,.154]],.024);
    plate(elbow,black,-s*.067,-.384,.258,.069,.473,.028,s*.15);
    for(let j=0;j<3;j++)stud(elbow,s*.04,-.334-j*.096,.275,.012);
    plate(skeleton,black,s*.341,.752,.295,.089,.54,.086,-s*.48);
    for(const k of [-1,1]) {
      const x=s*(.186+.066*k);
      conduit(skeleton,k>0?steel:graphite,[[x,.153,.264],[x+s*.08,.464,.307],[x+s*.223,.934,.314]],.021);
      rod(shin,k>0?steel:graphite,[k*.141,-.24,.228],[k*.113,-.876,.242],.029);
    }
    for(let j=0;j<4;j++){
      box(skeleton,steel,s*(.258+j*.039),.461+j*.119,.364,.139,.033,.053).rotation.z=-s*.53;
      box(leg,graphite,s*.07,-.283-j*.073,.293,.153,.023,.039).rotation.z=s*.343;
    }
    plate(leg,paint,s*.164,-.38,.122,.298,.669,.208,s*.181);
    plate(leg,carbon,s*.221,-.483,.218,.064,.313,.044,s*.14);
    plate(leg,graphite,-s*.174,-.706,.057,.199,.299,.299,-s*.21);
    plate(shin,black,s*.21,-.379,.249,.171,.713,.09,-s*.22);
    plate(shin,paint,s*.242,-.337,.307,.111,.513,.054,-s*.26);
    plate(shin,graphite,0,-.057,.368,.143,.229,.041);
    for(let i=0;i<3;i++)stud(shin,s*.101,-.385-i*.126,.301,.015);
    for(const k of [-1,1]){
      box(foot,steel,k*.209,.153,.486,.042,.069,.121,.008).rotation.x=.37;
      plate(foot,black,k*.101,.23,.537,.035,.123,.014,k*.18);
    }
  }
  const down=new V(0,-1,0);
  function link(segment,a,b,size) {
    const axis=b.clone().sub(a);
    segment.position.copy(a);
    segment.scale.set(size,axis.length()*(.64+.36*size),size);
    segment.quaternion.setFromUnitVectors(down,axis.normalize());
  }
  function transform(p,time) {
    const open=smooth(p,.015,.29), rise=smooth(p,.174,.565);
    const stand=smooth(p,.546,.966);
    const settle=Math.sin(PI*smooth(p,.87,1));
    const hoodLift=open-smooth(p,.226,.439);
    const crouch=rise*(1-stand);
    const pelvis=.395+.397*rise+1.379*stand-.043*settle;
    const chest=.5+1.592*rise+1.47*stand-.043*settle;
    const breathe=.018*Math.sin(time*1.65)*stand;
    skeleton.visible=rise>.0001;
    skeleton.scale.setScalar(.32*smooth(p,.174,.29)+.68*rise);
    skeleton.position.set(0,pelvis,.302*crouch);
    skeleton.rotation.x=.164*crouch;
    head.position.set(0,2.065-.23*(1-rise)+breathe,.104);
    head.rotation.x=.016*crouch+.012*stand;
    head.scale.set(.897,.94,.94);
    head.rotation.y=(.149+.098*Math.sin(time*.86))*stand;
    // Hood first tips up, then locks down over the chest.
    pose(hood,[0,.901,1],[0,.901,1],hoodLift,-1.03);
    pose(nose,[0,.5,1.7],[0,chest,.108+.687*crouch],rise,.462);
    const scale=1-.204*rise;
    nose.scale.set(scale,1-.225*rise,1-.282*rise);
    nose.position.add(new V(0,.5,1.7).multiply(new V(0,1-nose.scale.y,1-nose.scale.z)).applyQuaternion(nose.quaternion));
    // Rotate each grille half upward like the V of the film's breastplate.
    for(const {s,fascia} of sides) {
      pose(fascia,[0,.558,2.28],[0,.565,2.28],rise,0,s*.154,s*.17);
    }
    pose(roof,[0,1.1,0],[0,chest-.371,-.52],rise,-PI/2);
    roof.scale.setScalar(1-.42*rise);
    roof.position.add(new V(0,1.1,0).multiplyScalar(1-roof.scale.y).applyQuaternion(roof.quaternion));
    const size=smooth(p,.226,.494), ankleSpan=.85+.442*crouch+.141*stand;
    for(const {s,door,wheel,rear,rearWheel,leg,shin,arm,elbow,foot} of sides){
      // Doors swing out on their A pillars, turn upwards, then fold behind the shoulders.
      const swing=open*(1-rise);
      const wingX=s*(.87+.56*swing-.175*rise);
      const wingY=.53+.13*swing+(chest+.024-.379*stand)*rise;
      const wingZ=-.54*rise+.53*swing;
      const rz=-s*(rise*.1+stand*.31);
      door.rotation.set(-rise*1.47,-s*(swing*1.12-rise*.421),rz,'ZXY');
      door.rotateZ(s*.92*rise);
      door.scale.set(1-.12*rise,1-.40*rise,1-.15*stand);
      door.position.set(wingX,wingY,wingZ).sub(new V(s*.87,.53,0).multiply(door.scale).applyQuaternion(door.quaternion));
      const roll=smooth(p,.194,.558);
      pose(wheel,[s*.862,.402,1.476],[s*.949,chest+.041,-.239+.432*crouch],roll,-PI*1.52,s*.185);
      wheel.position.x+=s*.283*Math.sin(PI*roll);
      const extend=Math.sin(PI*smooth(p,.205,.551));
      arm.rotation.z=s*(.421+1.348*extend+.59*crouch+.026*Math.sin(time*1.4));
      arm.rotation.x=-.089-.32*crouch+s*(.109+.155*stand);
      arm.rotation.y=-s*.273*stand;
      elbow.rotation.x=-.224-.63*crouch-(.28-.19*s)*stand;
      elbow.rotation.z=-s*(.52*crouch+.461*stand);
      const footZ=.063+crouch*.22+s*.234*stand;
      foot.position.set(s*ankleSpan,0,footZ);
      foot.rotation.y=s*(.216+.198*crouch);
      foot.scale.setScalar(size);
      // Two-link legs. Solve the knees out and forward as the hips rise.
      const hip=new V(s*.319,pelvis,.269*crouch);
      const ankle=new V(s*ankleSpan,.242,footZ);
      const axis=ankle.clone().sub(hip), length=axis.length();
      axis.normalize();
      const bend=new V(s*(1.22+1.3*stand),0,1);
      bend.addScaledVector(axis,-bend.dot(axis)).normalize();
      const knee=hip.clone().lerp(ankle,.46).addScaledVector(bend,Math.sqrt(Math.max(.01,.997-length*length*.25)));
      leg.visible=shin.visible=foot.visible=size>.001;
      link(leg,hip,knee,size);
      link(shin,knee,ankle,size);
      const fold=smooth(p,.191,.564);
      const lower=knee.clone().lerp(ankle,.47);
      const axle=lower.clone().add(new V(s*.276,0,-.157));
      const axleStart=new V(s*.862,.402,-1.476);
      rearWheel.rotation.x=fold*PI*1.45;
      rearWheel.scale.setScalar(1-.255*fold);
      rearWheel.position.copy(axleStart).lerp(axle,fold)
        .sub(axleStart.multiplyScalar(rearWheel.scale.x).applyQuaternion(rearWheel.quaternion));
      // Boot wings pack around the calf behind the rear wheels.
      const pivotRear=new V(s*.45,.542,-1.65);
      rear.scale.set(1-.46*fold,1-.53*fold,1-.39*fold);
      rear.rotation.set(-PI*.5*fold,s*.18*fold,0);
      rear.position.copy(pivotRear).lerp(lower.add(new V(0,0,-.253)),fold)
        .sub(pivotRear.multiply(rear.scale).applyQuaternion(rear.quaternion));
    }
  }
  // Mechanical core and split exhaust banks live inside the transforming hood.
  const titanium=metal(0x495568,.8,.26);
  const motor=group(nose,0,.48,1.52);
  const plasma=new T.MeshBasicMaterial({color:0x4ce6ff});
  box(motor,titanium,0,-.04,0,.55,.36,.84,.065);
  box(motor,graphite,0,.176,0,.314,.126,.72,.04);
  const pistons=[];
  for (const s of [-1,1]) {
    const bank=group(motor,s*.322,.041,0);
    bank.rotation.z=-s*.59;
    for(let i=0;i<4;i++){
      const z=i*.19-.284;
      const piston=group(bank,0,0,z);
      pistons.push(piston);
      mesh(piston,new T.CylinderGeometry(.08,.076,.286,14),steel);
      mesh(piston,new T.CylinderGeometry(.082,.082,.033,14),plasma,0,.093,0);
      const curve=new T.CatmullRomCurve3([
        new V(s*.34,.05,z),new V(s*.514,.061,z),new V(s*.53,-.133,z),
        new V(s*.418,-.22,z-.13),new V(s*.36,-.22,-.52)
      ]);
      mesh(motor,new T.TubeGeometry(curve,16,.032,7,false),titanium);
    }
    box(motor,plasma,s*.112,.242,0,.012,.008,.59);
    const axle=group(roof,s*.493,.387,0);
    box(axle,titanium,0,0,0,.105,.135,2.01);
    for(let i=-1;i<=1;i++)box(axle,plasma,0,.07,.08*i,.08,.012,.024);
    rod(skeleton,plasma,[s*.291,.207,.239],[s*.56,1.02,.143],.019);
  }
  // A fixed, fine-grained finish in hinge-local space keeps wear attached to
  // the panels through the entire sweep. R = cavities, G = roughness, B = chips.
  function makeFinish() {
    const tex=document.createElement('canvas');
    tex.width=tex.height=512;
    const pen=tex.getContext('2d');
    let seed=5901;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    pen.fillStyle='#dedee0';pen.fillRect(0,0,512,512);
    for(const r of [76,22,6]){
      for(let i=0;i<2200/r;i++){
        const x=rand()*512,y=rand()*512;
        const wash=pen.createRadialGradient(x,y,0,x,y,r);
        wash.addColorStop(0,rand()<.5?'#48423946':'#ffffff55');
        wash.addColorStop(1,'#88888800');
        pen.fillStyle=wash;pen.fillRect(x-r,y-r,2*r,2*r);
      }
    }
    const pixels=pen.getImageData(0,0,512,512);
    for(let i=0;i<pixels.data.length;i+=4){
      pixels.data[i]+= (rand()-.5)*40;
      pixels.data[i+1]=90+(255-pixels.data[i])*1.7+rand()*62;
      pixels.data[i+2]=rand()>.994?255:0;
    }
    pen.putImageData(pixels,0,0);
    for(let i=0;i<570;i++){
      const x=rand()*512,y=rand()*512,len=2+Math.pow(rand(),5)*53;
      const a=rand()*PI;
      pen.beginPath();pen.moveTo(x,y);
      pen.lineTo(x+len*Math.cos(a),y+len*Math.sin(a));
      pen.lineWidth=.3+rand()*.8;
      pen.strokeStyle=rand()<.7?'#2934819f':'#f0fffeb5';pen.stroke();
    }
    const map=new T.CanvasTexture(tex);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    return map;
  }
  const finish=makeFinish();
  const wearing={value:0};
  function coat(shader){
    shader.uniforms.finishMap={value:finish};shader.uniforms.wearing=wearing;
    shader.vertexShader='varying vec3 panelPosition;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npanelPosition = position;');
    shader.fragmentShader='varying vec3 panelPosition; uniform sampler2D finishMap; uniform float wearing;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec2 panelUV = panelPosition.xy + vec2(.76, -.85)*panelPosition.z;
        vec3 wear = texture2D(finishMap, panelUV * .86).rgb;
        wear = mix(vec3(.93,.47,0.), wear, mix(.12,1.,wearing));
        float chip = smoothstep(.06,.64,wear.b)*wearing;
        diffuseColor.rgb *= mix(.36,1.15,wear.r);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.13,.145,.16),chip*.76);
        roughnessFactor=clamp(roughnessFactor+(wear.g-.47)*.38 + .18*chip,.095,.77);
      `);
  }
  for(const material of [paint,gold,steel,graphite,joint,carbon,titanium])material.onBeforeCompile=coat;
  // The scan reveals a second set of line meshes attached to the original hinges.
  // Batch them per hinge so the technical view has only one extra draw per part.
  const aero=group(rig);
  /* ---------- aero kit: bodywork that only exists in car form and folds flat as he transforms ---------- */
  const gloss=new T.MeshPhysicalMaterial({color:0x0a0c10,metalness:.5,roughness:.2,clearcoat:1,clearcoatRoughness:.06,side:T.DoubleSide,envMapIntensity:1.5});
  const tail=new T.MeshBasicMaterial({color:0xff1a12,side:T.DoubleSide}), tailDim=metal(0x5a0606,.4,.25);
  {
    const kit=aero, rearZ=x=>-(2.405-.05*x*x-.035*Math.pow(x,8));
    const weld=(mat,rows)=>surface(kit,mat,rows);
    for(const s of [-1,1]){
      // Rear: crowned skin, light blade, bumper shelf and a finned diffuser.
      const skirt=(mat,rows)=>weld(mat,Array.from({length:17},(_,i)=>{const x=i/16;return rows.map(([y,d,w=.95])=>[s*x*w,y+(y>.8?-.04*x*x:0),rearZ(x)+d]);}));
      skirt(paint,[[.965,.2],[.945,.05],[.91,.0],[.79,.012]]);
      skirt(gloss,[[.79,.012],[.775,.05],[.585,.05],[.57,.0]]);
      skirt(paint,[[.57,.0],[.55,-.035],[.47,-.045],[.4,-.02],[.385,.0]]);
      skirt(gloss,[[.385,.0],[.37,.05],[.2,.12],[.13,.02],[.112,.03],[.11,.5]]);
      weld(paint,[[.965,.18],[.9,.0],[.56,-.0],[.4,.0],[.3,.02]].map(([y,d])=>[[s*.95,y-(y>.8?.04:0),rearZ(1)+d],[s*.985,y-.02,-2.12],[s*.99,y-.02,-1.98]]));
      const blade=(mat,y0,y1,from,to,d)=>weld(mat,Array.from({length:13},(_,i)=>{const x=from+(to-from)*i/12;return [[s*x*.95,y0,rearZ(x)+d],[s*x*.95,y1,rearZ(x)+d]];}));
      blade(tailDim,.612,.748,.40,.955,.044);
      blade(tail,.668,.69,0,.965,.036);
      blade(tail,.728,.744,.46,.965,.036);
      blade(tail,.616,.632,.46,.965,.036);
      for(let k=0;k<4;k++){const x=.46+k*.13;weld(tail,[[[s*x*.95,.63,rearZ(x)+.037],[s*(x+.016)*.95,.63,rearZ(x)+.037]],[[s*(x+.05)*.95,.73,rearZ(x)+.037],[s*(x+.066)*.95,.73,rearZ(x)+.037]]]);}
      for(const x of [.1,.27,.73])box(kit,carbon,s*x,.2,-2.31,.014,.17,.34,.004).rotation.x=-.12;
      // Flared arches and dark liners close the wheel openings.
      for(const z of [1.476,-1.476]){
        const arc=Array.from({length:37},(_,i)=>-.2+(PI+.4)*i/36);
        const lip=(mat,pts)=>weld(mat,arc.map(a=>{const e=Math.sin(PI*Math.min(1,Math.max(0,(a+.2)/(PI+.4))));return pts.map(([x,r])=>[s*(x>1?1+(x-1)*(.35+.65*Math.sqrt(e)):x),Math.max(.1,.402+Math.sin(a)*r),z+Math.cos(a)*r]);}));
        lip(paint,[[.95,.565],[1.02,.535],[1.075,.502],[1.088,.478],[1.08,.462]]);
        lip(gloss,[[1.08,.462],[1.07,.446],[1.0,.442]]);
        weld(dark,arc.map(a=>[[.99,.452],[.9,.44],[.56,.44]].map(([x,q])=>[s*x,Math.min(x>.95?2:.79,Math.max(.1,.402+Math.sin(a)*q)),z+Math.cos(a)*q])));
        weld(dark,arc.map(a=>[[s*.56,Math.min(.79,Math.max(.1,.402+Math.sin(a)*.44)),z+Math.cos(a)*.44],[s*.56,.402,z]]));
      }
      // Sill blade, side intake and the missing rear quarter glass.
      weld(gloss,[[-.98,.0],[-.9,.06],[.85,.06],[.98,.0]].map(([z,o])=>[[s*.95,.19,z],[s*(1.0+o),.135,z],[s*(1.0+o),.112,z],[s*.93,.10,z]]));
      weld(glass,[[[s*.848,.972,-1.6],[s*.876,.962,-.95]],[[s*.792,1.13,-1.22],[s*.80,1.11,-.78]],[[s*.712,1.302,-.76],[s*.72,1.286,-.58]]]);
      // Front splitter, canards and a brow over the lamps.
      weld(gloss,Array.from({length:13},(_,i)=>{const x=i/12;return [[s*x*1.0,.102,frontZ(x)-.1],[s*x*1.0,.092,frontZ(x)+.125-.05*x*x],[s*x*1.0,.076,frontZ(x)+.12-.05*x*x],[s*x*.99,.074,frontZ(x)-.2]];}));
      for(const y of [.27,.4])weld(gloss,[[[s*.93,y,2.26],[s*1.04,y+.035,2.16]],[[s*.955,y+.06,2.03],[s*1.06,y+.085,2.01]]]);
      // Race wing on swan necks.
      const post=mesh(kit,new T.ExtrudeGeometry(new T.Shape([[0,0],[.16,0],[.1,.2],[.02,.375],[-.1,.385],[-.05,.31],[-.0,.18]].map(p=>new T.Vector2(...p))),{depth:.022,bevelEnabled:false}),gloss,s*.56+.011,.95,-2.0);
      post.rotation.y=PI/2+PI;post.scale.z=-1;
      mesh(kit,new T.ExtrudeGeometry(new T.Shape([[-.2,-.13],[.2,-.1],[.21,.06],[.08,.1],[-.2,.075]].map(p=>new T.Vector2(...p))),{depth:.016,bevelEnabled:false}),paint,s*.985-.008,1.36,-2.12).rotation.y=-PI/2;
    }
    const foil=[[.17,-.005],[.1,.022],[-.02,.034],[-.14,.052],[-.17,.062],[-.14,.034],[-.02,.004],[.1,-.018]];
    weld(gloss,Array.from({length:15},(_,i)=>{const x=(i/7-1)*.98,d=.02*(1-x*x);return [...foil,foil[0]].map(([z,y])=>[x,1.352+y-d,-2.1+z]);}));
    weld(tail,[[-.5,0],[.5,0]].map(([x])=>[[x,1.408,-2.272],[x,1.396,-2.272]]));
    // Roof scoop and bonnet blades.
    weld(gloss,[[.1,-.01,.13],[.02,.045,.15],[-.2,.052,.14],[-.62,-.01,.06]].map(([z,y,w])=>[[-w-.03,1.395,z],[-w,1.4+y,z],[0,1.405+y*1.08,z],[w,1.4+y,z],[w+.03,1.395,z]]));
  }

  const cut=new T.Plane(new V(1,0,0),4);
  const reveal=new T.Plane(new V(-1,0,0),-4);
  renderer.localClippingEnabled=true;
  const shell=[paint,black,glass,dark,white,carbon,grille,rubber];
  shell.forEach(material=>material.clippingPlanes=[cut]);
  const lines=new T.LineBasicMaterial({color:0x38cfff,transparent:true,opacity:.48,
    depthWrite:false,clippingPlanes:[reveal],blending:T.AdditiveBlending});
  const outlines=[];
  const edgeCache=new Map();
  rig.updateMatrixWorld(true);
  const hinges=[roof,nose,hood,skeleton,head,...sides.flatMap(({s,...parts})=>Object.values(parts))];
  for(const hinge of hinges){
    const vertices=[];
    const inverse=hinge.matrixWorld.clone().invert();
    function collect(part){
      if(part!==hinge && hinges.includes(part))return;
      if(part.isMesh && shell.includes(part.material)){
        const geo=part.geometry;
        if(!edgeCache.has(geo))edgeCache.set(geo,new T.EdgesGeometry(geo,32));
        const edge=edgeCache.get(geo).attributes.position;
        const matrix=inverse.clone().multiply(part.matrixWorld);
        const point=new V();
        for(let i=0;i<edge.count;i++){
          point.fromBufferAttribute(edge,i).applyMatrix4(matrix);
          vertices.push(point.x,point.y,point.z);
        }
      }
      part.children.forEach(collect);
    }
    collect(hinge);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    const outline=new T.LineSegments(geometry,lines);
    hinge.add(outline); outlines.push(outline);
  }
  edgeCache.forEach(e=>e.dispose());
  edgeCache.clear();
  // Merge rigid details into a single indexed buffer per finish and hinge.
  // Keep the pistons, clipped outlines, lights and instanced rotors independent.
  const rigidParts=new Set([...hinges,...pistons,aero]);
  for(const hinge of rigidParts) {
    const inverse=hinge.matrixWorld.clone().invert();
    const groups=new Map();
    function visit(obj){
      if(obj!==hinge && rigidParts.has(obj))return;
      if(obj.isMesh && !obj.isInstancedMesh){
        if(!groups.has(obj.material))groups.set(obj.material,[]);
        groups.get(obj.material).push(obj);
      }
      obj.children.forEach(visit);
    }
    visit(hinge);
    for(const [material,objects] of groups){
      const count=objects.reduce((n,o)=>n+o.geometry.attributes.position.count,0);
      const positions=new Float32Array(count*3), normals=new Float32Array(count*3);
      const indices=[];
      const vec=new V();
      let offset=0;
      for(const obj of objects){
        const matrix=inverse.clone().multiply(obj.matrixWorld);
        const normalMatrix=new T.Matrix3().getNormalMatrix(matrix);
        const {position,normal}=obj.geometry.attributes;
        for(let j=0;j<position.count;j++){
          vec.fromBufferAttribute(position,j).applyMatrix4(matrix).toArray(positions,(offset+j)*3);
          vec.fromBufferAttribute(normal,j).applyNormalMatrix(normalMatrix).toArray(normals,(offset+j)*3);
        }
        const idx=obj.geometry.index;
        for(let j=0;j<(idx?idx.count:position.count);j++) indices.push(offset+(idx?idx.getX(j):j));
        offset+=position.count;
        obj.removeFromParent();
      }
      const merged=new T.BufferGeometry();
      merged.setIndex(indices);
      merged.setAttribute('position',new T.BufferAttribute(positions,3));
      merged.setAttribute('normal',new T.BufferAttribute(normals,3));
      mesh(hinge,merged,material);
    }
  }
  shapes.clear();
  const livery=document.createElement('canvas');livery.width=1024;livery.height=256;
  {
    const c=livery.getContext('2d'), R=21;
    for(let row=-1;row<9;row++)for(let col=-1;col<30;col++){
      const x=col*R*1.8+(row%2?R*.9:0),y=row*R*1.56+12,keep=1-x/900;
      const n=Math.abs(Math.sin(row*91.7+col*47.3)*9301)%1;
      if(n>keep*1.25)continue;
      c.fillStyle=n<.12?'#ffffff':'#0b0d12';c.beginPath();
      const q=R*Math.min(1,.45+keep*.6);
      for(let k=0;k<6;k++)c.lineTo(x+Math.sin(k*PI/3)*q,y+Math.cos(k*PI/3)*q);
      c.fill();
    }
  }
  const decals=group(rig), outer=z=>{const p=[[-1,.961],[0,.944],[.91,.978]];return z<0?p[1][1]+(p[0][1]-p[1][1])*-z:p[1][1]+(p[2][1]-p[1][1])*z/.91;};
  const wrapTex=new T.CanvasTexture(livery);wrapTex.colorSpace=T.SRGBColorSpace;wrapTex.anisotropy=8;
  const plateTex=(()=>{const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d');g.fillStyle='#f4f6f8';g.fillRect(0,0,256,128);g.strokeStyle='#0b0d12';g.lineWidth=8;g.strokeRect(6,6,244,116);g.fillStyle='#0b0d12';g.font='italic 800 78px Barlow,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('HIVE 27',128,68,214);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;})();
  mesh(decals,new T.PlaneGeometry(.4,.17),new T.MeshStandardMaterial({map:plateTex,roughness:.4}),0,.478,-2.464).rotation.y=PI;
  const wrap=new T.MeshPhysicalMaterial({map:wrapTex,transparent:true,metalness:.35,roughness:.3,clearcoat:1,clearcoatRoughness:.06,side:T.DoubleSide,envMapIntensity:1.5,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,depthWrite:false});
  for(const s of [-1,1]){
    const g=new T.PlaneGeometry(1,1,16,4),a=g.attributes.position;
    for(let i=0;i<a.count;i++){const u=a.getX(i)+.5,v=a.getY(i)+.5,z=-.97+u*1.75,y=.345+v*.39;a.setXYZ(i,s*(outer(z)-.034+.012*v),y,z);}
    g.computeVertexNormals();mesh(decals,g,wrap);
  }
  const neonTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),q=g.createRadialGradient(64,64,10,64,64,64);q.addColorStop(0,'rgba(255,190,40,.95)');q.addColorStop(.55,'rgba(255,160,10,.5)');q.addColorStop(1,'rgba(255,140,0,0)');g.fillStyle=q;g.fillRect(0,0,128,128);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;})();
  const neon=mesh(rig,new T.PlaneGeometry(3.3,5.9),new T.MeshBasicMaterial({map:neonTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:0}),0,.016,0);neon.rotation.x=-PI/2;
  const tails=[-1,1].map(k=>flare(rig,k*.66,.68,-2.42,1.5,.8,0xff2418,0));
  function bodywork(p,view){
    const fold=Math.min(1,p/.05);
    aero.visible=decals.visible=fold<1;
    aero.scale.set(1-.12*fold,1-.1*fold,1-.1*fold);
    wearing.value=smooth(p,.05,.5);
    const car=Math.max(0,1-p*20), behind=Math.max(0,-Math.cos(view));
    neon.material.opacity=S.night*.75*car;neon.visible=neon.material.opacity>.01;
    tails.forEach(l=>{l.material.opacity=car*behind*(.35+.5*S.night);l.visible=l.material.opacity>.01;});
  }

  let scan=0;
  const coreLight=new T.PointLight(0x29c6ff,0,3);
  motor.add(coreLight);coreLight.position.set(.09,.45,.48);
  const discLight=flare(motor,0,.25,0,1.7,1.35,0x15bdff,.42);
  function scanFrame(dt,t,p,view) {
    scan=S.scan;
    cut.constant=3.65-7.3*smooth(scan);
    reveal.constant=-cut.constant;
    outlines.forEach(o=>o.visible=scan>0);
    const power=smooth(scan,.26,.57);
    lamps.forEach(l=>l.material.opacity=S.lamp*(1-power)*(.48+.15*Math.sin(3*t))*Math.max(0,Math.cos(view)));
    discLight.material.opacity=power*(.38+.1*Math.sin(t*8));
    coreLight.intensity=power*1.1;
    pistons.forEach((part,i)=>part.position.y=.057*Math.sin(t*15+i*2.4));
    plasma.color.setRGB(.04,.69+.22*Math.cos(t*6),1);
  }

  // Ballistic trails are sampled by transformation progress, including on rewind.
  const count=186, sparks=new Float32Array(count*6);
  const trails=new T.BufferGeometry();
  trails.setAttribute('position',new T.BufferAttribute(sparks,3));
  const burst=new T.LineSegments(trails,new T.LineBasicMaterial({
    color:0xffb42d,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  burst.frustumCulled=false;
  scene.add(burst);
  const shock=mesh(scene,new T.RingGeometry(.982,1,100),new T.MeshBasicMaterial({
    color:0x7ce6ff,side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  shock.rotation.x=-PI/2;
  const random=i=>Math.abs(Math.sin(i*462.53)*29312.28)%1;
  function ignition(p){
    const phase=p<.63?(p-.16)*2.35:(p-.65)*3.15;
    shock.visible=burst.visible=!calm.matches && phase>0 && phase<1;
    if(!burst.visible)return;
    shock.scale.setScalar(.45+3.3*(1-(1-phase)**2));
    shock.material.opacity=.76*(1-phase)**3;
    burst.material.opacity=Math.sin(phase*PI)**.5;
    for(let i=0;i<count;i++){
      const a=i*2.4, speed=.65+random(i)*1.78;
      const age=Math.max(0,phase-random(i+4)*.32);
      for(let k=0;k<2;k++){
        const t=Math.max(0,age-k*.043);
        const h=(p<.63?.56:2.48)+t*(random(i+7)*3.8)-4.3*t*t;
        const offset=6*i+3*k;
        sparks[offset]=Math.sin(a)*(.74+speed*t);
        sparks[offset+1]=Math.max(.01,h);
        sparks[offset+2]=Math.cos(a)*(.63+speed*t);
      }
    }
    trails.attributes.position.needsUpdate=true;
  }

  // Ground plumes use the same scrub clock as the legs so reverse scroll rewinds them.
  const plumes=[];
  for(const s of [-1,1]){
    for(let i=0;i<9;i++){
      const puff=flare(scene,0,0,0,1,1,0xffd7a4,0);
      puff.material.rotation=i*2.42;
      plumes.push({puff,s,i});
    }
  }
  function landing(p){
    for(const {puff,s,i} of plumes){
      const a=(p-.81)*5.32-i*.019;
      puff.visible=!calm.matches && a>0 && a<1;
      if(!puff.visible)continue;
      puff.position.set(s*(.96+a*(.7+random(i)*.88)),.029+a*.32*random(i+2),random(i+24)-.62);
      puff.scale.set(1.51*a+.39,.22+.81*a,1);
      puff.material.opacity=.174*Math.sin(PI*a);
    }
  }

  // Soft floor shadows under the chassis and individual feet.
  const base=group(scene);
  const tex=document.createElement('canvas');tex.width=tex.height=256;
  const c=tex.getContext('2d'), shade=c.createRadialGradient(128,128,10,128,128,128);
  shade.addColorStop(0,'#000');shade.addColorStop(.63,'rgba(0,0,0,.92)');shade.addColorStop(1,'rgba(0,0,0,0)');
  c.fillStyle=shade;c.fillRect(0,0,256,256);
  const shadow=mesh(base,new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:new T.CanvasTexture(tex),transparent:true,depthWrite:false}));
  shadow.rotation.x=-PI/2;
  const contacts=sides.map(()=> {
    const patch=mesh(base,shadow.geometry,shadow.material);
    patch.rotation.x=-PI/2;
    patch.scale.set(1.2,1.8,1);
    return patch;
  });

  // Headlight throw for the night drive: a soft vertical fan in front of the car.
  const fan=document.createElement('canvas');fan.width=256;fan.height=128;
  const fc=fan.getContext('2d'), pix=fc.createImageData(256,128);
  for(let y=0;y<128;y++)for(let x=0;x<256;x++){
    const u=x/255,v=(y/127-.42)/(.07+.5*u),i=4*(y*256+x);
    pix.data.set([255,240,196,255*.78*Math.max(0,1-v*v)*(1-u)**1.5],i);
  }
  fc.putImageData(pix,0,0);
  const beam=mesh(rig,new T.PlaneGeometry(6.4,2.5),new T.MeshBasicMaterial({map:new T.CanvasTexture(fan),transparent:true,depthWrite:false,side:T.DoubleSide,opacity:0}),-.72,.5,5.35);
  beam.rotation.y=-PI/2;

  // Nitro: twin blue flames that idle low and roar when the car gains speed, with streaks and a glow on the road.
  const nos={uT:{value:0},uP:{value:0},uA:{value:0}};
  const nosPass=(frag,phase=0)=>new T.ShaderMaterial({uniforms:{...nos,uK:{value:phase}},transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform float uT,uP,uA,uK;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      ${frag}`});
  const flame=`void main(){
    float len=mix(.2,1.,uP)*(.86+.14*n(vec2(uT*17.,uK))), q=(1.-v.x)/len, y=(v.y-.5)*2.;
    y+=(n(vec2(q*4.+uT*13.,uK+3.))-.5)*.55*q*(.4+.6*uP);
    float w=mix(.2,.5,uP)*pow(max(0.,1.-q),.55)*(.55+.9*smoothstep(0.,.22,q))*(.8+.4*n(vec2(q*7.+uT*22.,y*3.+uK)));
    float body=smoothstep(1.,.45,abs(y)/max(w,.001))*step(q,1.), core=smoothstep(.72,.12,abs(y)/max(w,.001))*smoothstep(1.,.25,q);
    float rings=pow(.5+.5*cos(q*26.-.6),4.)*core*uP;
    vec3 c=mix(vec3(.08,.2,1.),vec3(.2,.72,1.),core)+vec3(.8,.6,.35)*core*core*smoothstep(.75,.1,q)+vec3(.7,.9,1.)*rings*.8;
    c=mix(c,vec3(.62,.25,1.),smoothstep(.45,1.,q)*.7);
    float a=body*(1.-smoothstep(.55,1.,q)*.8)*uA;gl_FragColor=vec4(c*a,a*.82);}`;
  const streak=`void main(){
    float row=floor(v.y*34.), r=h(vec2(row,uK)), x=fract(v.x*(.5+r*.6)+uT*(1.1+r*1.7)+r*9.);
    float line=smoothstep(.5,.1,abs(fract(v.y*34.)-.5))*step(.58,r)*smoothstep(1.,.72,x)*smoothstep(.2,.72,x);
    float a=line*smoothstep(0.,.25,v.x)*smoothstep(1.,.6,v.x)*uP*uP*uA*.6;gl_FragColor=vec4(mix(vec3(.45,.85,1.),vec3(1.),r)*a,a*.5);}`;
  const glow=`void main(){vec2 d=(v-.5)*2.;float a=pow(max(0.,1.-length(d)),1.6)*(.25+.75*uP)*(.85+.15*n(vec2(uT*20.,1.)))*uA;gl_FragColor=vec4(vec3(.15,.5,1.)*a,a*.35);}`;
  const nitro=group(rig), tongue=new T.PlaneGeometry(2.5,.95);
  for(const s of [-1,1]){
    const side=mesh(nitro,tongue,nosPass(flame,s*5.+9.),s*.5,.31,-3.5);side.rotation.y=-PI/2;
    const top=mesh(nitro,tongue,side.material,s*.5,.31,-3.5);top.rotation.set(-PI/2,0,-PI/2);
    const pipe=mesh(nitro,new T.CylinderGeometry(.085,.085,.2,20,1,true),steelPipe(),s*.5,.31,-2.31);pipe.rotation.x=PI/2;
  }
  const wind=mesh(nitro,new T.PlaneGeometry(11,1.2),nosPass(streak),1.25,.68,-2.4);wind.rotation.y=-PI/2;
  const puddle=mesh(nitro,new T.PlaneGeometry(2.6,4.2),nosPass(glow),0,.014,-3.1);puddle.rotation.x=-PI/2;
  nitro.traverse(o=>{o.castShadow=false;});
  function steelPipe(){return new T.MeshStandardMaterial({color:0x9aa3ad,metalness:1,roughness:.28,side:T.DoubleSide});}
  let boost=0,lastSpin=null;
  function burn(dt,t,p){
    const rate=dt&&lastSpin!==null?(S.spin-lastSpin)/dt:0;lastSpin=S.spin;
    const want=Math.max(0,Math.min(1,rate/13));
    boost+=(want-boost)*(1-Math.exp(-dt*(want>boost?11:1.5)));
    const on=S.nitro*Math.max(0,1-p*25);
    nitro.visible=on>.02;wind.visible=puddle.visible=!api.loop;
    nos.uT.value=t%600;nos.uP.value=boost;nos.uA.value=on;
    const kick=boost*on;
    rig.rotation.x=-.022*kick;                       // squat on the rear axle
    rig.position.y=kick*.006*Math.sin(t*71);          // engine shake
    return kick*.3;                                   // and surge ahead of the camera
  }

  /* ---------- director: the page sets a goal shot, the camera eases into it ----------
     p transformation, view/elev orbit, x y z look-at, h/w metres that must fit the frame,
     ox/oy subject offset in screen fractions, drive metres along the road, spin wheel angle, nitro arms the flames. */
  const S={p:0,view:.6,elev:.1,x:0,y:.7,z:0,h:4,w:7,ox:0,oy:0,scan:0,spin:0,night:0,beam:0,drive:0,grab:1,shadow:.6,lamp:1,nitro:0};
  const goal={...S};
  let yaw=0,pitch=0,drag=null,hover=0,active=false,raf=0,last=0,fresh=true,budget=2.3e6,slow=0;
  const axleX=new V(1,0,0), turn=new T.Quaternion(), pin=new V(), moved=new V();
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(budget/(w*h))));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    wake();
  }
  const shiny=new Map();
  scene.traverse(o=>{if(o.material&&o.material.envMapIntensity!==undefined)shiny.set(o.material,o.material.envMapIntensity);});
  function wake(){if(active && !raf)raf=requestAnimationFrame(frame);}
  function roll(wheel,s,z){
    pin.set(s*.862,.402,z);
    moved.copy(pin).applyQuaternion(turn);
    wheel.position.add(pin.sub(moved).applyQuaternion(wheel.quaternion));
    wheel.quaternion.multiply(turn);
  }
  function frame(ms){
    raf=0;
    if(!active)return;
    const t=calm.matches?0:ms*.001;
    const dt=last?Math.min(.2,(ms-last)*.001):0;last=ms;
    // Step the resolution down on machines that cannot hold the frame rate.
    slow=dt>.04?slow+1:Math.max(0,slow-.5);
    if(slow>45&&budget>9e5){budget*=.65;slow=0;resize();}
    const k=fresh||calm.matches?1:1-Math.exp(-dt*8.5);
    for(const key in S)S[key]+=(goal[key]-S[key])*k;
    fresh=false;
    const p=T.MathUtils.clamp(S.p,0,1);
    transform(p,t);
    if(p<.1){
      turn.setFromAxisAngle(axleX,S.spin);
      for(const {s,wheel,rearWheel} of sides){roll(wheel,s,1.476);roll(rearWheel,s,-1.476);}
    }
    rig.position.z=base.position.z=S.drive+burn(dt,t,p);
    if(!drag){yaw*=1-Math.min(1,dt*(1-S.grab)*6);pitch*=1-Math.min(1,dt*(1-S.grab)*6);}
    const view=S.view+yaw+hover*.16*S.grab+Math.sin(t*.68)*.04*S.grab;
    scanFrame(dt,t,p,view);
    ignition(p);
    bodywork(p,view);
    landing(p);
    key.intensity=2.3-1.75*S.night;
    ambient.intensity=.55-.25*S.night;
    shiny.forEach((base,m)=>m.envMapIntensity=base*(1.12-.62*S.night));
    key.color.setRGB(1,.93-.2*S.night*(1-S.night)*2,.82-.5*S.night*(1-S.night)*2);
    beam.visible=S.beam>.01;beam.material.opacity=S.beam;
    const elev=S.elev+pitch;
    const height=Math.max(S.w/camera.aspect,S.h);
    const distance=height/(2*Math.tan(camera.fov*PI/360));
    camera.position.set(S.x+Math.sin(view)*Math.cos(elev)*distance,S.y+Math.sin(elev)*distance,S.z+Math.cos(view)*Math.cos(elev)*distance);
    camera.lookAt(S.x,S.y,S.z);
    const W=canvas.clientWidth,H=canvas.clientHeight;
    camera.setViewOffset(W,H,-S.ox*W,-S.oy*H,W,H);
    const revealHead=smooth(p,.177,.564), stand=smooth(p,.546,.966), lift=.51*revealHead+.49*stand;
    shadow.scale.set(3.6+lift*.6,6.35-4.28*lift,1);
    shadow.material.opacity=S.shadow;
    contacts.forEach((patch,i)=>{
      const foot=sides[i].foot;
      patch.visible=foot.visible;
      patch.position.set(foot.position.x,.007,foot.position.z+.131);
      patch.rotation.z=foot.rotation.y;
    });
    sweep.position.x=1+Math.sin(t*1.2)*3;
    if(api.loop)api.loop(dt);
    renderer.render(scene,camera);
    canvas.classList.add('ready');
    if(!calm.matches||api.loop)wake();
  }
  canvas.onpointerdown=e=>{
    drag={x:e.clientX,y:e.clientY,yaw,pitch};
    canvas.setPointerCapture(e.pointerId);
  };
  addEventListener('pointermove',e=>{
    if(!drag){hover=calm.matches||e.pointerType==='touch'?0:e.clientX/innerWidth-.5;return;}
    yaw=drag.yaw-(e.clientX-drag.x)*6/canvas.clientWidth;
    pitch=Math.max(-.065,Math.min(.57,drag.pitch+(e.clientY-drag.y)*.004));
    wake();
  });
  canvas.onlostpointercapture=()=>drag=null;
  canvas.ondblclick=()=>{yaw=pitch=0;wake();};
  canvas.onkeydown=e=>{
    if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
    e.preventDefault();
    yaw+=e.key==='ArrowRight'?.22:-.22;
    wake();
  };
  const api=window.garage={
    loop:null,stage:{scene,camera,renderer,rig,base,canvas,smooth,key,ambient},
    set(shot){Object.assign(goal,shot);wake();},
    state:S,
    active(on){if(on===active)return;active=on;if(on){last=0;lastSpin=null;fresh=true;yaw=pitch=0;wake();}}
  };
  new ResizeObserver(resize).observe(canvas);
  calm.addEventListener('change',wake);
  resize();
})();
