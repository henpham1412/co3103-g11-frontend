# syntax=docker/dockerfile:1
FROM docker.io/library/node@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
# VITE_* values are public build-time configuration. Defaults are same-origin paths served by nginx.
ARG VITE_CENTRAL_IDENTITY_API_URL=/identity/api/v1
ARG VITE_LMS_API_URL=/lms/api/v1
ARG VITE_AUTH_MODE=lms
ARG VITE_LMS_CLIENT_ID
ARG VITE_LMS_REDIRECT_URI
ENV VITE_CENTRAL_IDENTITY_API_URL=$VITE_CENTRAL_IDENTITY_API_URL \
    VITE_LMS_API_URL=$VITE_LMS_API_URL \
    VITE_AUTH_MODE=$VITE_AUTH_MODE \
    VITE_LMS_CLIENT_ID=$VITE_LMS_CLIENT_ID \
    VITE_LMS_REDIRECT_URI=$VITE_LMS_REDIRECT_URI
RUN npm run build

FROM docker.io/nginx/nginx-unprivileged@sha256:00dd7b9d89a7683b2681184cbaa9535aa98d93d3a138ddd9ad323a16f000e35c AS nginx-runtime
# Install the Alpine stable backports missing from the upstream image digest.
USER root
RUN apk add --no-cache --upgrade busybox=1.37.0-r32 busybox-binsh=1.37.0-r32 ssl_client=1.37.0-r32 \
    libcrypto3=3.5.10-r0 libssl3=3.5.10-r0
USER 101

FROM nginx-runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
