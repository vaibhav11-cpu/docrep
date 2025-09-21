import { storage } from "../storage";
import type { Patient, QueueEntryWithPatient } from "@shared/schema";

// Note: Using environment variables for Twilio integration
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || process.env.TWILIO_SID || "";
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || process.env.TWILIO_TOKEN || "";
const TWILIO_PHONE_NUMBER = process.env.TWILIO_PHONE_NUMBER || process.env.TWILIO_FROM || "";

interface TwilioResponse {
  sid: string;
  status: string;
  error_code?: string;
  error_message?: string;
}

export class SMSService {
  private twilioClient: any;

  constructor() {
    // Initialize Twilio client if credentials are available
    if (TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN) {
      try {
        // Import Twilio dynamically to avoid errors if not installed
        const twilio = require('twilio');
        this.twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
      } catch (error) {
        console.warn('Twilio not configured or package not installed:', error);
      }
    }
  }

  async sendQueuePositionUpdate(patient: Patient, position: number, estimatedWaitTime: number): Promise<boolean> {
    const message = `Hi ${patient.name}, your queue position is now #${position}. Estimated wait time: ${estimatedWaitTime} minutes. We'll notify you when it's your turn. - MediQueue`;
    
    return await this.sendSMS(patient.phone, message, patient.id);
  }

  async sendConsultationReady(patient: Patient, doctorName: string, roomNumber?: string): Promise<boolean> {
    const roomInfo = roomNumber ? ` in room ${roomNumber}` : '';
    const message = `Hi ${patient.name}, Dr. ${doctorName} is ready for your consultation${roomInfo}. Please proceed immediately. - MediQueue`;
    
    return await this.sendSMS(patient.phone, message, patient.id);
  }

  async sendEmergencyAlert(patient: Patient, newPosition: number, delayMinutes: number): Promise<boolean> {
    const message = `Hi ${patient.name}, an emergency case has been prioritized. Your new position is #${newPosition}, with an additional ${delayMinutes} minute delay. Thank you for your understanding. - MediQueue`;
    
    return await this.sendSMS(patient.phone, message, patient.id);
  }

  async sendAppointmentReminder(patient: Patient, appointmentTime: Date): Promise<boolean> {
    const timeStr = appointmentTime.toLocaleTimeString('en-IN', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true 
    });
    const message = `Hi ${patient.name}, reminder: Your appointment is scheduled for ${timeStr} today. Please arrive 15 minutes early. - MediQueue`;
    
    return await this.sendSMS(patient.phone, message, patient.id);
  }

  async sendDelayNotification(patient: Patient, additionalWaitTime: number, reason: string): Promise<boolean> {
    const message = `Hi ${patient.name}, there's a ${additionalWaitTime} minute delay due to ${reason}. We apologize for the inconvenience. Updated wait time will be sent shortly. - MediQueue`;
    
    return await this.sendSMS(patient.phone, message, patient.id);
  }

  async sendWelcomeMessage(patient: Patient, queuePosition: number, estimatedWaitTime: number): Promise<boolean> {
    const message = `Welcome to MediQueue, ${patient.name}! You've been registered successfully. Queue position: #${queuePosition}, Estimated wait: ${estimatedWaitTime} minutes. You'll receive updates via SMS.`;
    
    return await this.sendSMS(patient.phone, message, patient.id);
  }

  private async sendSMS(phone: string, message: string, patientId: string): Promise<boolean> {
    try {
      let status = 'sent';
      let twilioMessageId = '';
      let errorMessage = '';

      if (this.twilioClient && TWILIO_PHONE_NUMBER) {
        // Send actual SMS via Twilio
        try {
          const twilioResponse = await this.twilioClient.messages.create({
            body: message,
            from: TWILIO_PHONE_NUMBER,
            to: this.formatPhoneNumber(phone),
          });

          status = twilioResponse.status;
          twilioMessageId = twilioResponse.sid;
        } catch (twilioError: any) {
          console.error('Twilio SMS error:', twilioError);
          status = 'failed';
          errorMessage = twilioError.message;
        }
      } else {
        // Log SMS for testing/development
        console.log(`SMS to ${phone}: ${message}`);
        status = 'sent'; // Mark as sent for development
      }

      // Log SMS in database
      await storage.createSmsLog({
        patientId,
        phone,
        message,
        status,
        twilioMessageId: twilioMessageId || undefined,
      });

      return status === 'sent' || status === 'queued';
    } catch (error) {
      console.error('Error sending SMS:', error);
      
      // Log failed SMS attempt
      await storage.createSmsLog({
        patientId,
        phone,
        message,
        status: 'failed',
      });

      return false;
    }
  }

  private formatPhoneNumber(phone: string): string {
    // Remove all non-digit characters
    const cleanPhone = phone.replace(/\D/g, '');
    
    // Add India country code if not present
    if (cleanPhone.length === 10) {
      return `+91${cleanPhone}`;
    }
    
    if (cleanPhone.length === 12 && cleanPhone.startsWith('91')) {
      return `+${cleanPhone}`;
    }
    
    if (cleanPhone.length === 13 && cleanPhone.startsWith('91')) {
      return `+${cleanPhone}`;
    }
    
    return phone; // Return as-is if format is unclear
  }

  async notifyQueueUpdate(affectedPatients: QueueEntryWithPatient[]): Promise<void> {
    const promises = affectedPatients.map(async (entry) => {
      if (entry.estimatedWaitTime) {
        await this.sendQueuePositionUpdate(
          entry.patient, 
          entry.position, 
          entry.estimatedWaitTime
        );
      }
    });

    await Promise.all(promises);
  }

  async getDeliveryStats(): Promise<{
    sent: number;
    delivered: number;
    failed: number;
    deliveryRate: number;
  }> {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const logs = await storage.getRecentSmsLogs(1000); // Get recent logs
      const todayLogs = logs.filter(log => log.createdAt && log.createdAt >= today);
      
      const sent = todayLogs.filter(log => log.status === 'sent' || log.status === 'queued').length;
      const delivered = todayLogs.filter(log => log.status === 'delivered').length;
      const failed = todayLogs.filter(log => log.status === 'failed').length;
      
      const deliveryRate = sent > 0 ? Math.round((delivered / sent) * 100) : 0;
      
      return { sent, delivered, failed, deliveryRate };
    } catch (error) {
      console.error('Error getting delivery stats:', error);
      return { sent: 0, delivered: 0, failed: 0, deliveryRate: 0 };
    }
  }
}

export const smsService = new SMSService();
