import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { Environment, Html, Lightformer, OrbitControls } from '@react-three/drei';
import { Color, InstancedMesh, Mesh, Object3D, Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { RackModule } from './RackModule';
import { FloorZones } from './FloorZones';
import { LayoutCell, Point, WarehouseLayout, WAREHOUSE } from './warehouseLayout';
import { sceneTheme, SceneTheme } from './sceneTheme';

export interface CameraRequest { position: Point; target: Point; serial: number; aerial?: boolean }
interface SceneProps { layout: WarehouseLayout; filterLevel: string; highlight: string | null; request: CameraRequest; reducedMotion: boolean; onSelect: (id:string)=>void }
function cellHeight(c:LayoutCell) { return Math.max(WAREHOUSE.minVolumeHeight,Math.min(WAREHOUSE.maxVolumeHeight,c.location.totalColis/WAREHOUSE.colisCapacity*WAREHOUSE.maxVolumeHeight)); }
function cellSize(c:LayoutCell):Point { return [WAREHOUSE.rackDepth-WAREHOUSE.cellInset,cellHeight(c),WAREHOUSE.moduleWidth-WAREHOUSE.cellInset]; }
function center(c:LayoutCell):Point { return [c.position[0],c.position[1]+cellHeight(c)/2,c.position[2]]; }
function stockColor(c:LayoutCell,t:SceneTheme) { return c.location.totalColis===0?t.empty:c.location.products.some(p=>p.isSplitEntry)?t.split:c.location.totalColis>=5?t.full:c.location.totalColis>=2?t.multiple:t.single; }
const Cells = memo(function Cells({cells,theme,opacity,onHover,onSelect}: {cells:LayoutCell[];theme:SceneTheme;opacity:number;onHover:(c:LayoutCell|null)=>void;onSelect:(id:string)=>void}) {
  const ref=useRef<InstancedMesh>(null);
  useLayoutEffect(()=>{
    const mesh=ref.current;if(!mesh)return;
    const o=new Object3D();
    cells.forEach((c,i)=>{o.position.set(...center(c));o.scale.set(...cellSize(c));o.updateMatrix();mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,new Color(stockColor(c,theme)));});
    mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();
  },[cells,theme]);
  const hit=(e:ThreeEvent<PointerEvent|MouseEvent>)=> e.instanceId===undefined?undefined:cells[e.instanceId];
  if(!cells.length)return null;
  return <instancedMesh ref={ref} args={[undefined,undefined,cells.length]} onPointerOver={e=>{e.stopPropagation();onHover(hit(e)??null);}} onPointerOut={()=>onHover(null)} onClick={e=>{e.stopPropagation();const c=hit(e);if(c)onSelect(c.location.id);}}><boxGeometry/><meshStandardMaterial transparent={opacity<1} opacity={opacity} depthWrite={opacity>0.5} roughness={0.7}/></instancedMesh>;
});
function Labels({cells,theme}:{cells:LayoutCell[];theme:SceneTheme}) {
  const [near,setNear]=useState<LayoutCell[]>([]);
  const last=useRef('');const v=useMemo(()=>new Vector3(),[]);
  useFrame(({camera})=>{
    const nearby=cells.filter(c=>camera.position.distanceTo(v.set(...c.position))<WAREHOUSE.labelDistance);
    const key=nearby.map(c=>c.location.id).join(',');if(last.current!==key){last.current=key;setNear(nearby);}
  });
  return <group>{near.map(c=><Html key={c.location.id} position={[c.position[0]+(c.aisle==='A'||c.aisle==='C'?-1:1)*WAREHOUSE.rackDepth/2,c.position[1]+0.35,c.position[2]]} center distanceFactor={8} zIndexRange={[10,0]}><span className="pointer-events-none whitespace-nowrap rounded border bg-background/90 px-1 text-[11px] font-semibold text-foreground">{c.location.code}{(c.location.requiresForklift||c.level>=2)&&<span className="ml-1 text-warning">●</span>}</span></Html>)}</group>;
}
function Markers({cells,theme}:{cells:LayoutCell[];theme:SceneTheme}) {
  const ref=useRef<InstancedMesh>(null);
  const marked=useMemo(()=>cells.filter(c=>c.location.requiresForklift||c.level>=2),[cells]);
  useLayoutEffect(()=>{const mesh=ref.current;if(!mesh)return;const o=new Object3D();marked.forEach((c,i)=>{o.position.set(c.position[0],c.position[1]+0.18,c.position[2]+WAREHOUSE.moduleWidth/2);o.scale.set(0.11,0.11,0.11);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();},[marked]);
  return <instancedMesh ref={ref} args={[undefined,undefined,marked.length]}><sphereGeometry args={[1,6,4]}/><meshBasicMaterial color={theme.forklift}/></instancedMesh>;
}
function Highlight({cell,theme,reducedMotion}:{cell:LayoutCell;theme:SceneTheme;reducedMotion:boolean}) {
  const ref=useRef<Mesh>(null);const {invalidate}=useThree();
  useFrame(({clock})=>{if(!ref.current)return;const s=reducedMotion?1.06:1.06+Math.sin(clock.elapsedTime*5)*0.025;ref.current.scale.set(s,s,s);if(!reducedMotion)invalidate();});
  return <mesh ref={ref} position={center(cell)}><boxGeometry args={cellSize(cell)}/><meshBasicMaterial color={theme.highlight} transparent opacity={0.75} wireframe/></mesh>;
}
function CameraRig({request,reducedMotion,layout}:{request:CameraRequest;reducedMotion:boolean;layout:WarehouseLayout}) {
  const controls=useRef<OrbitControlsImpl>(null);const {camera,invalidate,size}=useThree();
  const goal=useRef<{p:Vector3;t:Vector3}|null>(null);
  const initialized=useRef(false);
  useEffect(()=>{
    const p=new Vector3(...request.position),t=new Vector3(...request.target);
    if(request.aerial){
      const x=(layout.rackX.A+layout.auxiliaryX-WAREHOUSE.auxiliaryWidth/2)/2;
      const height=Math.max(layout.length,layout.width/(size.width/size.height))/2/Math.tan(48*Math.PI/360)*1.12;
      t.x=x;p.set(x,height,t.z+height*0.02);
    }
    if(reducedMotion||!initialized.current){goal.current=null;camera.position.copy(p);controls.current?.target.copy(t);controls.current?.update();initialized.current=true;}else goal.current={p,t};invalidate();
  },[request,reducedMotion,camera,invalidate,size.width,size.height,layout.length,layout.width]);
  useFrame((_,dt)=>{
    const c=controls.current,g=goal.current;if(!c)return;
    // Clamp pan target as well as polar angle: panning cannot put the eye below the floor.
    c.target.y=Math.max(0,c.target.y);camera.position.y=Math.max(0.3,camera.position.y);
    if(!g)return;
    const alpha=1-Math.exp(-6*Math.min(dt,0.05));camera.position.lerp(g.p,alpha);c.target.lerp(g.t,alpha);c.update();
    if(camera.position.distanceTo(g.p)<0.03){camera.position.copy(g.p);c.target.copy(g.t);goal.current=null;}invalidate();
  });
  return <OrbitControls ref={controls} makeDefault enableDamping={!reducedMotion} minDistance={1} maxDistance={layout.length*2} minPolarAngle={0.02} maxPolarAngle={Math.PI/2-0.015} onStart={()=>{goal.current=null;}}/>;
}
function Ready() { const {gl,invalidate}=useThree();const done=useRef(false);useFrame(()=>{if(!done.current){const wrapper=gl.domElement.closest('[data-warehouse-3d]');if(wrapper){wrapper.setAttribute('data-scene-ready','true');done.current=true;}else invalidate();}});return null; }
function SceneContent(props:SceneProps & {theme:SceneTheme}) {
  const {layout,theme,filterLevel,highlight,onSelect}=props;
  const [hover,setHover]=useState<LayoutCell|null>(null);
  const all=useMemo(()=>[...layout.cells,...layout.zones.map(z=>z.cell)],[layout]);
  const volumes=useMemo(()=>[...layout.cells,...layout.zones.flatMap(z=>{
    if(z.kind!=='rear'||z.cell.location.totalColis===0)return [z.cell];
    const count=Math.min(WAREHOUSE.colisCapacity,Math.max(1,z.cell.location.totalQuantity));
    const columns=Math.max(1,Math.floor(z.size[0]/WAREHOUSE.rackDepth));
    return Array.from({length:count},(_,i)=>({...z.cell,position:[z.cell.position[0]-z.size[0]/2+WAREHOUSE.rackDepth/2+(i%columns)*WAREHOUSE.rackDepth,z.cell.position[1],z.cell.position[2]+(Math.floor(i/columns)-0.5)*WAREHOUSE.moduleWidth/2] as Point}));
  })],[layout]);
  const groups=useMemo(()=>{
    const occupied:LayoutCell[]=[],empty:LayoutCell[]=[],dim:LayoutCell[]=[];
    volumes.forEach(c=>{if(filterLevel!=='all'&&c.location.level_id!==filterLevel)dim.push(c);else if(c.location.totalColis===0)empty.push(c);else occupied.push(c);});return {occupied,empty,dim};
  },[volumes,filterLevel]);
  const selected=all.find(c=>c.location.id===highlight);
  return <>
    <color attach="background" args={[theme.background]}/><ambientLight intensity={0.8}/><directionalLight position={[10,25,8]} intensity={2}/>
    <Environment resolution={64}><Lightformer intensity={2} position={[0,15,0]} rotation={[-Math.PI/2,0,0]} scale={[20,35,1]}/><Lightformer intensity={1} position={[-12,8,-10]} rotation={[0,Math.PI/2,0]} scale={[20,10,1]}/></Environment>
    <FloorZones layout={layout} theme={theme} onSelect={onSelect}/><RackModule layout={layout} theme={theme}/>
    <Cells cells={groups.occupied} theme={theme} opacity={0.9} onHover={setHover} onSelect={onSelect}/><Cells cells={groups.empty} theme={theme} opacity={0.18} onHover={setHover} onSelect={onSelect}/><Cells cells={groups.dim} theme={theme} opacity={0.06} onHover={setHover} onSelect={onSelect}/>
    <Markers cells={all} theme={theme}/><Labels cells={all} theme={theme}/>
    {selected&&<Highlight cell={selected} theme={theme} reducedMotion={props.reducedMotion}/>}
    {hover&&<Html position={center(hover)} center zIndexRange={[30,20]}><div className="pointer-events-none w-52 rounded-md border bg-popover p-3 text-xs text-popover-foreground shadow-md"><strong>{hover.location.code}</strong><p>Rua {hover.location.aisleName??hover.aisle} · {hover.location.levelName??'Chão'}</p><p>{hover.location.totalQuantity} unidades · {hover.location.totalProducts} produtos</p><p>{hover.location.totalColis} entradas</p>{(hover.location.requiresForklift||hover.level>=2)&&<p className="text-warning">Precisa de empilhador</p>}</div></Html>}
    <CameraRig request={props.request} reducedMotion={props.reducedMotion} layout={layout}/><Ready/>
  </>;
}
export default function WarehouseScene(props:SceneProps) {
  const theme=useMemo(()=>sceneTheme(),[]);
  return <Canvas frameloop="demand" dpr={[1,1.5]} camera={{position:props.request.position,fov:48,near:0.1,far:250}} gl={{antialias:true}} fallback={<div className="p-8 text-muted-foreground">O dispositivo não suporta a vista 3D. O Mapa Visual continua disponível.</div>}><SceneContent {...props} theme={theme}/></Canvas>;
}
