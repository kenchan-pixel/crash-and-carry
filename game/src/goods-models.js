// Goods and hazards placed in the shop. A good is only a stand-in here: goods-crowd.js draws every
// visible stand-in of the same kind in one go, wherever it sits (floor, basket, or flying).

import * as THREE from 'three';
import { GOODS_CATALOG } from './tuning.js';
import { addInkOutline, getToyMaterial } from './ink-outline.js';
import { buildFlourCloud, buildOilPuddle, buildPaperTrail, buildSuctionWhirl, buildTvBrackets } from './goods-shapes.js';
import { createPeaSpillMesh } from './pea-spill-model.js';

const hazardGeometries = new Map();

export function createGoodMesh(goodId, { golden = false, withPriceTag = false, scale = 1 } = {}) {
  const standIn = new THREE.Group();
  standIn.name = `good_${goodId}`;
  standIn.scale.setScalar(scale);
  standIn.userData.good = { goodId: GOODS_CATALOG[goodId].id, golden: Boolean(golden), onFloor: withPriceTag };
  return standIn;
}

function createOutlinedToy(name, buildGeometry, dissolves = false) {
  if (!hazardGeometries.has(name)) hazardGeometries.set(name, buildGeometry());
  const toy = new THREE.Mesh(hazardGeometries.get(name), getToyMaterial({ dissolves }));
  addInkOutline(toy, { dissolves });
  return toy;
}

// What a rival carries breaks up near the camera with the rest of their cart (`inRivalCart`).
export function createHazardMesh(kind, { inRivalCart = false } = {}) {
  if (kind === 'oil') return createOutlinedToy('oil-puddle', buildOilPuddle);
  if (kind === 'flour') return createOutlinedToy('flour-cloud', buildFlourCloud);
  if (kind === 'tp') return createOutlinedToy('paper-trail', buildPaperTrail);
  if (kind === 'peas') return createPeaSpillMesh();
  if (kind === 'vacuum') return createOutlinedToy('suction-whirl', buildSuctionWhirl, inRivalCart);

  const hazard = new THREE.Group();
  if (kind === 'tv') {
    const tv = createGoodMesh('tv', { scale: 1.35 });
    tv.userData.good.inRivalCart = inRivalCart;
    hazard.add(tv, createOutlinedToy('tv-brackets', buildTvBrackets, inRivalCart));
    return hazard;
  }
  // Rolls about its own middle, not about the floor it touches
  const thrown = createGoodMesh(kind, { scale: 1.5 });
  thrown.userData.good.thrown = true;
  hazard.add(thrown);
  return hazard;
}
