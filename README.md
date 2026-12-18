# 🚑 Monitoramento da Frota Municipal

**Rastreamento em tempo real dos veículos de uma prefeitura usando o celular do motorista** — sem instalar rastreador físico. A central acompanha ambulâncias, coleta de lixo, ônibus escolar e viaturas num mapa ao vivo, consulta o trajeto de qualquer dia e tudo respeita a LGPD.

![Next.js](https://img.shields.io/badge/Next.js_15-000?logo=nextdotjs&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native_+_Expo-0b1220?logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet_+_OpenStreetMap-199900?logo=leaflet&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_+_Caddy-2496ED?logo=docker&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-39_testes-6E9F18?logo=vitest&logoColor=white)

![Painel da central com a frota em tempo real](docs/img/painel.jpg)

> As imagens usam uma instância de demonstração com dados fictícios.

---

## O problema

Prefeituras precisam saber **onde está cada veículo oficial** — para despachar a ambulância mais próxima, comprovar que a coleta passou na rua, prestar contas de quilometragem e apurar uso indevido. Rastreadores veiculares tradicionais exigem instalação em cada veículo, chip e mensalidade por unidade.

**A solução:** o motorista usa um app no celular com **um botão — Iniciar turno**. A central vê a frota inteira ao vivo. Cada veículo é pareado em 30 segundos com um QR code.

## Funcionalidades

| | |
|---|---|
| 🗺️ **Mapa ao vivo** | Ícone por tipo de veículo (ambulância, caminhão, ônibus, viatura, van, moto, máquina), seta de direção, movimento suave entre posições, busca por veículo/placa/motorista |
| 🚦 **4 estados claros** | Em movimento · Parado (turno ativo) · **Sem sinal** (turno ativo mas o celular parou de responder — destacado em vermelho) · Fora de turno |
| 📺 **Modo monitor** | Tela cheia para o telão da central: contadores grandes, relógio, legenda, lista lateral, tela sempre acesa, reenquadramento automático |
| 🧭 **Histórico de trajeto** | Rota do dia, km rodados, velocidade máxima, tempo em movimento/parado, paradas detectadas e **replay** com controle de velocidade |
| 📱 **Pareamento por QR code** | Código temporário (10 min, uso único). A câmera do celular abre o app, que se configura sozinho. Trocar de celular desliga o anterior |
| 📶 **Funciona sem sinal** | O app guarda os pontos numa fila local e envia tudo quando a rede volta |
| 👥 **Cadastros e perfis** | Veículos, motoristas e usuários da central (Administrador / Operador) |
| 🔐 **LGPD** | Rastreio só durante o turno, aviso e aceite no app, **auditoria de quem consultou o trajeto de quem**, retenção automática, política de privacidade pública |
| 🚀 **Pronto para produção** | Docker + HTTPS automático + backup diário; instalação em ~15 min com assistente de primeiro acesso |

<table>
  <tr>
    <td><img src="docs/img/modo-monitor.jpg" alt="Modo monitor para o telão da central"></td>
    <td><img src="docs/img/historico.jpg" alt="Histórico de trajeto com replay"></td>
  </tr>
  <tr>
    <td align="center"><b>Modo monitor</b> (telão da central)</td>
    <td align="center"><b>Histórico de trajeto</b> com replay</td>
  </tr>
  <tr>
    <td><img src="docs/img/pareamento-qr.jpg" alt="Pareamento do celular por QR code"></td>
    <td><img src="docs/img/auditoria.jpg" alt="Trilha de auditoria (LGPD)"></td>
  </tr>
  <tr>
    <td align="center"><b>Pareamento</b> por QR code</td>
    <td align="center"><b>Auditoria</b> (LGPD)</td>
  </tr>
</table>

## Arquitetura

```mermaid
flowchart LR
  subgraph Celular do motorista
    APP["App Expo / React Native<br/>localização em segundo plano<br/>+ fila offline"]
  end
  subgraph Servidor da prefeitura
    API["Next.js<br/>API + painel"]
    DB[("PostgreSQL")]
    BUS(("eventos<br/>em memória"))
  end
  CENTRAL["Central / telão<br/>(navegador)"]

  APP -- "POST /api/positions<br/>POST /api/shift<br/>(token do veículo)" --> API
  API --> DB
  API --> BUS
  BUS -- "SSE /api/stream" --> CENTRAL
  CENTRAL -- "login + sessão" --> API
```

**Um app nas lojas, um servidor por prefeitura.** O QR code de pareamento carrega o endereço do servidor, então o mesmo app atende qualquer cidade e os dados de cada prefeitura ficam isolados no seu próprio banco.

## Decisões técnicas que valem destacar

- **Tempo real com SSE em vez de WebSocket** — o fluxo é só servidor → painel; SSE funciona sobre HTTP comum, atravessa proxies de órgãos públicos com menos atrito e reconecta sozinho. O painel ressincroniza o estado a cada reconexão.
- **Heartbeat no app sem gastar dados à toa** — o GPS entrega atualizações com frequência e o próprio app filtra: registra a cada 20 m em movimento ou a cada 30 s parado. É isso que permite ao painel diferenciar *parado* de *sem sinal*.
- **Limpeza de GPS no cálculo do trajeto** — pontos imprecisos e "teletransportes" (saltos > 200 km/h) são descartados, buracos nos dados não viram km rodados, paradas curtas (semáforo) não contam como parada. Tudo coberto por testes.
- **Pareamento sem expor credenciais** — o QR leva um código de uso único com validade de 10 min, armazenado só como hash. A troca por token é atômica (`updateMany` condicional), então o mesmo código não pode ser usado duas vezes nem em requisições simultâneas.
- **O app confirma o servidor antes de parear** — um QR malicioso poderia apontar para outro servidor; o motorista vê o endereço e confirma.
- **Segurança do painel** — senhas com scrypt, sessão no banco (revogável) com cookie httpOnly, bloqueio após 5 tentativas por e-mail *e* por IP, resposta com tempo constante para não revelar e-mails cadastrados, CSP e cabeçalhos de segurança, auditoria.
- **LGPD por padrão** — localização é dado pessoal do motorista: só é coletada no turno, toda consulta de trajeto é registrada e as posições são apagadas automaticamente após o prazo configurado.
- **Operação simples** — imagem Docker *standalone*, migrações aplicadas na inicialização, Caddy com HTTPS automático, backup diário com rotação e `/setup` protegido por token para criar o primeiro administrador.

## Estrutura

```
apps/
  web/                 Next.js: painel da central + API
    src/app/           páginas (mapa, histórico, administração, setup) e rotas da API
    src/lib/           regras de negócio: trajeto, status, pareamento, auditoria, retenção...
    prisma/            schema e migrações
    scripts/           simulador, dados de demonstração, criação de usuário
    tests/             Vitest
  mobile/              App do motorista (Expo / React Native)
deploy/                Docker Compose de produção (Postgres + app + Caddy + backup)
```

## Rodando localmente

Pré-requisitos: Node 20+, Docker.

```bash
docker compose up -d                       # Postgres local (porta 5433)
cd apps/web
cp .env.example .env
npm install
npm run db:migrate                         # cria as tabelas
npm run demo:seed                          # frota fictícia (8 veículos) + admin de demonstração (dados do .env)
npm run dev                                # http://localhost:3000

# em outro terminal, para ver o mapa se mexendo:
npm run simulate                           # veículos andando em tempo real
npm run demo:history                       # um dia de expediente fictício para o Histórico
npm test                                   # testes
```

### App do motorista

Localização em segundo plano não funciona no Expo Go — é preciso um *development build*:

```bash
cd apps/mobile
npm install
npx expo run:ios --device                  # ou: npx expo run:android
```

No painel: **Administração → Veículos → Parear celular** e aponte a câmera do celular para o QR code.

### Produção

Guia completo em [`deploy/README.md`](deploy/README.md):

```bash
cd deploy && cp .env.example .env          # domínio, senhas e dados do município
docker compose up -d --build               # HTTPS automático; depois acesse https://SEU_DOMINIO/setup
```

## Testes

```bash
cd apps/web && npm test
```

39 testes cobrindo as regras críticas: cálculo de km e paradas, limpeza de GPS, fuso horário, os 4 estados do veículo, senhas, bloqueio de tentativas, validação de placas (antiga e Mercosul) e pareamento.

## Próximos passos

- Relatórios exportáveis (PDF / planilha) para prestação de contas
- Alertas: excesso de velocidade, saída de área permitida (cerca virtual), veículo sem sinal
- Sessão longa dedicada ao telão da central
- Painel para gerenciar várias prefeituras

---

Desenvolvido por **[João Andrade](https://github.com/AndradeJV)**. Código disponibilizado para avaliação como portfólio — todos os direitos reservados.
