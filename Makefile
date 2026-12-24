.PHONY: up down migrate seed test-be test-fe

up:
	docker compose up -d

down:
	docker compose down

migrate:
	pnpm --filter @erp/backend prisma:migrate

seed:
	pnpm --filter @erp/backend exec ts-node prisma/seed.ts

test-be:
	pnpm --filter @erp/backend test && pnpm --filter @erp/backend test:e2e

test-fe:
	pnpm --filter @erp/frontend typecheck && pnpm --filter @erp/frontend build
