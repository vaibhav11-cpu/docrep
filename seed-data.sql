-- Seed data for MediQueue Hospital System

-- Insert test doctors
INSERT INTO doctors (id, name, specialization, phone, email, status) VALUES 
('doctor-1', 'Dr. Sarah Johnson', 'General Medicine', '+91-9876543210', 'sarah.johnson@mediqueue.com', 'available'),
('doctor-2', 'Dr. Rajesh Kumar', 'Cardiology', '+91-9876543211', 'rajesh.kumar@mediqueue.com', 'available'),
('doctor-3', 'Dr. Priya Sharma', 'Pediatrics', '+91-9876543212', 'priya.sharma@mediqueue.com', 'on_break'),
('doctor-4', 'Dr. Michael Chen', 'Emergency Medicine', '+91-9876543213', 'michael.chen@mediqueue.com', 'busy')
ON CONFLICT (id) DO NOTHING;

-- Insert test patients
INSERT INTO patients (id, name, phone, age, gender, symptoms, is_emergency) VALUES 
('patient-1', 'Amit Patel', '+91-9123456789', 35, 'male', 'Chest pain and shortness of breath', true),
('patient-2', 'Sunita Devi', '+91-9123456790', 42, 'female', 'High fever and body aches', false),
('patient-3', 'Rohit Sharma', '+91-9123456791', 28, 'male', 'Routine checkup', false),
('patient-4', 'Anjali Gupta', '+91-9123456792', 31, 'female', 'Severe headache and dizziness', false),
('patient-5', 'Vikram Singh', '+91-9123456793', 45, 'male', 'Diabetic consultation', false)
ON CONFLICT (id) DO NOTHING;

-- Insert test queue entries
INSERT INTO queue_entries (id, patient_id, doctor_id, position, status, estimated_wait_time) VALUES 
('queue-1', 'patient-1', 'doctor-4', 1, 'emergency', 5),
('queue-2', 'patient-2', 'doctor-1', 1, 'waiting', 15),
('queue-3', 'patient-3', 'doctor-1', 2, 'waiting', 30),
('queue-4', 'patient-4', 'doctor-2', 1, 'waiting', 20),
('queue-5', 'patient-5', 'doctor-2', 2, 'waiting', 35)
ON CONFLICT (id) DO NOTHING;

-- Insert sample hospital stats for today
INSERT INTO hospital_stats (date, total_patients, total_consultations, avg_wait_time, avg_consultation_time, emergency_cases, no_show_rate) VALUES 
(CURRENT_DATE, 25, 18, 22, 18, 3, 8)
ON CONFLICT (id) DO NOTHING;

-- Insert sample SMS logs
INSERT INTO sms_logs (id, patient_id, phone, message, status) VALUES 
('sms-1', 'patient-1', '+91-9123456789', 'URGENT: Please proceed to Emergency room immediately for consultation with Dr. Michael Chen.', 'sent'),
('sms-2', 'patient-2', '+91-9123456790', 'Hi Sunita Devi, your queue position is now #1. Estimated wait time: 15 minutes. We will notify you when it is your turn.', 'sent'),
('sms-3', 'patient-3', '+91-9123456791', 'Welcome to MediQueue, Rohit Sharma! You have been registered successfully. Queue position: #2, Estimated wait: 30 minutes.', 'sent')
ON CONFLICT (id) DO NOTHING;