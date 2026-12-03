const STUDIO = process.env.STUDIO_NAME || 'Estúdio';
const brl = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const when = (b) => {
  const [y, m, d] = b.date.split('-');
  const hh = (n) => String(n).padStart(2, '0') + ':00';
  return `${d}/${m}/${y}, ${hh(b.hour)} às ${hh(b.hour + 1)}`;
};

async function sendEmail(to, subject, text) {
  if (!process.env.RESEND_API_KEY) return console.log('[e-mail desativado]', to, subject);
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

// Mensagens iniciadas pela empresa no WhatsApp exigem um modelo (template) aprovado pela Meta.
async function sendWhats(phone, template, params) {
  if (!process.env.WA_TOKEN || !process.env.WA_PHONE_ID || !template)
    return console.log('[WhatsApp desativado]', phone, template);
  const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WA_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: '55' + phone,
      type: 'template',
      template: {
        name: template,
        language: { code: 'pt_BR' },
        components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }],
      },
    }),
  });
  if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${await r.text()}`);
}

export async function notifyBooking(b, price) {
  const text =
    `Olá, ${b.name}! Sua reserva no ${STUDIO} está confirmada.\n\n` +
    `Horário: ${when(b)}\nValor: ${brl(price)}\nCódigo para cancelar: ${b.code}`;
  const res = await Promise.allSettled([
    sendEmail(b.email, `Reserva confirmada – ${STUDIO}`, text),
    // Modelo WhatsApp: {{1}} nome, {{2}} horário, {{3}} valor, {{4}} código
    sendWhats(b.phone, process.env.WA_TEMPLATE_CONFIRM, [b.name, when(b), brl(price), b.code]),
  ]);
  res.forEach((r) => r.status === 'rejected' && console.error('Falha no envio:', r.reason));
}

export async function notifyCancel(b) {
  const text = `Olá, ${b.name}. Sua reserva de ${when(b)} no ${STUDIO} foi cancelada.`;
  const res = await Promise.allSettled([
    sendEmail(b.email, `Reserva cancelada – ${STUDIO}`, text),
    // Modelo WhatsApp: {{1}} nome, {{2}} horário
    sendWhats(b.phone, process.env.WA_TEMPLATE_CANCEL, [b.name, when(b)]),
  ]);
  res.forEach((r) => r.status === 'rejected' && console.error('Falha no envio:', r.reason));
}
