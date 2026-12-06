# Armazém 3D — versão completa (Fase 1)

Substitui o conteúdo da aba "Armazém 3D". Mapa 2D, RPCs existentes e `useWarehouseMap` ficam intactos. Reutiliza `buildWarehouseLayout`, `printLabels`/`productColiLabels` e `transfer_stock_location(jsonb)` (já permitido a master, admin, operator, warehouse_operator).

## Abordagem
- Three.js imperativo num único motor (`WarehouseEngine`), montado por um componente React lazy. Motivo: câmara amortecida própria, inércia, modo a pé, colisão e render on demand ficam mais fluidos e previsíveis sem o reconciliador do R3F. React só desenha a interface "vidro" por cima.
- O motor recebe estado (layout, cores, seleção, filtros) por métodos (`setData`, `setColorMode`, `select`, `flyTo`…) e emite eventos (`onPick`, `onDoublePick`, `onFloorPick`). Desenha só quando algo mudou ou há animação/inércia ativa.
- Lógica de stock, pesquisa, cores e plano em módulos TypeScript puros com testes.

## Estrutura de ficheiros (src/components/warehouse3d/)
```text
engine/
  WarehouseEngine.ts     cena, renderer, sombras, loop on demand, picking
  OrbitRig.ts            theta/phi/raio amortecidos, inércia, limites, flyTo
  WalkRig.ts             1.ª pessoa, colisão racks/paredes, andar até ponto
  RackMeshes.ts          montantes, longarinas, tabuleiros, travamentos, sapatas (instancing)
  CellMeshes.ts          paletes + volumes de cartão (instancing, cor por instância)
  FloorBuilder.ts        chão, faixas, setas, números, zebra, protetores, paredes, pilares
  ZoneBuilder.ts         CAIS, CONF, ZONA E, BAL, QUARENTENA, ZONA S, sofás, pilhas
  Props.ts               pórtico do cais, empilhador decorativo
  Labels.ts              sprites de etiqueta (canvas), etiqueta grande na face
  Occlusion.ts           racks entre câmara e seleção ficam transparentes
  textures.ts            texturas canvas locais (cartão, madeira, chão)
ui/
  Warehouse3DShell.tsx   ecrã cheio, estado global da aba, ligação ao motor
  TopBar.tsx             marca, pesquisa, Scanner, Organizar, Filtros
  SearchBox.tsx          sugestões com debounce, ↑↓/Enter
  ScannerInput.tsx       leitor de código de barras
  ViewsBar.tsx           vistas rápidas (deslizante no telemóvel)
  NavPad.tsx             zoom, rodar, aérea/inclinada, a pé, casa, legenda
  Joystick.tsx           joystick do modo a pé (telemóvel)
  FiltersDrawer.tsx      modos de cor, limite parado, nível, mostrar, ranking, resumo
  LegendPanel.tsx
  LocationPopup.tsx      popup desktop 304 px
  BottomSheet.tsx        folha inferior com pega (telemóvel)
  ProductRow.tsx         nome completo, conjuntos, colis, chips, 🖨, ⇄
  QuickTransfer.tsx      formulário desktop / grelha sem teclado no telemóvel
  ProductPanel.tsx       painel do produto + transferir coli específico
  FullListDialog.tsx     tabela ordenável com filtro
  RackModePanel.tsx      rua, ◀ módulo n de N ▶, níveis
  OrganizePanel.tsx      plano simulado, aplicar/descartar
  LabelFormatPicker.tsx  formato memorizado
lib/ (puros, com testes)
  stockMath.ts           unidades, conjuntos completos, colis soltos, colis efetivos
  idleDays.ts            dias sem saída (saída → senão entrada marcada "entrada")
  colorModes.ts          ocupação / unidades (log) / parado / abaixo do mínimo
  search.ts              normalização, tokens, medidas, barcode, 1 erro, ranking
  quickTransfer.ts       conjuntos → linhas por coli para transfer_stock_location
  organizePlan.ts        aplicar plano simulado sobre o estado (sem gravar)
  viewPresets.ts         vistas rápidas a partir do layout
hooks/
  useWarehouse3DData.ts  junta useWarehouseMap + produtos (min_stock, barcode, total_colis efetivo)
                         + product_barcodes + últimas saídas/entradas; paginação .range()
  useCountsRealtime.ts   realtime em counts → invalida 'warehouse-map-counts' (fallback 60 s)
  useQuickTransfer.ts    mutação com otimismo + refetch + toast
```
`warehouseLayout.ts` mantém-se (com os testes atuais); só acrescento orientação das faces (A/C −X, B/D +X) e z a partir de 0 para o fundo, se ainda não estiver assim. Os ficheiros antigos da cena R3F (`WarehouseScene`, `RackModule`, `FloorZones`, `sceneTheme`) são removidos no fim; `LocationDetailsDialog` deixa de ser usado.

## Passos verificáveis
1. **Dados e regras puras**: `stockMath`, `idleDays`, `colorModes`, `search`, `quickTransfer`, `organizePlan` + testes vitest (conjuntos = mínimo entre colis 1..N, quarentena excluída, órfãos, medidas "200x160", 1 erro em palavras ≥5, ranking, quantidade em conjuntos não excede o disponível).
2. **Motor base**: cena, racks instanciadas, células com palete e volume, chão, zonas, paredes, sombras, render on demand, ecrã cheio. Verificar por captura em desktop e telemóvel.
3. **Câmara órbita**: amortecimento, inércia independente do frame rate, rato, teclado, toque (1/2 dedos com rotação), limites, flyTo com reduced-motion, vistas rápidas, NavPad, FOV em retrato, setViewOffset com folha aberta, transparência das racks à frente.
4. **Seleção e popups**: picking, popup desktop, folha inferior telemóvel, lista de produtos com chips de colis, lista completa, painel do produto, células acesas.
5. **Modo rack** e **modo a pé** (colisão, joystick, andar até ponto/localização).
6. **Filtros e legenda**: modos de cor, parado 30/60/90/180, nível, etiquetas, dias parado opcionais, ranking, resumo, abaixo do mínimo a vermelho.
7. **Pesquisa e scanner** (localização, produto, CODIGO-C2).
8. **Transferência rápida** (desktop e grelha telemóvel, teclado no topo com visualViewport), **transferir coli específico**, **etiquetas** com formato memorizado.
9. **Organizar** (plano simulado, aplicar linha a linha com a RPC, descartar).
10. **Realtime** em counts com fallback 60 s.
11. Testes, captura final desktop/390 px, AGENTS.md e commit.

Verificação no browser com dados fictícios intercetados (sem escrever stock real); a transferência é testada com a RPC intercetada.

## Fase 2 (não fazer agora, arquitetura preparada)
O motor já expõe "acender células", "desenhar caminho no chão com marcadores" fica como camada vazia, e `stockMath` devolve colis por localização — base para colis espalhados, sugestão de localização e rota de picking.

## Dúvidas
1. Realtime em `counts`: requer adicionar a tabela à publicação realtime (uma migração pequena). Prefere isto ou só refetch a cada 60 s?
2. "Organizar": o plano simulado fica só no dispositivo (perde-se ao fechar) ou quer guardá-lo na base de dados?
3. Quantidade em conjuntos: se a célula tem colis de um produto mas zero conjuntos completos aqui (ex. só o coli 1), o botão ⇄ fica desativado e encaminha para "transferir este coli" no painel. Concorda?
4. O protótipo HTML: se o puder anexar, uso-o como referência visual exata das cores e proporções.
