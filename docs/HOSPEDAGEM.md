# Hospedagem: Neon + Render + botão de download da app

O projecto sai **num único serviço**: o servidor Node serve a API, o portal das lojas/administração, a página pública
com o botão **“Baixar app”**, a aplicação em versão web (`/app/`, instalável no ecrã principal) e o ficheiro APK
(`/download/app.apk`). A base de dados fica na **Neon** (PostgreSQL gerido).

```
Telemóvel / Navegador ──► https://O-SEU-SITE.onrender.com ──► Neon (PostgreSQL)
                          /            página pública + botão de download
                          /login       lojas e administração
                          /app/        aplicação no navegador (PWA)
                          /download/app.apk   instalador Android
                          /api/...     API
```

## 1. Base de dados na Neon
1. Crie conta em <https://neon.com> e **Create project** (nome `telemoveis`; escolha uma região da Europa, a mais próxima de Angola disponível).
2. No painel do projecto, clique em **Connect**, active **Connection pooling** e copie a *connection string*. Tem este aspecto:
   `postgresql://utilizador:palavra-passe@ep-xxxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require`
3. Guarde-a: é o valor de `DATABASE_URL`. O servidor activa o SSL sozinho e cria as tabelas no primeiro arranque (`migrate`).
4. (Opcional) Teste a ligação no seu computador: `cd backend && DATABASE_URL="..." npm run migrate`.

Notas: no plano gratuito a Neon suspende a base de dados após 5 minutos sem actividade e acorda em poucas centenas de milissegundos no pedido seguinte. O servidor foi preparado para isso (religa sozinho, não faz consultas constantes; a varredura de segurança corre de 10 em 10 minutos, `SWEEP_SECONDS`).

## 2. Servidor no Render
1. Crie um repositório no GitHub e envie o projecto (`backend/downloads/` pode levar o APK, ver passo 3):
   ```bash
   git init && git add . && git commit -m "Marketplace de Telemóveis"
   git branch -M main && git remote add origin https://github.com/O-SEU-UTILIZADOR/telemoveis.git && git push -u origin main
   ```
2. No Render: **New › Blueprint**, escolha o repositório. O ficheiro `render.yaml` já define o serviço Docker e as variáveis.
3. Quando pedir, cole o `DATABASE_URL` da Neon. `JWT_SECRET`, `JWT_REFRESH_SECRET` e `ADMIN_PASSWORD` são gerados automaticamente (veja-os em *Environment*).
4. Clique **Apply**. O primeiro build demora alguns minutos (compila o portal e a app web). Ao terminar, o endereço aparece no topo do serviço.
5. Abra o endereço: deve ver a página pública. Entre em `/login` como administrador (`admin@marketplace.ao` e a `ADMIN_PASSWORD` do Render) ou como loja de demonstração (`loja1@demo.ao` / `Demo@123`).

Limites do plano gratuito do Render: o serviço **adormece após 15 minutos sem visitas** e demora cerca de 1 minuto a acordar no pedido seguinte; há um limite mensal de horas. Para a apresentação, abra o site 1–2 minutos antes. Para uso contínuo escolha um plano pago.

### Variáveis de ambiente
| Variável | Para quê | Valor típico |
|---|---|---|
| `DATABASE_URL` | Ligação à Neon | URL “pooled” com `?sslmode=require` |
| `NODE_ENV` | `staging` = demonstração pública · `production` = vendas reais | `staging` |
| `PAYMENT_MODE` | `SIMULATED` (5 s, sem cobrar) ou `LIVE` | `SIMULATED` |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Segredos das sessões (16+ caracteres) | gerados |
| `ADMIN_PASSWORD` | Palavra-passe inicial do administrador | gerada |
| `SEED_DEMO` | `1` cria lojas/produtos/clientes de demonstração | `1` (demo) · vazio (produção) |
| `APK_URL` | Link directo do APK se não estiver em `backend/downloads/` | vazio |
| `SWEEP_SECONDS` | Intervalo da varredura de segurança | `600` |
| `PUBLIC_URL`, `CORS_ORIGINS` | Só se usar domínio próprio / portal noutro domínio | vazio |

Em modo demonstração (`staging`, `SIMULATED`) o site e a app mostram a faixa **“Modo demonstração – nenhum valor é cobrado”**. O servidor **recusa** arrancar com `NODE_ENV=production` e pagamentos simulados.

## 3. Gerar o APK (Android)
O APK é compilado na nuvem da Expo (precisa de conta gratuita em <https://expo.dev>). O endereço do servidor fica “gravado” dentro do APK, por isso **faça-o depois** de o Render ter o endereço final.

```bash
npm install -g eas-cli
cd mobile
eas login
eas init                      # liga o projecto à sua conta Expo (grava o projectId em app.json)
```
1. Abra `mobile/eas.json` e substitua `https://SUBSTITUA-PELO-SEU-SITE.onrender.com` pelo endereço real do Render (nos perfis `preview` e `production`).
2. Gere o instalador: `eas build -p android --profile preview` (o perfil já está configurado com `buildType: apk`).
3. No fim, o EAS mostra um link para descarregar o ficheiro `.apk`.
4. Coloque-o em **`backend/downloads/marketplace-telemoveis.apk`**, faça `git add`, `commit` e `push`. O Render publica de novo e o botão **“Descarregar para Android”** da página inicial fica activo.
   - Se o ficheiro for maior que 100 MB (limite do GitHub), publique-o em *GitHub Releases* e defina `APK_URL` no Render com o link directo.

O plano gratuito da Expo tem um número limitado de compilações Android e fila de baixa prioridade (em horas de pico pode esperar bastante), por isso não deixe isto para a véspera.

Instalação no telemóvel: abrir o ficheiro descarregado e, se o Android pedir, permitir “instalar aplicações desta origem”. Em iPhone use a versão web: Safari › Partilhar › **Adicionar ao ecrã principal**.

## 4. Correr tudo localmente
```bash
# Com Docker (inclui PostgreSQL próprio)
docker compose up --build            # http://localhost:4000

# Sem Docker (precisa de Node 20+ e PostgreSQL, ou use o URL da Neon)
cd backend && cp .env.example .env   # ajuste DATABASE_URL
cd .. && npm run build               # compila o portal e a app web para backend/public
cd backend && npm install && npm run migrate && npm run seed:demo && npm start
```

## 5. Passar a produção
1. `NODE_ENV=production`, `PAYMENT_MODE=LIVE` e as variáveis do prestador (ver `PAGAMENTOS.md`); `SEED_DEMO` vazio.
2. `ADMIN_PASSWORD` definida **antes do primeiro arranque** (é obrigatória em produção); altere-a depois no painel.
3. Plano pago no Render (sem adormecer) e um plano da Neon com cópias de segurança adequadas; domínio próprio com HTTPS.
4. As imagens ficam na própria base de dados (tabela `ficheiros`), por isso sobrevivem a novos deploys. Com muito volume, migre-as para um armazenamento de objectos (S3/Cloudinary).

## Resolução de problemas
| Sintoma | Causa provável |
|---|---|
| Build do Render termina com erro de memória no passo da app web | O plano gratuito é curto de memória: repita o deploy, ou use um plano com mais memória. |
| `password authentication failed` / `no pg_hba.conf entry` | `DATABASE_URL` copiado incompleto: use o URL completo da Neon, com `?sslmode=require`. |
| O site demora ~1 minuto a abrir | O serviço gratuito do Render estava a dormir. Normal. |
| Primeira operação demora 1–2 s | A Neon acordava da suspensão. Normal. |
| Servidor não arranca: “PAYMENT_MODE=SIMULATED não é permitido…” | Está em `NODE_ENV=production`. Use `staging` para demonstração. |
| Servidor não arranca: “Defina JWT_SECRET…” | Segredos curtos ou de exemplo. Gere com `openssl rand -hex 32`. |
| Botão “Descarregar para Android” desactivado | Ainda não há APK em `backend/downloads/` nem `APK_URL`. |
| A app Android não liga ao servidor | O APK foi gerado com o endereço errado em `eas.json`: corrija e gere de novo. |
