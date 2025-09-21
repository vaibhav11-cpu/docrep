import { 
  doctors, 
  patients, 
  queueEntries, 
  consultations, 
  smsLogs, 
  hospitalStats,
  type Doctor, 
  type Patient, 
  type QueueEntry, 
  type Consultation,
  type SmsLog,
  type HospitalStats,
  type InsertDoctor, 
  type InsertPatient, 
  type InsertQueueEntry,
  type InsertConsultation,
  type InsertSmsLog,
  type QueueEntryWithPatient,
  type DoctorWithQueue,
  type ConsultationWithDetails
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, asc, sql, and, gte, lte } from "drizzle-orm";

export interface IStorage {
  // Doctor operations
  getDoctor(id: string): Promise<Doctor | undefined>;
  getAllDoctors(): Promise<Doctor[]>;
  createDoctor(doctor: InsertDoctor): Promise<Doctor>;
  updateDoctorStatus(id: string, status: 'available' | 'busy' | 'on_break' | 'offline'): Promise<Doctor>;
  getDoctorsWithQueue(): Promise<DoctorWithQueue[]>;

  // Patient operations
  getPatient(id: string): Promise<Patient | undefined>;
  createPatient(patient: InsertPatient): Promise<Patient>;
  getPatientByPhone(phone: string): Promise<Patient | undefined>;

  // Queue operations
  getQueueEntry(id: string): Promise<QueueEntry | undefined>;
  createQueueEntry(entry: InsertQueueEntry): Promise<QueueEntry>;
  getQueue(): Promise<QueueEntryWithPatient[]>;
  getQueueByDoctor(doctorId: string): Promise<QueueEntryWithPatient[]>;
  updateQueueEntryStatus(id: string, status: 'waiting' | 'consulting' | 'completed' | 'emergency'): Promise<QueueEntry>;
  updateQueuePosition(id: string, position: number): Promise<QueueEntry>;
  reorderQueue(): Promise<void>;
  getNextPatientForDoctor(doctorId: string): Promise<QueueEntryWithPatient | undefined>;

  // Consultation operations
  createConsultation(consultation: InsertConsultation): Promise<Consultation>;
  getConsultationsByDoctor(doctorId: string): Promise<ConsultationWithDetails[]>;
  updateConsultation(id: string, updates: Partial<InsertConsultation>): Promise<Consultation>;

  // SMS operations
  createSmsLog(sms: InsertSmsLog): Promise<SmsLog>;
  getSmsLogsByPatient(patientId: string): Promise<SmsLog[]>;
  getRecentSmsLogs(limit?: number): Promise<SmsLog[]>;

  // Analytics
  getTodayStats(): Promise<HospitalStats>;
  getHistoricalStats(startDate: Date, endDate: Date): Promise<HospitalStats[]>;
  updateDailyStats(): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // Doctor operations
  async getDoctor(id: string): Promise<Doctor | undefined> {
    const [doctor] = await db.select().from(doctors).where(eq(doctors.id, id));
    return doctor || undefined;
  }

  async getAllDoctors(): Promise<Doctor[]> {
    return await db.select().from(doctors).orderBy(asc(doctors.name));
  }

  async createDoctor(insertDoctor: InsertDoctor): Promise<Doctor> {
    const [doctor] = await db.insert(doctors).values(insertDoctor).returning();
    return doctor;
  }

  async updateDoctorStatus(id: string, status: 'available' | 'busy' | 'on_break' | 'offline'): Promise<Doctor> {
    const [doctor] = await db
      .update(doctors)
      .set({ status })
      .where(eq(doctors.id, id))
      .returning();
    return doctor;
  }

  async getDoctorsWithQueue(): Promise<DoctorWithQueue[]> {
    const doctorsWithQueue = await db.query.doctors.findMany({
      with: {
        queueEntries: {
          with: {
            patient: true,
          },
          where: eq(queueEntries.status, 'waiting'),
          orderBy: asc(queueEntries.position),
        },
      },
    });
    return doctorsWithQueue;
  }

  // Patient operations
  async getPatient(id: string): Promise<Patient | undefined> {
    const [patient] = await db.select().from(patients).where(eq(patients.id, id));
    return patient || undefined;
  }

  async createPatient(insertPatient: InsertPatient): Promise<Patient> {
    const [patient] = await db.insert(patients).values(insertPatient).returning();
    return patient;
  }

  async getPatientByPhone(phone: string): Promise<Patient | undefined> {
    const [patient] = await db.select().from(patients).where(eq(patients.phone, phone));
    return patient || undefined;
  }

  // Queue operations
  async getQueueEntry(id: string): Promise<QueueEntry | undefined> {
    const [entry] = await db.select().from(queueEntries).where(eq(queueEntries.id, id));
    return entry || undefined;
  }

  async createQueueEntry(insertEntry: InsertQueueEntry): Promise<QueueEntry> {
    const [entry] = await db.insert(queueEntries).values(insertEntry).returning();
    return entry;
  }

  async getQueue(): Promise<QueueEntryWithPatient[]> {
    const queue = await db.query.queueEntries.findMany({
      with: {
        patient: true,
        doctor: true,
      },
      where: and(
        eq(queueEntries.status, 'waiting'),
      ),
      orderBy: asc(queueEntries.position),
    }) as QueueEntryWithPatient[];
    return queue;
  }

  async getQueueByDoctor(doctorId: string): Promise<QueueEntryWithPatient[]> {
    const queue = await db.query.queueEntries.findMany({
      with: {
        patient: true,
        doctor: true,
      },
      where: and(
        eq(queueEntries.doctorId, doctorId),
        eq(queueEntries.status, 'waiting')
      ),
      orderBy: asc(queueEntries.position),
    }) as QueueEntryWithPatient[];
    return queue;
  }

  async updateQueueEntryStatus(id: string, status: 'waiting' | 'consulting' | 'completed' | 'emergency'): Promise<QueueEntry> {
    const [entry] = await db
      .update(queueEntries)
      .set({ 
        status,
        updatedAt: new Date(),
        ...(status === 'consulting' ? { consultationStartTime: new Date() } : {}),
        ...(status === 'completed' ? { consultationEndTime: new Date() } : {})
      })
      .where(eq(queueEntries.id, id))
      .returning();
    return entry;
  }

  async updateQueuePosition(id: string, position: number): Promise<QueueEntry> {
    const [entry] = await db
      .update(queueEntries)
      .set({ position, updatedAt: new Date() })
      .where(eq(queueEntries.id, id))
      .returning();
    return entry;
  }

  async reorderQueue(): Promise<void> {
    // Get all waiting entries ordered by emergency status first, then by position
    const entries = await db
      .select()
      .from(queueEntries)
      .where(eq(queueEntries.status, 'waiting'))
      .orderBy(desc(sql`case when ${queueEntries.status} = 'emergency' then 1 else 0 end`), asc(queueEntries.position));

    // Update positions
    for (let i = 0; i < entries.length; i++) {
      await db
        .update(queueEntries)
        .set({ position: i + 1, updatedAt: new Date() })
        .where(eq(queueEntries.id, entries[i].id));
    }
  }

  async getNextPatientForDoctor(doctorId: string): Promise<QueueEntryWithPatient | undefined> {
    const entries = await db.query.queueEntries.findMany({
      with: {
        patient: true,
        doctor: true,
      },
      where: and(
        eq(queueEntries.doctorId, doctorId),
        eq(queueEntries.status, 'waiting')
      ),
      orderBy: asc(queueEntries.position),
      limit: 1,
    }) as QueueEntryWithPatient[];
    const entry = entries[0];
    return entry;
  }

  // Consultation operations
  async createConsultation(insertConsultation: InsertConsultation): Promise<Consultation> {
    const [consultation] = await db.insert(consultations).values(insertConsultation).returning();
    return consultation;
  }

  async getConsultationsByDoctor(doctorId: string): Promise<ConsultationWithDetails[]> {
    const consultationsData = await db.query.consultations.findMany({
      with: {
        patient: true,
        doctor: true,
      },
      where: eq(consultations.doctorId, doctorId),
      orderBy: desc(consultations.createdAt),
    });
    return consultationsData;
  }

  async updateConsultation(id: string, updates: Partial<InsertConsultation>): Promise<Consultation> {
    const [consultation] = await db
      .update(consultations)
      .set(updates)
      .where(eq(consultations.id, id))
      .returning();
    return consultation;
  }

  // SMS operations
  async createSmsLog(insertSms: InsertSmsLog): Promise<SmsLog> {
    const [sms] = await db.insert(smsLogs).values(insertSms).returning();
    return sms;
  }

  async getSmsLogsByPatient(patientId: string): Promise<SmsLog[]> {
    return await db
      .select()
      .from(smsLogs)
      .where(eq(smsLogs.patientId, patientId))
      .orderBy(desc(smsLogs.createdAt));
  }

  async getRecentSmsLogs(limit: number = 10): Promise<SmsLog[]> {
    return await db
      .select()
      .from(smsLogs)
      .orderBy(desc(smsLogs.createdAt))
      .limit(limit);
  }

  // Analytics
  async getTodayStats(): Promise<HospitalStats> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const [stats] = await db
      .select()
      .from(hospitalStats)
      .where(gte(hospitalStats.date, today))
      .orderBy(desc(hospitalStats.date))
      .limit(1);

    if (stats) {
      return stats;
    }

    // Create today's stats if not exists
    const todayData = await this.calculateTodayStats();
    const [newStats] = await db.insert(hospitalStats).values(todayData).returning();
    return newStats;
  }

  async getHistoricalStats(startDate: Date, endDate: Date): Promise<HospitalStats[]> {
    return await db
      .select()
      .from(hospitalStats)
      .where(and(
        gte(hospitalStats.date, startDate),
        lte(hospitalStats.date, endDate)
      ))
      .orderBy(asc(hospitalStats.date));
  }

  async updateDailyStats(): Promise<void> {
    const todayData = await this.calculateTodayStats();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    await db
      .insert(hospitalStats)
      .values(todayData)
      .onConflictDoNothing();
  }

  private async calculateTodayStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [patientCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(patients)
      .where(gte(patients.createdAt, today));

    const [consultationCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(consultations)
      .where(gte(consultations.createdAt, today));

    const [emergencyCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(patients)
      .where(and(
        gte(patients.createdAt, today),
        eq(patients.isEmergency, true)
      ));

    const [avgWaitResult] = await db
      .select({ avg: sql<number>`avg(${queueEntries.actualWaitTime})` })
      .from(queueEntries)
      .where(and(
        gte(queueEntries.createdAt, today),
        eq(queueEntries.status, 'completed')
      ));

    const [avgConsultationResult] = await db
      .select({ avg: sql<number>`avg(${consultations.duration})` })
      .from(consultations)
      .where(gte(consultations.createdAt, today));

    return {
      date: today,
      totalPatients: patientCount.count || 0,
      totalConsultations: consultationCount.count || 0,
      emergencyCases: emergencyCount.count || 0,
      avgWaitTime: Math.round(avgWaitResult.avg || 0),
      avgConsultationTime: Math.round(avgConsultationResult.avg || 0),
      noShowRate: 0, // TODO: Calculate based on no-shows
    };
  }
}

export const storage = new DatabaseStorage();
