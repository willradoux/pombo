# Execução e VPS

Referência: willradoux/devops, manual-vps.md revisado em 09/12/2026. Consulta somente leitura confirmou 1 vCPU, aproximadamente 4 GB de RAM e serviços existentes. Usar o Caddy compartilhado, sem abrir portas da aplicação ou banco.

## Validação local

Node 24 e Docker. Nenhum teste lê .env ou envia e-mail real. O PostgreSQL de teste tem credenciais fictícias, porta 55439 e armazenamento temporário.

```powershell
npm ci
docker compose -f compose.test.yml up -d --wait
$env:DATABASE_URL='postgresql://pombo_test:pombo_test_local@127.0.0.1:55439/pombo_test'
npm run db:migrate
npm run lint
npm test -- --runInBand
npm run build
npm run test:e2e -- --runInBand
docker build --target runtime -t pombo:local .
docker compose -f compose.test.yml down
```

Os e2e limpam as tabelas do banco isolado pombo_test. Não apontá-los para outro banco.

## Preparação do primeiro deploy

1. Aprovar a feature em develop e estabilizar release/* antes de main. A publicação de imagens é manual na main e produz sha-xxxxxxx e sha-xxxxxxx-migrate no GHCR. Não há deploy automático neste estágio.
2. Garantir CI verde, acesso da VPS às imagens e backup PostgreSQL com restauração testada.
3. Criar /srv/apps/pombo com dono deploy. Instalar deploy/compose.yml como compose.yml e preencher .env com permissão 600: DATABASE_URL (host postgres), POSTGRES_USER/PASSWORD/DB, ADMIN_API_KEY aleatória e os limites de .env.example. Não usar credenciais de exemplo.
4. Inicialmente usar MAIL_TRANSPORT=disabled e MAIL_WORKER_ENABLED=false. Para entrega, configurar SMTP_HOST/PORT/USER/PASSWORD e remetentes autorizados, depois smtp e worker true. O transporte exige TLS.
5. Antes de subir a aplicação, aplicar migrations da mesma versão:

```sh
cd /srv/apps/pombo
export IMAGE_TAG=sha-xxxxxxx
docker compose up -d --wait postgres
docker compose --profile migration run --rm migrate
# Só prosseguir se a migration terminar com código 0.
deploy pombo "$IMAGE_TAG"
```

6. Configurar o domínio escolhido no Caddy compartilhado usando deploy/site.caddy como exemplo; apontar DNS, validar a configuração e recarregar.
7. Validar /health, /ready, autenticação e um envio autorizado; medir consumo e filas. Cadastrar a chave com POST /admin/api-keys e x-admin-key, armazenando o retorno uma única vez.

O serviço de migration tem profile próprio para não ser confundido com um serviço contínuo pelo script deploy. O rollback do devops volta a imagem, não o banco: migrations devem ser retrocompatíveis e executadas com backup.

## Orçamento inicial

API e worker no mesmo container: API_MEMORY_LIMIT=256m e API_CPU_LIMIT=0.30. PostgreSQL: POSTGRES_MEMORY_LIMIT=512m e POSTGRES_CPU_LIMIT=0.20. Migration pontual: MIGRATE_MEMORY_LIMIT=512m e MIGRATE_CPU_LIMIT=0.25. Não iniciar outro Caddy. Tetos iniciais para homologação; ajustar por RSS, CPU e backlog medidos.

WORKER_CONCURRENCY=2, QUEUE_POLL_INTERVAL_MS=30000, QUEUE_BATCH_SIZE=10, QUEUE_MAX_PENDING=1000, DB_POOL_MAX=3. Todos são configuráveis e validados. O heap V8 de 192 MiB não equivale ao RSS; caso haja OOM, rever o orçamento antes do release. Logs têm rotação 10 MiB x 3 por container.

Pendências para produção: domínio, credenciais SMTP, secrets/acesso GHCR e instalação do Compose na VPS; retenção de mensagens e medição de carga. Não vincular Observe nesta entrega.
