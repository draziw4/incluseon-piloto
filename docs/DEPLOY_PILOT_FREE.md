# Piloto gratuito para validação profissional

Este ambiente serve exclusivamente para apresentação, teste funcional e coleta de feedback. Ele não é produção e não deve receber dados pessoais, clínicos ou educacionais reais.

## Arquitetura gratuita

- Um Render Web Service gratuito executa o frontend React e a API FastAPI na mesma origem.
- Um Render Postgres gratuito armazena somente dados sintéticos e feedbacks.
- Um Render Key Value gratuito mantém rate limit e rotação de sessão.
- O worker Celery, o MinIO e a OpenAI ficam desativados no piloto.
- Relatórios demonstrativos são gerados localmente, sem envio de dados a IA externa.
- O PDF é regenerado a partir do conteúdo salvo no banco, portanto não depende do filesystem efêmero.

O Blueprint está em `render.pilot-free.yaml` e usa `infra/render/pilot/Dockerfile`.

## Limitações esperadas

- O serviço pode adormecer após 15 minutos sem acesso e levar aproximadamente um minuto para despertar.
- O banco gratuito do Render expira após 30 dias e não possui backup.
- O Key Value gratuito pode perder dados em reinicializações.
- A plataforma pode suspender os serviços se os limites mensais gratuitos forem excedidos.
- O ambiente fica nos Estados Unidos; por isso, somente dados sintéticos são permitidos.

## Contas e autenticação

O piloto aceita três formas de acesso:

- conta administrativa criada somente pelas variáveis protegidas do Render;
- conta profissional inicial criada pelo `seed_pilot.py`;
- cadastro público de novos profissionais em `/register`.

O cadastro público nunca recebe o perfil pelo navegador. Toda nova conta é criada no backend exclusivamente como `psychologist`, exige senha com pelo menos 12 caracteres e aceite dos termos. As rotas públicas possuem limite de tentativas no Redis.

Também é possível entrar ou criar a conta com Google Identity Services. O backend valida o ID token diretamente com o Google, exige `email_verified=true` e usa o `sub` como identificador estável. Se o e-mail verificado já existir, a identidade Google é vinculada à conta profissional existente.

Para habilitar Google no Render:

1. Criar uma credencial OAuth 2.0 do tipo **Aplicativo da Web** no Google Cloud.
2. Adicionar `https://incluseon-piloto-validacao.onrender.com` em **Origens JavaScript autorizadas**.
3. Não é necessária URI de redirecionamento porque o botão envia a credencial ao callback JavaScript.
4. Gravar somente o **Client ID** na variável `GOOGLE_CLIENT_ID`; o Client Secret não é usado nem deve ser enviado ao frontend.
5. Em modo de teste no Google Cloud, adicionar cada conta Google avaliadora à lista de usuários de teste.

As páginas públicas `/privacy` e `/terms` documentam o uso básico de identidade e a proibição de dados reais neste piloto.

## Credenciais iniciais

O deploy exige cinco variáveis não versionadas:

- `PILOT_ADMIN_EMAIL`
- `PILOT_ADMIN_PASSWORD`, com no mínimo 12 caracteres
- `PILOT_PROFESSIONAL_NAME`
- `PILOT_PROFESSIONAL_EMAIL`
- `PILOT_PROFESSIONAL_PASSWORD`, com no mínimo 12 caracteres

O script `backend/script/seed_pilot.py` é idempotente. A cada inicialização, garante os dois usuários, restaura as senhas definidas no ambiente e mantém um cenário sintético mínimo para teste.

Nunca envie essas credenciais para issues públicas nem as grave no repositório.

## Fluxo do avaliador

1. Criar uma conta profissional com e-mail e senha, usar Google ou entrar com o usuário profissional fornecido.
2. Navegar pelos módulos usando somente o `Aluno Demonstração 01`.
3. Clicar em `Enviar feedback` na tela em que encontrou o problema ou melhoria.
4. Informar tipo, resumo, relato e resultado esperado sem dados pessoais.
5. Acompanhar o retorno em `Feedback do piloto`.
6. Quando o item estiver `Aguardando validação`, testar novamente e confirmar o aceite.

## Fluxo do administrador

1. Entrar com a conta administrativa.
2. Abrir `Feedback do piloto`.
3. Classificar cada item como recebido, em análise, implementado, aguardando validação ou aprovado.
4. Registrar uma resposta curta para o avaliador.
5. Implementar alterações em branch curta e repetir a validação antes de publicar.

## Como uma alteração chega ao piloto

1. O push na `main` inicia o CI: lint, testes do frontend, testes do backend com PostgreSQL e Redis, comparação entre os modelos do ORM e as migrações, e auditoria de dependências.
2. O job `pilot` constrói a mesma imagem usada no Render, sobe o sistema com banco e Redis e testa tela, login e leitura (`infra/render/pilot/smoke-test.sh`).
3. Com todos os checks verdes, o Render publica sozinho (`autoDeployTrigger: checksPass`). As migrações rodam na inicialização.
4. `GET /api/ready` mostra a versão no ar. O workflow **Manter piloto acordado**, que também pode ser executado manualmente, compara essa versão com a `main`.

Para desfazer um deploy, use **Rollback** no painel do Render. O rollback não desfaz migrações do banco.

## Ligar a IA da OpenAI

O piloto começa no modo demonstrativo, sem IA externa. Antes de ligar, resolva os itens de base legal e transferência internacional de `docs/LGPD.md` ou mantenha somente dados fictícios.

1. Na OpenAI, crie um projeto só para este ambiente e gere uma chave com as configurações da próxima seção.
2. No painel do Render, em **Environment**, preencha `OPENAI_API_KEY` com a chave e `PILOT_DEMO_MODE` com `false`, e use **Save and deploy**. Não grave a chave no repositório.
3. Opcional: `OPENAI_MODEL` troca o modelo (padrão `gpt-6.1-terra`).
4. Como administrador, abra **Estudos de Caso IA > Modelo do estudo de caso** e ajuste seções, orientações e exemplos.
5. Gere um estudo com o aluno fictício e revise o resultado.

Para desligar, volte `PILOT_DEMO_MODE` para `true`.

Essas duas variáveis ficam só no painel (`sync: false` no Blueprint). Se não existirem, a imagem usa o modo demonstrativo. Não volte a colocar valores fixos no `render.pilot-free.yaml`: a sincronização do Blueprint sobrescreveria o painel.

### Limites e validade da chave

Os valores são sugestões para o piloto; ajuste conforme o uso.

| Configuração na OpenAI | Sugestão |
|---|---|
| Limite mensal do projeto | US$ 10, com **Enforce a hard limit** ligado (sem isso, só avisa) |
| Alertas de gasto | US$ 5 e US$ 8 |
| Recarga automática de créditos | Desligada |
| Modelos permitidos no projeto | Somente o modelo em uso (padrão `gpt-6.1-terra`) |
| Tipo de chave | Conta de serviço (service account) do projeto |
| Permissão | Somente criar respostas (Responses API), se a opção existir |
| Validade | 90 dias, se a opção existir |

O bloqueio por gasto não é instantâneo e pode passar um pouco do limite. O sistema também limita cada profissional a 30 estudos por mês e 60 reescritas por dia, mas não tem um teto somando todos.

Para trocar a chave, uns 10 dias antes do vencimento:

1. Crie a chave nova. Se usar limite por chave, defina-o de novo.
2. Troque `OPENAI_API_KEY` no Render e use **Save and deploy**.
3. Gere um estudo com o aluno fictício.
4. Só então revogue a chave antiga.

Se a chave vazar, revogue-a imediatamente, antes de criar outra. Com a chave vencida ou o limite atingido, só a IA para; o resto do sistema continua funcionando.

## Checklist após o deploy

1. `GET /api/ready` retorna `"status":"ready"` e os 7 primeiros caracteres do commit em `version`.
2. O frontend abre em `/` e redireciona para `/login` sem sessão.
3. O login profissional mostra o aviso de ambiente de validação.
4. Existe somente o aluno sintético esperado.
5. O feedback pode ser criado, listado e respondido pelo administrador.
6. O relatório demonstra claramente `sem IA externa`.
7. O PDF começa com a assinatura `%PDF` e abre corretamente.
8. A criação pública em `POST /api/users` continua protegida.
9. O cadastro em `/register` cria somente um usuário `psychologist` e inicia a sessão em cookie seguro.
10. `GET /api/auth/config` expõe apenas as capacidades públicas e o Client ID do Google.
11. Um token Google inválido ou com e-mail não verificado é recusado.

## Encerramento do piloto

Antes dos 30 dias, exporte apenas os feedbacks que não contenham dados pessoais. Depois, exclua o Blueprint e confirme a remoção do banco e do Key Value no painel do Render.
