import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// DRIFT PROJECT — compact, self-contained arcade drift sandbox.
const $ = (id) => document.getElementById(id);
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const lerp = (a,b,t) => a+(b-a)*t;
const fmt = n => Math.floor(n).toLocaleString('ru-RU');

const cars = [
  {id:'s14',name:'KAI S14',type:'STREET / RWD',price:0,power:1.0,grip:1.0,color:'#c52e3e',shape:'coupe'},
  {id:'rx7',name:'ZEN RX-7',type:'ROTARY / RWD',price:18000,power:1.12,grip:.94,color:'#e6e2d7',shape:'coupe'},
  {id:'r32',name:'NOVA R32',type:'SPORT / AWD',price:32000,power:1.18,grip:1.18,color:'#3b83c9',shape:'sedan'},
  {id:'evo',name:'KAGE EVO',type:'RALLY / AWD',price:45000,power:1.28,grip:1.25,color:'#eeeeef',shape:'sedan'},
  {id:'supra',name:'JIN SUPRA',type:'GT / RWD',price:62000,power:1.42,grip:.9,color:'#e6a52e',shape:'coupe'}
];
const maps = [
  {id:'tokyo',name:'TOKYO BAY',sub:'NEON CITY / WIDE STREETS',color:'#f04448',seed:2,road:30,kind:'city'},
  {id:'dock',name:'HARBOR 09',sub:'CONTAINER PORT / OPEN SPACE',color:'#e4a34a',seed:4,road:36,kind:'port'},
  {id:'mountain',name:'AKINA PASS',sub:'MOUNTAIN ROAD / HAIRPINS',color:'#6e9e9a',seed:7,road:19,kind:'mountain'},
  {id:'garage',name:'UNDERGROUND',sub:'PARKING STRUCTURE / TIGHT LINES',color:'#9b83d5',seed:9,road:24,kind:'garage'},
  {id:'circuit',name:'EBISU WEST',sub:'DRIFT CIRCUIT / OPEN CORNERS',color:'#6f9ed6',seed:12,road:28,kind:'circuit'},
  {id:'playground',name:'DRIFT YARD',sub:'TRAINING AREA / FIGURE EIGHTS',color:'#72a77e',seed:15,road:40,kind:'yard'}
];
const palette=['#c52e3e','#e6e2d7','#3b83c9','#e6a52e','#5da67b','#9c75c8','#151922'];
const defaults={money:25000,owned:['s14'],selected:'s14',selectedMap:'tokyo',best:0,runs:0,power:70,grip:55,angle:65,colors:{s14:'#c52e3e'}};
let save={...defaults,...JSON.parse(localStorage.getItem('dp-save')||'{}')};
function persist(){localStorage.setItem('dp-save',JSON.stringify(save));$('money').textContent=fmt(save.money);}
persist();
let selectedMap=maps.find(m=>m.id===save.selectedMap)||maps[0];
let selectedCar=cars.find(c=>c.id===save.selected)||cars[0];
let renderer,scene,camera,clock,worldGroup,carRoot,carBody,carColorMat;
let running=false,paused=false,gameStarted=false,raf=0;
let speed=0,heading=0,slip=0,score=0,runBest=0,combo=1,comboTimer=0,reward=0,position=new THREE.Vector3(0,0,0),velocity=new THREE.Vector3(),steerValue=0;
const keys={};const touch={left:false,right:false,gas:false,brake:false};
let particles=[],marks=[],lastMarkPos=null,lastMarkTime=0,driftTime=0;

function init3D(){
  renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;
  scene=new THREE.Scene();scene.background=new THREE.Color(0x080c15);scene.fog=new THREE.FogExp2(0x090e18,.0095);
  camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.1,900);camera.position.set(0,8,15);
  const hemi=new THREE.HemisphereLight(0x9eaccb,0x151925,1.5);scene.add(hemi);
  const moon=new THREE.DirectionalLight(0xa6c8ff,1.2);moon.position.set(-35,70,25);moon.castShadow=true;moon.shadow.mapSize.set(1024,1024);scene.add(moon);
  const redLight=new THREE.PointLight(0xf04448,22,80);redLight.position.set(0,7,-18);scene.add(redLight);
  worldGroup=new THREE.Group();scene.add(worldGroup);
  makeCar();buildWorld(selectedMap);
  clock=new THREE.Clock();animate();
}
function mat(color,rough=.72,metal=0){return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});}
function box(parent,w,h,d,x,y,z,material){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function makeCar(){
  carRoot=new THREE.Group();scene.add(carRoot);const bodyGroup=new THREE.Group();carRoot.add(bodyGroup);
  carColorMat=mat(save.colors[selectedCar.id]||selectedCar.color,.34,.45);
  carBody=box(bodyGroup,2.05,.55,4.35,0,.8,0,carColorMat);carBody.geometry.translate(0,0,0);
  const hood=box(bodyGroup,1.98,.16,1.25,0,1.04,-1.45,carColorMat);
  const cabin=box(bodyGroup,1.55,.65,1.85,0,1.35,.1,mat(0x182332,.24,.25));cabin.rotation.x=-.04;
  box(bodyGroup,1.5,.09,1.75,0,1.69,.12,mat(0x273b4d,.18,.2));
  box(bodyGroup,1.98,.17,.22,0,.76,2.15,mat(0x11151d,.4,.25));
  box(bodyGroup,1.98,.12,.25,0,.74,-2.16,mat(0x151a22,.35,.3));
  const headMat=new THREE.MeshStandardMaterial({color:0xc9e8ff,emissive:0x9bcfff,emissiveIntensity:2});
  box(bodyGroup,.55,.13,.08,-.62,.85,-2.2,headMat);box(bodyGroup,.55,.13,.08,.62,.85,-2.2,headMat);
  const tailMat=new THREE.MeshStandardMaterial({color:0xff2439,emissive:0xff1025,emissiveIntensity:2});box(bodyGroup,.58,.12,.08,-.62,.87,2.2,tailMat);box(bodyGroup,.58,.12,.08,.62,.87,2.2,tailMat);
  const wheelMat=mat(0x080a0e,.48,.12),rimMat=mat(0x8c98a9,.32,.7);carRoot.userData.wheels=[];
  for(const x of [-1.04,1.04])for(const z of [-1.42,1.42]){const wheel=new THREE.Group();wheel.position.set(x,.48,z);bodyGroup.add(wheel);const tire=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.28,20),wheelMat);tire.rotation.z=Math.PI/2;tire.castShadow=true;wheel.add(tire);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.23,.23,.29,12),rimMat);rim.rotation.z=Math.PI/2;wheel.add(rim);carRoot.userData.wheels.push({wheel,x,z});}
  carRoot.userData.bodyGroup=bodyGroup;carRoot.position.set(0,0,0);
}
function clearWorld(){while(worldGroup.children.length){const o=worldGroup.children.pop();if(o.geometry)o.geometry.dispose();}}
function makeRoad(points,width,material){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p[0],.04,p[1])));const pts=curve.getPoints(260);const verts=[],idx=[];for(let i=0;i<pts.length;i++){const t=curve.getTangentAt(i/(pts.length-1));const n=new THREE.Vector3(-t.z,0,t.x).normalize();verts.push(pts[i].x+n.x*width/2,.035,pts[i].z+n.z*width/2,pts[i].x-n.x*width/2,.035,pts[i].z-n.z*width/2);if(i<pts.length-1){const a=i*2,b=a+1,c=a+2,d=a+3;idx.push(a,c,b,b,c,d);}}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setIndex(idx);geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,material);mesh.receiveShadow=true;worldGroup.add(mesh);return curve;}
function addBuilding(x,z,w,h,d,color){const base=box(worldGroup,w,h,d,x,h/2,z,mat(color,.86,.05));if(Math.random()<.8){const winmat=new THREE.MeshBasicMaterial({color:Math.random()>.5?0x38566e:0x9c3d4d});for(let y=1.2;y<h-1;y+=2.2)for(let xx=-w/2+.5;xx<w/2-.3;xx+=1.2){const win=new THREE.Mesh(new THREE.PlaneGeometry(.42,.7),winmat);win.position.set(x+xx,y,z-d/2-.012);worldGroup.add(win);}}return base;}
function makeLamp(x,z,color=0x8bbcff){const pole=box(worldGroup,.12,5,.12,x,2.5,z,mat(0x222b39,.8,.2));const lamp=new THREE.PointLight(color,2.2,24);lamp.position.set(x,5,z);worldGroup.add(lamp);const bulb=new THREE.Mesh(new THREE.SphereGeometry(.16,8,8),new THREE.MeshBasicMaterial({color}));bulb.position.copy(lamp.position);worldGroup.add(bulb);}
function buildWorld(map){
  clearWorld();scene.fog.density=map.kind==='mountain'?.006:.0095;scene.background=new THREE.Color(map.kind==='mountain'?0x111923:0x080c15);
  const ground=box(worldGroup,600,.2,600,0,-.18,0,mat(map.kind==='mountain'?0x18251f:0x151a23,1));ground.receiveShadow=true;
  const roadMat=mat(map.kind==='garage'?0x343b46:0x252c37,.94,.06);const lineMat=mat(0xd7d5c9,.8);
  let roadPoints;
  if(map.kind==='mountain')roadPoints=[[-115,-70],[-80,-30],[-35,-48],[5,-10],[48,-35],[85,5],[45,45],[0,28],[-42,72],[-90,42],[-115,-70]];
  else if(map.kind==='yard'||map.kind==='garage')roadPoints=[[-95,-65],[65,-65],[90,-20],[60,5],[90,50],[15,65],[-65,48],[-90,10],[-35,-5],[25,10],[35,38],[-20,48],[-95,10],[-95,-65]];
  else roadPoints=[[-110,-55],[-60,-55],[-20,-35],[20,-55],[80,-55],[105,-10],[60,25],[20,5],[-25,40],[-75,45],[-105,5],[-70,-20],[-10,-5],[45,-25],[100,-10]];
  const curve=makeRoad(roadPoints,map.road,roadMat); // decorative road edge and center dashes
  const edgeMat=mat(0x8992a1,.8);for(let s of [-1,1]){const pts=curve.getPoints(150);for(let i=0;i<pts.length;i+=5){const p=pts[i],t=curve.getTangentAt(i/150),n=new THREE.Vector3(-t.z,0,t.x).normalize();const e=box(worldGroup,.18,.05,.18,p.x+n.x*map.road*.49*s,.09,p.z+n.z*map.road*.49*s,edgeMat);e.material=mat(i%10===0?0xf04448:0x687180);}}
  const dashMat=new THREE.MeshBasicMaterial({color:0xd9d3bb});for(let i=0;i<130;i+=4){const p=curve.getPoint(i/130),t=curve.getTangentAt(i/130);const dash=new THREE.Mesh(new THREE.BoxGeometry(.18,.025,2.1),dashMat);dash.position.set(p.x,.07,p.z);dash.rotation.y=Math.atan2(t.x,t.z);worldGroup.add(dash);}
  if(map.kind==='city'||map.kind==='port'){
    for(let i=0;i<58;i++){const a=i*2.399;const r=70+(i%6)*12;const x=Math.cos(a)*r,z=Math.sin(a)*r;if(Math.abs(x)<20&&Math.abs(z)<20)continue;const w=7+(i%4)*2,d=7+(i%3)*3,h=9+(i*17%34);addBuilding(x,z,w,h,d,map.kind==='port'?(i%2?0x3c4655:0x6a493c):(i%3?0x1b2939:0x343244));if(i%3===0)makeLamp(x+w/2+2,z, i%2?0xff7c63:0x71aaff);}
    if(map.kind==='port'){for(let i=0;i<18;i++){const c=mat([0x9e493e,0x3d6478,0xb08a4a][i%3]);box(worldGroup,8,3,3,-80+(i%6)*28,1.5,65+Math.floor(i/6)*8,c);}}
  }else if(map.kind==='mountain'){
    for(let i=0;i<85;i++){const a=i*2.4,r=115+(i%7)*7,x=Math.cos(a)*r,z=Math.sin(a)*r;const tree=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.25,.4,3,6),mat(0x44392e));trunk.position.y=1.5;tree.add(trunk);const crown=new THREE.Mesh(new THREE.ConeGeometry(2.2,7,7),mat(i%2?0x244d42:0x345d4c));crown.position.y=5;tree.add(crown);tree.position.set(x,0,z);worldGroup.add(tree);}
    for(let i=0;i<28;i++){const x=-130+i*10;const rock=box(worldGroup,10,5+(i%4)*3,9,x,2,-105,mat(0x29333a));}
  }else{
    for(let i=0;i<24;i++){const x=-100+(i%6)*38,z=-90+Math.floor(i/6)*60;const p=box(worldGroup,24,.4,1.2,x,.2,z,mat(0x4a5362));p.material=mat(0x343c49);if(map.kind==='garage'){for(let y=0;y<2;y++)box(worldGroup,1,7,1,x-10,y*7+3.5,z,mat(0x404a5a));}}
    for(let i=0;i<18;i++)makeLamp(-100+(i%6)*40,-85+Math.floor(i/6)*55,i%2?0xff5264:0x80aaff);
  }
  // spawn grid + distant skyline silhouettes
  for(let i=0;i<12;i++){const x=-180+i*32;const h=12+(i*13%25);box(worldGroup,18,h,10,x,h/2,-175,mat(0x111b29));}
  const grid=new THREE.GridHelper(500,100,0x303b4b,0x1a2330);grid.position.y=-.06;grid.material.transparent=true;grid.material.opacity=.16;worldGroup.add(grid);
  selectedMap=map;save.selectedMap=map.id;persist();$('hudMap').textContent=map.name;
  resetCar();
}
function resetCar(){speed=0;heading=0;slip=0;score=0;runBest=0;combo=1;comboTimer=0;reward=0;position.set(0,0,0);velocity.set(0,0,0);steerValue=0;carRoot.position.set(0,0,0);carRoot.rotation.y=0;updateHud();}
function startDrive(){selectedCar=cars.find(c=>c.id===save.selected)||cars[0];if(carColorMat)carColorMat.color.set(save.colors[selectedCar.id]||selectedCar.color);hideScreens();$('hud').classList.remove('hidden');$('topbar').classList.add('hidden');$('mainMenu').classList.add('hidden');$('pauseScreen').classList.add('hidden');$('hud').classList.remove('hidden');buildWorld(selectedMap);resetCar();running=true;paused=false;gameStarted=true;clock.getDelta();showToast('НАЙДИ СВОЮ ЛИНИЮ // DRIFT TO EARN');}
function endDrive(){running=false;paused=false;$('hud').classList.add('hidden');$('pauseScreen').classList.add('hidden');$('topbar').classList.remove('hidden');$('mainMenu').classList.remove('hidden');$('mainMenu').classList.add('screen');$('mainMenu').classList.remove('hidden');save.runs++;save.best=Math.max(save.best,Math.floor(runBest));save.money+=Math.floor(reward);persist();updateRecords();showToast(`ЗАЕЗД ЗАВЕРШЁН // +¥${fmt(reward)}`);}
function hideScreens(){['mainMenu','mapsScreen','garageScreen','recordsScreen'].forEach(id=>$(id).classList.add('hidden'));}
function showToast(msg){const t=$('toast');t.textContent=msg;t.classList.remove('hidden');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>t.classList.add('hidden'),2300);}
function updateHud(){ $('score').textContent=fmt(score);$('combo').textContent='x'+combo.toFixed(1);$('speed').textContent=String(Math.round(Math.abs(speed)*3.6)).padStart(3,'0');$('angle').textContent=Math.round(Math.abs(slip)*180/Math.PI)+'°';$('runBest').textContent=fmt(runBest);$('reward').textContent='¥'+fmt(reward);$('gear').textContent=String(clamp(Math.floor(Math.abs(speed)/7)+1,1,6)); }
function driftStep(dt){
  const forward=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));const right=new THREE.Vector3(forward.z,0,-forward.x);
  const gas=keys.KeyW||keys.ArrowUp||touch.gas,brake=keys.KeyS||keys.ArrowDown||touch.brake,left=keys.KeyA||keys.ArrowLeft||touch.left,rightKey=keys.KeyD||keys.ArrowRight||touch.right,hand=keys.Space;
  const steer=(rightKey?1:0)-(left?1:0);const tunePower=(save.power||70)/70;const tuneGrip=(save.grip||55)/55;const tuneAngle=(save.angle||65)/65;
  const accel=gas?19*selectedCar.power*tunePower:0;speed+=accel*dt;if(brake)speed-=27*dt;if(hand)speed-=4*dt;speed*=Math.pow(gas||brake?.992:.978,dt*60);speed=clamp(speed,-9,selectedCar.power*34*tunePower);
  const steerLimit=(.35+Math.min(Math.abs(speed)/22,.75))*(.8+tuneAngle*.2);steerValue=lerp(steerValue,steer,1-Math.exp(-dt*8));
  const grip=clamp((.9+selectedCar.grip*.1)*tuneGrip*(hand?.48:1),.3,1.5);const turnRate=steerValue*steerLimit*(.25+Math.abs(speed)/22)*(speed>=0?1:-1);heading+=turnRate*dt;
  const forwardVel=velocity.dot(forward);const sideVel=velocity.dot(right);const targetForward=speed;const newForward=lerp(forwardVel,targetForward,1-Math.exp(-dt*5));const slideRetention=Math.exp(-dt*(hand?1.15:4.7*grip));const newSide=sideVel*slideRetention-steerValue*Math.abs(speed)*dt*(hand?2.8:1.0)*(1/grip);
  velocity.copy(forward.multiplyScalar(newForward).add(right.multiplyScalar(newSide)));position.addScaledVector(velocity,dt);
  // Soft world boundary keeps free-roam within the authored map.
  const bound=155;if(Math.abs(position.x)>bound||Math.abs(position.z)>bound){position.x=clamp(position.x,-bound,bound);position.z=clamp(position.z,-bound,bound);speed*=.72;}
  const travelAngle=Math.atan2(velocity.x,velocity.z);slip=THREE.MathUtils.euclideanModulo(heading-travelAngle+Math.PI,Math.PI*2)-Math.PI;
  carRoot.position.set(position.x,0,position.z);carRoot.rotation.y=heading;carRoot.userData.bodyGroup.rotation.z=clamp(-steerValue*speed*.002,-.09,.09);
  for(const {wheel,x,z} of carRoot.userData.wheels){wheel.rotation.x+=speed*dt*1.6;if(z<0)wheel.rotation.y=steerValue*.42;else wheel.rotation.y=0;}
  const drifting=Math.abs(slip)>.18&&Math.abs(speed)>7&&Math.abs(steerValue)>.08;
  if(drifting){const angleFactor=clamp(Math.abs(slip)*1.5,0,1);const speedFactor=clamp(Math.abs(speed)/25,0,1);comboTimer=1.35;combo=clamp(combo+.18*dt,1,5);const points=(Math.abs(speed)*.85+angleFactor*28)*speedFactor*combo*dt*10;score+=points;runBest=Math.max(runBest,score);reward+=points*.004;driftTime+=dt;$('driftIndicator').classList.add('active');if(Math.abs(slip)>.28&&Math.random()<.45)spawnSmoke();if(Math.abs(slip)>.24&&performance.now()-lastMarkTime>55)spawnMark();}
  else{$('driftIndicator').classList.remove('active');comboTimer-=dt;if(comboTimer<=0)combo=lerp(combo,1,dt*2);}
  if(drifting&&Math.abs(slip)>.35&&Math.random()<.07)spawnSmoke();updateHud();
}
function spawnSmoke(){const geo=new THREE.SphereGeometry(.38+Math.random()*.4,7,6);const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0x9ca5b2,transparent:true,opacity:.22,depthWrite:false}));m.position.set(position.x+(Math.random()-.5)*2,.35,position.z+(Math.random()-.5)*2);scene.add(m);particles.push({mesh:m,life:1.2});}
function spawnMark(){const geo=new THREE.BoxGeometry(.22,.012,1.25);const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0x090b0f,transparent:true,opacity:.58}));m.position.set(position.x,.055,position.z);m.rotation.y=heading+slip;scene.add(m);marks.push(m);lastMarkTime=performance.now();if(marks.length>220){scene.remove(marks.shift());}}
function updateEffects(dt){for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.mesh.scale.multiplyScalar(1+dt*.75);p.mesh.material.opacity=Math.max(0,p.life*.18);if(p.life<=0){scene.remove(p.mesh);p.mesh.geometry.dispose();particles.splice(i,1);}}}
function animate(){raf=requestAnimationFrame(animate);const dt=Math.min(clock?clock.getDelta():.016,.035);if(running&&!paused){driftStep(dt);updateEffects(dt);}else updateEffects(dt*.35);
  if(carRoot){const target=new THREE.Vector3(position.x-Math.sin(heading)*10,6.1,position.z-Math.cos(heading)*10);camera.position.lerp(target,1-Math.exp(-dt*3.2));const look=new THREE.Vector3(position.x,1.1,position.z);camera.lookAt(look);}
  renderer.render(scene,camera);
}
function updatePreview(){selectedCar=cars.find(c=>c.id===save.selected)||cars[0];const color=save.colors[selectedCar.id]||selectedCar.color;$('carName').textContent=selectedCar.name;$('carClass').textContent=selectedCar.type;$('previewCar').style.setProperty('--car-color',color);document.querySelectorAll('.car-option').forEach(el=>el.classList.toggle('active',el.dataset.car===selectedCar.id));document.querySelectorAll('.color-dot').forEach(el=>el.classList.toggle('active',el.dataset.color===color));$('garageHint').textContent=save.owned.includes(selectedCar.id)?'АВТОМОБИЛЬ ДОСТУПЕН':'НУЖНО КУПИТЬ ЗА ¥'+fmt(selectedCar.price);}
function renderGarage(){const list=$('carList');list.innerHTML='';cars.forEach(c=>{const owned=save.owned.includes(c.id);const b=document.createElement('button');b.className='car-option';b.dataset.car=c.id;b.innerHTML=`<b>${c.name}</b><span>${c.type}</span><small class="price">${owned?'OWNED':'¥'+fmt(c.price)}</small>`;b.onclick=()=>{save.selected=c.id;selectedCar=c;updatePreview();};list.appendChild(b);});const colors=$('colorChoices');colors.innerHTML='';palette.forEach(color=>{const b=document.createElement('button');b.className='color-dot';b.style.background=color;b.dataset.color=color;b.onclick=()=>{save.colors[selectedCar.id]=color;persist();updatePreview();};colors.appendChild(b);});$('powerTune').value=save.power;$('gripTune').value=save.grip;$('angleTune').value=save.angle;updateTuneLabels();updatePreview();}
function updateTuneLabels(){$('powerOut').textContent=save.power+'%';$('gripOut').textContent=save.grip+'%';$('angleOut').textContent=save.angle+'%';}
function buyOrSelect(){if(!save.owned.includes(selectedCar.id)){if(save.money<selectedCar.price){showToast('НЕ ХВАТАЕТ ДЕНЕГ');return;}save.money-=selectedCar.price;save.owned.push(selectedCar.id);showToast('АВТОМОБИЛЬ ДОБАВЛЕН В ГАРАЖ');}save.selected=selectedCar.id;persist();renderGarage();if(carColorMat){carColorMat.color.set(save.colors[selectedCar.id]||selectedCar.color);}startDrive();}
function updateRecords(){$('bestScore').textContent=fmt(save.best);$('totalRuns').textContent=save.runs;$('ownedCount').textContent=save.owned.length;}
function showPanel(id){hideScreens();$(id).classList.remove('hidden');$('topbar').classList.remove('hidden');}
function openMaps(){renderMaps();showPanel('mapsScreen');}
function renderMaps(){const grid=$('mapGrid');grid.innerHTML='';maps.forEach((m,i)=>{const b=document.createElement('button');b.className='map-card'+(m.id===selectedMap.id?' selected':'');b.innerHTML=`<div class="map-art" style="--glow:${m.color}"></div><span class="map-index">0${i+1} / LOCATION</span><strong>${m.name}</strong><small>${m.sub}</small>`;b.onclick=()=>{selectedMap=m;save.selectedMap=m.id;persist();renderMaps();};grid.appendChild(b);});}
$('playBtn').onclick=()=>startDrive();$('garageBtn').onclick=()=>{renderGarage();showPanel('garageScreen');};$('mapDriveBtn').onclick=()=>startDrive();$('garageDriveBtn').onclick=()=>{if(!save.owned.includes(selectedCar.id)){if(save.money<selectedCar.price){showToast('НЕ ХВАТАЕТ ДЕНЕГ');return;}save.money-=selectedCar.price;save.owned.push(selectedCar.id);}save.selected=selectedCar.id;persist();startDrive();};
document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{if(b.dataset.open==='maps')openMaps();if(b.dataset.open==='garage'){renderGarage();showPanel('garageScreen');}if(b.dataset.open==='records'){updateRecords();showPanel('recordsScreen');}});
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{hideScreens();$('mainMenu').classList.remove('hidden');});$('brandHome').onclick=e=>{e.preventDefault();if(running)endDrive();else{hideScreens();$('mainMenu').classList.remove('hidden');}};
$('powerTune').oninput=e=>{save.power=+e.target.value;updateTuneLabels();persist();};$('gripTune').oninput=e=>{save.grip=+e.target.value;updateTuneLabels();persist();};$('angleTune').oninput=e=>{save.angle=+e.target.value;updateTuneLabels();persist();};
$('pauseBtn').onclick=()=>{paused=true;$('pauseScreen').classList.remove('hidden');};$('resumeBtn').onclick=()=>{paused=false;$('pauseScreen').classList.add('hidden');};$('restartBtn').onclick=()=>{buildWorld(selectedMap);resetCar();paused=false;$('pauseScreen').classList.add('hidden');};$('exitBtn').onclick=()=>endDrive();$('soundBtn').onclick=()=>showToast('ЗВУКОВОЕ СОПРОВОЖДЕНИЕ БУДЕТ ДОБАВЛЕНО В СЛЕДУЮЩЕМ БИЛДЕ');
window.addEventListener('keydown',e=>{keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='Escape'&&running){paused=!paused;$('pauseScreen').classList.toggle('hidden',!paused);}});window.addEventListener('keyup',e=>keys[e.code]=false);
document.querySelectorAll('[data-key]').forEach(btn=>{const k=btn.dataset.key;const on=e=>{e.preventDefault();touch[k]=true;btn.classList.add('pressed');};const off=e=>{e.preventDefault();touch[k]=false;btn.classList.remove('pressed');};btn.addEventListener('pointerdown',on);btn.addEventListener('pointerup',off);btn.addEventListener('pointerleave',off);btn.addEventListener('pointercancel',off);});
window.addEventListener('resize',()=>{if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));});
try{init3D();renderGarage();updateRecords();setTimeout(()=>$('loading').classList.add('done'),650);setTimeout(()=>$('loading').remove(),1250);}catch(err){console.error(err);$('loading').innerHTML='<span>Не удалось запустить 3D. Проверь подключение к интернету и открой игру через локальный сервер.</span>';}
