import { useEffect, useState } from "react";
import { X, CheckCircle, AlertCircle, AlertTriangle, Info } from "lucide-react";
import { useWebSocket } from "@/hooks/useWebSocket";

interface Notification {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  timestamp: Date;
}

export default function NotificationToast() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const { lastMessage } = useWebSocket();

  // Handle WebSocket messages
  useEffect(() => {
    if (lastMessage) {
      try {
        const data = JSON.parse(lastMessage);
        
        let notificationMessage = '';
        let notificationType: Notification['type'] = 'info';

        switch (data.type) {
          case 'QUEUE_UPDATE':
            notificationMessage = 'Queue has been updated';
            notificationType = 'info';
            break;
          case 'DOCTOR_UPDATE':
            notificationMessage = 'Doctor status updated';
            notificationType = 'info';
            break;
          case 'EMERGENCY_ALERT':
            notificationMessage = 'Emergency case prioritized';
            notificationType = 'warning';
            break;
          case 'CONSULTATION_COMPLETE':
            notificationMessage = 'Consultation completed';
            notificationType = 'success';
            break;
          case 'PATIENT_REGISTERED':
            notificationMessage = 'New patient registered';
            notificationType = 'info';
            break;
          case 'SMS_SENT':
            notificationMessage = 'SMS notifications sent';
            notificationType = 'success';
            break;
          default:
            return;
        }

        if (notificationMessage) {
          addNotification(notificationMessage, notificationType);
        }
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    }
  }, [lastMessage]);

  const addNotification = (message: string, type: Notification['type']) => {
    const notification: Notification = {
      id: Math.random().toString(36).substr(2, 9),
      message,
      type,
      timestamp: new Date(),
    };

    setNotifications(prev => [notification, ...prev.slice(0, 4)]); // Keep max 5 notifications

    // Auto remove after 5 seconds
    setTimeout(() => {
      removeNotification(notification.id);
    }, 5000);
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const getIcon = (type: Notification['type']) => {
    switch (type) {
      case 'success':
        return <CheckCircle className="h-5 w-5" />;
      case 'error':
        return <AlertCircle className="h-5 w-5" />;
      case 'warning':
        return <AlertTriangle className="h-5 w-5" />;
      default:
        return <Info className="h-5 w-5" />;
    }
  };

  const getStyles = (type: Notification['type']) => {
    switch (type) {
      case 'success':
        return 'bg-secondary text-secondary-foreground border-secondary';
      case 'error':
        return 'bg-destructive text-destructive-foreground border-destructive';
      case 'warning':
        return 'bg-accent text-accent-foreground border-accent';
      default:
        return 'bg-card text-card-foreground border-border';
    }
  };

  if (notifications.length === 0) {
    return null;
  }

  return (
    <div className="fixed top-4 right-4 space-y-2 z-50" data-testid="notification-container">
      {notifications.map((notification) => (
        <div
          key={notification.id}
          className={`notification-enter p-4 rounded-lg shadow-lg border max-w-sm ${getStyles(notification.type)}`}
          data-testid={`notification-${notification.id}`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              {getIcon(notification.type)}
              <span className="text-sm font-medium" data-testid={`notification-message-${notification.id}`}>
                {notification.message}
              </span>
            </div>
            <button
              onClick={() => removeNotification(notification.id)}
              className="ml-4 opacity-70 hover:opacity-100 transition-opacity"
              data-testid={`notification-close-${notification.id}`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="text-xs opacity-75 mt-1">
            {notification.timestamp.toLocaleTimeString()}
          </div>
        </div>
      ))}
    </div>
  );
}
