# PostgreSQL 18 image with pgsodium and pgaudit for local/CI verification.
# Requirements source: docs/05-implementation/local-and-ci-environment-blueprint.md
# (Doc 4.3 v1.6) and docs/05-implementation/wave-0-deliverable-1-scaffold.md (v1.3).
# Note: the approved D1 document leaves this Dockerfile's code block empty; the
# implementation below derives strictly from the approved requirements.

# Exact PostgreSQL 18 base-image manifest digest recorded 2026-12-24 from the
# verified local image RepoDigests (postgres@sha256:5bf055c7...fae579).
FROM postgres:18@sha256:5bf055c7e002b432aea71501b03b09c53097f68e4456a87529efb48637fae579

ARG LIBSODIUM_VERSION=1.0.22
ARG LIBSODIUM_SHA256=adbdd8f16149e81ac6078a03aca6fc03b592b89ef7b5ed83841c086191be3349
# pgsodium source reference: https://github.com/michelp/pgsodium/archive/refs/tags/v3.1.11.tar.gz
# (tag v3.1.11; SHA-256 ad613056d046294ead6bc4873cf9dfa6f0e3ad5a4f30094621464e3582dde090)
ARG PGSODIUM_VERSION=3.1.11
ARG PGAUDIT_VERSION=18.0
ARG PGSODIUM_SHA256=ad613056d046294ead6bc4873cf9dfa6f0e3ad5a4f30094621464e3582dde090
ARG PGAUDIT_SHA256=988e8afeda320ebe0a3e632ef6b6bce5d3a08346c2e100a173a585c9521d1fa5

# Build libsodium 1.0.22 first: pgsodium 3.1.11's crypto_ipcrypt_* bindings
# require libsodium >= 1.0.22, which is newer than Debian bookworm's system package.
# Then build and install pgsodium and the PostgreSQL 18-compatible pgaudit extension.
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        build-essential \
        ca-certificates \
        curl \
        libkrb5-dev \
        postgresql-server-dev-18; \
    rm -rf /var/lib/apt/lists/*; \
    mkdir -p /tmp/pg-ext-build; \
    cd /tmp/pg-ext-build; \
    curl -fsSL -o libsodium.tar.gz \
        "https://github.com/jedisct1/libsodium/releases/download/${LIBSODIUM_VERSION}-RELEASE/libsodium-${LIBSODIUM_VERSION}.tar.gz"; \
    echo "${LIBSODIUM_SHA256}  libsodium.tar.gz" | sha256sum -c -; \
    tar -xzf libsodium.tar.gz; \
    cd "libsodium-${LIBSODIUM_VERSION}"; \
    ./configure --prefix=/usr/local --disable-static; \
    make -j"$(nproc)"; \
    make install; \
    ldconfig; \
    cd /tmp/pg-ext-build; \
    curl -fsSL -o pgsodium.tar.gz \
        "https://github.com/michelp/pgsodium/archive/refs/tags/v${PGSODIUM_VERSION}.tar.gz"; \
    echo "${PGSODIUM_SHA256}  pgsodium.tar.gz" | sha256sum -c -; \
    tar -xzf pgsodium.tar.gz; \
    CPATH=/usr/local/include LIBRARY_PATH=/usr/local/lib \
        make -C "pgsodium-${PGSODIUM_VERSION}" -j"$(nproc)" \
        PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config; \
    CPATH=/usr/local/include LIBRARY_PATH=/usr/local/lib \
        make -C "pgsodium-${PGSODIUM_VERSION}" install \
        PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config; \
    curl -fsSL -o pgaudit.tar.gz \
        "https://github.com/pgaudit/pgaudit/archive/refs/tags/${PGAUDIT_VERSION}.tar.gz"; \
    echo "${PGAUDIT_SHA256}  pgaudit.tar.gz" | sha256sum -c -; \
    tar -xzf pgaudit.tar.gz; \
    make -C "pgaudit-${PGAUDIT_VERSION}" -j"$(nproc)" USE_PGXS=1 \
        PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config; \
    make -C "pgaudit-${PGAUDIT_VERSION}" install USE_PGXS=1 \
        PG_CONFIG=/usr/lib/postgresql/18/bin/pg_config; \
    ldconfig; \
    rm -rf /tmp/pg-ext-build

# pgsodium getkey script: returns the 64-hex-char root key copied by the
# container entrypoint into ephemeral tmpfs at /run/sp-secrets/pgsodium_root_key.
# The host .secrets/ file remains 0600 and is never baked into the image.
RUN set -eux; \
    printf '%s\n' \
        '#!/bin/sh' \
        'set -eu' \
        'cat /run/sp-secrets/pgsodium_root_key' \
        > /usr/local/bin/pgsodium_getkey.sh; \
    chmod 0755 /usr/local/bin/pgsodium_getkey.sh

# Apply required PostgreSQL and extension settings to the image's config template
# so newly initialized clusters start with them.
RUN set -eux; \
    printf '%s\n' \
        "" \
        "# school-erp approved local/CI settings" \
        "shared_preload_libraries = 'pgsodium,pgaudit'" \
        "pgaudit.log_parameter = off" \
        "pgsodium.getkey_script = '/usr/local/bin/pgsodium_getkey.sh'" \
        "log_statement = 'none'" \
        "max_connections = 200" \
        >> /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "shared_preload_libraries = 'pgsodium,pgaudit'" /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "pgaudit.log_parameter = off" /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "pgsodium.getkey_script = '/usr/local/bin/pgsodium_getkey.sh'" /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "log_statement = 'none'" /usr/share/postgresql/postgresql.conf.sample; \
    grep -F "max_connections = 200" /usr/share/postgresql/postgresql.conf.sample
