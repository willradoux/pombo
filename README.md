# Pombo

API de e-mails transacionais inspirada no pombo-correio. NestJS, PostgreSQL e SMTP, com fila no próprio banco e worker no processo da API.

## API

| Método | Caminho | Uso |
| --- | --- | --- |
| GET | /v1 | Identidade e transporte habilitado |
| GET | /health | Processo respondendo |
| GET | /ready | Banco e tabela de e-mails disponíveis |
| POST | /admin/api-keys | Criar chave com remetentes permitidos; x-admin-key |
| POST | /v1/emails | Enfileirar; Bearer e Idempotency-Key obrigatórios |
| GET | /v1/emails/:id | Consultar envio da própria chave |

POST /v1/emails responde 202 com id/status. Exemplo de corpo:

```json
{"from":"robot@example.com","to":["destinatario@example.com"],"subject":"Olá","text":"Mensagem da Pombo"}
```

O remetente precisa estar autorizado na chave e no provedor SMTP. sent indica aceitação pelo SMTP. Não há garantia de entrega única via SMTP nem confirmação de chegada à caixa de entrada.

## Desenvolvimento e entrega

- [Arquitetura SOLID e responsabilidades](docs/ARQUITETURA.md)
- [Validação local, Docker e deploy](docs/DEPLOY.md)
- [Gitflow](docs/GITFLOW.md)

Node.js 24. Use .env.example para desenvolvimento e configure credenciais próprias para produção. Os testes usam somente um PostgreSQL local isolado e transporte fake. A aplicação exige banco e chave administrativa; não há fallback de persistência em memória.

A versão inicial é destinada à homologação privada. Retenção, quotas por cliente, webhooks e supressões serão entregues antes de ampliar o uso público. Observe permanece fora do escopo.
