import * as THREE from 'three';
import type { WarehouseBounds } from './FloorBuilder';

export interface PropMeshes {
  group: THREE.Group;
  dispose(): void;
}

/** Dock portal and a decorative forklift: both are simple volumes, no external models. */
export function buildProps(bounds: WarehouseBounds, rackX: Record<string, number>): PropMeshes {
  const group = new THREE.Group();
  group.name = 'props';
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const keep = <T extends THREE.BufferGeometry>(geometry: T) => (geometries.push(geometry), geometry);
  const keepMaterial = <T extends THREE.Material>(material: T) => (materials.push(material), material);

  const steel = keepMaterial(new THREE.MeshStandardMaterial({ color: 0x6f767e, roughness: 0.6, metalness: 0.45 }));
  const yellow = keepMaterial(new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.55, metalness: 0.3 }));
  const dark = keepMaterial(new THREE.MeshStandardMaterial({ color: 0x2a2f35, roughness: 0.8, metalness: 0.2 }));

  // Dock portal in front of the right-hand rack row.
  const columnGeometry = keep(new THREE.BoxGeometry(0.3, 4.6, 0.3));
  const beamGeometry = keep(new THREE.BoxGeometry(5.4, 0.34, 0.4));
  const x = rackX.A;
  for (const offset of [-2.5, 2.5]) {
    const column = new THREE.Mesh(columnGeometry, steel);
    column.position.set(x, 2.3, bounds.maxZ - 0.6 + offset * 0 + (offset < 0 ? -0.0 : 0));
    column.position.z = bounds.maxZ - 0.6 + (offset < 0 ? -2.5 : 2.5);
    column.castShadow = true;
    group.add(column);
  }
  const lintel = new THREE.Mesh(beamGeometry, steel);
  lintel.position.set(x, 4.5, bounds.maxZ - 0.6);
  lintel.rotation.y = Math.PI / 2;
  lintel.castShadow = true;
  group.add(lintel);

  // Decorative forklift parked near the dock.
  const body = new THREE.Mesh(keep(new THREE.BoxGeometry(1.1, 0.55, 1.9)), yellow);
  body.position.set(x - 1.9, 0.42, bounds.maxZ - 2.6);
  body.castShadow = true;
  group.add(body);
  const mast = new THREE.Mesh(keep(new THREE.BoxGeometry(0.16, 2.1, 0.16)), steel);
  mast.position.set(x - 1.9, 1.1, bounds.maxZ - 3.6);
  mast.castShadow = true;
  group.add(mast);
  const forkGeometry = keep(new THREE.BoxGeometry(0.22, 0.08, 1.0));
  for (const offset of [-0.32, 0.32]) {
    const fork = new THREE.Mesh(forkGeometry, steel);
    fork.position.set(x - 1.9 + offset, 0.12, bounds.maxZ - 4.1);
    group.add(fork);
  }
  const tyreGeometry = keep(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 16));
  for (const [dx, dz] of [[-0.5, 0.6], [0.5, 0.6], [-0.5, -0.6], [0.5, -0.6]]) {
    const tyre = new THREE.Mesh(tyreGeometry, dark);
    tyre.rotation.z = Math.PI / 2;
    tyre.position.set(x - 1.9 + dx, 0.3, bounds.maxZ - 2.6 + dz);
    group.add(tyre);
  }

  return {
    group,
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
