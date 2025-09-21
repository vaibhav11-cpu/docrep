import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, integer, timestamp, boolean, jsonb, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const patientStatusEnum = pgEnum('patient_status', ['waiting', 'consulting', 'completed', 'emergency']);
export const doctorStatusEnum = pgEnum('doctor_status', ['available', 'busy', 'on_break', 'offline']);
export const genderEnum = pgEnum('gender', ['male', 'female', 'other']);

export const doctors = pgTable("doctors", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  specialization: text("specialization").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  status: doctorStatusEnum("status").default('available'),
  createdAt: timestamp("created_at").defaultNow(),
});

export const patients = pgTable("patients", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  age: integer("age").notNull(),
  gender: genderEnum("gender").notNull(),
  symptoms: text("symptoms"),
  isEmergency: boolean("is_emergency").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const queueEntries = pgTable("queue_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  patientId: varchar("patient_id").notNull().references(() => patients.id),
  doctorId: varchar("doctor_id").references(() => doctors.id),
  position: integer("position").notNull(),
  status: patientStatusEnum("status").default('waiting'),
  estimatedWaitTime: integer("estimated_wait_time"), // in minutes
  actualWaitTime: integer("actual_wait_time"), // in minutes
  consultationStartTime: timestamp("consultation_start_time"),
  consultationEndTime: timestamp("consultation_end_time"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const consultations = pgTable("consultations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  patientId: varchar("patient_id").notNull().references(() => patients.id),
  doctorId: varchar("doctor_id").notNull().references(() => doctors.id),
  queueEntryId: varchar("queue_entry_id").notNull().references(() => queueEntries.id),
  diagnosis: text("diagnosis"),
  prescription: text("prescription"),
  notes: text("notes"),
  duration: integer("duration"), // in minutes
  createdAt: timestamp("created_at").defaultNow(),
});

export const smsLogs = pgTable("sms_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  patientId: varchar("patient_id").notNull().references(() => patients.id),
  phone: text("phone").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull(), // sent, delivered, failed
  twilioMessageId: text("twilio_message_id"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const hospitalStats = pgTable("hospital_stats", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  date: timestamp("date").defaultNow(),
  totalPatients: integer("total_patients").default(0),
  totalConsultations: integer("total_consultations").default(0),
  avgWaitTime: integer("avg_wait_time").default(0),
  avgConsultationTime: integer("avg_consultation_time").default(0),
  emergencyCases: integer("emergency_cases").default(0),
  noShowRate: integer("no_show_rate").default(0), // percentage
});

// Relations
export const doctorsRelations = relations(doctors, ({ many }) => ({
  queueEntries: many(queueEntries),
  consultations: many(consultations),
}));

export const patientsRelations = relations(patients, ({ many }) => ({
  queueEntries: many(queueEntries),
  consultations: many(consultations),
  smsLogs: many(smsLogs),
}));

export const queueEntriesRelations = relations(queueEntries, ({ one }) => ({
  patient: one(patients, {
    fields: [queueEntries.patientId],
    references: [patients.id],
  }),
  doctor: one(doctors, {
    fields: [queueEntries.doctorId],
    references: [doctors.id],
  }),
  consultation: one(consultations, {
    fields: [queueEntries.id],
    references: [consultations.queueEntryId],
  }),
}));

export const consultationsRelations = relations(consultations, ({ one }) => ({
  patient: one(patients, {
    fields: [consultations.patientId],
    references: [patients.id],
  }),
  doctor: one(doctors, {
    fields: [consultations.doctorId],
    references: [doctors.id],
  }),
  queueEntry: one(queueEntries, {
    fields: [consultations.queueEntryId],
    references: [queueEntries.id],
  }),
}));

export const smsLogsRelations = relations(smsLogs, ({ one }) => ({
  patient: one(patients, {
    fields: [smsLogs.patientId],
    references: [patients.id],
  }),
}));

// Insert schemas
export const insertDoctorSchema = createInsertSchema(doctors).omit({
  id: true,
  createdAt: true,
});

export const insertPatientSchema = createInsertSchema(patients).omit({
  id: true,
  createdAt: true,
});

export const insertQueueEntrySchema = createInsertSchema(queueEntries).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertConsultationSchema = createInsertSchema(consultations).omit({
  id: true,
  createdAt: true,
});

export const insertSmsLogSchema = createInsertSchema(smsLogs).omit({
  id: true,
  createdAt: true,
});

// Types
export type Doctor = typeof doctors.$inferSelect;
export type Patient = typeof patients.$inferSelect;
export type QueueEntry = typeof queueEntries.$inferSelect;
export type Consultation = typeof consultations.$inferSelect;
export type SmsLog = typeof smsLogs.$inferSelect;
export type HospitalStats = typeof hospitalStats.$inferSelect;

export type InsertDoctor = z.infer<typeof insertDoctorSchema>;
export type InsertPatient = z.infer<typeof insertPatientSchema>;
export type InsertQueueEntry = z.infer<typeof insertQueueEntrySchema>;
export type InsertConsultation = z.infer<typeof insertConsultationSchema>;
export type InsertSmsLog = z.infer<typeof insertSmsLogSchema>;

// Additional types for API responses
export type QueueEntryWithPatient = QueueEntry & {
  patient: Patient;
  doctor?: Doctor;
};

export type DoctorWithQueue = Doctor & {
  queueEntries: QueueEntryWithPatient[];
};

export type ConsultationWithDetails = Consultation & {
  patient: Patient;
  doctor: Doctor;
};
