# Despliegue en VPS — Substance

> Referenciado por `Dockerfile`, `docker-compose.yml` y `deploy/nginx.conf`.
> Este es el paso a paso real para dejar la app pública en un VPS con Docker.

Substance es un **SPA estático**: `pnpm build` genera `dist/`, nginx lo sirve.
No hay backend de servidor. La app habla directamente con las APIs de proveedores
(DeepSeek, MiniMax, OpenAI, Anthropic, Replicate, Ollama…) **desde el navegador
del usuario**, por CORS. El nginx del VPS **solo sirve ficheros estáticos** y hace
SPA fallback. Memoriza esto: no vas a proxyar nada.

---

## 0. Lo que asumo del VPS

- VPS Linux (Debian/Ubuntu) con acceso `root` por SSH.
- Un dominio (o subdominio) cuyo **registro A** apunta a la IP del VPS.
- Docker y docker compose instalados **en el VPS** (no en tu máquina local).

Si falta cualquiera, no pases de aquí.

---

## 1. Instalar Docker en el VPS (una sola vez)

```bash
# Debian/Ubuntu — método oficial
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # para no necesitar sudo
# sal y vuelve a entrar por SSH para que el grupo aplique
docker --version
docker compose version         # compose v2 viene incluido
```

Si `docker compose version` no responde, tu versión es vieja. Usa el plugin
`docker-compose-plugin` del repo oficial, no el `docker-compose` de pip.

---

## 2. Subir el código al VPS

Opción clonada (recomendada, te da `git pull` para actualizar):

```bash
# En el VPS
git clone https://github.com/depadualab/minimax-house.git
cd minimax-house/mavis-desktop
```

> ⚠️ `.env` **no se clona** (está en `.gitignore`). Tus API keys van en
> localStorage del navegador, no en el servidor, así que el VPS no necesita `.env`
> para servir la web. Si en el futuro metes un backend (Fase 2B), entonces sí.

Verifica que están los cuatro ficheros de deploy:

```bash
ls Dockerfile docker-compose.yml deploy/nginx.conf docs/DEPLOY-VPS.md
```

---

## 3. DNS — apunta el dominio al VPS

En el panel de tu registrador (Cloudflare, Namecheap, etc.) crea un **registro A**:

| Tipo | Nombre | Valor | TTL |
|---|---|---|---|
| A | `@` (o `app`, o el subdominio que sea) | `IP-DEL-VPS` | Auto |

Comprueba que resuelve antes de seguir:

```bash
# desde tu máquina local
dig +short tu-dominio.com      # debe devolver la IP del VPS
```

Si no resuelve, no arranques nginx todavía: Let's Encrypt fallará.

---

## 4. Build + arranque (HTTP, sin TLS todavía)

Desde `mavis-desktop/` en el VPS:

```bash
docker compose up -d --build
```

Esto hace el multi-stage completo (Node build → imagen nginx alpine ~25 MB) y
levanta el contenedor `substance` en el puerto 80.

Verifica los tres niveles:

```bash
# 1. Contenedor levantado
docker compose ps                 # STATUS: Up

# 2. Healthcheck verde (da tiempo: 30s interval)
curl -fsS http://localhost/healthz   # → ok

# 3. Responde desde fuera
curl -fsS http://tu-dominio.com | head -1   # → <!doctype html>
```

Si el `curl` local va pero el externo no: firewall. Abre el 80 (y el 443, que
lo necesitarás en el siguiente paso):

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

Ya tienes la web viva en `http://tu-dominio.com`. Falta el candado.

---

## 5. TLS (HTTPS) con Let's Encrypt

El `nginx.conf` ya tiene la línea preparada pero comentada:

```nginx
listen 443 ssl;  # uncomment once TLS is set up (see DEPLOY-VPS.md)
```

Pasos:

**5.1 — Saca el certificado** (modo standalone; nginx debe soltar el 80 un momento):

```bash
docker compose down
sudo apt-get install -y certbot
sudo certbot certonly --standalone -d tu-dominio.com
# los certs caen en /etc/letsencrypt/live/tu-dominio.com/
```

**5.2 — Deja que el contenedor lea los certs** (monta el volumen). Edita
`docker-compose.yml`:

```yaml
services:
  substance:
    # ...
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - /etc/letsencrypt:/etc/letsencrypt:ro
```

**5.3 — Activa el bloque TLS** en `deploy/nginx.conf` (descomenta y añade rutas):

```nginx
server {
    listen 80;
    listen 443 ssl;
    server_name tu-dominio.com;

    ssl_certificate     /etc/letsencrypt/live/tu-dominio.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tu-dominio.com/privkey.pem;

    # ...resto sin tocar (root, gzip, try_files, /healthz)
}
```

**5.4 — Reconstruye y levanta:**

```bash
docker compose up -d --build
curl -fsS https://tu-dominio.com/healthz   # → ok
```

**5.5 — Renovación automática** (los certs caducan a los 90 días):

```bash
sudo certbot renew --dry-run
# si va bien, añade al cron del root:
echo "0 3 * * * certbot renew --quiet && docker compose -f /ruta/mavis-desktop/docker-compose.yml restart" | sudo crontab -
```

---

## 6. Actualizar la web (cada vez que cambies código)

```bash
cd ~/minimax-house/mavis-desktop
git pull
docker compose up -d --build      # reconstruye solo si cambió el source
```

Los assets van con hash en el nombre → el navegador cachea 1 año sin problema
(`Cache-Control: public, immutable` ya configurado en `nginx.conf`).

---

## 7. Si algo se rompe

| Síntoma | Causa probable | Fix |
|---|---|---|
| `dig` no resuelve | DNS no propagado o registro A mal | espera / corrige el registro |
| healthcheck rojo | contenedor sin arrancar | `docker compose logs substance` |
| 404 en rutas tipo `/chat/123` | falta el SPA fallback | confirma `try_files ... /index.html` en nginx.conf |
| Las llamadas a IA fallan en prod pero no en local | CORS del proveedor o red del VPS | esto NO es del nginx; revisa la key y CORS del proveedor |
| TLS no arranca | certs sin montar o rutas mal | 5.2 y 5.3 |

Para revertir **código** (no deploy): ve a [`RED-DE-SEGURIDAD.md`](./RED-DE-SEGURIDAD.md).
Para parar el deploy sin tocar código:

```bash
docker compose down           # para el contenedor, no borra nada
```

---

## 8. Lo que este deploy **no** hace

- No sirve `engine/` (los 669 MB de inferencia local). Eso es solo desktop.
- No proxya las APIs de proveedores. Van directas desde el navegador.
- No tiene backend de servidor. Llegará en Fase 2A/2B (carpeta `server/`).

Si necesitas algo de eso, es otra fase, no este doc.
