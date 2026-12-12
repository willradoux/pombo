# Arquitetura da Pombo

Monólito modular NestJS com um processo de API e worker, PostgreSQL para dados e fila. Não precisa de Redis nem modelo de IA na VPS.

- Controllers: transporte HTTP, schemas e códigos de resposta.
- EmailsService: autenticação do pedido, idempotência obrigatória e tradução de erros.
- EmailRepository: contrato de persistência; PostgresEmailRepository implementa transações, isolamento por chave e admissão atômica.
- DeliverEmail: caso de uso de entrega, sem SQL ou timers.
- DeliveryRepository: contrato para obter e atualizar trabalhos; adaptador PostgreSQL usa SKIP LOCKED.
- EmailWorker: agendamento, concorrência e encerramento, sem SQL.
- MailTransport: contrato pequeno; implementações SMTP, fake e desabilitada.
- DatabaseService: pool único com limite, transações e encerramento após o worker.

SOLID é aplicado nas fronteiras de persistência e entrega. Evitamos repositórios genéricos, heranças profundas e microserviços. Configuração passa por validação no início, funções têm nomes explícitos e falhas de provedores não carregam conteúdo sensível para logs.

## Garantias e limites

A idempotência de entrada é transacional e por chave de API. O limite global conta queued e sending. Um advisory lock serializa a admissão para impedir excesso e duplicação entre processos; é adequado ao volume inicial, sujeito a medição.

SMTP não oferece idempotência de entrega. Falhas de rede podem acontecer depois de o servidor aceitar uma mensagem, portanto retentativas podem duplicar entregas. Se o processo cair durante envio, a lease expirada vira failed para revisão manual. Falha ao salvar sent também não dispara reenvio imediato. sent significa aceito pelo SMTP, não entregue na caixa de entrada.

O worker processa lotes limitados com concorrência configurável. Os estados e o histórico precisam de uma política de retenção antes de uso volumoso. Quotas por cliente, webhooks de entrega, supressões e testes de carga prolongados continuam pendentes. Esta entrega prepara uma versão inicial para homologação privada, não um serviço público de envios em massa.
