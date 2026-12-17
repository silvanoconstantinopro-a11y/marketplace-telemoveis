# Marketplace de Telemóveis – Angola

Plataforma de venda de telemóveis com **app para clientes**, **portal web para lojas e administração** e uma **página pública com botão de download da app**, tudo servido por um único backend e preparado para alojar com **Neon (PostgreSQL)** + **Render**.

| Parte | Pasta | Tecnologia |
|---|---|---|
| Backend (API REST + serve o portal e a app web) | `backend/` | Node.js 22, Express, PostgreSQL (Neon), JWT, Zod |
| Portal web (página pública, lojas, administração) | `web/` | React 18, Vite, React Router |
| App móvel (Android; versão web instalável) | `mobile/` | React Native (Expo SDK 51), React Navigation |
| Hospedagem | `Dockerfile`, `render.yaml`, `docker-compose.yml` | Docker, Render Blueprint |
| Documentação | `docs/` | Hospedagem, API, pagamentos |
## Endereços do serviço
| Caminho | O que é |
|---|---|
| `/` | Página pública com o botão **Baixar app** (APK Android, QR code, instruções para iPhone) |
| `/login`, `/registo-loja` | Entrada e registo de lojas · `/loja/*` painel da loja · `/admin/*` administração |
| `/app/` | A aplicação móvel em versão web (instalável no ecrã principal) |
| `/download/app.apk` | Instalador Android (`backend/downloads/*.apk` ou `APK_URL`) |
| `/api/*` | API REST (ver `docs/API.md`) |

## O que está implementado
- **Clientes (app):** conta e login, início (banners, destaques, marcas), pesquisa e filtros, detalhe com especificações, carrinho, moradas (província › município › comuna), checkout, **pagamento Multicaixa Express (Pagar → 5 s → sucesso)**, acompanhamento de encomendas, favoritos, notificações.
- **Lojas (web):** registo com aprovação, dashboard, produtos com fotografias (redimensionadas no navegador), **stock com histórico**, alertas de stock baixo, zonas e taxas de entrega, encomendas com fluxo de estados, relatórios e comissões.
- **Administração (web):** aprovação de lojas e produtos, clientes, encomendas, pagamentos, comissões, reclamações, marcas/categorias/planos/banners, localizações, configurações e auditoria.
- **Regras:** reserva atómica de stock, reserva de 15 min, uma encomenda por loja num só pagamento, taxa de entrega por zona, comissão por plano/loja, tudo auditado.
- **Localização:** 21 províncias, 325 municípios e 376 comunas (`backend/db/locations.txt`).
- **Pronto para hospedar:** imagens guardadas na base de dados (sobrevivem a deploys), ligação Neon com SSL e reconexão, tarefas agendadas só quando há trabalho (a Neon pode suspender), encerramento limpo, trava que impede pagamentos simulados em produção.

## Pôr online (resumo)
1. **Neon:** criar projecto e copiar o URL *pooled*. 2. **Render:** *New › Blueprint* com este repositório e colar o `DATABASE_URL`. 3. **APK:** `eas build -p android --profile preview`, colocar o ficheiro em `backend/downloads/marketplace-telemoveis.apk` e fazer push.

Guia completo, variáveis e resolução de problemas: **[`docs/HOSPEDAGEM.md`](docs/HOSPEDAGEM.md)**.

## Correr localmente
```bash
# Com Docker (inclui PostgreSQL)
docker compose up --build                  # http://localhost:4000

# Sem Docker (Node 20+ e PostgreSQL, ou o URL da Neon em backend/.env)
cd backend && cp .env.example .env && cd ..
npm run build                              # compila portal + app web para backend/public
cd backend && npm install && npm run migrate && npm run seed:demo && npm start   # http://localhost:4000
```
Para desenvolver com recarga automática: `cd backend && npm run dev`, `cd web && npm run dev` (http://localhost:5173) e `cd mobile && npx expo start` (Expo Go; defina `EXPO_PUBLIC_API_URL`, ver `mobile/.env.example`).

Contas de demonstração (`seed:demo`): `loja1@demo.ao` · `loja2@demo.ao` · `cliente@demo.ao` (palavra-passe `Demo@123`) e `admin@marketplace.ao` (palavra-passe definida em `ADMIN_PASSWORD`; por omissão `Admin@123` só em desenvolvimento). O cliente usa a app; lojas e administração usam `/login`.

## Testes
Com o backend em modo `SIMULATED` e base de dados com `seed:demo`:
```bash
cd backend && npm test            # 64 verificações ponta a ponta (compra multi-loja, pagamento de 5 s, concorrência, admin…)
npm run test:live                 # 9 verificações do modo LIVE com prestador falso e webhook assinado
cd ../mobile && npm run check     # verificação de sintaxe dos ecrãs
```
`npm test` consome stock da demonstração; para repetir, volte a criar a base de dados (`migrate` + `seed:demo`).

## Pagamentos e produção
Leia `docs/PAGAMENTOS.md`. `SIMULATED` é só para demonstração e o servidor recusa-o com `NODE_ENV=production` (para demonstração pública use `NODE_ENV=staging`). Para vender a sério é preciso um prestador autorizado de Multicaixa Express e ajustar o adaptador em `backend/src/services/payments.js`.

## Limitações conhecidas
- **O APK não vem incluído:** tem de o gerar com a sua conta Expo (`eas build`, ver `docs/HOSPEDAGEM.md`). Enquanto não existir, o botão de download fica desactivado com aviso e a versão web `/app/` funciona.
- **Deploy não exercitado em contas reais:** a imagem Docker, o Render e a Neon não puderam ser usados no ambiente onde o projecto foi desenvolvido (sem acesso a esses serviços). Foram validados localmente todos os passos que a imagem executa (instalação limpa com `npm ci`, compilação, migração, seed, arranque em `staging`, download do APK, ligação SSL por configuração). Faça um primeiro deploy de teste com antecedência.
- **Multicaixa Express:** o adaptador real é genérico e **tem de ser ajustado** à documentação do prestador contratado.
- **Notificações:** guardadas na base de dados e mostradas na app/portal; push (Firebase) e chat ficam para uma fase seguinte.
- **Localizações:** 325 municípios (a lei refere 326) e 376 comunas únicas (refere 378): valide contra o Diário da República.
- Entregas são feitas pela loja; reembolsos são manuais (o administrador é notificado). Não há recuperação de palavra-passe por e-mail/SMS.
- Imagens na base de dados servem bem uma demonstração e volumes pequenos; com muito tráfego migre para S3/Cloudinary.
