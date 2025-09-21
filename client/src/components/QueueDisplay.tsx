import { useQuery } from "@tanstack/react-query";
import { Clock, Users, UserRound, AlertTriangle, ListOrdered, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { queryClient } from "@/lib/queryClient";

export default function QueueDisplay() {
  // Get queue status
  const { data: queueStatus, isLoading } = useQuery<any>({
    queryKey: ['/api/queue/status'],
    refetchInterval: 5000, // Refresh every 5 seconds
  });

  // Get current queue
  const { data: queue = [] } = useQuery<any[]>({
    queryKey: ['/api/queue'],
    refetchInterval: 5000,
  });

  const refreshQueue = () => {
    queryClient.invalidateQueries({ queryKey: ['/api/queue'] });
    queryClient.invalidateQueries({ queryKey: ['/api/queue/status'] });
  };

  if (isLoading) {
    return (
      <Card className="shadow-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-center h-64">
            <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center">
            <ListOrdered className="text-primary mr-3" size={20} />
            Live Queue Status
          </CardTitle>
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-secondary rounded-full animate-pulse"></div>
              <span className="text-sm text-muted-foreground">Live Updates</span>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={refreshQueue}
              data-testid="button-refresh-queue"
            >
              <RefreshCw className="mr-1 h-4 w-4" />
              Refresh
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Queue Statistics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-muted rounded-lg p-4 text-center">
            <div className="text-2xl font-bold text-primary" data-testid="stat-total-patients">
              {queueStatus?.totalPatients || 0}
            </div>
            <div className="text-xs text-muted-foreground">Total in Queue</div>
          </div>
          <div className="bg-muted rounded-lg p-4 text-center">
            <div className="text-2xl font-bold text-accent" data-testid="stat-avg-wait-time">
              {queueStatus?.avgWaitTime || 0}m
            </div>
            <div className="text-xs text-muted-foreground">Avg Wait Time</div>
          </div>
          <div className="bg-muted rounded-lg p-4 text-center">
            <div className="text-2xl font-bold text-secondary" data-testid="stat-active-doctors">
              {queueStatus?.activeDoctors || 0}
            </div>
            <div className="text-xs text-muted-foreground">Active Doctors</div>
          </div>
          <div className="bg-muted rounded-lg p-4 text-center">
            <div className="text-2xl font-bold text-destructive" data-testid="stat-emergencies">
              {queueStatus?.emergencyCases || 0}
            </div>
            <div className="text-xs text-muted-foreground">Emergencies</div>
          </div>
        </div>

        {/* Current Queue List */}
        <div className="space-y-3">
          {queue.length === 0 ? (
            <div className="text-center py-8">
              <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No patients in queue</p>
            </div>
          ) : (
            (queue as any[]).map((entry: any, index: number) => {
              const isEmergency = entry.patient.isEmergency;
              const isCurrentlyConsulting = entry.status === 'consulting';
              const isNext = !isCurrentlyConsulting && index === 0;

              return (
                <div 
                  key={entry.id} 
                  className={`flex items-center justify-between p-4 rounded-lg border ${
                    isEmergency 
                      ? 'bg-destructive/10 border-l-4 border-l-destructive' 
                      : isCurrentlyConsulting
                      ? 'bg-primary/10 border-l-4 border-l-primary'
                      : 'bg-background border'
                  }`}
                  data-testid={`queue-entry-${entry.id}`}
                >
                  <div className="flex items-center space-x-4">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold ${
                      isEmergency ? 'bg-destructive' : 
                      isCurrentlyConsulting ? 'bg-primary' : 
                      isNext ? 'bg-secondary' : 'bg-muted text-muted-foreground'
                    }`}>
                      {entry.position}
                    </div>
                    <div>
                      <div className="font-medium" data-testid={`patient-name-${entry.id}`}>
                        {entry.patient.name}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Age {entry.patient.age} • {entry.doctor ? `Dr. ${entry.doctor.name}` : 'Auto-assigned'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <Badge 
                      variant={
                        isEmergency ? 'destructive' : 
                        isCurrentlyConsulting ? 'default' : 
                        isNext ? 'secondary' : 'outline'
                      }
                      className={isEmergency ? 'pulse-emergency' : ''}
                      data-testid={`status-badge-${entry.id}`}
                    >
                      {isEmergency ? 'EMERGENCY' : 
                       isCurrentlyConsulting ? 'CONSULTING' : 
                       isNext ? 'NEXT' : 'WAITING'}
                    </Badge>
                    <div className="text-right">
                      <div className="text-sm font-medium" data-testid={`wait-time-${entry.id}`}>
                        {isCurrentlyConsulting 
                          ? 'In Progress' 
                          : `Est. Wait: ${entry.estimatedWaitTime || 0} min`}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {entry.patient.symptoms ? 
                          entry.patient.symptoms.substring(0, 30) + (entry.patient.symptoms.length > 30 ? '...' : '') 
                          : 'No symptoms noted'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {(queue as any[]).length > 10 && (
          <div className="mt-4 text-center">
            <Button variant="ghost" className="text-primary">
              View All Patients ({(queue as any[]).length - 10} more)
              <Clock className="ml-1 h-4 w-4" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
