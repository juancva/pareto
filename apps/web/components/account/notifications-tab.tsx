import { Switch } from "@/components/ui/switch";

// Notification categories for the boilerplate placeholder.
// Fork enhancement: wire these to user preferences stored in the database.
const NOTIFICATION_CATEGORIES = [
  {
    id: "activity",
    title: "Activity",
    notifications: [
      {
        id: "comments",
        title: "Comments",
        description: "When someone comments on your posts or replies to you.",
        enabled: true,
      },
      {
        id: "mentions",
        title: "Mentions",
        description: "When someone mentions you in a comment or post.",
        enabled: true,
      },
    ],
  },
  {
    id: "updates",
    title: "Updates",
    notifications: [
      {
        id: "product-updates",
        title: "Product updates",
        description: "News about new features and improvements.",
        enabled: true,
      },
      {
        id: "tips",
        title: "Tips and tutorials",
        description: "Helpful content to get the most out of the platform.",
        enabled: false,
      },
    ],
  },
  {
    id: "account",
    title: "Account",
    notifications: [
      {
        id: "security",
        title: "Security alerts",
        description: "Important alerts about your account security.",
        enabled: true,
      },
      {
        id: "billing",
        title: "Billing updates",
        description: "Notifications about payments and invoices.",
        enabled: true,
      },
    ],
  },
];

export function NotificationsTab() {
  return (
    <div className="space-y-8">
      {NOTIFICATION_CATEGORIES.map((category) => (
        <div key={category.id} className="space-y-4">
          <h4 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            {category.title}
          </h4>
          <div className="divide-y rounded-lg border">
            {category.notifications.map((notification) => (
              <div key={notification.id} className="flex items-center justify-between gap-4 p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">{notification.title}</p>
                  <p className="text-muted-foreground text-sm">{notification.description}</p>
                </div>
                <Switch
                  defaultChecked={notification.enabled}
                  disabled
                  aria-label={`Toggle ${notification.title}`}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
