import { Injectable, NotFoundException } from '@nestjs/common';
import { RequestContextService } from '../context/request-context.service';
import { PrismaService } from '../prisma/prisma.service';

interface LockedSequenceRow {
  id: string;
  prefix: string;
  padding: number;
  nextNumber: number;
  step: number;
}

@Injectable()
export class SequenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requestContext: RequestContextService,
  ) {}

  async nextCode(code: string, companyId?: string): Promise<string> {
    const targetCompanyId = companyId ?? this.requestContext.getCompanyId();
    if (!targetCompanyId) {
      throw new NotFoundException('Company context is required for sequence');
    }

    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<LockedSequenceRow[]>`
        SELECT id, prefix, padding, "nextNumber", step
        FROM ir_sequences
        WHERE "companyId" = ${targetCompanyId}::uuid AND code = ${code}
        FOR UPDATE
      `;

      const seq = rows[0];
      if (!seq) {
        throw new NotFoundException(
          `Sequence "${code}" not found for company ${targetCompanyId}`,
        );
      }

      const currentNumber = seq.nextNumber;
      await tx.irSequence.update({
        where: { id: seq.id },
        data: { nextNumber: currentNumber + seq.step },
      });

      return this.formatSequence(seq.prefix, currentNumber, seq.padding);
    });
  }

  private formatSequence(
    pattern: string,
    seqNum: number,
    defaultPadding: number,
  ): string {
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const day = String(now.getUTCDate()).padStart(2, '0');

    let result = pattern
      .replace(/\{year\}/g, year)
      .replace(/\{month\}/g, month)
      .replace(/\{day\}/g, day);

    if (/\{seq(?::0(\d+)d)?\}/.test(result)) {
      result = result.replace(/\{seq(?::0(\d+)d)?\}/g, (_, padStr) => {
        const pad = padStr ? Number(padStr) : defaultPadding;
        return String(seqNum).padStart(pad, '0');
      });
    } else {
      result = `${result}${String(seqNum).padStart(defaultPadding, '0')}`;
    }

    return result;
  }
}
