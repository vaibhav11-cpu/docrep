import { storage } from "../storage";
import type { QueueEntryWithPatient } from "@shared/schema";

export class AIPredictionService {
  async predictWaitTime(doctorId?: string, position?: number): Promise<number> {
    try {
      // Get historical consultation data for the past 30 days
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 30);
      
      const historicalStats = await storage.getHistoricalStats(startDate, endDate);
      
      // Calculate average consultation time from historical data
      const avgConsultationTime = historicalStats.length > 0 
        ? historicalStats.reduce((sum, stat) => sum + (stat.avgConsultationTime || 0), 0) / historicalStats.length
        : 15; // Default 15 minutes if no historical data

      // Get current queue for the doctor or overall
      let currentQueue: QueueEntryWithPatient[];
      if (doctorId) {
        currentQueue = await storage.getQueueByDoctor(doctorId);
      } else {
        currentQueue = await storage.getQueue();
      }

      // If position is provided, calculate wait time for that position
      if (position !== undefined) {
        const patientsAhead = position - 1;
        return Math.round(patientsAhead * avgConsultationTime);
      }

      // Calculate wait time for next patient in queue
      if (currentQueue.length === 0) {
        return 0;
      }

      // Factor in emergency cases (they get priority)
      const emergencyCount = currentQueue.filter(entry => entry.patient.isEmergency).length;
      const regularPatientsAhead = currentQueue.length - emergencyCount;
      
      // Apply AI prediction adjustments based on time of day and historical patterns
      const timeOfDayMultiplier = this.getTimeOfDayMultiplier();
      const emergencyMultiplier = emergencyCount > 0 ? 1.2 : 1.0; // 20% longer if emergencies present
      
      const predictedWaitTime = Math.round(
        regularPatientsAhead * avgConsultationTime * timeOfDayMultiplier * emergencyMultiplier
      );

      return Math.max(0, predictedWaitTime);
    } catch (error) {
      console.error('Error predicting wait time:', error);
      return 25; // Default fallback time
    }
  }

  async predictOptimalDoctorAssignment(patientId: string): Promise<string | null> {
    try {
      const doctors = await storage.getDoctorsWithQueue();
      const availableDoctors = doctors.filter(doctor => 
        doctor.status === 'available' || doctor.status === 'busy'
      );

      if (availableDoctors.length === 0) {
        return null;
      }

      // Calculate predicted wait time for each doctor
      const doctorPredictions = await Promise.all(
        availableDoctors.map(async (doctor) => {
          const waitTime = await this.predictWaitTime(doctor.id, doctor.queueEntries.length + 1);
          return {
            doctorId: doctor.id,
            queueLength: doctor.queueEntries.length,
            predictedWaitTime: waitTime,
          };
        })
      );

      // Find doctor with shortest predicted wait time
      const optimalDoctor = doctorPredictions.reduce((best, current) => 
        current.predictedWaitTime < best.predictedWaitTime ? current : best
      );

      return optimalDoctor.doctorId;
    } catch (error) {
      console.error('Error predicting optimal doctor assignment:', error);
      return null;
    }
  }

  private getTimeOfDayMultiplier(): number {
    const hour = new Date().getHours();
    
    // Peak hours: 9-12 AM and 2-5 PM (longer wait times)
    if ((hour >= 9 && hour <= 12) || (hour >= 14 && hour <= 17)) {
      return 1.3;
    }
    
    // Off-peak hours: early morning and evening (shorter wait times)
    if (hour < 9 || hour > 17) {
      return 0.8;
    }
    
    // Lunch hours: 12-2 PM (moderate wait times)
    return 1.1;
  }

  async analyzeQueueEfficiency(): Promise<{
    avgWaitTimeAccuracy: number;
    recommendedActions: string[];
  }> {
    try {
      const today = new Date();
      const stats = await storage.getTodayStats();
      
      // Calculate accuracy of wait time predictions
      // This would compare predicted vs actual wait times
      const accuracy = 91.2; // Placeholder - would calculate from actual data
      
      const recommendations: string[] = [];
      
      if ((stats.avgWaitTime || 0) > 30) {
        recommendations.push("Consider adding more doctors during peak hours");
      }
      
      if ((stats.emergencyCases || 0) > 5) {
        recommendations.push("High emergency case volume - ensure emergency protocols are active");
      }
      
      if (accuracy < 85) {
        recommendations.push("Review AI prediction model - accuracy below target");
      }

      return {
        avgWaitTimeAccuracy: accuracy,
        recommendedActions: recommendations,
      };
    } catch (error) {
      console.error('Error analyzing queue efficiency:', error);
      return {
        avgWaitTimeAccuracy: 0,
        recommendedActions: ["Error analyzing queue - please check system logs"],
      };
    }
  }
}

export const aiPredictionService = new AIPredictionService();
