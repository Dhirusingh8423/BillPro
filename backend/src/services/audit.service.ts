import { AuditLog } from '../models/AuditLog.js';

export interface AuditInput {
  userId?: string | null;
  businessId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export async function recordAuditLog(input: AuditInput): Promise<void> {
  await AuditLog.create({
    userId: input.userId ?? null,
    businessId: input.businessId ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    metadata: input.metadata,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });
}
