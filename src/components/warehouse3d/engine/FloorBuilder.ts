import * as THREE from 'three';
import { WAREHOUSE } from '../warehouseLayout';
import { arrowTexture, floorTextTexture, floorTexture, zebraTexture } from './textures';

export interface WarehouseBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface FloorInput {
  bounds: WarehouseBounds;
  rackX: Record<string, number>;
  aisleLength: number;
  moduleCount: number;
}

export interface FloorMeshes {
  group: THREE.Group;
  setTheme(dark: boolean): void;
  dispose(): void;
}

const WALL = { light: 0xbcc3ca, dark: 0x454c55 };
const SKIRT = { light: 0x8d949c, dark: 0x2f353c };

/** Concrete floor, painted markings, hazard zebra, walls and pillars. */
export function buildFloor(input: FloorInput): FloorMeshes {
  const { bounds, rackX, aisleLength, moduleCount } = input;
  const group = new THREE.Group();
  group.name = 'floor';
  const width = bounds.maxX - bounds.minX;
  const depth = bounds.maxZ - bounds.minZ;
  const centreX = (bounds.minX + bounds.maxX) / 2;
  const centreZ = (bounds.minZ + bounds.maxZ) / 2;
  const height = 6.2;

  const floorMap = floorTexture();
  const floorMaterial = new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.82, metalness: 0.06 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(centreX, 0, centreZ);
  floor.receiveShadow = true;
  group.add(floor);

  const paint = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.9 });
  const painted: THREE.Mesh[] = [];
  const addPaint = (texture: THREE.Texture, w: number, d: number, x: number, z: number, rotation = 0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), paint);
    (mesh.material as THREE.MeshBasicMaterial).map = texture;
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotation;
    mesh.position.set(x, 0.012, z);
    group.add(mesh);
    painted.push(mesh);
    return mesh;
  };

  // Corridor edge lines: A-B on the right, C-D on the left.
  const corridors = [(rackX.A + rackX.B) / 2, (rackX.C + rackX.D) / 2];
  const lineMaterial = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.6, metalness: 0.1 });
  const lines: THREE.Mesh[] = [];
  for (const x of corridors) {
    for (const offset of [-1.25, 1.25]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.12, aisleLength), lineMaterial);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x + offset, 0.008, centreZ);
      line.receiveShadow = true;
      group.add(line);
      lines.push(line);
    }
  }

  // Arrows pointing towards the rear of the warehouse.
  const arrow = arrowTexture();
  for (const x of corridors) {
    for (let z = 0; z > -aisleLength; z -= 9) addPaint(arrow, 0.6, 1.2, x, z - 2);
  }

  // Module numbers painted in the corridors.
  const numbers: THREE.Texture[] = [];
  for (let n = 1; n <= Math.max(1, moduleCount); n++) {
    const texture = floorTextTexture(String(n), '#f2c200');
    numbers.push(texture);
    for (const x of corridors) addPaint(texture, 1.5, 0.75, x, -(n - 1) * WAREHOUSE.moduleWidth);
  }

  // Hazard zebra at the rack heads (front and rear).
  const zebra = zebraTexture();
  const zebraMaterial = new THREE.MeshStandardMaterial({ map: zebra, roughness: 0.7, metalness: 0.05 });
  for (const x of corridors) {
    for (const z of [1.9, -aisleLength + 0.6]) {
      const band = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.8), zebraMaterial);
      band.rotation.x = -Math.PI / 2;
      band.position.set(x, 0.014, z);
      group.add(band);
    }
  }

  // Yellow head protections at both ends of every rack row.
  const guardMaterial = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.55, metalness: 0.25 });
  const guards: THREE.Mesh[] = [];
  const guardGeometry = new THREE.CylinderGeometry(0.09, 0.11, 0.85, 12);
  for (const [letter, x] of Object.entries(rackX)) {
    void letter;
    for (const z of [WAREHOUSE.moduleWidth / 2, -aisleLength]) {
      for (const offset of [-0.45, 0.45]) {
        const post = new THREE.Mesh(guardGeometry, guardMaterial);
        post.position.set(x + offset, 0.42, z);
        post.castShadow = true;
        group.add(post);
        guards.push(post);
      }
    }
  }

  // Walls, skirting and pillars.
  const wallMaterial = new THREE.MeshStandardMaterial({ color: WALL.light, roughness: 0.92, metalness: 0.02 });
  const skirtMaterial = new THREE.MeshStandardMaterial({ color: SKIRT.light, roughness: 0.85, metalness: 0.05 });
  const wallMeshes: THREE.Mesh[] = [];
  const addWall = (w: number, d: number, x: number, z: number) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), wallMaterial);
    wall.position.set(x, height / 2, z);
    wall.receiveShadow = true;
    wall.castShadow = true;
    group.add(wall);
    wallMeshes.push(wall);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.18, d + 0.06), skirtMaterial);
    skirt.position.set(x, 0.09, z);
    skirt.receiveShadow = true;
    group.add(skirt);
    wallMeshes.push(skirt);
  };
  addWall(0.25, depth, bounds.maxX, centreZ);
  addWall(0.25, depth, bounds.minX, centreZ);
  addWall(width, 0.25, centreX, bounds.minZ);
  // Front wall leaves a wide dock opening.
  addWall(width / 2 - 3.2, 0.25, centreX - width / 4 - 1.6, bounds.maxZ);
  addWall(width / 2 - 3.2, 0.25, centreX + width / 4 + 1.6, bounds.maxZ);

  const pillarMaterial = new THREE.MeshStandardMaterial({ color: 0x9aa1a9, roughness: 0.8, metalness: 0.1 });
  for (const x of [bounds.minX + 0.35, bounds.maxX - 0.35]) {
    for (let z = bounds.maxZ - 4; z > bounds.minZ + 3; z -= 12) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.4, height, 0.4), pillarMaterial);
      pillar.position.set(x, height / 2, z);
      pillar.castShadow = true;
      group.add(pillar);
    }
  }

  return {
    group,
    setTheme(dark) {
      wallMaterial.color.setHex(dark ? WALL.dark : WALL.light);
      skirtMaterial.color.setHex(dark ? SKIRT.dark : SKIRT.light);
      floorMaterial.color.setHex(dark ? 0x767c83 : 0xffffff);
    },
    dispose() {
      for (const child of group.children) (child as THREE.Mesh).geometry?.dispose?.();
      floorMaterial.dispose();
      paint.dispose();
      lineMaterial.dispose();
      zebraMaterial.dispose();
      guardMaterial.dispose();
      wallMaterial.dispose();
      skirtMaterial.dispose();
      pillarMaterial.dispose();
      floorMap.dispose();
      arrow.dispose();
      zebra.dispose();
      for (const texture of numbers) texture.dispose();
    },
  };
}
