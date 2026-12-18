# Instalação em uma prefeitura

Cada prefeitura tem **o seu próprio servidor** (dados isolados). O app do motorista é o mesmo para todas: o QR code de pareamento já leva o endereço do servidor certo.

## 1. O que a prefeitura (ou você) precisa providenciar

| Item | Mínimo recomendado |
|---|---|
| Servidor (VPS ou nuvem da prefeitura) | Linux, 2 vCPU, 4 GB RAM, 40 GB SSD — atende ~300 veículos |
| Domínio | ex.: `frota.exemplo.sp.gov.br`, com DNS apontando para o IP do servidor |
| Portas liberadas | 80 e 443 (HTTPS é automático via Let's Encrypt) |
| Software | Docker + Docker Compose (`curl -fsSL https://get.docker.com \| sh`) |

## 2. Instalar (≈ 15 minutos)

```bash
git clone <repositório> frota && cd frota/deploy
cp .env.example .env
nano .env        # preencha DOMAIN, POSTGRES_PASSWORD, SETUP_TOKEN e dados do município
docker compose up -d --build
```

Gere senhas fortes com: `openssl rand -base64 32` (banco) e `openssl rand -hex 24` (SETUP_TOKEN).

Para conferir se está tudo de pé:

```bash
docker compose ps                      # todos "healthy"/"Up"
curl https://SEU_DOMINIO/api/health    # {"status":"ok","db":"ok"}
```

## 3. Primeiro acesso

1. Abra `https://SEU_DOMINIO` → o sistema leva para **/setup**.
2. Informe o `SETUP_TOKEN` do `.env` e crie o primeiro administrador.
3. Pronto: cadastre motoristas, veículos e gere os QR codes de pareamento.
4. (Opcional) apague a linha `SETUP_TOKEN` do `.env` — a tela /setup já se desativa sozinha quando existe um usuário.

## 4. Personalização do município

No `.env`: `ORG_NAME`, `ORG_CITY`, `MAP_CENTER` (lat,lng do centro da cidade), `MAP_ZOOM`.
Brasão: coloque o arquivo em `apps/web/public/logo.png` (**com autorização da prefeitura**) e defina `ORG_LOGO_URL="/logo.png"`.
Depois de mudar o `.env`: `docker compose up -d`.

## 5. Backup e restauração

- Backup automático **diário** em `deploy/backups/` (mantém `BACKUP_KEEP_DAYS` dias).
- **Copie essa pasta para fora do servidor** (outro servidor, storage da prefeitura). Backup no mesmo disco não protege contra perda do servidor.
- Restaurar:

```bash
gunzip -c backups/frota-AAAAMMDD-HHMM.sql.gz | docker compose exec -T db psql -U frota frota
```

## 6. Atualizar para uma nova versão

```bash
git pull
docker compose up -d --build     # as migrações do banco rodam sozinhas ao subir
```

## 7. LGPD — o que já vem pronto

- Localização coletada **só durante o turno**, com aviso e aceite no app.
- **Retenção automática**: posições apagadas após `RETENTION_POSITIONS_DAYS` (padrão 180).
- **Auditoria**: logins, alterações de cadastro e **toda consulta de trajeto** ficam registrados (Administração → Auditoria).
- Política de privacidade pública em `/privacidade` (modelo — **o jurídico da prefeitura deve revisar**).

## 8. Problemas comuns

| Sintoma | Causa provável |
|---|---|
| HTTPS não emite certificado | DNS ainda não aponta para o servidor, ou portas 80/443 bloqueadas |
| Mapa não atualiza em tempo real | Proxy/firewall da prefeitura cortando conexões longas (SSE) — liberar `/api/stream` |
| Celular não pareia | `PUBLIC_URL`/`DOMAIN` errado: o QR leva esse endereço para o celular |
| `docker compose logs web` mostra erro de banco | `POSTGRES_PASSWORD` mudou depois da primeira instalação |
