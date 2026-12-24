-- CreateTable
CREATE TABLE "res_companies" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "logoUrl" TEXT,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "res_companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "res_users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "res_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "res_user_companies" (
    "userId" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "res_user_companies_pkey" PRIMARY KEY ("userId","companyId")
);

-- CreateTable
CREATE TABLE "res_roles" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "res_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "res_permissions" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "moduleKey" TEXT NOT NULL,
    "modelName" TEXT NOT NULL,
    "action" TEXT NOT NULL,

    CONSTRAINT "res_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "res_role_permissions" (
    "roleId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,

    CONSTRAINT "res_role_permissions_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "res_user_roles" (
    "userId" UUID NOT NULL,
    "roleId" UUID NOT NULL,

    CONSTRAINT "res_user_roles_pkey" PRIMARY KEY ("userId","roleId")
);

-- CreateTable
CREATE TABLE "ir_modules" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "depends" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "routes" JSONB NOT NULL DEFAULT '[]',
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "autoInstall" BOOLEAN NOT NULL DEFAULT false,
    "state" TEXT NOT NULL DEFAULT 'uninstalled',
    "installedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ir_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ir_sequences" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "padding" INTEGER NOT NULL DEFAULT 4,
    "nextNumber" INTEGER NOT NULL DEFAULT 1,
    "step" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ir_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_messages" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "resModel" TEXT NOT NULL,
    "resId" UUID NOT NULL,
    "messageType" TEXT NOT NULL DEFAULT 'comment',
    "body" TEXT NOT NULL,
    "authorId" UUID NOT NULL,
    "trackingValues" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mail_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_activities" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "resModel" TEXT NOT NULL,
    "resId" UUID NOT NULL,
    "activityType" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'planned',
    "summary" TEXT NOT NULL,
    "note" TEXT,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "assigneeId" UUID NOT NULL,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mail_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ir_attachments" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "resModel" TEXT NOT NULL,
    "resId" UUID NOT NULL,
    "messageId" UUID,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ir_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "res_companies_code_key" ON "res_companies"("code");

-- CreateIndex
CREATE UNIQUE INDEX "res_users_email_key" ON "res_users"("email");

-- CreateIndex
CREATE INDEX "res_user_companies_companyId_idx" ON "res_user_companies"("companyId");

-- CreateIndex
CREATE INDEX "res_roles_companyId_idx" ON "res_roles"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "res_roles_companyId_name_key" ON "res_roles"("companyId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "res_permissions_code_key" ON "res_permissions"("code");

-- CreateIndex
CREATE INDEX "res_permissions_moduleKey_idx" ON "res_permissions"("moduleKey");

-- CreateIndex
CREATE UNIQUE INDEX "ir_modules_key_key" ON "ir_modules"("key");

-- CreateIndex
CREATE INDEX "ir_modules_state_idx" ON "ir_modules"("state");

-- CreateIndex
CREATE INDEX "ir_sequences_companyId_idx" ON "ir_sequences"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "ir_sequences_companyId_code_key" ON "ir_sequences"("companyId", "code");

-- CreateIndex
CREATE INDEX "mail_messages_companyId_resModel_resId_idx" ON "mail_messages"("companyId", "resModel", "resId");

-- CreateIndex
CREATE INDEX "mail_activities_companyId_resModel_resId_idx" ON "mail_activities"("companyId", "resModel", "resId");

-- CreateIndex
CREATE INDEX "mail_activities_assigneeId_state_dueDate_idx" ON "mail_activities"("assigneeId", "state", "dueDate");

-- CreateIndex
CREATE INDEX "ir_attachments_companyId_resModel_resId_idx" ON "ir_attachments"("companyId", "resModel", "resId");

-- AddForeignKey
ALTER TABLE "res_user_companies" ADD CONSTRAINT "res_user_companies_userId_fkey" FOREIGN KEY ("userId") REFERENCES "res_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "res_user_companies" ADD CONSTRAINT "res_user_companies_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "res_companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "res_roles" ADD CONSTRAINT "res_roles_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "res_companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "res_role_permissions" ADD CONSTRAINT "res_role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "res_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "res_role_permissions" ADD CONSTRAINT "res_role_permissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "res_permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "res_user_roles" ADD CONSTRAINT "res_user_roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "res_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "res_user_roles" ADD CONSTRAINT "res_user_roles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "res_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_sequences" ADD CONSTRAINT "ir_sequences_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "res_companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "res_companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_messages" ADD CONSTRAINT "mail_messages_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "res_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_activities" ADD CONSTRAINT "mail_activities_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "res_companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mail_activities" ADD CONSTRAINT "mail_activities_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "res_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_attachments" ADD CONSTRAINT "ir_attachments_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "res_companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ir_attachments" ADD CONSTRAINT "ir_attachments_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "mail_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
