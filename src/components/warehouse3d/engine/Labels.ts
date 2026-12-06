import * as THREE from 'three';
import { labelTexture } from './textures';

/** Small legible code label that always faces the camera. */
export function makeLabelSprite(code: string, scale = 0.62): THREE.Sprite {
  const texture = labelTexture(code);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scale * 2, scale, 1);
  sprite.renderOrder = 6;
  sprite.userData.texture = texture;
  return sprite;
}

/** Big label plate that sits on the pick face of a cell. */
export function makeFaceLabel(code: string, width = 1.05): THREE.Mesh {
  const texture = labelTexture(code);
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 2), material);
  mesh.renderOrder = 7;
  mesh.userData.texture = texture;
  return mesh;
}

export function disposeLabel(object: THREE.Object3D | null | undefined) {
  if (!object) return;
  const holder = object as THREE.Mesh & { material?: THREE.Material | THREE.Material[] };
  const texture = holder.userData?.texture as THREE.Texture | undefined;
  const material = holder.material;
  if (Array.isArray(material)) for (const item of material) item.dispose();
  else material?.dispose();
  holder.geometry?.dispose?.();
  texture?.dispose();
}
