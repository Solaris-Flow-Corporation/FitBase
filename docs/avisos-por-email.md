# Avisos de vencimento por e-mail

Todo dia, o FitBase envia ao aluno (que tem e-mail cadastrado) um aviso **7 dias antes**, **3 dias antes** e **no dia** do vencimento do plano. É um extra: o botão Cobrar/Lembrar pelo WhatsApp continua igual.

## Como funciona

- O Cloud Scheduler chama `POST /api/cron/expiry-reminders` uma vez por dia, com `Authorization: Bearer <CRON_SECRET>`.
- A rota lê os alunos de todas as contas (firebase-admin), calcula os dias até o vencimento **no fuso America/Fortaleza** e envia pelo Resend.
- Cada aviso enviado é marcado no aluno (`emailReminders: { forExpiry, d7, d3, d0 }`). A marca é gravada **antes** do envio, então duas execuções ao mesmo tempo nunca enviam duas vezes. Se o envio falha, a marca é desfeita para a nova tentativa.
- A marca vale para um vencimento (`forExpiry`). Renovou? O vencimento muda e os três avisos valem de novo, sem mexer nas telas de renovação.
- Não recebem aviso: aluno sem e-mail, com e-mail inválido, que se descadastrou (`emailOptOut: true`) ou marcado como vencido (esse é caso de cobrança).
- Remetente: nome da academia, no endereço `EMAIL_FROM_ADDRESS`. Reply-to: e-mail da conta do dono.
- Todo e-mail traz o link de descadastro (assinado). Abrir o link só mostra a confirmação; o descadastro acontece no botão (ou no "um clique" do programa de e-mail).

Limites a saber: se o Scheduler ficar um dia inteiro sem rodar, o aviso daquele dia não sai depois (os avisos são exatamente em 7, 3 e 0 dias). Se um envio falhar ou passar do limite de 300 por execução, a rota responde 500 e o Scheduler tenta de novo.

## Configuração (nesta ordem)

1. **Resend**: crie a conta, verifique o domínio do remetente (registros DNS que o Resend mostra: SPF e DKIM) e crie uma chave de API.
2. **Segredos** (antes de publicar, senão o rollout falha):
   ```bash
   firebase apphosting:secrets:set resend-api-key
   firebase apphosting:secrets:set cron-secret          # texto aleatório longo
   firebase apphosting:secrets:set unsubscribe-secret   # texto aleatório longo, 32+ caracteres
   ```
   Gerar um texto aleatório: `openssl rand -base64 32`. Trocar o `unsubscribe-secret` invalida os links de e-mails já enviados.
3. **apphosting.yaml**: troque `APP_URL` (endereço público do app) e `EMAIL_FROM_ADDRESS` (ex.: `avisos@seudominio.com.br`). Enquanto tiverem o texto `SEU-...`, nada é enviado.
4. **Publique** o app.
5. **Teste sem enviar**: lista quem receberia aviso hoje, sem enviar e sem marcar nada.
   ```bash
   curl -X POST "https://SEU-APP.web.app/api/cron/expiry-reminders?dryRun=1" \
     -H "Authorization: Bearer SEU_CRON_SECRET"
   ```
6. **Cloud Scheduler** (todo dia às 08h de Fortaleza, com nova tentativa se a rota responder erro):
   ```bash
   gcloud scheduler jobs create http avisos-vencimento-fitbase \
     --project studio-3911788033-fbe51 --location us-central1 \
     --schedule "0 8 * * *" --time-zone "America/Fortaleza" \
     --uri "https://SEU-APP.web.app/api/cron/expiry-reminders" \
     --http-method POST \
     --headers "Authorization=Bearer SEU_CRON_SECRET" \
     --max-retry-attempts 3 --min-backoff 5m
   ```

## Desenvolvimento

- `npm test` roda os testes (precisa de Node 22.6 ou mais novo).
- Para rodar a rota localmente: `gcloud auth application-default login` e as variáveis do `apphosting.yaml` no ambiente.
