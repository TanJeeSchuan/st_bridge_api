FROM mcr.microsoft.com/playwright:v1.42.1-focal AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci --ignore-scripts

COPY tsconfig.json ./
COPY src/ ./src/
COPY automation/ ./automation/
COPY main.ts ./
RUN npx tsc

FROM mcr.microsoft.com/playwright:v1.42.1-focal

WORKDIR /app

COPY package*.json ./
RUN npm ci --production --ignore-scripts

COPY --from=build /app/dist ./dist

ENV HEADLESS=true
ENV PORT=3000

EXPOSE 3000

ENTRYPOINT ["node", "dist/main.js"]
