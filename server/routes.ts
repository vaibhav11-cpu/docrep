import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { queueService } from "./services/queueService";
import { smsService } from "./services/smsService";
import { aiPredictionService } from "./services/aiPrediction";
import { insertPatientSchema, insertDoctorSchema, insertConsultationSchema } from "@shared/schema";
import { z } from "zod";

// WebSocket connection tracking
const clients = new Set<WebSocket>();

export async function registerRoutes(app: Express): Promise<Server> {
  // Patient Registration
  app.post("/api/patients", async (req, res) => {
    try {
      const patientData = insertPatientSchema.parse(req.body);
      const patient = await storage.createPatient(patientData);
      
      // Add to queue
      const queueEntry = await queueService.addPatientToQueue(
        patient, 
        req.body.preferredDoctorId
      );
      
      // Broadcast queue update to all connected clients
      broadcastQueueUpdate();
      
      res.json({ patient, queueEntry });
    } catch (error) {
      console.error('Error registering patient:', error);
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Registration failed' 
      });
    }
  });

  // Get current queue
  app.get("/api/queue", async (req, res) => {
    try {
      const queue = await storage.getQueue();
      res.json(queue);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch queue' });
    }
  });

  // Get queue status overview
  app.get("/api/queue/status", async (req, res) => {
    try {
      const status = await queueService.getCurrentQueueStatus();
      res.json(status);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch queue status' });
    }
  });

  // Doctor operations
  app.get("/api/doctors", async (req, res) => {
    try {
      const doctors = await storage.getAllDoctors();
      res.json(doctors);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch doctors' });
    }
  });

  app.post("/api/doctors", async (req, res) => {
    try {
      const doctorData = insertDoctorSchema.parse(req.body);
      const doctor = await storage.createDoctor(doctorData);
      broadcastDoctorUpdate();
      res.json(doctor);
    } catch (error) {
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to create doctor' 
      });
    }
  });

  app.get("/api/doctors/:id/queue", async (req, res) => {
    try {
      const queue = await storage.getQueueByDoctor(req.params.id);
      res.json(queue);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch doctor queue' });
    }
  });

  app.post("/api/doctors/:id/call-next", async (req, res) => {
    try {
      const nextPatient = await queueService.callNextPatient(req.params.id);
      broadcastQueueUpdate();
      res.json(nextPatient);
    } catch (error) {
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to call next patient' 
      });
    }
  });

  app.patch("/api/doctors/:id/status", async (req, res) => {
    try {
      const { status } = req.body;
      const doctor = await storage.updateDoctorStatus(req.params.id, status);
      broadcastDoctorUpdate();
      res.json(doctor);
    } catch (error) {
      res.status(400).json({ message: 'Failed to update doctor status' });
    }
  });

  // Queue management
  app.post("/api/queue/:id/emergency", async (req, res) => {
    try {
      await queueService.handleEmergencyCase(req.params.id);
      broadcastQueueUpdate();
      res.json({ message: 'Emergency case prioritized' });
    } catch (error) {
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to handle emergency' 
      });
    }
  });

  app.post("/api/queue/:id/complete", async (req, res) => {
    try {
      const consultationData = req.body.consultationData;
      await queueService.completeConsultation(req.params.id, consultationData);
      broadcastQueueUpdate();
      res.json({ message: 'Consultation completed' });
    } catch (error) {
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to complete consultation' 
      });
    }
  });

  app.patch("/api/queue/:id/position", async (req, res) => {
    try {
      const { position } = req.body;
      const entry = await storage.updateQueuePosition(req.params.id, position);
      broadcastQueueUpdate();
      res.json(entry);
    } catch (error) {
      res.status(400).json({ message: 'Failed to update position' });
    }
  });

  // Consultations
  app.post("/api/consultations", async (req, res) => {
    try {
      const consultationData = insertConsultationSchema.parse(req.body);
      const consultation = await storage.createConsultation(consultationData);
      res.json(consultation);
    } catch (error) {
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to create consultation' 
      });
    }
  });

  app.get("/api/doctors/:id/consultations", async (req, res) => {
    try {
      const consultations = await storage.getConsultationsByDoctor(req.params.id);
      res.json(consultations);
    } catch (error) {
      res.status(500).json({ message: 'Failed to fetch consultations' });
    }
  });

  // AI Predictions
  app.get("/api/ai/wait-time", async (req, res) => {
    try {
      const { doctorId, position } = req.query;
      const waitTime = await aiPredictionService.predictWaitTime(
        doctorId as string, 
        position ? parseInt(position as string) : undefined
      );
      res.json({ estimatedWaitTime: waitTime });
    } catch (error) {
      res.status(500).json({ message: 'Failed to predict wait time' });
    }
  });

  app.get("/api/ai/optimal-doctor", async (req, res) => {
    try {
      const { patientId } = req.query;
      const doctorId = await aiPredictionService.predictOptimalDoctorAssignment(patientId as string);
      res.json({ doctorId });
    } catch (error) {
      res.status(500).json({ message: 'Failed to predict optimal doctor' });
    }
  });

  app.get("/api/ai/analytics", async (req, res) => {
    try {
      const analytics = await aiPredictionService.analyzeQueueEfficiency();
      res.json(analytics);
    } catch (error) {
      res.status(500).json({ message: 'Failed to get analytics' });
    }
  });

  // SMS and notifications
  app.get("/api/sms/stats", async (req, res) => {
    try {
      const stats = await smsService.getDeliveryStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: 'Failed to get SMS stats' });
    }
  });

  app.get("/api/sms/recent", async (req, res) => {
    try {
      const logs = await storage.getRecentSmsLogs(50);
      res.json(logs);
    } catch (error) {
      res.status(500).json({ message: 'Failed to get recent SMS logs' });
    }
  });

  // Hospital analytics
  app.get("/api/analytics/today", async (req, res) => {
    try {
      const stats = await storage.getTodayStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: 'Failed to get today stats' });
    }
  });

  app.get("/api/analytics/historical", async (req, res) => {
    try {
      const { startDate, endDate } = req.query;
      const start = new Date(startDate as string);
      const end = new Date(endDate as string);
      const stats = await storage.getHistoricalStats(start, end);
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: 'Failed to get historical stats' });
    }
  });

  // Admin operations
  app.post("/api/admin/redistribute-queue", async (req, res) => {
    try {
      await queueService.redistributePatients();
      broadcastQueueUpdate();
      res.json({ message: 'Queue redistributed successfully' });
    } catch (error) {
      res.status(400).json({ 
        message: error instanceof Error ? error.message : 'Failed to redistribute queue' 
      });
    }
  });

  app.post("/api/admin/update-stats", async (req, res) => {
    try {
      await storage.updateDailyStats();
      res.json({ message: 'Stats updated successfully' });
    } catch (error) {
      res.status(500).json({ message: 'Failed to update stats' });
    }
  });

  // Create HTTP server
  const httpServer = createServer(app);

  // Set up WebSocket server for real-time updates
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    clients.add(ws);
    console.log('WebSocket client connected');

    ws.on('close', () => {
      clients.delete(ws);
      console.log('WebSocket client disconnected');
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      clients.delete(ws);
    });

    // Send initial data
    sendQueueUpdate(ws);
  });

  // Broadcast functions
  function broadcastQueueUpdate() {
    const message = JSON.stringify({ type: 'QUEUE_UPDATE' });
    clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  function broadcastDoctorUpdate() {
    const message = JSON.stringify({ type: 'DOCTOR_UPDATE' });
    clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  function sendQueueUpdate(ws: WebSocket) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'QUEUE_UPDATE' }));
    }
  }

  return httpServer;
}
