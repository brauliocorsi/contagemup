import { describe, expect, it } from 'vitest';
import { buildWarehouseLayout, WAREHOUSE } from './warehouseLayout';
import type { LocationWithProducts } from '@/hooks/useWarehouseMap';
const aisles=['A','B','C','D'].map(name=>({id:name,name}));
const levels=Array.from({length:5},(_,i)=>({id:`N${i+1}`,level_number:i+1}));
function loc(aisle:string,n:number,level:number|null,position=n):LocationWithProducts {return {id:`${aisle}${n}`,code:`${aisle}${n}`,aisle_id:aisle,level_id:level?`N${level}`:null,position_in_aisle:position,notes:null,created_at:'',updated_at:'',products:[],totalColis:0,totalQuantity:0,totalProducts:0,location_type:'stock'};}
const aLevels=[1,2,1,2,1,2,1,2,1,2,3,1,2,3,1,2,1,2,1,2,1,2];
const locations=[...aLevels.map((n,i)=>loc('A',i+1,n)),loc('A',23,1,1),loc('A',24,2,1),...[25,26,27].map(n=>loc('A',n,null)),...Array.from({length:40},(_,i)=>loc('B',i+1,i%5+1)),...Array.from({length:42},(_,i)=>loc('C',i+1,i%5+1)),...Array.from({length:20},(_,i)=>loc('D',i+1,i%3+1))];
const layout=()=>buildWarehouseLayout(aisles,levels,locations);
describe('real warehouse layout',()=>{
  it('B contains eight modules of five levels',()=>expect(layout().modules.filter(m=>m.aisle==='B').map(m=>m.cells.length)).toEqual([5,5,5,5,5,5,5,5]));
  it('C contains eight modules of five and a final two-level module',()=>expect(layout().modules.filter(m=>m.aisle==='C').map(m=>m.cells.length)).toEqual([5,5,5,5,5,5,5,5,2]));
  it('D contains six modules of three and a final two-level module',()=>expect(layout().modules.filter(m=>m.aisle==='D').map(m=>m.cells.length)).toEqual([3,3,3,3,3,3,2]));
  it('appends A23/A24 as an extra module and A25–27 on the floor',()=>{
    const modules=layout().modules.filter(m=>m.aisle==='A');
    expect(modules.slice(-4).map(m=>m.cells.map(c=>c.location.code))).toEqual([['A23','A24'],['A25'],['A26'],['A27']]);
    expect(modules.slice(-3).map(m=>m.cells[0].level)).toEqual([0,0,0]);
  });
  it('preserves all 129 rack cells exactly once, regardless of input order',()=>{const l=buildWarehouseLayout(aisles,levels,[...locations].reverse());expect(l.cells).toHaveLength(129);expect(new Set(l.cells.map(c=>c.location.id)).size).toBe(129);});
  it('uses actual levels to derive height',()=>{const modules=layout().modules;expect(modules.find(m=>m.aisle==='D')?.height).toBe(3*1.6);expect(modules.find(m=>m.aisle==='B')?.height).toBe(5*1.6);});
  it('keeps A right, B/C back to back, D left with 3.2m aisles',()=>{const {rackX}=layout();expect(rackX.A-rackX.B-WAREHOUSE.rackDepth).toBeCloseTo(3.2);expect(rackX.C-rackX.D-WAREHOUSE.rackDepth).toBeCloseTo(3.2);expect(rackX.B-rackX.C-WAREHOUSE.rackDepth).toBeCloseTo(0.3);});
  it('excludes unlocated and transport, preserves unknown zones and malformed levels',()=>{
    const unknown={...loc('A',99,null),level_id:'unknown'};
    const l=buildWarehouseLayout(aisles,levels,[...locations,unknown,{...loc('S',1,null),code:'ZONA-S',aisle_id:null},{...loc('X',1,null),code:'SEM-LOCALIZACAO'},{...loc('T',1,null),location_type:'transport'}]);
    expect(l.cells.find(c=>c.location.id==='A99')?.level).toBe(0);expect(l.zones.map(z=>z.cell.location.code)).toEqual(['ZONA-S']);expect(l.zones[0].kind).toBe('rear');
  });
});
