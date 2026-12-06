import { AuditLog } from '../models/AuditLog.js';
export async function recordAuditLog(input) {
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
