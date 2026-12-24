import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const company = await prisma.company.upsert({
    where: { code: 'ERP_VN' },
    update: {},
    create: {
      name: 'Công ty Cổ phần ERP Việt Nam',
      code: 'ERP_VN',
      currency: 'VND',
    },
  });

  const secondaryCompany = await prisma.company.upsert({
    where: { code: 'ERP_HCM' },
    update: {},
    create: {
      name: 'Chi nhánh ERP Hồ Chí Minh',
      code: 'ERP_HCM',
      currency: 'VND',
    },
  });

  const adminPerm = await prisma.permission.upsert({
    where: { code: '*' },
    update: {},
    create: {
      code: '*',
      moduleKey: 'base',
      modelName: '*',
      action: '*',
    },
  });

  const adminRole = await prisma.role.upsert({
    where: {
      companyId_name: {
        companyId: company.id,
        name: 'Administrator',
      },
    },
    update: {},
    create: {
      companyId: company.id,
      name: 'Administrator',
    },
  });

  await prisma.rolePermission.upsert({
    where: {
      roleId_permissionId: {
        roleId: adminRole.id,
        permissionId: adminPerm.id,
      },
    },
    update: {},
    create: {
      roleId: adminRole.id,
      permissionId: adminPerm.id,
    },
  });

  const hcmAdminRole = await prisma.role.upsert({
    where: {
      companyId_name: {
        companyId: secondaryCompany.id,
        name: 'Administrator',
      },
    },
    update: {},
    create: {
      companyId: secondaryCompany.id,
      name: 'Administrator',
    },
  });

  await prisma.rolePermission.upsert({
    where: {
      roleId_permissionId: {
        roleId: hcmAdminRole.id,
        permissionId: adminPerm.id,
      },
    },
    update: {},
    create: {
      roleId: hcmAdminRole.id,
      permissionId: adminPerm.id,
    },
  });

  const passwordHash = await bcrypt.hash('Admin@123456', 10);
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@erp.local' },
    update: { passwordHash },
    create: {
      email: 'admin@erp.local',
      passwordHash,
      fullName: 'System Administrator',
      isActive: true,
    },
  });

  await prisma.userCompany.upsert({
    where: {
      userId_companyId: {
        userId: adminUser.id,
        companyId: company.id,
      },
    },
    update: { isDefault: true },
    create: {
      userId: adminUser.id,
      companyId: company.id,
      isDefault: true,
    },
  });

  await prisma.userCompany.upsert({
    where: {
      userId_companyId: {
        userId: adminUser.id,
        companyId: secondaryCompany.id,
      },
    },
    update: { isDefault: false },
    create: {
      userId: adminUser.id,
      companyId: secondaryCompany.id,
      isDefault: false,
    },
  });

  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: adminUser.id,
        roleId: adminRole.id,
      },
    },
    update: {},
    create: {
      userId: adminUser.id,
      roleId: adminRole.id,
    },
  });

  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: adminUser.id,
        roleId: hcmAdminRole.id,
      },
    },
    update: {},
    create: {
      userId: adminUser.id,
      roleId: hcmAdminRole.id,
    },
  });

  const defaultSequences = [
    {
      code: 'sale.order',
      name: 'Sales Order',
      prefix: 'SO/{year}/{seq:04d}',
      padding: 4,
    },
    {
      code: 'account.invoice',
      name: 'Customer Invoice',
      prefix: 'INV/{year}/{seq:05d}',
      padding: 5,
    },
    {
      code: 'stock.out',
      name: 'Delivery Order',
      prefix: 'WH/OUT/{seq:05d}',
      padding: 5,
    },
  ];

  for (const seq of defaultSequences) {
    await prisma.irSequence.upsert({
      where: {
        companyId_code: {
          companyId: company.id,
          code: seq.code,
        },
      },
      update: {},
      create: {
        companyId: company.id,
        code: seq.code,
        name: seq.name,
        prefix: seq.prefix,
        padding: seq.padding,
      },
    });
  }

  console.log('Seed completed: admin@erp.local / Admin@123456');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
