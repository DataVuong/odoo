-- AlterTable
ALTER TABLE "crm_teams" ADD COLUMN     "emailAlias" TEXT,
ADD COLUMN     "emailPolicy" TEXT NOT NULL DEFAULT 'everyone',
ADD COLUMN     "memberIds" UUID[] DEFAULT ARRAY[]::UUID[];
