import * as THREE from 'three';
import { floorTextTexture } from './textures';

export interface ZonePlacement {
  id: string;
  code: string;
  kind: 'rear' | 'entrance' | 'auxiliary';
  x: number;
  z: number;
  width: number;
  depth: number;
  units: number;
  occupied: boolean;
}

export interface ZoneMeshes {
  group: THREE.Group;
  dispose(): void;
}

const ZONE_COLORS: Record<string, number> = {
  'CAIS DESCARGA': 0xe0802a,
  CONF: 0x2f6fd6,
  'ZONA-E': 0x8d949c,
  'ZONA-S': 0x2f9e5b,
  QUARENTENA: 0xc0262d,
  'QUARENTENA-DEV': 0xd7263d,
};

const colorFor = (code: string) =>
  ZONE_COLORS[code] ?? (code.startsWith('BAL') ? 0x8a6339 : 0x6f767e);

/** Floor tiles with their name, the load stacks and the sofas of ZONA-S. */
export function buildZones(placements: ZonePlacement[]): ZoneMeshes {
  const group = new THREE.Group();
  group.name = 'zones';
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const keep = <T extends THREE.BufferGeometry>(geometry: T) => (geometries.push(geometry), geometry);
  const keepMaterial = <T extends THREE.Material>(material: T) => (materials.push(material), material);

  for (const zone of placements) {
    const color = colorFor(zone.code);
    const tileMaterial = keepMaterial(
      new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.34, roughness: 0.9, metalness: 0.02, depthWrite: false }),
    );
    const tile = new THREE.Mesh(keep(new THREE.PlaneGeometry(zone.width, zone.depth)), tileMaterial);
    tile.rotation.x = -Math.PI / 2;
    tile.position.set(zone.x, 0.02, zone.z);
    tile.receiveShadow = true;
    tile.userData.cellId = zone.id;
    group.add(tile);

    const border = keepMaterial(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
    const frame = new THREE.Mesh(keep(new THREE.PlaneGeometry(zone.width, zone.depth)), border);
    (frame.material as THREE.MeshBasicMaterial).map = (() => {
      const texture = floorTextTexture('', '#000000');
      textures.push(texture);
      return texture;
    })();
    frame.visible = false;
    group.add(frame);

    const label = floorTextTexture(zone.code, '#16202b');
    textures.push(label);
    const labelMaterial = keepMaterial(new THREE.MeshBasicMaterial({ map: label, transparent: true, depthWrite: false }));
    const labelMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(Math.min(zone.width - 0.4, 4.6), Math.min(zone.depth - 0.4, 2.3))), labelMaterial);
    labelMesh.rotation.x = -Math.PI / 2;
    labelMesh.position.set(zone.x, 0.03, zone.z + Math.min(0.9, zone.depth / 2 - 0.6));
    group.add(labelMesh);

    if (!zone.occupied) continue;

    if (zone.code === 'ZONA-S') {
      const count = Math.max(1, Math.min(6, Math.round(zone.units / 2)));
      const fabric = keepMaterial(new THREE.MeshStandardMaterial({ color: 0x4d5a6b, roughness: 0.95, metalness: 0 }));
      const seatGeometry = keep(new THREE.BoxGeometry(2.1, 0.42, 0.95));
      const backGeometry = keep(new THREE.BoxGeometry(2.1, 0.55, 0.22));
      for (let i = 0; i < count; i++) {
        const x = zone.x - (count - 1) * 1.2 + i * 2.4;
        const seat = new THREE.Mesh(seatGeometry, fabric);
        seat.position.set(x, 0.21, zone.z + 0.3);
        seat.castShadow = true;
        seat.receiveShadow = true;
        seat.userData.cellId = zone.id;
        group.add(seat);
        const back = new THREE.Mesh(backGeometry, fabric);
        back.position.set(x, 0.6, zone.z + 0.72);
        back.castShadow = true;
        back.userData.cellId = zone.id;
        group.add(back);
      }
      continue;
    }

    const cardboard = keepMaterial(new THREE.MeshStandardMaterial({ color: 0xb98a58, roughness: 0.8, metalness: 0.02 }));
    const stackCount = Math.max(1, Math.min(8, Math.round(zone.units / 3)));
    const boxGeometry = keep(new THREE.BoxGeometry(1, 1, 1));
    for (let i = 0; i < stackCount; i++) {
      const column = i % 4;
      const row = Math.floor(i / 4);
      const height = 0.5 + ((i * 37) % 60) / 100;
      const box = new THREE.Mesh(boxGeometry, cardboard);
      box.scale.set(0.95, height, 0.95);
      box.position.set(
        zone.x - Math.min(zone.width / 2 - 0.8, 1.6) + column * 1.05,
        height / 2,
        zone.z - Math.min(zone.depth / 2 - 0.8, 0.9) + row * 1.05,
      );
      box.castShadow = true;
      box.receiveShadow = true;
      box.userData.cellId = zone.id;
      group.add(box);
    }
  }

  return {
    group,
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
    },
  };
}
