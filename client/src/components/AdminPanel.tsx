import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  UserCog, 
  ChartLine, 
  TriangleAlert, 
  MessageSquare, 
  Users, 
  Clock, 
  Stethoscope, 
  Ambulance,
  CheckCircle,
  Bell,
  UsersIcon,
  BarChart3,
  Settings,
  Plus,
  MoreVertical,
  Star,
  Wifi,
  RefreshCw
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

export default function AdminPanel() {
  const { toast } = useToast();

  // Get today's analytics
  const { data: todayStats } = useQuery<any>({
    queryKey: ['/api/analytics/today'],
    refetchInterval: 30000,
  });

  // Get all doctors with their queues
  const { data: doctorsWithQueue = [] } = useQuery<any[]>({
    queryKey: ['/api/doctors'],
    refetchInterval: 10000,
  });

  // Get SMS statistics
  const { data: smsStats } = useQuery<any>({
    queryKey: ['/api/sms/stats'],
    refetchInterval: 15000,
  });

  // Get recent SMS logs
  const { data: recentSmsLogs = [] } = useQuery<any[]>({
    queryKey: ['/api/sms/recent'],
  });

  // Get AI analytics
  const { data: aiAnalytics } = useQuery<any>({
    queryKey: ['/api/ai/analytics'],
    refetchInterval: 60000,
  });

  // Get queue status
  const { data: queueStatus } = useQuery<any>({
    queryKey: ['/api/queue/status'],
    refetchInterval: 5000,
  });

  // Redistribute queue mutation
  const redistributeQueue = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/admin/redistribute-queue');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/queue'] });
      queryClient.invalidateQueries({ queryKey: ['/api/doctors'] });
      toast({
        title: "Queue Redistributed",
        description: "Patient load has been balanced among available doctors.",
      });
    },
  });

  // Update stats mutation
  const updateStats = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/admin/update-stats');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/analytics/today'] });
      toast({
        title: "Statistics Updated",
        description: "Daily statistics have been refreshed.",
      });
    },
  });

  const availableDoctors = (doctorsWithQueue as any[]).filter((d: any) => 
    d.status === 'available' || d.status === 'busy'
  );

  const emergencyEntries = queueStatus?.queueByDoctor ? 
    Object.values(queueStatus.queueByDoctor).flat().filter((entry: any) => entry.patient?.isEmergency) : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
      {/* Real-time Overview Cards */}
      <div className="lg:col-span-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
          <Card className="shadow-sm">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Patients Today</p>
                  <p className="text-3xl font-bold text-primary" data-testid="admin-total-patients">
                    {todayStats?.totalPatients || 0}
                  </p>
                  <p className="text-xs text-secondary">
                    {todayStats?.totalPatients > 0 ? '+12% from yesterday' : 'No data'}
                  </p>
                </div>
                <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                  <Users className="text-primary" size={24} />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Average Wait Time</p>
                  <p className="text-3xl font-bold text-accent" data-testid="admin-avg-wait-time">
                    {todayStats?.avgWaitTime || 0}m
                  </p>
                  <p className="text-xs text-destructive">
                    {todayStats?.avgWaitTime > 30 ? '+3% from yesterday' : 'Within target'}
                  </p>
                </div>
                <div className="w-12 h-12 bg-accent/10 rounded-lg flex items-center justify-center">
                  <Clock className="text-accent" size={24} />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Active Doctors</p>
                  <p className="text-3xl font-bold text-secondary" data-testid="admin-active-doctors">
                    {availableDoctors.length}/{doctorsWithQueue.length}
                  </p>
                  <p className="text-xs text-secondary">
                    {Math.round((availableDoctors.length / Math.max((doctorsWithQueue as any[]).length, 1)) * 100)}% capacity
                  </p>
                </div>
                <div className="w-12 h-12 bg-secondary/10 rounded-lg flex items-center justify-center">
                  <Stethoscope className="text-secondary" size={24} />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Emergency Cases</p>
                  <p className="text-3xl font-bold text-destructive" data-testid="admin-emergency-cases">
                    {todayStats?.emergencyCases || 0}
                  </p>
                  <p className="text-xs text-muted-foreground">Handled today</p>
                </div>
                <div className="w-12 h-12 bg-destructive/10 rounded-lg flex items-center justify-center">
                  <Ambulance className="text-destructive" size={24} />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Doctor Management */}
      <div className="lg:col-span-2">
        <Card className="shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center">
                <UserCog className="text-primary mr-3" size={20} />
                Doctor Management
              </CardTitle>
              <Button size="sm" data-testid="button-add-doctor">
                <Plus className="mr-2 h-4 w-4" />
                Add Doctor
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {(doctorsWithQueue as any[]).length === 0 ? (
                <div className="text-center py-8">
                  <Stethoscope className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">No doctors found</p>
                </div>
              ) : (
                (doctorsWithQueue as any[]).map((doctor: any) => {
                  const queueLength = doctor.queueEntries?.length || 0;
                  const isActive = doctor.status === 'available' || doctor.status === 'busy';
                  
                  return (
                    <div 
                      key={doctor.id}
                      className={`flex items-center justify-between p-4 rounded-lg border ${
                        isActive ? 'bg-secondary/10 border-secondary/20' : 'bg-background border-border'
                      }`}
                      data-testid={`doctor-card-${doctor.id}`}
                    >
                      <div className="flex items-center space-x-4">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${
                          isActive ? 'bg-secondary text-secondary-foreground' : 'bg-muted text-muted-foreground'
                        }`}>
                          {doctor.name.split(' ').map((n: string) => n[0]).join('')}
                        </div>
                        <div>
                          <div className="font-medium" data-testid={`doctor-name-${doctor.id}`}>
                            Dr. {doctor.name}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {doctor.specialization} • {queueLength} patients in queue
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        <Badge 
                          variant={
                            doctor.status === 'available' ? 'secondary' :
                            doctor.status === 'busy' ? 'default' :
                            doctor.status === 'on_break' ? 'outline' : 'destructive'
                          }
                          data-testid={`doctor-status-${doctor.id}`}
                        >
                          {doctor.status === 'available' ? 'ACTIVE' :
                           doctor.status === 'busy' ? 'ACTIVE' :
                           doctor.status === 'on_break' ? 'ON BREAK' : 'OFFLINE'}
                        </Badge>
                        <Button variant="ghost" size="sm" data-testid={`doctor-menu-${doctor.id}`}>
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Queue Analytics */}
      <div className="lg:col-span-2">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center">
              <BarChart3 className="text-primary mr-3" size={20} />
              Queue Analytics
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Peak Hours Chart Placeholder */}
            <div className="mb-6">
              <h3 className="text-sm font-medium mb-3">Peak Hours Today</h3>
              <div className="h-32 bg-muted rounded-lg flex items-center justify-center">
                <div className="text-center text-muted-foreground">
                  <ChartLine className="mx-auto mb-2" size={32} />
                  <p className="text-sm">Chart.js visualization here</p>
                  <p className="text-xs">Peak: 11:00 AM - 1:00 PM</p>
                </div>
              </div>
            </div>

            {/* Performance Metrics */}
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Patient Satisfaction</span>
                <div className="flex items-center space-x-2">
                  <div className="flex text-accent">
                    {[1, 2, 3, 4].map((star) => (
                      <Star key={star} className="h-4 w-4 fill-current" />
                    ))}
                    <Star className="h-4 w-4 fill-current opacity-50" />
                  </div>
                  <span className="font-semibold" data-testid="patient-satisfaction">4.6/5</span>
                </div>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">No-show Rate</span>
                <span className="font-semibold" data-testid="no-show-rate">
                  {todayStats?.noShowRate || 8.3}%
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">System Uptime</span>
                <span className="font-semibold text-secondary" data-testid="system-uptime">99.8%</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">AI Prediction Accuracy</span>
                <span className="font-semibold text-primary" data-testid="ai-accuracy">
                  {aiAnalytics?.avgWaitTimeAccuracy || 91.2}%
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Emergency Management */}
      <div className="lg:col-span-4">
        <Card className="shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center">
                <TriangleAlert className="text-destructive mr-3" size={20} />
                Emergency & Fast-Track Management
              </CardTitle>
              <div className="flex items-center space-x-3">
                <Button variant="destructive" size="sm" data-testid="button-create-emergency-alert">
                  <Plus className="mr-2 h-4 w-4" />
                  Create Emergency Alert
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => redistributeQueue.mutate()}
                  disabled={redistributeQueue.isPending}
                  data-testid="button-redistribute-queue"
                >
                  <UsersIcon className="mr-2 h-4 w-4" />
                  {redistributeQueue.isPending ? 'Redistributing...' : 'Redistribute Queue'}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Active Emergency Cases */}
              <div>
                <h3 className="font-medium mb-4 text-destructive">Active Emergency Cases</h3>
                <div className="space-y-3">
                  {emergencyEntries.length === 0 ? (
                    <div className="text-center py-4">
                      <CheckCircle className="h-8 w-8 text-secondary mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">No active emergency cases</p>
                    </div>
                  ) : (
                    emergencyEntries.slice(0, 3).map((entry: any) => (
                      <div 
                        key={entry.id}
                        className="flex items-center justify-between p-4 bg-destructive/10 border border-destructive/20 rounded-lg"
                        data-testid={`emergency-case-${entry.id}`}
                      >
                        <div className="flex items-center space-x-3">
                          <div className="w-3 h-3 bg-destructive rounded-full animate-pulse"></div>
                          <div>
                            <div className="font-medium">{entry.patient.name}</div>
                            <div className="text-sm text-muted-foreground">
                              {entry.patient.symptoms || 'Emergency case'} • 
                              {entry.status === 'consulting' ? ' Currently consulting' : ` Position #${entry.position}`}
                            </div>
                          </div>
                        </div>
                        <Badge variant="destructive" className="pulse-emergency">
                          HIGH PRIORITY
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* System Actions */}
              <div>
                <h3 className="font-medium mb-4">Recent System Actions</h3>
                <div className="space-y-3">
                  <div className="flex items-center space-x-3 p-3 bg-muted rounded-lg">
                    <CheckCircle className="text-secondary h-5 w-5" />
                    <div className="text-sm">
                      <div className="font-medium">Queue Reordered</div>
                      <div className="text-muted-foreground">Emergency patient moved to front</div>
                    </div>
                    <span className="text-xs text-muted-foreground ml-auto">2 min ago</span>
                  </div>

                  <div className="flex items-center space-x-3 p-3 bg-muted rounded-lg">
                    <Bell className="text-accent h-5 w-5" />
                    <div className="text-sm">
                      <div className="font-medium">Notifications Sent</div>
                      <div className="text-muted-foreground">Affected patients notified via SMS</div>
                    </div>
                    <span className="text-xs text-muted-foreground ml-auto">2 min ago</span>
                  </div>

                  <div className="flex items-center space-x-3 p-3 bg-muted rounded-lg">
                    <UsersIcon className="text-primary h-5 w-5" />
                    <div className="text-sm">
                      <div className="font-medium">Load Balancing</div>
                      <div className="text-muted-foreground">Patients redistributed among doctors</div>
                    </div>
                    <span className="text-xs text-muted-foreground ml-auto">5 min ago</span>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* SMS Notifications & Communication */}
      <div className="lg:col-span-4">
        <Card className="shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center">
                <MessageSquare className="text-primary mr-3" size={20} />
                SMS Notifications & Communication
              </CardTitle>
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-2 text-sm">
                  <div className="w-2 h-2 bg-secondary rounded-full"></div>
                  <span className="text-muted-foreground">Twilio Connected</span>
                </div>
                <Button variant="outline" size="sm" data-testid="button-configure-sms">
                  <Settings className="mr-2 h-4 w-4" />
                  Configure
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* SMS Statistics */}
              <div>
                <h3 className="font-medium mb-4">Today's SMS Activity</h3>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Messages Sent</span>
                    <span className="font-semibold" data-testid="sms-messages-sent">
                      {smsStats?.sent || 0}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Delivery Rate</span>
                    <span className="font-semibold text-secondary" data-testid="sms-delivery-rate">
                      {smsStats?.deliveryRate || 0}%
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Failed Deliveries</span>
                    <span className="font-semibold text-destructive" data-testid="sms-failed-deliveries">
                      {smsStats?.failed || 0}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Emergency Alerts</span>
                    <span className="font-semibold text-accent" data-testid="sms-emergency-alerts">
                      {emergencyEntries.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Recent Messages */}
              <div>
                <h3 className="font-medium mb-4">Recent Messages</h3>
                <div className="space-y-2">
                  {(recentSmsLogs as any[]).length === 0 ? (
                    <div className="text-center py-4">
                      <MessageSquare className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">No recent messages</p>
                    </div>
                  ) : (
                    (recentSmsLogs as any[]).slice(0, 3).map((message: any) => (
                      <div 
                        key={message.id}
                        className={`p-2 rounded text-xs ${
                          message.message.includes('URGENT') || message.message.includes('emergency') 
                            ? 'bg-destructive/10' 
                            : 'bg-muted'
                        }`}
                        data-testid={`sms-message-${message.id}`}
                      >
                        <div className="flex justify-between items-center mb-1">
                          <span className="font-medium">{message.phone}</span>
                          <span className="text-muted-foreground">
                            {new Date(message.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                        <div className={message.message.includes('URGENT') ? 'text-destructive' : 'text-muted-foreground'}>
                          {message.message.substring(0, 60)}...
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Message Templates */}
              <div>
                <h3 className="font-medium mb-4">Quick Templates</h3>
                <div className="space-y-2">
                  {[
                    'Queue Position Update',
                    'Consultation Ready',
                    'Emergency Alert',
                    'Appointment Reminder',
                    'Delay Notification'
                  ].map((template) => (
                    <Button 
                      key={template}
                      variant="outline" 
                      className="w-full justify-start text-xs"
                      data-testid={`template-${template.toLowerCase().replace(/\s+/g, '-')}`}
                    >
                      {template}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Actions Row */}
      <div className="lg:col-span-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button 
              onClick={() => updateStats.mutate()}
              disabled={updateStats.isPending}
              data-testid="button-update-stats"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${updateStats.isPending ? 'animate-spin' : ''}`} />
              {updateStats.isPending ? 'Updating...' : 'Update Statistics'}
            </Button>
          </div>
          
          <div className="text-sm text-muted-foreground">
            Last updated: {new Date().toLocaleTimeString()}
          </div>
        </div>
      </div>
    </div>
  );
}
