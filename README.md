<div align="center">

# IncluseON

**Plataforma de acompanhamento educacional inclusivo para equipes escolares, AEE e profissionais de apoio.**

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-async-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Terraform](https://img.shields.io/badge/Terraform-AWS-844FBA?logo=terraform&logoColor=white)

</div>

<!-- Coloque aqui um GIF ou print da tela principal: docs/screenshots/dashboard.png -->

## O problema

Em muitas escolas, o acompanhamento de alunos neurodivergentes fica espalhado em cadernos, planilhas e mensagens de WhatsApp. Cada profissional (AEE, profissional de apoio, psicólogo, supervisor) registra de um jeito, e a evolução do aluno se perde entre um ano e outro.

## A solução

O IncluseON centraliza esse acompanhamento num lugar só, com **permissões por profissional e por aluno**:

- **Registros comportamentais (ABA)**: antecedente, comportamento, consequência, intensidade, ambiente e eficácia da estratégia.
- **Instrumentais do estudo de caso** conforme a PNEEI (Caderno Pedagógico 3, MEC 2026): entrevista com a família, ficha de observação pedagógica e análise das barreiras, potencialidades e apoios.
- **Estudo de caso com IA**: segue um modelo editável pelo administrador, com seções e exemplos. O profissional revisa, acrescenta ou refaz cada seção antes de exportar o PDF. Os pedidos ficam no PostgreSQL e são processados em segundo plano (Celery + Redis). Os nomes cadastrados do aluno, do responsável e da escola são trocados antes do envio.
- **Relatórios diários do profissional de apoio**, com fluxo de revisão e devolutiva do AEE.
- **PAEE, PEI e metas**, com PDF e aviso de revisão semestral do PAEE, atendimentos, linha do tempo integrada e painel de análise com gráficos.
- **Central de notificações** por perfil: vínculos, relatórios para revisar, aniversários e cadastros pendentes.
- **Organização por turmas e pastas com arrastar e soltar**, atualização otimista e botão de desfazer. Há também um menu "Mover para…" para quem usa teclado ou celular.
- Interface com transições, entradas em cascata, contagem animada nos indicadores e skeletons de carregamento, tudo respeitando `prefers-reduced-motion`.
- Guia de orientação profissional e coleta de feedback do piloto.

## Arquitetura

```mermaid
flowchart LR
    U[Usuário] --> FE[React + Vite<br/>SPA]
    FE -- cookies HttpOnly --> API[FastAPI<br/>async]
    API --> DB[(PostgreSQL)]
    API -- fila --> R[(Redis)]
    R --> W[Celery worker]
    W -- prompt pseudonimizado --> AI[OpenAI API]
    W --> S3[(S3 / storage<br/>privado)]
    API --> S3
```

| Camada | Tecnologias |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Hook Form + Zod, Recharts. Organizado por funcionalidade (`src/features/*`), com rotas carregadas sob demanda |
| Backend | FastAPI, SQLAlchemy 2 async + asyncpg, Alembic (23 migrações), Pydantic v2, PyJWT, pwdlib (Argon2), Celery, ReportLab, login com Google |
| Infra | Docker Compose, Terraform (VPC, ECS Fargate, RDS, ElastiCache, S3, CloudFront, ACM, alarmes do CloudWatch e orçamento), deploy na AWS via GitHub Actions com OIDC, blueprint para Render |
| Qualidade | CI com lint, build, testes com Postgres e Redis reais, `npm audit`, `pip-audit`, build das imagens e `terraform validate` |

## Segurança e privacidade

Por lidar com dados sensíveis de menores, segurança foi tratada como requisito, não como extra:

- **Controle de acesso em duas camadas**: o perfil define as ferramentas ([`access_policy.py`](backend/access_policy.py)), e o vínculo com cada aluno define os dados ([`permissions_service.py`](backend/services/permissions_service.py)). A permissão por aluno nunca amplia o que o perfil permite.
- **Sessão em cookies** `HttpOnly` + `Secure` + `SameSite=Strict`, refresh token de uso único e revogação por versão de token. Nada sensível no `localStorage`.
- **Validação de configuração em produção**: a API não sobe com segredo fraco, DEBUG ligado, localhost no CORS ou cookie inseguro ([`config.py`](backend/config.py)).
- **Proteção contra prompt injection**: os dados do usuário vão delimitados e neutralizados, e o modelo é instruído a nunca seguir ordens contidas neles ([`prompt_builder.py`](backend/services/ai/prompt_builder.py)).
- **Minimização (LGPD)**: nomes do aluno, do responsável, da escola e dos profissionais não saem do servidor; são substituídos por marcadores e recolocados localmente.
- **Sem SQL injection**: todas as consultas usam o ORM parametrizado, e as atualizações aceitam só campos listados nos schemas.
- Rate limit nas rotas públicas, CSP, HSTS, validação de `Host`/`Origin`, logs estruturados com request ID e documentação da API desligada fora do modo debug.

O checklist completo de conformidade, com o que já existe e o que falta, está em [`docs/LGPD.md`](docs/LGPD.md).

## Como rodar localmente

**Com Docker** (Postgres, Redis, API, worker e frontend):

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

Frontend em `http://localhost:5173` e API em `http://localhost:8000`.

**Sem Docker:**

```bash
# backend (Python 3.12+, Postgres e Redis rodando)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r ../requirements.txt
cp .env.example .env            # ajuste DATABASE_URL e SECRET_KEY
alembic upgrade head
python script/seed_demo.py      # dados fictícios para demonstração
uvicorn main:app --reload
```

```bash
# worker da IA (outro terminal)
cd backend && celery -A workers.celery_app:celery worker --loglevel=info --pool=solo
```

```bash
# frontend (Node 22.14+)
cd frontend
npm install
npm run dev
```

Sem `OPENAI_API_KEY` válida, use `PILOT_DEMO_MODE=true` para gerar estudos de caso de exemplo sem chamar a IA.

**Testes:**

```bash
cd backend && python -m unittest discover -s tests -v
```

## Estrutura

```txt
backend/
  routes/        endpoints por domínio (alunos, ABA, instrumentais, IA, equipe…)
  services/      regras de negócio, IA, PDF, notificações, storage
  models/        modelos SQLAlchemy
  schemas/       contratos Pydantic de entrada e saída
  workers/       tarefas Celery
  alembic/       migrações
  tests/         testes unitários e de integração
frontend/src/
  features/      módulos por funcionalidade (api, hooks, components, schemas)
  pages/         páginas de nível superior
  routes/        rotas protegidas por perfil
infra/aws/       Terraform da produção
docs/            deploy, piloto, privacidade e LGPD
```

## Minha contribuição

<!-- Revise esta seção com as suas palavras antes de publicar. -->

O projeto nasceu num hackathon em equipe. Depois dele, segui evoluindo a plataforma até um piloto de validação. Fui responsável por:

- a base inicial da API e do frontend (autenticação, alunos, ABA, avaliações, linha do tempo, analytics e relatórios com IA);
- o controle de acesso por perfil e por aluno, a aprovação de profissionais e o login com Google;
- os fluxos do AEE: estudo de caso multiprofissional, relatórios diários do PA com revisão e orientações;
- a central de notificações, a organização por turmas e pastas e o piloto gratuito com coleta de feedback;
- a preparação para produção: Docker, CI, Terraform/AWS, Render e o endurecimento de segurança.

## Equipe do hackathon

| Integrante | Papel |
|---|---|
| Ana Cecília dos Santos Martins | Gestão do projeto e pesquisa do problema |
| Gabriel de Jesus Alves Sousa | Frontend |
| Gabriel Silva Santos | Backend |
| João Allef Duarte de Vasconcelos | Dados, analytics e IA |
| Marcela Victória da Silva Oliveira | Testes, documentação e GitHub |

## Próximos passos

- PEI colaborativo com o professor da sala comum.
- Exportação dos dados por aluno e registro de solicitações do titular (LGPD, art. 18).
- Expurgo automático conforme a política de retenção.
- Log de leitura de dados sensíveis.

## Licença

Projeto educacional, desenvolvido a partir de um hackathon. Todos os dados de demonstração são fictícios.
