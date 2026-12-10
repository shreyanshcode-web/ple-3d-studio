/**
 * Clean-room GPU Post-Processing & Shading Utilities inspired by:
 *  - AMD FidelityFX Contrast Adaptive Sharpening (RCAS ShaderPass)
 *  - NVIDIA DLSS Dynamic Resolution Scaling + Physical Clearcoat Materials
 *  - Unreal Engine Lumen Procedural Studio IBL + CAE Stress Heatmap ramp
 */

import * as THREE from "three";

/**
 * AMD FidelityFX RCAS-inspired 5-tap GLSL Contrast-Adaptive Sharpening Shader.
 */
export const AMDRCASShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uSharpness: { value: 0.45 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform float uSharpness;
    varying vec2 vUv;

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uSharpness <= 0.01) {
        gl_FragColor = vec4(c, 1.0);
        return;
      }
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexelSize.y)).rgb;
      vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, uTexelSize.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(uTexelSize.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, vUv - vec2(uTexelSize.x, 0.0)).rgb;

      float ln = luma(n);
      float ls = luma(s);
      float le = luma(e);
      float lw = luma(w);
      float lc = luma(c);

      float maxL = max(max(ln, ls), max(le, max(lw, lc)));
      float minL = min(min(ln, ls), min(le, min(lw, lc)));
      float contrast = maxL - minL;

      // Adaptive weight suppresses haloing on flat regions or extreme edges (FidelityFX RCAS curve)
      float wAmp = clamp(min(minL, 1.0 - maxL) / max(maxL, 1e-4), 0.0, 1.0);
      float k = -uSharpness * 0.22 * wAmp * (1.0 - smoothstep(0.35, 0.9, contrast));

      vec3 sharpened = (c + k * (n + s + e + w)) / max(1e-4, 1.0 + 4.0 * k);
      gl_FragColor = vec4(clamp(sharpened, 0.0, 1.0), 1.0);
    }
  `,
};

/**
 * Map structural CAE stress intensity (kPa) onto an engineering rainbow/heatmap color.
 */
export function stressKpaToColorHex(stressKpa, maxScaleKpa = 650) {
  const t = Math.max(0, Math.min(1, stressKpa / Math.max(10, maxScaleKpa)));
  const color = new THREE.Color();
  if (t < 0.25) {
    color.setHSL(0.58 - (t / 0.25) * 0.14, 0.85, 0.48); // Blue -> Cyan-Green
  } else if (t < 0.65) {
    color.setHSL(0.44 - ((t - 0.25) / 0.40) * 0.30, 0.90, 0.50); // Green -> Amber
  } else {
    color.setHSL(0.14 * (1 - (t - 0.65) / 0.35), 0.95, 0.50); // Amber -> Crimson Red
  }
  return color.getHex();
}
