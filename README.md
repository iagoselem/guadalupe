# Agenda do Estúdio – envio automático de confirmações

Servidor Node.js (Express + SQLite) que recebe reservas, impede horário duplicado e envia
confirmação por **e-mail (Resend)** e **WhatsApp (Meta Cloud API)** na reserva e no cancelamento.

## Rodar
1. Instale o Node 18+ e rode `npm install`.
2. Copie `.env.example` para `.env` e preencha. Sem chaves, o app funciona e só registra no console.
3. `node --env-file=.env server.js` e abra http://localhost:3000

## E-mail (Resend)
Crie conta em resend.com, verifique seu domínio e coloque `RESEND_API_KEY` e `MAIL_FROM`.

## WhatsApp (Meta Cloud API)
Precisa de conta Meta Business, número verificado e **modelos de mensagem aprovados** (pt_BR).
Mensagens enviadas pela empresa, sem o cliente ter escrito antes, só podem ser modelos.
- `reserva_confirmada`: "Olá, {{1}}! Sua reserva está confirmada: {{2}}. Valor: {{3}}. Código para cancelar: {{4}}"
- `reserva_cancelada`: "Olá, {{1}}. Sua reserva de {{2}} foi cancelada."
Preencha `WA_TOKEN` e `WA_PHONE_ID` (e os nomes dos modelos, se mudar).

## Painel do dono
`GET /api/admin/bookings` com o cabeçalho `Authorization: Bearer <ADMIN_TOKEN>` lista tudo com contatos.
`DELETE /api/bookings/:id` com o mesmo cabeçalho cancela qualquer reserva.

## Publicar
Qualquer hospedagem com Node e disco persistente (Render, Railway, Fly.io, VPS). Use HTTPS e
guarde o arquivo `studio.db` (contém CPF) com backup e acesso restrito.
