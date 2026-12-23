// The hall every race is seen in: renderer, camera and the department that is standing in it right now.

import * as THREE from 'three';
import { createCircuit } from './circuits/index.js';
import { setPrintDotSize } from './halftone-print.js';
import { buildStoreScenery } from './store-scenery.js';
import { HEX } from './tuning.js';

const SHARPNESS = Object.freeze({ low: 0.75, medium: 1.25, high: 2 });

function disposeObject3D(root) {
  if (!root) return;
  const disposedGeos = new Set();
  const disposedMats = new Set();
  const disposedTexs = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !obj.userData?.shared && !disposedGeos.has(obj.geometry)) {
      obj.geometry.dispose();
      disposedGeos.add(obj.geometry);
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      if (!m || m.userData?.shared || disposedMats.has(m)) continue;
      if (m.map && !m.map.userData?.shared && !disposedTexs.has(m.map)) {
        m.map.dispose();
        disposedTexs.add(m.map);
      }
      m.dispose();
      disposedMats.add(m);
    }
  });
}

export function createStoreHall(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(HEX.paper, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(HEX.paper);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 320);

  let openKey = '';
  let circuit = null;
  let scenery = null;
  let quality = 'high';

  // Clears the hall and dresses it for another department, unless that one is already standing.
  function open(circuitId = 'fresh-hall', reverse = false) {
    const key = `${circuitId}:${reverse ? 'rev' : 'fwd'}`;
    if (key !== openKey) {
      if (scenery) {
        scene.remove(scenery.root);
        disposeObject3D(scenery.root);
      }
      circuit = createCircuit(circuitId, { reverse });
      scenery = buildStoreScenery(scene, circuit);
      scenery.setQuality(quality);
      openKey = key;
    }
    return { circuit, scenery };
  }

  // Fits the picture to the window. `paceScale` below 1 trades sharpness for frame rate on slow chips.
  function setPrint(printQuality, paceScale) {
    quality = printQuality;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SHARPNESS[quality] ?? SHARPNESS.high) * paceScale);
    scenery.setQuality(quality);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    setPrintDotSize(renderer.getPixelRatio(), window.innerHeight);
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.updateProjectionMatrix();
  }

  return { renderer, scene, camera, open, setPrint };
}
