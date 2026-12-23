import React, { useState, useEffect } from 'react';
import { notificationApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { Notification } from '../../types';
import { Card, Button, PollLoadingScreen } from '../../components/ui';
import { Bell, CheckCheck, Clock } from 'lucide-react';

export const NotificationsPage: React.FC = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);

  const loadNotifications = async () => {
    try {
      const data = await notificationApi.list();
      setNotifications(data);
    } catch (err) {
      console.error(err);
    } finally {
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkRead = async (id: number) => {
    await notificationApi.markRead(id);
    loadNotifications();
  };

  const handleMarkAllRead = async () => {
    await notificationApi.markAllRead();
    loadNotifications();
  };

  if (initialLoading) {
    return <PollLoadingScreen />;
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-white">Notifications</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            System alerts, poll invitations, and voting announcements
          </p>
        </div>
        {notifications.some((n) => !n.is_read) && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleMarkAllRead}
            className="gap-1.5 rounded-full px-4"
          >
            <CheckCheck className="w-4 h-4 text-orange-400" />
            <span>Mark All Read</span>
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <Card className="p-12 text-center text-zinc-400">
          <Bell className="w-10 h-10 mx-auto text-amber-400/50 mb-3" />
          <p className="text-base font-bold text-white">No notifications yet</p>
          <p className="text-xs text-zinc-400 mt-1">You are all caught up!</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {notifications.map((notif) => (
            <Card
              key={notif.id}
              className={`p-4 transition-all ${
                notif.is_read ? 'opacity-70' : 'border-orange-500/35'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-white">{notif.title}</h4>
                    {!notif.is_read && (
                      <span className="w-2 h-2 rounded-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.8)]" />
                    )}
                  </div>
                  <p className="text-xs text-zinc-300">{notif.message}</p>
                  <p className="text-[11px] text-zinc-500 flex items-center gap-1 pt-1">
                    <Clock className="w-3 h-3" />
                    {formatIndiaDateTime(notif.created_at, true)}
                  </p>
                </div>
                {!notif.is_read && (
                  <Button size="sm" variant="ghost" onClick={() => handleMarkRead(notif.id)}>
                    Mark Read
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
