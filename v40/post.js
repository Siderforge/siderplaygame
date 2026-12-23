// 후처리: HDR로 그린 뒤 번짐, 색 보정, 비네트, 살짝 선명하게. '가볍게'와 휴대폰에서는 쓰지 않습니다.
import * as THREE from '../lib/three.module.js';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const mk = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: 'varying vec2 u;' + frag, depthTest: false, depthWrite: false, toneMapped: false });
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.tri.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.tri);
    const T = () => ({ value: null }), o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true }); this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, o)); this.ups = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(4, 4, o));
    this.pre = mk('uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0.);float w=0.;for(int i=0;i<4;i++){vec2 o=vec2(float(i%2)-.5,float(i/2)-.5)*px*2.;vec3 s=min(texture2D(t,u+o).rgb,vec3(12.));float k=1./(1.+max(s.r,max(s.g,s.b)));c+=s*k;w+=k;}c/=w;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.15,2.6,l),1.);}', { t: T(), px: { value: new THREE.Vector2() } });
    this.down = mk('uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,u).rgb*4.;c+=texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/8.,1.);}', { t: T(), px: { value: new THREE.Vector2() } });
    this.up = mk('uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float w=float((2-abs(x))*(2-abs(y)));c+=texture2D(t,u+vec2(x,y)*px).rgb*w;}gl_FragColor=vec4(texture2D(b,u).rgb+c/16.*.85,1.);}', { t: T(), b: T(), px: { value: new THREE.Vector2() } });
    this.fin = mk(`uniform sampler2D t,b;uniform vec2 px;uniform float ex,time,hurt;
      vec3 aces(vec3 v){v*=ex/.6;mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);v=A*v;vec3 a=v*(v+.0245786)-.000090537,c=v*(.983729*v+.4329510)+.238081;return clamp(B*(a/c),0.,1.);}
      void main(){vec3 c=texture2D(t,u).rgb;vec3 n=texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb;c=max(c*1.32-min(n,vec3(16.))*.08,c*.75);c+=texture2D(b,u).rgb*.13;
      c=aces(c);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.1);c+=(vec3(-.012,.0,.022)*(1.-smoothstep(0.,.45,l))+vec3(.016,.006,-.012)*smoothstep(.5,1.,l));c=mix(c,c*c*(3.-2.*c),.16);
      vec2 q=u-.5;c*=1.-dot(q,q)*.42;c=pow(max(c,0.),vec3(1./2.2));c+=(fract(sin(dot(u*913.+time,vec2(12.9898,78.233)))*43758.5)-.5)/170.;gl_FragColor=vec4(c,1.);}`, { t: T(), b: T(), px: { value: new THREE.Vector2() }, ex: { value: 1 }, time: { value: 0 } });
  }
  size(w, h) { if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.main.setSize(w, h); let a = w, b = h; this.mips.forEach((m, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); m.setSize(a, b); if (i < 4) this.ups[i].setSize(a, b); }); }
  pass(m, out) { this.tri.material = m; this.r.setRenderTarget(out); this.r.render(this.s, this.cam); }
  finish(ex, t) {
    const { pre, down, up, fin, mips, ups } = this; pre.uniforms.t.value = this.main.texture; pre.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(pre, mips[0]);
    for (let i = 1; i < 5; i++) { down.uniforms.t.value = mips[i - 1].texture; down.uniforms.px.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); this.pass(down, mips[i]); }
    let last = mips[4]; for (let i = 3; i >= 0; i--) { up.uniforms.t.value = last.texture; up.uniforms.b.value = mips[i].texture; up.uniforms.px.value.set(1 / last.width, 1 / last.height); this.pass(up, ups[i]); last = ups[i]; }
    fin.uniforms.t.value = this.main.texture; fin.uniforms.b.value = last.texture; fin.uniforms.px.value.set(1 / this.w, 1 / this.h); fin.uniforms.ex.value = ex; fin.uniforms.time.value = t % 7; this.pass(fin, null);
  }
}
