// Post-processing: bloom + speed shader (radial blur, chromatic aberration, vignette tint).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const SpeedShader = {
  uniforms: {
    tDiffuse: { value: null },
    uBlur: { value: 0 },
    uCA: { value: 0 },
    uTint: { value: new THREE.Color(0, 0, 0) },
    uTintAmt: { value: 0 },
    uVig: { value: 0.55 },
    uCenter: { value: new THREE.Vector2(0.5, 0.45) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uBlur; uniform float uCA; uniform vec3 uTint; uniform float uTintAmt; uniform float uVig; uniform vec2 uCenter;
    varying vec2 vUv;
    void main(){
      vec2 d = vUv - uCenter; float dist = length(d);
      float amt = uBlur * smoothstep(0.12, 0.75, dist);
      vec3 col = vec3(0.0);
      for (int i = 0; i < 10; i++) {
        float t = float(i) / 9.0;
        vec2 uv = vUv - d * amt * t;
        col.r += texture2D(tDiffuse, uv + d * uCA).r;
        col.g += texture2D(tDiffuse, uv).g;
        col.b += texture2D(tDiffuse, uv - d * uCA).b;
      }
      col /= 10.0;
      float v = smoothstep(0.3, 0.9, dist);
      col *= 1.0 - v * uVig;
      col += uTint * v * uTintAmt;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.render = new RenderPass(scene, camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.85, 0.55, 0.82);
    this.speed = new ShaderPass(SpeedShader);
    this.composer.addPass(this.render);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.speed);
    this.composer.addPass(new OutputPass());
    this.enabled = true;
  }
  set(scene, camera) { this.render.scene = scene; this.render.camera = camera; }
  setSize(w, h) { this.composer.setSize(w, h); }
  setPixelRatio(r) { this.composer.setPixelRatio(r); }
  draw(dt) { this.composer.render(dt); }
}
