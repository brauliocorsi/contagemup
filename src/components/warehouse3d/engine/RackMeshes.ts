import * as THREE from 'three';
import { WAREHOUSE } from '../warehouseLayout';

export interface RackModuleInput {
  id: string;
  position: [number, number, number];
  height: number;
  levels: number[];
  facing: 1 | -1;
}

interface Item {
  moduleId: string;
  matrix: THREE.Matrix4;
}

export interface RackMeshes {
  group: THREE.Group;
  setOccluded(ids: Set<string>): void;
  setTheme(dark: boolean): void;
  dispose(): void;
}

const STEEL = { light: 0x3b5d8f, dark: 0x4b78b3 };
const BEAM = { light: 0xe0802a, dark: 0xf08a2a };
const DECK = { light: 0x8d949c, dark: 0x6f767e };

/** One InstancedMesh per part type: the whole rack structure is five draw calls. */
class Batch {
  mesh: THREE.InstancedMesh;
  items: Item[];
  private material: THREE.MeshStandardMaterial;

  constructor(geometry: THREE.BufferGeometry, color: number, metalness: number, roughness: number, items: Item[]) {
    this.items = items;
    this.material = new THREE.MeshStandardMaterial({ color, metalness, roughness });
    this.mesh = new THREE.InstancedMesh(geometry, this.material, Math.max(1, items.length));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.count = items.length;
    this.write(new Set());
  }

  write(occluded: Set<string>) {
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    this.items.forEach((item, i) => {
      this.mesh.setMatrixAt(i, occluded.has(item.moduleId) ? hidden : item.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }

  setColor(color: number) {
    this.material.color.setHex(color);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}

export function buildRackMeshes(modules: RackModuleInput[]): RackMeshes {
  const uprights: Item[] = [];
  const beams: Item[] = [];
  const decks: Item[] = [];
  const braces: Item[] = [];
  const feet: Item[] = [];
  const dummy = new THREE.Object3D();
  const push = (list: Item[], moduleId: string) => {
    dummy.updateMatrix();
    list.push({ moduleId, matrix: dummy.matrix.clone() });
  };

  const halfD = WAREHOUSE.rackDepth / 2;
  const halfW = WAREHOUSE.moduleWidth / 2;

  for (const module of modules) {
    const [x, , z] = module.position;
    const height = Math.max(0.4, module.height);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = x + sx * (halfD - 0.06);
        const pz = z + sz * (halfW - 0.06);
        dummy.position.set(px, height / 2, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, height, 1);
        push(uprights, module.id);
        dummy.position.set(px, 0.02, pz);
        dummy.scale.set(1, 1, 1);
        push(feet, module.id);
      }
    }

    for (const level of module.levels) {
      const y = (Math.max(1, level) - 1) * WAREHOUSE.levelHeight;
      dummy.position.set(x, y + 0.03, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      push(decks, module.id);
      for (const sx of [-1, 1]) {
        dummy.position.set(x + sx * (halfD - 0.05), y + 0.12, z);
        push(beams, module.id);
      }
    }

    const backX = x - module.facing * (halfD - 0.03);
    const span = WAREHOUSE.moduleWidth - 0.24;
    const length = Math.hypot(span, height);
    const angle = Math.atan2(span, height);
    for (const sign of [-1, 1]) {
      dummy.position.set(backX, height / 2, z);
      dummy.rotation.set(sign * angle, 0, 0);
      dummy.scale.set(1, length, 1);
      push(braces, module.id);
    }
  }

  const uprightGeometry = new THREE.BoxGeometry(0.09, 1, 0.09);
  const beamGeometry = new THREE.BoxGeometry(0.1, 0.13, WAREHOUSE.moduleWidth - 0.1);
  const deckGeometry = new THREE.BoxGeometry(WAREHOUSE.rackDepth - 0.1, 0.05, WAREHOUSE.moduleWidth - 0.12);
  const braceGeometry = new THREE.BoxGeometry(0.04, 1, 0.04);
  const footGeometry = new THREE.BoxGeometry(0.26, 0.04, 0.26);

  const batches = [
    new Batch(uprightGeometry, STEEL.light, 0.55, 0.45, uprights),
    new Batch(beamGeometry, BEAM.light, 0.5, 0.5, beams),
    new Batch(deckGeometry, DECK.light, 0.3, 0.75, decks),
    new Batch(braceGeometry, STEEL.light, 0.55, 0.5, braces),
    new Batch(footGeometry, 0x5a6068, 0.6, 0.6, feet),
  ];

  const group = new THREE.Group();
  group.name = 'racks';
  for (const batch of batches) group.add(batch.mesh);

  return {
    group,
    setOccluded(ids) {
      for (const batch of batches) batch.write(ids);
    },
    setTheme(dark) {
      batches[0].setColor(dark ? STEEL.dark : STEEL.light);
      batches[1].setColor(dark ? BEAM.dark : BEAM.light);
      batches[2].setColor(dark ? DECK.dark : DECK.light);
      batches[3].setColor(dark ? STEEL.dark : STEEL.light);
    },
    dispose() {
      for (const batch of batches) batch.dispose();
    },
  };
}
