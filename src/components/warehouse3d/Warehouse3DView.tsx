import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Box, Search, ScanEye, Map, X, RefreshCw, Forklift } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { useWarehouseMap } from '@/hooks/useWarehouseMap';
import { useActiveSession } from '@/hooks/useActiveSession';
import { useQueryClient } from '@tanstack/react-query';
import WarehouseScene, { CameraRequest } from './WarehouseScene';
import { buildWarehouseLayout, WAREHOUSE } from './warehouseLayout';
import { LocationDetailsDialog } from './LocationDetailsDialog';
class SceneBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<div className="p-8 text-muted-foreground">Não foi possível abrir a vista 3D neste dispositivo. Pode continuar no Mapa Visual.</div>:this.props.children;}
}
export default function Warehouse3DView() {
  const {activeSession}=useActiveSession();
  const {aisles,levels,locations,isLoading,refetch}=useWarehouseMap(activeSession?.id);
  const cache=useQueryClient();
  const readFailed=['warehouse-aisles','warehouse-levels','warehouse-locations','warehouse-map-counts'].some(key=>cache.getQueriesData({queryKey:[key]}).some(([queryKey])=>cache.getQueryState(queryKey)?.status==='error'));
  const layout=useMemo(()=>buildWarehouseLayout(aisles,levels,locations),[aisles,levels,locations]);
  const displayed=useMemo(()=>[...layout.cells,...layout.zones.map(z=>z.cell)],[layout]);
  const [filter,setFilter]=useState('all'),[aisle,setAisle]=useState('B');
  const [selected,setSelected]=useState<string|null>(null),[highlight,setHighlight]=useState<string|null>(null);
  const [searchOpen,setSearchOpen]=useState(false),[query,setQuery]=useState('');
  const [reduced,setReduced]=useState(false);
  const aerial=useMemo(()=>({aerial:true,position:[0,layout.length*1.3,-layout.length/2+WAREHOUSE.entranceDepth+1] as [number,number,number],target:[0,0,-layout.length/2+WAREHOUSE.entranceDepth] as [number,number,number]}),[layout.length]);
  const [request,setRequest]=useState<CameraRequest>({...aerial,serial:0});
  useEffect(()=>{setRequest(r=>({...aerial,serial:r.serial+1}));},[aerial]);
  useEffect(()=>{const m=matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setReduced(m.matches);update();m.addEventListener('change',update);return()=>m.removeEventListener('change',update);},[]);
  useEffect(()=>{if(!highlight)return;const timer=setTimeout(()=>setHighlight(null),WAREHOUSE.highlightMs);return()=>clearTimeout(timer);},[highlight,request.serial]);
  const results=useMemo(()=>{
    if(!query.trim())return [];
    const q=query.toLowerCase();
    return displayed.flatMap(c=>Array.from(new Set(c.location.products.map(p=>p.productId))).flatMap(id=>{const p=c.location.products.find(p=>p.productId===id);return p&&(p.productName.toLowerCase().includes(q)||p.productCode.toLowerCase().includes(q))?[{cell:c,product:p}]:[];})).slice(0,10);
  },[displayed,query]);
  const focus=(id:string)=>{
    const cell=displayed.find(c=>c.location.id===id);if(!cell)return;
    const [x,y,z]=cell.position;const facing=cell.aisle==='A'||cell.aisle==='C'?-1:1;
    setFilter('all');setHighlight(id);setRequest(r=>({position:[x+facing*3.5,y+2.2,z+2.5],target:[x,y+0.7,z],serial:r.serial+1}));setSearchOpen(false);setQuery('');
  };
  if(isLoading)return <div className="flex h-64 items-center justify-center text-muted-foreground">A carregar localizações…</div>;
  if(readFailed)return <div role="alert" className="flex flex-wrap items-center gap-3 p-6 text-destructive">Não foi possível carregar todos os dados do armazém.<Button variant="outline" onClick={()=>{['warehouse-aisles','warehouse-levels','warehouse-locations','warehouse-map-counts'].forEach(key=>cache.invalidateQueries({queryKey:[key]}));}}>Tentar novamente</Button></div>;
  return <section className="space-y-3 min-w-0" aria-label="Armazém 3D">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="flex items-center gap-2 text-lg font-semibold"><Box className="h-5 w-5"/>Armazém 3D</h2><div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground tabular-nums"><span>{displayed.length} localizações</span><span>{displayed.filter(c=>c.location.totalColis>0).length} ocupadas</span><span>{displayed.reduce((s,c)=>s+c.location.totalQuantity,0)} unidades</span></div></div>
      <div className="flex flex-wrap gap-2">
        <Popover open={searchOpen} onOpenChange={setSearchOpen}><PopoverTrigger asChild><Button variant="outline" className="h-11 gap-2"><Search className="h-4 w-4"/>Pesquisar produto</Button></PopoverTrigger><PopoverContent align="end" className="w-[min(360px,calc(100vw-32px))] p-0"><Command shouldFilter={false}><CommandInput value={query} onValueChange={setQuery} placeholder="Nome ou código do produto…"/><CommandList><CommandEmpty>{query?'Nenhum produto encontrado':'Pesquisar nas localizações'}</CommandEmpty><CommandGroup>{results.map(r=><CommandItem key={r.cell.location.id+r.product.productId} value={r.cell.location.id+r.product.productId} onSelect={()=>focus(r.cell.location.id)}><div className="min-w-0"><p className="truncate">{r.product.productName}</p><p className="text-xs text-muted-foreground">{r.product.productCode} · {r.cell.location.code}</p></div></CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>
        <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Atualizar stock" title="Atualizar stock" onClick={refetch}><RefreshCw className="h-4 w-4"/></Button>
      </div>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" className="h-11 gap-2" onClick={()=>setRequest(r=>({...aerial,serial:r.serial+1}))}><Map className="h-4 w-4"/>Vista aérea</Button>
      <Button variant="outline" className="h-11 gap-2" onClick={()=>{const x=layout.rackX[aisle]+(aisle==='A'||aisle==='C'?-1:1)*(WAREHOUSE.rackDepth/2+WAREHOUSE.aisleWidth/2);setRequest(r=>({position:[x,WAREHOUSE.eyeHeight,WAREHOUSE.moduleWidth],target:[x,WAREHOUSE.eyeHeight,-8],serial:r.serial+1}));}}><ScanEye className="h-4 w-4"/>Vista de corredor</Button>
      <Select value={aisle} onValueChange={setAisle}><SelectTrigger className="h-11 w-28" aria-label="Corredor"><SelectValue/></SelectTrigger><SelectContent>{['A','B','C','D'].map(a=><SelectItem key={a} value={a}>Rua {a}</SelectItem>)}</SelectContent></Select>
      <Select value={filter} onValueChange={setFilter}><SelectTrigger className="h-11 w-40" aria-label="Filtrar nível"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">Todos os níveis</SelectItem>{[...levels].sort((a,b)=>b.level_number-a.level_number).map(l=><SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}</SelectContent></Select>
      {highlight&&<Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Limpar destaque" title="Limpar destaque" onClick={()=>setHighlight(null)}><X className="h-4 w-4"/></Button>}
    </div>
    <div className="relative h-[min(70vh,760px)] min-h-[420px] overflow-hidden rounded-md border touch-none" data-warehouse-3d>
      <SceneBoundary><WarehouseScene layout={layout} filterLevel={filter} highlight={highlight} request={request} reducedMotion={reduced} onSelect={setSelected}/></SceneBoundary>
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap gap-x-3 gap-y-1 rounded-md border bg-background/95 px-3 py-2 text-[11px]" aria-label="Legenda">
        <span className="warehouse-legend warehouse-empty">Vazia</span><span className="warehouse-legend warehouse-single">1 entrada</span><span className="warehouse-legend warehouse-multiple">2–4</span><span className="warehouse-legend warehouse-full">5+</span><span className="warehouse-legend warehouse-split">Parcial</span><span className="flex items-center gap-1"><Forklift className="h-3 w-3 text-warning"/>Empilhador</span>
      </div>
    </div>
    <LocationDetailsDialog selectedLocation={locations.find(l=>l.id===selected)??null} locationDialogOpen={selected!==null} setLocationDialogOpen={open=>{if(!open)setSelected(null);}}/>
  </section>;
}
