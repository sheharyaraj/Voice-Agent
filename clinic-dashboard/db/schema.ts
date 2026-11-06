import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const bookings = sqliteTable('bookings', {
  id: text('id').primaryKey(), requestId: text('request_id').notNull().unique(),
  patient: text('patient').notNull(), phone: text('phone').notNull(), email: text('email'),
  visitType: text('visit_type').notNull(), start: text('start').notNull(), end: text('end').notNull(),
  status: text('status').notNull().default('confirmed'), conversationId: text('conversation_id'),
  createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
  calendarEventId: text('calendar_event_id'), syncStatus: text('sync_status').notNull().default('local'), syncError: text('sync_error'),
});
export const bookingOperations = sqliteTable('booking_operations', {
 bookingId:text('booking_id').primaryKey(),kind:text('kind').notNull(),targetStart:text('target_start'),targetEnd:text('target_end'),
 leaseUntil:text('lease_until'),leaseToken:text('lease_token'),createdAt:text('created_at').notNull(),
});
export const slots = sqliteTable('slots', {
  id: text('id').primaryKey(), bookingId: text('booking_id').notNull(),
});
export const callbacks = sqliteTable('callbacks', {
  id: text('id').primaryKey(), requestId: text('request_id').notNull().unique(),
  patient: text('patient').notNull(), phone: text('phone').notNull(), question: text('question').notNull(),
  preferredTime: text('preferred_time').notNull(), status: text('status').notNull().default('New'),
  owner: text('owner').notNull().default('Unassigned'), notes: text('notes').notNull().default(''),
  conversationId: text('conversation_id'), createdAt: text('created_at').notNull(), updatedAt: text('updated_at').notNull(),
});
export const jobs = sqliteTable('jobs', {
  id: text('id').primaryKey(), kind: text('kind').notNull(), recordId: text('record_id').notNull(),
  status: text('status').notNull().default('pending'), attempts: integer('attempts').notNull().default(0),
  nextAttempt: text('next_attempt').notNull(), lastError: text('last_error'), updatedAt: text('updated_at').notNull(),
});
export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(), bookingId: text('booking_id').notNull(),
  expiresAt: text('expires_at').notNull(), attempts: integer('attempts').notNull().default(0),
  verified: integer('verified').notNull().default(0),
});
export const callRecords = sqliteTable('call_records', {
  id: text('id').primaryKey(), payload: text('payload').notNull(), updatedAt: text('updated_at').notNull(),
});
export const toolEvents = sqliteTable('tool_events', {
  id: text('id').primaryKey(), action: text('action').notNull(), conversationId: text('conversation_id'),
  success: integer('success').notNull(), durationMs: integer('duration_ms').notNull(), createdAt: text('created_at').notNull(),
});
export const sheetRows = sqliteTable('sheet_rows', {
  row: integer('row').primaryKey({ autoIncrement: true }), recordId: text('record_id').notNull().unique(),
});
export const secrets = sqliteTable('app_secrets', {
  key: text('key').primaryKey(), ciphertext: text('ciphertext').notNull(), iv: text('iv').notNull(), updatedAt: text('updated_at').notNull(),
});
export const integrationChecks = sqliteTable('integration_checks', {
 id:text('id').primaryKey(),status:text('status').notNull(),detail:text('detail').notNull(),checkedAt:text('checked_at').notNull(),
});
