// The look of the whole game: every lit surface is printed like a 1970s discount circular.
// Two flat inks per colour (full tint and warm shade) with a newsprint dot screen between them,
// and hard-edged cast shadows from one low sun through the store skylights.

import * as THREE from 'three';

const printUniforms = {
  uDotSize: { value: 5.0 },
  uStoreDim: { value: 0.0 },
  uShadeInk: { value: new THREE.Color(0.47, 0.27, 0.22) },
  uDimInk: { value: new THREE.Color(0.42, 0.26, 0.3) },
};

const HALFTONE_HEAD = /* glsl */ `
uniform float uDotSize;
uniform float uStoreDim;
uniform vec3 uShadeInk;
uniform vec3 uDimInk;

// 1.0 where the shade ink lands on paper, for a screen turned 27 degrees off the page.
float newsprintDot(float coverage) {
  mat2 screenTurn = mat2(0.891, -0.454, 0.454, 0.891);
  vec2 cell = fract(screenTurn * gl_FragCoord.xy / uDotSize) - 0.5;
  float reach = sqrt(clamp(coverage, 0.0, 1.0)) * 0.74;
  float edge = 0.75 / uDotSize;
  return 1.0 - smoothstep(reach - edge, reach + edge, length(cell));
}
`;

const HALFTONE_BODY = /* glsl */ `
  float inkBase = max(dot(diffuseColor.rgb, vec3(1.0)), 0.0001);
  float sunlight = dot(reflectedLight.directDiffuse, vec3(1.0)) / inkBase;
  float coverage = 1.0 - smoothstep(0.1, 0.62, sunlight);
  float shade = coverage > 0.96 ? 1.0 : coverage < 0.04 ? 0.0 : newsprintDot(coverage * 0.8);
  vec3 printed = mix(diffuseColor.rgb, diffuseColor.rgb * uShadeInk, shade * 0.82);
  printed = mix(printed, printed * uDimInk, uStoreDim);
  vec3 outgoingLight = printed + totalEmissiveRadiance;
`;

// Lit print material. Takes the usual Lambert parameters (color, map, vertexColors, side...).
export function createPrintMaterial(parameters = {}) {
  const material = new THREE.MeshLambertMaterial(parameters);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, printUniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${HALFTONE_HEAD}\nvoid main() {`)
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        HALFTONE_BODY
      );
  };
  material.customProgramCacheKey = () => 'halftone-print';
  return material;
}

// One sun only: the dot screen reads its strength directly, so never add a second directional light.
export function createSkylightSun(castShadows = true) {
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI);
  sun.castShadow = castShadows;
  sun.shadow.mapSize.set(2048, 2048);
  const reach = 46;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 160 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  return sun;
}

// Keep the shadow window centred ahead of the shopper, snapped to texels so edges never crawl.
export function aimSkylightSun(sun, focusX, focusZ) {
  const texel = 92 / 2048;
  const x = Math.round(focusX / (texel * 16)) * texel * 16;
  const z = Math.round(focusZ / (texel * 16)) * texel * 16;
  sun.target.position.set(x, 0, z);
  sun.position.set(x - 34, 62, z - 22);
  sun.target.updateMatrixWorld();
}

// 0 = shop lights on, 1 = after-hours.
export function setStoreDim(amount) {
  printUniforms.uStoreDim.value = Math.max(0, Math.min(1, amount));
}

export function setPrintDotSize(pixelRatio, viewportHeight) {
  printUniforms.uDotSize.value = Math.max(3.5, (viewportHeight / 800) * 5.0) * pixelRatio;
}
