const canvas = document.querySelector('#bouquet');
const pauseButton = document.querySelector('#pause');
const scatterButton = document.querySelector('#scatter');
const about = document.querySelector('#about');
const loading = document.querySelector('#loading');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const smallScreen = matchMedia('(max-width: 600px)');
const scatterDuration = 4.4;
const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, down: null };
let gl, program, buffers, uniforms, attributes, geometry, worker;
let ready = false, lost = false, paused = reducedMotion.matches;
let time = 0, burstAge = scatterDuration, last = 0, raf = 0, immersed = false;
let quality = 'auto', slowFrames = 0, frameAverage = 16.7, autoLow = false;
let width = 0, height = 0, density = 1, frames = 0;

const vertexSource = `
attribute vec3 aPos, aCol, aVec;
attribute vec2 aSF;
uniform mat3 uRotation;
uniform float uTime, uFit, uAspect, uPointSize, uAlpha, uBias, uHair, uScatter;
varying vec4 vColor;
vec3 flow(vec3 p, float t) {
  return vec3(
    sin(p.y*1.9+t*.55)+.6*sin(p.z*3.1+p.x*1.3+t*.37),
    sin(p.x*2.2+t*.47+1.7)+.6*sin(p.z*2.7-t*.41+p.y*.9),
    sin(p.x*2.9+p.y*1.1+t*.43)+.6*sin(p.y*2.5-t*.52));
}
void main() {
  float seed = aSF.x, tip = aSF.y;
  vec3 p = aPos;
  p += .045*flow(p,uTime);
  p += .012*flow(p*3.7+4.0,uTime*1.9);
  p += .0035*vec3(sin(uTime*2.3+seed*90.0),cos(uTime*2.9+seed*70.0),sin(uTime*1.7+seed*50.0));
  vec3 hair = aVec*uHair*(.7+.5*sin(uTime*1.4+seed*40.0));
  hair += length(aVec)*.4*vec3(sin(uTime*2.1+seed*61.0),cos(uTime*1.7+seed*47.0),sin(uTime*1.3+seed*29.0));
  p += tip*hair;
  // Line endpoints share their seed or position, so filaments stay delicate during dispersal.
  vec3 drift = vec3(sin(seed*793.1),cos(seed*427.7),sin(seed*651.3));
  p += uScatter*(drift*1.1 + vec3(p.x*.55, (p.y+.3)*.35, p.z*.25));
  vec3 q = uRotation*p;
  float w = 6.0-q.z;
  gl_Position = vec4(q.x*uFit/uAspect,(q.y+.22)*uFit,(-q.z*.15-uBias)*w,w);
  gl_PointSize = uPointSize*6.0/w;
  vColor = vec4(aCol,uAlpha*(1.0-.45*tip));
}`;
const fragmentSource = `
precision mediump float;
varying vec4 vColor;
uniform float uMode;
void main() {
  float alpha = vColor.a;
  if (uMode > .5) {
    float radius = length(gl_PointCoord-vec2(.5))*2.0;
    if (radius > 1.0) discard;
    alpha *= uMode > 1.5 ? pow(1.0-radius,2.5) : 1.0-smoothstep(.35,1.0,radius);
  }
  gl_FragColor = vec4(vColor.rgb,alpha);
}`;

function announce(message) { document.querySelector('#announcement').textContent = message; }
function failure(message) {
  ready = false;
  cancelAnimationFrame(raf); raf = 0;
  document.body.classList.remove('ready');
  loading.textContent = message;
  loading.style.top = '72%';
  canvas.hidden = true;
  pauseButton.disabled = scatterButton.disabled = true;
  announce(message);
}
function shader(type, source) {
  const result = gl.createShader(type);
  gl.shaderSource(result, source); gl.compileShader(result);
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(result));
  return result;
}
function compact(array, stride) {
  if (stride === 1) return array;
  const count = Math.ceil(array.length / 11 / stride);
  const result = new Float32Array(count * 11);
  for (let i = 0; i < count; i++) result.set(array.subarray(i*stride*11,i*stride*11+11),i*11);
  return result;
}
function makeBuffer(data) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return { buffer, count: data.length/11 };
}
function lowDetail() { return quality === 'low' || (quality === 'auto' && (smallScreen.matches || autoLow)); }
function upload() {
  if (buffers) Object.values(buffers).forEach(item => gl.deleteBuffer(item.buffer));
  buffers = {
    points: makeBuffer(compact(geometry.points,lowDetail()?3:1)),
    hairs: makeBuffer(geometry.hairs),
    connections: makeBuffer(geometry.connections)
  };
  resize();
}
function initialize() {
  const vs = shader(gl.VERTEX_SHADER,vertexSource), fs = shader(gl.FRAGMENT_SHADER,fragmentSource);
  program = gl.createProgram(); gl.attachShader(program,vs); gl.attachShader(program,fs); gl.linkProgram(program);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  uniforms = {}; attributes = {};
  for (const name of ['uRotation','uTime','uFit','uAspect','uPointSize','uAlpha','uBias','uHair','uScatter','uMode']) uniforms[name]=gl.getUniformLocation(program,name);
  for (const name of ['aPos','aCol','aVec','aSF']) attributes[name]=gl.getAttribLocation(program,name);
  upload();
}
function bind(item) {
  gl.bindBuffer(gl.ARRAY_BUFFER,item.buffer);
  for (const [name,size,offset] of [['aPos',3,0],['aCol',3,12],['aVec',3,24],['aSF',2,36]]) {
    gl.enableVertexAttribArray(attributes[name]);
    gl.vertexAttribPointer(attributes[name],size,gl.FLOAT,false,44,offset);
  }
}
function resize() {
  width=canvas.clientWidth; height=canvas.clientHeight;
  density=Math.min(devicePixelRatio||1, lowDetail()?1.35:1.75);
  // Bound GPU work even on very large displays.
  density=Math.min(density,Math.sqrt(3200000/Math.max(1,width*height)));
  canvas.width=Math.max(1,Math.round(width*density)); canvas.height=Math.max(1,Math.round(height*density));
  if (gl && !lost) gl.viewport(0,0,canvas.width,canvas.height);
  requestDraw();
}
function draw() {
  if (!ready || lost || !width || !height) return;
  const ay=Math.sin(time*.23)*.10+pointer.x*.28, ax=Math.sin(time*.17+1)*.04+pointer.y*.16;
  const cy=Math.cos(ay),sy=Math.sin(ay),cx=Math.cos(ax),sx=Math.sin(ax);
  gl.useProgram(program); gl.depthMask(true);
  gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  gl.uniformMatrix3fv(uniforms.uRotation,false,[cy,sx*sy,-cx*sy,0,cx,sx,sy,-sx*cy,cx*cy]);
  const aspect=width/height;
  // Fit the original tall bouquet, reserving room for controls on a narrow screen.
  const phoneFit=width<=600 && height>width ? Math.max(.7,2.6*(height-220)/height) : 2.15;
  gl.uniform1f(uniforms.uFit,Math.min(2.15,aspect*3.2,phoneFit));
  gl.uniform1f(uniforms.uAspect,aspect);
  gl.uniform1f(uniforms.uTime,time);
  gl.uniform1f(uniforms.uHair,1+.45*Math.sin(time*.55));
  const scatterProgress = burstAge / scatterDuration;
  const burst = scatterProgress < 1 ? Math.pow(Math.sin(Math.PI * scatterProgress), 2) * 1.05 : 0;
  gl.uniform1f(uniforms.uScatter,burst);
  gl.uniform1f(uniforms.uBias,0);
  const pointSize=Math.max(1.3*density,Math.min(width,height)*density/800*1.8)*(lowDetail()?1.12:1);
  bind(buffers.points);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1f(uniforms.uMode,1); gl.uniform1f(uniforms.uAlpha,1);
  gl.uniform1f(uniforms.uPointSize,pointSize);
  gl.drawArrays(gl.POINTS,0,buffers.points.count);
  gl.depthMask(false); gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
  gl.uniform1f(uniforms.uMode,2); gl.uniform1f(uniforms.uAlpha,.095);
  gl.uniform1f(uniforms.uPointSize,pointSize*3.1);
  gl.drawArrays(gl.POINTS,0,buffers.points.count);
  gl.uniform1f(uniforms.uMode,0); gl.uniform1f(uniforms.uAlpha,.075*(1-burst*.85));
  bind(buffers.connections); gl.drawArrays(gl.LINES,0,buffers.connections.count);
  gl.uniform1f(uniforms.uAlpha,.43*(1-burst*.7)); gl.uniform1f(uniforms.uBias,.004);
  bind(buffers.hairs); gl.drawArrays(gl.LINES,0,buffers.hairs.count);
  frames++;
  // Public DOM diagnostics make rendering and lifecycle behavior inspectable without exposing internals.
  canvas.dataset.frames=String(frames);
  canvas.dataset.particles=String(buffers.points.count);
  canvas.dataset.burst=burstAge<scatterDuration?'active':'idle';
  canvas.dataset.time=time.toFixed(3);
}
function animate(now) {
  raf=0;
  if (!ready || lost || document.hidden || about.open) return;
  const elapsed=last?Math.min(now-last,80):16.7; last=now;
  const dt = elapsed / 1000;
  burstAge = Math.min(burstAge + dt, scatterDuration);
  if (!paused) {
    time += dt;
    const smoothing=1-Math.exp(-dt*5);
    pointer.x+=(pointer.targetX-pointer.x)*smoothing;
    pointer.y+=(pointer.targetY-pointer.y)*smoothing;
    frameAverage=frameAverage*.97+elapsed*.03;
    if (quality==='auto' && !autoLow && frameAverage>28 && ++slowFrames>150) { autoLow=true; upload(); }
  }
  draw();
  if (!paused || burstAge < scatterDuration) requestDraw();
  else last = 0;
}
function requestDraw() { if (ready && !lost && !raf && !document.hidden && !about.open) raf=requestAnimationFrame(animate); }
function updatePause() {
  pauseButton.textContent=paused?'Play':'Pause';
  pauseButton.setAttribute('aria-pressed',String(paused));
  canvas.dataset.paused=String(paused);
  last=0; requestDraw();
}
function scatter() {
  if (!ready || lost) return;
  burstAge=0; requestDraw(); announce('The bouquet scatters and gently reassembles.');
}
function setImmersion(value) {
  immersed=value; document.body.classList.toggle('immersed',immersed);
  document.querySelector('#return').hidden=!immersed;
  document.querySelector('#immersive').setAttribute('aria-pressed',String(immersed));
  (immersed?document.querySelector('#return'):document.querySelector('#immersive')).focus();
}
pauseButton.addEventListener('click',()=>{ paused=!paused; updatePause(); });
scatterButton.addEventListener('click',scatter);
document.querySelector('#immersive').addEventListener('click',()=>setImmersion(true));
document.querySelector('#return').addEventListener('click',()=>setImmersion(false));
document.querySelector('#about-button').addEventListener('click',()=>{ about.showModal(); cancelAnimationFrame(raf); raf=0; });
document.querySelector('#close-about').addEventListener('click',()=>about.close());
about.addEventListener('close',()=>{ last=0; requestDraw(); });
document.querySelector('#quality').addEventListener('change',event=>{ quality=event.target.value; if(ready&&!lost) upload(); });
addEventListener('keydown',event=>{
  const tag=event.target.tagName;
  if (about.open || ['INPUT','SELECT','TEXTAREA','BUTTON','A'].includes(tag) || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
  if (event.code==='Space') { event.preventDefault(); paused=!paused; updatePause(); }
  if (event.key==='Enter' && event.target===canvas) { event.preventDefault(); scatter(); }
  if (event.key.toLowerCase()==='i') setImmersion(!immersed);
});
addEventListener('keydown',event=>{ if(event.key==='Escape' && immersed && !about.open) setImmersion(false); });
function move(event) {
  if (event.pointerType!=='mouse' && !pointer.down) return;
  pointer.targetX=Math.max(-1,Math.min(1,event.clientX/width*2-1));
  pointer.targetY=Math.max(-1,Math.min(1,event.clientY/height*2-1));
}
canvas.addEventListener('pointermove',move);
canvas.addEventListener('pointerdown',event=>{
  if (!event.isPrimary || event.button!==0) return;
  pointer.down={x:event.clientX,y:event.clientY,id:event.pointerId};
  canvas.setPointerCapture(event.pointerId); move(event);
});
canvas.addEventListener('pointerup',event=>{
  if (!pointer.down || event.pointerId!==pointer.down.id) return;
  const distance=Math.hypot(event.clientX-pointer.down.x,event.clientY-pointer.down.y);
  pointer.down=null;
  if(canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  if(distance<12) scatter();
  if(event.pointerType!=='mouse') pointer.targetX=pointer.targetY=0;
});
canvas.addEventListener('pointercancel',()=>{ pointer.down=null; pointer.targetX=pointer.targetY=0; });
canvas.addEventListener('pointerleave',()=>{ if(!pointer.down) pointer.targetX=pointer.targetY=0; });
addEventListener('resize',resize);
smallScreen.addEventListener('change',()=>{ if(ready&&!lost&&quality==='auto') upload(); });
reducedMotion.addEventListener('change',event=>{ paused=event.matches; updatePause(); });
document.addEventListener('visibilitychange',()=>{
  cancelAnimationFrame(raf); raf=0; last=0;
  if(!document.hidden) requestDraw();
});
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault(); lost=true; cancelAnimationFrame(raf); raf=0;
  document.body.classList.remove('ready'); loading.textContent='Restoring the light…';
});
canvas.addEventListener('webglcontextrestored',()=>{
  try { lost=false; buffers=null; initialize(); document.body.classList.add('ready'); last=0; requestDraw(); }
  catch(error) { console.error(error); failure('The animation could not restart. Please reload this page.'); }
});
async function start() {
  loading.hidden=false;
  try {
    gl=canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power',preserveDrawingBuffer:false});
    if(!gl) { failure('A still bouquet is shown. Enable WebGL in your browser for the interactive version.'); return; }
    scatterButton.disabled=pauseButton.disabled=true;
    geometry=await new Promise((resolve,reject)=>{
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      worker.onmessage=event=>event.data.error?reject(Error(event.data.error)):resolve(event.data);
      worker.onerror=()=>reject(Error('Flower geometry could not load. Serve the project over HTTP.'));
    });
    worker.terminate(); worker=null;
    initialize(); ready=true; resize(); updatePause();
    scatterButton.disabled=pauseButton.disabled=false;
    document.body.classList.add('ready'); requestDraw();
    if(paused) announce('Reduced motion is enabled. Choose Play for continuous motion or Scatter for a single effect.');
  } catch(error) {
    worker?.terminate(); console.error(error);
    failure('The animation could not load. Please reload, or try another browser.');
  }
}
updatePause(); start();
