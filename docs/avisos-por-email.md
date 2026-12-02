# Avisos de vencimento por e-mail (Vercel)

Todo dia, o FitBase envia ao aluno (que tem e-mail cadastrado) um aviso **7 dias antes**, **3 dias antes** e **no dia** do vencimento do plano. É um extra: o botão Cobrar/Lembrar pelo WhatsApp continua igual.

## Como funciona

- O **Vercel Cron** (definido no `vercel.json`) chama `/api/cron/expiry-reminders` duas vezes por dia: por volta das 08h e das 13h de Fortaleza (11h e 16h UTC; no plano Hobby o Vercel escolhe qualquer minuto dentro dessa hora). O Vercel envia sozinho o `CRON_SECRET` no cabeçalho `Authorization`.
- A rota lê os alunos de todas as contas (firebase-admin), calcula os dias até o vencimento **no fuso America/Fortaleza** e envia pelo Resend.
- Cada aviso enviado é marcado no aluno (`emailReminders: { forExpiry, d7, d3, d0 }`). A marca é gravada **antes** do envio, então execuções repetidas ou ao mesmo tempo nunca enviam duas vezes. Se o envio falha, a marca é desfeita.
- **Por que duas execuções por dia:** o Vercel não repete uma chamada que falhou nem garante a entrega. A segunda execução refaz o que ficou pendente (falha de envio, tempo esgotado) sem duplicar nada.
- A marca vale para um vencimento (`forExpiry`). Renovou? O vencimento muda e os três avisos valem de novo, sem mexer nas telas de renovação.
- Não recebem aviso: aluno sem e-mail, com e-mail inválido, que se descadastrou (`emailOptOut: true`) ou marcado como vencido (esse é caso de cobrança).
- Remetente: nome da academia, no endereço `EMAIL_FROM_ADDRESS`. Reply-to: e-mail da conta do dono.
- Todo e-mail traz o link de descadastro (assinado). Abrir o link só mostra a confirmação; o descadastro acontece no botão (ou no "um clique" do programa de e-mail).

Limites a saber: cada execução tem 60 s e envia cerca de 1 e-mail a cada 0,6 s (limite do Resend); o que não couber sai na execução seguinte. Se o Vercel falhar nas duas execuções de um dia, os avisos daquele dia não saem depois (eles são exatamente em 7, 3 e 0 dias). Cron só roda no deploy de **produção**.

## Configuração (nesta ordem)

1. **Resend**: crie a conta, verifique o domínio do remetente (os registros DNS que o Resend mostra: SPF e DKIM) e crie uma chave de API.
2. **Chave do Firebase** (para o servidor ler os alunos): no Firebase Console, Configurações do projeto → Contas de serviço → **Gerar nova chave privada**. Vai baixar um arquivo `.json`; guarde, não coloque no GitHub.
3. **Variáveis no Vercel** (Project → Settings → Environment Variables, ambiente Production). Marque como *Sensitive* as que são segredos:

   | Variável | Valor |
   | --- | --- |
   | `RESEND_API_KEY` | chave de API do Resend (segredo) |
   | `EMAIL_FROM_ADDRESS` | endereço no seu domínio, ex.: `avisos@seudominio.com.br` |
   | `CRON_SECRET` | texto aleatório só com letras e números, 32+ caracteres (segredo) |
   | `UNSUBSCRIBE_SECRET` | outro texto aleatório, 32+ caracteres (segredo). Trocar depois invalida os links de e-mails já enviados |
   | `FIREBASE_SERVICE_ACCOUNT_KEY` | todo o conteúdo do arquivo `.json` da etapa 2 (segredo) |
   | `APP_URL` | opcional: só se usar domínio próprio no app (`https://app.seudominio.com.br`). Sem ela vale o endereço de produção do Vercel |

   Texto aleatório sem terminal: use um gerador de senhas e desmarque símbolos.
4. **Faça um novo deploy** (Deployments → Redeploy): as variáveis só valem em deploys novos.
5. **Teste sem enviar** (lista quem receberia aviso hoje, sem enviar e sem marcar nada):
   ```bash
   curl "https://SEU-APP.vercel.app/api/cron/expiry-reminders?dryRun=1" \
     -H "Authorization: Bearer SEU_CRON_SECRET"
   ```
6. Acompanhe em Project → Schedules → Cron Jobs → *View Logs*. A resposta traz `sent`, `failed`, `deferred` e os motivos de quem foi pulado.

## Arquivamento automático (Desistentes)

A mesma rotina diária arquiva quem está com o plano vencido há mais de 30 dias.

- **23 dias vencido:** o aluno (se tiver e-mail válido e não tiver pedido para parar) recebe "Seu cadastro será arquivado no FitBase da {academia}", com a data.
- **30 dias vencido (e 7 dias depois do aviso):** o cadastro vai para a aba **Desistentes** e o aluno recebe "Seu cadastro foi arquivado". Sem e-mail, o arquivamento acontece sem aviso.
- Quem já estava vencido há muito tempo recebe primeiro o aviso e só é arquivado 7 dias depois.
- Na aba Desistentes o cartão mostra o selo **Arquivado** e os botões Pix e Dinheiro. Registrar o pagamento devolve o aluno à lista principal, em dia.
- Os arquivados ficam em `users/{uid}/archivedMembers` e não entram nas leituras da lista principal.
- **Antes da primeira execução real**, rode o teste sem enviar (`?dryRun=1`): a resposta traz `arquivamento.wouldWarn` e `arquivamento.wouldArchive`.

## Desenvolvimento

- `npm test` roda os testes (precisa de Node 22.6 ou mais novo).
- Para rodar a rota localmente, coloque as variáveis da tabela num `.env.local` e chame `http://localhost:9002/api/cron/expiry-reminders?dryRun=1` com o cabeçalho `Authorization`.

## E-mail de "Esqueci a senha"

Sai pelo Resend, com o mesmo remetente (`EMAIL_FROM_ADDRESS`, nome "FitBase"), pela rota `POST /api/auth/password-reset`. O servidor gera o link de redefinição do Firebase e envia no e-mail do FitBase. Usa as mesmas variáveis `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS` e `FIREBASE_SERVICE_ACCOUNT_KEY`.

- Sempre responde igual, exista a conta ou não, para não revelar quem tem cadastro.
- Limite de 3 pedidos por hora por e-mail e 10 por hora por rede (guardado na coleção `passwordResets`, que só o servidor acessa).
- Se o envio pelo Resend falhar, a tela usa o e-mail padrão do Firebase para o link chegar do mesmo jeito.
- A página onde a pessoa digita a nova senha continua sendo a do Firebase (endereço `...firebaseapp.com`).
