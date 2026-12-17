export const kz = (n) => `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(Number(n || 0))} Kz`;
export const num = (n) => new Intl.NumberFormat('pt-AO').format(Number(n || 0));
export const data = (d) => (d ? new Date(d).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short', year: 'numeric' }) : '–');
export const dataHora = (d) => (d ? new Date(d).toLocaleString('pt-AO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');

export const ESTADO_ENC = {
  aguarda_pagamento: ['Aguarda pagamento', 'neutral'], paga: ['Paga', 'info'], em_preparacao: ['Em preparação', 'warn'], enviada: ['Enviada', 'info'],
  entregue: ['Entregue', 'ok'], concluida: ['Concluída', 'ok'], cancelada: ['Cancelada', 'bad'], pagamento_falhado: ['Pagamento falhado', 'bad'],
};
export const PROXIMOS = { paga: ['em_preparacao', 'cancelada'], em_preparacao: ['enviada', 'cancelada'], enviada: ['entregue'], entregue: ['concluida'] };
export const ACAO = { em_preparacao: 'Iniciar preparação', enviada: 'Marcar como enviada', entregue: 'Confirmar entrega', concluida: 'Concluir', cancelada: 'Cancelar encomenda' };
export const ESTADO_LOJA = { pendente: ['Pendente', 'warn'], aprovada: ['Aprovada', 'ok'], rejeitada: ['Rejeitada', 'bad'], suspensa: ['Suspensa', 'bad'] };
export const ESTADO_PUB = { pendente: ['Por aprovar', 'warn'], publicado: ['Publicado', 'ok'], rejeitado: ['Rejeitado', 'bad'] };
export const ESTADO_PAG = { pendente: ['Pendente', 'warn'], pago: ['Pago', 'ok'], falhado: ['Falhado', 'bad'], expirado: ['Expirado', 'neutral'], reembolsado: ['Reembolsado', 'info'] };
