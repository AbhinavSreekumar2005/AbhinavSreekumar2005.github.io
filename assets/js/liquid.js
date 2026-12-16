/* Liquid cursor: a small WebGL fluid simulation that trails the pointer.
   Desktop pointers only; off for touch screens and reduced motion; can be switched off in the footer. */
(() => {
  'use strict';
  const canvas = document.querySelector('.liquid');
  const toggle = document.querySelector('.liquid-toggle');
  if (!canvas) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const removeAll = () => { canvas.remove(); if (toggle) toggle.parentElement.remove(); };
  if (!fine || reduce) return removeAll();

  const opts = { alpha: true, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: false, premultipliedAlpha: true };
  let gl = canvas.getContext('webgl2', opts);
  const isGL2 = !!gl;
  if (!gl) gl = canvas.getContext('webgl', opts);
  if (!gl) return removeAll();

  let halfType, linear;
  if (isGL2) { gl.getExtension('EXT_color_buffer_float'); linear = gl.getExtension('OES_texture_float_linear'); halfType = gl.HALF_FLOAT; }
  else { const hf = gl.getExtension('OES_texture_half_float'); linear = gl.getExtension('OES_texture_half_float_linear'); halfType = hf && hf.HALF_FLOAT_OES; }
  if (!halfType) return removeAll();
  const internal = isGL2 ? gl.RGBA16F : gl.RGBA;
  const filtering = linear ? gl.LINEAR : gl.NEAREST;

  const SIM = 128, DYE = 640;
  const conf = { velDiss: 0.35, dyeDiss: 2.2, pressure: 0.8, iters: 18, curl: 22, radius: 0.0022, force: 5200 };

  const head = 'precision highp float; precision highp sampler2D; varying vec2 vUv, vL, vR, vT, vB; uniform vec2 texelSize;\n';
  const VS = 'precision highp float; attribute vec2 aPosition; varying vec2 vUv, vL, vR, vT, vB; uniform vec2 texelSize;' +
    'void main(){ vUv = aPosition*.5+.5; vL = vUv-vec2(texelSize.x,0.); vR = vUv+vec2(texelSize.x,0.); vT = vUv+vec2(0.,texelSize.y); vB = vUv-vec2(0.,texelSize.y); gl_Position = vec4(aPosition,0.,1.); }';
  const FS = {
    clear: head + 'uniform sampler2D uTexture; uniform float value; void main(){ gl_FragColor = value*texture2D(uTexture,vUv); }',
    splat: head + 'uniform sampler2D uTarget; uniform float aspectRatio; uniform vec3 color; uniform vec2 point; uniform float radius;' +
      'void main(){ vec2 p = vUv-point; p.x *= aspectRatio; vec3 s = exp(-dot(p,p)/radius)*color; gl_FragColor = vec4(texture2D(uTarget,vUv).xyz+s,1.); }',
    advect: head + 'uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 dyeTexelSize; uniform float dt; uniform float dissipation;' +
      'vec4 bilerp(sampler2D s, vec2 uv, vec2 ts){ vec2 st = uv/ts-.5; vec2 i = floor(st); vec2 f = fract(st);' +
      ' vec4 a = texture2D(s,(i+vec2(.5,.5))*ts); vec4 b = texture2D(s,(i+vec2(1.5,.5))*ts); vec4 c = texture2D(s,(i+vec2(.5,1.5))*ts); vec4 d = texture2D(s,(i+vec2(1.5,1.5))*ts);' +
      ' return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }' +
      'void main(){' +
      (linear ? ' vec2 coord = vUv-dt*texture2D(uVelocity,vUv).xy*texelSize; vec4 r = texture2D(uSource,coord);'
              : ' vec2 coord = vUv-dt*bilerp(uVelocity,vUv,texelSize).xy*texelSize; vec4 r = bilerp(uSource,coord,dyeTexelSize);') +
      ' gl_FragColor = r/(1.+dissipation*dt); }',
    divergence: head + 'uniform sampler2D uVelocity; void main(){ float L = texture2D(uVelocity,vL).x; float R = texture2D(uVelocity,vR).x; float T = texture2D(uVelocity,vT).y; float B = texture2D(uVelocity,vB).y;' +
      ' vec2 C = texture2D(uVelocity,vUv).xy; if(vL.x<0.){L=-C.x;} if(vR.x>1.){R=-C.x;} if(vT.y>1.){T=-C.y;} if(vB.y<0.){B=-C.y;} gl_FragColor = vec4(.5*(R-L+T-B),0.,0.,1.); }',
    curl: head + 'uniform sampler2D uVelocity; void main(){ float L = texture2D(uVelocity,vL).y; float R = texture2D(uVelocity,vR).y; float T = texture2D(uVelocity,vT).x; float B = texture2D(uVelocity,vB).x; gl_FragColor = vec4(.5*(R-L-T+B),0.,0.,1.); }',
    vorticity: head + 'uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float curl; uniform float dt;' +
      'void main(){ float L = texture2D(uCurl,vL).x; float R = texture2D(uCurl,vR).x; float T = texture2D(uCurl,vT).x; float B = texture2D(uCurl,vB).x; float C = texture2D(uCurl,vUv).x;' +
      ' vec2 f = .5*vec2(abs(T)-abs(B),abs(R)-abs(L)); f /= length(f)+.0001; f *= curl*C; f.y *= -1.;' +
      ' vec2 v = texture2D(uVelocity,vUv).xy+f*dt; v = min(max(v,-1000.),1000.); gl_FragColor = vec4(v,0.,1.); }',
    pressure: head + 'uniform sampler2D uPressure; uniform sampler2D uDivergence; void main(){ float L = texture2D(uPressure,vL).x; float R = texture2D(uPressure,vR).x; float T = texture2D(uPressure,vT).x; float B = texture2D(uPressure,vB).x;' +
      ' gl_FragColor = vec4((L+R+B+T-texture2D(uDivergence,vUv).x)*.25,0.,0.,1.); }',
    gradient: head + 'uniform sampler2D uPressure; uniform sampler2D uVelocity; void main(){ float L = texture2D(uPressure,vL).x; float R = texture2D(uPressure,vR).x; float T = texture2D(uPressure,vT).x; float B = texture2D(uPressure,vB).x;' +
      ' vec2 v = texture2D(uVelocity,vUv).xy-vec2(R-L,T-B); gl_FragColor = vec4(v,0.,1.); }',
    display: head + 'uniform sampler2D uTexture; void main(){ vec3 c = texture2D(uTexture,vUv).rgb; float a = clamp(max(c.r,max(c.g,c.b))*1.15,0.,.92); gl_FragColor = vec4(min(c,vec3(a)),a); }',
  };

  function shader(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  let vs;
  const progs = {};
  try {
    vs = shader(gl.VERTEX_SHADER, VS);
    for (const k in FS) {
      const p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FS[k]));
      gl.bindAttribLocation(p, 0, 'aPosition'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
      progs[k] = { p, u };
    }
  } catch (e) { return removeAll(); }

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  const use = (k) => { gl.useProgram(progs[k].p); return progs[k].u; };
  function blit(t) {
    if (t) { gl.viewport(0, 0, t.w, t.h); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); }
    else { gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }
  function fbo(w, h) {
    gl.activeTexture(gl.TEXTURE0);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtering);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtering);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, halfType, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo: fb, w, h, tx: 1 / w, ty: 1 / h, attach(id) { gl.activeTexture(gl.TEXTURE0 + id); gl.bindTexture(gl.TEXTURE_2D, tex); return id; } };
  }
  function dbl(w, h) {
    let a = fbo(w, h), b = fbo(w, h);
    return { w, h, tx: 1 / w, ty: 1 / h, get read() { return a; }, get write() { return b; }, swap() { const t = a; a = b; b = t; } };
  }
  const res = (r) => {
    let ar = gl.drawingBufferWidth / gl.drawingBufferHeight; if (ar < 1) ar = 1 / ar;
    const min = Math.round(r), max = Math.round(r * ar);
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? [max, min] : [min, max];
  };

  let dye, vel, div, curlT, pres;
  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
    const [sw, sh] = res(SIM), [dw, dh] = res(DYE);
    dye = dbl(dw, dh); vel = dbl(sw, sh); div = fbo(sw, sh); curlT = fbo(sw, sh); pres = dbl(sw, sh);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { removeAll(); running = false; dead = true; }
  }
  let running = false, dead = false, enabled = localStorage.getItem('as-liquid') !== 'off';
  size();
  if (dead) return;

  const palette = [[0.95, 0.66, 0.23], [0.89, 0.34, 0.18], [0.07, 0.39, 0.42], [0.95, 0.6, 0.55], [0.16, 0.25, 0.45]];
  let ci = 0, colorT = 0;
  const pointer = { x: 0, y: 0, dx: 0, dy: 0, moved: false, has: false };

  function splat(x, y, dx, dy, color) {
    let u = use('splat');
    gl.uniform1i(u.uTarget, vel.read.attach(0));
    gl.uniform1f(u.aspectRatio, canvas.width / canvas.height);
    gl.uniform2f(u.point, x, y);
    gl.uniform3f(u.color, dx, dy, 0);
    const ar = canvas.width / canvas.height;
    gl.uniform1f(u.radius, ar > 1 ? conf.radius * ar : conf.radius);
    blit(vel.write); vel.swap();
    gl.uniform1i(u.uTarget, dye.read.attach(0));
    gl.uniform3f(u.color, color[0], color[1], color[2]);
    blit(dye.write); dye.swap();
  }

  function step(dt) {
    gl.disable(gl.BLEND);
    let u = use('curl');
    gl.uniform2f(u.texelSize, vel.tx, vel.ty); gl.uniform1i(u.uVelocity, vel.read.attach(0)); blit(curlT);
    u = use('vorticity');
    gl.uniform2f(u.texelSize, vel.tx, vel.ty); gl.uniform1i(u.uVelocity, vel.read.attach(0)); gl.uniform1i(u.uCurl, curlT.attach(1));
    gl.uniform1f(u.curl, conf.curl); gl.uniform1f(u.dt, dt); blit(vel.write); vel.swap();
    u = use('divergence');
    gl.uniform2f(u.texelSize, vel.tx, vel.ty); gl.uniform1i(u.uVelocity, vel.read.attach(0)); blit(div);
    u = use('clear');
    gl.uniform1i(u.uTexture, pres.read.attach(0)); gl.uniform1f(u.value, conf.pressure); blit(pres.write); pres.swap();
    u = use('pressure');
    gl.uniform2f(u.texelSize, vel.tx, vel.ty); gl.uniform1i(u.uDivergence, div.attach(0));
    for (let i = 0; i < conf.iters; i++) { gl.uniform1i(u.uPressure, pres.read.attach(1)); blit(pres.write); pres.swap(); }
    u = use('gradient');
    gl.uniform2f(u.texelSize, vel.tx, vel.ty); gl.uniform1i(u.uPressure, pres.read.attach(0)); gl.uniform1i(u.uVelocity, vel.read.attach(1)); blit(vel.write); vel.swap();
    u = use('advect');
    gl.uniform2f(u.texelSize, vel.tx, vel.ty); gl.uniform2f(u.dyeTexelSize, vel.tx, vel.ty);
    const v = vel.read.attach(0); gl.uniform1i(u.uVelocity, v); gl.uniform1i(u.uSource, v);
    gl.uniform1f(u.dt, dt); gl.uniform1f(u.dissipation, conf.velDiss); blit(vel.write); vel.swap();
    gl.uniform2f(u.dyeTexelSize, dye.tx, dye.ty);
    gl.uniform1i(u.uVelocity, vel.read.attach(0)); gl.uniform1i(u.uSource, dye.read.attach(1));
    gl.uniform1f(u.dissipation, conf.dyeDiss); blit(dye.write); dye.swap();
  }

  let last = performance.now(), lastMove = 0;
  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.016666); last = now;
    if (pointer.moved) {
      pointer.moved = false;
      colorT += 1;
      if (colorT % 26 === 0) ci = (ci + 1) % palette.length;
      const c = palette[ci].map((v) => v * 0.17);
      splat(pointer.x, pointer.y, pointer.dx * conf.force, pointer.dy * conf.force, c);
    }
    step(dt);
    use('display'); gl.uniform1i(progs.display.u.uTexture, dye.read.attach(0)); blit(null);
    if (now - lastMove > 4500) { running = false; return; } // rest when the pointer is still
    requestAnimationFrame(frame);
  }
  function wake() { if (!running && enabled && !dead && !document.hidden) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

  window.addEventListener('pointermove', (e) => {
    if (!enabled) return;
    const x = e.clientX / innerWidth, y = 1 - e.clientY / innerHeight;
    if (!pointer.has) { pointer.x = x; pointer.y = y; pointer.has = true; return; }
    const ar = innerWidth / innerHeight;
    pointer.dx = (x - pointer.x) * (ar < 1 ? ar : 1);
    pointer.dy = (y - pointer.y) / (ar > 1 ? ar : 1);
    pointer.x = x; pointer.y = y;
    if (Math.abs(pointer.dx) + Math.abs(pointer.dy) > 0) pointer.moved = true;
    lastMove = performance.now();
    wake();
  }, { passive: true });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(size, 200); });

  const setEnabled = (on) => {
    enabled = on;
    canvas.classList.toggle('is-off', !on);
    if (toggle) { toggle.setAttribute('aria-pressed', on); toggle.textContent = on ? 'On' : 'Off'; }
    localStorage.setItem('as-liquid', on ? 'on' : 'off');
  };
  if (toggle) toggle.addEventListener('click', () => setEnabled(!enabled));
  setEnabled(enabled);
})();
