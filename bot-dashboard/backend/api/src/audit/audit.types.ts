export const AUDIT_ACTIONS = [
  'USER_LOGIN',
  'USER_LOGOUT',
  'BOT_CREATE',
  'BOT_UPDATE',
  'BOT_DELETE',
  'BOT_CONFIG_UPDATE',
  'ADMIN_ROLE_CHANGE',
  'ADMIN_VIEW_USERS',
  'ADMIN_VIEW_BOTS'
] as const

export type AuditAction = (typeof AUDIT_ACTIONS)[number]
