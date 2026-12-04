export const DEFAULT_NOTIFICATION_PREFERENCES = {
  email_alerts: true,
  push_notifications: false,
  report_updates: true,
  weekly_summary: false,
};

export const parseNotificationPreferences = (preferences) => {
  if (!preferences) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }

  const parsed = typeof preferences === 'string'
    ? JSON.parse(preferences)
    : preferences;

  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...parsed,
  };
};

