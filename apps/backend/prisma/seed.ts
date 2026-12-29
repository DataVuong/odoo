import * as crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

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

  // ---- Phase 3: Finance & Accounting Seed Data (Idempotent) ----
  const defaultAccounts = [
    { code: '111', name: 'Tiền mặt', accountType: 'asset', reconcile: false },
    { code: '112', name: 'Tiền gửi ngân hàng', accountType: 'asset', reconcile: false },
    { code: '131', name: 'Phải thu khách hàng', accountType: 'asset', reconcile: true },
    { code: '133', name: 'Thuế GTGT được khấu trừ', accountType: 'asset', reconcile: false },
    { code: '331', name: 'Phải trả người bán', accountType: 'liability', reconcile: true },
    { code: '3331', name: 'Thuế GTGT phải nộp', accountType: 'liability', reconcile: false },
    { code: '411', name: 'Vốn đầu tư của chủ sở hữu', accountType: 'equity', reconcile: false },
    { code: '511', name: 'Doanh thu bán hàng và cung cấp dịch vụ', accountType: 'income', reconcile: false },
    { code: '632', name: 'Giá vốn hàng bán', accountType: 'expense', reconcile: false },
    { code: '642', name: 'Chi phí quản lý doanh nghiệp', accountType: 'expense', reconcile: false },
    { code: '811', name: 'Chi phí khác', accountType: 'expense', reconcile: false },
  ];
  const defaultJournals = [
    { code: 'SALE', name: 'Nhật ký Bán hàng', journalType: 'sale', defaultAccountCode: '511' },
    { code: 'PURCH', name: 'Nhật ký Mua hàng', journalType: 'purchase', defaultAccountCode: '642' },
    { code: 'BANK', name: 'Ngân hàng', journalType: 'bank', defaultAccountCode: '112' },
    { code: 'CASH', name: 'Tiền mặt', journalType: 'cash', defaultAccountCode: '111' },
    { code: 'MISC', name: 'Nhật ký Tổng hợp', journalType: 'general', defaultAccountCode: '642' },
  ];

  for (const targetCompanyId of [company.id, secondaryCompany.id]) {
    for (const acc of defaultAccounts) {
      await prisma.accountAccount.upsert({
        where: { companyId_code: { companyId: targetCompanyId, code: acc.code } },
        update: {},
        create: { companyId: targetCompanyId, ...acc },
      });
    }
    const compAccounts = await prisma.accountAccount.findMany({
      where: { companyId: targetCompanyId },
    });
    const accMap = new Map(compAccounts.map((a) => [a.code, a.id]));
    for (const j of defaultJournals) {
      await prisma.accountJournal.upsert({
        where: { companyId_code: { companyId: targetCompanyId, code: j.code } },
        update: {},
        create: {
          companyId: targetCompanyId,
          code: j.code,
          name: j.name,
          journalType: j.journalType,
          defaultAccountId: accMap.get(j.defaultAccountCode) ?? null,
        },
      });
    }
  }

  // Seed Accounting Moves, Invoices, Payments, Bank Statements for primary company
  const existingMoves = await prisma.accountMove.count({
    where: { companyId: company.id },
  });
  if (existingMoves === 0 && allPartners.length > 0) {
    const compAccounts = await prisma.accountAccount.findMany({
      where: { companyId: company.id },
    });
    const compJournals = await prisma.accountJournal.findMany({
      where: { companyId: company.id },
    });
    const acc = new Map(compAccounts.map((a) => [a.code, a.id]));
    const jnl = new Map(compJournals.map((j) => [j.code, j.id]));
    const p1 = allPartners[0];
    const p2 = allPartners[1] ?? p1;
    const p3 = allPartners[2] ?? p1;
    const vendor =
      (await prisma.resPartner.findFirst({
        where: { companyId: company.id, isVendor: true },
      })) ?? p2;
    const firstSO = await prisma.saleOrder.findFirst({
      where: { companyId: company.id, code: 'SO/2026/0001' },
    });

    const today = new Date();
    const daysAgo10 = new Date(today.getTime() - 10 * 86400000);
    const daysAgo5 = new Date(today.getTime() - 5 * 86400000);
    const daysAhead15 = new Date(today.getTime() + 15 * 86400000);

    // Opening capital entry (500M VND)
    await prisma.accountMove.create({
      data: {
        companyId: company.id,
        code: 'MISC/2026/00001',
        moveType: 'entry',
        state: 'posted',
        paymentState: 'paid',
        journalId: jnl.get('MISC')!,
        invoiceDate: daysAgo10,
        ref: 'Góp vốn điều lệ ban đầu',
        amountUntaxed: 500000000,
        amountTax: 0,
        amountTotal: 500000000,
        amountResidual: 0,
        createdBy: adminUser.id,
        lines: {
          create: [
            {
              accountId: acc.get('112')!,
              name: 'Nhận vốn góp vào tài khoản ngân hàng',
              debit: 500000000,
              credit: 0,
            },
            {
              accountId: acc.get('411')!,
              name: 'Ghi tăng vốn đầu tư chủ sở hữu',
              debit: 0,
              credit: 500000000,
            },
          ],
        },
      },
    });

    // Customer Invoice 1 (Posted, Partially Paid)
    const inv1 = await prisma.accountMove.create({
      data: {
        companyId: company.id,
        code: 'INV/2026/00001',
        moveType: 'out_invoice',
        state: 'posted',
        paymentState: 'partial',
        journalId: jnl.get('SALE')!,
        partnerId: p1.id,
        invoiceDate: daysAgo5,
        dueDate: daysAhead15,
        ref: firstSO?.code ?? 'SO/2026/0001',
        sourceModel: firstSO ? 'sale.order' : null,
        sourceId: firstSO?.id ?? null,
        amountUntaxed: 62800000,
        amountTax: 6280000,
        amountTotal: 69080000,
        amountResidual: 39080000,
        note: 'Hóa đơn bán Laptop & Màn hình 4K cho Sao Việt',
        createdBy: adminUser.id,
        lines: {
          create: [
            {
              accountId: acc.get('511')!,
              partnerId: p1.id,
              name: 'Doanh thu Laptop Doanh Nhân & Màn hình 27" 4K',
              quantity: 1,
              unitPrice: 62800000,
              taxRate: 10,
              debit: 0,
              credit: 62800000,
            },
            {
              accountId: acc.get('3331')!,
              partnerId: p1.id,
              name: 'Thuế GTGT đầu ra 10%',
              quantity: 1,
              unitPrice: 6280000,
              taxRate: 0,
              debit: 0,
              credit: 6280000,
            },
            {
              accountId: acc.get('131')!,
              partnerId: p1.id,
              name: 'Phải thu khách hàng Sao Việt',
              quantity: 1,
              unitPrice: 69080000,
              taxRate: 0,
              debit: 69080000,
              credit: 0,
            },
          ],
        },
      },
    });

    // Partial Payment (30,000,000 VND) for INV/2026/00001
    const payMove1 = await prisma.accountMove.create({
      data: {
        companyId: company.id,
        code: 'PBNK/2026/00001',
        moveType: 'entry',
        state: 'posted',
        paymentState: 'paid',
        journalId: jnl.get('BANK')!,
        partnerId: p1.id,
        invoiceDate: today,
        ref: 'Thu tiền đợt 1 INV/2026/00001',
        amountUntaxed: 30000000,
        amountTax: 0,
        amountTotal: 30000000,
        amountResidual: 0,
        createdBy: adminUser.id,
        lines: {
          create: [
            {
              accountId: acc.get('112')!,
              partnerId: p1.id,
              name: 'Thu chuyển khoản đợt 1 INV/2026/00001',
              debit: 30000000,
              credit: 0,
            },
            {
              accountId: acc.get('131')!,
              partnerId: p1.id,
              name: 'Giảm công nợ INV/2026/00001',
              debit: 0,
              credit: 30000000,
            },
          ],
        },
      },
    });

    const pay1 = await prisma.accountPayment.create({
      data: {
        companyId: company.id,
        code: 'PAY/2026/00001',
        moveId: inv1.id,
        journalId: jnl.get('BANK')!,
        partnerId: p1.id,
        paymentType: 'inbound',
        amount: 30000000,
        paymentDate: today,
        ref: 'INV/2026/00001',
        state: 'posted',
        paymentMoveId: payMove1.id,
        createdBy: adminUser.id,
      },
    });

    // Customer Invoice 2 (Draft)
    await prisma.accountMove.create({
      data: {
        companyId: company.id,
        code: 'INV/2026/00002',
        moveType: 'out_invoice',
        state: 'draft',
        paymentState: 'not_paid',
        journalId: jnl.get('SALE')!,
        partnerId: p3.id,
        invoiceDate: today,
        dueDate: daysAhead15,
        ref: 'SO/2026/0002',
        amountUntaxed: 24000000,
        amountTax: 2400000,
        amountTotal: 26400000,
        amountResidual: 26400000,
        note: 'Hóa đơn nháp chờ xác nhận đăng sổ',
        createdBy: adminUser.id,
        lines: {
          create: [
            {
              accountId: acc.get('511')!,
              partnerId: p3.id,
              name: 'Thiết bị POS & dịch vụ cài đặt',
              quantity: 1,
              unitPrice: 24000000,
              taxRate: 10,
              debit: 0,
              credit: 24000000,
            },
            {
              accountId: acc.get('3331')!,
              partnerId: p3.id,
              name: 'Thuế GTGT đầu ra 10%',
              quantity: 1,
              unitPrice: 2400000,
              taxRate: 0,
              debit: 0,
              credit: 2400000,
            },
            {
              accountId: acc.get('131')!,
              partnerId: p3.id,
              name: 'Phải thu khách hàng',
              quantity: 1,
              unitPrice: 26400000,
              taxRate: 0,
              debit: 26400000,
              credit: 0,
            },
          ],
        },
      },
    });

    // Vendor Bill 1 (Posted, Unpaid)
    await prisma.accountMove.create({
      data: {
        companyId: company.id,
        code: 'BILL/2026/00001',
        moveType: 'in_invoice',
        state: 'posted',
        paymentState: 'not_paid',
        journalId: jnl.get('PURCH')!,
        partnerId: vendor.id,
        invoiceDate: daysAgo5,
        dueDate: daysAhead15,
        ref: 'HD-NCC-2026-088',
        amountUntaxed: 15000000,
        amountTax: 1500000,
        amountTotal: 16500000,
        amountResidual: 16500000,
        note: 'Hóa đơn thuê máy chủ & hạ tầng văn phòng',
        createdBy: adminUser.id,
        lines: {
          create: [
            {
              accountId: acc.get('642')!,
              partnerId: vendor.id,
              name: 'Chi phí hạ tầng máy chủ & văn phòng',
              quantity: 1,
              unitPrice: 15000000,
              taxRate: 10,
              debit: 15000000,
              credit: 0,
            },
            {
              accountId: acc.get('133')!,
              partnerId: vendor.id,
              name: 'Thuế GTGT đầu vào 10%',
              quantity: 1,
              unitPrice: 1500000,
              taxRate: 0,
              debit: 1500000,
              credit: 0,
            },
            {
              accountId: acc.get('331')!,
              partnerId: vendor.id,
              name: 'Phải trả nhà cung cấp',
              quantity: 1,
              unitPrice: 16500000,
              taxRate: 0,
              debit: 0,
              credit: 16500000,
            },
          ],
        },
      },
    });

    // Sample Bank Statement
    await prisma.bankStatement.create({
      data: {
        companyId: company.id,
        name: 'Sao kê Vietcombank - Kỳ hiện tại',
        journalId: jnl.get('BANK')!,
        date: today,
        balanceStart: 500000000,
        balanceEnd: 530000000,
        state: 'open',
        createdBy: adminUser.id,
        lines: {
          create: [
            {
              date: today,
              label: 'Sao Viet chuyen khoan dot 1 INV/2026/00001',
              partnerName: p1.name,
              amount: 30000000,
              ref: 'INV/2026/00001',
              isReconciled: true,
              matchedPaymentId: pay1.id,
              matchedMoveId: inv1.id,
            },
            {
              date: today,
              label: 'Phi dich vu ngan hang thang nay',
              partnerName: 'Vietcombank',
              amount: -55000,
              ref: 'VCB-FEE-01',
              isReconciled: false,
            },
          ],
        },
      },
    });
  }

  // Seed Expenses & Expense Sheet
  const existingExpenses = await prisma.hrExpense.count({
    where: { companyId: company.id },
  });
  if (existingExpenses === 0) {
    await prisma.hrExpense.create({
      data: {
        companyId: company.id,
        name: 'Vé máy bay công tác gặp khách hàng Hà Nội',
        employeeId: adminUser.id,
        category: 'Công tác phí',
        amount: 3200000,
        paidBy: 'employee',
        state: 'draft',
        description: 'Khứ hồi SGN-HAN triển khai dự án Đông Á',
        createdBy: adminUser.id,
      },
    });
    await prisma.hrExpense.create({
      data: {
        companyId: company.id,
        name: 'Chi phí tiếp khách đối tác Phương Nam',
        employeeId: adminUser.id,
        category: 'Tiếp khách',
        amount: 1450000,
        paidBy: 'employee',
        state: 'draft',
        description: 'Ăn trưa trao đổi ký kết hợp đồng POS',
        createdBy: adminUser.id,
      },
    });
    const sheet1 = await prisma.hrExpenseSheet.create({
      data: {
        companyId: company.id,
        code: 'EXP/2026/0001',
        name: 'Bảng kê chi phí văn phòng phẩm & đi lại',
        employeeId: adminUser.id,
        state: 'submitted',
        totalAmount: 1850000,
        note: 'Kính trình quản lý phê duyệt hoàn ứng',
        createdBy: adminUser.id,
      },
    });
    await prisma.hrExpense.create({
      data: {
        companyId: company.id,
        name: 'Mua giấy in & văn phòng phẩm tháng này',
        employeeId: adminUser.id,
        sheetId: sheet1.id,
        category: 'Văn phòng phẩm',
        amount: 1850000,
        paidBy: 'employee',
        state: 'reported',
        createdBy: adminUser.id,
      },
    });
  }

  // Seed Documents & Sign Template/Request (with real valid PDFs generated by pdf-lib)
  const existingDocs = await prisma.documentFile.count({
    where: { companyId: company.id },
  });
  const makeSamplePdfBase64 = async (title: string, lines: string[]) => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText(title, {
      x: 50,
      y: 770,
      size: 18,
      font: fontBold,
      color: rgb(0.44, 0.29, 0.4),
    });
    let y = 730;
    for (const ln of lines) {
      page.drawText(ln, { x: 50, y, size: 11, font, color: rgb(0.15, 0.15, 0.2) });
      y -= 24;
    }
    const bytes = await doc.save();
    return Buffer.from(bytes).toString('base64');
  };

  if (existingDocs === 0) {
    const folderBills = await prisma.documentFolder.upsert({
      where: { companyId_name: { companyId: company.id, name: 'Hóa đơn đầu vào' } },
      update: {},
      create: {
        companyId: company.id,
        name: 'Hóa đơn đầu vào',
        description: 'Chứng từ, hóa đơn mua hàng từ nhà cung cấp',
      },
    });
    const folderContracts = await prisma.documentFolder.upsert({
      where: { companyId_name: { companyId: company.id, name: 'Hợp đồng khách hàng' } },
      update: {},
      create: {
        companyId: company.id,
        name: 'Hợp đồng khách hàng',
        description: 'Hợp đồng dịch vụ và phụ lục ký với khách hàng',
      },
    });
    await prisma.documentFolder.upsert({
      where: { companyId_name: { companyId: company.id, name: 'Hợp đồng đã ký' } },
      update: {},
      create: {
        companyId: company.id,
        name: 'Hợp đồng đã ký',
        description: 'Tự động lưu trữ bản PDF đã ký điện tử từ module Sign',
      },
    });

    const billPdf = await makeSamplePdfBase64('HOA DON DIEN TU - CHI PHI HA TANG', [
      'Nha cung cap: Cong ty Ha tang Cloud Viet Nam',
      'So hoa don: HD-NCC-2026-088',
      'Noi dung: Thue may chu & luu tru ERP quy hien tai',
      'Truoc thue: 15,000,000 VND | VAT 10%: 1,500,000 VND',
      'Tong thanh toan: 16,500,000 VND',
    ]);
    const billBuf = Buffer.from(billPdf, 'base64');
    const billSha = crypto.createHash('sha256').update(billBuf).digest('hex');

    await prisma.documentFile.create({
      data: {
        companyId: company.id,
        folderId: folderBills.id,
        name: 'Hoa-don-ha-tang-cloud-2026.pdf',
        mimeType: 'application/pdf',
        sizeBytes: billBuf.length,
        contentBase64: billPdf,
        version: 1,
        tags: ['hoa-don', 'ke-toan'],
        sha256: billSha,
        createdBy: adminUser.id,
        versions: {
          create: {
            version: 1,
            mimeType: 'application/pdf',
            sizeBytes: billBuf.length,
            contentBase64: billPdf,
            sha256: billSha,
            createdBy: adminUser.id,
          },
        },
      },
    });

    const contractPdf = await makeSamplePdfBase64('HOP DONG CUNG CAP DICH VU ERP 2026', [
      'Ben A (Ben cung cap): Cong ty Co phan ERP Viet Nam',
      'Ben B (Khach hang): Cong ty TNHH Cong nghe Sao Viet',
      'Dieu 1: Pham vi trien khai he thong ERP (CRM, Sales, Accounting).',
      'Dieu 2: Tong gia tri hop dong: 150,000,000 VND (chua bao gom VAT).',
      'Dieu 3: Hai ben xac nhan ky ten dien tu ben duoi.',
    ]);
    const contractBuf = Buffer.from(contractPdf, 'base64');
    const contractSha = crypto.createHash('sha256').update(contractBuf).digest('hex');

    await prisma.documentFile.create({
      data: {
        companyId: company.id,
        folderId: folderContracts.id,
        name: 'Hop-dong-trien-khai-ERP-SaoViet.pdf',
        mimeType: 'application/pdf',
        sizeBytes: contractBuf.length,
        contentBase64: contractPdf,
        version: 1,
        tags: ['hop-dong', 'quan-trong'],
        sha256: contractSha,
        createdBy: adminUser.id,
        versions: {
          create: {
            version: 1,
            mimeType: 'application/pdf',
            sizeBytes: contractBuf.length,
            contentBase64: contractPdf,
            sha256: contractSha,
            createdBy: adminUser.id,
          },
        },
      },
    });
  }

  // Seed Sign Template & Request
  const existingTemplates = await prisma.signTemplate.count({
    where: { companyId: company.id },
  });
  if (existingTemplates === 0) {
    const signPdf = await makeSamplePdfBase64('HOP DONG DICH VU ERP (MAU KY SO)', [
      'Ben A: Cong ty Co phan ERP Viet Nam',
      'Ben B: Khach hang ky xac nhan ben duoi',
      'Noi dung: Cung cap goi ban quyen & trien khai ERP Modular 2026.',
      'Vui long dien Ho ten, Ngay ky va ve Chu ky vao khung quy dinh.',
    ]);
    const tpl = await prisma.signTemplate.create({
      data: {
        companyId: company.id,
        name: 'Mẫu Hợp đồng Dịch vụ ERP 2026',
        description: 'Hợp đồng chuẩn gồm 3 vùng ký: Chữ ký, Họ tên, Ngày ký',
        sourceFileName: 'hop-dong-erp-2026.pdf',
        pdfBase64: signPdf,
        fields: [
          {
            id: 'f-name',
            type: 'name',
            label: 'Họ và tên người ký',
            role: 'Khách hàng',
            page: 1,
            x: 0.1,
            y: 0.62,
            width: 0.35,
            height: 0.05,
            required: true,
          },
          {
            id: 'f-date',
            type: 'date',
            label: 'Ngày ký',
            role: 'Khách hàng',
            page: 1,
            x: 0.55,
            y: 0.62,
            width: 0.25,
            height: 0.05,
            required: true,
          },
          {
            id: 'f-sig',
            type: 'signature',
            label: 'Chữ ký đại diện',
            role: 'Khách hàng',
            page: 1,
            x: 0.1,
            y: 0.72,
            width: 0.35,
            height: 0.1,
            required: true,
          },
        ],
        createdBy: adminUser.id,
      },
    });

    await prisma.signRequest.create({
      data: {
        companyId: company.id,
        code: 'SIGN/2026/0001',
        templateId: tpl.id,
        title: 'Ký Hợp đồng ERP 2026 — Công ty Sao Việt',
        state: 'sent',
        signerName: 'Nguyễn Minh Tuấn',
        signerEmail: 'tuan.nm@saoviet.vn',
        signerRole: 'Khách hàng',
        createdBy: adminUser.id,
      },
    });
  }

  // Seed Live Spreadsheet Workbooks
  const existingWorkbooks = await prisma.spreadsheetWorkbook.count({
    where: { companyId: company.id },
  });
  if (existingWorkbooks === 0) {
    await prisma.spreadsheetWorkbook.create({
      data: {
        companyId: company.id,
        name: 'Báo cáo Tài chính Live ERP 2026',
        description: 'Tự động kéo số liệu sống từ Kế toán, Bán hàng và Thuê bao bằng hàm =ERP.*',
        isTemplate: false,
        isDashboardPinned: true,
        sheets: [
          {
            name: 'TongHop2026',
            rows: 12,
            cols: 5,
            cells: {
              A1: 'Chỉ tiêu tài chính',
              B1: 'Giá trị (VND)',
              C1: 'Công thức sử dụng',
              A2: 'Doanh thu kế toán (TK 511)',
              B2: '=ERP.ACCOUNT_BALANCE("511")',
              C2: 'Live từ Sổ cái TK 511',
              A3: 'Chi phí quản lý (TK 642)',
              B3: '=ERP.ACCOUNT_BALANCE("642")',
              C3: 'Live từ Sổ cái TK 642',
              A4: 'Lợi nhuận thuần ước tính',
              B4: '=B2-B3',
              C4: 'Công thức HyperFormula =B2-B3',
              A5: 'Tổng đơn bán hàng 2026',
              B5: '=ERP.SALES_TOTAL("2026")',
              C5: 'Live từ module Sales',
              A6: 'Doanh thu định kỳ tháng (MRR)',
              B6: '=ERP.MRR()',
              C6: 'Live từ module Subscriptions',
              A7: 'Tiền gửi ngân hàng (TK 112)',
              B7: '=ERP.ACCOUNT_BALANCE("112")',
              C7: 'Live từ Sổ cái TK 112',
              A8: 'Đánh giá hiệu quả',
              B8: '=IF(B4>0,"Có lãi","Cần tối ưu")',
              C8: 'Hàm điều kiện IF',
            },
          },
        ],
        createdBy: adminUser.id,
      },
    });
  }

  // Seed Equity (Share Classes, Shareholders, Transactions, ESOP)
  const existingShareClasses = await prisma.shareClass.count({
    where: { companyId: company.id },
  });
  if (existingShareClasses === 0) {
    const clsCommon = await prisma.shareClass.create({
      data: {
        companyId: company.id,
        name: 'Cổ phần Phổ thông',
        code: 'COMMON',
        votingRights: 1,
        liquidationPreference: 1,
        pricePerShare: 10000,
        createdBy: adminUser.id,
      },
    });
    const clsPref = await prisma.shareClass.create({
      data: {
        companyId: company.id,
        name: 'Cổ phần Ưu đãi Series A',
        code: 'PREF-A',
        votingRights: 1,
        liquidationPreference: 1.5,
        pricePerShare: 25000,
        createdBy: adminUser.id,
      },
    });

    const sh1 = await prisma.shareholder.create({
      data: {
        companyId: company.id,
        name: 'Nguyễn Văn Vương (CEO / Co-Founder)',
        email: 'vuong@erp.local',
        shareholderType: 'founder',
        createdBy: adminUser.id,
      },
    });
    const sh2 = await prisma.shareholder.create({
      data: {
        companyId: company.id,
        name: 'Trần Hoàng Long (CTO / Co-Founder)',
        email: 'long@erp.local',
        shareholderType: 'founder',
        createdBy: adminUser.id,
      },
    });
    const sh3 = await prisma.shareholder.create({
      data: {
        companyId: company.id,
        name: 'Quỹ Đầu tư Công nghệ Mekong Ventures',
        email: 'invest@mekongvc.vn',
        shareholderType: 'investor',
        createdBy: adminUser.id,
      },
    });
    const sh4 = await prisma.shareholder.create({
      data: {
        companyId: company.id,
        name: 'Lê Hoàng Cường (Trưởng phòng Kỹ thuật)',
        email: 'cuong.le@erp.local',
        shareholderType: 'employee',
        createdBy: adminUser.id,
      },
    });

    const yearAgo = new Date(Date.now() - 365 * 86400000);
    const monthsAgo18 = new Date(Date.now() - 540 * 86400000);

    await prisma.equityTransaction.createMany({
      data: [
        {
          companyId: company.id,
          code: 'EQ/2026/0001',
          transactionType: 'issuance',
          shareClassId: clsCommon.id,
          shareholderId: sh1.id,
          shares: 500000,
          pricePerShare: 10000,
          totalAmount: 5000000000,
          transactionDate: monthsAgo18,
          roundName: 'Founders Round',
          createdBy: adminUser.id,
        },
        {
          companyId: company.id,
          code: 'EQ/2026/0002',
          transactionType: 'issuance',
          shareClassId: clsCommon.id,
          shareholderId: sh2.id,
          shares: 300000,
          pricePerShare: 10000,
          totalAmount: 3000000000,
          transactionDate: monthsAgo18,
          roundName: 'Founders Round',
          createdBy: adminUser.id,
        },
        {
          companyId: company.id,
          code: 'EQ/2026/0003',
          transactionType: 'issuance',
          shareClassId: clsPref.id,
          shareholderId: sh3.id,
          shares: 150000,
          pricePerShare: 25000,
          totalAmount: 3750000000,
          transactionDate: yearAgo,
          roundName: 'Series A',
          createdBy: adminUser.id,
        },
      ],
    });

    await prisma.optionGrant.create({
      data: {
        companyId: company.id,
        code: 'ESOP/2026/0001',
        shareholderId: sh4.id,
        shareClassId: clsCommon.id,
        totalOptions: 50000,
        strikePrice: 10000,
        grantDate: monthsAgo18,
        vestingMonths: 48,
        cliffMonths: 12,
        exercisedOptions: 0,
        state: 'active',
        createdBy: adminUser.id,
      },
    });
  }

  // Seed ESG Carbon Emissions & Social/Governance Metrics
  const existingEsg = await prisma.esgEmissionEntry.count({
    where: { companyId: company.id },
  });
  if (existingEsg === 0) {
    await prisma.esgEmissionEntry.createMany({
      data: [
        {
          companyId: company.id,
          period: '2026-Q1',
          scope: 'scope_1',
          category: 'Nhiên liệu',
          activityLabel: 'Xăng dầu xe công ty vận chuyển nội thành',
          quantity: 420,
          unit: 'L',
          emissionFactor: 2.31,
          co2eKg: 970.2,
          createdBy: adminUser.id,
        },
        {
          companyId: company.id,
          period: '2026-Q1',
          scope: 'scope_2',
          category: 'Điện năng',
          activityLabel: 'Tiêu thụ điện văn phòng trụ sở chính Q1',
          quantity: 4500,
          unit: 'kWh',
          emissionFactor: 0.6766,
          co2eKg: 3044.7,
          createdBy: adminUser.id,
        },
        {
          companyId: company.id,
          period: '2026-Q2',
          scope: 'scope_2',
          category: 'Điện năng',
          activityLabel: 'Tiêu thụ điện văn phòng & phòng máy chủ Q2',
          quantity: 4800,
          unit: 'kWh',
          emissionFactor: 0.6766,
          co2eKg: 3247.68,
          createdBy: adminUser.id,
        },
        {
          companyId: company.id,
          period: '2026-Q2',
          scope: 'scope_3',
          category: 'Công tác',
          activityLabel: 'Di chuyển hàng không công tác SGN-HAN',
          quantity: 6800,
          unit: 'km',
          emissionFactor: 0.15,
          co2eKg: 1020,
          createdBy: adminUser.id,
        },
      ],
    });

    await prisma.esgMetric.createMany({
      data: [
        {
          companyId: company.id,
          period: '2026',
          pillar: 'environmental',
          name: 'Tỷ lệ sử dụng hóa đơn & tài liệu điện tử không giấy',
          value: 92,
          unit: '%',
          targetValue: 95,
          createdBy: adminUser.id,
        },
        {
          companyId: company.id,
          period: '2026',
          pillar: 'social',
          name: 'Tỷ lệ nữ giới trong đội ngũ quản lý',
          value: 40,
          unit: '%',
          targetValue: 45,
          createdBy: adminUser.id,
        },
        {
          companyId: company.id,
          period: '2026',
          pillar: 'social',
          name: 'Số giờ đào tạo trung bình / nhân sự / năm',
          value: 32,
          unit: 'giờ',
          targetValue: 40,
          createdBy: adminUser.id,
        },
        {
          companyId: company.id,
          period: '2026',
          pillar: 'governance',
          name: 'Tỷ lệ kiểm toán bảo mật & tuân thủ dữ liệu',
          value: 100,
          unit: '%',
          targetValue: 100,
          createdBy: adminUser.id,
        },
      ],
    });
  }

  // ---- Phase 4: Inventory, Purchase, Manufacturing, Shop Floor, PLM, Quality, Maintenance ----
  for (const targetCompanyId of [company.id, secondaryCompany.id]) {
    const wh = await prisma.stockWarehouse.upsert({
      where: { companyId_code: { companyId: targetCompanyId, code: 'WH' } },
      update: {},
      create: {
        companyId: targetCompanyId,
        code: 'WH',
        name: 'Kho Trung Tâm',
        valuation: 'avco',
      },
    });
    const defaultLocs = [
      { code: 'WH/STOCK', name: 'Kho Lưu Trữ Chính', usage: 'internal', warehouseId: wh.id },
      { code: 'PARTNERS/SUPPLIERS', name: 'Vị trí Nhà cung cấp', usage: 'supplier', warehouseId: null },
      { code: 'PARTNERS/CUSTOMERS', name: 'Vị trí Khách hàng', usage: 'customer', warehouseId: null },
      { code: 'VIRTUAL/PRODUCTION', name: 'Vị trí Sản xuất (MRP)', usage: 'production', warehouseId: null },
      { code: 'VIRTUAL/SCRAP', name: 'Vị trí Hao hụt / Phế phẩm', usage: 'scrap', warehouseId: null },
    ];
    for (const loc of defaultLocs) {
      await prisma.stockLocation.upsert({
        where: { companyId_code: { companyId: targetCompanyId, code: loc.code } },
        update: {},
        create: { companyId: targetCompanyId, ...loc },
      });
    }
  }

  const stockLoc = await prisma.stockLocation.findUnique({
    where: { companyId_code: { companyId: company.id, code: 'WH/STOCK' } },
  });
  const supplierLoc = await prisma.stockLocation.findUnique({
    where: { companyId_code: { companyId: company.id, code: 'PARTNERS/SUPPLIERS' } },
  });
  const customerLoc = await prisma.stockLocation.findUnique({
    where: { companyId_code: { companyId: company.id, code: 'PARTNERS/CUSTOMERS' } },
  });

  if (stockLoc && supplierLoc && customerLoc && allProducts.length > 0) {
    const prodLaptop = allProducts.find((p) => p.sku === 'HW-LAP-01') ?? allProducts[0];
    const prodMonitor = allProducts.find((p) => p.sku === 'HW-MON-02') ?? allProducts[0];
    const prodPrinter = allProducts.find((p) => p.sku === 'POS-PRT-03') ?? allProducts[0];
    const prodScanner = allProducts.find((p) => p.sku === 'POS-SCN-04') ?? allProducts[0];
    const prodPaper = allProducts.find((p) => p.sku === 'CON-PPR-08') ?? allProducts[0];

    // Ensure an assembled finished product exists for MRP/BOM demo
    let prodPosKit = await prisma.productTemplate.findFirst({
      where: { companyId: company.id, sku: 'KIT-POS-01' },
    });
    if (!prodPosKit) {
      prodPosKit = await prisma.productTemplate.create({
        data: {
          companyId: company.id,
          name: 'Bộ Thiết bị POS Hoàn chỉnh (Lắp ráp)',
          productType: 'storable',
          sku: 'KIT-POS-01',
          listPrice: 4200000,
          standardCost: 2700000,
          uomId: uomUnit.id,
          categoryId: catHardware.id,
        },
      });
    }

    // 1) Initial Stock Lots & Stock Quants
    const existingQuants = await prisma.stockQuant.count({
      where: { companyId: company.id },
    });
    if (existingQuants === 0) {
      const lotLap = await prisma.stockLot.upsert({
        where: {
          companyId_productId_name: {
            companyId: company.id,
            productId: prodLaptop.id,
            name: 'LOT-2026-LAP01',
          },
        },
        update: {},
        create: {
          companyId: company.id,
          productId: prodLaptop.id,
          name: 'LOT-2026-LAP01',
          expiryDate: new Date(Date.now() + 365 * 86400000),
          note: 'Lô nhập chính hãng quý 4',
        },
      });
      const lotPrt = await prisma.stockLot.upsert({
        where: {
          companyId_productId_name: {
            companyId: company.id,
            productId: prodPrinter.id,
            name: 'LOT-2026-PRT01',
          },
        },
        update: {},
        create: {
          companyId: company.id,
          productId: prodPrinter.id,
          name: 'LOT-2026-PRT01',
          note: 'Lô máy in nhiệt 80mm',
        },
      });

      await prisma.stockQuant.createMany({
        data: [
          {
            companyId: company.id,
            productId: prodLaptop.id,
            locationId: stockLoc.id,
            lotId: lotLap.id,
            quantity: 25,
            unitCost: prodLaptop.standardCost,
          },
          {
            companyId: company.id,
            productId: prodMonitor.id,
            locationId: stockLoc.id,
            quantity: 18,
            unitCost: prodMonitor.standardCost,
          },
          {
            companyId: company.id,
            productId: prodPrinter.id,
            locationId: stockLoc.id,
            lotId: lotPrt.id,
            quantity: 30,
            unitCost: prodPrinter.standardCost,
          },
          {
            companyId: company.id,
            productId: prodScanner.id,
            locationId: stockLoc.id,
            quantity: 28,
            unitCost: prodScanner.standardCost,
          },
          {
            companyId: company.id,
            productId: prodPaper.id,
            locationId: stockLoc.id,
            quantity: 8, // intentionally below minQty=20 to demonstrate Reordering Alert
            unitCost: prodPaper.standardCost,
          },
          {
            companyId: company.id,
            productId: prodPosKit.id,
            locationId: stockLoc.id,
            quantity: 6,
            unitCost: prodPosKit.standardCost,
          },
        ],
      });
    }

    // Reordering Rules
    await prisma.reorderingRule.upsert({
      where: {
        companyId_productId_locationId: {
          companyId: company.id,
          productId: prodPaper.id,
          locationId: stockLoc.id,
        },
      },
      update: {},
      create: {
        companyId: company.id,
        productId: prodPaper.id,
        locationId: stockLoc.id,
        minQty: 20,
        maxQty: 100,
        qtyMultiple: 10,
      },
    });
    await prisma.reorderingRule.upsert({
      where: {
        companyId_productId_locationId: {
          companyId: company.id,
          productId: prodLaptop.id,
          locationId: stockLoc.id,
        },
      },
      update: {},
      create: {
        companyId: company.id,
        productId: prodLaptop.id,
        locationId: stockLoc.id,
        minQty: 10,
        maxQty: 40,
        qtyMultiple: 5,
      },
    });

    // 2) Purchase Orders, Vendor Pricelist & Requisition
    const vendor =
      (await prisma.resPartner.findFirst({
        where: { companyId: company.id, isVendor: true, isArchived: false },
      })) ?? allPartners[0];

    const existingPOs = await prisma.purchaseOrder.count({
      where: { companyId: company.id },
    });
    if (existingPOs === 0 && vendor) {
      const po1 = await prisma.purchaseOrder.create({
        data: {
          companyId: company.id,
          code: 'PO/2026/0001',
          partnerId: vendor.id,
          state: 'purchase',
          expectedDate: new Date(Date.now() + 3 * 86400000),
          amountUntaxed: 16500000,
          amountTax: 1650000,
          amountTotal: 18150000,
          note: 'Đặt bổ sung máy in nhiệt cho kho trung tâm',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodPrinter.id,
                description: prodPrinter.name,
                quantity: 10,
                receivedQty: 0,
                billedQty: 0,
                unitPrice: 1650000,
                taxRate: 10,
                subtotal: 16500000,
                taxAmount: 1650000,
                total: 18150000,
              },
            ],
          },
        },
      });

      await prisma.stockPicking.create({
        data: {
          companyId: company.id,
          code: 'WH/IN/00001',
          pickingType: 'IN',
          state: 'ready',
          partnerId: vendor.id,
          locationId: supplierLoc.id,
          locationDestId: stockLoc.id,
          origin: po1.code,
          sourceModel: 'purchase.order',
          sourceId: po1.id,
          note: `Phiếu nhập kho từ ${po1.code}`,
          createdBy: adminUser.id,
          moves: {
            create: [
              {
                companyId: company.id,
                productId: prodPrinter.id,
                description: prodPrinter.name,
                locationId: supplierLoc.id,
                locationDestId: stockLoc.id,
                demandQty: 10,
                doneQty: 10,
                unitCost: 1650000,
                state: 'draft',
              },
            ],
          },
        },
      });

      await prisma.purchaseOrder.create({
        data: {
          companyId: company.id,
          code: 'PO/2026/0002',
          partnerId: vendor.id,
          state: 'rfq',
          amountUntaxed: 1500000,
          amountTax: 150000,
          amountTotal: 1650000,
          note: 'Yêu cầu báo giá giấy in nhiệt K80 (100 cuộn)',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                productId: prodPaper.id,
                description: prodPaper.name,
                quantity: 100,
                unitPrice: 15000,
                taxRate: 10,
                subtotal: 1500000,
                taxAmount: 150000,
                total: 1650000,
              },
            ],
          },
        },
      });

      await prisma.vendorPricelist.create({
        data: {
          companyId: company.id,
          partnerId: vendor.id,
          productId: prodPrinter.id,
          minQty: 5,
          price: 1600000,
          leadTimeDays: 3,
          currency: 'VND',
          createdBy: adminUser.id,
        },
      });

      await prisma.purchaseRequisition.create({
        data: {
          companyId: company.id,
          code: 'REQ/2026/0001',
          name: 'Thỏa thuận khung cung ứng linh kiện POS 2026',
          requisitionType: 'blanket',
          state: 'ongoing',
          partnerId: vendor.id,
          dateEnd: new Date(Date.now() + 180 * 86400000),
          lines: [
            {
              productId: prodPrinter.id,
              productName: prodPrinter.name,
              quantity: 100,
              targetPrice: 1600000,
            },
            {
              productId: prodScanner.id,
              productName: prodScanner.name,
              quantity: 100,
              targetPrice: 820000,
            },
          ],
          createdBy: adminUser.id,
        },
      });
    }

    // 3) Manufacturing: Workcenters, BOM, Production Order & Workorders (Shop Floor)
    const wcAsm = await prisma.mrpWorkcenter.upsert({
      where: { companyId_code: { companyId: company.id, code: 'WC-ASM' } },
      update: {},
      create: {
        companyId: company.id,
        code: 'WC-ASM',
        name: 'Trạm Lắp ráp & Cài đặt POS',
        capacity: 2,
        costPerHour: 250000,
        efficiency: 100,
      },
    });
    const wcTest = await prisma.mrpWorkcenter.upsert({
      where: { companyId_code: { companyId: company.id, code: 'WC-QC' } },
      update: {},
      create: {
        companyId: company.id,
        code: 'WC-QC',
        name: 'Trạm Kiểm thử & Đóng gói',
        capacity: 1,
        costPerHour: 180000,
        efficiency: 100,
      },
    });

    let sampleBom = await prisma.mrpBom.findFirst({
      where: { companyId: company.id, productId: prodPosKit.id },
    });
    if (!sampleBom) {
      sampleBom = await prisma.mrpBom.create({
        data: {
          companyId: company.id,
          code: 'BOM/2026/0001',
          productId: prodPosKit.id,
          productQty: 1,
          version: 1,
          isActive: true,
          note: 'Định mức chuẩn lắp ráp 1 Bộ POS Hoàn chỉnh',
          createdBy: adminUser.id,
          lines: {
            create: [
              {
                componentProductId: prodPrinter.id,
                componentName: prodPrinter.name,
                quantity: 1,
              },
              {
                componentProductId: prodScanner.id,
                componentName: prodScanner.name,
                quantity: 1,
              },
              {
                componentProductId: prodPaper.id,
                componentName: prodPaper.name,
                quantity: 2,
              },
            ],
          },
          operations: {
            create: [
              {
                workcenterId: wcAsm.id,
                name: 'Lắp ráp phần cứng & nạp firmware máy in',
                sequence: 10,
                durationMinutes: 25,
                instructions:
                  '1. Kết nối cáp USB/LAN máy in 80mm và máy quét 2D.\n2. Lắp 2 cuộn giấy in nhiệt K80 và in trang test.',
              },
              {
                workcenterId: wcTest.id,
                name: 'Kiểm thử quét mã vạch & đóng thùng',
                sequence: 20,
                durationMinutes: 15,
                instructions:
                  '1. Quét thử 5 mã vạch 2D liên tiếp.\n2. Dán tem bảo hành và đóng gói hoàn chỉnh.',
              },
            ],
          },
        },
      });
    }

    const existingMOs = await prisma.mrpProduction.count({
      where: { companyId: company.id },
    });
    if (existingMOs === 0 && sampleBom) {
      await prisma.mrpProduction.create({
        data: {
          companyId: company.id,
          code: 'MO/2026/0001',
          productId: prodPosKit.id,
          bomId: sampleBom.id,
          qtyToProduce: 3,
          qtyProduced: 0,
          state: 'confirmed',
          note: 'Lệnh sản xuất 3 bộ POS cho đơn khách hàng Phương Nam',
          createdBy: adminUser.id,
          workorders: {
            create: [
              {
                companyId: company.id,
                workcenterId: wcAsm.id,
                name: 'Lắp ráp phần cứng & nạp firmware máy in',
                sequence: 10,
                state: 'pending',
                durationExpectedMin: 75,
                instructions:
                  '1. Kết nối cáp USB/LAN máy in 80mm và máy quét 2D.\n2. Lắp 2 cuộn giấy in nhiệt K80 và in trang test.',
              },
              {
                companyId: company.id,
                workcenterId: wcTest.id,
                name: 'Kiểm thử quét mã vạch & đóng thùng',
                sequence: 20,
                state: 'pending',
                durationExpectedMin: 45,
                instructions:
                  '1. Quét thử 5 mã vạch 2D liên tiếp.\n2. Dán tem bảo hành và đóng gói hoàn chỉnh.',
              },
            ],
          },
        },
      });
    }

    // 4) PLM: Sample ECO proposing BOM v2 upgrade
    const existingEcos = await prisma.mrpEco.count({
      where: { companyId: company.id },
    });
    if (existingEcos === 0 && sampleBom) {
      await prisma.mrpEco.create({
        data: {
          companyId: company.id,
          code: 'ECO/2026/0001',
          name: 'Tăng giấy in nhiệt tặng kèm từ 2 lên 5 cuộn (Bộ POS v2)',
          bomId: sampleBom.id,
          ecoType: 'bom_change',
          stage: 'in_review',
          description:
            'Khách hàng đề xuất tăng lượng giấy in tặng kèm trong hộp thành phẩm để dùng đủ tháng đầu.',
          proposedChanges: [
            {
              action: 'update',
              componentProductId: prodPaper.id,
              componentName: prodPaper.name,
              oldQty: 2,
              newQty: 5,
            },
          ],
          createdBy: adminUser.id,
        },
      });
    }

    // 5) Quality Points, Check & Alert
    const existingQPoints = await prisma.qualityPoint.count({
      where: { companyId: company.id },
    });
    if (existingQPoints === 0) {
      const qpIn = await prisma.qualityPoint.create({
        data: {
          companyId: company.id,
          name: 'Kiểm tra ngoại quan & tem niêm phong khi nhập kho',
          triggerOperation: 'picking_in',
          productId: prodLaptop.id,
          checkType: 'pass_fail',
          instructions: 'Kiểm tra hộp nguyên seal, không móp méo, đúng số seri.',
          createdBy: adminUser.id,
        },
      });
      await prisma.qualityPoint.create({
        data: {
          companyId: company.id,
          name: 'Đo điện áp nguồn đầu ra bộ POS (210–230V)',
          triggerOperation: 'manufacturing',
          productId: prodPosKit.id,
          checkType: 'measure',
          normMin: 210,
          normMax: 230,
          normUnit: 'V',
          instructions: 'Dùng đồng hồ đo kiểm tra điện áp nguồn hoạt động ổn định.',
          createdBy: adminUser.id,
        },
      });

      const sampleCheck = await prisma.qualityCheck.create({
        data: {
          companyId: company.id,
          code: 'QC/2026/0001',
          pointId: qpIn.id,
          productId: prodLaptop.id,
          checkType: 'pass_fail',
          state: 'fail',
          note: 'Phát hiện 1 vỏ hộp bị rách niêm phong khi giao tới kho.',
          checkedAt: new Date(),
          createdBy: adminUser.id,
        },
      });

      await prisma.qualityAlert.create({
        data: {
          companyId: company.id,
          code: 'QA/2026/0001',
          title: 'Hộp Laptop lô nhập bị rách niêm phong bên ngoài',
          checkId: sampleCheck.id,
          productId: prodLaptop.id,
          stage: 'in_progress',
          priority: 3,
          rootCause: 'Đóng gói vận chuyển chưa có lớp chống sốc góc.',
          correctiveAction: 'Yêu cầu nhà cung cấp đổi hộp mới và gia cố kiện hàng.',
          createdBy: adminUser.id,
        },
      });
    }

    // 6) Maintenance Equipment & Requests (Preventive + Corrective for MTBF/MTTR)
    const existingEq = await prisma.maintenanceEquipment.count({
      where: { companyId: company.id },
    });
    if (existingEq === 0) {
      const eq1 = await prisma.maintenanceEquipment.create({
        data: {
          companyId: company.id,
          code: 'EQ-ASM-01',
          name: 'Băng chuyền lắp ráp POS số 1',
          serialNumber: 'SN-ASM-2026-001',
          category: 'Dây chuyền lắp ráp',
          workcenterId: wcAsm.id,
          location: 'Xưởng A - Tầng 1',
          preventiveIntervalDays: 30,
          nextMaintenanceDate: new Date(Date.now() + 7 * 86400000),
          status: 'operational',
          createdBy: adminUser.id,
        },
      });
      const eq2 = await prisma.maintenanceEquipment.create({
        data: {
          companyId: company.id,
          code: 'EQ-TST-02',
          name: 'Máy đo kiểm thử mạch tự động',
          serialNumber: 'SN-TST-2026-009',
          category: 'Thiết bị đo kiểm',
          workcenterId: wcTest.id,
          location: 'Xưởng A - Khu QC',
          preventiveIntervalDays: 45,
          nextMaintenanceDate: new Date(Date.now() + 14 * 86400000),
          status: 'under_maintenance',
          createdBy: adminUser.id,
        },
      });

      await prisma.maintenanceRequest.createMany({
        data: [
          {
            companyId: company.id,
            code: 'MNT/2026/0001',
            title: 'Bảo dưỡng định kỳ tra dầu băng chuyền số 1',
            equipmentId: eq1.id,
            requestType: 'preventive',
            stage: 'new',
            priority: 1,
            scheduledDate: new Date(Date.now() + 3 * 86400000),
            durationHours: 2,
            description: 'Kiểm tra dây đai, động cơ và bôi trơn định kỳ hàng tháng.',
            createdBy: adminUser.id,
          },
          {
            companyId: company.id,
            code: 'MNT/2026/0002',
            title: 'Hiệu chuẩn cảm biến máy đo kiểm thử mạch',
            equipmentId: eq2.id,
            requestType: 'corrective',
            stage: 'in_progress',
            priority: 3,
            scheduledDate: new Date(),
            startedAt: new Date(Date.now() - 2 * 3600000),
            durationHours: 2.5,
            description: 'Sai số điện áp vượt 2%, đang thay đầu dò và hiệu chuẩn lại.',
            createdBy: adminUser.id,
          },
          {
            companyId: company.id,
            code: 'MNT/2026/0003',
            title: 'Thay cầu chì nguồn băng chuyền số 1',
            equipmentId: eq1.id,
            requestType: 'corrective',
            stage: 'repaired',
            priority: 2,
            scheduledDate: new Date(Date.now() - 10 * 86400000),
            startedAt: new Date(Date.now() - 10 * 86400000),
            completedAt: new Date(Date.now() - 10 * 86400000 + 1.5 * 3600000),
            durationHours: 1.5,
            description: 'Đã thay cầu chì mới, chạy thử tải ổn định.',
            createdBy: adminUser.id,
          },
        ],
      });
    }
  }

  console.log('Seed completed: admin@erp.local / Admin@123456 (with Master Data + Phase 2 + Phase 3 + Phase 4)');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
