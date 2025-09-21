import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { UserRound, Play, Pause, AlertTriangle, Check, Pill, Ambulance, ClipboardList, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

// Mock doctor ID - in a real app, this would come from authentication
const MOCK_DOCTOR_ID = "doctor-1";

export default function DoctorDashboard() {
  const { toast } = useToast();
  const [selectedDoctor, setSelectedDoctor] = useState(MOCK_DOCTOR_ID);

  // Get doctor information
  const { data: doctor } = useQuery<any>({
    queryKey: ['/api/doctors', selectedDoctor],
    enabled: !!selectedDoctor,
  });

  // Get doctor's queue
  const { data: doctorQueue = [] } = useQuery<any[]>({
    queryKey: ['/api/doctors', selectedDoctor, 'queue'],
    refetchInterval: 5000,
    enabled: !!selectedDoctor,
  });

  // Get doctor's consultations
  const { data: consultations = [] } = useQuery<any[]>({
    queryKey: ['/api/doctors', selectedDoctor, 'consultations'],
    enabled: !!selectedDoctor,
  });

  // Get all doctors for selection
  const { data: allDoctors = [] } = useQuery<any[]>({
    queryKey: ['/api/doctors'],
  });

  // Update doctor status mutation
  const updateDoctorStatus = useMutation({
    mutationFn: async (status: string) => {
      const response = await apiRequest('PATCH', `/api/doctors/${selectedDoctor}/status`, { status });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/doctors'] });
      toast({
        title: "Status Updated",
        description: "Doctor status has been updated successfully.",
      });
    },
  });

  // Call next patient mutation
  const callNextPatient = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', `/api/doctors/${selectedDoctor}/call-next`);
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/doctors'] });
      queryClient.invalidateQueries({ queryKey: ['/api/queue'] });
      if (data) {
        toast({
          title: "Patient Called",
          description: `${data.patient.name} has been called for consultation.`,
        });
      }
    },
  });

  // Complete consultation mutation
  const completeConsultation = useMutation({
    mutationFn: async (queueEntryId: string) => {
      const response = await apiRequest('POST', `/api/queue/${queueEntryId}/complete`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/doctors'] });
      queryClient.invalidateQueries({ queryKey: ['/api/queue'] });
      toast({
        title: "Consultation Completed",
        description: "Patient consultation has been marked as completed.",
      });
    },
  });

  // Emergency override mutation
  const emergencyOverride = useMutation({
    mutationFn: async (queueEntryId: string) => {
      const response = await apiRequest('POST', `/api/queue/${queueEntryId}/emergency`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/queue'] });
      toast({
        title: "Emergency Prioritized",
        description: "Patient has been moved to emergency priority.",
      });
    },
  });

  const currentPatient = (doctorQueue as any[]).find((entry: any) => entry.status === 'consulting');
  const waitingPatients = (doctorQueue as any[]).filter((entry: any) => entry.status === 'waiting');

  const todayStats = {
    patientsSeen: (consultations as any[]).length,
    avgConsultation: (consultations as any[]).length > 0 
      ? Math.round((consultations as any[]).reduce((sum: number, c: any) => sum + (c.duration || 15), 0) / (consultations as any[]).length)
      : 0,
    inQueue: waitingPatients.length,
    emergencies: (doctorQueue as any[]).filter((entry: any) => entry.patient.isEmergency).length,
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
      {/* Doctor Info & Controls */}
      <div className="xl:col-span-1">
        <Card className="shadow-sm mb-6">
          <CardContent className="p-6">
            <div className="text-center mb-4">
              <div className="w-16 h-16 bg-primary rounded-full mx-auto mb-3 flex items-center justify-center">
                <UserRound className="text-primary-foreground" size={24} />
              </div>
              <h3 className="font-semibold text-lg" data-testid="doctor-name">
                Dr. {doctor?.name || 'Loading...'}
              </h3>
              <p className="text-sm text-muted-foreground">{doctor?.specialization || 'Specialist'}</p>
              <div className="flex items-center justify-center space-x-2 mt-2">
                <div className={`w-2 h-2 rounded-full ${
                  doctor?.status === 'available' ? 'bg-secondary' : 
                  doctor?.status === 'busy' ? 'bg-accent' : 'bg-muted'
                }`}></div>
                <span className="text-sm font-medium capitalize" data-testid="doctor-status">
                  {doctor?.status || 'Unknown'}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <Button 
                className="w-full" 
                onClick={() => callNextPatient.mutate()}
                disabled={callNextPatient.isPending || waitingPatients.length === 0}
                data-testid="button-start-consultation"
              >
                <Play className="mr-2 h-4 w-4" />
                {currentPatient ? 'Current Patient' : 'Call Next Patient'}
              </Button>
              
              <Button 
                variant="outline" 
                className="w-full"
                onClick={() => updateDoctorStatus.mutate(doctor?.status === 'available' ? 'on_break' : 'available')}
                disabled={updateDoctorStatus.isPending}
                data-testid="button-toggle-break"
              >
                <Pause className="mr-2 h-4 w-4" />
                {doctor?.status === 'on_break' ? 'Resume' : 'Take Break'}
              </Button>
              
              <Button 
                variant="destructive" 
                className="w-full"
                data-testid="button-emergency-override"
              >
                <AlertTriangle className="mr-2 h-4 w-4" />
                Emergency Override
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Today's Statistics */}
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Today's Stats</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Patients Seen</span>
                <span className="font-semibold" data-testid="stat-patients-seen">{todayStats.patientsSeen}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Avg Consultation</span>
                <span className="font-semibold" data-testid="stat-avg-consultation">{todayStats.avgConsultation} min</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">In Queue</span>
                <span className="font-semibold" data-testid="stat-in-queue">{todayStats.inQueue}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Emergency Cases</span>
                <span className="font-semibold text-destructive" data-testid="stat-emergencies">{todayStats.emergencies}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Current Patient & Queue Management */}
      <div className="xl:col-span-3">
        {/* Current Patient */}
        {currentPatient && (
          <Card className="shadow-sm mb-6">
            <CardHeader>
              <CardTitle className="flex items-center">
                <UserRound className="text-primary mr-3" size={20} />
                Current Patient
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="bg-primary/5 border border-primary/20 rounded-lg p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center text-primary-foreground font-bold text-lg">
                      {currentPatient.patient.name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold" data-testid="current-patient-name">
                        {currentPatient.patient.name}
                      </h3>
                      <p className="text-muted-foreground">
                        {currentPatient.patient.gender}, {currentPatient.patient.age} years • Patient ID: #{currentPatient.id.slice(-8)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm text-muted-foreground">Consultation Time</div>
                    <div className="text-xl font-bold text-primary" data-testid="consultation-time">
                      {currentPatient.consultationStartTime ? 
                        Math.round((Date.now() - new Date(currentPatient.consultationStartTime).getTime()) / 60000) : 0}:00
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Chief Complaint</label>
                    <p className="text-sm bg-background p-2 rounded border" data-testid="patient-symptoms">
                      {currentPatient.patient.symptoms || 'No symptoms recorded'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Patient Info</label>
                    <div className="text-sm bg-background p-2 rounded border">
                      <div>Phone: {currentPatient.patient.phone}</div>
                      <div>Emergency: {currentPatient.patient.isEmergency ? 'Yes' : 'No'}</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-3">
                  <Button 
                    onClick={() => completeConsultation.mutate(currentPatient.id)}
                    disabled={completeConsultation.isPending}
                    data-testid="button-complete-consultation"
                  >
                    <Check className="mr-2 h-4 w-4" />
                    Mark as Completed
                  </Button>
                  <Button variant="outline" data-testid="button-write-prescription">
                    <Pill className="mr-2 h-4 w-4" />
                    Write Pill
                  </Button>
                  <Button 
                    variant="destructive" 
                    data-testid="button-refer-emergency"
                  >
                    <Ambulance className="mr-2 h-4 w-4" />
                    Refer to Emergency
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Doctor's Queue */}
        <Card className="shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center">
                <ClipboardList className="text-primary mr-3" size={20} />
                My Queue ({waitingPatients.length} patients)
              </CardTitle>
              <div className="flex items-center space-x-2">
                <Button variant="outline" size="sm" data-testid="button-add-patient">
                  <Plus className="mr-1 h-4 w-4" />
                  Add Patient
                </Button>
                <Button variant="outline" size="sm" data-testid="button-reorder-queue">
                  Reorder
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {waitingPatients.length === 0 ? (
              <div className="text-center py-8">
                <ClipboardList className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No patients in queue</p>
              </div>
            ) : (
              <div className="space-y-3">
                {waitingPatients.map((entry: any, index: number) => {
                  const isNext = index === 0;
                  const isEmergency = entry.patient.isEmergency;

                  return (
                    <div 
                      key={entry.id}
                      className={`flex items-center justify-between p-4 rounded-lg border ${
                        isEmergency ? 'bg-destructive/10 border-destructive/20' :
                        isNext ? 'bg-secondary/10 border-secondary/20' : 
                        'bg-background border-border'
                      }`}
                      data-testid={`doctor-queue-entry-${entry.id}`}
                    >
                      <div className="flex items-center space-x-4">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                          isEmergency ? 'bg-destructive text-destructive-foreground' :
                          isNext ? 'bg-secondary text-secondary-foreground' : 
                          'bg-muted text-muted-foreground'
                        }`}>
                          {entry.position}
                        </div>
                        <div>
                          <div className="font-medium" data-testid={`queue-patient-name-${entry.id}`}>
                            {entry.patient.name}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            Age {entry.patient.age} • {entry.patient.symptoms?.substring(0, 30) || 'No symptoms'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        {isEmergency && (
                          <Badge variant="destructive" className="pulse-emergency">
                            EMERGENCY
                          </Badge>
                        )}
                        {isNext && !isEmergency && (
                          <Badge variant="secondary">
                            NEXT
                          </Badge>
                        )}
                        {isNext ? (
                          <Button 
                            size="sm"
                            onClick={() => callNextPatient.mutate()}
                            disabled={callNextPatient.isPending}
                            data-testid={`button-call-patient-${entry.id}`}
                          >
                            Call Patient
                          </Button>
                        ) : (
                          <Button 
                            variant="ghost" 
                            size="sm"
                            data-testid={`button-menu-${entry.id}`}
                          >
                            ⋮
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {waitingPatients.length > 5 && (
              <div className="text-center py-4">
                <Button variant="ghost" className="text-primary">
                  View All Patients ({waitingPatients.length - 5} more)
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
