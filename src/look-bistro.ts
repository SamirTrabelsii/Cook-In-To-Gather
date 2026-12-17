import * as THREE from 'three';
import './look-bistro.css';
import { LOOK } from './level';
import { LEVELS } from './levels';

/**
 * TRIAL LOOK, turned on with ?look=bistro: "cozy bistro" (warm evening light, calmer colours,
 * a serif for titles). Only for comparing with the toybox look; nothing here is final.
 */
const FLOORS = {
  home: { floorA: 0xd6c2a4, floorB: 0xcbb393, wall: 0xe6d9c3 }, // warm stone
  italy: { floorA: 0xc89474, floorB: 0xbd876a, wall: 0xe8d6bd }, // terracotta
  japan: { floorA: 0xd8c09a, floorB: 0xcfb58e, wall: 0xe4dccd }, // light wood, paper walls
} as const;

export function useBistroLook(renderer: THREE.WebGLRenderer, scene: THREE.Scene, hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight): void {
  document.documentElement.classList.add('bistro');
  // Golden late-afternoon light, lower and warmer, softer fill.
  renderer.toneMappingExposure = 0.92;
  scene.background = new THREE.Color(0xd9c4a6);
  hemi.color.setHex(0xffe1bd);
  hemi.groundColor.setHex(0x5f5236);
  hemi.intensity = 1.15;
  sun.color.setHex(0xffc58a);
  sun.intensity = 2.9;
  sun.position.set(-10, 10, 5);
  // Olive grass instead of bright lawn green; muted floors per chapter.
  LOOK.ground = 0x7d8a52;
  for (const def of LEVELS) def.theme = { ...FLOORS[def.chapter] };
}
