/* Teste ponta a ponta contra um servidor a correr (BASE_URL, por omissão http://localhost:4000).
   Requer: npm run migrate && npm run seed:demo e PAYMENT_MODE=SIMULATED. */
const BASE = process.env.BASE_URL || 'http://localhost:4000';
let passed = 0, failed = 0;
const ok = (cond, msg) => { if (cond) { passed++; console.log('  ✔', msg); } else { failed++; console.log('  ✘', msg); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, path, body, token) {
  const res = await fetch(`${BASE}/api${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null; try { data = await res.json(); } catch { /* sem corpo */ }
  return { status: res.status, data };
}
const login = async (email, senha) => (await api('POST', '/auth/login', { email, senha })).data.access_token;

(async () => {
  const stamp = Date.now();
  console.log('Autenticação');
  const admin = await login('admin@marketplace.ao', process.env.ADMIN_PASSWORD || 'Admin@123');
  const loja1 = await login('loja1@demo.ao', 'Demo@123');
  const cli = await login('cliente@demo.ao', 'Demo@123');
  ok(admin && loja1 && cli, 'login admin, loja e cliente');
  ok((await api('POST', '/auth/login', { email: 'cliente@demo.ao', senha: 'errada123' })).status === 401, 'login inválido recusado');
  ok((await api('GET', '/admin/dashboard', null, cli)).status === 403, 'cliente não acede ao admin');

  console.log('Localizações');
  const provs = (await api('GET', '/locations/provincias')).data;
  ok(provs.length === 21, `21 províncias (${provs.length})`);
  const luanda = provs.find((p) => p.nome === 'Luanda');
  const muns = (await api('GET', `/locations/provincias/${luanda.id}/municipios`)).data;
  ok(muns.length === 16, `Luanda com 16 municípios (${muns.length})`);
  const tala = muns.find((m) => m.nome === 'Talatona');
  const comunas = (await api('GET', `/locations/municipios/${tala.id}/comunas`)).data;
  ok(comunas.length === 2, 'Talatona com 2 comunas');
  const bgl = provs.find((p) => p.nome === 'Benguela');

  console.log('Registo e aprovação de loja');
  const reg = await api('POST', '/auth/register-loja', { nome: `Loja Teste ${stamp}`, responsavel: 'Teste Responsável', telefone: '923999888', email: `loja${stamp}@teste.ao`,
    senha: 'Teste@1234', provincia_id: luanda.id, municipio_id: tala.id, comuna_id: comunas[0].id, endereco: 'Rua Teste 1' });
  ok(reg.status === 201 && reg.data.loja.estado === 'pendente', 'loja registada como pendente');
  const lojaNova = reg.data.access_token;
  const blocked = await api('POST', '/loja/produtos', { marca_id: 1, modelo: 'X', nome: 'Produto X', preco: 1000 }, lojaNova);
  ok(blocked.status === 403, 'loja pendente não publica produtos');
  const lojas = (await api('GET', '/admin/lojas?estado=pendente', null, admin)).data;
  const pend = lojas.find((l) => l.email === `loja${stamp}@teste.ao`);
  ok(!!pend, 'loja pendente visível ao admin');
  ok((await api('PUT', `/admin/lojas/${pend.id}/estado`, { estado: 'aprovada' }, admin)).status === 200, 'admin aprova loja');
  const marcas = (await api('GET', '/catalog/brands')).data;
  const prodNew = await api('POST', '/loja/produtos', { marca_id: marcas[0].id, modelo: 'Teste', nome: `Telemóvel Teste ${stamp}`, preco: 50000, stock: 1, garantia_meses: 6, estado_equipamento: 'novo' }, lojaNova);
  ok(prodNew.status === 201 && prodNew.data.publicacao === 'pendente', 'produto criado pendente de aprovação');
  const pid = prodNew.data.id;
  ok(!(await api('GET', `/catalog/products/${pid}`)).data.id, 'produto pendente não aparece no catálogo');
  ok((await api('PUT', `/admin/produtos/${pid}/publicacao`, { publicacao: 'publicado' }, admin)).status === 200, 'admin publica produto');
  ok((await api('GET', `/catalog/products/${pid}`)).data.disponivel === 1, 'produto publicado com 1 unidade disponível');
  ok((await api('PUT', `/loja/produtos/${pid}`, { marca_id: marcas[0].id, modelo: 'Teste', nome: `Telemóvel Teste ${stamp}`, preco: 50000, preco_promocional: 45000 }, lojaNova)).data.preco_promocional === 45000, 'alteração de preço reflecte-se');
  ok((await api('GET', `/catalog/products/${pid}`)).data.preco_final === 45000, 'catálogo mostra preço promocional');

  console.log('Catálogo');
  const home = (await api('GET', '/catalog/home', null, cli)).data;
  ok(home.destaques.length > 0 && home.marcas.length > 0, 'home com destaques e marcas');
  ok((await api('GET', '/catalog/products?q=galaxy&ordenar=preco_asc')).data.itens.length >= 2, 'pesquisa por texto');
  ok((await api('GET', '/catalog/products?estado=recondicionado')).data.itens.every((p) => p.estado_equipamento === 'recondicionado'), 'filtro por estado');

  console.log('Compra multi-loja com pagamento simulado');
  const end = await api('POST', '/me/enderecos', { destinatario: 'Cliente Demo', telefone: '923111222', provincia_id: luanda.id, municipio_id: tala.id, comuna_id: comunas[0].id, bairro: 'Benfica', referencia: 'Perto da escola' }, cli);
  ok(end.status === 201, 'endereço criado');
  const bad = await api('POST', '/me/enderecos', { destinatario: 'X Y', telefone: '923111222', provincia_id: bgl.id, municipio_id: tala.id }, cli);
  ok(bad.status === 400, 'município de outra província rejeitado');
  await api('DELETE', '/me/carrinho', null, cli);
  const todos = (await api('GET', '/catalog/products?limit=50')).data.itens;
  const a15 = todos.find((p) => p.modelo === 'Galaxy A15');
  const iphone14 = todos.find((p) => p.modelo === 'iPhone 14');
  const stockA15 = a15.disponivel;
  await api('PUT', `/me/carrinho/${a15.id}`, { quantidade: 2 }, cli);
  const cart = await api('PUT', `/me/carrinho/${iphone14.id}`, { quantidade: 1 }, cli);
  ok(cart.data.itens.length === 2 && cart.data.subtotal === 145000 * 2 + 810000, 'carrinho com subtotal correcto');
  ok((await api('PUT', `/me/carrinho/${a15.id}`, { quantidade: 999 }, cli)).status === 400, 'quantidade acima do máximo recusada');
  const ck = await api('POST', '/checkout', { endereco_id: end.data.id }, cli);
  // Benguela Tech só entrega em Benguela → deve falhar para Luanda
  ok(ck.status === 422, 'loja sem cobertura na zona é recusada (422)');
  await api('PUT', `/me/carrinho/${iphone14.id}`, { quantidade: 0 }, cli);
  const ck2 = await api('POST', '/checkout', { endereco_id: end.data.id }, cli);
  ok(ck2.status === 201 && ck2.data.encomendas.length === 1 && ck2.data.estado === 'aguarda_pagamento', 'checkout criado, aguarda pagamento');
  ok(ck2.data.taxa_entrega === 1500 && ck2.data.total === 290000 + 1500, `taxa de entrega por zona (total ${ck2.data.total})`);
  const apos = (await api('GET', `/catalog/products/${a15.id}`)).data;
  ok(apos.disponivel === stockA15 - 2, 'stock reservado de imediato');
  const t0 = Date.now();
  const pay = await api('POST', `/checkout/${ck2.data.id}/pagar`, null, cli);
  ok(pay.status === 202 && pay.data.simulado === true && pay.data.segundos === 5, 'pagamento iniciado em modo simulado');
  const pay2 = await api('POST', `/checkout/${ck2.data.id}/pagar`, null, cli);
  ok(pay2.data.pagamento_id === pay.data.pagamento_id, 'clicar duas vezes em Pagar não duplica o pagamento');
  await sleep(2000);
  ok((await api('GET', `/checkout/${ck2.data.id}/pagamento`, null, cli)).data.pagamento.estado === 'pendente', 'ainda pendente aos 2 s');
  let estado = 'pendente';
  while (estado === 'pendente' && Date.now() - t0 < 12000) { await sleep(500); estado = (await api('GET', `/checkout/${ck2.data.id}/pagamento`, null, cli)).data.pagamento.estado; }
  const dt = (Date.now() - t0) / 1000;
  ok(estado === 'pago' && dt >= 4.5 && dt < 8, `pagamento confirmado após ~${dt.toFixed(1)} s`);
  const det = (await api('GET', `/checkout/${ck2.data.id}`, null, cli)).data;
  ok(det.estado === 'pago' && det.encomendas[0].estado === 'paga', 'pedido pago, encomenda "paga"');
  const dep = (await api('GET', `/catalog/products/${a15.id}`)).data;
  ok(dep.disponivel === stockA15 - 2, 'stock mantém-se descontado (reserva → saída)');
  const com = (await api('GET', '/admin/comissoes', null, admin)).data.find((c) => c.encomenda_id === det.encomendas[0].id);
  ok(com && com.percentagem === 5 && com.valor_comissao === 14500, `comissão calculada (${com?.valor_comissao} Kz a ${com?.percentagem}%)`);

  console.log('Gestão da encomenda pela loja');
  const lojaEnc = (await api('GET', '/loja/encomendas?estado=paga', null, loja1)).data.itens.find((e) => e.id === det.encomendas[0].id);
  ok(!!lojaEnc, 'loja recebe a encomenda');
  ok((await api('PUT', `/loja/encomendas/${lojaEnc.id}/estado`, { estado: 'entregue' }, loja1)).status === 409, 'transição inválida recusada');
  ok((await api('PUT', `/loja/encomendas/${lojaEnc.id}/estado`, { estado: 'em_preparacao' }, loja1)).status === 200, 'em preparação');
  ok((await api('PUT', `/loja/encomendas/${lojaEnc.id}/estado`, { estado: 'enviada', rastreio: 'TRK123' }, loja1)).status === 200, 'enviada');
  const rec = await api('POST', `/me/encomendas/${lojaEnc.id}/confirmar-recebimento`, null, cli);
  ok(rec.status === 200 && rec.data.estado === 'concluida', 'cliente confirma recebimento → concluída');
  const hist = (await api('GET', '/me/encomendas', null, cli)).data;
  ok(hist.some((e) => e.id === lojaEnc.id && e.estado === 'concluida'), 'histórico do cliente');
  const dash = (await api('GET', '/loja/dashboard', null, loja1)).data;
  ok(dash.vendas >= 1 && dash.receita >= 291500, 'dashboard da loja (vendas e receita)');
  ok((await api('GET', '/loja/relatorios/vendas', null, loja1)).data.top_produtos.length >= 1, 'relatório de vendas');
  const notifLoja = (await api('GET', '/loja/notificacoes', null, loja1)).data;
  ok(notifLoja.itens.some((n) => n.titulo === 'Nova encomenda paga'), 'loja notificada da venda');

  console.log('Concorrência: última unidade');
  const cli2 = (await api('POST', '/auth/register', { nome: 'Cliente Dois', email: `c2${stamp}@teste.ao`, telefone: '923555444', senha: 'Teste@1234' })).data.access_token;
  const end2 = (await api('POST', '/me/enderecos', { destinatario: 'Cliente Dois', telefone: '923555444', provincia_id: luanda.id, municipio_id: tala.id }, cli2)).data;
  const lojaNovaZona = await api('POST', '/loja/zonas', { provincia_id: luanda.id, taxa: 1000, prazo_dias: 1 }, lojaNova);
  ok(lojaNovaZona.status === 201, 'loja define zona de entrega');
  await api('PUT', `/me/carrinho/${pid}`, { quantidade: 1 }, cli);
  await api('PUT', `/me/carrinho/${pid}`, { quantidade: 1 }, cli2);
  const [r1, r2] = await Promise.all([api('POST', '/checkout', { endereco_id: end.data.id }, cli), api('POST', '/checkout', { endereco_id: end2.id }, cli2)]);
  const codes = [r1.status, r2.status].sort();
  ok(codes[0] === 201 && codes[1] === 409, `só um cliente fica com a última unidade (${codes})`);
  const winner = r1.status === 201 ? { tk: cli, ck: r1.data } : { tk: cli2, ck: r2.data };
  ok((await api('GET', `/catalog/products/${pid}`)).data.em_stock === false, 'produto fica indisponível (stock a zero)');
  const canc = await api('POST', `/checkout/${winner.ck.id}/cancelar`, null, winner.tk);
  ok(canc.status === 200 && (await api('GET', `/catalog/products/${pid}`)).data.disponivel === 1, 'cancelar liberta a reserva');

  console.log('Administração');
  for (const p of ['/admin/dashboard', '/admin/lojas', '/admin/clientes', '/admin/produtos', '/admin/encomendas', '/admin/pagamentos', '/admin/comissoes',
    '/admin/reclamacoes', '/admin/relatorios/financeiro', '/admin/configuracoes', '/admin/auditoria', '/admin/marcas', '/admin/planos', '/admin/banners']) {
    ok((await api('GET', p, null, admin)).status === 200, `GET ${p}`);
  }
  const recl = await api('POST', '/me/reclamacoes', { encomenda_id: lojaEnc.id, assunto: 'Teste', mensagem: 'Mensagem de teste da reclamação.' }, cli);
  ok(recl.status === 201, 'cliente cria reclamação');
  ok((await api('PUT', `/admin/reclamacoes/${recl.data.id}`, { estado: 'resolvida', resposta: 'Resolvido.' }, admin)).status === 200, 'admin responde');
  ok((await api('POST', '/payments/webhook', { reference: 'x', status: 'paid' })).status === 404, 'webhook desactivado em modo simulado');

  console.log(`\n${passed} passaram, ${failed} falharam.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
