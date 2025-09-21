import { useState } from "react";
import { Hospital } from "lucide-react";
import PatientPortal from "@/components/PatientPortal";
import DoctorDashboard from "@/components/DoctorDashboard";
import AdminPanel from "@/components/AdminPanel";
import NotificationToast from "@/components/NotificationToast";
import { useWebSocket } from "@/hooks/useWebSocket";

type TabType = 'patient' | 'doctor' | 'admin';

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabType>('patient');
  const { isConnected } = useWebSocket();

  return (
    <div className="bg-background text-foreground min-h-screen">
      {/* Navigation Header */}
      <header className="bg-card border-b border-border shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
                  <Hospital className="text-primary-foreground" size={20} />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-foreground">MediQueue</h1>
                  <p className="text-xs text-muted-foreground">Smart Queue Management</p>
                </div>
              </div>
            </div>
            
            {/* Navigation Tabs */}
            <nav className="hidden md:flex space-x-1">
              <button 
                onClick={() => setActiveTab('patient')}
                data-testid="tab-patient"
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'patient' 
                    ? 'bg-primary text-primary-foreground' 
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                Patient Portal
              </button>
              <button 
                onClick={() => setActiveTab('doctor')}
                data-testid="tab-doctor"
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'doctor' 
                    ? 'bg-primary text-primary-foreground' 
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                Doctor Dashboard
              </button>
              <button 
                onClick={() => setActiveTab('admin')}
                data-testid="tab-admin"
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  activeTab === 'admin' 
                    ? 'bg-primary text-primary-foreground' 
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                Admin Panel
              </button>
            </nav>
            
            {/* Status Indicators */}
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2 text-sm">
                <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-secondary' : 'bg-destructive'}`}></div>
                <span className="text-muted-foreground">{isConnected ? 'Online' : 'Offline'}</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Navigation */}
      <div className="md:hidden bg-card border-b border-border px-4 py-2">
        <div className="flex space-x-1">
          <button 
            onClick={() => setActiveTab('patient')}
            data-testid="mobile-tab-patient"
            className={`flex-1 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'patient' 
                ? 'bg-primary text-primary-foreground' 
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            Patient
          </button>
          <button 
            onClick={() => setActiveTab('doctor')}
            data-testid="mobile-tab-doctor"
            className={`flex-1 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'doctor' 
                ? 'bg-primary text-primary-foreground' 
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            Doctor
          </button>
          <button 
            onClick={() => setActiveTab('admin')}
            data-testid="mobile-tab-admin"
            className={`flex-1 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'admin' 
                ? 'bg-primary text-primary-foreground' 
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            Admin
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'patient' && <PatientPortal />}
        {activeTab === 'doctor' && <DoctorDashboard />}
        {activeTab === 'admin' && <AdminPanel />}
      </main>

      {/* Notification Toast Container */}
      <NotificationToast />

      {/* Offline Indicator */}
      {!isConnected && (
        <div className="fixed bottom-4 left-4 bg-destructive text-destructive-foreground px-4 py-2 rounded-lg shadow-lg">
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 bg-destructive-foreground rounded-full animate-pulse"></div>
            <span className="text-sm font-medium">Offline Mode - Data will sync when connected</span>
          </div>
        </div>
      )}
    </div>
  );
}
