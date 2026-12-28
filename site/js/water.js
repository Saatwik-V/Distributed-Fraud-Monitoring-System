/* The water behind every chapter. Each speck is one payment from the run. Specks are drawn into a texture first, then a
   second pass bends that texture through ripples and the lens, which is what makes the glass look like glass. */
import {clamp, still} from './util.js';

const SPECK_V = `#version 300 es
in vec4 a; in float kind; uniform float t; uniform vec2 res; uniform float px; out float k;
void main(){ float x=mod(a.x+t*a.z,1.1)-.05, y=a.y+.012*sin(t*.5+a.x*40.);
 gl_Position=vec4(x*2.-1.,1.-y*2.,0.,1.); gl_PointSize=a.w*px*2.*(res.x<720.&&kind<.5?.72:1.); k=kind; }`;
const SPECK_F = `#version 300 es
precision mediump float; in float k; out vec4 o;
void main(){ float d=length(gl_PointCoord-.5)*2.; float s=1.-smoothstep(.7,1.,d); o=k<.5?vec4(s,0,0,1):k<1.5?vec4(0,s,0,1):vec4(0,0,s,1); }`;
const WATER_V = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const WATER_F = `#version 300 es
precision highp float; out vec4 o;
uniform sampler2D specks; uniform vec2 res; uniform float t,depth,dots,swell,px; uniform vec3 lens; uniform vec4 rip[6];
float caustic(vec2 p){ float v=0.; vec2 q=p; for(int i=0;i<3;i++){ q+=vec2(sin(q.y*1.7+t*.35+float(i)),cos(q.x*1.5-t*.3)); v+=abs(sin(q.x+q.y*.6)); } return pow(1.-v/3.,3.); }
vec3 water(vec2 p){ float y=p.y/res.y; vec3 top=mix(vec3(.89,.96,.94),vec3(.035,.235,.28),depth), low=mix(vec3(.66,.86,.86),vec3(.012,.115,.15),depth);
 vec3 c=mix(top,low,smoothstep(0.,1.,y)); float k=caustic(p/210.); return c+k*mix(vec3(.34,.3,.26),vec3(.03,.13,.14),depth)*(1.-y*.55); }
void main(){
 vec2 p=vec2(gl_FragCoord.x,res.y*px-gl_FragCoord.y)/px;
 for(int i=0;i<6;i++){ if(rip[i].w<=0.) continue; vec2 d=p-rip[i].xy; float l=length(d)+.001, r=rip[i].z*420.; p+=d/l*sin((l-r)*.045)*exp(-abs(l-r)*.014)*rip[i].w*exp(-rip[i].z*2.2); }
 p.x+=sin(p.y*.011+t*1.3)*swell; p.y+=cos(p.x*.009+t)*swell*.6;
 vec2 d=(p-lens.xy)/max(lens.z,1.); float l=length(d); bool in_=lens.z>1.&&l<1.;
 float shade=0.; vec2 q=p,qr=p,qb=p;
 if(in_){ float bend=mix(.62,1.5,smoothstep(.55,1.,l)); q=lens.xy+d*lens.z*bend; float ab=smoothstep(.6,1.,l)*.05; qr=lens.xy+d*lens.z*(bend+ab); qb=lens.xy+d*lens.z*(bend-ab); }
 else if(lens.z>1.) shade=.16*(1.-smoothstep(1.,1.35,length((p-lens.xy-vec2(6.,14.))/lens.z)));
 vec2 uv=vec2(q.x/res.x,1.-q.y/res.y);
 vec3 s=texture(specks,uv).rgb; vec3 c=in_?vec3(water(qr).r,water(q).g,water(qb).b):water(p);
 vec3 ink=mix(vec3(.07,.33,.38),vec3(.5,.83,.82),depth);
 if(in_){ c=mix(c,vec3(1.),.16); c=mix(c,ink,s.r*dots*.7); c=mix(c,vec3(.96,.64,0.),s.g); c=mix(c,vec3(.86,.17,.12),s.b);
  float rim=smoothstep(.9,.985,l)*(1.-smoothstep(.985,1.,l)); float light=clamp(dot(normalize(d+.0001),normalize(vec2(-.6,-.8))),0.,1.);
  c+=rim*(.25+.75*light)*.75; c-=smoothstep(.72,1.,l)*(1.-light)*.13; c+=smoothstep(.34,0.,length(d-vec2(-.42,-.5)))*.16; }
 else { float a=max(s.r,max(s.g,s.b)); c=mix(c,ink,a*dots*.5); c*=1.-shade; }
 o=vec4(c,1.); }`;

/** Where a speck is at time t, in CSS pixels. Must match the vertex shader. */
export function place(a, t, w, h) {
  return [(((a[0] + t * a[2]) % 1.1) - .05) * w, (a[1] + .012 * Math.sin(t * .5 + a[0] * 40)) * h];
}
/** A repeatable random number from a payment's id, so every visit looks the same. */
function hash(text, salt) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
export function speck(p) {
  const size = clamp(Math.log10(p.amount + 1) * 1.1 - 1.2, 1.1, 4.4);
  const y = hash(p.id, 2);
  return p.d ? [hash(p.id, 1) * 1.1, .2 + y * .58, .003 + hash(p.id, 3) * .004, Math.max(3.6, size)] : [hash(p.id, 1) * 1.1, y, .006 + hash(p.id, 3) * .02, size];
}

export function createWater(canvas) {
  const state = {depth: 0, dots: 1, swell: 0, lens: [0, 0, 0], time: 0, ok: false, draw() {}, load() {}, ripple() {}};
  const gl = canvas.getContext('webgl2', {antialias: false, alpha: false, powerPreference: 'high-performance'});
  if (!gl) return state;
  const make = (v, f) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return [p, n => gl.getUniformLocation(p, n)];
  };
  let speckP, su, waterP, wu;
  try { [speckP, su] = make(SPECK_V, SPECK_F); [waterP, wu] = make(WATER_V, WATER_F); } catch (e) { console.warn('Water effect is off:', e.message); return state; }
  const vao = gl.createVertexArray(), empty = gl.createVertexArray(), buffer = gl.createBuffer(), tex = gl.createTexture(), target = gl.createFramebuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const a = gl.getAttribLocation(speckP, 'a'), k = gl.getAttribLocation(speckP, 'kind');
  gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 1, gl.FLOAT, false, 20, 16);
  let count = 0, scale = Math.min(1.5, devicePixelRatio || 1), W = 0, H = 0, ripples = [], slow = 0, seen = 0, lost = false;
  const size = () => {
    W = innerWidth; H = innerHeight; canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, n, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  };
  size();
  addEventListener('resize', () => { if (!lost) { size(); if (still) state.draw(0); } });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; state.ok = false; document.documentElement.classList.add('no-gl'); });
  state.ok = true;
  state.load = payments => {
    const data = new Float32Array(payments.length * 5);
    payments.forEach((p, i) => data.set([...speck(p), p.d], i * 5));
    count = payments.length; gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  };
  state.ripple = (x, y, power = 12) => { if (!still) { ripples.unshift({x, y, age: 0, power}); ripples.length = Math.min(6, ripples.length); } };
  state.draw = dt => {
    if (lost) return;
    if (!still) state.time += dt;
    // Slower computers get a coarser picture, never a jerky one.
    if (dt > .024) slow++;
    if (++seen === 90) { if (slow > 40 && scale > .6) { scale = Math.max(.6, scale * .7); size(); } seen = slow = 0; }
    ripples = ripples.filter(r => (r.age += dt) < 2.6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(speckP); gl.bindVertexArray(vao); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform1f(su('t'), state.time); gl.uniform1f(su('px'), scale); gl.uniform2f(su('res'), W, H); gl.drawArrays(gl.POINTS, 0, count); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(waterP); gl.bindVertexArray(empty); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform2f(wu('res'), W, H); gl.uniform1f(wu('px'), scale); gl.uniform1f(wu('t'), state.time); gl.uniform1f(wu('depth'), state.depth);
    gl.uniform1f(wu('dots'), state.dots); gl.uniform1f(wu('swell'), state.swell); gl.uniform3f(wu('lens'), ...state.lens);
    const r = new Float32Array(24); ripples.forEach((q, i) => r.set([q.x, q.y, q.age, q.power], i * 4)); gl.uniform4fv(wu('rip'), r);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  return state;
}
