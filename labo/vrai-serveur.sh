#!/usr/bin/env bash
# Un VRAI serveur Grist (l'image officielle) sur 127.0.0.1:8484, pour ce que grist-static ne dit pas : les vraies adresses de page, les jetons, le rechargement.
# Repris de lombre33/grist-widget-GFS, prototype/labo/vrai-serveur.sh. Il faut Docker ; dans le conteneur du cloud le démon n'est pas lancé : ce script le lance.
#   bash vrai-serveur.sh        puis : node banc/nav-serveur.mjs
set -euo pipefail
VERSION="${GRIST_VERSION:-1.7.19}"
PORT="${GRIST_PORT:-8484}"
LOCAL="http://127.0.0.1:${PORT}"
HOME_URL="${GRIST_HOME_URL:-$LOCAL}" # un autre nom que 127.0.0.1 (banc « deux sites ») : GRIST_HOME_URL=http://grist.example.com:8585 GRIST_PORT=8585 GRIST_NAME=grist-deux-sites
NAME="${GRIST_NAME:-grist-collapse}"
if ! docker info >/dev/null 2>&1; then
  (cd /tmp && nohup dockerd --iptables=false --ip-forward=false --bridge=none --storage-driver=overlay2 > /tmp/dockerd.log 2>&1 &)
  for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
fi
docker rm -f "${NAME}" >/dev/null 2>&1 || true
mkdir -p "/tmp/${NAME}-persist"
docker run -d --name "${NAME}" --network host \
  -e PORT="${PORT}" -e GRIST_IN_SERVICE=true -e GRIST_FORCE_LOGIN=true -e GRIST_SANDBOX_FLAVOR=unsandboxed \
  -e GRIST_DEFAULT_EMAIL=essai@example.com -e APP_HOME_URL="${HOME_URL}" \
  -v "/tmp/${NAME}-persist:/persist" "gristlabs/grist:${VERSION}" >/dev/null
for _ in $(seq 1 60); do
  if [ "$(curl -s --noproxy '*' -o /dev/null -w '%{http_code}' "${LOCAL}/status")" = 200 ]; then echo "Grist ${VERSION} répond sur ${LOCAL} (adresse annoncée : ${HOME_URL})"; exit 0; fi
  sleep 2
done
echo "Grist ne répond pas : voir « docker logs ${NAME} »" >&2
exit 1
