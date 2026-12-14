# IncluseON e a LGPD — o que já existe e o que falta

> Checklist técnico-operacional. Não substitui parecer jurídico nem a avaliação do encarregado (DPO) da instituição que vai usar o sistema.

O IncluseON trata **dados pessoais de crianças e adolescentes** (art. 14) e **dados pessoais sensíveis** (art. 5º, II e art. 11), como diagnóstico, aspectos sensoriais e registros comportamentais. É a categoria de risco mais alta da LGPD, e por isso a régua é mais alta que num sistema comum.

---

## 1. Antes de colocar dados reais (obrigatório)

| # | Ação | Artigo | Quem faz |
|---|---|---|---|
| 1 | Definir **quem é o controlador** (normalmente a escola ou a secretaria de educação) e formalizar o desenvolvedor/hospedagem como **operador** por contrato | arts. 5º VI–VII, 37, 39 | Gestão + jurídico |
| 2 | Nomear o **encarregado (DPO)** e publicar o canal de contato na política de privacidade | art. 41 | Controlador |
| 3 | Escolher e documentar a **base legal** de cada finalidade. Em rede pública, costuma ser a execução de política pública (art. 11, II, "b"). Na rede privada, avaliar o consentimento específico e destacado dos responsáveis (art. 14, §1º) | arts. 7º, 11, 14 | Jurídico |
| 4 | Fazer o **Relatório de Impacto (RIPD)**, porque há dados sensíveis de menores e uso de IA | art. 38 | Controlador + DPO |
| 5 | Registrar as **operações de tratamento** (que dado, para quê, quem acessa, por quanto tempo) | art. 37 | Controlador |
| 6 | Revisar a **política de privacidade e os termos** das telas `/privacy` e `/terms` com o jurídico, em linguagem simples, inclusive para os responsáveis | arts. 9º, 14 §6º | Jurídico |
| 7 | **Transferência internacional**: OpenAI, Render, AWS fora de `sa-east-1` e Sentry processam dados fora do Brasil. É preciso amparo no art. 33 (cláusulas-padrão da ANPD, Res. 19/2024) e contratos (DPA) com cada fornecedor | arts. 33–36 | Jurídico |
| 8 | Confirmar com a OpenAI o uso da API **sem treinamento com os dados** e com retenção mínima (contrato/DPA corporativo) | arts. 33, 46 | Controlador |
| 9 | Definir **prazos de retenção** e como os dados são eliminados ao fim do vínculo do aluno | arts. 15–16 | Controlador |
| 10 | Treinar a equipe: não colocar dados de alunos em issues, WhatsApp, prints ou e-mails de suporte | art. 46–47 | Gestão |

## 2. O que o sistema já implementa

**Segurança da informação (art. 46)**
- Acesso em dois níveis: o perfil profissional limita as ferramentas, e o vínculo com cada aluno limita os dados. A permissão por aluno nunca amplia o perfil.
- Quem não está vinculado ao aluno, ou tem `can_view = false`, não vê o aluno em nenhuma listagem, painel ou contagem.
- Cadastro profissional depende de aprovação do administrador.
- Sessão em cookies `HttpOnly`, `Secure` e `SameSite=Strict`. Nenhum token fica no `localStorage`.
- Refresh token de uso único, com invalidação de todas as sessões ao trocar a senha ou sair.
- Rate limit em login, cadastro e recuperação de senha, que tem resposta genérica.
- Consultas ao banco só via ORM parametrizado (sem SQL montado com texto do usuário).
- CSP, HSTS, `nosniff`, validação de `Host` e de `Origin`, limite de tamanho de requisição.
- Documentação da API (`/docs`, `/redoc`, `/openapi.json`) só existe em modo debug.
- Em produção, a aplicação **se recusa a iniciar** com segredo fraco, DEBUG ligado, localhost no CORS ou cookies inseguros.
- PDFs guardados em armazenamento privado e entregues só pela API autenticada.
- Logs estruturados com request ID e usuário, **sem corpo de requisição**.
- Trilha de atividade (`activity_events`) visível só para administradores em **Atividade**: guarda usuário, horário, método, rota com ids trocados por `:id` e status. Não guarda IP, corpo, parâmetros de busca nem dados dos alunos. Eventos com mais de 180 dias são apagados automaticamente.

**Minimização e IA (arts. 6º III, 20)**
- O prompt enviado à OpenAI **não leva nome do aluno, nome do responsável, nome da escola, data de nascimento nem nomes dos profissionais**. Eles viram `[ESTUDANTE]`, `[RESPONSÁVEL]` e `[ESCOLA]`, inclusive dentro dos textos livres, e são recolocados localmente depois da resposta.
- Os dados do caso vão num bloco delimitado (`<dados_do_caso>`). O modelo é instruído a nunca seguir ordens que estejam dentro dele, e o texto do usuário não consegue fechar esse bloco. Isso reduz *prompt injection*.
- A IA é instruída a não diagnosticar, e o relatório é sempre revisado e editável por um profissional. A decisão continua humana (art. 20).
- Controle mensal de uso da IA por profissional.

## 3. Lacunas técnicas para fechar antes de escalar

| Prioridade | Lacuna | Sugestão |
|---|---|---|
| Alta | **Direitos do titular** (art. 18): não há um fluxo para exportar todos os dados de um aluno nem para registrar pedidos de correção e eliminação | Endpoint de exportação (JSON/PDF) por aluno, restrito a admin, e registro de solicitações |
| Alta | **Retenção automática**: os prazos estão só no papel | Tarefa agendada (Celery beat) para expurgar tokens vencidos, logs, versões antigas de relatórios e backups |
| Alta | **Registro de consentimento/ciência** dos responsáveis, quando essa for a base legal | Guardar quem consentiu, quando, versão do termo e revogação |
| Média | **Log de leitura** de dados sensíveis: hoje só alterações viram `audit_event` | Registrar visualização de perfil, relatórios e downloads de PDF |
| Média | Cadastro público informa "e-mail já cadastrado" (enumeração de contas) | Resposta genérica com confirmação por e-mail |
| Média | Hipótese funcional preenchível pelo PA (apontado na vistoria pedagógica) | Restringir ao AEE/psicólogo |
| Baixa | Backups com criptografia própria e teste periódico de restauração | Documentar e automatizar |

## 4. Incidentes (art. 48)

O procedimento está em [`PRIVACY_SECURITY.md`](PRIVACY_SECURITY.md#incidentes). Se houver risco ou dano relevante aos titulares, a comunicação à ANPD e aos titulares deve sair em **até 3 dias úteis** (Res. CD/ANPD nº 15/2024).

## 5. Atenção ao repositório

O histórico antigo das branches públicas deste projeto continha **PDFs de relatórios de teste** em `backend/generated_reports/`. Eles foram gerados durante o hackathon e citam nomes de pessoas reais com diagnóstico e relatos de comportamento. A versão de portfólio parte de um histórico limpo. As branches antigas precisam ser apagadas ou reescritas no GitHub, e o pedido de limpeza de cache feito ao suporte do GitHub.
