# Pombo

## Organização

Monólito modular NestJS. Controllers cuidam de HTTP; serviços coordenam casos de uso; repositórios concentram SQL. Usar contratos pequenos onde há troca de implementação ou teste. Não adicionar microserviços, Redis ou dependências sem necessidade demonstrada.

Configuração em src/config/environment.ts, validada no início. Pool PostgreSQL compartilhado por DatabaseModule. Worker encerra antes do pool. Consultar a documentação oficial da versão instalada antes de alterar APIs do NestJS.

## Validação

Executar npm run lint, npm test -- --runInBand, npm run build e npm run test:e2e -- --runInBand. Os e2e usam somente o banco isolado pombo_test em 127.0.0.1:55439, conforme docs/DEPLOY.md. Nunca usar dados ou credenciais de produção nos testes.

## Git e deploy

Seguir docs/GITFLOW.md. Features vão para develop; releases para main. Não publicar segredos, arquivos .env, logs ou node_modules. Preservar a identidade Git configurada. Docker e VPS seguem docs/DEPLOY.md e o padrão do repositório willradoux/devops. Observe permanece fora do escopo.
