# Mover entre localizações ("Organizar")

## O que já existe (confirmado)
- O stock por localização vive em `counts` (produto + coli + localização + quantidade). É a fonte de verdade.
- Já existe a função atómica `transfer_stock_location`: tira da origem, soma no destino (ou cria registo), apaga o registo se a origem fica a 0, valida o destino com `assert_valid_location`, e regista um movimento do tipo `transferencia` com a linha origem → destino. Não altera o stock total nem conta como saída.
- O scanner já tem "Transferência", mas trabalha coli a coli e sem planos.

## Como vou implementar
1. **Ecrã "Organizar"** no scanner (telemóvel): ler/pesquisar origem → lista de produtos dessa localização (conjuntos e colis) → escolher produto e quantidade (nunca acima do existente) → ler/pesquisar destino (só localizações existentes) → confirmar.
2. **Mover um produto completo**: a quantidade é em conjuntos; o sistema move a mesma quantidade de cada coli numa só operação atómica. Também permite mover só um coli.
3. **Nova função atómica `move_product_between_locations`** que usa a mesma lógica da transferência atual para todos os colis de uma vez; se algum coli não tiver quantidade suficiente, nada é movido. Histórico fica nos movimentos `transferencia` (produto, origem, destino, quantidade, utilizador, data/hora) — não entra nas saídas, logo "dias sem saída" não muda.
4. **Planos de organização** guardados na base de dados: lista de movimentos, rever, aplicar tudo ou um a um, estado de cada linha (pendente / aplicado / erro com motivo).
5. **Importar por texto**: `CÓDIGO ; ORIGEM ; DESTINO ; QTD`, uma linha por movimento; linhas inválidas (código ou localização inexistente, quantidade inválida) ficam assinaladas antes de aplicar.
6. **Desfazer o último movimento aplicado**: faz a transferência inversa (destino → origem) se o stock ainda lá estiver, e marca a linha como desfeita.
7. Não toco na contagem, no picking nem no mapa.

## Detalhes técnicos
- Tabelas novas: `relocation_plans` (name, status, created_by) e `relocation_plan_moves` (plan_id, line_no, product_id, product_code, from_location, to_location, quantity, colis_number nullable, status, error, movement_ids uuid[], applied_at/by, undone_at/by). GRANT + RLS: mesmos papéis operacionais que hoje podem transferir (`assert_operational_actor`).
- RPCs `SECURITY DEFINER`: `move_product_between_locations(p_product_id, p_from, p_to, p_qty, p_coli, p_op_key)` com `FOR UPDATE` nos registos de origem e idempotência por `claim_operation`; `apply_relocation_move(p_move_id)`; `undo_relocation_move(p_move_id)` (só o último aplicado do plano).
- Parser puro `src/lib/relocation/parsePlanText.ts` com testes vitest; teste PGlite/SQL para: não mover mais do que existe, soma no destino existente, origem a 0 removida, total do produto inalterado, desfazer repõe.
- Paginação com `.range()` ao ler `counts` por localização.
