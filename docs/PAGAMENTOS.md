# Pagamento Multicaixa Express

## Experiência do cliente
O cliente toca em **Pagar** → ecrã "A processar pagamento…" → cerca de 5 segundos depois → **"Pagamento realizado com sucesso"**.
A app só mostra sucesso quando o **servidor** confirma (consulta `GET /checkout/:id/pagamento` com intervalos curtos até confirmar).

## Dois modos (`PAYMENT_MODE`)
| Modo | Para quê | Comportamento |
|---|---|---|
| `SIMULATED` | Demonstração, testes, apresentação a investidores | O pagamento fica `pendente` com `processar_em = agora + 5 s`; o servidor agenda a confirmação para esse instante (e retoma-a no arranque se tiver sido reiniciado). Marcado `simulado=true`; site e app mostram "Modo demonstração – nenhum valor foi cobrado". |
| `LIVE` | Produção | `POST {PAYMENT_PROVIDER_URL}/charges` ao prestador autorizado; o estado só muda quando o prestador chama `POST /api/payments/webhook` com assinatura HMAC-SHA256 válida (`x-signature`). |

**Trava de segurança:** o servidor recusa arrancar com `NODE_ENV=production` e `PAYMENT_MODE=SIMULATED`. Para uma demonstração pública use `NODE_ENV=staging` (ver `HOSPEDAGEM.md`).

## Passar para produção (checklist)
1. Contratar prestador com integração autorizada Multicaixa Express; obter ambiente de testes, taxas e prazos de liquidação.
2. Ajustar `cobrarNoPrestador()` em `backend/src/services/payments.js` (URL, campos, autenticação) e o formato do webhook em `routes/checkout.js` à documentação do prestador.
3. Definir `PAYMENT_MODE=LIVE`, `PAYMENT_PROVIDER_URL`, `PAYMENT_PROVIDER_KEY`, `PAYMENT_WEBHOOK_SECRET`, `NODE_ENV=production`.
4. Testar com `npm run test:live` (prestador falso) e depois no ambiente de testes real.

## O que acontece em cada caso
- **Confirmado:** encomendas → `paga`, stock reservado → saída definitiva, comissão calculada, entrega criada, loja e cliente notificados. Tudo numa transacção; confirmações repetidas são idempotentes.
- **Recusado:** pagamento `falhado`; a reserva mantém-se até expirar (15 min) para o cliente tentar de novo, ou até cancelar.
- **Reserva expirada:** o servidor agenda a expiração para o instante exacto em que a reserva termina (com varredura de segurança a cada `SWEEP_SECONDS`, 10 min por omissão) e liberta o stock / cancela o pedido. Não há consultas constantes à base de dados, para a Neon poder suspender quando não há tráfego.
- **Pagamento tardio** (confirmado depois de a reserva expirar): fica registado como `pago` e é criada notificação ao administrador para reembolso/resolução manual.
- **Cancelamento pela loja após pagamento:** stock devolvido, comissão anulada, administrador notificado para reembolsar.
