import { useEffect, useMemo } from 'react';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { WAREHOUSE, WarehouseLayout } from './warehouseLayout';
import type { SceneTheme } from './sceneTheme';

export function GroundLabel({ text, position, width = 2.5, theme }: { text: string; position: [number,number,number]; width?: number; theme: SceneTheme }) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas'); c.width=512; c.height=128;
    const ctx = c.getContext('2d');
    if (ctx) { ctx.fillStyle=theme.text; ctx.font='bold 60px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(text,256,64,500); }
    const t = new CanvasTexture(c); t.colorSpace=SRGBColorSpace; return t;
  },[text,theme.text]);
  useEffect(() => () => texture.dispose(),[texture]);
  return <mesh position={position} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[width,width/4]} /><meshBasicMaterial map={texture} transparent depthWrite={false} /></mesh>;
}
export function FloorZones({layout,theme,onSelect}: {layout: WarehouseLayout; theme:SceneTheme; onSelect:(id:string)=>void}) {
  const texture = useMemo(() => {
    const c=document.createElement('canvas'); c.width=256;c.height=256;
    const ctx=c.getContext('2d');
    if(ctx) { ctx.fillStyle=theme.floor;ctx.fillRect(0,0,256,256);ctx.strokeStyle=theme.grid;ctx.lineWidth=1;ctx.strokeRect(0,0,256,256); for(let i=0;i<400;i++){ctx.fillStyle=theme.grid;ctx.fillRect((i*73)%256,(i*113)%256,1,1);} }
    const t=new CanvasTexture(c);t.wrapS=t.wrapT=RepeatWrapping;t.repeat.set(layout.width/2,layout.length/2);t.colorSpace=SRGBColorSpace;return t;
  },[layout.width,layout.length,theme.floor,theme.grid]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  const centerX=(layout.rackX.A+layout.auxiliaryX-WAREHOUSE.auxiliaryWidth/2)/2;
  return <group>
    <mesh rotation={[-Math.PI/2,0,0]} position={[centerX,0,-layout.length/2+WAREHOUSE.entranceDepth]}><planeGeometry args={[layout.width,layout.length]} /><meshStandardMaterial map={texture} roughness={0.95} /></mesh>
    <mesh position={[layout.rackX.A+WAREHOUSE.rackDepth/2+WAREHOUSE.margin,0.45,-layout.length/2+WAREHOUSE.entranceDepth]}><boxGeometry args={[0.15,0.9,layout.length]} /><meshStandardMaterial color={theme.shelf} /></mesh>
    {Object.entries(layout.rackX).map(([letter,x])=><GroundLabel key={letter} text={letter} position={[x,0.035,WAREHOUSE.moduleWidth/2+0.6]} width={1.5} theme={theme}/>)}
    <GroundLabel text="ENTRADA / CAIS" position={[0,0.04,WAREHOUSE.entranceDepth-0.5]} width={7} theme={theme}/>
    <GroundLabel text="OUTRAS ZONAS" position={[layout.auxiliaryX,0.04,WAREHOUSE.moduleWidth/2+1]} width={5} theme={theme}/>
    {layout.zones.map(z=><group key={z.cell.location.id}>
      <mesh onClick={e=>{e.stopPropagation();onSelect(z.cell.location.id);}} position={[z.cell.position[0],0.025,z.cell.position[2]]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={z.size}/><meshBasicMaterial color={z.kind==='rear'?theme.single:theme.forklift} transparent opacity={0.18}/></mesh>
      <GroundLabel text={z.kind==='rear'?'S · SOFÁS':z.cell.location.code} position={[z.cell.position[0],0.045,z.cell.position[2]+z.size[1]/2-0.3]} width={Math.min(z.size[0],5)} theme={theme}/>
    </group>)}
  </group>;
}
