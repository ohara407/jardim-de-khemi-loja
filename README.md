# O Jardim de Khemi — loja e API pública

Este repositório contém somente a interface pública da loja e sua API de
catálogo, checkout, métricas e webhook. O build usa exclusivamente
`src/storefront.tsx`; a interface administrativa não é incluída no bundle. Em
`APP_MODE=storefront`, `/admin` e `/api/admin/*` respondem 404.

## Executar localmente

```sh
npm ci
npm run lint
npm test
npm run db:migrate
npm run build
npm start
```

Configure `DATABASE_URL` e `APP_MODE=storefront` no ambiente do servidor. As
migrações criam `products`, `orders`, `funnel_events` e `admin_settings`, sem
dados fictícios de clientes. O PostgreSQL compartilhado com o serviço admin é
referenciado pela conexão interna do Render.

## Variáveis de produção (somente backend)

- `STORE_WHATSAPP_NUMBER`
- `STORE_PIX_KEY`
- `MERCADO_PAGO_ACCESS_TOKEN`
- `MERCADO_PAGO_WEBHOOK_SECRET`
- `DATABASE_URL`

Não use essas variáveis com prefixo `VITE_`. As duas credenciais Mercado Pago
devem ser configuradas diretamente no Render. O checkout PIX usa a API Mercado
Pago quando o token está disponível; a notificação válida confirma o pagamento
após consulta autenticada à API do provedor. O checkout Pro também inclui a
referência do pedido.

Configure o webhook Mercado Pago para
`https://<host-da-loja>/api/webhooks/mercadopago`. A assinatura
`x-signature` é verificada por HMAC-SHA256 com comparação timing-safe; pedidos
são marcados como pagos de forma idempotente.
