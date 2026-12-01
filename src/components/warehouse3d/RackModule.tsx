import { memo, useLayoutEffect, useRef } from 'react';
import { InstancedMesh, Object3D } from 'three';
import { WAREHOUSE, WarehouseLayout, Point } from './warehouseLayout';
import type { SceneTheme } from './sceneTheme';

/** One draw call for all uprights and shelves, with variable module heights. */
export const RackModule = memo(function RackModule({ layout, theme }: { layout: WarehouseLayout; theme: SceneTheme }) {
  const ref = useRef<InstancedMesh>(null);
  const pieces: { p: Point; s: Point }[] = [];
  const w = WAREHOUSE;
  for (const m of layout.modules) {
    if (m.floor) continue;
    const [x,,z] = m.position;
    for (const dx of [-w.rackDepth/2,w.rackDepth/2]) for (const dz of [-w.moduleWidth/2,w.moduleWidth/2]) pieces.push({p:[x+dx,m.height/2,z+dz],s:[w.steelThickness,m.height,w.steelThickness]});
    for (const c of m.cells) pieces.push({p:[x,c.position[1]-w.shelfThickness/2,z],s:[w.rackDepth,w.shelfThickness,w.moduleWidth]});
  }
  useLayoutEffect(() => {
    if (!ref.current) return;
    const obj = new Object3D();
    pieces.forEach((p,i) => { obj.position.set(...p.p); obj.scale.set(...p.s); obj.updateMatrix(); ref.current?.setMatrixAt(i,obj.matrix); });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [layout]);
  return <instancedMesh ref={ref} args={[undefined,undefined,pieces.length]}><boxGeometry /><meshStandardMaterial color={theme.steel} metalness={0.6} roughness={0.45} /></instancedMesh>;
}, (a,b) => a.theme===b.theme && a.layout.modules.length===b.layout.modules.length && a.layout.modules.every((m,i)=>{
  const other=b.layout.modules[i];
  return m.id===other.id && m.height===other.height && m.position.every((v,j)=>v===other.position[j]) && m.cells.length===other.cells.length && m.cells.every((c,j)=>c.level===other.cells[j].level);
}));
