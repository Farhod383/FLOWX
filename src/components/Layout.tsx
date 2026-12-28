import { useState } from "react";
import { Snowflake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SnowEffect } from "@/components/SnowEffect";
import { isSnowSeason, saveSnow, snowEnabled } from "@/lib/snow";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { NotificationBell } from "@/components/NotificationBell";
import { useI18n } from "@/i18n/context";

export function Layout({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [snow, setSnow] = useState(snowEnabled);
  const winter = isSnowSeason();
  const toggleSnow = () => { saveSnow(!snow); setSnow(!snow); };
  return (
    <SidebarProvider>
      <div className="min-h-svh flex w-full min-w-0">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center border-b bg-card px-4 shrink-0 gap-3">
            <SidebarTrigger />
            <span className="text-sm text-muted-foreground flex-1">{t.appName}</span>
            {winter && (
              <Button variant="ghost" size="icon" className="h-9 w-9" onClick={toggleSnow} aria-pressed={snow} aria-label={t.common.snow} title={t.common.snow}>
                <Snowflake className={`h-4 w-4 ${snow ? "text-status-blue" : "text-muted-foreground/50"}`} />
              </Button>
            )}
            <NotificationBell />
            <LanguageSwitcher />
          </header>
          <main className="erp-main relative min-w-0 w-full flex-1 p-3 sm:p-4 lg:p-6">
            {children}
            {winter && snow && <SnowEffect />}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
