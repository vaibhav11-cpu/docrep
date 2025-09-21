import { storage } from "../storage";
import { smsService } from "./smsService";
import { aiPredictionService } from "./aiPrediction";
import type { Patient, QueueEntryWithPatient } from "@shared/schema";

export class QueueService {
  async addPatientToQueue(patient: Patient, preferredDoctorId?: string): Promise<QueueEntryWithPatient> {
    try {
      // Determine optimal doctor assignment
      let doctorId: string | undefined = preferredDoctorId;
      if (!doctorId || preferredDoctorId === 'auto') {
        doctorId = await aiPredictionService.predictOptimalDoctorAssignment(patient.id) || undefined;
      }

      // Get current queue length for position assignment
      const currentQueue = doctorId 
        ? await storage.getQueueByDoctor(doctorId)
        : await storage.getQueue();
      
      const position = currentQueue.length + 1;
      
      // Predict wait time
      const estimatedWaitTime = await aiPredictionService.predictWaitTime(doctorId || undefined, position);

      // Create queue entry
      const queueEntry = await storage.createQueueEntry({
        patientId: patient.id,
        doctorId: doctorId || undefined,
        position,
        status: patient.isEmergency ? 'emergency' : 'waiting',
        estimatedWaitTime,
      });

      // If emergency, reorder queue immediately
      if (patient.isEmergency) {
        await this.handleEmergencyCase(queueEntry.id);
      }

      // Get the complete queue entry with patient details
      const completeEntry = await storage.getQueueEntry(queueEntry.id);
      const queueEntryWithPatient: QueueEntryWithPatient = {
        ...queueEntry,
        patient,
        doctor: doctorId ? await storage.getDoctor(doctorId) : undefined,
      };

      // Send welcome SMS
      await smsService.sendWelcomeMessage(patient, position, estimatedWaitTime);

      return queueEntryWithPatient;
    } catch (error) {
      console.error('Error adding patient to queue:', error);
      throw new Error('Failed to add patient to queue');
    }
  }

  async handleEmergencyCase(queueEntryId: string): Promise<void> {
    try {
      const emergencyEntry = await storage.getQueueEntry(queueEntryId);
      if (!emergencyEntry) {
        throw new Error('Queue entry not found');
      }

      // Mark as emergency and move to front
      await storage.updateQueueEntryStatus(queueEntryId, 'emergency');
      await storage.updateQueuePosition(queueEntryId, 1);

      // Reorder entire queue
      await storage.reorderQueue();

      // Get all affected patients (those who were moved back)
      const affectedQueue = emergencyEntry.doctorId 
        ? await storage.getQueueByDoctor(emergencyEntry.doctorId)
        : await storage.getQueue();

      // Update wait times for affected patients
      const updatedEntries: QueueEntryWithPatient[] = [];
      for (const entry of affectedQueue) {
        if (entry.id !== queueEntryId) {
          const newWaitTime = await aiPredictionService.predictWaitTime(
            entry.doctorId || undefined, 
            entry.position
          );
          
          await storage.updateQueuePosition(entry.id, entry.position);
          
          // Add delay notification
          const delayMinutes = Math.max(0, newWaitTime - (entry.estimatedWaitTime || 0));
          if (delayMinutes > 5) {
            await smsService.sendEmergencyAlert(entry.patient, entry.position, delayMinutes);
          }
          
          updatedEntries.push({
            ...entry,
            estimatedWaitTime: newWaitTime,
          });
        }
      }

      // Send position updates to affected patients
      await smsService.notifyQueueUpdate(updatedEntries);

    } catch (error) {
      console.error('Error handling emergency case:', error);
      throw new Error('Failed to handle emergency case');
    }
  }

  async callNextPatient(doctorId: string): Promise<QueueEntryWithPatient | null> {
    try {
      const nextPatient = await storage.getNextPatientForDoctor(doctorId);
      if (!nextPatient) {
        return null;
      }

      // Update status to consulting
      await storage.updateQueueEntryStatus(nextPatient.id, 'consulting');
      
      // Update doctor status to busy
      await storage.updateDoctorStatus(doctorId, 'busy');

      // Send consultation ready SMS
      const doctor = await storage.getDoctor(doctorId);
      if (doctor) {
        await smsService.sendConsultationReady(nextPatient.patient, doctor.name);
      }

      return nextPatient;
    } catch (error) {
      console.error('Error calling next patient:', error);
      throw new Error('Failed to call next patient');
    }
  }

  async completeConsultation(queueEntryId: string, consultationData?: {
    diagnosis?: string;
    prescription?: string;
    notes?: string;
    duration?: number;
  }): Promise<void> {
    try {
      const queueEntry = await storage.getQueueEntry(queueEntryId);
      if (!queueEntry) {
        throw new Error('Queue entry not found');
      }

      // Mark as completed
      await storage.updateQueueEntryStatus(queueEntryId, 'completed');

      // Calculate actual wait time
      const actualWaitTime = queueEntry.consultationStartTime 
        ? Math.round((Date.now() - queueEntry.consultationStartTime.getTime()) / 60000)
        : undefined;

      // Create consultation record if data provided
      if (consultationData && queueEntry.doctorId) {
        await storage.createConsultation({
          patientId: queueEntry.patientId,
          doctorId: queueEntry.doctorId,
          queueEntryId,
          ...consultationData,
        });
      }

      // Update doctor status to available
      if (queueEntry.doctorId) {
        await storage.updateDoctorStatus(queueEntry.doctorId, 'available');
        
        // Update remaining queue positions and wait times
        await this.updateQueueAfterCompletion(queueEntry.doctorId);
      }

    } catch (error) {
      console.error('Error completing consultation:', error);
      throw new Error('Failed to complete consultation');
    }
  }

  private async updateQueueAfterCompletion(doctorId: string): Promise<void> {
    try {
      const remainingQueue = await storage.getQueueByDoctor(doctorId);
      
      // Update positions and wait times for remaining patients
      for (let i = 0; i < remainingQueue.length; i++) {
        const entry = remainingQueue[i];
        const newPosition = i + 1;
        const newWaitTime = await aiPredictionService.predictWaitTime(doctorId, newPosition);
        
        await storage.updateQueuePosition(entry.id, newPosition);
        
        // Send updated position if significantly changed
        if (Math.abs(newWaitTime - (entry.estimatedWaitTime || 0)) > 5) {
          await smsService.sendQueuePositionUpdate(entry.patient, newPosition, newWaitTime);
        }
      }
    } catch (error) {
      console.error('Error updating queue after completion:', error);
    }
  }

  async getCurrentQueueStatus(): Promise<{
    totalPatients: number;
    emergencyCases: number;
    avgWaitTime: number;
    activeDoctors: number;
    queueByDoctor: { [doctorId: string]: QueueEntryWithPatient[] };
  }> {
    try {
      const allDoctors = await storage.getDoctorsWithQueue();
      const allQueue = await storage.getQueue();
      
      const activeDoctors = allDoctors.filter(d => 
        d.status === 'available' || d.status === 'busy'
      ).length;
      
      const emergencyCases = allQueue.filter(entry => 
        entry.patient.isEmergency
      ).length;
      
      const avgWaitTime = allQueue.length > 0
        ? Math.round(allQueue.reduce((sum, entry) => 
            sum + (entry.estimatedWaitTime || 0), 0) / allQueue.length)
        : 0;

      const queueByDoctor: { [doctorId: string]: QueueEntryWithPatient[] } = {};
      allDoctors.forEach(doctor => {
        queueByDoctor[doctor.id] = doctor.queueEntries;
      });

      return {
        totalPatients: allQueue.length,
        emergencyCases,
        avgWaitTime,
        activeDoctors,
        queueByDoctor,
      };
    } catch (error) {
      console.error('Error getting queue status:', error);
      throw new Error('Failed to get queue status');
    }
  }

  async redistributePatients(): Promise<void> {
    try {
      const doctors = await storage.getDoctorsWithQueue();
      const availableDoctors = doctors.filter(d => 
        d.status === 'available' || d.status === 'busy'
      );

      if (availableDoctors.length < 2) {
        return; // No redistribution needed
      }

      // Find doctors with uneven queue loads
      const totalPatients = availableDoctors.reduce((sum, d) => sum + d.queueEntries.length, 0);
      const avgQueueLength = totalPatients / availableDoctors.length;
      
      const overloadedDoctors = availableDoctors.filter(d => 
        d.queueEntries.length > avgQueueLength + 2
      );
      const underloadedDoctors = availableDoctors.filter(d => 
        d.queueEntries.length < avgQueueLength - 1
      );

      // Redistribute patients from overloaded to underloaded doctors
      for (const overloadedDoctor of overloadedDoctors) {
        const excessPatients = overloadedDoctor.queueEntries.slice(Math.ceil(avgQueueLength));
        
        for (const patient of excessPatients) {
          if (underloadedDoctors.length === 0) break;
          
          const targetDoctor = underloadedDoctors[0];
          const newPosition = targetDoctor.queueEntries.length + 1;
          
          // Update patient's doctor assignment
          await storage.updateQueuePosition(patient.id, newPosition);
          
          // Send notification about doctor change
          await smsService.sendQueuePositionUpdate(
            patient.patient, 
            newPosition, 
            await aiPredictionService.predictWaitTime(targetDoctor.id, newPosition)
          );
          
          // Update local tracking
          targetDoctor.queueEntries.push(patient);
          if (targetDoctor.queueEntries.length >= avgQueueLength) {
            underloadedDoctors.shift();
          }
        }
      }
    } catch (error) {
      console.error('Error redistributing patients:', error);
    }
  }
}

export const queueService = new QueueService();
