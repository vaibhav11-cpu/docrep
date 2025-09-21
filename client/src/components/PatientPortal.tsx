import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Brain, UserPlus, RefreshCw } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import QueueDisplay from "@/components/QueueDisplay";
import { insertPatientSchema } from "@shared/schema";
import { z } from "zod";

const patientFormSchema = insertPatientSchema.extend({
  preferredDoctorId: z.string().optional(),
});

type PatientFormData = z.infer<typeof patientFormSchema>;

export default function PatientPortal() {
  const { toast } = useToast();
  const [isEmergency, setIsEmergency] = useState(false);

  const form = useForm<PatientFormData>({
    resolver: zodResolver(patientFormSchema),
    defaultValues: {
      name: "",
      phone: "",
      age: undefined,
      gender: undefined,
      symptoms: "",
      isEmergency: false,
      preferredDoctorId: "auto",
    },
  });

  // Fetch doctors for dropdown
  const { data: doctors = [] } = useQuery<any[]>({
    queryKey: ['/api/doctors'],
  });

  // Get AI prediction for wait time
  const { data: aiPrediction } = useQuery<{estimatedWaitTime: number}>({
    queryKey: ['/api/ai/wait-time'],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Patient registration mutation
  const registerPatient = useMutation({
    mutationFn: async (data: PatientFormData) => {
      const response = await apiRequest('POST', '/api/patients', data);
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Registration Successful",
        description: `Welcome ${data.patient.name}! You've been added to the queue at position #${data.queueEntry.position}.`,
      });
      form.reset();
      setIsEmergency(false);
      // Invalidate queue data to refresh the display
      queryClient.invalidateQueries({ queryKey: ['/api/queue'] });
      queryClient.invalidateQueries({ queryKey: ['/api/queue/status'] });
    },
    onError: (error) => {
      toast({
        title: "Registration Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: PatientFormData) => {
    const formData = {
      ...data,
      isEmergency,
      age: Number(data.age),
    };
    registerPatient.mutate(formData);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Patient Registration Form */}
      <div className="lg:col-span-1">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center">
              <UserPlus className="text-primary mr-3" size={20} />
              Patient Registration
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" data-testid="patient-registration-form">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full Name</FormLabel>
                      <FormControl>
                        <Input 
                          placeholder="Enter your full name" 
                          data-testid="input-name"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone Number</FormLabel>
                      <FormControl>
                        <Input 
                          type="tel" 
                          placeholder="+91 XXXXX XXXXX" 
                          data-testid="input-phone"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="age"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Age</FormLabel>
                      <FormControl>
                        <Input 
                          type="number" 
                          placeholder="Enter age" 
                          data-testid="input-age"
                          {...field} 
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="gender"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Gender</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-gender">
                            <SelectValue placeholder="Select gender" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="male">Male</SelectItem>
                          <SelectItem value="female">Female</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="preferredDoctorId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Preferred Doctor</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-doctor">
                            <SelectValue placeholder="Select preferred doctor" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="auto">Auto-assign (Fastest)</SelectItem>
                          {doctors.map((doctor: any) => (
                            <SelectItem key={doctor.id} value={doctor.id}>
                              Dr. {doctor.name} - {doctor.specialization}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="symptoms"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Symptoms/Reason for Visit</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Brief description of symptoms" 
                          rows={3}
                          data-testid="textarea-symptoms"
                          value={field.value || ''}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          name={field.name}
                          ref={field.ref}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="emergency" 
                    checked={isEmergency}
                    onCheckedChange={(checked) => setIsEmergency(checked === true)}
                    data-testid="checkbox-emergency"
                  />
                  <label 
                    htmlFor="emergency" 
                    className="text-sm text-destructive font-medium cursor-pointer"
                  >
                    This is an emergency
                  </label>
                </div>

                <Button 
                  type="submit" 
                  className="w-full" 
                  disabled={registerPatient.isPending}
                  data-testid="button-submit-registration"
                >
                  {registerPatient.isPending ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Registering...
                    </>
                  ) : (
                    <>
                      <UserPlus className="mr-2 h-4 w-4" />
                      Join Queue
                    </>
                  )}
                </Button>
              </form>
            </Form>

            {/* AI Prediction Display */}
            <div className="mt-6 p-4 bg-muted rounded-lg">
              <h3 className="text-sm font-medium text-foreground mb-2">
                <Brain className="text-accent mr-2 inline" size={16} />
                AI Wait Time Prediction
              </h3>
              <p className="text-2xl font-bold text-primary" data-testid="text-ai-prediction">
                ~{aiPrediction?.estimatedWaitTime || 25} mins
              </p>
              <p className="text-xs text-muted-foreground">
                Based on current queue and historical data
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Real-time Queue Display */}
      <div className="lg:col-span-2">
        <QueueDisplay />
      </div>
    </div>
  );
}
