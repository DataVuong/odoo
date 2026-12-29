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

  for (const targetCompanyId of [company.id, secondaryCompany.id]) {
    for (const seq of defaultSequences) {
      await prisma.irSequence.upsert({
        where: {
          companyId_code: {
            companyId: targetCompanyId,
            code: seq.code,
          },
        },
        update: {},
        create: {
          companyId: targetCompanyId,
          code: seq.code,
          name: seq.name,
          prefix: seq.prefix,
          padding: seq.padding,
        },
      });
    }
  }

  // Seed Vietnam VAT taxes for both companies
  const vatRates = [
    { name: 'VAT 0%', rate: 0, type: 'sale' },
    { name: 'VAT 5%', rate: 5, type: 'sale' },
    { name: 'VAT 8%', rate: 8, type: 'sale' },
    { name: 'VAT 10%', rate: 10, type: 'sale' },
    { name: 'VAT Mua vào 10%', rate: 10, type: 'purchase' },
  ];
  for (const targetCompanyId of [company.id, secondaryCompany.id]) {
    for (const tax of vatRates) {
      await prisma.accountTax.upsert({
        where: {
          companyId_name_type: {
            companyId: targetCompanyId,
            name: tax.name,
            type: tax.type,
          },
        },
        update: {},
        create: {
          companyId: targetCompanyId,
          name: tax.name,
          rate: tax.rate,
          type: tax.type,
        },
      });
    }
  }

  // Seed Currencies (VND, USD)
  await prisma.resCurrency.upsert({
    where: { code: 'VND' },
    update: {},
    create: { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', rateToBase: 1 },
  });
  await prisma.resCurrency.upsert({
    where: { code: 'USD' },
    update: {},
    create: { code: 'USD', name: 'US Dollar', symbol: '$', rateToBase: 25400 },
  });

  // Seed 10 Sample Partners
  const existingPartners = await prisma.resPartner.count({
    where: { companyId: company.id },
  });
  if (existingPartners === 0) {
    const samplePartners = [
      { name: 'Công ty TNHH Công nghệ Sao Việt', isCompany: true, isCustomer: true, isVendor: false, taxCode: '0312345678', city: 'Hồ Chí Minh' },
      { name: 'Công ty CP Thương mại Đông Á', isCompany: true, isCustomer: true, isVendor: true, taxCode: '0109876543', city: 'Hà Nội' },
      { name: 'Nhà phân phối Linh kiện Minh Anh', isCompany: true, isCustomer: false, isVendor: true, taxCode: '0304455667', city: 'Bình Dương' },
      { name: 'Tập đoàn Bán lẻ Phương Nam', isCompany: true, isCustomer: true, isVendor: false, taxCode: '0311223344', city: 'Hồ Chí Minh' },
      { name: 'Công ty Vận tải Biển Xanh', isCompany: true, isCustomer: false, isVendor: true, taxCode: '0203344556', city: 'Hải Phòng' },
      { name: 'Nguyễn Văn An', isCompany: false, isCustomer: true, isVendor: false, email: 'an.nguyen@example.com', phone: '0901234567' },
      { name: 'Trần Thị Bình', isCompany: false, isCustomer: true, isVendor: false, email: 'binh.tran@example.com', phone: '0902345678' },
      { name: 'Lê Hoàng Cường', isCompany: false, isCustomer: false, isVendor: false, isEmployee: true, email: 'cuong.le@erp.local' },
      { name: 'Phạm Minh Dung', isCompany: false, isCustomer: false, isVendor: false, isEmployee: true, email: 'dung.pham@erp.local' },
      { name: 'Công ty Bao bì Tân Tiến', isCompany: true, isCustomer: true, isVendor: true, taxCode: '0309988776', city: 'Đồng Nai' },
    ];
    for (const p of samplePartners) {
      await prisma.resPartner.create({
        data: {
          companyId: company.id,
          name: p.name,
          isCompany: p.isCompany,
          isCustomer: p.isCustomer,
          isVendor: p.isVendor,
          isEmployee: p.isEmployee ?? false,
          taxCode: p.taxCode ?? null,
          email: p.email ?? null,
          phone: p.phone ?? null,
          city: p.city ?? null,
        },
      });
    }
  }

  // Seed UoMs, Categories & 15 Sample Products (storable, consumable, service)
  const uomUnit = await prisma.uom.upsert({
    where: { companyId_name: { companyId: company.id, name: 'Cái' } },
    update: {},
    create: { companyId: company.id, name: 'Cái', category: 'Unit', ratio: 1, uomType: 'reference' },
  });
  const uomHour = await prisma.uom.upsert({
    where: { companyId_name: { companyId: company.id, name: 'Giờ' } },
    update: {},
    create: { companyId: company.id, name: 'Giờ', category: 'Working Time', ratio: 1, uomType: 'reference' },
  });
  const catHardware = await prisma.productCategory.upsert({
    where: { companyId_name: { companyId: company.id, name: 'Thiết bị & Phần cứng' } },
    update: {},
    create: { companyId: company.id, name: 'Thiết bị & Phần cứng' },
  });
  const catService = await prisma.productCategory.upsert({
    where: { companyId_name: { companyId: company.id, name: 'Dịch vụ Triển khai' } },
    update: {},
    create: { companyId: company.id, name: 'Dịch vụ Triển khai' },
  });

  // Seed default UoMs & Categories for secondary company (Chi nhánh ERP Hồ Chí Minh)
  await prisma.uom.upsert({
    where: { companyId_name: { companyId: secondaryCompany.id, name: 'Cái' } },
    update: {},
    create: { companyId: secondaryCompany.id, name: 'Cái', category: 'Unit', ratio: 1, uomType: 'reference' },
  });
  await prisma.uom.upsert({
    where: { companyId_name: { companyId: secondaryCompany.id, name: 'Giờ' } },
    update: {},
    create: { companyId: secondaryCompany.id, name: 'Giờ', category: 'Working Time', ratio: 1, uomType: 'reference' },
  });
  await prisma.productCategory.upsert({
    where: { companyId_name: { companyId: secondaryCompany.id, name: 'Thiết bị & Phần cứng' } },
    update: {},
    create: { companyId: secondaryCompany.id, name: 'Thiết bị & Phần cứng' },
  });
  await prisma.productCategory.upsert({
    where: { companyId_name: { companyId: secondaryCompany.id, name: 'Dịch vụ Triển khai' } },
    update: {},
    create: { companyId: secondaryCompany.id, name: 'Dịch vụ Triển khai' },
  });

  const existingProducts = await prisma.productTemplate.count({
    where: { companyId: company.id },
  });
  if (existingProducts === 0) {
    const sampleProducts = [
      { name: 'Laptop Doanh Nhân 14"', productType: 'storable', sku: 'HW-LAP-01', listPrice: 22500000, standardCost: 18000000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Màn hình 27" 4K', productType: 'storable', sku: 'HW-MON-02', listPrice: 8900000, standardCost: 6500000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Máy in hóa đơn nhiệt 80mm', productType: 'storable', sku: 'POS-PRT-03', listPrice: 2400000, standardCost: 1650000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Máy quét mã vạch 2D', productType: 'storable', sku: 'POS-SCN-04', listPrice: 1350000, standardCost: 850000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Bàn làm việc gỗ công nghiệp', productType: 'storable', sku: 'FUR-DSK-05', listPrice: 3200000, standardCost: 2100000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Ghế công thái học', productType: 'storable', sku: 'FUR-CHR-06', listPrice: 4500000, standardCost: 3000000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Router WiFi 6 Doanh nghiệp', productType: 'storable', sku: 'NET-RTR-07', listPrice: 3800000, standardCost: 2700000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Giấy in nhiệt K80 (Cuộn)', productType: 'consumable', sku: 'CON-PPR-08', listPrice: 25000, standardCost: 15000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Mực in laser đen', productType: 'consumable', sku: 'CON-INK-09', listPrice: 450000, standardCost: 280000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Thùng carton đóng gói', productType: 'consumable', sku: 'CON-BOX-10', listPrice: 18000, standardCost: 10000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Băng keo niêm phong', productType: 'consumable', sku: 'CON-TAP-11', listPrice: 15000, standardCost: 8000, uomId: uomUnit.id, categoryId: catHardware.id },
      { name: 'Dịch vụ Tư vấn ERP', productType: 'service', sku: 'SRV-CON-12', listPrice: 1200000, standardCost: 600000, uomId: uomHour.id, categoryId: catService.id },
      { name: 'Dịch vụ Cài đặt & Đào tạo', productType: 'service', sku: 'SRV-TRN-13', listPrice: 950000, standardCost: 450000, uomId: uomHour.id, categoryId: catService.id },
      { name: 'Gói Bảo trì hệ thống hàng tháng', productType: 'service', sku: 'SRV-MNT-14', listPrice: 5000000, standardCost: 2000000, uomId: uomUnit.id, categoryId: catService.id },
      { name: 'Dịch vụ Tùy biến báo cáo', productType: 'service', sku: 'SRV-RPT-15', listPrice: 1500000, standardCost: 750000, uomId: uomHour.id, categoryId: catService.id },
    ];
    for (const prod of sampleProducts) {
      await prisma.productTemplate.create({
        data: {
          companyId: company.id,
          name: prod.name,
          productType: prod.productType,
          sku: prod.sku,
          listPrice: prod.listPrice,
          standardCost: prod.standardCost,
          uomId: prod.uomId,
          categoryId: prod.categoryId,
        },
      });
    }
  }

  // ---- Phase 2: CRM Stages, Teams, Lost Reasons ----
  const crmStages = [
    { name: 'Mới', sequence: 10, defaultProbability: 10, isWon: false },
    { name: 'Đủ điều kiện', sequence: 20, defaultProbability: 30, isWon: false },
    { name: 'Đề xuất', sequence: 30, defaultProbability: 60, isWon: false },
    { name: 'Thắng', sequence: 40, defaultProbability: 100, isWon: true },
  ];
  for (const s of crmStages) {
    await prisma.crmStage.upsert({
      where: { companyId_name: { companyId: company.id, name: s.name } },
      update: {},
      create: { companyId: company.id, ...s },
    });
  }

  for (const teamName of ['Đội Kinh doanh Miền Nam', 'Đội Kinh doanh Miền Bắc']) {
    await prisma.crmTeam.upsert({
      where: { companyId_name: { companyId: company.id, name: teamName } },
      update: {},
      create: { companyId: company.id, name: teamName, leaderId: adminUser.id },
    });
  }

  for (const reason of ['Giá cao', 'Chọn đối thủ', 'Không còn nhu cầu']) {
    await prisma.crmLostReason.upsert({
      where: { companyId_name: { companyId: company.id, name: reason } },
      update: {},
      create: { companyId: company.id, name: reason },
    });
  }

  // ---- Phase 2: Sales Payment Terms ----
  const paymentTerms = [
    { name: 'Thanh toán ngay', days: 0 },
    { name: 'Net 15', days: 15 },
    { name: 'Net 30', days: 30 },
  ];
  for (const pt of paymentTerms) {
    await prisma.paymentTerm.upsert({
      where: { companyId_name: { companyId: company.id, name: pt.name } },
      update: {},
      create: { companyId: company.id, ...pt },
    });
  }

  // ---- Phase 2: POS Configs, Payment Methods, Floors & Tables ----
  await prisma.posConfig.upsert({
    where: { companyId_name: { companyId: company.id, name: 'Cửa hàng Bán lẻ 01' } },
    update: {},
    create: { companyId: company.id, name: 'Cửa hàng Bán lẻ 01', mode: 'shop' },
  });
  const restaurantPos = await prisma.posConfig.upsert({
    where: { companyId_name: { companyId: company.id, name: 'Nhà hàng POS 01' } },
    update: {},
    create: { companyId: company.id, name: 'Nhà hàng POS 01', mode: 'restaurant' },
  });

  const posMethods = [
    { name: 'Tiền mặt', type: 'cash', isCash: true },
    { name: 'Chuyển khoản / QR', type: 'bank_qr', isCash: false },
    { name: 'Thẻ ngân hàng', type: 'card', isCash: false },
  ];
  for (const pm of posMethods) {
    await prisma.posPaymentMethod.upsert({
      where: { companyId_name: { companyId: company.id, name: pm.name } },
      update: {},
      create: { companyId: company.id, ...pm },
    });
  }

  const existingFloors = await prisma.posFloor.count({
    where: { configId: restaurantPos.id },
  });
  if (existingFloors === 0) {
    const floor1 = await prisma.posFloor.create({
      data: {
        companyId: company.id,
        configId: restaurantPos.id,
        name: 'Tầng 1',
        sequence: 10,
      },
    });
    for (let i = 1; i <= 4; i++) {
      await prisma.posTable.create({
        data: {
          companyId: company.id,
          floorId: floor1.id,
          name: `Bàn 0${i}`,
          seats: 4,
          posX: i * 120,
          posY: 80,
        },
      });
    }
  }

  // ---- Phase 2: Subscription Plans ----
  const subPlans = [
    { name: 'Gói Cơ bản (Tháng)', billingInterval: 'monthly', price: 1500000, trialDays: 0, autoRenew: true },
    { name: 'Gói Doanh nghiệp (Quý)', billingInterval: 'quarterly', price: 4200000, trialDays: 7, autoRenew: true },
    { name: 'Gói Toàn diện (Năm)', billingInterval: 'yearly', price: 15600000, trialDays: 14, autoRenew: true },
  ];
  for (const sp of subPlans) {
    await prisma.subscriptionPlan.upsert({
      where: { companyId_name: { companyId: company.id, name: sp.name } },
      update: {},
      create: { companyId: company.id, ...sp },
    });
  }

  console.log('Seed completed: admin@erp.local / Admin@123456 (with Master Data + Phase 2)');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
