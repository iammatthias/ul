# The UL stack in a container: Node runs unkernel, the guest runs busybox httpd
# on one directory, and the container publishes the guest's port. The Alpine
# image and busybox-extras are fetched at build time, so the guest needs no
# network at run time (--no-net).
FROM node:24-alpine
WORKDIR /ul
ENV XDG_CACHE_HOME=/ul/.cache
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY ul.mjs ./
COPY scripts ./scripts
RUN node scripts/fetch-apks.mjs /ul/apks
COPY site ./site
COPY examples ./examples
RUN chown -R node:node /ul
USER node
EXPOSE 8080
ENTRYPOINT ["node", "ul.mjs", "--browser", "none", "--host", "0.0.0.0", "--port", "8080", "--apks", "/ul/apks", "--no-net"]
CMD ["site"]
