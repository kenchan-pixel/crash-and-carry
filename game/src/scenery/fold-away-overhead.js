// Hanging signs fold away just before the top of the picture would cut them off, whichever camera looks on.

// `material` must belong to signs modelled around their own origin; `halfHeight` is half a sign's height.
export function foldAwayOverhead(material, halfHeight) {
  const earlierPatch = material.onBeforeCompile;
  const earlierKey = material.customProgramCacheKey();
  const signHalfHeight = { value: halfHeight }; // a uniform, so every size of sign shares one shader
  material.onBeforeCompile = (shader, renderer) => {
    earlierPatch.call(material, shader, renderer);
    shader.uniforms.uSignHalfHeight = signHalfHeight;
    shader.vertexShader = `uniform float uSignHalfHeight;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 signTop = projectionMatrix * viewMatrix * vec4(modelMatrix[3].xyz + vec3(0.0, uSignHalfHeight, 0.0), 1.0);
      float roomAbove = 1.0 - signTop.y / max(signTop.w, 0.01);
      transformed *= signTop.w > 0.0 ? smoothstep(0.01, 0.12, roomAbove) : 0.0;`
    );
  };
  material.customProgramCacheKey = () => `${earlierKey}-folding`;
  return material;
}
