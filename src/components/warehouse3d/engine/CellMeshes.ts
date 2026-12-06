import * as THREE from 'three';
import { cardboardTexture, woodTexture } from './textures';

export interface CellMeshInput {
  id: string;
  /** Bottom centre of the cell, in metres. */
  position: [number, number, number];
  size: [number, number, number];
  occupied: boolean;
  /** Height of the load volume in metres. */
  volume: number;
  color: string | null;
}

export interface CellMeshes {
  group: THREE.Group;
  setColors(colors: Record<string, string | null>): void;
  setVisible(visibleIds: Set<string> | null): void;
  /** Maps a raycast hit on an instanced mesh back to the location id. */
  resolve(object: THREE.Object3D, instanceId: number): string | null;
  dispose(): void;
}

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

class InstanceBatch {
  mesh: THREE.InstancedMesh;
  material: THREE.MeshStandardMaterial;
  index = new Map<string, number>();
  items: { id: string; matrix: THREE.Matrix4 }[] = [];

  constructor(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, count: number) {
    this.material = material;
    this.mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  add(id: string, matrix: THREE.Matrix4) {
    this.index.set(id, this.items.length);
    this.items.push({ id, matrix });
    this.mesh.count = this.items.length;
  }

  idAt(instanceId: number): string | null {
    return this.items[instanceId]?.id ?? null;
  }

  write(occluded: Set<string> | null) {
    this.items.forEach((item, i) => {
      this.mesh.setMatrixAt(i, occluded && !occluded.has(item.id) ? HIDDEN : item.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }
}

/** Pallets, cardboard volumes and faint shells for the empty cells. */
export function buildCellMeshes(inputs: CellMeshInput[]): CellMeshes {
  const cardboard = cardboardTexture();
  const wood = woodTexture();

  const palletMaterial = new THREE.MeshStandardMaterial({ map: wood, color: 0xffffff, roughness: 0.85, metalness: 0.05 });
  const volumeMaterial = new THREE.MeshStandardMaterial({ map: cardboard, color: 0xffffff, roughness: 0.78, metalness: 0.02 });
  const emptyMaterial = new THREE.MeshStandardMaterial({
    color: 0xb9c2cb,
    transparent: true,
    opacity: 0.1,
    roughness: 0.9,
    metalness: 0,
    depthWrite: false,
  });

  const pallets = new InstanceBatch(new THREE.BoxGeometry(1, 1, 1), palletMaterial, inputs.length);
  const volumes = new InstanceBatch(new THREE.BoxGeometry(1, 1, 1), volumeMaterial, inputs.length);
  const empties = new InstanceBatch(new THREE.BoxGeometry(1, 1, 1), emptyMaterial, inputs.length);

  const dummy = new THREE.Object3D();
  for (const input of inputs) {
    const [x, y, z] = input.position;
    const [w, , d] = input.size;

    dummy.position.set(x, y + 0.055, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(Math.min(1.2, w - 0.1), 0.11, Math.min(1.0, d - 0.1));
    dummy.updateMatrix();
    pallets.add(input.id, dummy.matrix.clone());

    if (input.occupied) {
      const height = Math.max(0.14, input.volume);
      dummy.position.set(x, y + 0.11 + height / 2, z);
      dummy.scale.set(Math.min(1.15, w - 0.16), height, Math.min(0.95, d - 0.18));
      dummy.updateMatrix();
      volumes.add(input.id, dummy.matrix.clone());
    } else {
      dummy.position.set(x, y + Math.max(0.2, input.size[1] / 2), z);
      dummy.scale.set(w - 0.12, Math.max(0.22, input.size[1] - 0.12), d - 0.12);
      dummy.updateMatrix();
      empties.add(input.id, dummy.matrix.clone());
    }
  }

  pallets.write(null);
  volumes.write(null);
  empties.write(null);

  const applyColors = (colors: Record<string, string | null>) => {
    const color = new THREE.Color();
    for (const [id, i] of volumes.index) {
      const value = colors[id];
      color.set(value ?? '#8d949c');
      volumes.mesh.setColorAt(i, color);
    }
    if (volumes.mesh.instanceColor) volumes.mesh.instanceColor.needsUpdate = true;
  };
  applyColors(Object.fromEntries(inputs.map(i => [i.id, i.color])));

  const group = new THREE.Group();
  group.name = 'cells';
  group.add(pallets.mesh, volumes.mesh, empties.mesh);

  return {
    group,
    setColors: applyColors,
    resolve(object, instanceId) {
      const batch = [pallets, volumes, empties].find(b => b.mesh === object);
      return batch ? batch.idAt(instanceId) : null;
    },
    setVisible(visibleIds) {
      const set = visibleIds ?? new Set([...pallets.index.keys(), ...volumes.index.keys(), ...empties.index.keys()]);
      pallets.write(set);
      volumes.write(set);
      empties.write(set);
    },
    dispose() {
      for (const batch of [pallets, volumes, empties]) {
        batch.mesh.geometry.dispose();
        batch.mesh.dispose();
      }
      palletMaterial.dispose();
      volumeMaterial.dispose();
      emptyMaterial.dispose();
      cardboard.dispose();
      wood.dispose();
    },
  };
}
