import React, { useState, useEffect } from 'react';
import { notificationApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { Notification } from '../../types';
import { Card, Button, PollLoadingScreen } from '../../components/ui';
import { Bell, CheckCheck, Clock } from 'lucide-react';

export const EmployeeNotifications: React.FC = () => {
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
    return <PollLoadingScreen fullScreen={false} subtitle="Fetching your notifications..." />;
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0b241e] dark:text-white">
            Notifications
          </h1>
          <p className="text-sm text-[#546d64] dark:text-[#8eb0a5]">Updates regarding new surveys and voting confirmations</p>
        </div>
        {notifications.some((n) => !n.is_read) && (
          <Button variant="secondary" size="sm" onClick={handleMarkAllRead} className="gap-1.5 rounded-full">
            <CheckCheck className="w-4 h-4 text-[#197a5a] dark:text-[#9ef5d8]" />
            <span>Mark All Read</span>
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <Card className="p-12 text-center">
          <Bell className="w-12 h-12 mx-auto text-[#28a97d]/45 dark:text-[#9ef5d8]/45 mb-3" />
          <p className="text-base font-bold text-[#0b241e] dark:text-white">No notifications</p>
          <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-1">You will be alerted when new polls are assigned to you.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {notifications.map((notif) => (
            <Card
              key={notif.id}
              className={`p-4 transition-all ${
                notif.is_read
                  ? 'opacity-75'
                  : 'border-[#28a97d]/35 dark:border-[#9ef5d8]/32 ring-1 ring-[#28a97d]/10'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-[#0b241e] dark:text-white">{notif.title}</h4>
                    {!notif.is_read && (
                      <span className="w-2 h-2 rounded-full bg-[#28a97d] dark:bg-[#b8fee6]" />
                    )}
                  </div>
                  <p className="text-xs text-[#425c53] dark:text-[#a8c7bc]">{notif.message}</p>
                  <p className="text-[11px] text-[#6d857d] dark:text-[#6c8e82] flex items-center gap-1 pt-1">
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
