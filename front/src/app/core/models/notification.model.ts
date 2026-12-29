export type NotificationLevel = 'info' | 'warning' | 'danger';

// « AppNotification » : « Notification » existe déjà dans le navigateur
export interface AppNotification {
  id: number;
  type: string;
  level: NotificationLevel;
  title: string;
  message: string;
  link: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationList {
  items: AppNotification[];
  unreadCount: number;
}
