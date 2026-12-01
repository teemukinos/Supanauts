FROM node:24-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npx playwright install --with-deps chromium
COPY network.mjs capture.mjs server.mjs ./
USER node
ENV CAPTURE_BIND=0.0.0.0 PORT=3020
EXPOSE 3020
CMD ["node", "server.mjs"]
