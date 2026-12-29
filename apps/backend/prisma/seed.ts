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

  // ---- Phase 2 Sample Transactional Data (Idempotent) ----
  const allPartners = await prisma.resPartner.findMany({
    where: { companyId: company.id, isCustomer: true, isArchived: false },
    orderBy: { createdAt: 'asc' },
  });
  const allProducts = await prisma.productTemplate.findMany({
    where: { companyId: company.id, isArchived: false },
    orderBy: { createdAt: 'asc' },
  });
  const allStages = await prisma.crmStage.findMany({
    where: { companyId: company.id },
    orderBy: { sequence: 'asc' },
  });
  const firstTeam = await prisma.crmTeam.findFirst({
    where: { companyId: company.id },
  });
  const net15Term = await prisma.paymentTerm.findFirst({
    where: { companyId: company.id, name: 'Net 15' },
  });
  const shopPos = await prisma.posConfig.findFirst({
    where: { companyId: company.id, mode: 'shop' },
  });
  const cashMethod = await prisma.posPaymentMethod.findFirst({
    where: { companyId: company.id, isCash: true },
  });
  const qrMethod = await prisma.posPaymentMethod.findFirst({
    where: { companyId: company.id, type: 'bank_qr' },
  });
  const table1 = await prisma.posTable.findFirst({
    where: { companyId: company.id, name: 'Bàn 01' },
  });
  const allPlans = await prisma.subscriptionPlan.findMany({
    where: { companyId: company.id },
    orderBy: { price: 'asc' },
  });

  if (allPartners.length > 0 && allProducts.length > 0) {
    const p1 = allPartners[0];
    const p2 = allPartners[1] ?? p1;
    const p3 = allPartners[2] ?? p1;

    const prodLaptop = allProducts.find((p) => p.sku === 'HW-LAP-01') ?? allProducts[0];
    const prodMonitor = allProducts.find((p) => p.sku === 'HW-MON-02') ?? allProducts[0];
    const prodPrinter = allProducts.find((p) => p.sku === 'POS-PRT-03') ?? allProducts[0];
    const prodErpSrv = allProducts.find((p) => p.sku === 'SRV-CON-12') ?? allProducts[0];
    const prodMaint = allProducts.find((p) => p.sku === 'SRV-MNT-14') ?? allProducts[0];

    // 1) CRM Opportunities
    const sampleLeadExists = await prisma.crmLead.findFirst({
      where: {
        companyId: company.id,
        name: 'Triển khai 10 Laptop & Màn hình văn phòng mới',
      },
      select: { id: true },
    });
    let wonLeadId: string | null = null;
    if (!sampleLeadExists && allStages.length >= 4) {
      const stageNew = allStages[0];
      const stageQual = allStages[1];
      const stageProp = allStages[2];
      const stageWon = allStages[3];

      await prisma.crmLead.create({
        data: {
          companyId: company.id,
          name: 'Triển khai 10 Laptop & Màn hình văn phòng mới',
          type: 'opportunity',
          state: 'active',
          stageId: stageNew.id,
          teamId: firstTeam?.id ?? null,
          assigneeId: adminUser.id,
          partnerId: p1.id,
          contactName: 'Nguyễn Minh Tuấn',
          email: 'tuan.nm@saoviet.vn',
          phone: '0903111222',
          expectedRevenue: 280000000,
          probability: 20,
          priority: 2,
          description: 'Khách cần báo giá combo Laptop + Màn hình 4K cho team kỹ thuật.',
          createdBy: adminUser.id,
        },
      });
      await prisma.crmLead.create({
        data: {
          companyId: company.id,
          name: 'Nâng cấp hệ thống POS cho 5 cửa hàng Phương Nam',
          type: 'opportunity',
          state: 'active',
          stageId: stageQual.id,
          teamId: firstTeam?.id ?? null,
          assigneeId: adminUser.id,
          partnerId: p3.id,
          contactName: 'Lê Thu Hà',
          email: 'ha.lt@phuongnam.vn',
          phone: '0908222333',
          expectedRevenue: 95000000,
          probability: 40,
          priority: 3,
          description: 'Cần máy in hóa đơn nhiệt + máy quét mã vạch 2D + gói cài đặt.',
          createdBy: adminUser.id,
        },
      });
      const propLead = await prisma.crmLead.create({
        data: {
          companyId: company.id,
          name: 'Hợp đồng Tư vấn & Triển khai ERP Đông Á',
          type: 'opportunity',
          state: 'active',
          stageId: stageProp.id,
          teamId: firstTeam?.id ?? null,
          assigneeId: adminUser.id,
          partnerId: p2.id,
          contactName: 'Phạm Quốc Bảo',
          email: 'bao.pq@donga.vn',
          phone: '0912333444',
          expectedRevenue: 150000000,
          probability: 70,
          priority: 2,
          description: 'Đã gửi đề xuất kỹ thuật, chờ giám đốc duyệt ngân sách.',
          createdBy: adminUser.id,
        },
      });
      const wonLead = await prisma.crmLead.create({
        data: {
          companyId: company.id,
          name: 'Cung cấp thiết bị IT Quý hiện tại — Sao Việt',
          type: 'opportunity',
          state: 'won',
          stageId: stageWon.id,
          teamId: firstTeam?.id ?? null,
          assigneeId: adminUser.id,
          partnerId: p1.id,
          contactName: 'Nguyễn Minh Tuấn',
          email: 'tuan.nm@saoviet.vn',
          phone: '0903111222',
          expectedRevenue: 62800000,
          probability: 100,
          priority: 3,
          description: 'Đã chốt đơn và chuyển sang Sales Order.',
          createdBy: adminUser.id,
        },
      });
      wonLeadId = wonLead.id;
      void propLead;
    }

    // 2) Sales Orders
    const existingSaleOrders = await prisma.saleOrder.count({
      where: { companyId: company.id },
    });
    if (existingSaleOrders === 0) {
      const now = new Date();
      const nextWeek = new Date(now.getTime() + 7 * 86400000);

      // SO 1: Confirmed Sale Order
      const line1Sub = 2 * prodLaptop.listPrice;
      const line1Tax = line1Sub * 0.1;
      const line2Sub = 2 * prodMonitor.listPrice;
      const line2Tax = line2Sub * 0.1;
      await prisma.saleOrder.create({
        data: {
          companyId: company.id,
          code: 'SO/2026/0001',
          partnerId: p1.id,
          opportunityId: wonLeadId,
          paymentTermId: net15Term?.id ?? null,
          state: 'sale',
          orderDate: now,
          validityDate: nextWeek,
          amountUntaxed: line1Sub + line2Sub,
          amountTax: line1Tax + line2Tax,
          amountTotal: line1Sub + line2Sub + line1Tax + line2Tax,
          signedBy: 'Nguyễn Minh Tuấn',
          signedAt: now,
          note: 'Giao hàng tận nơi tại trụ sở khách hàng.',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodLaptop.id,
                description: prodLaptop.name,
                quantity: 2,
                unitPrice: prodLaptop.listPrice,
                discountPercent: 0,
                taxRate: 10,
                subtotal: line1Sub,
                taxAmount: line1Tax,
                total: line1Sub + line1Tax,
              },
              {
                productId: prodMonitor.id,
                description: prodMonitor.name,
                quantity: 2,
                unitPrice: prodMonitor.listPrice,
                discountPercent: 0,
                taxRate: 10,
                subtotal: line2Sub,
                taxAmount: line2Tax,
                total: line2Sub + line2Tax,
              },
            ],
          },
        },
      });

      // SO 2: Sent Quotation (ready for Portal signing)
      const qSub = 5 * prodPrinter.listPrice + 10 * prodErpSrv.listPrice;
      const qTax = qSub * 0.1;
      await prisma.saleOrder.create({
        data: {
          companyId: company.id,
          code: 'SO/2026/0002',
          partnerId: p3.id,
          paymentTermId: net15Term?.id ?? null,
          state: 'sent',
          orderDate: now,
          validityDate: nextWeek,
          amountUntaxed: qSub,
          amountTax: qTax,
          amountTotal: qSub + qTax,
          note: 'Báo giá thiết bị POS & công cài đặt, chờ khách ký online trên Portal.',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodPrinter.id,
                description: prodPrinter.name,
                quantity: 5,
                unitPrice: prodPrinter.listPrice,
                discountPercent: 0,
                taxRate: 10,
                subtotal: 5 * prodPrinter.listPrice,
                taxAmount: 5 * prodPrinter.listPrice * 0.1,
                total: 5 * prodPrinter.listPrice * 1.1,
              },
              {
                productId: prodErpSrv.id,
                description: prodErpSrv.name,
                quantity: 10,
                unitPrice: prodErpSrv.listPrice,
                discountPercent: 0,
                taxRate: 10,
                subtotal: 10 * prodErpSrv.listPrice,
                taxAmount: 10 * prodErpSrv.listPrice * 0.1,
                total: 10 * prodErpSrv.listPrice * 1.1,
              },
            ],
          },
        },
      });

      // SO 3: Draft Quotation
      const dSub = 1 * prodMaint.listPrice;
      const dTax = dSub * 0.1;
      await prisma.saleOrder.create({
        data: {
          companyId: company.id,
          code: 'SO/2026/0003',
          partnerId: p2.id,
          state: 'draft',
          orderDate: now,
          amountUntaxed: dSub,
          amountTax: dTax,
          amountTotal: dSub + dTax,
          note: 'Bản nháp gia hạn bảo trì.',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodMaint.id,
                description: prodMaint.name,
                quantity: 1,
                unitPrice: prodMaint.listPrice,
                discountPercent: 0,
                taxRate: 10,
                subtotal: dSub,
                taxAmount: dTax,
                total: dSub + dTax,
              },
            ],
          },
        },
      });
    }

    // 3) POS Sessions & Orders
    const existingPosSessions = await prisma.posSession.count({
      where: { companyId: company.id },
    });
    if (existingPosSessions === 0 && shopPos && cashMethod && qrMethod) {
      const yesterday = new Date(Date.now() - 86400000);
      const o1Total = prodPrinter.listPrice * 1.1;
      const closedSession = await prisma.posSession.create({
        data: {
          companyId: company.id,
          configId: shopPos.id,
          code: 'POS/SESSION/0001',
          userId: adminUser.id,
          state: 'closed',
          openingCash: 2000000,
          expectedCash: 2000000 + o1Total,
          closingCash: 2000000 + o1Total,
          cashDifference: 0,
          openingNote: 'Ca sáng Cửa hàng Bán lẻ 01',
          closingNote: 'Đối soát tiền mặt khớp 100%',
          openedAt: yesterday,
          closedAt: new Date(yesterday.getTime() + 8 * 3600000),
          createdBy: adminUser.id,
        },
      });

      await prisma.posOrder.create({
        data: {
          companyId: company.id,
          sessionId: closedSession.id,
          code: 'POS/2026/0001',
          partnerId: p1.id,
          state: 'paid',
          amountUntaxed: prodPrinter.listPrice,
          amountTax: prodPrinter.listPrice * 0.1,
          amountTotal: o1Total,
          amountPaid: o1Total,
          amountReturn: 0,
          kitchenStatus: 'none',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodPrinter.id,
                name: prodPrinter.name,
                quantity: 1,
                unitPrice: prodPrinter.listPrice,
                taxRate: 10,
                subtotal: prodPrinter.listPrice,
                taxAmount: prodPrinter.listPrice * 0.1,
                total: o1Total,
              },
            ],
          },
          payments: {
            create: [
              {
                companyId: company.id,
                paymentMethodId: cashMethod.id,
                amount: o1Total,
              },
            ],
          },
        },
      });

      // Active Restaurant Session with a live Kitchen Order
      if (table1) {
        const restSession = await prisma.posSession.create({
          data: {
            companyId: company.id,
            configId: restaurantPos.id,
            code: 'POS/SESSION/0002',
            userId: adminUser.id,
            state: 'open',
            openingCash: 1500000,
            expectedCash: 1500000,
            openingNote: 'Ca hiện tại Nhà hàng POS 01',
            createdBy: adminUser.id,
          },
        });
        const o2Sub = 2 * prodErpSrv.listPrice;
        const o2Total = o2Sub * 1.1;
        await prisma.posOrder.create({
          data: {
            companyId: company.id,
            sessionId: restSession.id,
            code: 'POS/2026/0002',
            partnerId: p2.id,
            tableId: table1.id,
            state: 'paid',
            amountUntaxed: o2Sub,
            amountTax: o2Sub * 0.1,
            amountTotal: o2Total,
            amountPaid: o2Total,
            amountReturn: 0,
            kitchenStatus: 'preparing',
            note: 'Ít cay, phục vụ nhanh',
            createdBy: adminUser.id,
            lines: {
              create: [
                {
                  productId: prodErpSrv.id,
                  name: prodErpSrv.name,
                  quantity: 2,
                  unitPrice: prodErpSrv.listPrice,
                  taxRate: 10,
                  subtotal: o2Sub,
                  taxAmount: o2Sub * 0.1,
                  total: o2Total,
                  note: 'Ưu tiên bàn 01',
                },
              ],
            },
            payments: {
              create: [
                {
                  companyId: company.id,
                  paymentMethodId: qrMethod.id,
                  amount: o2Total,
                },
              ],
            },
          },
        });
      }
    }

    // 4) Subscriptions
    const existingSubs = await prisma.subscription.count({
      where: { companyId: company.id },
    });
    if (existingSubs === 0 && allPlans.length >= 3) {
      const planMonthly = allPlans[0];
      const planQuarterly = allPlans[1];
      const planYearly = allPlans[2];
      const now = new Date();
      const nextMonth = new Date(now.getTime() + 30 * 86400000);
      const nextQuarter = new Date(now.getTime() + 90 * 86400000);

      await prisma.subscription.create({
        data: {
          companyId: company.id,
          code: 'SUB/2026/0001',
          partnerId: p1.id,
          planId: planMonthly.id,
          state: 'active',
          autoRenew: true,
          startDate: now,
          nextBillingDate: nextMonth,
          recurringTotal: planMonthly.price,
          mrrAmount: planMonthly.price,
          renewalCount: 3,
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodMaint.id,
                description: planMonthly.name,
                quantity: 1,
                unitPrice: planMonthly.price,
                subtotal: planMonthly.price,
              },
            ],
          },
        },
      });

      await prisma.subscription.create({
        data: {
          companyId: company.id,
          code: 'SUB/2026/0002',
          partnerId: p2.id,
          planId: planQuarterly.id,
          state: 'active',
          autoRenew: true,
          startDate: now,
          nextBillingDate: nextQuarter,
          recurringTotal: planQuarterly.price,
          mrrAmount: Math.round(planQuarterly.price / 3),
          renewalCount: 1,
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodMaint.id,
                description: planQuarterly.name,
                quantity: 1,
                unitPrice: planQuarterly.price,
                subtotal: planQuarterly.price,
              },
            ],
          },
        },
      });

      await prisma.subscription.create({
        data: {
          companyId: company.id,
          code: 'SUB/2026/0003',
          partnerId: p3.id,
          planId: planYearly.id,
          state: 'paused',
          autoRenew: false,
          startDate: now,
          nextBillingDate: nextQuarter,
          recurringTotal: planYearly.price,
          mrrAmount: Math.round(planYearly.price / 12),
          renewalCount: 0,
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodMaint.id,
                description: planYearly.name,
                quantity: 1,
                unitPrice: planYearly.price,
                subtotal: planYearly.price,
              },
            ],
          },
        },
      });
    }

    // 5) Rental Orders
    const existingRentals = await prisma.rentalOrder.count({
      where: { companyId: company.id },
    });
    if (existingRentals === 0) {
      const today = new Date();
      const dayMinus2 = new Date(today.getTime() - 2 * 86400000);
      const dayPlus1 = new Date(today.getTime() + 1 * 86400000);
      const dayPlus3 = new Date(today.getTime() + 3 * 86400000);
      const dayPlus5 = new Date(today.getTime() + 5 * 86400000);

      await prisma.rentalOrder.create({
        data: {
          companyId: company.id,
          code: 'RNT/2026/0001',
          partnerId: p1.id,
          state: 'picked_up',
          depositAmount: 5000000,
          amountTotal: 1500000,
          lateFeeAmount: 0,
          pickedUpAt: dayMinus2,
          note: 'Đã bàn giao đủ sạc và túi chống sốc.',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodLaptop.id,
                description: `${prodLaptop.name} (Thuê sự kiện)`,
                quantity: 2,
                startDate: dayMinus2,
                endDate: dayPlus1,
                pricingUnit: 'day',
                unitPrice: 250000,
                lateFeePerDay: 100000,
                subtotal: 1500000,
              },
            ],
          },
        },
      });

      await prisma.rentalOrder.create({
        data: {
          companyId: company.id,
          code: 'RNT/2026/0002',
          partnerId: p3.id,
          state: 'confirmed',
          depositAmount: 2000000,
          amountTotal: 900000,
          lateFeeAmount: 0,
          note: 'Khách đặt trước cho hội chợ cuối tuần.',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodMonitor.id,
                description: `${prodMonitor.name} (Trình chiếu)`,
                quantity: 1,
                startDate: dayPlus3,
                endDate: dayPlus5,
                pricingUnit: 'day',
                unitPrice: 450000,
                lateFeePerDay: 150000,
                subtotal: 900000,
              },
            ],
          },
        },
      });

      await prisma.rentalOrder.create({
        data: {
          companyId: company.id,
          code: 'RNT/2026/0003',
          partnerId: p2.id,
          state: 'returned',
          depositAmount: 1000000,
          amountTotal: 600000,
          lateFeeAmount: 0,
          pickedUpAt: new Date(today.getTime() - 5 * 86400000),
          returnedAt: dayMinus2,
          note: 'Đã kiểm tra và hoàn trả đặt cọc.',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodPrinter.id,
                description: `${prodPrinter.name} (Thuê quầy tạm)`,
                quantity: 2,
                startDate: new Date(today.getTime() - 5 * 86400000),
                endDate: dayMinus2,
                pricingUnit: 'day',
                unitPrice: 100000,
                lateFeePerDay: 50000,
                subtotal: 600000,
                returnCondition: 'Tốt (Nguyên vẹn)',
                actualReturnDate: dayMinus2,
              },
            ],
          },
        },
      });
    }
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
