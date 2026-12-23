// The look of the whole game: every lit surface is printed like a 1970s discount circular.
// Two flat inks per colour (full tint and warm shade) with a newsprint dot screen between them,
// and hard-edged cast shadows from one low sun through the store skylights.

import * as THREE from 'three';

const printUniforms = {
  uDotSize: { value: 5.0 },
  uStoreDim: { value: 0.0 },
  uShadeInk: { value: new THREE.Color(0.47, 0.27, 0.22) },
  uFarPaper: { value: new THREE.Color(1, 0.9, 0.74) },
  uDimInk: { value: new THREE.Color(0.42, 0.26, 0.3) },
  uBankStart: { value: 0 },
  uBankWidth: { value: 1 },
  uBanksOff: { value: 0 },
};

const HALFTONE_HEAD = /* glsl */ `
uniform float uDotSize;
uniform float uStoreDim;
uniform vec3 uShadeInk;
uniform vec3 uDimInk;
uniform vec3 uFarPaper;
uniform float uBankStart;
uniform float uBankWidth;
uniform float uBanksOff;
varying float vHallX;

// 1.0 where the shade ink lands on paper, for a screen turned 27 degrees off the page.
float newsprintDot(float coverage) {
  mat2 screenTurn = mat2(0.891, -0.454, 0.454, 0.891);
  vec2 cell = fract(screenTurn * gl_FragCoord.xy / uDotSize) - 0.5;
  float reach = sqrt(clamp(coverage, 0.0, 1.0)) * 0.74;
  float edge = 0.75 / uDotSize;
  return 1.0 - smoothstep(reach - edge, reach + edge, length(cell));
}
`;

// Blends the four nearest shadow texels and snaps the result to a clean printed line, about one texel wide.
// Four reads instead of the usual seventeen: the shop floor fills the screen, so this is the dearest line here.
const CRISP_SHADOW = /* glsl */ `
#ifdef USE_SHADOWMAP
float crispShadow(sampler2D map, vec2 size, float strength, float bias, float radius, vec4 coord) {
  vec3 spot = coord.xyz / coord.w;
  if (spot.x <= 0.0 || spot.x >= 1.0 || spot.y <= 0.0 || spot.y >= 1.0 || spot.z > 1.0) return 1.0;
  float depth = spot.z + bias;
  ivec2 last = ivec2(size) - 1;
  vec2 texel = spot.xy * size - 0.5;
  ivec2 corner = max(ivec2(texel), ivec2(0));
  vec2 blend = fract(texel);
  #define LIT_AT(dx, dy) step(depth, unpackRGBAToDepth(texelFetch(map, min(corner + ivec2(dx, dy), last), 0)))
  float lit = mix(mix(LIT_AT(0, 0), LIT_AT(1, 0), blend.x), mix(LIT_AT(0, 1), LIT_AT(1, 1), blend.x), blend.y);
  return smoothstep(0.3, 0.7, lit);
}
#endif
`;

// Turns a flat colour and the sunlight on it (0 to 1) into the printed result. `faded` (0 to 1) lets paper show through.
const PRINT_INK = /* glsl */ `
vec3 printInk(vec3 ink, float sunlight, float faded) {
  float coverage = 1.0 - smoothstep(0.1, 0.62, sunlight);
  float shade = coverage > 0.96 ? 1.0 : coverage < 0.04 ? 0.0 : newsprintDot(coverage * 0.8);
  vec3 printed = mix(ink, ink * uShadeInk, shade * 0.82);
  printed = mix(printed, uFarPaper, faded);
  // The shop lights hang in banks across the hall and go out one bank at a time.
  float bank = floor((vHallX - uBankStart) / uBankWidth);
  return mix(printed, printed * uDimInk, uStoreDim * clamp(uBanksOff - bank, 0.0, 1.0));
}
`;

const PRINT_FUNCTIONS = `${HALFTONE_HEAD}${PRINT_INK}${CRISP_SHADOW}`;

const LIGHTS_WITH_CRISP_SHADOW = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getShadow( directionalShadowMap',
  'crispShadow( directionalShadowMap'
);

// Tells every pixel how far along the hall it stands, for the light banks.
const HALL_POSITION = /* glsl */ `
  #include <project_vertex>
  vec4 hallSpot = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    hallSpot = instanceMatrix * hallSpot;
  #endif
  vHallX = (modelMatrix * hallSpot).x;
`;

const standInHall = (vertexShader) =>
  vertexShader.replace('void main() {', 'varying float vHallX;\nvoid main() {').replace('#include <project_vertex>', HALL_POSITION);

const PRINT_ROUND_SURFACE = /* glsl */ `
  float inkBase = max(dot(diffuseColor.rgb, vec3(1.0)), 0.0001);
  float sunlight = dot(reflectedLight.directDiffuse, vec3(1.0)) / inkBase;
  vec3 outgoingLight = printInk(diffuseColor.rgb, sunlight, 0.0) + totalEmissiveRadiance;
`;

// Lit print material for rounded things. Takes the usual Lambert parameters (color, map, vertexColors, side...).
export function createPrintMaterial(parameters = {}) {
  const material = new THREE.MeshLambertMaterial(parameters);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, printUniforms);
    shader.vertexShader = standInHall(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${PRINT_FUNCTIONS}\nvoid main() {`)
      .replace('#include <lights_fragment_begin>', LIGHTS_WITH_CRISP_SHADOW)
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        PRINT_ROUND_SURFACE
      );
  };
  material.customProgramCacheKey = () => 'halftone-print';
  return material;
}

const SUN_OFFSET = new THREE.Vector3(-34, 62, -22);
const toSun = SUN_OFFSET.clone().normalize();

const FLAT_SUNLIGHT = /* glsl */ `
  #include <beginnormal_vertex>
  vSunlight = max(0.0, dot(normalize(mat3(modelMatrix) * objectNormal), vec3(${toSun.toArray().map((n) => n.toFixed(5)).join(', ')})));
`;

const PRINT_FLAT_SURFACE = /* glsl */ `
uniform vec3 diffuse;
uniform float opacity;
uniform bool receiveShadow;
varying float vSunlight;
#include <common>
#include <packing>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <shadowmap_pars_fragment>
${PRINT_FUNCTIONS}
void main() {
  vec4 diffuseColor = vec4(diffuse, opacity);
  #include <map_fragment>
  #include <color_fragment>
  float sunlight = vSunlight;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    if (receiveShadow) {
      DirectionalLightShadow s = directionalLightShadows[0];
      sunlight *= crispShadow(directionalShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, vDirectionalShadowCoord[0]);
    }
  #endif
  // The shop prints paler with distance; carts and goods never do, so racers stand out from full shelves.
  float metresAway = 1.0 / gl_FragCoord.w;
  vec3 outgoingLight = printInk(diffuseColor.rgb, sunlight, 0.46 * smoothstep(10.0, 60.0, metresAway));
  #include <opaque_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

// The same print for flat faces: the sun is worked out once per corner instead of once per pixel.
// Floors, walls, shelves and signs fill the screen, so this is where a slow graphics chip gets its time back.
export function createFlatPrintMaterial(parameters = {}) {
  const material = new THREE.MeshLambertMaterial(parameters);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, printUniforms);
    shader.vertexShader = standInHall(shader.vertexShader)
      .replace('void main() {', 'varying float vSunlight;\nvoid main() {')
      .replace('#include <beginnormal_vertex>', FLAT_SUNLIGHT);
    shader.fragmentShader = PRINT_FLAT_SURFACE;
  };
  material.customProgramCacheKey = () => 'halftone-flat';
  return material;
}

const SHADOW_REACH = 32;
const SHADOW_MAP_SIZES = Object.freeze({ low: 1024, medium: 1536, high: 2048 });

// One sun only: the dot screen reads its strength directly, so never add a second directional light.
export function createSkylightSun(castShadows = true) {
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI);
  sun.castShadow = castShadows;
  sun.shadow.mapSize.setScalar(SHADOW_MAP_SIZES.high);
  const reach = SHADOW_REACH;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 160 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  return sun;
}

// Smaller shadow sheets for slower graphics chips: the edges get coarser, the shadows stay.
export function setShadowQuality(sun, quality) {
  const size = SHADOW_MAP_SIZES[quality];
  if (sun.shadow.mapSize.x === size) return;
  sun.shadow.mapSize.setScalar(size);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
}

const sunRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_OFFSET).normalize();
const sunUp = new THREE.Vector3().crossVectors(SUN_OFFSET, sunRight).normalize();
const focus = new THREE.Vector3();

// Keep the shadow window centred ahead of the shopper, stepping by whole shadow texels in the sun's own
// plane so printed edges never crawl.
export function aimSkylightSun(sun, focusX, focusZ) {
  focus.set(focusX, 0, focusZ);
  const across = focus.dot(sunRight);
  const up = focus.dot(sunUp);
  const texel = (SHADOW_REACH * 2) / sun.shadow.mapSize.x;
  focus.addScaledVector(sunRight, Math.round(across / texel) * texel - across);
  focus.addScaledVector(sunUp, Math.round(up / texel) * texel - up);
  sun.target.position.copy(focus);
  sun.position.copy(focus).add(SUN_OFFSET);
  sun.target.updateMatrixWorld();
}

// Splits the hall into equal banks of lights along x.
export function layOutLightBanks(startX, bankWidth) {
  printUniforms.uBankStart.value = startX;
  printUniforms.uBankWidth.value = bankWidth;
}

// `banksOff` counts dark banks from the start of the hall (2.5 = two out, the third half way down).
// `depth` runs from 0, no darker, to 1, after-hours.
export function setLightsOut(banksOff, depth) {
  printUniforms.uBanksOff.value = banksOff;
  printUniforms.uStoreDim.value = depth;
}

// The paper that far shelves and walls fade towards.
export function setFarPaper(hex) {
  printUniforms.uFarPaper.value.set(hex);
}

export function setPrintDotSize(pixelRatio, viewportHeight) {
  printUniforms.uDotSize.value = Math.max(3.5, (viewportHeight / 800) * 5.0) * pixelRatio;
}
