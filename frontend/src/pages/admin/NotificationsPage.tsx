import React, { useState, useEffect } from 'react';
import { notificationApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { Notification } from '../../types';
import { Card, Badge, Button, PollLoadingScreen } from '../../components/ui';
import { Bell, CheckCheck, Clock, ArrowRight } from 'lucide-react';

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
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            System{' '}
            <span className="bg-gradient-to-r from-sky-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
              Notifications
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">System alerts, poll invitations, and voting announcements</p>
        </div>
        {notifications.some(n => !n.is_read) && (
          <Button variant="secondary" size="sm" onClick={handleMarkAllRead} className="gap-1.5 rounded-full px-4">
            <CheckCheck className="w-4 h-4 text-sky-400" />
            <span>Mark All Read</span>
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <Card className="p-12 text-center text-slate-400 bg-[#0a132e]/85 border-blue-400/20">
          <Bell className="w-12 h-12 mx-auto text-blue-400/50 mb-3" />
          <p className="text-base font-bold text-white">No notifications yet</p>
          <p className="text-xs text-slate-400 mt-1">You are all caught up!</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {notifications.map((notif) => (
            <Card
              key={notif.id}
              className={`p-4 transition-all ${
                notif.is_read
                  ? 'bg-[#081026]/65 border-blue-400/10 opacity-75'
                  : 'bg-gradient-to-r from-[#0c1636]/95 to-[#15113a]/95 border-blue-400/35 shadow-[0_10px_28px_rgba(37,99,235,0.16)]'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-white">{notif.title}</h4>
                    {!notif.is_read && (
                      <span className="w-2 h-2 rounded-full bg-gradient-to-r from-sky-400 to-purple-400 shadow-[0_0_8px_rgba(56,189,248,0.75)]" />
                    )}
                  </div>
                  <p className="text-xs text-slate-300">{notif.message}</p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 pt-1">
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
