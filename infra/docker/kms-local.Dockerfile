# Local-dev-only kms-local service (CR-KMS-006 Option D1).
# Node 22 built-ins only; no npm installs, DB/Redis drivers, cloud SDKs, or
# outbound network access at runtime. Base image is pinned by manifest digest:
# node:22.24.0-bookworm-slim index digest queried 2026-12-26 from Docker Hub.
FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e

ENV NODE_ENV=production
WORKDIR /app

# Copy only the minimal local KMS service modules (zero third-party deps).
COPY --chown=node:node infra/kms-local/ /app/

USER node
EXPOSE 8088

HEALTHCHECK --interval=5s --timeout=5s --start-period=5s --retries=10 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8088/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]

CMD ["node", "/app/server.mjs"]
