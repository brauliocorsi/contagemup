import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { WAREHOUSE } from '../warehouseLayout';
import { buildFloor, type FloorMeshes, type WarehouseBounds } from './FloorBuilder';
import { buildZones, type ZoneMeshes, type ZonePlacement } from './ZoneBuilder';
import { buildRackMeshes, type RackMeshes, type RackModuleInput } from './RackMeshes';
import { buildCellMeshes, type CellMeshes, type CellMeshInput } from './CellMeshes';
import { makeFaceLabel, makeLabelSprite, disposeLabel } from './Labels';
import { buildProps, type PropMeshes } from './Props';
import { OrbitRig } from './OrbitRig';
import { WalkRig, type Obstacle } from './WalkRig';
import type { CellVisual, EngineEvents, EngineHandle, ViewMode, ViewPreset, ZoneVisual } from '../types';
import type { WarehouseLayout } from '../warehouseLayout';

export interface EngineOptions {
  events: EngineEvents;
  reducedMotion: boolean;
  isMobile: boolean;
  dark: boolean;
}

const FACING: Record<string, 1 | -1> = { A: -1, B: 1, C: -1, D: 1 };
const DIM = new THREE.Color('#8f979f');

/** Imperative three.js warehouse: the scene only redraws when something changed. */
export class WarehouseEngine implements EngineHandle {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private rig: OrbitRig;
  private walk: WalkRig | null = null;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private bounds: WarehouseBounds = { minX: -14, maxX: 7, minZ: -34, maxZ: 7 };
  private floor: FloorMeshes | null = null;
  private zones: ZoneMeshes | null = null;
  private racks: RackMeshes | null = null;
  private cells: CellMeshes | null = null;
  private props: PropMeshes | null = null;
  private labelGroup = new THREE.Group();
  private labelSprites = new Map<string, THREE.Sprite>();
  private faceLabel: THREE.Mesh | null = null;
  private highlightGroup = new THREE.Group();
  private highlightMeshes: THREE.Mesh[] = [];
  private zonePlacement = new Map<string, ZonePlacement>();
  private cellById = new Map<string, CellVisual>();
  private zoneById = new Map<string, ZoneVisual>();
  private colors: Record<string, string | null> = {};
  private levelFilter: number | null = null;
  private labelsVisible = false;
  private selected: string | null = null;
  private mode: ViewMode = 'orbit';
  private needsRender = true;
  private clock = new THREE.Clock();
  private frame = 0;
  private resizeObserver: ResizeObserver;
  private sheetPx = 0;
  private layoutSignature = '';
  private hasPositioned = false;
  private readySent = false;
  private disposed = false;

  constructor(private container: HTMLElement, private options: EngineOptions) {
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    this.renderer = new THREE.WebGLRenderer({ antialias: !options.isMobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.isMobile ? 1.6 : 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 400);
    this.scene.add(this.labelGroup, this.highlightGroup);

    const environment = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = environment.fromScene(room, 0.04).texture;
    room.dispose?.();
    environment.dispose();

    this.applyTheme(this.options.dark);

    this.rig = new OrbitRig(this.camera, this.renderer.domElement, this.bounds, options.reducedMotion, this.markDirty);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    window.addEventListener('pointerup', this.onPointerUp, true);
    window.addEventListener('dblclick', this.onDoubleClick);

    this.loop();
  }

  private markDirty = () => {
    this.needsRender = true;
  };

  private applyTheme(dark: boolean) {
    this.scene.background = new THREE.Color(dark ? '#171b20' : '#e8ecef');
    this.scene.fog = new THREE.Fog(dark ? '#171b20' : '#e8ecef', 60, 190);
    this.racks?.setTheme(dark);
    this.floor?.setTheme(dark);
    this.needsRender = true;
  }

  private resize() {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Portrait phones need a wider field so the warehouse fits across.
    this.camera.fov = width / height < 0.75 ? 74 : width / height < 1.1 ? 64 : 55;
    if (this.sheetPx) this.camera.setViewOffset(width, height, 0, 0, width, Math.max(120, height - this.sheetPx));
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.needsRender = true;
  }

  setSheetOpen(open: boolean) {
    const height = this.container.clientHeight || 1;
    this.sheetPx = open ? Math.round(height * (this.options.isMobile ? 0.42 : 0)) : 0;
    this.resize();
  }

  // ---------------------------------------------------------------- data

  setData(cells: CellVisual[], zones: ZoneVisual[], layout: WarehouseLayout) {
    this.cellById = new Map(cells.map(c => [c.id, c]));
    this.zoneById = new Map(zones.map(z => [z.id, z]));

    const maxX = layout.rackX.A + WAREHOUSE.rackDepth / 2 + WAREHOUSE.margin;
    const minX = layout.auxiliaryX - WAREHOUSE.auxiliaryWidth / 2 - WAREHOUSE.margin;
    const maxZ = WAREHOUSE.entranceDepth + 1.5;
    const minZ = -(layout.length - WAREHOUSE.entranceDepth);
    this.bounds = { minX, maxX, minZ, maxZ };
    this.rig.bounds = this.bounds;

    const signature = layout.modules.map(m => `${m.id}:${m.height.toFixed(2)}`).join('|');
    if (signature !== this.layoutSignature) {
      this.layoutSignature = signature;
      this.hasPositioned = false;
      this.buildStatic(layout);
    }

    this.buildCells(cells, zones, layout);
    this.buildLabels(cells);
    if (!this.hasPositioned) {
      this.hasPositioned = true;
      this.rig.home({
      theta: 0.62,
      phi: 0.92,
      radius: Math.min(46, Math.max(24, (maxZ - minZ) * 0.62)),
        target: new THREE.Vector3((minX + maxX) / 2, 1.6, (minZ + maxZ) / 2),
      });
    }
    this.needsRender = true;
  }

  private buildStatic(layout: WarehouseLayout) {
    this.floor?.dispose();
    this.racks?.dispose();
    this.props?.dispose();
    this.floor = null;
    this.racks = null;
    this.props = null;

    const modules: RackModuleInput[] = layout.modules
      .filter(m => !m.floor && m.height > 0)
      .map(m => ({
        id: m.id,
        position: m.position,
        height: m.height,
        levels: [...new Set(m.cells.map(c => c.level))].sort((a, b) => a - b),
        facing: FACING[m.aisle] ?? -1,
      }));

    const moduleCount = Math.max(...Object.keys(FACING).map(letter => layout.modules.filter(m => m.aisle === letter).length), 1);
    this.floor = buildFloor({
      bounds: this.bounds,
      rackX: layout.rackX,
      aisleLength: Math.abs(this.bounds.minZ) + Math.abs(this.bounds.maxZ),
      moduleCount,
    });
    this.scene.add(this.floor.group);

    this.racks = buildRackMeshes(modules);
    this.scene.add(this.racks.group);

    this.props = buildProps(this.bounds, layout.rackX);
    this.scene.add(this.props.group);
  }

  private placeZones(zones: ZoneVisual[], layout: WarehouseLayout): ZonePlacement[] {
    const placements: ZonePlacement[] = [];
    const entrance = zones.filter(z => z.kind === 'entrance').sort((a, b) => order(a.code) - order(b.code));
    let x = layout.rackX.A;
    for (const zone of entrance) {
      const width = Math.max(2.5, zone.size[0]);
      const depth = Math.max(2.5, zone.size[1]);
      placements.push({ id: zone.id, code: zone.code, kind: 'entrance', x: x - width / 2, z: WAREHOUSE.entranceDepth / 2, width, depth, units: zone.units, occupied: zone.occupied });
      x -= width + 1.1;
    }

    const auxiliary = zones.filter(z => z.kind === 'auxiliary');
    let row = 0;
    for (const zone of auxiliary) {
      const width = Math.max(2.4, zone.size[0]);
      const depth = Math.max(2.4, zone.size[1]);
      const side = row % 2 === 0 ? -1 : 1;
      placements.push({
        id: zone.id,
        code: zone.code,
        kind: 'auxiliary',
        x: layout.auxiliaryX + side * (width / 2 + 0.15),
        z: 1.5 - Math.floor(row / 2) * (depth + 0.9),
        width,
        depth,
        units: zone.units,
        occupied: zone.occupied,
      });
      row++;
    }

    for (const zone of zones.filter(z => z.kind === 'rear')) {
      const width = Math.max(6, zone.size[0]);
      const depth = Math.max(3, zone.size[1]);
      placements.push({
        id: zone.id,
        code: zone.code,
        kind: 'rear',
        x: (layout.rackX.A + layout.rackX.D) / 2,
        z: this.bounds.minZ + depth / 2 + 0.4,
        width,
        depth,
        units: zone.units,
        occupied: zone.occupied,
      });
    }
    return placements;
  }

  private buildCells(cells: CellVisual[], zones: ZoneVisual[], layout: WarehouseLayout) {
    this.cells?.dispose();
    this.zones?.dispose();
    this.cells = null;
    this.zones = null;

    const inputs: CellMeshInput[] = cells.map(cell => ({
      id: cell.id,
      position: cell.position,
      size: cell.size,
      occupied: cell.occupied,
      volume: this.volumeFor(cell),
      color: cell.color,
    }));
    this.cells = buildCellMeshes(inputs);
    this.scene.add(this.cells.group);

    const placements = this.placeZones(zones, layout);
    this.zonePlacement = new Map(placements.map(p => [p.id, p]));
    this.zones = buildZones(placements);
    this.scene.add(this.zones.group);
  }

  private volumeFor(cell: CellVisual) {
    const fill = Math.min(1, cell.units / WAREHOUSE.colisCapacity);
    return WAREHOUSE.minVolumeHeight + fill * (WAREHOUSE.maxVolumeHeight - WAREHOUSE.minVolumeHeight);
  }

  private buildLabels(cells: CellVisual[]) {
    for (const sprite of this.labelSprites.values()) {
      this.labelGroup.remove(sprite);
      disposeLabel(sprite as unknown as THREE.Object3D);
    }
    this.labelSprites.clear();
    for (const cell of cells) {
      const sprite = makeLabelSprite(cell.code, cell.level > 0 ? 0.55 : 0.7);
      const facing = FACING[cell.aisle] ?? -1;
      sprite.position.set(
        cell.position[0] + facing * (WAREHOUSE.rackDepth / 2 + 0.12),
        cell.position[1] + (cell.level > 0 ? 0.35 : 0.45),
        cell.position[2],
      );
      sprite.visible = false;
      sprite.userData.cellId = cell.id;
      this.labelGroup.add(sprite);
      this.labelSprites.set(cell.id, sprite);
    }
  }

  // ------------------------------------------------------------- styling

  setColors(colors: Record<string, string | null>) {
    this.colors = colors;
    this.applyColors();
  }

  private applyColors() {
    if (!this.cells) return;
    const out: Record<string, string | null> = {};
    for (const [id, cell] of this.cellById) {
      const base = this.colors[id] ?? cell.color;
      if (base == null) {
        out[id] = null;
        continue;
      }
      const color = new THREE.Color(base);
      if (this.levelFilter != null && cell.level !== this.levelFilter && cell.level > 0) color.lerp(DIM, 0.78);
      out[id] = `#${color.getHexString()}`;
    }
    this.cells.setColors(out);
    this.needsRender = true;
  }

  setLevelFilter(level: number | null) {
    this.levelFilter = level;
    this.applyColors();
  }

  setLabelsVisible(visible: boolean) {
    this.labelsVisible = visible;
    this.needsRender = true;
  }

  setHighlight(ids: string[]) {
    for (const mesh of this.highlightMeshes) {
      this.highlightGroup.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.highlightMeshes = [];
    for (const id of ids) {
      const cell = this.cellById.get(id) ?? this.zoneById.get(id);
      if (!cell) continue;
      const size = 'size' in cell && cell.size.length === 3 ? (cell as CellVisual).size : [ (cell as ZoneVisual).size[0], 1.2, (cell as ZoneVisual).size[1] ];
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size[0] + 0.16, Math.max(0.5, size[1] + 0.2), size[2] + 0.16),
        new THREE.MeshBasicMaterial({ color: '#f2c200', wireframe: true, transparent: true, opacity: 0.9, depthTest: false }),
      );
      mesh.position.set(cell.position[0], cell.position[1] + Math.max(0.35, size[1] / 2), cell.position[2]);
      mesh.renderOrder = 9;
      mesh.userData.cellId = id;
      this.highlightGroup.add(mesh);
      this.highlightMeshes.push(mesh);
    }
    this.needsRender = true;
  }

  // -------------------------------------------------------------- camera

  private targetFor(cell: CellVisual | ZoneVisual): THREE.Vector3 {
    return new THREE.Vector3(cell.position[0], cell.position[1] + 0.6, cell.position[2]);
  }

  flyTo(cellId: string) {
    const cell = this.cellById.get(cellId) ?? this.zoneById.get(cellId);
    if (!cell) return;
    const placement = this.zonePlacement.get(cellId);
    const isZone = placement != null;
    const radius = isZone ? 12 : 9;
    this.select(cellId);
    this.rig.flyTo({ target: this.targetFor(cell), radius, phi: 0.95 }, 1);
    if (this.mode === 'walk') this.walk?.walkTo(new THREE.Vector3(cell.position[0], 1.62, cell.position[2] + 2.5));
  }

  flyToPoint(point: [number, number, number]) {
    this.rig.flyTo({ target: new THREE.Vector3(point[0], Math.max(0.4, point[1]), point[2]), radius: Math.min(this.rig.radius, 18) }, 0.8);
  }

  setView(preset: ViewPreset) {
    const centre = (this.bounds.minX + this.bounds.maxX) / 2;
    const depth = (this.bounds.minZ + this.bounds.maxZ) / 2;
    const corridor = (this.rackAisleX('A') + this.rackAisleX('B')) / 2;
    const corridorCd = (this.rackAisleX('C') + this.rackAisleX('D')) / 2;
    const zoneTarget = (code: string) => {
      const zone = [...this.zonePlacement.values()].find(z => z.code === code);
      return zone ? new THREE.Vector3(zone.x, 0.6, zone.z) : null;
    };
    const presets: Record<ViewPreset, Partial<{ theta: number; phi: number; radius: number; target: THREE.Vector3 }>> = {
      perspective: { theta: 0.62, phi: 0.92, radius: 34, target: new THREE.Vector3(centre, 1.6, depth) },
      aerial: { theta: 0, phi: 0.1, radius: Math.max(38, (this.bounds.maxZ - this.bounds.minZ) * 0.75), target: new THREE.Vector3(centre, 0, depth) },
      'aisle-ab': { theta: 0, phi: 1.32, radius: 24, target: new THREE.Vector3(corridor, 1.4, depth) },
      'aisle-cd': { theta: 0, phi: 1.32, radius: 24, target: new THREE.Vector3(corridorCd, 1.4, depth) },
      entrance: { theta: Math.PI, phi: 1.15, radius: 20, target: new THREE.Vector3(centre, 1.2, this.bounds.maxZ - 4) },
      'zone-e': { theta: 0.2, phi: 1.05, radius: 16, target: zoneTarget('ZONA-E') ?? new THREE.Vector3(centre, 0.6, this.bounds.maxZ - 6) },
      conference: { theta: 0.1, phi: 1.05, radius: 16, target: zoneTarget('CONF') ?? new THREE.Vector3(centre, 0.6, this.bounds.maxZ - 6) },
      'zone-s': { theta: 0, phi: 0.95, radius: 22, target: zoneTarget('ZONA-S') ?? new THREE.Vector3(centre, 0.6, this.bounds.minZ + 4) },
    };
    this.mode = 'orbit';
    this.rig.flyTo(presets[preset] ?? presets.perspective, 1);
    this.options.events.onModeChange('orbit');
  }

  private rackAisleX(letter: string) {
    const modules = [...this.cellById.values()].filter(c => c.aisle === letter);
    if (!modules.length) return 0;
    return modules[0].position[0];
  }

  zoomBy(factor: number) {
    this.rig.zoomBy(factor);
  }

  rotateBy(radians: number) {
    this.rig.rotateBy(radians);
  }

  toggleAerial() {
    this.rig.setAerial(!this.rig.isAerial());
  }

  home() {
    if (this.mode === 'walk') this.exitWalk();
    this.select(null);
    this.rig.home({
      theta: 0.62,
      phi: 0.92,
      radius: Math.min(46, Math.max(24, (this.bounds.maxZ - this.bounds.minZ) * 0.62)),
      target: new THREE.Vector3((this.bounds.minX + this.bounds.maxX) / 2, 1.6, (this.bounds.minZ + this.bounds.maxZ) / 2),
    });
  }

  // ------------------------------------------------------------ rack mode

  enterRack(moduleId: string, level: number | null) {
    const cell = [...this.cellById.values()].find(c => c.id === moduleId) ?? this.cellById.get(moduleId);
    const target = cell ?? null;
    if (!target) return;
    const facing = FACING[target.aisle] ?? -1;
    this.mode = 'rack';
    this.select(target.id);
    this.rig.flyTo(
      {
        target: this.targetFor(target),
        radius: 7.5,
        phi: 1.25,
        theta: facing === -1 ? Math.PI / 2 : -Math.PI / 2,
      },
      0.9,
    );
    this.setLevelFilter(level);
    this.options.events.onModeChange('rack');
  }

  setRackLevel(level: number | null) {
    this.setLevelFilter(level);
  }

  stepRackModule(delta: number) {
    const selected = this.selected ? this.cellById.get(this.selected) : null;
    if (!selected) return;
    const next = selected.moduleIndex + delta;
    const candidate = [...this.cellById.values()].find(
      c => c.aisle === selected.aisle && c.moduleIndex === next && c.level === selected.level,
    );
    if (candidate) this.enterRack(candidate.id, this.levelFilter);
  }

  exitRack() {
    this.mode = 'orbit';
    this.setLevelFilter(null);
    this.rig.flyTo({ radius: 26, phi: 0.95 }, 0.8);
    this.options.events.onModeChange('orbit');
  }

  // ------------------------------------------------------------ walk mode

  enterWalk() {
    if (this.walk) return;
    const obstacles: Obstacle[] = [];
    for (const cell of this.cellById.values()) {
      if (cell.level === 0) continue;
      obstacles.push({
        minX: cell.position[0] - WAREHOUSE.rackDepth / 2,
        maxX: cell.position[0] + WAREHOUSE.rackDepth / 2,
        minZ: cell.position[2] - WAREHOUSE.moduleWidth / 2,
        maxZ: cell.position[2] + WAREHOUSE.moduleWidth / 2,
      });
    }
    const merged = mergeObstacles(obstacles);
    this.walk = new WalkRig(this.camera, this.renderer.domElement, merged, this.bounds, this.markDirty);
    const start = new THREE.Vector3((this.bounds.minX + this.bounds.maxX) / 2, 1.62, this.bounds.maxZ - 3);
    const selected = this.selected ? this.cellById.get(this.selected) : null;
    if (selected) {
      const facing = FACING[selected.aisle] ?? -1;
      const corridor = selected.aisle === 'A' || selected.aisle === 'B'
        ? (this.rackAisleX('A') + this.rackAisleX('B')) / 2
        : (this.rackAisleX('C') + this.rackAisleX('D')) / 2;
      this.walk.teleport(new THREE.Vector3(corridor, 1.62, selected.position[2]), new THREE.Vector3(selected.position[0] + facing, 1.62, selected.position[2]));
    } else {
      this.walk.teleport(start);
    }
    this.mode = 'walk';
    this.options.events.onModeChange('walk');
    this.needsRender = true;
  }

  exitWalk() {
    if (!this.walk) return;
    const position = this.walk.position.clone();
    this.walk.dispose();
    this.walk = null;
    this.mode = 'orbit';
    this.rig.flyTo({ target: new THREE.Vector3(position.x, 1.6, position.z), radius: 16, phi: 1.05 }, 0.9);
    this.options.events.onModeChange('orbit');
  }

  walkTo(point: [number, number, number]) {
    this.walk?.walkTo(new THREE.Vector3(point[0], 1.62, point[2]));
  }

  setJoystick(vector: { x: number; y: number } | null) {
    this.walk?.setJoystick(vector);
  }

  // ------------------------------------------------------------- picking

  private pick(event: PointerEvent): { id: string; point: THREE.Vector3 } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets: THREE.Object3D[] = [];
    if (this.cells) targets.push(...this.cells.group.children);
    if (this.zones) targets.push(...this.zones.group.children);
    const hits = this.raycaster.intersectObjects(targets, false);
    for (const hit of hits) {
      const fromUserData = (hit.object as THREE.Mesh).userData?.cellId as string | undefined;
      if (fromUserData) return { id: fromUserData, point: hit.point };
      const instanceId = hit.instanceId;
      if (instanceId != null && this.cells) {
        const id = this.cells.resolve(hit.object, instanceId);
        if (id) return { id, point: hit.point };
      }
    }
    return null;
  }

  private onPointerUp = (event: PointerEvent) => {
    if (event.button !== 0 || this.disposed || event.target !== this.renderer.domElement) return;
    if (Math.abs(event.movementX) + Math.abs(event.movementY) > 4) return;
    const hit = this.pick(event);
    if (!hit) {
      if (this.mode === 'walk') {
        const point = this.groundPoint(event);
        if (point) {
          this.walkTo([point.x, 0, point.z]);
          this.options.events.onFloorPick([point.x, 0, point.z]);
        }
      } else {
        this.select(null);
        this.options.events.onPick(null, null);
      }
      return;
    }
    this.select(hit.id);
    this.options.events.onPick(hit.id, { x: event.clientX, y: event.clientY });
    if (this.mode === 'walk') this.walk?.walkTo(new THREE.Vector3(hit.point.x, 1.62, hit.point.z));
  };

  private onDoubleClick = (event: MouseEvent) => {
    if (event.target !== this.renderer.domElement) return;
    const hit = this.pick(event as unknown as PointerEvent);
    if (!hit) {
      const point = this.groundPoint(event as unknown as PointerEvent);
      if (point && this.mode !== 'walk') this.flyToPoint([point.x, 0, point.z]);
      return;
    }
    const cell = this.cellById.get(hit.id);
    if (cell && cell.level > 0) this.enterRack(cell.id, cell.level);
    else this.flyTo(hit.id);
  };

  private groundPoint(event: PointerEvent): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const point = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, point) ? point : null;
  }

  select(cellId: string | null) {
    if (this.selected === cellId) return;
    this.selected = cellId;
    if (this.faceLabel) {
      this.labelGroup.remove(this.faceLabel);
      disposeLabel(this.faceLabel as unknown as THREE.Object3D);
      this.faceLabel = null;
    }
    const cell = cellId ? this.cellById.get(cellId) : null;
    if (cell) {
      const facing = FACING[cell.aisle] ?? -1;
      const label = makeFaceLabel(cell.code, 1.15);
      label.position.set(cell.position[0] + facing * (WAREHOUSE.rackDepth / 2 + 0.16), cell.position[1] + 0.55, cell.position[2]);
      label.rotation.y = facing === -1 ? -Math.PI / 2 : Math.PI / 2;
      this.labelGroup.add(label);
      this.faceLabel = label;
    }
    this.updateOcclusion();
    this.needsRender = true;
  }

  /** Racks between the camera and the selection stop blocking the view. */
  private updateOcclusion() {
    if (!this.racks) return;
    const cell = this.selected ? this.cellById.get(this.selected) : null;
    if (!cell) {
      this.racks.setOccluded(new Set());
      return;
    }
    const from = new THREE.Vector2(this.camera.position.x, this.camera.position.z);
    const to = new THREE.Vector2(cell.position[0], cell.position[2]);
    const occluded = new Set<string>();
    for (const [id, value] of this.cellById) {
      void id;
      if (value.id === cell.id || value.level === 0) continue;
      const centre = new THREE.Vector2(value.position[0], value.position[2]);
      const along = centre.clone().sub(from);
      const span = to.clone().sub(from);
      const length = span.lengthSq();
      if (length < 1e-6) continue;
      const t = THREE.MathUtils.clamp(along.dot(span) / length, 0, 1);
      const closest = from.clone().addScaledVector(span, t);
      if (closest.distanceTo(centre) < Math.max(WAREHOUSE.rackDepth, 1.2) && t > 0.06 && t < 0.94) {
        occluded.add(`${value.aisle}-${value.moduleIndex}`);
      }
    }
    this.racks.setOccluded(occluded);
  }

  // -------------------------------------------------------------- loop

  private loop = () => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    let moving = false;
    if (this.mode === 'walk' && this.walk) moving = this.walk.update(dt) || moving;
    else moving = this.rig.update(dt) || moving;

    if (this.highlightMeshes.length) {
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 260);
      for (const mesh of this.highlightMeshes) (mesh.material as THREE.MeshBasicMaterial).opacity = pulse;
      moving = true;
    }

    this.updateLabelVisibility();

    if (moving || this.needsRender) {
      this.renderer.render(this.scene, this.camera);
      this.needsRender = false;
      if (!this.readySent && this.cellById.size > 0) {
        this.readySent = true;
        this.options.events.onReady();
      }
    }
  };

  private updateLabelVisibility() {
    const limit = this.labelsVisible ? Infinity : WAREHOUSE.labelDistance;
    const show = this.labelsVisible || this.rig.radius < WAREHOUSE.labelDistance * 2.4;
    let shown = 0;
    for (const [id, sprite] of this.labelSprites) {
      const cell = this.cellById.get(id);
      if (!cell) continue;
      const distance = this.camera.position.distanceTo(new THREE.Vector3(cell.position[0], cell.position[1], cell.position[2]));
      const visible = show && (this.labelsVisible || distance < limit) && shown < 56;
      if (visible) shown++;
      if (sprite.visible !== visible) {
        sprite.visible = visible;
        this.needsRender = true;
      }
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    window.removeEventListener('pointerup', this.onPointerUp, true);
    window.removeEventListener('dblclick', this.onDoubleClick);
    this.rig.dispose();
    this.walk?.dispose();
    this.floor?.dispose();
    this.racks?.dispose();
    this.cells?.dispose();
    this.zones?.dispose();
    this.props?.dispose();
    for (const sprite of this.labelSprites.values()) disposeLabel(sprite as unknown as THREE.Object3D);
    disposeLabel(this.faceLabel as unknown as THREE.Object3D);
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function order(code: string) {
  if (code === 'CAIS DESCARGA') return 0;
  if (code === 'CONF') return 1;
  return 2;
}

/** Collapses per-cell boxes into one AABB per rack run to keep collision cheap. */
function mergeObstacles(obstacles: Obstacle[]): Obstacle[] {
  const byColumn = new Map<string, Obstacle>();
  for (const obstacle of obstacles) {
    const key = `${obstacle.minX.toFixed(2)}|${obstacle.maxX.toFixed(2)}`;
    const current = byColumn.get(key);
    if (!current) byColumn.set(key, { ...obstacle });
    else {
      current.minZ = Math.min(current.minZ, obstacle.minZ);
      current.maxZ = Math.max(current.maxZ, obstacle.maxZ);
    }
  }
  return [...byColumn.values()];
}
