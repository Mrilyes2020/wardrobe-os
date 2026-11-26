import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Heart,
  HelpCircle,
  History,
  Home,
  Luggage,
  Menu,
  Moon,
  Plus,
  Settings,
  Shirt,
  ShoppingBag,
  Sparkles,
  Sun,
  UserCheck,
  WashingMachine,
  LogOut,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { useUserSettings } from "@/hooks/useSettings";
import { useTheme } from "@/hooks/useTheme";
import { useWardrobeSummary } from "@/hooks/useWardrobe";
import { APP_ARABIC_NAME, APP_NAME, TRAVEL_LOCATION_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface NavItem {
  to: string;
  label: string;
  icon: typeof Home;
  badgeCount?: number;
}

export function AppLayout() {
  const { signOut } = useAuth();
  const { status: realtimeStatus } = useRealtimeSync();
  const { data: settings } = useUserSettings();
  const { data: summary } = useWardrobeSummary();
  const { resolvedTheme, setTheme } = useTheme();
  const { syncThemeFromSettings } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (settings?.theme) {
      syncThemeFromSettings(settings.theme);
    }
  }, [settings?.theme, syncThemeFromSettings]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const currentLocation = settings?.current_location ?? "dorm";
  const wearingCount = summary?.by_status?.wearing ?? 0;
  const dirtyDormCount = summary?.by_status?.dirty ?? 0;

  const primaryNav: NavItem[] = [
    { to: "/dashboard", label: "الرئيسية", icon: Home },
    { to: "/wardrobe", label: "خزانتي", icon: Shirt },
    { to: "/outfits", label: "الأطقم", icon: Sparkles },
    { to: "/wearing", label: "أرتدي الآن", icon: UserCheck, badgeCount: wearingCount },
    { to: "/laundry", label: "الغسيل", icon: WashingMachine, badgeCount: dirtyDormCount },
    { to: "/travel", label: "السفر", icon: Luggage },
  ];

  const secondaryNav: NavItem[] = [
    { to: "/favorites", label: "المفضلة", icon: Heart },
    { to: "/history", label: "سجل اللبس", icon: History },
    { to: "/statistics", label: "الإحصائيات", icon: BarChart3 },
    { to: "/shopping", label: "المشتريات", icon: ShoppingBag },
    { to: "/settings", label: "الإعدادات", icon: Settings },
    { to: "/help", label: "المساعدة", icon: HelpCircle },
  ];

  const mobileBottomNav: NavItem[] = [
    { to: "/dashboard", label: "الرئيسية", icon: Home },
    { to: "/wardrobe", label: "الخزانة", icon: Shirt },
    { to: "/outfits", label: "الأطقم", icon: Sparkles },
    { to: "/laundry", label: "الغسيل", icon: WashingMachine, badgeCount: dirtyDormCount },
  ];

  const handleToggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch {
      toast.error("تعذر تسجيل الخروج");
    }
  };

  const renderNavLink = (item: NavItem) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        className={({ isActive }) =>
          cn(
            "flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
            isActive
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          )
        }
      >
        <span className="flex items-center gap-2.5">
          <Icon className="h-4 w-4 shrink-0" />
          <span>{item.label}</span>
        </span>
        {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
          <Badge variant="secondary" className="h-5 min-w-5 px-1.5 text-[11px] tabular-nums">
            {item.badgeCount}
          </Badge>
        )}
      </NavLink>
    );
  };

  return (
    <div dir="rtl" className="min-h-screen bg-background text-foreground flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:start-0 border-e bg-card/60 backdrop-blur-sm z-30">
        <div className="flex items-center justify-between gap-2 px-4 py-4 border-b">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
              <Shirt className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">{APP_ARABIC_NAME}</div>
              <div className="text-[11px] text-muted-foreground">{APP_NAME}</div>
            </div>
          </div>
          <Badge variant={currentLocation === "home" ? "home" : "secondary"} className="text-[11px]">
            {TRAVEL_LOCATION_LABELS[currentLocation]}
          </Badge>
        </div>

        <div className="p-3">
          <Button
            type="button"
            className="w-full justify-center gap-2 rounded-xl"
            onClick={() => navigate("/wardrobe/new")}
          >
            <Plus className="h-4 w-4" />
            <span>إضافة قطعة جديدة</span>
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-5" aria-label="القائمة الرئيسية">
          <div className="space-y-1">{primaryNav.map(renderNavLink)}</div>
          <div className="border-t pt-3 space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold text-muted-foreground">
              أدوات إضافية
            </div>
            {secondaryNav.map(renderNavLink)}
          </div>
        </nav>

        <div className="p-3 border-t flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {realtimeStatus === "connected" ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-status-clean" />
                <span>متزامن</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-muted-foreground" />
                <span>{realtimeStatus === "connecting" ? "جاري الربط..." : "غير متصل"}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleTheme}
              aria-label="تبديل المظهر"
              className="h-8 w-8 rounded-lg"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleSignOut}
              aria-label="تسجيل الخروج"
              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:ps-64 flex flex-col min-h-screen pb-20 lg:pb-6">
        {/* Mobile Top Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b bg-background/85 backdrop-blur-md px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
              <Shirt className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">{APP_ARABIC_NAME}</div>
              <div className="text-[11px] text-muted-foreground">
                {TRAVEL_LOCATION_LABELS[currentLocation]}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1 rounded-lg px-2.5 text-xs"
              onClick={() => navigate("/wardrobe/new")}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>إضافة</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleTheme}
              aria-label="تبديل المظهر"
              className="h-8 w-8 rounded-lg"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="فتح القائمة"
                  className="h-8 w-8 rounded-lg"
                >
                  <Menu className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[280px] p-0 flex flex-col">
                <SheetHeader className="p-4 border-b text-right">
                  <SheetTitle>{APP_ARABIC_NAME}</SheetTitle>
                  <SheetDescription>كل قطعة في مكانها، وكل يوم بطقم مناسب.</SheetDescription>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto p-3 space-y-4">
                  <div className="space-y-1">{primaryNav.map(renderNavLink)}</div>
                  <div className="border-t pt-3 space-y-1">{secondaryNav.map(renderNavLink)}</div>
                </div>
                <div className="p-3 border-t">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full justify-center gap-2 text-destructive hover:text-destructive"
                    onClick={handleSignOut}
                  >
                    <LogOut className="h-4 w-4" />
                    <span>تسجيل الخروج</span>
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 sm:px-6 sm:py-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="التنقل السريع"
        className="fixed bottom-0 inset-x-0 z-30 border-t bg-card/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                    isActive ? "text-primary font-bold" : "text-muted-foreground"
                  )
                }
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
                    <span className="absolute -top-1.5 -left-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-dirty px-1 text-[10px] font-bold text-white">
                      {item.badgeCount}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground"
          >
            <Menu className="h-5 w-5" />
            <span>المزيد</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
