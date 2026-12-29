import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type {
  CapTableDto,
  CapTableRowDto,
  CreateEquityTransactionInput,
  CreateOptionGrantInput,
  CreateShareClassInput,
  CreateShareholderInput,
  EquityTransactionDto,
  OptionGrantDto,
  ShareClassDto,
  ShareholderDto,
} from '@erp/shared';
import { RequestContextService } from '../../core/context/request-context.service';
import { PrismaService } from '../../core/prisma/prisma.service';

function computeVestedOptions(
  totalOptions: number,
  grantDate: Date,
  vestingMonths: number,
  cliffMonths: number,
): number {
  const now = new Date();
  const elapsedMonths =
    (now.getFullYear() - grantDate.getFullYear()) * 12 +
    (now.getMonth() - grantDate.getMonth());
  if (elapsedMonths < cliffMonths) return 0;
  if (elapsedMonths >= vestingMonths) return totalOptions;
  return Math.floor((totalOptions * elapsedMonths) / vestingMonths);
}

@Injectable()
export class EquityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async listShareClasses(): Promise<ShareClassDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.shareClass.findMany({
      where: { companyId, isArchived: false },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      name: r.name,
      code: r.code,
      votingRights: r.votingRights,
      liquidationPreference: r.liquidationPreference,
      pricePerShare: r.pricePerShare,
    }));
  }

  async createShareClass(input: CreateShareClassInput): Promise<ShareClassDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const existing = await this.prisma.shareClass.findUnique({
      where: { companyId_code: { companyId, code: input.code.toUpperCase() } },
    });
    if (existing) {
      throw new ConflictException(`Mã loại cổ phần ${input.code} đã tồn tại.`);
    }
    const created = await this.prisma.shareClass.create({
      data: {
        companyId,
        name: input.name,
        code: input.code.toUpperCase(),
        votingRights: input.votingRights,
        liquidationPreference: input.liquidationPreference,
        pricePerShare: input.pricePerShare,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });
    return {
      id: created.id,
      companyId: created.companyId,
      name: created.name,
      code: created.code,
      votingRights: created.votingRights,
      liquidationPreference: created.liquidationPreference,
      pricePerShare: created.pricePerShare,
    };
  }

  async listShareholders(): Promise<ShareholderDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.shareholder.findMany({
      where: { companyId, isArchived: false },
      orderBy: { name: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      name: r.name,
      email: r.email,
      partnerId: r.partnerId,
      shareholderType: r.shareholderType as ShareholderDto['shareholderType'],
    }));
  }

  async createShareholder(
    input: CreateShareholderInput,
  ): Promise<ShareholderDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const created = await this.prisma.shareholder.create({
      data: {
        companyId,
        name: input.name,
        email: input.email ?? null,
        partnerId: input.partnerId ?? null,
        shareholderType: input.shareholderType,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
    });
    return {
      id: created.id,
      companyId: created.companyId,
      name: created.name,
      email: created.email,
      partnerId: created.partnerId,
      shareholderType:
        created.shareholderType as ShareholderDto['shareholderType'],
    };
  }

  async listTransactions(): Promise<EquityTransactionDto[]> {
    const companyId = this.requireCompanyId();
    const [rows, shareholders] = await Promise.all([
      this.prisma.equityTransaction.findMany({
        where: { companyId, isArchived: false },
        include: { shareClass: true, shareholder: true },
        orderBy: { transactionDate: 'desc' },
      }),
      this.prisma.shareholder.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
    ]);
    const shMap = new Map(shareholders.map((s) => [s.id, s.name]));

    return rows.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      code: r.code,
      transactionType:
        r.transactionType as EquityTransactionDto['transactionType'],
      shareClassId: r.shareClassId,
      shareClassName: r.shareClass.name,
      shareholderId: r.shareholderId,
      shareholderName: r.shareholder.name,
      targetShareholderId: r.targetShareholderId,
      targetShareholderName: r.targetShareholderId
        ? (shMap.get(r.targetShareholderId) ?? null)
        : null,
      shares: r.shares,
      pricePerShare: r.pricePerShare,
      totalAmount: r.totalAmount,
      transactionDate: r.transactionDate.toISOString(),
      roundName: r.roundName,
      note: r.note,
    }));
  }

  async createTransaction(
    input: CreateEquityTransactionInput,
  ): Promise<EquityTransactionDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();

    if (input.transactionType === 'transfer' && !input.targetShareholderId) {
      throw new BadRequestException(
        'Giao dịch chuyển nhượng cần chọn cổ đông nhận cổ phần.',
      );
    }

    const count = await this.prisma.equityTransaction.count({
      where: { companyId },
    });
    const code = `EQ/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;
    const totalAmount = Math.round(input.shares * input.pricePerShare);

    const created = await this.prisma.equityTransaction.create({
      data: {
        companyId,
        code,
        transactionType: input.transactionType,
        shareClassId: input.shareClassId,
        shareholderId: input.shareholderId,
        targetShareholderId: input.targetShareholderId ?? null,
        shares: input.shares,
        pricePerShare: input.pricePerShare,
        totalAmount,
        transactionDate: input.transactionDate
          ? new Date(input.transactionDate)
          : new Date(),
        roundName: input.roundName ?? null,
        note: input.note ?? null,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
      include: { shareClass: true, shareholder: true },
    });

    // Update latest share class price on issuance
    if (input.transactionType === 'issuance' && input.pricePerShare > 0) {
      await this.prisma.shareClass.update({
        where: { id: input.shareClassId },
        data: { pricePerShare: input.pricePerShare },
      });
    }

    return {
      id: created.id,
      companyId: created.companyId,
      code: created.code,
      transactionType:
        created.transactionType as EquityTransactionDto['transactionType'],
      shareClassId: created.shareClassId,
      shareClassName: created.shareClass.name,
      shareholderId: created.shareholderId,
      shareholderName: created.shareholder.name,
      targetShareholderId: created.targetShareholderId,
      shares: created.shares,
      pricePerShare: created.pricePerShare,
      totalAmount: created.totalAmount,
      transactionDate: created.transactionDate.toISOString(),
      roundName: created.roundName,
      note: created.note,
    };
  }

  async listOptionGrants(): Promise<OptionGrantDto[]> {
    const companyId = this.requireCompanyId();
    const rows = await this.prisma.optionGrant.findMany({
      where: { companyId, isArchived: false },
      include: { shareholder: true, shareClass: true },
      orderBy: { grantDate: 'desc' },
    });
    return rows.map((g) => ({
      id: g.id,
      companyId: g.companyId,
      code: g.code,
      shareholderId: g.shareholderId,
      shareholderName: g.shareholder.name,
      shareClassId: g.shareClassId,
      shareClassName: g.shareClass.name,
      totalOptions: g.totalOptions,
      vestedOptions: computeVestedOptions(
        g.totalOptions,
        g.grantDate,
        g.vestingMonths,
        g.cliffMonths,
      ),
      strikePrice: g.strikePrice,
      grantDate: g.grantDate.toISOString(),
      vestingMonths: g.vestingMonths,
      cliffMonths: g.cliffMonths,
      exercisedOptions: g.exercisedOptions,
      state: g.state as OptionGrantDto['state'],
    }));
  }

  async createOptionGrant(
    input: CreateOptionGrantInput,
  ): Promise<OptionGrantDto> {
    const companyId = this.requireCompanyId();
    const userId = this.requestContext.getUserId();
    const count = await this.prisma.optionGrant.count({ where: { companyId } });
    const code = `ESOP/${new Date().getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`;

    const created = await this.prisma.optionGrant.create({
      data: {
        companyId,
        code,
        shareholderId: input.shareholderId,
        shareClassId: input.shareClassId,
        totalOptions: input.totalOptions,
        strikePrice: input.strikePrice,
        grantDate: input.grantDate ? new Date(input.grantDate) : new Date(),
        vestingMonths: input.vestingMonths,
        cliffMonths: input.cliffMonths,
        exercisedOptions: 0,
        state: 'active',
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      },
      include: { shareholder: true, shareClass: true },
    });

    return {
      id: created.id,
      companyId: created.companyId,
      code: created.code,
      shareholderId: created.shareholderId,
      shareholderName: created.shareholder.name,
      shareClassId: created.shareClassId,
      shareClassName: created.shareClass.name,
      totalOptions: created.totalOptions,
      vestedOptions: computeVestedOptions(
        created.totalOptions,
        created.grantDate,
        created.vestingMonths,
        created.cliffMonths,
      ),
      strikePrice: created.strikePrice,
      grantDate: created.grantDate.toISOString(),
      vestingMonths: created.vestingMonths,
      cliffMonths: created.cliffMonths,
      exercisedOptions: created.exercisedOptions,
      state: created.state as OptionGrantDto['state'],
    };
  }

  async getCapTable(): Promise<CapTableDto> {
    const companyId = this.requireCompanyId();
    const [shareholders, shareClasses, transactions, options] =
      await Promise.all([
        this.prisma.shareholder.findMany({
          where: { companyId, isArchived: false },
        }),
        this.prisma.shareClass.findMany({
          where: { companyId, isArchived: false },
        }),
        this.prisma.equityTransaction.findMany({
          where: { companyId, isArchived: false },
          orderBy: { transactionDate: 'asc' },
        }),
        this.prisma.optionGrant.findMany({
          where: { companyId, isArchived: false, state: 'active' },
        }),
      ]);

    const classMap = new Map(shareClasses.map((c) => [c.id, c]));
    const holdings = new Map<
      string,
      { common: number; preferred: number; options: number }
    >();

    for (const sh of shareholders) {
      holdings.set(sh.id, { common: 0, preferred: 0, options: 0 });
    }

    const isPreferred = (classId: string) => {
      const cls = classMap.get(classId);
      return cls
        ? /pref|ưu đãi|series/i.test(`${cls.code} ${cls.name}`)
        : false;
    };

    for (const tx of transactions) {
      const pref = isPreferred(tx.shareClassId);
      const fromH = holdings.get(tx.shareholderId);
      if (tx.transactionType === 'issuance') {
        if (fromH) {
          if (pref) fromH.preferred += tx.shares;
          else fromH.common += tx.shares;
        }
      } else if (tx.transactionType === 'cancellation') {
        if (fromH) {
          if (pref) fromH.preferred = Math.max(0, fromH.preferred - tx.shares);
          else fromH.common = Math.max(0, fromH.common - tx.shares);
        }
      } else if (tx.transactionType === 'transfer') {
        if (fromH) {
          if (pref) fromH.preferred = Math.max(0, fromH.preferred - tx.shares);
          else fromH.common = Math.max(0, fromH.common - tx.shares);
        }
        if (tx.targetShareholderId) {
          const toH = holdings.get(tx.targetShareholderId);
          if (toH) {
            if (pref) toH.preferred += tx.shares;
            else toH.common += tx.shares;
          }
        }
      } else if (tx.transactionType === 'split') {
        if (fromH) {
          if (pref) fromH.preferred += tx.shares;
          else fromH.common += tx.shares;
        }
      }
    }

    for (const opt of options) {
      const h = holdings.get(opt.shareholderId);
      if (h) {
        h.options += Math.max(0, opt.totalOptions - opt.exercisedOptions);
      }
    }

    const latestPrice =
      transactions.length > 0
        ? transactions[transactions.length - 1].pricePerShare
        : shareClasses[0]?.pricePerShare || 10000;

    let totalBasic = 0;
    let totalOptions = 0;
    for (const h of holdings.values()) {
      totalBasic += h.common + h.preferred;
      totalOptions += h.options;
    }
    const totalFullyDiluted = totalBasic + totalOptions;

    const rows: CapTableRowDto[] = shareholders
      .map((sh) => {
        const h = holdings.get(sh.id) || {
          common: 0,
          preferred: 0,
          options: 0,
        };
        const totalShares = h.common + h.preferred;
        const fullyDilutedShares = totalShares + h.options;
        return {
          shareholderId: sh.id,
          shareholderName: sh.name,
          shareholderType: sh.shareholderType,
          commonShares: h.common,
          preferredShares: h.preferred,
          totalShares,
          optionPoolShares: h.options,
          fullyDilutedShares,
          basicOwnershipPct:
            totalBasic > 0
              ? Math.round((totalShares / totalBasic) * 10000) / 100
              : 0,
          fullyDilutedPct:
            totalFullyDiluted > 0
              ? Math.round((fullyDilutedShares / totalFullyDiluted) * 10000) /
                100
              : 0,
          estimatedValue: Math.round(fullyDilutedShares * latestPrice),
        };
      })
      .filter((r) => r.fullyDilutedShares > 0)
      .sort((a, b) => b.fullyDilutedShares - a.fullyDilutedShares);

    return {
      totalBasicShares: totalBasic,
      totalOptionShares: totalOptions,
      totalFullyDilutedShares: totalFullyDiluted,
      latestPricePerShare: latestPrice,
      impliedValuation: Math.round(totalFullyDiluted * latestPrice),
      rows,
    };
  }

  private requireCompanyId(): string {
    const companyId = this.requestContext.getCompanyId();
    if (!companyId) throw new BadRequestException('Company context required');
    return companyId;
  }
}
